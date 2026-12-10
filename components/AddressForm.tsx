"use client";

import {
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

import { calculateShipping } from "@/lib/shipping";
import { cartWeightGrams } from "@/lib/cartWeight";
import { useCart } from "@/context/CartContext";
import { lookupPincode } from "@/lib/pincode";
import { requestCurrentLocation } from "@/lib/geolocation";
import { isFreeDeliveryEligiblePincode } from "@/config/freeDeliveryZones";

type Address = {
  fullName: string;
  mobile: string;
  email: string;

  house: string;
  street: string;
  area: string;

  city: string;
  state: string;
  pincode: string;

  latitude?: number;
  longitude?: number;
};

type Props = {
  address: Address;
  setAddress: Dispatch<SetStateAction<Address>>;
  setShippingCharge: Dispatch<SetStateAction<number>>;
  setShippingCalculated?: Dispatch<SetStateAction<boolean>>;
};

export default function AddressForm({
  address,
  setAddress,
  setShippingCharge,
  setShippingCalculated,
}: Props) {
  const [loadingPincode, setLoadingPincode] = useState(false);
  const [pincodeError, setPincodeError] = useState("");
  const [localities, setLocalities] = useState<string[]>([]);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const { cart } = useCart();

  // We only hand-deliver locally within our free-delivery pincodes —
  // everywhere else ships by courier/post, where a delivery person
  // never needs to navigate to the customer's exact door. So location
  // access is only ever asked for (or required) inside those zones.
  const requiresLocation = isFreeDeliveryEligiblePincode(address.pincode);

  function handleUseCurrentLocation() {
    setLocating(true);
    setLocationError("");

    requestCurrentLocation().then((result) => {
      setLocating(false);

      if (!result.success) {
        setLocationError(
          result.message.includes("denied")
            ? "Location permission denied. Please allow location access to continue — it's required so our delivery team can reach you."
            : `${result.message} Please try again.`
        );
        return;
      }

      setAddress((prev) => ({
        ...prev,
        latitude: result.coords.latitude,
        longitude: result.coords.longitude,
      }));
    });
  }

  async function handleChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const { name, value } = e.target;

    if (name === "pincode") {
      const digitsOnly = value.replace(/\D/g, "").slice(0, 6);

      setAddress((prev) => ({
        ...prev,
        pincode: digitsOnly,
      }));

      setPincodeError("");

      if (digitsOnly.length < 6) {
        setAddress((prev) => ({
          ...prev,
          city: "",
          state: "",
        }));

        return;
      }

      setLoadingPincode(true);

      const result = await lookupPincode(digitsOnly);

      setLoadingPincode(false);

      if (!result.success) {
        setPincodeError(result.message ?? "Invalid pincode");

        setAddress((prev) => ({
          ...prev,
          city: "",
          state: "",
        }));

        return;
      }

      setLocalities(result.localities ?? []);

setAddress((prev) => ({
  ...prev,
  area: "",
  city: result.city ?? "",
  state: result.state ?? "",
}));

      return;
    }

    setAddress((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  useEffect(() => {
  if (
    address.city.trim() === "" ||
    address.state.trim() === ""
  ) {
    setShippingCharge(0);
    setShippingCalculated?.(false);
    return;
  }

  const subtotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  const shipping = calculateShipping(
    cartWeightGrams(cart),
    subtotal,
    address.state,
    address.city,
    address.pincode
  );

  setShippingCharge(shipping.charge);
  setShippingCalculated?.(true);

}, [
  cart,
  address.city,
  address.state,
  address.pincode,
  setShippingCharge,
  setShippingCalculated,
]);

  return (
    <div className="rounded-3xl bg-white p-8 shadow-lg">
      <h2 className="text-3xl font-bold text-blue-900">
        Delivery Address
      </h2>

      <p className="mt-2 text-gray-600">
        Please enter your delivery details.
      </p>

      {requiresLocation && (
        <>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className={`mt-5 flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
              address.latitude != null && address.longitude != null
                ? "border-green-600 text-green-700 hover:bg-green-50"
                : "border-[#0B3C8C] text-[#0B3C8C] hover:bg-blue-50"
            }`}
          >
            📍 {locating
              ? "Detecting your location..."
              : address.latitude && address.longitude
              ? "Location captured ✓ (tap to update)"
              : "Use My Current Location *"}
          </button>

          {locationError && (
            <p className="mt-2 text-sm text-red-600">{locationError}</p>
          )}

          {address.latitude && address.longitude && !locationError && (
            <p className="mt-2 text-sm text-green-700">
              This lets our delivery team navigate straight to your door.
            </p>
          )}

          {!address.latitude && !address.longitude && !locationError && !locating && (
            <p className="mt-2 text-sm text-gray-500">
              Required — this area is hand-delivered by our own team, so we
              need your exact location. Please allow location access to
              place your order.
            </p>
          )}
        </>
      )}

      <div className="mt-8 grid gap-6">

        <input
          type="text"
          name="fullName"
          placeholder="Full Name"
          value={address.fullName}
          onChange={handleChange}
          className="rounded-2xl border border-gray-300 px-5 py-4 outline-none focus:border-blue-900"
        />

        <input
          type="tel"
          name="mobile"
          placeholder="Mobile Number"
          value={address.mobile}
          onChange={handleChange}
          className="rounded-2xl border border-gray-300 px-5 py-4 outline-none focus:border-blue-900"
        />

        <div>
          <input
            type="email"
            name="email"
            placeholder="Email Address"
            value={address.email}
            onChange={handleChange}
            required
            className="w-full rounded-2xl border border-gray-300 px-5 py-4 outline-none focus:border-blue-900"
          />
          <p className="mt-1.5 px-1 text-xs text-gray-500">
            Required — we'll send your order confirmation and tracking updates here.
          </p>
        </div>

        <input
          type="text"
          name="house"
          placeholder="House / Flat No."
          value={address.house}
          onChange={handleChange}
          className="rounded-2xl border border-gray-300 px-5 py-4 outline-none focus:border-blue-900"
        />

        <input
          type="text"
          name="street"
          placeholder="Street"
          value={address.street}
          onChange={handleChange}
          className="rounded-2xl border border-gray-300 px-5 py-4 outline-none focus:border-blue-900"
        />

        {localities.length > 0 ? (
          <select
            name="area"
            value={address.area}
            onChange={(e) =>
              setAddress((prev) => ({
                ...prev,
                area: e.target.value,
              }))
            }
            className="rounded-2xl border border-gray-300 px-5 py-4 outline-none focus:border-blue-900 bg-white"
          >
            <option value="">Select your locality</option>

            {localities.map((locality) => (
              <option key={locality} value={locality}>
                {locality}
              </option>
            ))}
          </select>
        ) : address.area ? (
          // A saved address already has its locality — no need to
          // make the customer pick it again from a dropdown that
          // (until they retype the pincode) has no options to show.
          <div className="rounded-2xl border border-gray-200 bg-gray-50 px-5 py-4 text-gray-700">
            {address.area}
          </div>
        ) : (
          <select
            disabled
            className="rounded-2xl border border-gray-300 px-5 py-4 outline-none bg-gray-100"
          >
            <option>Select your locality</option>
          </select>
        )}

        <div className="grid gap-6 md:grid-cols-3">

  <input
    type="text"
    inputMode="numeric"
    maxLength={6}
    name="pincode"
    placeholder="Pincode"
    value={address.pincode}
    onChange={handleChange}
    className="rounded-2xl border border-gray-300 px-5 py-4 outline-none focus:border-blue-900"
  />

  <input
    type="text"
    name="city"
    placeholder="City"
    value={address.city}
    readOnly
    className="rounded-2xl border border-gray-300 bg-gray-100 px-5 py-4 outline-none"
  />

  <input
    type="text"
    name="state"
    placeholder="State"
    value={address.state}
    readOnly
    className="rounded-2xl border border-gray-300 bg-gray-100 px-5 py-4 outline-none"
  />

</div>

        {loadingPincode && (
          <p className="text-sm text-blue-700">
            Detecting location...
          </p>
        )}

        {pincodeError && (
          <p className="text-sm text-red-600">
            {pincodeError}
          </p>
        )}
      </div>
    </div>
  );
}