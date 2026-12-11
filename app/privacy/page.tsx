import type { Metadata } from "next";
import { CONTACT_ADDRESS, CONTACT_EMAIL, LegalPage, List, Section } from "@/app/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Privacy Policy - CareVault",
  description: "How CareVault collects, uses and protects personal and health data under Nigeria's Data Protection Act 2023.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="This policy explains what personal data CareVault handles, why, where it is stored, and the rights you have under the Nigeria Data Protection Act 2023 (NDPA) and the GAID 2025."
    >
      <Section heading="1. Who we are and our role">
        <p>
          CareVault provides electronic health record software to hospitals and clinics in Nigeria. Our contact
          address is {CONTACT_ADDRESS}, and you can reach us at{" "}
          <a className="text-blue-600 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
        <p>We play two different roles:</p>
        <List
          items={[
            <><strong>For patient records</strong>, the hospital or clinic that treats you is the data controller. It decides what is recorded and why. CareVault is its data processor: we store and process that data only on the facility&apos;s instructions.</>,
            <><strong>For our own website and facility accounts</strong> (for example the people who sign up a facility, and enquiries sent through our contact form), CareVault is the data controller.</>,
          ]}
        />
        <p>If you are a patient and want to use your rights over your health record, contact your facility first. We will help it respond.</p>
      </Section>

      <Section heading="2. What we collect">
        <List
          items={[
            "Staff accounts: name, username, email, role, department and, where relevant, professional licence details.",
            "Patient records entered by facilities: identity and contact details, next of kin, insurance or HMO details, and health information such as diagnoses, prescriptions, lab and imaging results, admissions and vaccinations.",
            "Billing records: invoices, payments and HMO claims.",
            "Security records: sign-in attempts and an audit trail of who viewed or changed records.",
            "Website enquiries: the name, contact details and message you send us.",
          ]}
        />
      </Section>

      <Section heading="3. Why we use it and our legal basis">
        <List
          items={[
            "To provide the service to facilities under our contract with them.",
            "Health data is sensitive personal data. Facilities record the patient's explicit consent at registration, and may also rely on the other grounds the NDPA allows for healthcare, such as providing medical care.",
            "To keep the service secure, prevent misuse and meet our legal obligations.",
            "To reply to enquiries you send us.",
          ]}
        />
        <p>We do not sell personal data, and we do not use patient data for advertising.</p>
      </Section>

      <Section heading="4. Where data is stored">
        <p>
          CareVault&apos;s database and application servers are hosted in London, United Kingdom. This is a transfer of
          personal data outside Nigeria. We carry out such transfers only in line with Part VIII of the NDPA and the
          GAID, using the safeguards they require. You can ask us for details of the safeguards in place.
        </p>
      </Section>

      <Section heading="5. Who we share it with">
        <p>We use a small number of service providers who process data for us under contract:</p>
        <List
          items={[
            "Vercel: application hosting and storage of uploaded files such as lab results.",
            "Neon: database hosting.",
            "Paystack: processing online payments, when a facility uses them.",
            "Termii: sending SMS messages such as appointment reminders, when a facility turns them on.",
            "Our email provider: sending account and contact-form emails.",
          ]}
        />
        <p>We may also disclose data where the law requires it, for example to a regulator or under a court order.</p>
      </Section>

      <Section heading="6. How long we keep it">
        <p>
          Patient records are kept for as long as the facility instructs us, in line with its obligations under the
          National Health Act 2014. When a facility leaves CareVault, we return its data and then delete it within
          the period agreed in our contract. Audit and security records are kept for as long as needed to protect
          the service and meet legal requirements.
        </p>
      </Section>

      <Section heading="7. How we protect it">
        <p>
          Access is role-based, every view and change of a record is logged, all traffic uses HTTPS, and each
          facility&apos;s data is kept separate from every other facility&apos;s. See our{" "}
          <a className="text-blue-600 underline" href="/security">Security page</a> for more.
        </p>
      </Section>

      <Section heading="8. Your rights">
        <p>Under the NDPA you have the right to:</p>
        <List
          items={[
            "be told how your data is used, and get a copy of it;",
            "have inaccurate data corrected;",
            "have data deleted or its use restricted, where the law allows;",
            "withdraw consent, without affecting what was done before;",
            "object to certain processing, and receive your data in a portable format;",
            "complain to the Nigeria Data Protection Commission (NDPC).",
          ]}
        />
        <p>
          Patients should send requests to their facility, which can handle them in CareVault. Anyone else can
          email us at <a className="text-blue-600 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Section>

      <Section heading="9. Data breaches">
        <p>
          If a breach affects personal data, we will tell the affected facilities without undue delay so that they,
          and we where required, can notify the NDPC within 72 hours and inform the people affected.
        </p>
      </Section>

      <Section heading="10. Changes to this policy">
        <p>We will update this page when our practices change, and tell facilities about significant changes.</p>
      </Section>
    </LegalPage>
  );
}
