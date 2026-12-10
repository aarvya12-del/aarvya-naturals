import PolicyPageLayout from "@/components/PolicyPageLayout";
import PolicySection from "@/components/PolicySection";

export const metadata = {
  title: "Shipping & Delivery Policy | Aarvya Naturals",
};

export default function ShippingPolicyPage() {
  return (
    <PolicyPageLayout
      title="Shipping & Delivery Policy"
      subtitle="How we process, pack and deliver your order"
    >
      <PolicySection heading="Processing Time">
        <p>
          Orders are generally processed within 1–2 business days after
          successful payment confirmation.
        </p>
      </PolicySection>

      <PolicySection heading="Estimated Delivery">
        <div className="overflow-hidden rounded-xl border border-gray-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 font-semibold text-gray-700">Region</th>
                <th className="px-4 py-3 font-semibold text-gray-700">Estimated Delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              <tr>
                <td className="px-4 py-3">Tamil Nadu</td>
                <td className="px-4 py-3">1–3 Business Days</td>
              </tr>
              <tr>
                <td className="px-4 py-3">South India</td>
                <td className="px-4 py-3">2–5 Business Days</td>
              </tr>
              <tr>
                <td className="px-4 py-3">Rest of India</td>
                <td className="px-4 py-3">3–7 Business Days</td>
              </tr>
              <tr>
                <td className="px-4 py-3">Remote Locations</td>
                <td className="px-4 py-3">5–10 Business Days</td>
              </tr>
            </tbody>
          </table>
        </div>
      </PolicySection>

      <PolicySection heading="Shipping Charges">
        <p>
          Shipping charges are calculated during checkout based on the
          total weight of your order and your delivery location. Weight is
          rounded up to the next whole kilogram, and the charge is the
          per-kg rate for your area multiplied by that weight. For
          selected nearby areas in Coimbatore, a flat delivery charge
          applies, and delivery is free on orders of ₹500 and above.
        </p>
      </PolicySection>

      <PolicySection heading="Packaging">
        <p>
          All products are hygienically packed using food-grade packaging
          materials.
        </p>
      </PolicySection>

      <PolicySection heading="Delivery Partners">
        <p>Orders are shipped through reliable courier partners.</p>
      </PolicySection>

      <PolicySection heading="Delivery Delays">
        <p>
          Delays may occur due to weather, natural disasters, government
          restrictions or courier network issues.
        </p>
      </PolicySection>

      <PolicySection heading="Incorrect Address">
        <p>
          Customers are responsible for providing accurate delivery details.
        </p>
      </PolicySection>

      <PolicySection heading="Damaged Packages">
        <p>
          Please take photographs before opening and contact us within 24
          hours with your Order ID.
        </p>
      </PolicySection>

      <PolicySection heading="Contact">
        <p>
          Aarvya Naturals
          <br />
          Email:{" "}
          <a href="mailto:aarvya12@gmail.com" className="text-[#0B3C8C] hover:underline">
            aarvya12@gmail.com
          </a>
        </p>
      </PolicySection>
    </PolicyPageLayout>
  );
}
