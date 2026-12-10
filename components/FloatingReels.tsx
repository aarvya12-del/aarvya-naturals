"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import {
  getActiveReels,
  instagramEmbedUrl,
  instagramPageUrl,
  type Reel,
} from "@/lib/reels";

// Pages where a floating button would get in the way.
const HIDDEN_PREFIXES = ["/admin", "/checkout", "/review", "/payment", "/reels"];

/**
 * Floating "Reels" button near the top of every page. Tap it and the reels
 * open in a pop-up player — one at a time, with Prev / Next — so visitors
 * can watch without scrolling down the page. Shows nothing if there are no
 * active reels (Admin → Reels).
 */
export default function FloatingReels() {
  const pathname = usePathname();
  const [reels, setReels] = useState<Reel[]>([]);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getActiveReels().then((list) => {
      if (!cancelled) setReels(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const close = useCallback(() => setOpen(false), []);
  const next = useCallback(
    () => setIndex((i) => (reels.length ? (i + 1) % reels.length : 0)),
    [reels.length]
  );
  const prev = useCallback(
    () => setIndex((i) => (reels.length ? (i - 1 + reels.length) % reels.length : 0)),
    [reels.length]
  );

  // Keyboard + stop the page scrolling behind the pop-up.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = old;
    };
  }, [open, close, next, prev]);

  // Close the player when the visitor moves to another page.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (reels.length === 0) return null;
  if (HIDDEN_PREFIXES.some((p) => pathname?.startsWith(p))) return null;

  const reel = reels[Math.min(index, reels.length - 1)];

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Watch our Instagram reels"
          className="fixed left-3 top-44 z-[90] sm:left-6"
        >
          {/* soft glowing ring so it catches the eye */}
          <span className="absolute inset-0 animate-ping rounded-full bg-pink-500/40" />
          <span className="relative flex items-center gap-3 rounded-full bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#F77737] py-2.5 pl-2.5 pr-5 text-white shadow-2xl ring-4 ring-white/90 transition hover:scale-110 animate-[bounce_2.5s_ease-in-out_infinite]">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl text-[#E1306C] shadow">
              ▶
            </span>
            <span className="text-left leading-tight">
              <span className="block text-[10px] font-bold uppercase tracking-widest text-yellow-200">
                New · Instagram
              </span>
              <span className="block text-base font-extrabold sm:text-lg">
                Watch Our Reels
              </span>
            </span>
          </span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3"
          onClick={close}
          role="dialog"
          aria-modal="true"
          aria-label="Aarvya Naturals reels"
        >
          <div
            className="relative flex w-full max-w-[380px] flex-col rounded-2xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-sm font-bold text-[#0B3C8C]">
                Reel {index + 1} of {reels.length}
              </p>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="rounded-full bg-gray-100 px-3 py-1 text-sm font-bold text-gray-700 hover:bg-gray-200"
              >
                ✕ Close
              </button>
            </div>

            <div className="h-[min(70vh,600px)] overflow-hidden rounded-xl bg-gray-50">
              <iframe
                key={reel.id}
                src={instagramEmbedUrl(reel)}
                title={reel.caption || "Aarvya Naturals on Instagram"}
                scrolling="no"
                allow="encrypted-media; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>

            {reel.caption && (
              <p className="mt-2 line-clamp-2 px-1 text-center text-sm font-medium text-gray-700">
                {reel.caption}
              </p>
            )}

            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={prev}
                disabled={reels.length < 2}
                className="rounded-full border border-[#0B3C8C] px-4 py-2 text-sm font-semibold text-[#0B3C8C] disabled:opacity-30"
              >
                ← Prev
              </button>
              <a
                href={instagramPageUrl(reel)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#0B3C8C] hover:underline"
              >
                View on Instagram ↗
              </a>
              <button
                type="button"
                onClick={next}
                disabled={reels.length < 2}
                className="rounded-full bg-[#0B3C8C] px-4 py-2 text-sm font-semibold text-white disabled:opacity-30"
              >
                Next →
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
