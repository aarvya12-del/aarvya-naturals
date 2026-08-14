export interface Address {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  type: "Home" | "Office" | "Other";
  isDefault: boolean;
  latitude?: number;
  longitude?: number;
}

import { useState } from "react";
import { isFreeDeliveryEligiblePincode } from "@/config/freeDeliveryZones";

interface Props {
  initialData?: Address;
  onSave: (address: Address) => void;
  onCancel: () => void;
}

const emptyAddress: Address = {
  fullName: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
  type: "Home",
  isDefault: false,
  latitude: undefined,
  longitude: undefined,
};

export default function AddressForm({
  initialData = emptyAddress,
  onSave,
  onCancel,
}: Props) {
  const [form, setForm] = useState<Address>(initialData);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");

  // Only our own hand-delivered local zones need exact coordinates —
  // see config/freeDeliveryZones.ts. Everywhere else ships by
  // courier/post, so there's no need to ever ask.
  const requiresLocation = isFreeDeliveryEligiblePincode(form.pincode);

  const update = (key: keyof Address, value: any) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  function handleUseCurrentLocation() {
    if (!("geolocation" in navigator)) {
      setLocationError("Location isn't supported on this device/browser.");
      return;
    }

    setLocating(true);
    setLocationError("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        update("latitude", position.coords.latitude);
        update("longitude", position.coords.longitude);
        setLocating(false);
      },
      (error) => {
        setLocating(false);
        setLocationError(
          error.code === error.PERMISSION_DENIED
            ? "Location permission denied. This is required to save an address."
            : "Couldn't detect your location. Please try again."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const handleSubmit = () => {
    if (
      !form.fullName ||
      !form.phone ||
      !form.addressLine1 ||
      !form.city ||
      !form.state ||
      !form.pincode
    ) {
      alert("Please fill all required fields.");
      return;
    }

    if (requiresLocation && (form.latitude == null || form.longitude == null)) {
      alert(
        "Please tap \"Use My Current Location\" so we can save this address's exact location for delivery navigation."
      );
      return;
    }

    onSave(form);
  };

  return (
    <div className="rounded-3xl bg-white p-8 shadow-xl">
      <h2 className="mb-6 text-3xl font-bold text-[#0B3C8C]">
        {initialData.fullName ? "Edit Address" : "Add Address"}
      </h2>

      {requiresLocation && (
        <>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className={`mb-6 flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
              form.latitude != null && form.longitude != null
                ? "border-green-600 text-green-700 hover:bg-green-50"
                : "border-[#0B3C8C] text-[#0B3C8C] hover:bg-blue-50"
            }`}
          >
            📍 {locating
              ? "Detecting your location..."
              : form.latitude != null && form.longitude != null
              ? "Location captured ✓ (tap to update)"
              : "Use My Current Location *"}
          </button>

          {locationError && (
            <p className="-mt-4 mb-6 text-sm text-red-600">{locationError}</p>
          )}

          {(form.latitude == null || form.longitude == null) && !locationError && (
            <p className="-mt-4 mb-6 text-sm text-gray-500">
              Required — this area is hand-delivered by our own team, so
              this lets us navigate straight to this address, even if
              you're not there when the order is delivered.
            </p>
          )}
        </>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <input className="rounded-xl border p-4" placeholder="Full Name *"
          value={form.fullName} onChange={(e)=>update("fullName",e.target.value)} />
        <input className="rounded-xl border p-4" placeholder="Phone Number *"
          value={form.phone} onChange={(e)=>update("phone",e.target.value)} />
      </div>

      <input className="mt-5 w-full rounded-xl border p-4"
        placeholder="House / Flat / Building *"
        value={form.addressLine1}
        onChange={(e)=>update("addressLine1",e.target.value)} />

      <input className="mt-5 w-full rounded-xl border p-4"
        placeholder="Street / Area"
        value={form.addressLine2}
        onChange={(e)=>update("addressLine2",e.target.value)} />

      <input className="mt-5 w-full rounded-xl border p-4"
        placeholder="Landmark"
        value={form.landmark}
        onChange={(e)=>update("landmark",e.target.value)} />

      <div className="mt-5 grid gap-5 md:grid-cols-3">
        <input className="rounded-xl border p-4" placeholder="City *"
          value={form.city} onChange={(e)=>update("city",e.target.value)} />
        <input className="rounded-xl border p-4" placeholder="State *"
          value={form.state} onChange={(e)=>update("state",e.target.value)} />
        <input className="rounded-xl border p-4" placeholder="Pincode *"
          value={form.pincode} onChange={(e)=>update("pincode",e.target.value)} />
      </div>

      <div className="mt-6 flex gap-6">
        {["Home","Office","Other"].map((t)=>(
          <label key={t} className="flex items-center gap-2">
            <input
              type="radio"
              checked={form.type===t}
              onChange={()=>update("type",t)}
            />
            {t}
          </label>
        ))}
      </div>

      <label className="mt-6 flex items-center gap-3">
        <input
          type="checkbox"
          checked={form.isDefault}
          onChange={(e)=>update("isDefault",e.target.checked)}
        />
        Set as Default Address
      </label>

      <div className="mt-8 flex justify-end gap-4">
        <button
          onClick={onCancel}
          className="rounded-xl border px-6 py-3"
        >
          Cancel
        </button>

        <button
          onClick={handleSubmit}
          className="rounded-xl bg-[#0B3C8C] px-6 py-3 font-semibold text-white"
        >
          Save Address
        </button>
      </div>
    </div>
  );
}
