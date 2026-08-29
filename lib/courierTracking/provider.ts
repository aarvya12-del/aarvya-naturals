import type { NormalizedShipmentStatus } from "./types";

export type ParsedTrackingEvent = {
  trackingNumber: string;
  status: NormalizedShipmentStatus;
  rawStatus: string;
  location?: string;
  timestamp: string;
  remark?: string;
};

/**
 * Every shipping/tracking aggregator implements this same shape —
 * the webhook route and admin save-tracking route only ever talk to
 * THIS interface, never to a specific provider's SDK directly. To
 * add a new provider, create lib/shipping/providers/<name>.ts
 * implementing this and switch getShippingProvider() to return it.
 */
export interface ShippingProvider {
  readonly name: string;

  /** True only if this provider's required env vars are actually set. */
  isConfigured(): boolean;

  /**
   * Tells the provider to start watching a shipment. Called once,
   * right after the admin saves courier + tracking number.
   */
  registerTracking(courier: string, trackingNumber: string): Promise<void>;

  /**
   * Verifies an incoming webhook request genuinely came from this
   * provider (signature/secret check) — must run BEFORE trusting
   * anything in the payload.
   */
  verifyWebhookSignature(rawBody: string, headers: Headers): boolean;

  /** Parses a verified webhook payload into normalized events. */
  parseWebhookPayload(rawBody: string): ParsedTrackingEvent[];
}
