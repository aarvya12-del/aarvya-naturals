import type { Metadata } from "next";
import ComboOffersPageClient from "./ComboOffersPageClient";

export const metadata: Metadata = {
  title: "Combo Offers & Gift Hampers | Dry Fruits Combo Packs | Aarvya Naturals",

  description:
    "Save more with our dry fruits combo packs, wellness hampers and gift boxes. Perfect for gifting or everyday healthy snacking — freshly packed and delivered across India.",

  alternates: {
    canonical: "/combo-offers",
  },

  openGraph: {
    title: "Combo Offers & Gift Hampers | Aarvya Naturals",
    description:
      "Save more with our dry fruits combo packs, wellness hampers and gift boxes.",
    url: "https://www.aarvyanaturals.in/combo-offers",
  },
};

export default function ComboOffersPage() {
  return <ComboOffersPageClient />;
}
