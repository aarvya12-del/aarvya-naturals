export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseIdToken";
import { ADMIN_EMAILS } from "@/config/admin";
import {
  commitReservedToShipped,
  finalizeDeliveredInventory,
  releaseReservedInventory,
  legacyDeductOnDelivery,
  type InventoryReservation,
} from "@/lib/inventoryAdmin";
import { maybeSendStatusEmail } from "@/lib/orderStatusEmail";

const ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Preparing",
  "Packed",
  "Out for Delivery",
  "Shipped",
  "In Transit",
  "Courier Out for Delivery",
  "Delivered",
  "RTO",
  "Cancelled",
];

/**
 * Handles every order-status change from the admin panel
 * (replaces the direct client updateOrderEverywhere() call for
 * orderStatus specifically) so the inventory side-effects for
 * Shipped/Delivered/Cancelled always run server-side, exactly once,
 * from the trusted snapshot recorded on the order at creation time.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const idToken = authHeader?.replace("Bearer ", "");
    if (!idToken) {
      return NextResponse.json({ success: false, message: "Not authenticated" }, { status: 401 });
    }

    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded.email || !ADMIN_EMAILS.includes(decoded.email)) {
      return NextResponse.json({ success: false, message: "Not authorized" }, { status: 403 });
    }

    const { orderId, newStatus } = await req.json();

    if (!orderId || !ORDER_STATUSES.includes(newStatus)) {
      return NextResponse.json({ success: false, message: "Invalid order or status" }, { status: 400 });
    }

    const orderRef = adminDbOnly.collection("orders").doc(orderId);
    const orderSnap = await orderRef.get();

    if (!orderSnap.exists) {
      return NextResponse.json({ success: false, message: "Order not found" }, { status: 404 });
    }

    const order = orderSnap.data()!;
    const userOrderRef = adminDbOnly
      .collection("users")
      .doc(order.userId)
      .collection("orders")
      .doc(orderId);

    const reservation: InventoryReservation = order.inventoryReservation ?? {};
    const hasReservation = Object.keys(reservation).length > 0;

    const changes: Record<string, unknown> = { orderStatus: newStatus };

    if (newStatus === "Shipped" && !order.inventoryShipped) {
      if (hasReservation) {
        await commitReservedToShipped(reservation);
      }
      changes.inventoryShipped = true;
    }

    if (newStatus === "Delivered" && !order.inventoryCompleted && !order.inventoryUpdated) {
      if (hasReservation) {
        await finalizeDeliveredInventory(reservation, Boolean(order.inventoryShipped));
      } else {
        // Pre-migration order — no reservation snapshot exists, fall
        // back to the old deduct-straight-from-Available behavior.
        await legacyDeductOnDelivery(order.products);
      }
      changes.inventoryCompleted = true;
    }

    if (
      newStatus === "Cancelled" &&
      !order.inventoryReleased &&
      !order.inventoryShipped &&
      !order.inventoryCompleted
    ) {
      if (hasReservation) {
        await releaseReservedInventory(reservation);
      }
      changes.inventoryReleased = true;
    }

    const emailChanges = await maybeSendStatusEmail(order, orderId, newStatus);
    Object.assign(changes, emailChanges);

    await Promise.all([orderRef.update(changes), userOrderRef.update(changes)]);

    return NextResponse.json({ success: true, changes });
  } catch (error) {
    console.error("Update-order-status error:", error);
    return NextResponse.json(
      { success: false, message: "Failed to update order status" },
      { status: 500 }
    );
  }
}
