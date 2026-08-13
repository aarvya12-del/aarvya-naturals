"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { BUSINESS } from "@/config/business";
import type { CartItem } from "@/context/CartContext";
import type { TrackingInfo } from "@/lib/orderStatus";

type InvoiceOrder = {
  id: string;
  customer?: { name: string; email: string; mobile: string };
  address?: {
    house: string;
    street: string;
    area: string;
    city: string;
    state: string;
    pincode: string;
  };
  products: CartItem[];
  subtotal: number;
  shipping: number;
  grandTotal: number;
  paymentStatus?: string;
  orderStatus?: string;
  razorpayPaymentId?: string;
  tracking?: TrackingInfo | null;
  createdAt?: { toDate: () => Date };
};

export default function AdminInvoicePage() {
  const { id: orderId } = useParams<{ id: string }>();
  const router = useRouter();

  const [order, setOrder] = useState<InvoiceOrder | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadOrder() {
      setLoading(true);

      const snap = await getDoc(doc(db, "orders", orderId));

      if (snap.exists()) {
        setOrder({ id: snap.id, ...(snap.data() as Omit<InvoiceOrder, "id">) });
      }

      setLoading(false);
    }

    void loadOrder();
  }, [orderId]);

  if (loading) {
    return <p className="text-gray-400">Loading invoice...</p>;
  }

  if (!order) {
    return <p className="text-gray-400">Order not found.</p>;
  }

  const invoiceNumber = `${BUSINESS.orderPrefix}-${order.id
    .slice(0, 8)
    .toUpperCase()}`;

  const orderDate =
    order.createdAt?.toDate?.().toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }) ?? "—";

  return (
    <div className="mx-auto max-w-3xl">

      {/* Toolbar — hidden when printing */}
      <div className="mb-6 flex items-center justify-between print:hidden">
        <button
          onClick={() => router.back()}
          className="text-sm font-medium text-gray-500 hover:text-gray-800"
        >
          ← Back to order
        </button>

        <button
          onClick={() => window.print()}
          className="rounded-full bg-[#0B3C8C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#082f6a]"
        >
          🖨 Print Invoice
        </button>
      </div>

      {/* Invoice */}
      <div className="rounded-2xl border border-gray-200 bg-white p-10 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">

        {/* Header */}
        <div className="flex items-start justify-between border-b border-gray-200 pb-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0B3C8C]">
              {BUSINESS.name}
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              {BUSINESS.address.line1}, {BUSINESS.address.area}
              <br />
              {BUSINESS.address.city}, {BUSINESS.address.state}{" "}
              {BUSINESS.address.pincode}
              <br />
              FSSAI Lic. No: {BUSINESS.fssai}
              <br />
              {BUSINESS.email} • {BUSINESS.phone}
            </p>
          </div>

          <div className="text-right">
            <h2 className="text-lg font-bold text-gray-800">INVOICE</h2>
            <p className="mt-2 text-sm text-gray-500">
              # {invoiceNumber}
              <br />
              {orderDate}
            </p>
          </div>
        </div>

        {/* Bill to / Ship to */}
        <div className="mt-6 grid grid-cols-2 gap-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
              Billed To
            </p>
            <p className="mt-2 text-sm text-gray-700">
              {order.customer?.name}
              <br />
              {order.customer?.mobile}
              <br />
              {order.customer?.email}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
              Delivery Address
            </p>
            <p className="mt-2 text-sm text-gray-700">
              {order.address?.house}, {order.address?.street}
              <br />
              {order.address?.area && `${order.address.area}, `}
              {order.address?.city}, {order.address?.state}{" "}
              {order.address?.pincode}
            </p>
          </div>
        </div>

        {/* Status strip */}
        <div className="mt-6 flex flex-wrap gap-3 text-xs">
          <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-[#0B3C8C]">
            Order: {order.orderStatus ?? "Pending"}
          </span>
          <span className="rounded-full bg-green-50 px-3 py-1 font-semibold text-green-700">
            Payment: {order.paymentStatus ?? "Pending"}
          </span>
          {order.tracking?.trackingNumber && (
            <span className="rounded-full bg-gray-100 px-3 py-1 font-semibold text-gray-700">
              {order.tracking.courier}: {order.tracking.trackingNumber}
            </span>
          )}
        </div>

        {/* Line items */}
        <table className="mt-8 w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-400">
              <th className="pb-3">Item</th>
              <th className="pb-3">Variant</th>
              <th className="pb-3 text-center">Qty</th>
              <th className="pb-3 text-right">Price</th>
              <th className="pb-3 text-right">Amount</th>
            </tr>
          </thead>

          <tbody>
            {order.products.map((item, i) => (
              <tr
                key={`${item.id}-${item.variant}-${i}`}
                className="border-b border-gray-100"
              >
                <td className="py-3 font-medium text-gray-800">
                  {item.name}
                </td>
                <td className="py-3 text-gray-500">{item.variant}</td>
                <td className="py-3 text-center text-gray-600">
                  {item.quantity}
                </td>
                <td className="py-3 text-right text-gray-600">
                  ₹{item.price}
                </td>
                <td className="py-3 text-right font-semibold text-gray-800">
                  ₹{item.price * item.quantity}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-6 flex justify-end">
          <div className="w-64 space-y-2 text-sm">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span>₹{order.subtotal}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Shipping</span>
              <span>
                {order.shipping === 0 ? "Free" : `₹${order.shipping}`}
              </span>
            </div>
            <div className="flex justify-between border-t border-gray-200 pt-2 text-base font-bold text-[#0B3C8C]">
              <span>Total</span>
              <span>₹{order.grandTotal}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="mt-10 border-t border-gray-100 pt-6 text-center text-xs text-gray-400">
          Thank you for shopping with {BUSINESS.name}. For any questions
          about this order, reach us at {BUSINESS.email}.
        </p>
      </div>
    </div>
  );
}
