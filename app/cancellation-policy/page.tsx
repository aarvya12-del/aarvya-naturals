import Link from "next/link";
import PolicyPageLayout from "@/components/PolicyPageLayout";
import PolicySection from "@/components/PolicySection";

export const metadata = {
  title: "Cancellation Policy | Aarvya Naturals",
};

export default function CancellationPolicyPage() {
  return (
    <PolicyPageLayout title="Cancellation Policy">
      <PolicySection heading="Before Dispatch">
        <p>Orders may be cancelled only before dispatch.</p>
      </PolicySection>

      <PolicySection heading="After Dispatch">
        <p>
          Once handed over to the courier partner, cancellation is no longer
          possible.
        </p>
      </PolicySection>

      <PolicySection heading="Refunds">
        <p>
          Eligible refunds will be processed according to our{" "}
          <Link href="/refund-policy" className="text-[#0B3C8C] hover:underline">
            Refund &amp; Return Policy
          </Link>
          .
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
