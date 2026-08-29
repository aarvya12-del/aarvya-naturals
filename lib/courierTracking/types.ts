// The courier/aggregator you eventually connect (Shipway, TrackingMore,
// etc.) each has its OWN status vocabulary. Nothing else in the app
// should ever see a raw courier status string — everything reads
// this normalized set instead, so swapping providers later never
// requires touching order logic, only the mapping in normalizeStatus.ts.

export type NormalizedShipmentStatus =
  | "PENDING" // tracking registered, no movement yet
  | "SHIPPED" // picked up / in courier's hands
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "RTO" // return to origin / delivery failed and coming back
  | "CANCELLED"
  | "UNKNOWN"; // provider sent something we don't recognize yet

/**
 * One raw event from the courier, after normalization. Stored on the
 * order (order.trackingEvents) as a growing timeline — never
 * overwritten, only appended to, so the customer/admin can see full
 * history, not just the latest status.
 */
export type ShipmentEvent = {
  /** Stable id used to de-duplicate — see buildEventId() below. */
  id: string;
  status: NormalizedShipmentStatus;
  /** The exact string the provider sent, kept for debugging/support calls. */
  rawStatus: string;
  location?: string;
  /** ISO 8601 string. */
  timestamp: string;
  /** Free-text detail from the courier, if any ("Left Coimbatore hub"). */
  remark?: string;
};

/** Builds a stable per-event id so the same courier event is never applied twice. */
export function buildEventId(trackingNumber: string, rawStatus: string, timestamp: string): string {
  return `${trackingNumber}|${rawStatus}|${timestamp}`;
}

/** The two couriers Aarvya actually ships with today — see courierCodes.ts. */
export type AarvyaCourier = "ST Courier" | "India Post" | "Other";
