"use client";

import { ShippingResult } from "@/lib/shipping";
import Link from "next/link";
import { useMemo } from "react";
import { useCart } from "@/context/CartContext";

type Props = {
  shipping?: number;
  shippingCalculated?: boolean;
  shippingInfo?: ShippingResult;
  locationReady?: boolean;
  emailReady?: boolean;
};

export default function OrderSummary({
  shipping = 0,
  shippingCalculated = false,
  shippingInfo,
  locationReady = true,
  emailReady = true,
}: Props) {
  const { cart } = useCart();

  const subtotal = useMemo(() => {
    return cart.reduce(
      (total, item) => total + item.price * item.quantity,
      0
    );
  }, [cart]);

  const totalItems = useMemo(() => {
    return cart.reduce(
      (total, item) => total + item.quantity,
      0
    );
  }, [cart]);

  const grandTotal = subtotal + shipping;

  return (
    <div className="sticky top-24 rounded-3xl bg-[#0B3C8C] p-8 text-white shadow-xl">

      <h2 className="text-3xl font-bold">
        Order Summary
      </h2>

      <p className="mt-2 text-blue-100">
        Review your order before payment.
      </p>

      {/* Products */}

      <div className="mt-8 space-y-5">

        {cart.map((item) => (

          <div
            key={`${item.id}-${item.variant}-${item.type}`}
            className="border-b border-white/20 pb-5"
          >

            <div className="flex justify-between">

              <div>

                <p className="font-semibold">
                  {item.name}
                </p>

                <p className="mt-1 text-sm text-blue-100">
                  {item.variant}
                </p>

              </div>

              <div className="text-right">

                <p className="font-semibold">
                  ₹{item.price}
                </p>

                <p className="text-sm text-blue-100">
                  Qty : {item.quantity}
                </p>

              </div>

            </div>

            <div className="mt-3 text-right font-bold text-green-300">
              ₹{item.price} × {item.quantity} = ₹{item.price * item.quantity}
            </div>

          </div>

        ))}

      </div>

      {/* Totals */}

      <div className="mt-8 space-y-4 text-lg">

        <div className="flex justify-between">
          <span>Total Items</span>
          <span>{totalItems}</span>
        </div>

        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>₹{subtotal}</span>
        </div>

        <div className="flex justify-between">
          <span>Shipping</span>

          <span>
            {!shippingCalculated
              ? "Calculated at Checkout"
              : shipping === 0
              ? "FREE"
              : `₹${shipping}`}
          </span>
        </div>

        {shippingCalculated && shippingInfo && shippingInfo.ratePerKg > 0 && (
          <p className="-mt-2 text-right text-sm text-blue-100">
            {shippingInfo.message}
          </p>
        )}

        {shippingCalculated &&
  shippingInfo?.freeDeliveryEligible &&
  !shippingInfo.freeDeliveryUnlocked && (
    <div className="rounded-xl border border-yellow-300 bg-yellow-100 p-3 text-sm text-yellow-900">
      🎁 Add products worth{" "}
      <strong>₹{shippingInfo.amountRemaining}</strong> more to unlock{" "}
      <strong>FREE Delivery!</strong>
    </div>
)}

{shippingCalculated &&
  shippingInfo?.freeDeliveryUnlocked && (
    <div className="rounded-xl border border-green-300 bg-green-100 p-3 text-sm font-semibold text-green-800">
      🎉 Congratulations! You've unlocked{" "}
      <strong>FREE Delivery.</strong>
    </div>
)}

        <hr className="border-white/20" />

        <div className="flex justify-between text-2xl font-bold">
          <span>Grand Total</span>
          <span>
            {!shippingCalculated
              ? "—"
              : `₹${grandTotal}`}
          </span>
        </div>

      </div>

      <Link
        href={cart.length === 0 || !shippingCalculated || !locationReady || !emailReady ? "#" : "/review"}
        aria-disabled={cart.length === 0 || !shippingCalculated || !locationReady || !emailReady}
        className={`mt-16 block w-full rounded-full py-4 text-center text-lg font-bold transition ${
          cart.length === 0 || !shippingCalculated || !locationReady || !emailReady
            ? "pointer-events-none cursor-not-allowed bg-gray-300 text-gray-600"
            : "bg-white text-[#0B3C8C] hover:bg-blue-100"
        }`}
      >
        Review & Continue
      </Link>

      {!locationReady && cart.length > 0 && (
        <p className="mt-4 text-center text-sm text-blue-100">
          Location access is required before you can continue.
        </p>
      )}

      {locationReady && !emailReady && cart.length > 0 && (
        <p className="mt-4 text-center text-sm text-blue-100">
          A valid email address is required before you can continue.
        </p>
      )}

    </div>
  );
}