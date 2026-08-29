import type { NormalizedShipmentStatus } from "./types";

// ⚠️ VERIFY AGAINST THE REAL PROVIDER'S DOCS BEFORE GOING LIVE.
// These are the commonly-documented status strings for Shipway and
// TrackingMore as of when this was written — written from public
// documentation, not a live account (Aarvya doesn't have one yet).
// Once you sign up, check your provider's actual webhook payload
// against this list and adjust — providers do change their wording.

const SHIPWAY_STATUS_MAP: Record<string, NormalizedShipmentStatus> = {
  "pickup pending": "PENDING",
  "pickup generated": "PENDING",
  "shipped": "SHIPPED",
  "picked up": "SHIPPED",
  "in transit": "IN_TRANSIT",
  "reached destination hub": "IN_TRANSIT",
  "out for delivery": "OUT_FOR_DELIVERY",
  "delivered": "DELIVERED",
  "rto initiated": "RTO",
  "rto delivered": "RTO",
  "return to origin": "RTO",
  "cancelled": "CANCELLED",
  "cancelled by customer": "CANCELLED",
};

const TRACKINGMORE_STATUS_MAP: Record<string, NormalizedShipmentStatus> = {
  "pending": "PENDING",
  "notfound": "UNKNOWN",
  "transit": "IN_TRANSIT",
  "pickup": "SHIPPED",
  "delivered": "DELIVERED",
  "expired": "UNKNOWN",
  "undelivered": "OUT_FOR_DELIVERY",
  "exception": "UNKNOWN",
  "inforeceived": "PENDING",
};

/**
 * India Post itself doesn't expose a public tracking API — its
 * statuses only reach us relayed through whichever aggregator you
 * pick, already translated into that aggregator's own vocabulary
 * above. This map exists in case a provider ever passes India
 * Post's native EMS/Speed Post status text through unchanged
 * instead of normalizing it themselves.
 */
const INDIA_POST_RAW_STATUS_MAP: Record<string, NormalizedShipmentStatus> = {
  "booked": "PENDING",
  "in transit": "IN_TRANSIT",
  "arrived at destination office": "IN_TRANSIT",
  "out for delivery": "OUT_FOR_DELIVERY",
  "delivered": "DELIVERED",
  "item returned": "RTO",
};

export type ProviderName = "shipway" | "trackingmore" | "india_post_raw";

export function normalizeStatus(provider: ProviderName, rawStatus: string): NormalizedShipmentStatus {
  const key = rawStatus.trim().toLowerCase();

  const map =
    provider === "shipway"
      ? SHIPWAY_STATUS_MAP
      : provider === "trackingmore"
      ? TRACKINGMORE_STATUS_MAP
      : INDIA_POST_RAW_STATUS_MAP;

  return map[key] ?? "UNKNOWN";
}
