import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumb from "@/components/Breadcrumb";
import { Leaf, Heart, ShieldCheck, Package } from "@/components/Icons";

export const metadata: Metadata = {
  title: "Health Benefits of Dry Fruits, Seeds & Honey | Aarvya Naturals",

  description:
    "Learn the health benefits of dry fruits, seeds, honey and healthy snacks, plus tips for adding them to your everyday diet — from Aarvya Naturals.",

  alternates: {
    canonical: "/health-benefits",
  },
};

const CATEGORIES = [
  {
    title: "Dry Fruits",
    emoji: "🌰",
    intro:
      "Almonds, cashews, walnuts, pistachios and raisins are naturally energy-dense and make a convenient everyday snack.",
    points: [
      "A good source of plant protein and dietary fibre",
      "Contain unsaturated fats, often used as a healthier alternative to fried snacks",
      "Compact and easy to carry — a practical between-meal option",
      "Naturally sweet, which can help satisfy sugar cravings without added sugar",
    ],
  },
  {
    title: "Seeds",
    emoji: "🌱",
    intro:
      "Pumpkin, sunflower, flax and chia seeds are small in size but packed with nutrients, and easy to add to your existing meals.",
    points: [
      "Rich in fibre, which supports regular digestion",
      "Contain plant-based omega fatty acids",
      "Easy to sprinkle over salads, smoothies, curd or oatmeal",
      "A light, crunchy addition that doesn't overpower a dish",
    ],
  },
  {
    title: "Honey",
    emoji: "🍯",
    intro:
      "Our honey and honey-based combinations are a natural alternative to refined sugar in everyday cooking and drinks.",
    points: [
      "A natural sweetener that can be used in tea, warm water or recipes",
      "Often paired with nuts (like Honey Amla or Honey Fig) for a rounded snack",
      "Minimally processed to retain natural flavour",
    ],
  },
  {
    title: "Healthy Snacks",
    emoji: "🥗",
    intro:
      "Our fruit and vegetable chips and snack mixes are made for people who want something tasty without the usual deep-fried, heavily processed ingredients.",
    points: [
      "A lighter alternative to conventional fried snacks",
      "Useful for portion-controlled snacking through the day",
      "Good for lunchboxes, travel or the office desk drawer",
    ],
  },
];

const EVERYDAY_TIPS = [
  {
    icon: Leaf,
    title: "Start small",
    description:
      "A small handful of nuts or seeds a day is usually enough to enjoy the benefits without overdoing your daily calorie intake.",
  },
  {
    icon: Heart,
    title: "Pair thoughtfully",
    description:
      "Combine dry fruits with seeds or a drizzle of honey for a more balanced, satisfying snack instead of eating them in isolation.",
  },
  {
    icon: ShieldCheck,
    title: "Check for allergies",
    description:
      "Nuts and seeds are common allergens. If you're trying a product for the first time, start with a small quantity.",
  },
  {
    icon: Package,
    title: "Store them right",
    description:
      "Keep packs sealed in a cool, dry place to preserve freshness, crunch and flavour for longer.",
  },
];

export default function HealthBenefitsPage() {
  return (
    <main className="min-h-screen bg-gray-50 pb-20">
      <div className="mx-auto max-w-7xl px-6 pt-8">
        <Breadcrumb
          items={[{ label: "Home", href: "/" }, { label: "Health Benefits" }]}
        />

        {/* Title */}
        <div className="mt-5 max-w-3xl">
          <span className="text-sm font-semibold uppercase tracking-widest text-[#C9A227]">
            Wellness
          </span>

          <h1 className="mt-2 text-3xl font-extrabold text-gray-900 sm:text-4xl">
            Health Benefits of Our Products
          </h1>

          <p className="mt-3 text-gray-500">
            A quick look at why dry fruits, seeds, honey and healthy snacks
            are worth making part of your everyday diet — and a few simple
            tips for enjoying them well.
          </p>
        </div>

        {/* Category Benefits */}
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {CATEGORIES.map((category) => (
            <div
              key={category.title}
              className="rounded-3xl border border-gray-100 bg-white p-8 shadow-md"
            >
              <div className="flex items-center gap-3">
                <span className="text-4xl">{category.emoji}</span>
                <h2 className="text-2xl font-bold text-blue-900">
                  {category.title}
                </h2>
              </div>

              <p className="mt-4 leading-7 text-gray-600">
                {category.intro}
              </p>

              <ul className="mt-5 space-y-3">
                {category.points.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-3 text-gray-700"
                  >
                    <span className="mt-1 text-green-600">✓</span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Everyday Tips */}
        <section className="mt-16">
          <h2 className="text-3xl font-bold text-blue-900">
            Getting the Most Out of Them
          </h2>

          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {EVERYDAY_TIPS.map((tip) => {
              const Icon = tip.icon;

              return (
                <div
                  key={tip.title}
                  className="rounded-3xl border border-gray-100 bg-white p-6 shadow-md"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100">
                    <Icon size={24} className="text-[#0B3C8C]" />
                  </div>

                  <h3 className="mt-4 text-lg font-bold text-blue-900">
                    {tip.title}
                  </h3>

                  <p className="mt-2 leading-6 text-gray-600">
                    {tip.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Disclaimer */}
        <div className="mt-14 rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm leading-6 text-amber-800">
          <strong>A quick note:</strong> This page is general nutritional
          information, not medical advice. If you have a specific health
          condition, allergy or dietary restriction, please check with a
          doctor or nutritionist before making changes to your diet.
        </div>

        {/* CTA */}
        <div className="mt-14 rounded-3xl bg-[#0B3C8C] px-10 py-14 text-center text-white">
          <h2 className="text-3xl font-bold">
            Ready to Add These to Your Diet?
          </h2>

          <p className="mx-auto mt-4 max-w-2xl text-blue-100">
            Explore our full range of premium dry fruits, seeds, honey and
            healthy snacks — freshly packed and delivered across India.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-5">
            <Link
              href="/products"
              className="rounded-full bg-[#C9A227] px-8 py-4 font-semibold text-black transition hover:scale-105"
            >
              Shop Products
            </Link>

            <Link
              href="/combo-offers"
              className="rounded-full border-2 border-white px-8 py-4 font-semibold text-white transition hover:bg-white hover:text-[#0B3C8C]"
            >
              View Combo Offers
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
