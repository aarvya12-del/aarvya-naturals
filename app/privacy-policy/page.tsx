import PolicyPageLayout from "@/components/PolicyPageLayout";
import PolicySection from "@/components/PolicySection";

export const metadata = {
  title: "Privacy Policy | Aarvya Naturals",
};

export default function PrivacyPolicyPage() {
  return (
    <PolicyPageLayout title="Privacy Policy" effectiveDate="07 August 2026">
      <PolicySection heading="1. Introduction">
        <p>
          Welcome to Aarvya Naturals. Your privacy is important to us. This
          Privacy Policy explains how we collect, use, store, and protect
          your personal information when you visit our website or place an
          order with us.
        </p>
        <p>
          By using our website, you agree to the practices described in this
          Privacy Policy.
        </p>
      </PolicySection>

      <PolicySection heading="2. Information We Collect">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Full Name</li>
          <li>Mobile Number</li>
          <li>Email Address</li>
          <li>Billing &amp; Shipping Address</li>
          <li>Order History</li>
          <li>Payment Status</li>
          <li>Device Information</li>
          <li>Browser Information</li>
          <li>IP Address (for security purposes)</li>
        </ul>
        <p className="mt-3 text-sm text-gray-500">
          Note: Aarvya Naturals never stores your debit/credit card details,
          UPI PIN, CVV, or banking passwords.
        </p>
      </PolicySection>

      <PolicySection heading="3. How We Use Your Information">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Process and deliver your orders</li>
          <li>Provide customer support</li>
          <li>Send order confirmations and shipping updates</li>
          <li>Improve our products and website</li>
          <li>Prevent fraud and unauthorized transactions</li>
          <li>Comply with legal requirements</li>
        </ul>
      </PolicySection>

      <PolicySection heading="4. Payment Security">
        <p>
          All online payments are processed securely through trusted payment
          gateways such as Razorpay. Aarvya Naturals does not have access to
          or store your complete payment credentials.
        </p>
      </PolicySection>

      <PolicySection heading="5. Cookies">
        <p>
          We use cookies to improve browsing experience and remember user
          preferences.
        </p>
      </PolicySection>

      <PolicySection heading="6. Data Protection">
        <p>
          We implement appropriate technical and organizational security
          measures to protect your information.
        </p>
      </PolicySection>

      <PolicySection heading="7. Third-Party Services">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Firebase</li>
          <li>Razorpay</li>
          <li>Resend</li>
          <li>Vercel</li>
        </ul>
      </PolicySection>

      <PolicySection heading="8. Children's Privacy">
        <p>
          Our products are suitable for all ages, but our website is
          intended to be used by adults for placing orders. We do not
          knowingly collect personal information from children under 18. If
          you believe a child has provided us with personal information,
          please contact us at aarvya12@gmail.com and we will promptly
          delete it.
        </p>
      </PolicySection>

      <PolicySection heading="9. Changes to this Policy">
        <p>We may update this policy from time to time.</p>
      </PolicySection>

      <PolicySection heading="10. Contact">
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
