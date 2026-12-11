// Server-side price check for checkout.
//
// The cart lives in the customer's browser, and each cart item carries
// the price it had when it was added. Anyone can edit that (browser
// dev tools), so the browser's prices and totals are never trusted for
// payment. This recomputes every line from the prices in Firestore,
// then recomputes shipping with the same calculateShipping() the
// checkout page uses, and returns the totals to charge.

import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { calculateShipping } from "@/lib/shipping";
import { cartWeightGrams } from "@/lib/cartWeight";
import { isTemporarilyHidden } from "@/lib/firestoreProducts";
import type { CartItem } from "@/context/CartContext";
import type { Product } from "@/types/product";
import type { ComboProduct } from "@/data/comboProducts";

const MAX_QUANTITY_PER_LINE = 100;

export type PricedCheckout = {
  products: CartItem[];
  subtotal: number;
  shipping: number;
  grandTotal: number;
};

export type PricingResult =
  | { ok: true; priced: PricedCheckout }
  | { ok: false; message: string };

export async function priceCheckoutOnServer(
  cart: CartItem[],
  address: { state: string; city?: string; pincode?: string }
): Promise<PricingResult> {
  if (!Array.isArray(cart) || cart.length === 0) {
    return { ok: false, message: "Your cart is empty." };
  }

  // Fetch each product/combo once, even if it's in the cart twice
  // (e.g. two pack sizes of the same product).
  const productSlugs = [...new Set(cart.filter((i) => i.type === "product").map((i) => i.slug))];
  const comboSlugs = [...new Set(cart.filter((i) => i.type === "combo").map((i) => i.slug))];

  const [productSnaps, comboSnaps] = await Promise.all([
    Promise.all(productSlugs.map((s) => adminDbOnly.collection("products").doc(s).get())),
    Promise.all(comboSlugs.map((s) => adminDbOnly.collection("combos").doc(s).get())),
  ]);

  const products = new Map<string, Product>();
  productSnaps.forEach((snap, i) => {
    if (snap.exists) products.set(productSlugs[i], snap.data() as Product);
  });

  const combos = new Map<string, ComboProduct>();
  comboSnaps.forEach((snap, i) => {
    if (snap.exists) combos.set(comboSlugs[i], snap.data() as ComboProduct);
  });

  const priced: CartItem[] = [];

  for (const item of cart) {
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY_PER_LINE) {
      return { ok: false, message: `Invalid quantity for ${item.name ?? "an item"}.` };
    }

    if (item.type === "product") {
      const product = products.get(item.slug);
      if (!product || isTemporarilyHidden(product)) {
        return {
          ok: false,
          message: `${item.name ?? "An item"} is no longer available. Please remove it from your cart.`,
        };
      }

      const variant = product.variants?.find((v) => v.weight === item.variant);
      if (!variant || typeof variant.price !== "number") {
        return {
          ok: false,
          message: `The ${item.variant} pack of ${product.name} is no longer available. Please remove it and add it again.`,
        };
      }

      priced.push({
        ...item,
        id: product.id,
        name: product.name,
        image: product.image,
        variant: variant.weight,
        price: variant.price,
        quantity,
      });
      continue;
    }

    if (item.type === "combo") {
      const combo = combos.get(item.slug);
      if (!combo || typeof combo.price !== "number") {
        return {
          ok: false,
          message: `${item.name ?? "A combo"} is no longer available. Please remove it from your cart.`,
        };
      }

      priced.push({
        ...item,
        id: combo.id,
        name: combo.name,
        image: combo.image,
        variant: item.variant || "Combo Pack",
        price: combo.price,
        quantity,
      });
      continue;
    }

    return { ok: false, message: "Your cart has an item we don't recognise. Please refresh and try again." };
  }

  const subtotal = priced.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const shipping = calculateShipping(
    cartWeightGrams(priced),
    subtotal,
    address.state,
    address.city,
    address.pincode
  ).charge;

  return {
    ok: true,
    priced: { products: priced, subtotal, shipping, grandTotal: subtotal + shipping },
  };
}

/** True if two rupee amounts are the same to the paisa. */
export function sameAmount(a: number, b: number): boolean {
  return Math.round(a * 100) === Math.round(b * 100);
}
