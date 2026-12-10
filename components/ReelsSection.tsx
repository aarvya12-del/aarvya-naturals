"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  getActiveReels,
  instagramEmbedUrl,
  instagramPageUrl,
  type Reel,
} from "@/lib/reels";

// One reel. Instagram's page is only loaded once the card is about to
// scroll into view, so reels never slow down the rest of the page.
function ReelCard({ reel }: { reel: Reel }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="w-full">
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-md">
        <div className="relative h-[560px] bg-gray-50">
          {near ? (
            <iframe
              src={instagramEmbedUrl(reel)}
              title={reel.caption || "Aarvya Naturals on Instagram"}
              loading="lazy"
              scrolling="no"
              allow="encrypted-media; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 h-full w-full border-0"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-gray-400">
              Loading reel…
            </div>
          )}
        </div>
      </div>

      {reel.caption && (
        <p className="mt-3 line-clamp-2 text-center text-sm font-medium text-gray-700">
          {reel.caption}
        </p>
      )}

      <a
        href={instagramPageUrl(reel)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 block text-center text-xs font-semibold text-[#0B3C8C] hover:underline"
      >
        View on Instagram ↗
      </a>
    </div>
  );
}

/**
 * "Watch our reels" — Instagram reels added in Admin → Reels.
 * Shows nothing at all (no heading, no gap) when there are none.
 *   limit   — how many to show (omit for all)
 *   seeAll  — show a "See all reels" link under the grid
 */
export default function ReelsSection({
  limit,
  seeAll = false,
  className = "px-4 py-12 sm:px-6",
}: {
  limit?: number;
  seeAll?: boolean;
  className?: string;
}) {
  const [reels, setReels] = useState<Reel[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getActiveReels().then((list) => {
      if (!cancelled) setReels(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!reels || reels.length === 0) return null;

  const shown = limit ? reels.slice(0, limit) : reels;

  return (
    <section className={className}>
      <div className="mx-auto max-w-7xl">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-[#C9A227]">
            From our Instagram
          </p>
          <h2 className="mt-2 text-3xl font-bold text-[#0B3C8C] sm:text-4xl">
            Watch Our Reels
          </h2>
        </div>

        <div className="mx-auto mt-8 grid max-w-md gap-6 sm:max-w-none sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((reel) => (
            <ReelCard key={reel.id} reel={reel} />
          ))}
        </div>

        {seeAll && reels.length > shown.length && (
          <div className="mt-8 text-center">
            <Link
              href="/reels"
              className="inline-block rounded-full border-2 border-[#0B3C8C] px-7 py-3 font-semibold text-[#0B3C8C] transition hover:bg-[#0B3C8C] hover:text-white"
            >
              See all reels →
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
