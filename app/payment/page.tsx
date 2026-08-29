"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";

import { useCheckout } from "@/context/CheckoutContext";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { isFreeDeliveryEligiblePincode } from "@/config/freeDeliveryZones";
import { isValidEmail } from "@/lib/validation";

declare global {
  interface Window {
    Razorpay: any;
  }
}

export default function PaymentPage() {
  const router = useRouter();

  const { user } = useAuth();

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

      const response = await fetch("/api/create-order", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
          amount: grandTotal,
        }),
      });

      const order = await response.json();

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

            if (!user) {
              throw new Error(
                "User not logged in."
              );
            }

            const completeOrderIdToken =
              await user.getIdToken();

            const completeOrderResponse =
              await fetch("/api/complete-order", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${completeOrderIdToken}`,
                },
                body: JSON.stringify({
                  razorpay_order_id:
                    razorpayResponse.razorpay_order_id,
                  razorpay_payment_id:
                    razorpayResponse.razorpay_payment_id,
                  razorpay_signature:
                    razorpayResponse.razorpay_signature,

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
                    pincode:
                      address.pincode,
                    latitude: address.latitude,
                    longitude: address.longitude,
                  },

                  products: cart,
                  subtotal,
                  shipping: shippingCharge,
                  grandTotal,
                }),
              });

            const completeOrderResult =
              await completeOrderResponse.json();

            if (!completeOrderResult.success) {
              throw new Error(
                completeOrderResult.message ||
                  "Unable to complete order."
              );
            }

            const orderId = completeOrderResult.orderId as string;
  
try {
  const emailResponse = await fetch("/api/send-order-email", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      customerName: address.fullName,
      customerEmail: address.email,
      customerMobile: address.mobile,
      customerAddress: `${address.house}, ${address.street}, ${address.area}, ${address.city}, ${address.state} - ${address.pincode}`,
      paymentId:
        razorpayResponse.razorpay_payment_id,
      orderId,
      total: grandTotal,
      items: cart.map((item) => ({
        name: item.name,
        variant: item.variant,
        quantity: item.quantity,
        price: item.price,
      })),
    }),
  });

  // fetch() only throws on network failure, not on a non-2xx
  // response — checking the body explicitly is what actually
  // surfaces a failed send (e.g. Resend rejecting the request).
  const emailResult = await emailResponse.json();
  if (!emailResult.success) {
    console.error("Order confirmation email(s) failed:", emailResult);
  }
} catch (error) {
  console.error(
    "Failed to send email:",
    error
  );
}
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
              "Unable to save your order. Please contact support if the payment was deducted."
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

      alert("Unable to initiate payment.");
    }
  }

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