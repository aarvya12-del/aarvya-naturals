import type { Metadata } from "next";
import ProductsPageClient from "./ProductsPageClient";
import { unstable_cache } from "next/cache";
import { getAllProductsFromFirestore } from "@/lib/firestoreProducts";
import type { Product } from "@/types/product";

// The product list is sent with the page itself (no more waiting on
// "Loading products…"). It is read from Firestore at most once a minute
// and shared by all visitors, so admin changes still show within a minute.
const getCachedProducts = unstable_cache(
  async () => JSON.parse(JSON.stringify(await getAllProductsFromFirestore())) as Product[],
  ["products-page-list"],
  { revalidate: 60 }
);

export const metadata: Metadata = {
  title: "Buy Dry Fruits, Seeds & Healthy Snacks Online | Aarvya Naturals",

  description:
    "Shop premium almonds, cashews, walnuts, pistachios, dates, seeds, honey and healthy snacks online. Hygienically packed, FSSAI certified, delivered across India from Coimbatore.",

  alternates: {
    canonical: "/products",
  },

  openGraph: {
    title: "Buy Dry Fruits, Seeds & Healthy Snacks Online | Aarvya Naturals",
    description:
      "Shop premium almonds, cashews, walnuts, pistachios, dates, seeds, honey and healthy snacks online.",
    url: "https://www.aarvyanaturals.in/products",
  },
};

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Reading the URL here renders the page per request (so ?category=...
  // is filled in on the server), while the product data stays cached.
  await searchParams;

  let initialProducts: Product[] = [];
  try {
    initialProducts = await getCachedProducts();
  } catch {
    // If Firestore hiccups, the page falls back to loading in the browser.
  }
  return <ProductsPageClient initialProducts={initialProducts} />;
}
