import PolicyPageLayout from "@/components/PolicyPageLayout";
import PolicySection from "@/components/PolicySection";
import { BadgeCheck, X } from "@/components/Icons";

export const metadata = {
  title: "Refund & Return Policy | Aarvya Naturals",
};

export default function RefundPolicyPage() {
  return (
    <PolicyPageLayout
      title="Refund & Return Policy"
      subtitle="As we deal with food products, returns are accepted only under specific circumstances"
    >
      <PolicySection heading="Eligible Cases">
        <ul className="space-y-2">
          {[
            "Wrong product delivered",
            "Damaged product received",
            "Missing item in shipment",
            "Order cancelled before dispatch",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <BadgeCheck size={18} className="mt-0.5 shrink-0 text-green-600" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </PolicySection>

      <PolicySection heading="Non-Eligible Cases">
        <ul className="space-y-2">
          {[
            "Change of mind",
            "Taste preference",
            "Opened or consumed food products",
            "Damage after delivery",
            "Incorrect delivery address",
            "Failed delivery due to customer unavailability",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <X size={18} className="mt-0.5 shrink-0 text-red-500" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </PolicySection>

      <PolicySection heading="Quality Assurance">
        <p>All products undergo quality checks before dispatch.</p>
      </PolicySection>

      <PolicySection heading="Refund Processing">
        <p>
          Approved refunds are processed within 5–7 business days to the
          original payment method.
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
