"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, getDocs, orderBy, query } from "firebase/firestore";

import AddressForm from "@/components/AddressForm";
import OrderSummary from "@/components/OrderSummary";

import { useCheckout } from "@/context/CheckoutContext";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { db } from "@/lib/firebase";
import { calculateShipping } from "@/lib/shipping";
import { cartWeightGrams } from "@/lib/cartWeight";
import { requestCurrentLocation } from "@/lib/geolocation";
import { isFreeDeliveryEligiblePincode } from "@/config/freeDeliveryZones";
import { isValidEmail } from "@/lib/validation";
import CheckoutAuthGate from "@/components/CheckoutAuthGate";

export default function CheckoutPage() {
  const { user, loading: authLoading } = useAuth();
  const { cart } = useCart();

  const {
  address,
  setAddress,
  shippingCharge,
  setShippingCharge,
  shippingCalculated,
  setShippingCalculated,
} = useCheckout();

  const [autoDetecting, setAutoDetecting] = useState(false);
  const [autoDetectError, setAutoDetectError] = useState("");
  const [addressLoadAttempted, setAddressLoadAttempted] = useState(false);

const subtotal = useMemo(() => {
  return cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );
}, [cart]);

const shippingInfo = calculateShipping(
  cartWeightGrams(cart),
  subtotal,
  address.state,
  address.city,
  address.pincode
);

  useEffect(() => {
    async function loadDefaultAddress() {
      if (!user) {
        setAddressLoadAttempted(true);
        return;
      }

      const q = query(
        collection(db, "users", user.uid, "addresses"),
        orderBy("createdAt", "desc")
      );

      const snap = await getDocs(q);

      if (snap.empty) {
        setAddressLoadAttempted(true);
        return;
      }

      // Find default address first
      const docs = snap.docs.map((doc) => doc.data());

      const selected =
        docs.find((a: any) => a.isDefault) || docs[0];

      const checkoutAddress = {
        fullName: selected.fullName,
        mobile: selected.phone,
        email: "",

        house: selected.addressLine1,
        street: selected.addressLine2 || "",
        area: selected.landmark || "",

        city: selected.city,
        state: selected.state,
        pincode: selected.pincode,

        // A saved address already has its own coordinates (captured
        // once, while the customer was physically there) — reuse them
        // directly so we don't need a fresh live-location prompt for
        // an order placed while the customer is away from that address.
        latitude: selected.latitude,
        longitude: selected.longitude,
      };

      setAddress(checkoutAddress);

      const shipping = calculateShipping(
  cartWeightGrams(cart),
  cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  ),
  checkoutAddress.state,
  checkoutAddress.city,
  checkoutAddress.pincode
);

      setShippingCharge(shipping.charge);
      setShippingCalculated(true);
      setAddressLoadAttempted(true);
    }

    loadDefaultAddress();
  }, [
    user,
    cart,
    setAddress,
    setShippingCharge,
    setShippingCalculated,
  ]);

  // Location is only ever needed for our own hand-delivered local
  // zones (see config/freeDeliveryZones.ts) — everywhere else ships
  // by courier/post, so there's nothing for a delivery person to
  // navigate to with GPS coordinates.
  const requiresLocation = isFreeDeliveryEligiblePincode(address.pincode);

  // Only once we know whether a saved address (and its coordinates)
  // exists — and only once we know the pincode is in a zone that
  // actually needs it — do we auto-prompt for a fresh location. This
  // avoids firing the browser's permission prompt before a saved
  // address's own coordinates have had a chance to load in, and
  // avoids ever asking customers outside our delivery zones at all.
  useEffect(() => {
    if (!addressLoadAttempted) return;
    if (!requiresLocation) return;
    if (address.latitude != null && address.longitude != null) return;
    if (autoDetecting) return;

    let cancelled = false;
    setAutoDetecting(true);
    setAutoDetectError("");

    requestCurrentLocation().then((result) => {
      if (cancelled) return;
      setAutoDetecting(false);

      if (!result.success) {
        setAutoDetectError(result.message);
        return;
      }

      setAddress((prev) => ({
        ...prev,
        latitude: result.coords.latitude,
        longitude: result.coords.longitude,
      }));
    });

    return () => {
      cancelled = true;
    };
    // Only re-run this when we still don't have coordinates — the
    // effect itself sets them, which naturally stops it from repeating.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressLoadAttempted, requiresLocation, address.latitude, address.longitude]);

  const locationReady =
    !requiresLocation || (address.latitude != null && address.longitude != null);

  // The order confirmation email — and the admin's own new-order
  // notification — both depend on this being filled in correctly.
  const emailReady = isValidEmail(address.email);

  // An account is required to place an order (so it is saved, trackable
  // and emailed). Guests see the sign-up / log-in prompt instead of the
  // form; their cart is kept and they return here afterwards.
  if (authLoading) return null;
  if (!user) return <CheckoutAuthGate next="/checkout" />;

  return (
    <main className="min-h-screen bg-[#FDFBF7] py-16">
      <div className="mx-auto max-w-7xl px-6">

        <div className="mb-12 text-center">

          <h1 className="text-5xl font-bold text-blue-900">
            Checkout
          </h1>

          <p className="mt-4 text-lg text-gray-600">
            Complete your delivery details to continue with your order.
          </p>

          {!locationReady && requiresLocation && (
            <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-blue-200 bg-blue-50 px-6 py-4 text-sm text-blue-900">
              {autoDetecting
                ? "📍 Detecting your delivery location — please allow location access when prompted…"
                : autoDetectError
                ? `📍 ${autoDetectError} Location is required to place an order — please tap "Use My Current Location" below.`
                : "📍 Location is required to place an order."}
            </div>
          )}

        </div>

        <div className="grid gap-10 lg:grid-cols-3">

          <div className="lg:col-span-2">

            <AddressForm
              address={address}
              setAddress={setAddress}
              setShippingCharge={setShippingCharge}
              setShippingCalculated={setShippingCalculated}
            />

          </div>

          <div>

            <OrderSummary
  shipping={shippingCharge}
  shippingCalculated={shippingCalculated}
  shippingInfo={shippingInfo}
  locationReady={locationReady}
  emailReady={emailReady}
/>

          </div>

        </div>

      </div>
    </main>
  );
}