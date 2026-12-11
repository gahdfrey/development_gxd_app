import type { Metadata } from "next";
import { CONTACT_EMAIL, LegalPage, List, Section } from "@/app/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms of Service - CareVault",
  description: "The terms that apply when a facility and its staff use CareVault.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="These terms apply when a hospital or clinic (the “facility”) and its staff use CareVault. By creating an account, you accept them on behalf of your facility."
    >
      <Section heading="1. The service">
        <p>
          CareVault is electronic health record and hospital management software, provided online. Features may
          change over time. We will tell facilities in advance about changes that remove something they rely on.
        </p>
      </Section>

      <Section heading="2. Accounts and verification">
        <List
          items={[
            "The person who signs up must be authorised to act for the facility.",
            "Before a facility can register patients, we verify it, for example by checking its CAC registration, facility licence and the medical director's MDCN registration.",
            "The facility decides who gets an account and what role they have, and must remove access when someone leaves.",
            "Users must keep their sign-in details private and must not share accounts.",
          ]}
        />
      </Section>

      <Section heading="3. Patient data">
        <List
          items={[
            "The facility owns its patient records and is the data controller. CareVault processes them only to provide the service, as described in our Privacy Policy.",
            "The facility is responsible for having a lawful basis for the data it records, including patients' consent where required.",
            "We keep each facility's data separate and do not access patient records except to provide support the facility asks for, to keep the service secure, or where the law requires it.",
          ]}
        />
      </Section>

      <Section heading="4. Acceptable use">
        <p>You must not:</p>
        <List
          items={[
            "try to access another facility's data or any account that isn't yours;",
            "test, scan or attack the service's security without our written permission;",
            "upload unlawful material or malware;",
            "use the service in a way that breaks Nigerian law or professional rules.",
          ]}
        />
      </Section>

      <Section heading="5. Clinical responsibility">
        <p>
          CareVault is a record-keeping and workflow tool. Alerts such as allergy warnings support clinicians but do
          not replace their judgement. Clinical decisions remain the responsibility of the facility and its licensed
          professionals.
        </p>
      </Section>

      <Section heading="6. Fees">
        <p>
          A facility can create its workspace free of charge. Fees for ongoing use are agreed with each facility in
          naira, in a separate quote or agreement.
        </p>
      </Section>

      <Section heading="7. Leaving CareVault">
        <p>
          A facility can stop using CareVault at any time. On request we will provide an export of its data in a
          standard format, then delete it within the period agreed with the facility.
        </p>
      </Section>

      <Section heading="8. Availability and liability">
        <p>
          We work to keep CareVault available and secure, but we cannot promise it will never be interrupted.
          Facilities should keep a plan for working during outages. To the extent the law allows, our liability is
          limited to the fees the facility paid us in the 12 months before the claim.
        </p>
      </Section>

      <Section heading="9. Suspension">
        <p>
          We may suspend an account that breaks these terms or puts other facilities&apos; data at risk. Where we can, we
          will warn the facility first.
        </p>
      </Section>

      <Section heading="10. Governing law and contact">
        <p>
          These terms are governed by the laws of the Federal Republic of Nigeria. Questions:{" "}
          <a className="text-blue-600 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Section>
    </LegalPage>
  );
}
