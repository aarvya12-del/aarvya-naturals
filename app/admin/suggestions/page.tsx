"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Trash2 } from "@/components/Icons";

type Suggestion = {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  category: string;
  message: string;
  createdAt?: Timestamp;
  status?: "New" | "Reviewed";
};

const CATEGORY_FILTERS = [
  "All",
  "Product Suggestion",
  "Website Feedback",
  "Delivery Experience",
  "Packaging Feedback",
  "Pricing Feedback",
  "Other",
];

export default function AdminSuggestionsPage() {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showReviewed, setShowReviewed] = useState(true);

  async function loadSuggestions() {
    setLoading(true);

    try {
      const q = query(
        collection(db, "suggestions"),
        orderBy("createdAt", "desc")
      );

      const snap = await getDocs(q);

      setSuggestions(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Suggestion, "id">),
        }))
      );
    } catch (err) {
      console.error("Failed to load suggestions:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSuggestions();
  }, []);

  async function markReviewed(id: string, status: "New" | "Reviewed") {
    // Optimistic update so the click feels instant
    setSuggestions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status } : s))
    );

    try {
      await updateDoc(doc(db, "suggestions", id), { status });
    } catch (err) {
      console.error("Failed to update suggestion:", err);
      void loadSuggestions();
    }
  }

  async function removeSuggestion(id: string) {
    if (!confirm("Delete this suggestion? This can't be undone.")) return;

    setSuggestions((prev) => prev.filter((s) => s.id !== id));

    try {
      await deleteDoc(doc(db, "suggestions", id));
    } catch (err) {
      console.error("Failed to delete suggestion:", err);
      void loadSuggestions();
    }
  }

  const filtered = useMemo(() => {
    return suggestions.filter((s) => {
      const matchesCategory =
        categoryFilter === "All" || s.category === categoryFilter;
      const matchesStatus = showReviewed || s.status !== "Reviewed";
      return matchesCategory && matchesStatus;
    });
  }, [suggestions, categoryFilter, showReviewed]);

  const newCount = suggestions.filter((s) => s.status !== "Reviewed").length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#0B3C8C]">
            Suggestions & Feedback
          </h1>

          <p className="mt-2 text-gray-500">
            {loading
              ? "Loading..."
              : `${suggestions.length} total • ${newCount} awaiting review`}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm text-gray-700"
        >
          {CATEGORY_FILTERS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={showReviewed}
            onChange={(e) => setShowReviewed(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300"
          />
          Show reviewed
        </label>
      </div>

      {/* List */}
      <div className="mt-6 space-y-4">
        {loading ? (
          <p className="text-gray-400">Loading...</p>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white px-5 py-10 text-center text-gray-400">
            No suggestions match this filter.
          </div>
        ) : (
          filtered.map((s) => (
            <div
              key={s.id}
              className={`rounded-2xl border bg-white p-6 shadow-sm ${
                s.status === "Reviewed"
                  ? "border-gray-200 opacity-70"
                  : "border-blue-200"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-[#0B3C8C]">
                      {s.category}
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        s.status === "Reviewed"
                          ? "bg-gray-100 text-gray-600"
                          : "bg-green-100 text-green-700"
                      }`}
                    >
                      {s.status === "Reviewed" ? "Reviewed" : "New"}
                    </span>
                  </div>

                  <p className="mt-3 leading-6 text-gray-800">{s.message}</p>

                  <p className="mt-3 text-xs text-gray-500">
                    {s.userName || "Unknown"}
                    {s.userEmail ? ` • ${s.userEmail}` : ""}
                    {s.createdAt?.toDate
                      ? ` • ${s.createdAt.toDate().toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}`
                      : ""}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() =>
                      markReviewed(
                        s.id,
                        s.status === "Reviewed" ? "New" : "Reviewed"
                      )
                    }
                    className="rounded-full border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
                  >
                    {s.status === "Reviewed"
                      ? "Mark as New"
                      : "Mark Reviewed"}
                  </button>

                  <button
                    onClick={() => removeSuggestion(s.id)}
                    aria-label="Delete suggestion"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-red-200 text-red-600 transition hover:bg-red-50"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
