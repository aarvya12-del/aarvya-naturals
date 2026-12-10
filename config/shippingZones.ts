/**
 * SHIPPING IS CHARGED BY WEIGHT.
 *
 *   charge = ratePerKg of the delivery area × cart weight in kg,
 *            rounded UP to a whole kg (1.75 kg is billed as 2 kg),
 *            but with a small grace (see GRACE_WEIGHT_GRAMS below).
 *
 * To change a rate, just change the number in `ratePerKg` below.
 *
 * EXCEPTION: the nearby pincodes we deliver ourselves (config/
 * freeDeliveryZones.ts) are NOT by weight: flat ₹30 / ₹50, and free
 * above ₹500.
 */

export type ShippingZone = {
  id: string;
  name: string;
  states: string[];
  ratePerKg: number; // ₹ per kg (per whole kg, rounded up)
  estimatedDays: string;
};

// Weight of the box / packing added to every parcel before rounding up.
// 0 = products only. Set e.g. 100 if the courier weighs the packed parcel.
export const PACKING_WEIGHT_GRAMS = 0;

// Leniency: a little weight over a whole kg is ignored, so the
// customer isn't charged a whole extra kg for a tiny overage.
// With 100: 1.1 kg is billed as 1 kg, 1.101 kg as 2 kg.
// Set to 0 for strict rounding up.
export const GRACE_WEIGHT_GRAMS = 100;

export const SHIPPING_ZONES: ShippingZone[] = [
  {
    id: "coimbatore",
    name: "Coimbatore",
    states: ["Coimbatore"],
    ratePerKg: 60,
    estimatedDays: "Same Day / Next Day",
  },

  {
    id: "tamil-nadu",
    name: "Tamil Nadu",
    states: ["Tamil Nadu"],
    ratePerKg: 80,
    estimatedDays: "2–3 Business Days",
  },

  {
    id: "kerala",
    name: "Kerala",
    states: ["Kerala"],
    ratePerKg: 90,
    estimatedDays: "3–4 Business Days",
  },

  {
    id: "karnataka",
    name: "Karnataka",
    states: ["Karnataka"],
    ratePerKg: 90,
    estimatedDays: "3–4 Business Days",
  },

  // TEMPORARY rate — replace with the courier's real per-kg rate.
  {
    id: "andhra-telangana",
    name: "Andhra Pradesh & Telangana",
    states: ["Andhra Pradesh", "Telangana"],
    ratePerKg: 120,
    estimatedDays: "4–5 Business Days",
  },

  // TEMPORARY rate — replace with the courier's real per-kg rate.
  {
    id: "rest-of-india",
    name: "Rest of India",
    states: [],
    ratePerKg: 150,
    estimatedDays: "5–7 Business Days",
  },
];
