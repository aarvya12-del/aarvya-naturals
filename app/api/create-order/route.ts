import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { FieldValue } from "firebase-admin/firestore";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseIdToken";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import {
  PENDING_ORDERS,
  isValidCheckoutDetails,
  type CheckoutDetails,
} from "@/lib/finalizeOrder";
import { priceCheckoutOnServer, sameAmount } from "@/lib/serverPricing";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    // Only signed-in customers can start a payment — an order can only
    // be saved against an account, so never take money from a guest.
    const authHeader = req.headers.get("authorization") || "";
    const idToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : "";

    if (!idToken) {
      return NextResponse.json(
        { success: false, message: "Please log in to place an order." },
        { status: 401 }
      );
    }

    let uid: string;
    try {
      const decoded = await verifyFirebaseIdToken(idToken);
      uid = decoded.uid;
    } catch {
      return NextResponse.json(
        { success: false, message: "Your session has expired. Please log in again." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const checkout: CheckoutDetails | undefined = body.checkout;

    // The full checkout (customer, address, cart, totals) is saved
    // BEFORE payment, so the Razorpay webhook can still create the
    // order if the customer's browser never comes back after paying.
    // See lib/finalizeOrder.ts.
    if (!isValidCheckoutDetails(checkout)) {
      return NextResponse.json(
        { success: false, message: "Missing or invalid checkout details" },
        { status: 400 }
      );
    }

    // Never charge what the browser says. Re-price every item from
    // Firestore and recompute shipping (lib/serverPricing.ts).
    const pricing = await priceCheckoutOnServer(checkout.products, checkout.address);
    if (!pricing.ok) {
      return NextResponse.json({ success: false, message: pricing.message }, { status: 400 });
    }
    const priced = pricing.priced;

    // Prices can change while something sits in a cart. Tell the
    // customer the real total and let them confirm before paying.
    if (!sameAmount(priced.grandTotal, checkout.grandTotal) && body.acceptServerPrices !== true) {
      return NextResponse.json(
        {
          success: false,
          priceChanged: true,
          message: "Some prices have changed since you added these items.",
          subtotal: priced.subtotal,
          shipping: priced.shipping,
          grandTotal: priced.grandTotal,
          clientGrandTotal: checkout.grandTotal,
        },
        { status: 409 }
      );
    }

    const amountPaise = Math.round(priced.grandTotal * 100);

    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `receipt_${Date.now()}`,
      notes: { uid },
    });

    await adminDbOnly.collection(PENDING_ORDERS).doc(order.id).set({
      customer: checkout.customer,
      address: checkout.address,
      // Server-priced lines and totals, never the browser's.
      products: priced.products,
      subtotal: priced.subtotal,
      shipping: priced.shipping,
      grandTotal: priced.grandTotal,
      userId: uid,
      razorpayOrderId: order.id,
      amountPaise,
      status: "awaiting_payment",
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json(order);
  } catch (error) {
    console.error("Razorpay Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create order",
      },
      {
        status: 500,
      }
    );
  }
}