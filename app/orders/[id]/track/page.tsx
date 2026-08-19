"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import dynamic from "next/dynamic";
import { doc, onSnapshot, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { BUSINESS } from "@/config/business";

// Leaflet touches window/document at import time, so it can only
// ever run in the browser — load it client-side only.
const LiveMap = dynamic(() => import("@/components/LiveMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 w-full items-center justify-center rounded-2xl border border-gray-200 bg-gray-50 text-gray-400">
      Loading map...
    </div>
  ),
});

type TrackedOrder = {
  userId: string;
  orderStatus?: string;
  deliveryMethod?: string;
  liveLocation?: {
    lat: number;
    lng: number;
    updatedAt?: Timestamp;
  } | null;
};

export default function TrackOrderPage() {
  const { id: orderId } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();

  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  // Keeps the "last updated Xs ago" text fresh without needing a
  // new Firestore update.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsub = onSnapshot(
      doc(db, "orders", orderId),
      (snap) => {
        if (!snap.exists()) {
          setError("Order not found.");
          return;
        }

        const data = snap.data() as TrackedOrder;

        if (data.userId !== user.uid) {
          setError("You don't have access to this order.");
          return;
        }

        setOrder(data);
      },
      () => setError("Unable to load tracking for this order.")
    );

    return () => unsub();
  }, [orderId, user]);

  if (authLoading) {
    return <p className="p-10 text-center text-gray-400">Loading...</p>;
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16 text-center">
        <p className="text-gray-500">Please log in to track your order.</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16 text-center">
        <p className="text-red-600">{error}</p>
      </main>
    );
  }

  if (!order) {
    return <p className="p-10 text-center text-gray-400">Loading order...</p>;
  }

  const trackable =
    order.deliveryMethod === "Aarvya Delivery" &&
    (order.orderStatus === "Preparing" ||
      order.orderStatus === "Out for Delivery");

  const updatedAtMs = order.liveLocation?.updatedAt?.toMillis?.();
  const secondsAgo = updatedAtMs ? Math.round((now - updatedAtMs) / 1000) : null;

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-3xl font-bold text-[#0B3C8C]">
        Track Your Delivery
      </h1>

      {!trackable && (
        <p className="mt-6 rounded-2xl bg-yellow-50 px-5 py-4 text-yellow-700">
          Live tracking isn&apos;t available for this order right now —
          it&apos;ll appear here once your order is out for delivery.
        </p>
      )}

      {trackable && !order.liveLocation && (
        <p className="mt-6 rounded-2xl bg-blue-50 px-5 py-4 text-[#0B3C8C]">
          Your order is being hand-delivered. Waiting for the delivery
          partner to start sharing their location...
        </p>
      )}

      {trackable && order.liveLocation && (
        <div className="mt-6">
          <LiveMap
            lat={order.liveLocation.lat}
            lng={order.liveLocation.lng}
            label="Your delivery"
          />

          <p className="mt-3 text-sm text-gray-500">
            {secondsAgo != null
              ? `Last updated ${
                  secondsAgo < 60
                    ? `${secondsAgo}s`
                    : `${Math.round(secondsAgo / 60)}m`
                } ago`
              : ""}
          </p>

          <a
            href={`tel:${BUSINESS.phone}`}
            className="mt-6 inline-block rounded-full bg-green-600 px-6 py-3 font-semibold text-white transition hover:bg-green-700"
          >
            📞 Call {BUSINESS.owner}
          </a>
        </div>
      )}
    </main>
  );
}
