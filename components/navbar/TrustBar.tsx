"use client";

import { useEffect, useState } from "react";
import {
  Leaf,
  BadgeCheck,
  Star,
  ShieldCheck,
  Truck,
} from "@/components/Icons";
import SocialLinks from "@/components/navbar/SocialLinks";

export default function TrustBar() {
  const items = [
    {
      icon: Leaf,
      text: "FSSAI Lic. No: 22426552000244",
    },
    {
      icon: BadgeCheck,
      text: "Freshly Packed",
    },
    {
      icon: Star,
      text: "Premium Quality",
    },
    {
      icon: ShieldCheck,
      text: "Hygienically Packed",
    },
    {
      icon: Truck,
      text: "Pan India Delivery",
    },
  ];

  // Mobile only: rotate through one item at a time instead of
  // wrapping the whole strip onto two lines and eating vertical space.
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setActiveIndex((i) => (i + 1) % items.length),
      2600
    );
    return () => clearInterval(timer);
  }, [items.length]);

  return (
    <div className="border-b border-[#C9A227]/30 bg-[#082F6D] text-white">

      <div className="mx-auto flex max-w-7xl items-center justify-center gap-6 px-6 py-2.5 sm:py-3 lg:justify-between">

        {/* Spacer to help the info strip stay visually centered on
            wide screens, balancing the social icons on the right */}
        <div className="hidden w-24 lg:block" />

        {/* Mobile: rotating ticker + compact social icons share one row */}
        <div className="flex w-full items-center justify-between gap-3 sm:hidden">
          <div className="relative h-5 min-w-0 flex-1 overflow-hidden">
            {items.map((item, index) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.text}
                  className={`absolute inset-0 flex items-center justify-start gap-2 text-xs font-medium tracking-wide transition-all duration-500 ${
                    index === activeIndex
                      ? "translate-y-0 opacity-100"
                      : "translate-y-1 opacity-0"
                  }`}
                >
                  <Icon
                    size={15}
                    className="shrink-0 text-[#FFD54F]"
                  />
                  <span className="truncate">{item.text}</span>
                </div>
              );
            })}
          </div>

          <div className="shrink-0 border-l border-white/20 pl-3">
            <SocialLinks variant="light" size="sm" />
          </div>
        </div>

        {/* Tablet & desktop: full row, unchanged */}
        <div className="hidden flex-wrap items-center justify-center gap-x-8 gap-y-2 sm:flex">
          {items.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.text}
                className="flex items-center gap-2 text-sm font-medium tracking-wide"
              >
                <Icon
                  size={18}
                  className="text-[#FFD54F]"
                />

                <span>{item.text}</span>

              </div>
            );
          })}
        </div>

        <div className="hidden items-center gap-3 border-l border-white/20 pl-5 lg:flex">
          <SocialLinks variant="light" />
        </div>

      </div>

    </div>
  );
}
