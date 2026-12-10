import type { MetadataRoute } from "next";
import { getAllProductsFromFirestore, getAllCombosFromFirestore } from "@/lib/firestoreProducts";

const SITE_URL = "https://www.aarvyanaturals.in";

// Refresh the sitemap hourly so newly added products get indexed.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/products`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/combo-offers`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/health-benefits`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/reels`, changeFrequency: "weekly", priority: 0.4 },
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/contact`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/privacy-policy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/terms-and-conditions`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/shipping-policy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/refund-policy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/cancellation-policy`, changeFrequency: "yearly", priority: 0.2 },
  ];

  let productPages: MetadataRoute.Sitemap = [];
  let comboPages: MetadataRoute.Sitemap = [];

  try {
    const products = await getAllProductsFromFirestore();

    productPages = products
      .filter((p) => p.stock !== false)
      .map((product) => ({
        url: `${SITE_URL}/products/${product.slug}`,
        changeFrequency: "weekly",
        priority: 0.8,
      }));
  } catch {
    // If Firestore is briefly unreachable at build time, we'd rather
    // ship a sitemap missing product pages than fail the whole build.
  }

  try {
    const combos = await getAllCombosFromFirestore();

    comboPages = combos.map((combo) => ({
      url: `${SITE_URL}/combo-offers/${combo.slug}`,
      changeFrequency: "weekly",
      priority: 0.8,
    }));
  } catch {
    // Same reasoning as above.
  }

  return [...staticPages, ...productPages, ...comboPages];
}
