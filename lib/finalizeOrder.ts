// One place that turns a captured Razorpay payment into an Aarvya
// order. Called from two directions:
//
//   1. /api/complete-order — the customer's browser, right after they
//      pay (the fast path, used almost every time).
//   2. /api/webhooks/razorpay — Razorpay's own server, a few seconds
//      later. This is the safety net for when the browser never comes
//      back (closed tab, dead network, phone locked mid-payment): the
//      money was taken, so the order must still be created.
//
// Both can arrive at the same moment, so creation is guarded by a
// Firestore transaction on the pendingOrders/{razorpayOrderId} doc:
// whichever call commits first creates the order, the other one sees
// status "completed" and just returns the same orderId. A payment can
// never produce two orders.
//
// The checkout details (customer, address, cart, totals) are saved to
// pendingOrders by /api/create-order BEFORE the customer pays, which is
// what lets the webhook build the order with no browser involved.

import { FieldValue } from "firebase-admin/firestore";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { reserveInventoryForOrder } from "@/lib/inventoryAdmin";
import {
  sendAdminOrderNotification,
  sendOrderConfirmationEmail,
} from "@/lib/notifications";
import type { CartItem } from "@/context/CartContext";

export const PENDING_ORDERS = "pendingOrders";

export type CheckoutDetails = {
  customer: { name: string; email: string; mobile: string };
  address: {
    house: string;
    street: string;
    area: string;
    city: string;
    state: string;
    pincode: string;
    latitude?: number;
    longitude?: number;
  };
  products: CartItem[];
  subtotal: number;
  shipping: number;
  grandTotal: number;
};

export type PendingOrder = CheckoutDetails & {
  userId: string;
  razorpayOrderId: string;
  amountPaise: number;
  status: "awaiting_payment" | "completed";
  orderId?: string;
  createdAt: unknown;
};

/** The parts of a Razorpay payment entity this file relies on. */
export type CapturedPayment = {
  id: string;
  order_id: string;
  amount: number | string;
  status: string;
};

export type FinalizeResult =
  | { ok: true; orderId: string; alreadyExisted: boolean }
  | { ok: false; reason: "no_pending_order" | "not_captured" | "amount_mismatch"; message: string };

/** Basic shape check, so a malformed checkout never reaches Razorpay. */
export function isValidCheckoutDetails(d: unknown): d is CheckoutDetails {
  const c = d as CheckoutDetails;
  return Boolean(
    c &&
      c.customer?.name &&
      c.customer?.email &&
      c.customer?.mobile &&
      c.address?.house !== undefined &&
      c.address?.city &&
      c.address?.state &&
      c.address?.pincode &&
      Array.isArray(c.products) &&
      c.products.length > 0 &&
      typeof c.subtotal === "number" &&
      typeof c.shipping === "number" &&
      typeof c.grandTotal === "number" &&
      Number.isFinite(c.grandTotal) &&
      c.grandTotal > 0
  );
}

export async function finalizeOrderFromPayment(
  payment: CapturedPayment,
  source: "browser" | "webhook"
): Promise<FinalizeResult> {
  if (payment.status !== "captured") {
    return {
      ok: false,
      reason: "not_captured",
      message: `Payment not captured (status: ${payment.status})`,
    };
  }

  const pendingRef = adminDbOnly.collection(PENDING_ORDERS).doc(payment.order_id);

  const outcome = await adminDbOnly.runTransaction(async (tx) => {
    // ---- reads (Firestore needs every read before any write) ----
    const pendingSnap = await tx.get(pendingRef);
    if (!pendingSnap.exists) {
      return { kind: "no_pending" as const };
    }

    const pending = pendingSnap.data() as PendingOrder;

    if (pending.status === "completed" && pending.orderId) {
      return { kind: "existing" as const, orderId: pending.orderId };
    }

    // Orders created before this change have no pendingOrders entry
    // marked completed, so also check for an order already holding
    // this payment id.
    const legacy = await tx.get(
      adminDbOnly
        .collection("orders")
        .where("razorpayPaymentId", "==", payment.id)
        .limit(1)
    );
    if (!legacy.empty) {
      tx.update(pendingRef, { status: "completed", orderId: legacy.docs[0].id });
      return { kind: "existing" as const, orderId: legacy.docs[0].id };
    }

    if (Number(payment.amount) !== pending.amountPaise) {
      return { kind: "amount_mismatch" as const };
    }

    // reserveInventoryForOrder does its own reads first, then writes.
    const { reservation, shortfalls } = await reserveInventoryForOrder(tx, pending.products);

    // ---- writes ----
    const orderRef = adminDbOnly.collection("orders").doc();
    const userOrderRef = adminDbOnly
      .collection("users")
      .doc(pending.userId)
      .collection("orders")
      .doc(orderRef.id);

    const { latitude, longitude, ...restAddress } = pending.address;

    const orderData = {
      userId: pending.userId,
      customer: pending.customer,
      address: {
        ...restAddress,
        ...(latitude !== undefined && longitude !== undefined ? { latitude, longitude } : {}),
      },
      products: pending.products,
      subtotal: pending.subtotal,
      shipping: pending.shipping,
      grandTotal: pending.grandTotal,
      razorpayOrderId: payment.order_id,
      razorpayPaymentId: payment.id,
      paymentStatus: "Paid",
      orderStatus: "Confirmed",
      tracking: null,
      inventoryReservation: reservation,
      inventoryShortfalls: shortfalls,
      inventoryShipped: false,
      inventoryCompleted: false,
      inventoryReleased: false,
      // Which path actually created the order — handy when checking
      // how often the webhook had to step in.
      createdVia: source,
      createdAt: new Date(),
    };

    tx.set(orderRef, orderData);
    tx.set(userOrderRef, orderData);
    tx.update(pendingRef, {
      status: "completed",
      orderId: orderRef.id,
      completedAt: FieldValue.serverTimestamp(),
    });

    return {
      kind: "created" as const,
      orderId: orderRef.id,
      pending,
      shortfalls,
    };
  });

  if (outcome.kind === "no_pending") {
    return {
      ok: false,
      reason: "no_pending_order",
      message: "No saved checkout found for this payment",
    };
  }

  if (outcome.kind === "amount_mismatch") {
    return {
      ok: false,
      reason: "amount_mismatch",
      message: "Payment amount does not match order total",
    };
  }

  if (outcome.kind === "existing") {
    return { ok: true, orderId: outcome.orderId, alreadyExisted: true };
  }

  if (outcome.shortfalls.length > 0) {
    console.warn(`Order ${outcome.orderId} has inventory shortfalls:`, outcome.shortfalls);
  }

  // Only the call that actually created the order sends the emails,
  // so the customer and admin get exactly one confirmation each.
  await sendConfirmationEmails(outcome.orderId, payment.id, outcome.pending);

  return { ok: true, orderId: outcome.orderId, alreadyExisted: false };
}

async function sendConfirmationEmails(orderId: string, paymentId: string, p: PendingOrder) {
  const a = p.address;
  const data = {
    customerName: p.customer.name,
    customerEmail: p.customer.email,
    customerMobile: p.customer.mobile,
    customerAddress: [a.house, a.street, a.area, a.city, a.state]
      .filter(Boolean)
      .join(", ")
      .concat(` - ${a.pincode}`),
    paymentId,
    orderId,
    total: p.grandTotal,
    items: p.products.map((item) => ({
      name: item.name,
      variant: item.variant,
      quantity: item.quantity,
      price: item.price,
    })),
  };

  // Independent: a bad customer email must never stop the admin
  // hearing about the order, and vice versa.
  const [customer, admin] = await Promise.allSettled([
    sendOrderConfirmationEmail(data),
    sendAdminOrderNotification(data),
  ]);

  if (customer.status === "rejected") {
    console.error(`Customer confirmation email failed for ${orderId}:`, customer.reason);
  }
  if (admin.status === "rejected") {
    console.error(`Admin order notification failed for ${orderId}:`, admin.reason);
  }
}
