import {
  addDoc,
  average,
  collection,
  count,
  getAggregateFromServer,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
} from "firebase/firestore";

import { db } from "@/lib/firebase";
import type { RatingSummary, Review } from "@/types/review";

const REVIEWS_COLLECTION = "reviews";

export async function submitProductReview({
  productSlug,
  userId,
  userName,
  rating,
  comment,
}: {
  productSlug: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
}) {
  await addDoc(collection(db, REVIEWS_COLLECTION), {
    productSlug,
    userId,
    userName,
    rating,
    comment: comment.trim(),
    createdAt: serverTimestamp(),
  });
}

export async function getProductReviews(
  productSlug: string
): Promise<Review[]> {
  const q = query(
    collection(db, REVIEWS_COLLECTION),
    where("productSlug", "==", productSlug),
    orderBy("createdAt", "desc")
  );

  const snap = await getDocs(q);

  return snap.docs.map((d) => {
    const data = d.data();
    const createdAt =
      data.createdAt instanceof Timestamp
        ? data.createdAt.toMillis()
        : null;

    return {
      id: d.id,
      productSlug: data.productSlug,
      userId: data.userId,
      userName: data.userName || "Aarvya Customer",
      rating: data.rating,
      comment: data.comment,
      createdAt,
    };
  });
}

// Uses Firestore's server-side aggregate queries, so this stays fast
// even as the number of reviews grows — no need to download every
// review just to show a star average.
export async function getProductRatingSummary(
  productSlug: string
): Promise<RatingSummary> {
  const q = query(
    collection(db, REVIEWS_COLLECTION),
    where("productSlug", "==", productSlug)
  );

  const snap = await getAggregateFromServer(q, {
    count: count(),
    average: average("rating"),
  });

  return {
    count: snap.data().count,
    average: snap.data().average ?? 0,
  };
}
