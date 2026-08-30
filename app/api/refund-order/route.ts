export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseIdToken";
import { ADMIN_EMAILS } from "@/config/admin";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { releaseReservedInventory, type InventoryReservation } from "@/lib/inventoryAdmin";
import { maybeSendStatusEmail } from "@/lib/orderStatusEmail";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

export async function POST(req: NextRequest) {
  try {
    // 1. Verify the request actually comes from a logged-in admin.
    // This is the real security check — everything else in this
    // route assumes the caller is trustworthy BECAUSE of this step.
    const authHeader = req.headers.get("authorization");
    const idToken = authHeader?.replace("Bearer ", "");

    if (!idToken) {
      return NextResponse.json(
        { success: false, message: "Not authenticated" },
        { status: 401 }
      );
    }

    const decoded = await verifyFirebaseIdToken(idToken);

    if (!decoded.email || !ADMIN_EMAILS.includes(decoded.email)) {
      return NextResponse.json(
        { success: false, message: "Not authorized" },
        { status: 403 }
      );
    }

    // 2. Now safe to process the refund.
    const { orderId, paymentId, amount, reason } = await req.json();

    if (!orderId || !paymentId || !amount) {
      return NextResponse.json(
        { success: false, message: "Missing orderId, paymentId or amount" },
        { status: 400 }
      );
    }

    const orderRef = adminDbOnly.collection("orders").doc(orderId);
    const orderSnap = await orderRef.get();

    if (!orderSnap.exists) {
      return NextResponse.json(
        { success: false, message: "Order not found" },
        { status: 404 }
      );
    }

    const order = orderSnap.data()!;

    const refund = await razorpay.payments.refund(paymentId, {
      amount: Math.round(amount * 100), // paise
      notes: reason ? { reason } : undefined,
    });

    // 3. Money has moved — now update the order and release any
    // reserved stock. This used to happen as a separate client-side
    // write after this route returned, which meant a refund never
    // actually gave the reserved stock back to Available, and never
    // sent the customer a cancellation email — both are fixed by
    // doing it here, in the same trusted request, right after the
    // refund itself succeeds.
    const isFullRefund = amount === order.grandTotal;
    const newPaymentStatus = isFullRefund ? "Refunded" : "Partially Refunded";

    const userOrderRef = adminDbOnly
      .collection("users")
      .doc(order.userId)
      .collection("orders")
      .doc(orderId);

    const changes: Record<string, unknown> = {
      paymentStatus: newPaymentStatus,
      orderStatus: "Cancelled",
      refundAmount: amount,
      refundReason: reason || null,
      refundedAt: new Date().toISOString(),
    };

    // Only release stock if it hasn't already moved past Reserved —
    // once an order has shipped or delivered, a refund doesn't mean
    // the physical stock came back; that's a separate return/RTO
    // flow, not something this route should silently assume.
    if (!order.inventoryShipped && !order.inventoryCompleted && !order.inventoryReleased) {
      const reservation: InventoryReservation = order.inventoryReservation ?? {};
      if (Object.keys(reservation).length > 0) {
        await releaseReservedInventory(reservation);
      }
      changes.inventoryReleased = true;
    }

    const emailChanges = await maybeSendStatusEmail(order, orderId, "Cancelled");
    Object.assign(changes, emailChanges);

    await Promise.all([orderRef.update(changes), userOrderRef.update(changes)]);

    return NextResponse.json({ success: true, refund, changes });
  } catch (error) {
    console.error("Refund Error:", error);

    return NextResponse.json(
      { success: false, message: "Refund failed. Check server logs." },
      { status: 500 }
    );
  }
}

