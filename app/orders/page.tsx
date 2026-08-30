"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { collection, getDocs, query, orderBy } from "firebase/firestore";

import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import type { CartItem } from "@/context/CartContext";
import type { TrackingInfo } from "@/lib/orderStatus";
import type { ShipmentEvent } from "@/lib/courierTracking/types";

type OrderDoc = {
  id: string;
  products: CartItem[];
  subtotal?: number;
  shipping?: number;
  grandTotal: number;
  paymentStatus?: string;
  orderStatus?: string;
  tracking?: TrackingInfo | null;
  trackingEvents?: ShipmentEvent[];
  deliveryMethod?: string;
  refundAmount?: number;
  refundReason?: string | null;
  refundedAt?: string;
  address?: {
    house: string;
    street: string;
    area: string;
    city: string;
    state: string;
    pincode: string;
  };
  createdAt?: { toDate: () => Date };
};

// Two separate fulfillment paths, since one order is delivered
// either by courier (tracked via courier/trackingNumber below) or
// hand-delivered locally — never both. Showing them as one combined
// list would make a locally-delivered order look like it passed
// through "Shipped" when it never actually did.
//
// "Courier Out for Delivery" is a deliberately different STATUS
// VALUE from the self-delivery path's "Out for Delivery" (so the
// two lists never collide when picking which one applies below) —
// STEP_LABELS maps it back to the same friendly "Out for Delivery"
// text the customer actually sees.
const COURIER_STEPS = [
  "Confirmed",
  "Packed",
  "Shipped",
  "In Transit",
  "Courier Out for Delivery",
  "Delivered",
];
const LOCAL_STEPS = ["Confirmed", "Preparing", "Out for Delivery", "Delivered"];

const STEP_LABELS: Record<string, string> = {
  "Courier Out for Delivery": "Out for Delivery",
};

function stepsForStatus(status: string) {
  return LOCAL_STEPS.includes(status) ? LOCAL_STEPS : COURIER_STEPS;
}

function ProgressBar({ status }: { status: string }) {
  const steps = stepsForStatus(status);
  const currentIndex = steps.indexOf(status);

  return (
    <div className="mt-5 flex items-center">
      {steps.map((step, i) => {
        const reached = currentIndex >= i;
        const isLast = i === steps.length - 1;

        return (
          <div key={step} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                  reached
                    ? "bg-[#0B3C8C] text-white"
                    : "bg-gray-200 text-gray-400"
                }`}
              >
                {reached ? "✓" : i + 1}
              </div>
              <span
                className={`mt-1.5 text-[11px] font-medium ${
                  reached ? "text-[#0B3C8C]" : "text-gray-400"
                }`}
              >
                {STEP_LABELS[step] ?? step}
              </span>
            </div>

            {!isLast && (
              <div
                className={`mx-1 h-0.5 flex-1 ${
                  currentIndex > i ? "bg-[#0B3C8C]" : "bg-gray-200"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function OrdersPage() {
  const { user, loading } = useAuth();
  const { addToCart } = useCart();
  const router = useRouter();

  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [reorderedId, setReorderedId] = useState<string | null>(null);
  const [expandedTracking, setExpandedTracking] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;

    async function loadOrders() {
      const q = query(
        collection(db, "users", user!.uid, "orders"),
        orderBy("createdAt", "desc")
      );
      const snap = await getDocs(q);
      setOrders(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderDoc, "id">) }))
      );
      setOrdersLoading(false);
    }

    loadOrders();
  }, [user]);

  function handleReorder(order: OrderDoc) {
    order.products.forEach((item) => addToCart(item));
    setReorderedId(order.id);
    setTimeout(() => setReorderedId(null), 2000);
  }

  function toggleTracking(orderId: string) {
    setExpandedTracking((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <h1 className="text-2xl font-semibold text-[#0B3C8C]">Loading...</h1>
      </main>
    );
  }

  if (!user) return null;

  return (
    <main className="min-h-screen bg-[#F8F6F1] py-12 px-6">
      <div className="mx-auto max-w-5xl">
        <h1 className="text-4xl font-bold text-[#0B3C8C]">📦 My Orders</h1>
        <p className="mt-2 text-gray-600">
          Track your purchases and view your order history.
        </p>

        {ordersLoading ? (
          <div className="mt-10 rounded-3xl bg-white p-16 text-center shadow-xl">
            <p className="text-gray-500">Loading your orders…</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-10 rounded-3xl bg-white p-16 text-center shadow-xl">
            <div className="text-7xl">📦</div>
            <h2 className="mt-6 text-3xl font-bold text-gray-800">
              No Orders Yet
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-gray-500">
              Looks like you haven&apos;t placed any orders yet. Explore our
              premium dry fruits and healthy snacks to begin your wellness
              journey.
            </p>
            <Link
              href="/products"
              className="mt-10 inline-block rounded-xl bg-[#0B3C8C] px-8 py-4 font-semibold text-white transition hover:bg-[#082F6D]"
            >
              Shop Now
            </Link>
          </div>
        ) : (
          <div className="mt-10 space-y-6">
            {orders.map((order) => {
              const status = order.orderStatus ?? "Pending";
              const isCancelled = status === "Cancelled";
              const isRefunded =
                order.paymentStatus === "Refunded" ||
                order.paymentStatus === "Partially Refunded";
              const isTrackedStatus =
                COURIER_STEPS.includes(status) || LOCAL_STEPS.includes(status);
              const isPendingStage = !isTrackedStatus && !isCancelled;
              const showProgress = !isCancelled && isTrackedStatus;
              const itemCount = order.products.reduce((n, i) => n + i.quantity, 0);
              const trackingOpen = expandedTracking.has(order.id);

              return (
                <div key={order.id} className="rounded-3xl bg-white p-6 shadow-md">

                  {/* Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-gray-700">
                        {order.createdAt?.toDate?.().toLocaleDateString(
                          "en-IN",
                          { day: "numeric", month: "long", year: "numeric" }
                        ) ?? "—"}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-400">
                        Order #{order.id.slice(0, 8).toUpperCase()} · {itemCount}{" "}
                        item{itemCount !== 1 ? "s" : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isCancelled && (
                        <span className="rounded-full bg-red-100 px-4 py-1.5 text-sm font-semibold text-red-700">
                          Cancelled
                        </span>
                      )}

                      <span
                        className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
                          order.paymentStatus === "Paid"
                            ? "bg-green-100 text-green-700"
                            : isRefunded
                            ? "bg-orange-100 text-orange-700"
                            : "bg-yellow-100 text-yellow-700"
                        }`}
                      >
                        {order.paymentStatus ?? "Pending"}
                      </span>
                    </div>
                  </div>

                  {/* Status progress */}
                  {showProgress && <ProgressBar status={status} />}

                  {order.deliveryMethod === "Aarvya Delivery" &&
                    (status === "Preparing" || status === "Out for Delivery") && (
                      <Link
                        href={`/orders/${order.id}/track`}
                        className="mt-4 inline-flex items-center gap-2 rounded-full bg-green-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-700"
                      >
                        📍 Track Live Location
                      </Link>
                    )}

                  {isPendingStage && (
                    <p className="mt-4 rounded-xl bg-yellow-50 px-4 py-2.5 text-sm font-medium text-yellow-700">
                      ⏳ Your order is being processed.
                    </p>
                  )}

                  {/* Refund detail — the actual amount, not just a badge */}
                  {isRefunded && (
                    <div className="mt-4 rounded-2xl border border-orange-200 bg-orange-50 p-5">
                      <p className="font-semibold text-orange-800">
                        💰 Refund {order.paymentStatus === "Refunded" ? "Completed" : "Processed"}
                      </p>

                      <div className="mt-2 space-y-1 text-sm text-orange-800">
                        {typeof order.refundAmount === "number" && (
                          <p>
                            <span className="text-orange-600">Amount refunded:</span>{" "}
                            <span className="font-semibold">₹{order.refundAmount}</span>
                            {order.paymentStatus === "Partially Refunded" && (
                              <span className="text-orange-600">
                                {" "}(of ₹{order.grandTotal} paid)
                              </span>
                            )}
                          </p>
                        )}

                        {order.refundedAt && (
                          <p>
                            <span className="text-orange-600">Date:</span>{" "}
                            {new Date(order.refundedAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            })}
                          </p>
                        )}
                      </div>

                      <p className="mt-3 text-xs text-orange-600">
                        Refunds typically reflect in your original payment method
                        within 5-7 business days.
                      </p>
                    </div>
                  )}

                  {/* Items with images */}
                  <div className="mt-5 divide-y divide-gray-100 border-y border-gray-100">
                    {order.products.map((item, i) => (
                      <div key={i} className="flex items-center gap-4 py-4">
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-gray-50">
                          <Image
                            src={item.image}
                            alt={item.name}
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        </div>

                        <div className="flex-1">
                          <p className="font-medium text-gray-800">
                            {item.name}
                          </p>
                          <p className="text-sm text-gray-500">
                            {item.variant} × {item.quantity}
                          </p>
                        </div>

                        <p className="font-semibold text-gray-700">
                          ₹{item.price * item.quantity}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Price breakdown */}
                  <div className="mt-4 space-y-1.5 text-sm">
                    {typeof order.subtotal === "number" && (
                      <div className="flex justify-between text-gray-500">
                        <span>Subtotal</span>
                        <span>₹{order.subtotal}</span>
                      </div>
                    )}
                    {typeof order.shipping === "number" && (
                      <div className="flex justify-between text-gray-500">
                        <span>Shipping</span>
                        <span>{order.shipping === 0 ? "FREE" : `₹${order.shipping}`}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-gray-600">Total</span>
                      <span className="text-xl font-bold text-[#0B3C8C]">
                        ₹{order.grandTotal}
                      </span>
                    </div>
                  </div>

                  {/* Delivery address */}
                  {order.address && (
                    <div className="mt-4 rounded-2xl bg-gray-50 p-4 text-sm text-gray-600">
                      <p className="font-semibold text-gray-700">Delivered to</p>
                      <p className="mt-1">
                        {order.address.house}, {order.address.street}
                        {order.address.area ? `, ${order.address.area}` : ""}
                      </p>
                      <p>
                        {order.address.city}, {order.address.state} —{" "}
                        {order.address.pincode}
                      </p>
                    </div>
                  )}

                  {/* Tracking — courier-only panel (trackingNumber concept
                      doesn't apply to Aarvya Delivery, which uses the
                      separate "Track Live Location" button above instead) */}
                  {!isCancelled && order.deliveryMethod !== "Aarvya Delivery" && (
                    <div className="mt-4">
                      <button
                        onClick={() => toggleTracking(order.id)}
                        className="flex w-full items-center justify-between rounded-2xl bg-blue-50 px-5 py-3.5 text-left transition hover:bg-blue-100"
                      >
                        <span className="font-semibold text-[#0B3C8C]">
                          🚚 Tracking Status
                        </span>
                        <span
                          className={`text-[#0B3C8C] transition-transform ${
                            trackingOpen ? "rotate-180" : ""
                          }`}
                        >
                          ▾
                        </span>
                      </button>

                      {trackingOpen && (
                        <div className="mt-2 rounded-2xl border border-blue-100 bg-blue-50/50 p-5">
                          {order.tracking?.trackingNumber ? (
                            <>
                              <div className="grid gap-2 text-sm text-gray-700 sm:grid-cols-2">
                                {order.tracking.courier && (
                                  <p>
                                    <span className="text-gray-500">Courier:</span>{" "}
                                    {order.tracking.courier}
                                  </p>
                                )}
                                <p>
                                  <span className="text-gray-500">Tracking No:</span>{" "}
                                  {order.tracking.trackingNumber}
                                </p>
                                {order.tracking.dispatchDate && (
                                  <p>
                                    <span className="text-gray-500">Dispatched:</span>{" "}
                                    {new Date(
                                      order.tracking.dispatchDate
                                    ).toLocaleDateString("en-IN", {
                                      day: "numeric",
                                      month: "long",
                                    })}
                                  </p>
                                )}
                              </div>

                              {order.tracking.trackingUrl && (
                                <a
                                  href={order.tracking.trackingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-4 inline-block rounded-full bg-[#0B3C8C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#082F6D]"
                                >
                                  Track Package →
                                </a>
                              )}

                              {order.trackingEvents && order.trackingEvents.length > 0 && (
                                <div className="mt-4 border-t border-blue-100 pt-4">
                                  <p className="text-xs font-semibold text-gray-600">
                                    Latest updates
                                  </p>
                                  <ul className="mt-2 space-y-2">
                                    {[...order.trackingEvents]
                                      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
                                      .slice(0, 5)
                                      .map((event) => (
                                        <li key={event.id} className="text-xs text-gray-600">
                                          <span className="font-medium text-gray-800">
                                            {event.rawStatus}
                                          </span>
                                          {event.location ? ` — ${event.location}` : ""}
                                          <br />
                                          <span className="text-gray-400">
                                            {new Date(event.timestamp).toLocaleString("en-IN")}
                                          </span>
                                        </li>
                                      ))}
                                  </ul>
                                </div>
                              )}
                            </>
                          ) : (
                            <p className="text-sm text-gray-500">
                              Tracking details will appear here once your order
                              ships — check back after it&apos;s packed.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="mt-5 flex flex-wrap gap-3">
                    <button
                      onClick={() => handleReorder(order)}
                      className={`rounded-full px-6 py-2.5 text-sm font-semibold transition ${
                        reorderedId === order.id
                          ? "bg-green-600 text-white"
                          : "border border-[#0B3C8C] text-[#0B3C8C] hover:bg-blue-50"
                      }`}
                    >
                      {reorderedId === order.id ? "Added to Cart ✓" : "🔁 Reorder"}
                    </button>

                    <Link
                      href="/contact"
                      className="rounded-full border border-gray-300 px-6 py-2.5 text-sm font-semibold text-gray-600 transition hover:bg-gray-50"
                    >
                      Need Help?
                    </Link>
                  </div>

                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
