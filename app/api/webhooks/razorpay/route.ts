export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { finalizeOrderFromPayment, type CapturedPayment } from "@/lib/finalizeOrder";

/**
 * Razorpay -> Aarvya, server to server.
 *
 * Safety net for paid orders: if the customer's browser never reaches
 * /api/complete-order after paying (closed tab, network drop), this
 * still creates the order from the checkout saved by /api/create-order.
 * If the browser got there first, finalizeOrderFromPayment just finds
 * the existing order and nothing happens twice.
 *
 * Setup (Razorpay Dashboard -> Account & Settings -> Webhooks):
 *   URL:     https://www.aarvyanaturals.in/api/webhooks/razorpay
 *   Secret:  any long random string — put the same value in Vercel as
 *            RAZORPAY_WEBHOOK_SECRET
 *   Events:  payment.captured, order.paid
 *
 * Response codes matter: Razorpay retries anything that isn't 2xx, so
 * we return 200 for events we've handled or deliberately ignore, and
 * 500 only for real failures that are worth retrying.
 */

const HANDLED_EVENTS = new Set(["payment.captured", "order.paid"]);

function isValidSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;

  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
    console.error("Razorpay webhook hit, but RAZORPAY_WEBHOOK_SECRET is not set");
    return NextResponse.json({ ok: false, message: "Webhook not configured" }, { status: 500 });
  }

  // Signature is over the exact raw bytes, so read text, not json().
  const rawBody = await req.text();

  if (!isValidSignature(rawBody, req.headers.get("x-razorpay-signature"))) {
    return NextResponse.json({ ok: false, message: "Invalid signature" }, { status: 401 });
  }

  let event: {
    event?: string;
    payload?: { payment?: { entity?: CapturedPayment } };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, message: "Malformed payload" }, { status: 400 });
  }

  if (!event.event || !HANDLED_EVENTS.has(event.event)) {
    return NextResponse.json({ ok: true, ignored: event.event ?? "unknown" });
  }

  const payment = event.payload?.payment?.entity;
  if (!payment?.id || !payment.order_id) {
    return NextResponse.json({ ok: true, ignored: "no payment entity" });
  }

  try {
    const result = await finalizeOrderFromPayment(payment, "webhook");

    if (!result.ok) {
      // Not ours (e.g. a payment link or a test made outside the
      // site), not captured yet, or an amount mismatch. Retrying
      // won't change any of these, so acknowledge and log.
      console.warn(
        `Razorpay webhook ${event.event} for payment ${payment.id}: ${result.message}`
      );
      return NextResponse.json({ ok: true, skipped: result.reason });
    }

    if (!result.alreadyExisted) {
      console.log(
        `Razorpay webhook created order ${result.orderId} for payment ${payment.id} (browser never completed it)`
      );
    }

    return NextResponse.json({ ok: true, orderId: result.orderId });
  } catch (err) {
    console.error(`Razorpay webhook failed for payment ${payment.id}:`, err);
    // 500 so Razorpay retries later.
    return NextResponse.json({ ok: false, message: "Temporary failure" }, { status: 500 });
  }
}
