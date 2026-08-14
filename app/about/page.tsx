import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumb from "@/components/Breadcrumb";
import { BadgeCheck, ShieldCheck, Leaf, Truck } from "@/components/Icons";

export const metadata: Metadata = {
  title: "About Us | Aarvya Naturals — Premium Dry Fruits, Coimbatore",

  description:
    "Aarvya Naturals is a Coimbatore-based FSSAI certified brand delivering premium, hygienically packed dry fruits, seeds, honey and healthy snacks across India.",

  alternates: {
    canonical: "/about",
  },
};

const PROMISES = [
  "Premium Quality Products",
  "Hygienic Packing",
  "Trusted Product Selection",
  "Friendly Customer Support",
  "Honest Pricing",
];

const WHY_CHOOSE_US = [
  {
    icon: BadgeCheck,
    title: "Premium Quality",
    description: "Carefully selected products for the best quality.",
  },
  {
    icon: ShieldCheck,
    title: "Hygienically Packed",
    description: "Packed with care to maintain freshness.",
  },
  {
    icon: Leaf,
    title: "Trusted Products",
    description: "Every item is chosen with customer trust in mind.",
  },
  {
    icon: Truck,
    title: "Customer First",
    description: "Friendly support before and after every purchase.",
  },
];

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-gray-50 pb-20">
      <div className="mx-auto max-w-7xl px-6 pt-8">
        <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "About" }]} />

        {/* Title */}
        <div className="mt-5">
          <span className="text-sm font-semibold uppercase tracking-widest text-[#C9A227]">
            About Us
          </span>

          <h1 className="mt-2 text-3xl font-extrabold text-gray-900 sm:text-4xl">
            Grace That Grows With Peace
          </h1>

          <p className="mt-3 max-w-2xl text-gray-500">
            Aarvya Naturals is committed to bringing premium dry fruits,
            healthy seeds and carefully curated healthy products to every
            family with quality, freshness and trust.
          </p>
        </div>

        {/* Our Story + Our Promise */}
        <div className="mt-10 grid gap-8 md:grid-cols-2">
          <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm sm:p-10">
            <h2 className="text-2xl font-bold text-[#0B3C8C]">Our Story</h2>

            <p className="mt-5 leading-8 text-gray-600">
              Aarvya Naturals was born from a passion for offering wholesome,
              premium-quality foods that people can trust. Every product we
              pack or carefully curate is selected with one goal in mind:
              delivering quality without compromise.
            </p>

            <p className="mt-5 leading-8 text-gray-600">
              We believe that healthy living starts with good ingredients,
              honest sourcing and genuine customer relationships.
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-blue-50 p-8 shadow-sm sm:p-10">
            <h2 className="text-2xl font-bold text-[#0B3C8C]">Our Promise</h2>

            <ul className="mt-5 space-y-3">
              {PROMISES.map((item) => (
                <li key={item} className="flex items-start gap-3 text-gray-700">
                  <BadgeCheck size={20} className="mt-0.5 shrink-0 text-green-600" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Why Choose Us */}
        <div className="mt-12">
          <h2 className="text-center text-2xl font-bold text-gray-900 sm:text-3xl">
            Why Choose Aarvya Naturals?
          </h2>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WHY_CHOOSE_US.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
              >
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50">
                  <Icon size={22} className="text-[#0B3C8C]" />
                </div>

                <h3 className="mt-4 text-lg font-bold text-[#0B3C8C]">{title}</h3>
                <p className="mt-2 text-sm text-gray-600">{description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="mt-12 rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm sm:p-14">
          <h2 className="text-2xl font-bold text-[#0B3C8C] sm:text-3xl">
            Experience the Aarvya Difference
          </h2>

          <p className="mx-auto mt-4 max-w-xl text-gray-600">
            Explore our premium collection and discover healthier choices
            for you and your family.
          </p>

          <Link
            href="/products"
            className="mt-8 inline-block rounded-full bg-[#0B3C8C] px-10 py-3.5 font-semibold text-white transition hover:bg-[#082F6D]"
          >
            Explore Products
          </Link>
        </div>
      </div>
    </main>
  );
}
