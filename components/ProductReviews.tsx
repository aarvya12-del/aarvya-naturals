"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import {
  getProductRatingSummary,
  getProductReviews,
  submitProductReview,
} from "@/lib/reviews";
import type { RatingSummary, Review } from "@/types/review";

function Stars({
  value,
  onChange,
}: {
  value: number;
  onChange?: (next: number) => void;
}) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(star)}
          className={`text-2xl leading-none transition ${
            star <= value ? "text-amber-500" : "text-gray-300"
          } ${onChange ? "cursor-pointer hover:scale-110" : ""}`}
          aria-label={`${star} star`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

function formatDate(ms: number | null) {
  if (!ms) return "";
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function ProductReviews({
  productSlug,
}: {
  productSlug: string;
}) {
  const { user } = useAuth();

  const [summary, setSummary] = useState<RatingSummary | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [justSubmitted, setJustSubmitted] = useState(false);

  async function loadReviews() {
    setLoading(true);
    try {
      const [summaryResult, reviewsResult] = await Promise.all([
        getProductRatingSummary(productSlug),
        getProductReviews(productSlug),
      ]);
      setSummary(summaryResult);
      setReviews(reviewsResult);
    } catch {
      setSummary({ average: 0, count: 0 });
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productSlug]);

  const userAlreadyReviewed = !!user && reviews.some((r) => r.userId === user.uid);

  async function handleSubmit() {
    setError("");

    if (rating === 0) {
      setError("Please select a star rating.");
      return;
    }

    if (!comment.trim()) {
      setError("Please write a short review before submitting.");
      return;
    }

    if (!user) return;

    setSubmitting(true);
    try {
      await submitProductReview({
        productSlug,
        userId: user.uid,
        userName: user.displayName || user.email?.split("@")[0] || "Aarvya Customer",
        rating,
        comment,
      });

      setRating(0);
      setComment("");
      setJustSubmitted(true);
      await loadReviews();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mt-16 rounded-3xl bg-white p-8 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-3xl font-bold text-blue-900">Customer Reviews</h2>

        {summary && summary.count > 0 && (
          <div className="flex items-center gap-3">
            <span className="text-3xl font-bold text-blue-900">
              {summary.average.toFixed(1)}
            </span>
            <div>
              <Stars value={Math.round(summary.average)} />
              <p className="text-sm text-gray-500">
                Based on {summary.count} review{summary.count === 1 ? "" : "s"}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Review form */}
      <div className="mt-8 rounded-2xl border border-gray-100 bg-gray-50 p-6">
        {!user ? (
          <p className="text-gray-600">
            <Link href="/login" className="font-semibold text-[#0B3C8C] hover:underline">
              Log in
            </Link>{" "}
            to write a review for this product.
          </p>
        ) : userAlreadyReviewed ? (
          <p className="font-medium text-green-700">
            ✓ Thanks — you&apos;ve already reviewed this product.
          </p>
        ) : (
          <>
            <h3 className="font-semibold text-gray-800">Write a review</h3>

            <div className="mt-3">
              <Stars value={rating} onChange={setRating} />
            </div>

            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your experience with this product..."
              rows={3}
              className="mt-4 w-full rounded-xl border-2 border-gray-200 p-4 outline-none focus:border-[#0B3C8C]"
            />

            {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

            {justSubmitted && !error && (
              <p className="mt-2 text-sm text-green-700">
                ✓ Review submitted — thank you!
              </p>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="mt-4 rounded-full bg-[#0B3C8C] px-8 py-3 font-semibold text-white transition hover:bg-[#082F6D] disabled:opacity-60"
            >
              {submitting ? "Submitting..." : "Submit Review"}
            </button>
          </>
        )}
      </div>

      {/* Review list */}
      <div className="mt-8 space-y-6">
        {loading ? (
          <p className="text-gray-500">Loading reviews...</p>
        ) : reviews.length === 0 ? (
          <p className="text-gray-500">
            No reviews yet — be the first to share your experience.
          </p>
        ) : (
          reviews.map((review) => (
            <div key={review.id} className="border-b border-gray-100 pb-6 last:border-0">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-gray-800">{review.userName}</p>
                  <Stars value={review.rating} />
                </div>
                <span className="text-sm text-gray-400">
                  {formatDate(review.createdAt)}
                </span>
              </div>
              <p className="mt-3 leading-7 text-gray-600">{review.comment}</p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
