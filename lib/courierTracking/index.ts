import type { ShippingProvider } from "./provider";
import { shipwayProvider } from "./providers/shipway";

// Add new providers here as they're built (e.g. TrackingMore) —
// nothing outside this file needs to know which one is active.
const ALL_PROVIDERS: ShippingProvider[] = [shipwayProvider];

/**
 * Returns the first provider whose required env vars are actually
 * set, or null if none are configured yet — which is the expected
 * state until Aarvya signs up with one. Callers must handle null by
 * falling back to fully-manual tracking, never by crashing.
 */
export function getShippingProvider(): ShippingProvider | null {
  return ALL_PROVIDERS.find((p) => p.isConfigured()) ?? null;
}
