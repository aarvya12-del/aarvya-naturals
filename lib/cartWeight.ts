import type { CartItem } from "@/context/CartContext";
import { comboProducts } from "@/data/comboProducts";
import { parseWeightToGrams } from "@/lib/inventoryShared";

// Used when a pack size can't be read (e.g. "1 pack") or a combo's
// contents are unknown, so an order is never counted as weighing nothing.
const UNKNOWN_PACK_GRAMS = 250;
const UNKNOWN_COMBO_GRAMS = 500;

const gramsOf = (label: string) => parseWeightToGrams(label) || UNKNOWN_PACK_GRAMS;

/** Total weight of everything in the cart, in grams. */
export function cartWeightGrams(cart: CartItem[]): number {
  let total = 0;

  for (const item of cart) {
    if (item.type === "product") {
      total += gramsOf(item.variant) * item.quantity;
      continue;
    }

    // Ready-made combo: add up its products (paid + free).
    const combo = comboProducts.find((c) => c.slug === item.slug);
    if (!combo) {
      total += UNKNOWN_COMBO_GRAMS * item.quantity;
      continue;
    }
    for (const part of [...combo.products, ...combo.freeProducts]) {
      total += gramsOf(part.quantity) * item.quantity;
    }
  }

  return total;
}
