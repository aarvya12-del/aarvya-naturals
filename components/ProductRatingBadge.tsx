"use client";

import { useEffect, useState } from "react";
import { getProductRatingSummary } from "@/lib/reviews";
import type { RatingSummary } from "@/types/review";

export default function ProductRatingBadge({
  slug,
  size = "sm",
}: {
  slug: string;
  size?: "sm" | "md";
}) {
  const [summary, setSummary] = useState<RatingSummary | null>(null);

  useEffect(() => {
    let cancelled = false;

    getProductRatingSummary(slug)
      .then((result) => {
        if (!cancelled) setSummary(result);
      })
      .catch(() => {
        if (!cancelled) setSummary({ average: 0, count: 0 });
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const textClass = size === "sm" ? "text-xs" : "text-sm";

  if (!summary || summary.count === 0) {
    return (
      <span className={`inline-flex items-center gap-1 text-gray-400 ${textClass}`}>
        <span className="text-amber-400">★★★★★</span>
        <span>No reviews yet</span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1 ${textClass}`}>
      <span className="text-amber-500">★</span>
      <span className="font-semibold text-gray-700">
        {summary.average.toFixed(1)}
      </span>
      <span className="text-gray-500">
        ({summary.count})
      </span>
    </span>
  );
}
