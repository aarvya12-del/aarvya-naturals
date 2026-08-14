import type { Metadata } from "next";
import ProductsPageClient from "./ProductsPageClient";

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

export default function ProductsPage() {
  return <ProductsPageClient />;
}
