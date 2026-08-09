import PolicyPageLayout from "@/components/PolicyPageLayout";
import PolicySection from "@/components/PolicySection";

export const metadata = {
  title: "Terms & Conditions | Aarvya Naturals",
};

export default function TermsAndConditionsPage() {
  return (
    <PolicyPageLayout title="Terms & Conditions">
      <PolicySection heading="Acceptance">
        <p>
          By using the Aarvya Naturals website, you agree to these Terms &amp;
          Conditions.
        </p>
      </PolicySection>

      <PolicySection heading="Product Availability">
        <p>Products are subject to availability.</p>
      </PolicySection>

      <PolicySection heading="Pricing">
        <p>Prices may change without prior notice.</p>
      </PolicySection>

      <PolicySection heading="Product Images">
        <p>
          Actual product appearance may vary due to natural variations and
          packaging updates.
        </p>
      </PolicySection>

      <PolicySection heading="Product Information">
        <p>
          Minor variations may occur due to seasonal sourcing and natural
          characteristics.
        </p>
      </PolicySection>

      <PolicySection heading="Food Products">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Store products as recommended.</li>
          <li>Consume before expiry.</li>
          <li>Check ingredients if you have allergies.</li>
        </ul>
      </PolicySection>

      <PolicySection heading="Intellectual Property">
        <p>
          All content, logos, branding, images and text belong to Aarvya
          Naturals.
        </p>
      </PolicySection>

      <PolicySection heading="Limitation of Liability">
        <p>
          Aarvya Naturals shall not be liable for indirect or consequential
          damages except where required by law.
        </p>
      </PolicySection>

      <PolicySection heading="Force Majeure">
        <p>
          We are not responsible for delays caused by events beyond our
          control.
        </p>
      </PolicySection>

      <PolicySection heading="Governing Law">
        <p>
          These terms are governed by the laws of India. Jurisdiction:
          Coimbatore, Tamil Nadu.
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
