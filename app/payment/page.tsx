"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";

import { useCheckout } from "@/context/CheckoutContext";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { isFreeDeliveryEligiblePincode } from "@/config/freeDeliveryZones";
import { isValidEmail } from "@/lib/validation";
import { auth } from "@/lib/firebase";
import CheckoutAuthGate from "@/components/CheckoutAuthGate";

declare global {
  interface Window {
    Razorpay: any;
  }
}

export default function PaymentPage() {
  const router = useRouter();

  const { user, loading: authLoading } = useAuth();

  const { cart, clearCart } = useCart();

  const {
    address,
    shippingCharge,
    resetCheckout,
  } = useCheckout();

  const [loading, setLoading] = useState(false);

  // Only our own hand-delivered local zones need exact coordinates —
  // see config/freeDeliveryZones.ts.
  const requiresLocation = isFreeDeliveryEligiblePincode(address.pincode);

  // Set right before we clear the cart/checkout state on a successful
  // order, so the location guard below doesn't mistake "we just wiped
  // the address because the order is done" for "no location was ever
  // captured" and redirect back to checkout mid-navigation.
  const orderCompletedRef = useRef(false);

  // Defense-in-depth: if someone reaches /payment directly (skipping
  // checkout/review) without a captured location IN A ZONE THAT NEEDS
  // ONE, send them back — everywhere else, this simply doesn't apply.
  useEffect(() => {
    if (orderCompletedRef.current) return;
    if (!requiresLocation) return;

    if (address.latitude == null || address.longitude == null) {
      router.replace("/checkout");
    }
  }, [requiresLocation, address.latitude, address.longitude, router]);

  // Same defense-in-depth, for a valid email — the confirmation email
  // can't send without one.
  useEffect(() => {
    if (orderCompletedRef.current) return;

    if (!isValidEmail(address.email)) {
      router.replace("/checkout");
    }
  }, [address.email, router]);

  const subtotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  const grandTotal = subtotal + shippingCharge;

  async function handlePayment() {
    // Never open Razorpay for a guest: the order can only be saved for
    // a signed-in account, so taking money from a guest would leave a
    // paid order with nowhere to live.
    if (!user) {
      alert("Please log in or create an account to place your order.");
      router.replace("/checkout");
      return;
    }

    if (requiresLocation && (address.latitude == null || address.longitude == null)) {
      alert("Location is required before placing your order.");
      router.replace("/checkout");
      return;
    }

    if (!isValidEmail(address.email)) {
      alert("A valid email address is required before placing your order.");
      router.replace("/checkout");
      return;
    }

    if (typeof window === "undefined" || !window.Razorpay) {
      alert(
        "Unable to load Razorpay. Please refresh the page."
      );
      return;
    }

    try {
      setLoading(true);

      // Fetched up front, before the customer pays, so the order can
      // still be saved even if their session times out mid-payment.
      const preAuthToken = await user.getIdToken();

      // Saved on the server before payment, so the order can still be
      // created by Razorpay's webhook if this page never gets the
      // payment callback (see lib/finalizeOrder.ts).
      const checkout = {
        customer: {
          name: address.fullName,
          email: address.email,
          mobile: address.mobile,
        },
        address: {
          house: address.house,
          street: address.street,
          area: address.area,
          city: address.city,
          state: address.state,
          pincode: address.pincode,
          latitude: address.latitude,
          longitude: address.longitude,
        },
        products: cart,
        subtotal,
        shipping: shippingCharge,
        grandTotal,
      };

      const createOrder = (acceptServerPrices: boolean) =>
        fetch("/api/create-order", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${preAuthToken}`,
          },
          body: JSON.stringify({ checkout, acceptServerPrices }),
        }).then((r) => r.json());

      let order = await createOrder(false);

      // The server re-prices everything from our product list. If a
      // price changed since this item went into the cart, show the real
      // total and only continue if the customer agrees.
      if (order.priceChanged) {
        const ok = confirm(
          `Some prices have been updated since you added these items.\n\n` +
            `Updated total: ₹${order.grandTotal} (was ₹${order.clientGrandTotal})\n\n` +
            `Continue to payment?`
        );
        if (!ok) {
          setLoading(false);
          return;
        }
        order = await createOrder(true);
      }

      if (!order.id) {
        throw new Error(
          order.message ||
            "Unable to create Razorpay order."
        );
      }

      const options = {
        key:
          process.env
            .NEXT_PUBLIC_RAZORPAY_KEY_ID,

        amount: order.amount,

        currency: order.currency,

        name: "Aarvya Naturals",

        description:
          "Premium Dry Fruits Purchase",

        image: "/logo.png",

        order_id: order.id,

        prefill: {
          name: address.fullName,
          email: address.email,
          contact: address.mobile,
        },

        notes: {
          customer: address.fullName,
        },

        theme: {
          color: "#0B3C8C",
        },

        modal: {
          ondismiss: function () {
            setLoading(false);
          },
        },

        handler: async function (
          razorpayResponse: any
        ) {
          try {
            const verifyResponse =
              await fetch(
                "/api/verify-payment",
                {
                  method: "POST",

                  headers: {
                    "Content-Type":
                      "application/json",
                  },

                  body: JSON.stringify({
                    razorpay_order_id:
                      razorpayResponse.razorpay_order_id,

                    razorpay_payment_id:
                      razorpayResponse.razorpay_payment_id,

                    razorpay_signature:
                      razorpayResponse.razorpay_signature,
                  }),
                }
              );

            const verification =
              await verifyResponse.json();

            if (!verification.success) {
              setLoading(false);

              alert(
  "Payment verification failed. If money was deducted, please contact Aarvya Naturals with your payment reference."
);

              return;
            }

            // Prefer a fresh token; fall back to the one fetched
            // before payment if the session has since ended.
            let completeOrderIdToken = preAuthToken;
            try {
              const fresh =
                await auth.currentUser?.getIdToken();
              if (fresh) completeOrderIdToken = fresh;
            } catch {
              // keep the pre-payment token
            }

            // The server builds the order from the checkout it saved
            // before payment; this copy is only a fallback for a
            // checkout that started before that change was deployed.
            const completeOrderBody = JSON.stringify({
              razorpay_order_id: razorpayResponse.razorpay_order_id,
              razorpay_payment_id: razorpayResponse.razorpay_payment_id,
              razorpay_signature: razorpayResponse.razorpay_signature,
              ...checkout,
            });

            // The payment is already captured at this point, so a
            // transient failure must not lose the order. The server
            // is idempotent on the payment ID, so retrying is safe.
            let completeOrderResult: any = null;
            for (let attempt = 1; attempt <= 3; attempt++) {
              try {
                const completeOrderResponse =
                  await fetch("/api/complete-order", {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${completeOrderIdToken}`,
                    },
                    body: completeOrderBody,
                  });

                completeOrderResult =
                  await completeOrderResponse.json();

                if (
                  completeOrderResult.success ||
                  completeOrderResponse.status < 500
                ) {
                  break;
                }
              } catch (networkError) {
                console.error(networkError);
              }

              if (attempt < 3) {
                await new Promise((r) => setTimeout(r, 1500 * attempt));
              }
            }

            if (!completeOrderResult?.success) {
              throw new Error(
                completeOrderResult?.message ||
                  "Unable to complete order."
              );
            }

            const orderId = completeOrderResult.orderId as string;
  
            // Confirmation emails (customer + admin) are now sent by
            // the server when the order is created, so they still go
            // out even if this page is closed right after paying.

            orderCompletedRef.current = true;

            clearCart();

            resetCheckout();

            router.push(
              `/order-success?orderId=${orderId}`
            );
          } catch (error) {
            console.error(error);

            setLoading(false);

            alert(
              `Your payment was received (Payment ID: ${razorpayResponse.razorpay_payment_id}).\n\nWe're confirming your order in the background — it should appear in My Orders within a few minutes, and you'll get a confirmation email.\n\nPlease do NOT pay again. If it doesn't appear, contact Aarvya Naturals with this Payment ID.`
            );
          }
        },
      };

      const razorpay = new window.Razorpay(
        options
      );

      razorpay.on(
        "payment.failed",
        function (response: any) {
          console.error(response.error);

          setLoading(false);

          alert(
            response.error.description ||
              "Payment failed. Please try again."
          );
        }
      );

      razorpay.open();
    } catch (error) {
      console.error(error);

      setLoading(false);

      alert(
        error instanceof Error && error.message
          ? error.message
          : "Unable to initiate payment."
      );
    }
  }

  if (authLoading) return null;
  if (!user) return <CheckoutAuthGate next="/checkout" />;

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
      />

      <main className="min-h-screen bg-[#FDFBF7] py-16">
        <div className="mx-auto max-w-3xl rounded-3xl bg-white p-10 shadow-xl">
          <h1 className="text-center text-4xl font-bold text-[#0B3C8C]">
            Payment
          </h1>

          <p className="mt-3 text-center text-gray-600">
            Please review your payment details.
          </p>

          <div className="mt-10 space-y-5 rounded-2xl bg-gray-50 p-6">
            <div className="flex justify-between">
              <span>Customer</span>

              <span className="font-semibold">
                {address.fullName}
              </span>
            </div>

            <div className="flex justify-between">
              <span>Subtotal</span>

              <span>₹{subtotal}
              </span>
            </div>

            <div className="flex justify-between">
              <span>Shipping</span>

              <span>₹{shippingCharge}
              </span>
            </div>

            <hr />

            <div className="flex justify-between text-2xl font-bold text-[#0B3C8C]">
              <span>Grand Total</span>

              <span>₹{grandTotal}
              </span>
            </div>
          </div>

          <button
            disabled={loading}
            onClick={handlePayment}
            className="mt-10 w-full rounded-full bg-[#0B3C8C] py-4 text-lg font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-gray-400"
          >
            {loading
              ? "Preparing Payment..."
              : `Pay ₹${grandTotal}`}
          </button>

          <p className="mt-4 text-center text-xs text-gray-500">
            By placing this order, you agree to our{" "}
            <a href="/terms-and-conditions" target="_blank" className="text-[#0B3C8C] hover:underline">
              Terms &amp; Conditions
            </a>
            ,{" "}
            <a href="/shipping-policy" target="_blank" className="text-[#0B3C8C] hover:underline">
              Shipping &amp; Delivery
            </a>{" "}
            and{" "}
            <a href="/refund-policy" target="_blank" className="text-[#0B3C8C] hover:underline">
              Refund &amp; Return
            </a>{" "}
            policies.
          </p>

          <p className="mt-3 text-center text-sm text-gray-500">
            🔒 Secure payment powered by Razorpay
          </p>
        </div>
      </main>
    </>
  );
}