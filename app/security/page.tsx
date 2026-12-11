import type { Metadata } from "next";
import { CONTACT_EMAIL, LegalPage, List, Section } from "@/app/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Security - CareVault",
  description: "How CareVault protects patient data, and how to report a security issue.",
};

// Only list controls that exist in the product today.
export default function SecurityPage() {
  return (
    <LegalPage
      title="Security"
      intro="Hospitals trust us with patient records. This page sets out how we protect them, in plain terms."
    >
      <Section heading="Keeping each facility separate">
        <p>
          Every record belongs to one facility, and every request is checked against the signed-in user&apos;s facility,
          so one hospital cannot see another&apos;s data.
        </p>
      </Section>

      <Section heading="Who can see what">
        <List
          items={[
            "Role-based access: front desk, clinicians, lab, radiology, pharmacy and finance staff each see only what their role allows.",
            "Permissions are checked on every request, so a deactivated user loses access straight away.",
            "New facilities are verified before they can register patients.",
          ]}
        />
      </Section>

      <Section heading="Signing in">
        <List
          items={[
            "Passwords must be at least 12 characters and are stored only as one-way hashes.",
            "After repeated failed sign-ins, the account is locked for 15 minutes.",
            "Superadmins must use two-step sign-in with an authenticator app. Other users can turn it on.",
            "Sessions end after an 8-hour shift.",
            "Password reset links are single-use and expire after 30 minutes.",
          ]}
        />
      </Section>

      <Section heading="Audit trail">
        <p>
          Sign-ins and changes to records are logged with who did it and when, so facilities can see who accessed or
          changed a patient&apos;s file.
        </p>
      </Section>

      <Section heading="Data in transit and in your browser">
        <List
          items={[
            "All traffic uses HTTPS, and browsers are told to refuse insecure connections (HSTS).",
            "Security headers stop other sites from embedding CareVault pages and limit what scripts can run.",
          ]}
        />
      </Section>

      <Section heading="Where data is stored">
        <p>
          The database and application servers are hosted in London, United Kingdom. See our{" "}
          <a className="text-blue-600 underline" href="/privacy">Privacy Policy</a> for how we handle transfers
          outside Nigeria.
        </p>
      </Section>

      <Section heading="Reporting a security issue">
        <p>
          If you think you have found a security problem, please email{" "}
          <a className="text-blue-600 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with the details,
          and don&apos;t access other people&apos;s data while checking it. We will reply and keep you updated. Our
          security.txt file is at{" "}
          <a className="text-blue-600 underline" href="/.well-known/security.txt">/.well-known/security.txt</a>.
        </p>
      </Section>
    </LegalPage>
  );
}
