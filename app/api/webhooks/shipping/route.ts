export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { getShippingProvider } from "@/lib/courierTracking";
import { buildEventId, type NormalizedShipmentStatus, type ShipmentEvent } from "@/lib/courierTracking/types";
import {
  commitReservedToShipped,
  finalizeDeliveredInventory,
  legacyDeductOnDelivery,
  type InventoryReservation,
} from "@/lib/inventoryAdmin";
import { maybeSendStatusEmail } from "@/lib/orderStatusEmail";

// Maps a normalized shipment status onto Aarvya's order-status
// field. "Courier Out for Delivery" is deliberately a different
// string from the self-delivery flow's "Out for Delivery" (see
// app/orders/page.tsx's LOCAL_STEPS vs COURIER_STEPS) so the two
// fulfillment paths never collide in the customer's progress bar.
const STATUS_TO_ORDER_STATUS: Record<NormalizedShipmentStatus, string | null> = {
  PENDING: null, // no change — tracking registered, nothing to show yet
  SHIPPED: "Shipped",
  IN_TRANSIT: "In Transit",
  OUT_FOR_DELIVERY: "Courier Out for Delivery",
  DELIVERED: "Delivered",
  RTO: "RTO",
  CANCELLED: null, // ambiguous coming from a courier — leave to admin
  UNKNOWN: null,
};

// Ordering used to guard against a late/out-of-order webhook event
// moving a status BACKWARD (e.g. a delayed "In Transit" event
// arriving after "Delivered" already landed).
const STATUS_ORDER: NormalizedShipmentStatus[] = [
  "PENDING",
  "SHIPPED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

const TERMINAL_STATUSES = new Set(["Delivered", "Cancelled", "RTO"]);

export async function POST(req: NextRequest) {
  const provider = getShippingProvider();

  if (!provider) {
    // No provider configured yet — this route exists but has
    // nothing to receive webhooks from. Not an error; just a no-op.
    return NextResponse.json({ success: false, message: "No shipping provider configured" }, { status: 501 });
  }

  const rawBody = await req.text();

  if (!provider.verifyWebhookSignature(rawBody, req.headers)) {
    return NextResponse.json({ success: false, message: "Invalid webhook signature" }, { status: 401 });
  }

  let events;
  try {
    events = provider.parseWebhookPayload(rawBody);
  } catch (err) {
    console.error("Failed to parse shipping webhook payload:", err);
    return NextResponse.json({ success: false, message: "Malformed payload" }, { status: 400 });
  }

  const results = await Promise.allSettled(events.map(handleEvent));

  const failed = results.filter(
    (r: PromiseSettledResult<void>) => r.status === "rejected"
  );
  if (failed.length > 0) {
    console.error("Some shipping webhook events failed:", failed);
  }

  // Always 200 once the signature is valid and the payload parses —
  // a per-event failure (e.g. no matching order) shouldn't make the
  // provider retry the WHOLE batch indefinitely.
  return NextResponse.json({ success: true, processed: events.length, failed: failed.length });
}

async function handleEvent(event: {
  trackingNumber: string;
  status: NormalizedShipmentStatus;
  rawStatus: string;
  location?: string;
  timestamp: string;
  remark?: string;
}) {
  const eventId = buildEventId(event.trackingNumber, event.rawStatus, event.timestamp);

  const matches = await adminDbOnly
    .collection("orders")
    .where("tracking.trackingNumber", "==", event.trackingNumber)
    .limit(1)
    .get();

  if (matches.empty) {
    console.warn(`Shipping webhook: no order found for tracking number ${event.trackingNumber}`);
    return;
  }

  const orderDoc = matches.docs[0];
  const order = orderDoc.data();
  const orderRef = orderDoc.ref;
  const userOrderRef = adminDbOnly
    .collection("users")
    .doc(order.userId)
    .collection("orders")
    .doc(orderDoc.id);

  // Idempotency — the same courier event must never be applied twice.
  const existingEvents: ShipmentEvent[] = order.trackingEvents ?? [];
  if (existingEvents.some((e) => e.id === eventId)) {
    return;
  }

  // Never move a terminal order backward.
  if (TERMINAL_STATUSES.has(order.orderStatus)) {
    return;
  }

  const newOrderStatus = STATUS_TO_ORDER_STATUS[event.status];

  // Out-of-order guard: if we already have an event further along
  // the pipeline than this one, don't regress the visible status —
  // but still record the event itself for the timeline/support use.
  const currentNormalized = order.normalizedStatus as NormalizedShipmentStatus | undefined;
  const isBackward =
    currentNormalized &&
    STATUS_ORDER.includes(currentNormalized) &&
    STATUS_ORDER.includes(event.status) &&
    STATUS_ORDER.indexOf(event.status) < STATUS_ORDER.indexOf(currentNormalized);

  const shipmentEvent: ShipmentEvent = {
    id: eventId,
    status: event.status,
    rawStatus: event.rawStatus,
    location: event.location,
    timestamp: event.timestamp,
    remark: event.remark,
  };

  const changes: Record<string, unknown> = {
    trackingEvents: [...existingEvents, shipmentEvent],
  };

  if (!isBackward) {
    changes.normalizedStatus = event.status;
    if (newOrderStatus) changes.orderStatus = newOrderStatus;
  }

  // Inventory side-effects — same transitions the admin panel
  // triggers manually, just fired automatically off the real
  // courier status instead of an admin click.
  if (!isBackward && event.status === "SHIPPED" && !order.inventoryShipped) {
    const reservation: InventoryReservation = order.inventoryReservation ?? {};
    if (Object.keys(reservation).length > 0) {
      await commitReservedToShipped(reservation);
    }
    changes.inventoryShipped = true;
  }

  if (!isBackward && event.status === "DELIVERED" && !order.inventoryCompleted && !order.inventoryUpdated) {
    const reservation: InventoryReservation = order.inventoryReservation ?? {};
    if (Object.keys(reservation).length > 0) {
      await finalizeDeliveredInventory(reservation, Boolean(order.inventoryShipped));
    } else {
      await legacyDeductOnDelivery(order.products);
    }
    changes.inventoryCompleted = true;
  }

  if (!isBackward && newOrderStatus) {
    const emailChanges = await maybeSendStatusEmail(order, orderDoc.id, newOrderStatus);
    Object.assign(changes, emailChanges);
  }

  await Promise.all([orderRef.update(changes), userOrderRef.update(changes)]);
}
