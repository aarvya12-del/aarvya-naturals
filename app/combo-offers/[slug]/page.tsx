import type { Metadata } from "next";
import { getComboBySlug } from "@/lib/firestoreProducts";
import ComboDetailPageClient from "./ComboDetailPageClient";
import { absoluteUrl } from "@/lib/absoluteUrl";

const SITE_URL = "https://www.aarvyanaturals.in";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const combo = await getComboBySlug(slug);

  if (!combo) {
    return { title: "Combo Not Found | Aarvya Naturals" };
  }

  const title = `${combo.name} | Combo Offer | Aarvya Naturals`;
  const description =
    combo.shortDescription ||
    combo.tagline ||
    `${combo.name} — a premium dry fruits combo pack from Aarvya Naturals, starting at ₹${combo.price}.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/combo-offers/${combo.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/combo-offers/${combo.slug}`,
      images: [{ url: combo.image }],
      type: "website",
    },
  };
}

export default async function ComboDetailPage({ params }: Props) {
  const { slug } = await params;
  const combo = await getComboBySlug(slug);

  const comboJsonLd = combo
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: combo.name,
        description: combo.shortDescription || combo.description,
        image: absoluteUrl(combo.image),
        sku: String(combo.id),
        brand: {
          "@type": "Brand",
          name: "Aarvya Naturals",
        },
        offers: {
          "@type": "Offer",
          url: `${SITE_URL}/combo-offers/${combo.slug}`,
          priceCurrency: "INR",
          price: combo.price,
          availability: "https://schema.org/InStock",
          itemCondition: "https://schema.org/NewCondition",
        },
      }
    : null;

  return (
    <>
      {comboJsonLd && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(comboJsonLd) }}
        />
      )}

      <ComboDetailPageClient />
    </>
  );
}
