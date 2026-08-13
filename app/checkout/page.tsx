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
import { requestCurrentLocation } from "@/lib/geolocation";
import { isFreeDeliveryEligiblePincode } from "@/config/freeDeliveryZones";

export default function CheckoutPage() {
  const { user } = useAuth();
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

  // Only once we know whether a saved address (and its coordinates)
  // exists do we consider auto-prompting for a fresh location — this
  // avoids firing the browser's permission prompt before a saved
  // address's own coordinates have had a chance to load in. We also
  // only ever prompt for pincodes inside our own hand-delivery zone —
  // everywhere else ships by courier/post, where GPS is irrelevant.
  useEffect(() => {
    if (!addressLoadAttempted) return;
    if (address.latitude != null && address.longitude != null) return;
    if (autoDetecting) return;
    if (!isFreeDeliveryEligiblePincode(address.pincode)) return;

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
    // Only re-run this when we still don't have coordinates, or the
    // pincode changes (which can flip whether this zone even
    // qualifies) — the effect itself sets the coordinates, which
    // naturally stops it from repeating.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressLoadAttempted, address.latitude, address.longitude, address.pincode]);

  const locationReady = address.latitude != null && address.longitude != null;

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

          {!locationReady && (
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
/>

          </div>

        </div>

      </div>
    </main>
  );
}