export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import Razorpay from "razorpay";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseIdToken";
import { reserveInventoryForOrder } from "@/lib/inventoryAdmin";
import type { CartItem } from "@/context/CartContext";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

type CompleteOrderBody = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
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

/**
 * Replaces the old client-side lib/saveOrder.ts. This is the ONLY
 * place an order can be created — Firestore rules no longer allow
 * the browser to write to `orders` or `users/{uid}/orders` at all
 * (see firestore.rules). Everything here runs with the trusted
 * Admin SDK, so:
 *
 *  1. The caller's identity comes from a verified Firebase ID
 *     token, never a client-supplied userId.
 *  2. The Razorpay signature is checked (same as /api/verify-payment).
 *  3. The payment is independently re-fetched from Razorpay's own
 *     API and its status/amount/order-id are checked server-to-
 *     server — never trusting the frontend's "payment succeeded"
 *     callback on its own, since that can be spoofed or replayed.
 *  4. If an order for this exact razorpay_payment_id already
 *     exists, its id is returned as-is instead of creating a
 *     second one — protects against a retried/duplicated callback.
 *  5. Inventory reservation and the order write happen inside ONE
 *     Firestore transaction, so a payment is never recorded as an
 *     order without its stock being reserved, or vice versa.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const idToken = authHeader?.replace("Bearer ", "");

    if (!idToken) {
      return NextResponse.json(
        { success: false, message: "Not authenticated" },
        { status: 401 }
      );
    }

    let uid: string;
    try {
      const decoded = await verifyFirebaseIdToken(idToken);
      uid = decoded.uid;
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid or expired session" },
        { status: 401 }
      );
    }

    const body = (await req.json()) as CompleteOrderBody;
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      customer,
      address,
      products,
      subtotal,
      shipping,
      grandTotal,
    } = body;

    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature ||
      !customer ||
      !address ||
      !Array.isArray(products) ||
      products.length === 0 ||
      typeof grandTotal !== "number" ||
      grandTotal <= 0
    ) {
      return NextResponse.json(
        { success: false, message: "Missing or invalid order details" },
        { status: 400 }
      );
    }

    // 1. Signature check (identical to /api/verify-payment).
    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (generatedSignature !== razorpay_signature) {
      return NextResponse.json(
        { success: false, message: "Payment verification failed" },
        { status: 400 }
      );
    }

    // 2. Re-fetch the payment from Razorpay directly — never trust
    // amount/status from the client, even a signed-looking one.
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    if (payment.order_id !== razorpay_order_id) {
      return NextResponse.json(
        { success: false, message: "Payment does not match this order" },
        { status: 400 }
      );
    }

    if (payment.status !== "captured") {
      return NextResponse.json(
        { success: false, message: `Payment not captured (status: ${payment.status})` },
        { status: 400 }
      );
    }

    const expectedPaise = Math.round(grandTotal * 100);
    if (Number(payment.amount) !== expectedPaise) {
      return NextResponse.json(
        { success: false, message: "Payment amount does not match order total" },
        { status: 400 }
      );
    }

    // 3. Idempotency — a retried callback or double-click must never
    // create a second order for the same payment.
    const existing = await adminDbOnly
      .collection("orders")
      .where("razorpayPaymentId", "==", razorpay_payment_id)
      .limit(1)
      .get();

    if (!existing.empty) {
      return NextResponse.json({
        success: true,
        orderId: existing.docs[0].id,
        alreadyExisted: true,
      });
    }

    // 4. Reserve inventory and write the order atomically.
    const orderRef = adminDbOnly.collection("orders").doc();
    const userOrderRef = adminDbOnly
      .collection("users")
      .doc(uid)
      .collection("orders")
      .doc(orderRef.id);

    const { latitude, longitude, ...restAddress } = address;

    const shortfalls = await adminDbOnly.runTransaction(async (tx) => {
      const { reservation, shortfalls } = await reserveInventoryForOrder(tx, products);

      const orderData = {
        userId: uid,
        customer,
        address: {
          ...restAddress,
          ...(latitude !== undefined && longitude !== undefined
            ? { latitude, longitude }
            : {}),
        },
        products,
        subtotal,
        shipping,
        grandTotal,
        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        paymentStatus: "Paid",
        orderStatus: "Confirmed",
        tracking: null,
        inventoryReservation: reservation,
        inventoryShortfalls: shortfalls,
        inventoryShipped: false,
        inventoryCompleted: false,
        inventoryReleased: false,
        createdAt: new Date(),
      };

      tx.set(orderRef, orderData);
      tx.set(userOrderRef, orderData);

      return shortfalls;
    });

    if (shortfalls.length > 0) {
      console.warn(`Order ${orderRef.id} has inventory shortfalls:`, shortfalls);
    }

    return NextResponse.json({ success: true, orderId: orderRef.id });
  } catch (error) {
    console.error("Complete-order error:", error);
    return NextResponse.json(
      { success: false, message: "Unable to complete order. Please contact support." },
      { status: 500 }
    );
  }
}
