export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import Razorpay from "razorpay";
import { FieldValue } from "firebase-admin/firestore";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseIdToken";
import {
  PENDING_ORDERS,
  finalizeOrderFromPayment,
  isValidCheckoutDetails,
  type CheckoutDetails,
} from "@/lib/finalizeOrder";
import { priceCheckoutOnServer } from "@/lib/serverPricing";

type CompleteOrderBody = Partial<CheckoutDetails> & {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

/**
 * The browser's half of order creation, called right after the
 * customer pays. The Razorpay webhook (/api/webhooks/razorpay) is the
 * other half, and both hand off to lib/finalizeOrder.ts, which
 * guarantees one payment = one order whichever arrives first.
 *
 * Checks done here before trusting anything:
 *  1. The caller's identity comes from a verified Firebase ID token.
 *  2. The Razorpay signature is checked.
 *  3. The payment is re-fetched from Razorpay's own API and its
 *     order id is checked server-to-server.
 *  4. The order is built from the checkout saved by /api/create-order
 *     before payment, never from what the browser sends now. (The
 *     browser's copy is only used for a checkout that started before
 *     this change was deployed and so has no saved copy.)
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

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { success: false, message: "Missing payment details" },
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
    // status/amount from the client, even a signed-looking one.
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    if (payment.order_id !== razorpay_order_id) {
      return NextResponse.json(
        { success: false, message: "Payment does not match this order" },
        { status: 400 }
      );
    }

    // 3. Checkout started before this deploy: no saved copy exists,
    // so save the browser's copy now (once) and carry on as normal.
    const pendingRef = adminDbOnly.collection(PENDING_ORDERS).doc(razorpay_order_id);
    const pendingSnap = await pendingRef.get();
    if (!pendingSnap.exists) {
      const fallback = { customer, address, products, subtotal, shipping, grandTotal };
      if (!isValidCheckoutDetails(fallback)) {
        return NextResponse.json(
          { success: false, message: "Missing or invalid order details" },
          { status: 400 }
        );
      }
      // Re-price on the server here too, so this path can't be used
      // to pay a lower, browser-edited price either.
      const pricing = await priceCheckoutOnServer(fallback.products, fallback.address);
      if (!pricing.ok) {
        return NextResponse.json({ success: false, message: pricing.message }, { status: 400 });
      }
      const priced = pricing.priced;

      await pendingRef.create({
        customer: fallback.customer,
        address: fallback.address,
        products: priced.products,
        subtotal: priced.subtotal,
        shipping: priced.shipping,
        grandTotal: priced.grandTotal,
        userId: uid,
        razorpayOrderId: razorpay_order_id,
        amountPaise: Math.round(priced.grandTotal * 100),
        status: "awaiting_payment",
        createdAt: FieldValue.serverTimestamp(),
      }).catch((err: { code?: number }) => {
        // 6 = ALREADY_EXISTS: the webhook saved it a moment ago. Fine.
        if (err?.code !== 6) throw err;
      });
    } else if (pendingSnap.data()?.userId !== uid) {
      return NextResponse.json(
        { success: false, message: "This payment belongs to a different account" },
        { status: 403 }
      );
    }

    // 4. Create the order (or get the one the webhook already made).
    const result = await finalizeOrderFromPayment(
      {
        id: payment.id,
        order_id: payment.order_id,
        amount: payment.amount,
        status: payment.status,
      },
      "browser"
    );

    if (!result.ok) {
      return NextResponse.json(
        { success: false, message: result.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      orderId: result.orderId,
      alreadyExisted: result.alreadyExisted,
    });
  } catch (error) {
    console.error("Complete-order error:", error);
    return NextResponse.json(
      { success: false, message: "Unable to complete order. Please contact support." },
      { status: 500 }
    );
  }
}
