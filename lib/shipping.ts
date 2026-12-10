import {
  GRACE_WEIGHT_GRAMS,
  PACKING_WEIGHT_GRAMS,
  SHIPPING_ZONES,
} from "@/config/shippingZones";

import {
  BASE_ZONE_CHARGE,
  FREE_DELIVERY_THRESHOLD,
  PREFERRED_ZONE_CHARGE,
  isBaseZone,
  isPreferredZone,
} from "@/config/freeDeliveryZones";

export type ShippingResult = {
  zone: string;
  charge: number;
  estimatedDays: string;

  // Weight-based areas only. Both are 0 for our flat-rate nearby zones.
  billedKg: number; // weight rounded UP to a whole kg
  ratePerKg: number;

  // Only our nearby delivery zones (flat ₹30 / ₹50) get free delivery
  // above the threshold.
  freeDeliveryEligible: boolean;
  freeDeliveryUnlocked: boolean;
  freeDeliveryThreshold: number;
  amountRemaining: number;

  message: string; // e.g. "2 kg × ₹90 per kg"
};

/**
 * Whole kilograms billed: rounded up, minimum 1, with a small grace
 * (GRACE_WEIGHT_GRAMS) so e.g. 1.05 kg is still billed as 1 kg.
 * 1.75 kg → 2, 1 kg → 1, 1.1 kg → 1 (grace 100 g), 1.15 kg → 2.
 */
export function billedKgFromGrams(weightGrams: number): number {
  const grams = Math.max(0, weightGrams) + PACKING_WEIGHT_GRAMS;
  return Math.max(1, Math.ceil((grams - GRACE_WEIGHT_GRAMS) / 1000 - 1e-9));
}

export function calculateShipping(
  weightGrams: number,
  subtotal: number,
  state: string,
  city?: string,
  pincode?: string
): ShippingResult {
  const cityKey = city?.trim().toLowerCase() ?? "";
  const stateKey = state?.trim().toLowerCase() ?? "";
  const pin = pincode?.trim() ?? "";

  //---------------------------------------
  // OUR NEARBY DELIVERY ZONES — flat charge, free above the threshold.
  // (Not weight-based: we deliver these ourselves.)
  //---------------------------------------

  const nearby = pin
    ? isBaseZone(pin)
      ? { name: "Base Delivery Zone", charge: BASE_ZONE_CHARGE }
      : isPreferredZone(pin)
      ? { name: "Preferred Delivery Zone", charge: PREFERRED_ZONE_CHARGE }
      : null
    : null;

  if (nearby) {
    const amountRemaining = Math.max(FREE_DELIVERY_THRESHOLD - subtotal, 0);
    const unlocked = subtotal >= FREE_DELIVERY_THRESHOLD;

    return {
      zone: nearby.name,
      charge: unlocked ? 0 : nearby.charge,
      estimatedDays: "Same Day / Next Day",

      billedKg: 0,
      ratePerKg: 0,

      freeDeliveryEligible: true,
      freeDeliveryUnlocked: unlocked,
      freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
      amountRemaining,

      message: unlocked
        ? "🎉 Congratulations! You've unlocked FREE Delivery."
        : `🎁 Add products worth ₹${amountRemaining} more to enjoy FREE Delivery.`,
    };
  }

  //---------------------------------------
  // EVERYWHERE ELSE — charged by weight.
  // Coimbatore city → then the state → otherwise rest of India.
  //---------------------------------------

  let zone = SHIPPING_ZONES.find((z) => z.id === "rest-of-india")!;

  if (cityKey === "coimbatore") {
    zone = SHIPPING_ZONES.find((z) => z.id === "coimbatore")!;
  } else {
    const byState = SHIPPING_ZONES.find((z) =>
      z.states.some((s) => s.toLowerCase() === stateKey)
    );
    if (byState) zone = byState;
  }

  const billedKg = billedKgFromGrams(weightGrams);

  return {
    zone: zone.name,
    charge: billedKg * zone.ratePerKg,
    estimatedDays: zone.estimatedDays,

    billedKg,
    ratePerKg: zone.ratePerKg,

    freeDeliveryEligible: false,
    freeDeliveryUnlocked: false,
    freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
    amountRemaining: 0,

    message: `${billedKg} kg × ₹${zone.ratePerKg} per kg`,
  };
}
