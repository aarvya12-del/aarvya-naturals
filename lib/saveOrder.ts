// ⚠️ No longer called anywhere in the app. Kept only so nothing
// breaks if something still imports it — DO NOT reintroduce a call
// to this. Order creation now happens exclusively server-side in
// app/api/complete-order/route.ts, which independently re-verifies
// the payment with Razorpay before writing anything. Firestore
// rules no longer allow the browser to create an `orders` or
// `users/{uid}/orders` document at all (see firestore.rules), so
// calling this from the client will fail with a permissions error
// even if something does still import it.

import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";

import { db } from "@/lib/firebase";
import { CartItem } from "@/context/CartContext";

export type SaveOrderParams = {
  userId: string;

  customer: {
    name: string;
    email: string;
    mobile: string;
  };

  address: {
    house: string;
    street: string;
    area: string;
    city: string;
    state: string;
    pincode: string;
    latitude?: number;
    longitude?: number;
  };

  products: CartItem[];

  subtotal: number;

  shipping: number;

  grandTotal: number;

  razorpayOrderId: string;

  razorpayPaymentId: string;
};

export async function saveOrder({
  userId,
  customer,
  address,
  products,
  subtotal,
  shipping,
  grandTotal,
  razorpayOrderId,
  razorpayPaymentId,
}: SaveOrderParams) {
  const { latitude, longitude, ...restAddress } = address;

  const orderData = {
    userId,

    customer,

    address: {
      ...restAddress,
      ...(latitude !== undefined && longitude !== undefined
        ? { latitude, longitude }
        : {}),
    },

    products,

    subtotal,

    shipping,

    grandTotal,

    razorpayOrderId,

    razorpayPaymentId,

    paymentStatus: "Paid",

    // Payment succeeded, so the order starts life as "Confirmed" rather
    // than "Pending" — admin then moves it through Packed/Shipped/Delivered.
    orderStatus: "Confirmed",

    // Filled in later by the admin panel once the order ships.
    tracking: null,

    // Becomes true the moment stock is actually deducted (when the
    // order is marked Delivered) — prevents deducting twice.
    inventoryUpdated: false,

    createdAt: serverTimestamp(),
  };

  // Main Orders Collection

  const orderRef = await addDoc(
    collection(db, "orders"),
    orderData
  );

  // User Orders Collection

  await setDoc(
    doc(
      db,
      "users",
      userId,
      "orders",
      orderRef.id
    ),
    orderData
  );

  return orderRef.id;
}
