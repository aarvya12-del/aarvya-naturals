"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getLiveBanners, type Banner, type BannerTheme } from "@/lib/banners";

export const BANNER_THEMES: Record<
  BannerTheme,
  { label: string; gradient: string; button: string }
> = {
  blue: {
    label: "Aarvya Blue",
    gradient: "from-[#0B3C8C] to-[#082F6D]",
    button: "bg-[#C9A227] text-black",
  },
  gold: {
    label: "Gold",
    gradient: "from-[#C9A227] to-[#A8841B]",
    button: "bg-[#0B3C8C] text-white",
  },
  green: {
    label: "Green",
    gradient: "from-[#15803D] to-[#166534]",
    button: "bg-white text-[#166534]",
  },
  maroon: {
    label: "Maroon",
    gradient: "from-[#9F1239] to-[#7F1D1D]",
    button: "bg-white text-[#9F1239]",
  },
};

/**
 * One banner. Used on the storefront AND for the live preview inside
 * Admin → Banners (preview = true turns off the link).
 */
export function BannerSlide({
  banner,
  preview = false,
}: {
  banner: Pick<
    Banner,
    "title" | "subtitle" | "buttonText" | "link" | "image" | "theme"
  >;
  preview?: boolean;
}) {
  const theme = BANNER_THEMES[banner.theme] ?? BANNER_THEMES.blue;

  const content = (
    <div
      className={`relative h-48 w-full overflow-hidden rounded-2xl sm:h-56 md:h-64 ${
        banner.image ? "bg-gray-900" : `bg-gradient-to-r ${theme.gradient}`
      }`}
    >
      {banner.image && (
        <>
          {/* Plain <img> on purpose: next/image throws if an admin pastes
              an image URL from a host that isn't pre-approved, which would
              take the whole page down. Uploaded banners are already
              compressed by the admin panel. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={banner.image}
            alt={banner.title}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-transparent" />
        </>
      )}

      <div className="relative z-10 flex h-full max-w-xl flex-col justify-center px-6 text-white sm:px-10">
        <h3 className="text-2xl font-extrabold leading-tight sm:text-3xl md:text-4xl">
          {banner.title || "Your headline here"}
        </h3>

        {banner.subtitle && (
          <p className="mt-2 text-sm text-white/90 sm:text-base">
            {banner.subtitle}
          </p>
        )}

        {banner.buttonText && (
          <span
            className={`mt-4 inline-flex w-fit items-center rounded-full px-6 py-2.5 text-sm font-semibold shadow ${theme.button}`}
          >
            {banner.buttonText} →
          </span>
        )}
      </div>
    </div>
  );

  if (preview || !banner.link) return content;

  if (/^https?:\/\//i.test(banner.link)) {
    return (
      <a
        href={banner.link}
        target="_blank"
        rel="noopener noreferrer"
        className="block"
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={banner.link} className="block">
      {content}
    </Link>
  );
}

/**
 * Storefront banner strip. Fetches live banners client-side, so a new
 * offer announced from the admin panel shows up without a redeploy.
 * Renders nothing at all when there's no live banner.
 */
export default function PromoBanners({
  placement,
  className = "px-4 py-6 sm:px-6",
}: {
  placement: "home" | "combos";
  className?: string;
}) {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;

    getLiveBanners(placement)
      .then((list) => {
        if (!cancelled) setBanners(list);
      })
      .catch(() => {
        // A banner failing to load should never affect the page.
      });

    return () => {
      cancelled = true;
    };
  }, [placement]);

  useEffect(() => {
    if (banners.length < 2 || paused) return;

    const timer = setInterval(
      () => setIndex((i) => (i + 1) % banners.length),
      6000
    );

    return () => clearInterval(timer);
  }, [banners.length, paused]);

  if (banners.length === 0) return null;

  const current = Math.min(index, banners.length - 1);
  const go = (next: number) =>
    setIndex((next + banners.length) % banners.length);

  return (
    <section
      className={`mx-auto max-w-7xl ${className}`}
      aria-label="Offers and announcements"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="relative overflow-hidden rounded-2xl shadow-md">
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${current * 100}%)` }}
        >
          {banners.map((banner) => (
            <div key={banner.id} className="w-full shrink-0">
              <BannerSlide banner={banner} />
            </div>
          ))}
        </div>

        {banners.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(current - 1)}
              aria-label="Previous offer"
              className="absolute left-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-lg text-gray-800 shadow hover:bg-white"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => go(current + 1)}
              aria-label="Next offer"
              className="absolute right-3 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-lg text-gray-800 shadow hover:bg-white"
            >
              ›
            </button>

            <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-2">
              {banners.map((banner, i) => (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Show offer ${i + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    i === current ? "w-6 bg-white" : "w-2 bg-white/60"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
