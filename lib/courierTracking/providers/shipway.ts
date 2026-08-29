// Shipway adapter.
//
// ⚠️ WRITTEN FROM PUBLIC DOCUMENTATION, NOT A LIVE ACCOUNT — Aarvya
// doesn't have a Shipway account yet. The endpoint paths, exact
// request/response shape, and webhook signature scheme below are a
// best-effort based on Shipway's publicly documented API and should
// be checked against your actual account's API docs (Shipway ->
// Settings -> API) before this goes live. The registerTracking()
// endpoint path in particular is the one most likely to need
// adjusting — Shipway's "push order" and "add tracking" APIs have
// had more than one version.
//
// Needs 3 env vars once you sign up:
//   SHIPWAY_USERNAME       — your Shipway account email
//   SHIPWAY_LICENSE_KEY    — API license key, from Settings -> API
//   SHIPWAY_WEBHOOK_SECRET — shared secret you set when configuring
//                            the webhook URL in Shipway's dashboard

import crypto from "crypto";
import type { ShippingProvider, ParsedTrackingEvent } from "../provider";
import { normalizeStatus } from "../normalizeStatus";
import { COURIER_CODES } from "../courierCodes";

const SHIPWAY_API_BASE = "https://app.shipway.com/api/v2";

export const shipwayProvider: ShippingProvider = {
  name: "shipway",

  isConfigured() {
    return Boolean(
      process.env.SHIPWAY_USERNAME &&
        process.env.SHIPWAY_LICENSE_KEY &&
        process.env.SHIPWAY_WEBHOOK_SECRET
    );
  },

  async registerTracking(courier, trackingNumber) {
    const carrierCode = COURIER_CODES[courier];
    if (!carrierCode || carrierCode.startsWith("TODO_")) {
      throw new Error(
        `No Shipway carrier code configured for "${courier}" — fill in lib/shipping/courierCodes.ts`
      );
    }

    const auth = Buffer.from(
      `${process.env.SHIPWAY_USERNAME}:${process.env.SHIPWAY_LICENSE_KEY}`
    ).toString("base64");

    const res = await fetch(`${SHIPWAY_API_BASE}/addtrackingorder`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        carrier_id: carrierCode,
        awb: trackingNumber,
      }),
    });

    if (!res.ok) {
      throw new Error(`Shipway registerTracking failed: ${res.status} ${await res.text()}`);
    }
  },

  verifyWebhookSignature(rawBody, headers) {
    const secret = process.env.SHIPWAY_WEBHOOK_SECRET;
    if (!secret) return false;

    // Shipway signs webhooks with an HMAC-SHA256 of the raw body,
    // sent in a custom header — confirm the exact header name in
    // your account's webhook settings and adjust if different.
    const signature = headers.get("x-shipway-signature") ?? "";
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    // Constant-time comparison to avoid a timing side-channel.
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },

  parseWebhookPayload(rawBody): ParsedTrackingEvent[] {
    const payload = JSON.parse(rawBody);

    // Shipway typically sends either a single event object or an
    // array of them under a "data"/"tracking" key depending on
    // whether it's a one-off push or a batch sync — normalize both
    // shapes into an array here.
    const rawEvents: unknown[] = Array.isArray(payload) ? payload : payload.data ?? [payload];

    type RawShipwayEvent = {
      awb?: string;
      tracking_number?: string;
      current_status?: string;
      status?: string;
      current_location?: string;
      timestamp?: string;
      remark?: string;
    };

    return rawEvents
      .filter((e): e is RawShipwayEvent => {
        const ev = e as RawShipwayEvent;
        return Boolean(ev?.awb || ev?.tracking_number);
      })
      .map((e) => ({
        trackingNumber: (e.awb ?? e.tracking_number)!,
        status: normalizeStatus("shipway", e.current_status ?? e.status ?? ""),
        rawStatus: e.current_status ?? e.status ?? "unknown",
        location: e.current_location ?? undefined,
        timestamp: e.timestamp ?? new Date().toISOString(),
        remark: e.remark ?? undefined,
      }));
  },
};
