import type { Metadata } from "next";
import { LegalPage, List, Section } from "@/app/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Cookie Policy - CareVault",
  description: "The cookies CareVault uses and why.",
};

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookie Policy"
      intro="CareVault uses only the cookies it needs to sign you in and keep your account secure. We do not use advertising or tracking cookies."
    >
      <Section heading="Cookies we use">
        <List
          items={[
            <><strong>Session cookie</strong>: keeps you signed in during your shift. It expires after 8 hours.</>,
            <><strong>Security (CSRF) cookie</strong>: protects sign-in and forms against forged requests.</>,
            <><strong>Callback cookie</strong>: remembers which page to return you to after signing in.</>,
          ]}
        />
        <p>
          These cookies are strictly necessary for the service to work, so they don&apos;t need your consent and can&apos;t be
          turned off within CareVault. You can clear them in your browser at any time, which will sign you out.
        </p>
      </Section>

      <Section heading="Changes">
        <p>If we ever add a cookie that isn&apos;t strictly necessary, we will update this page and ask for your consent first.</p>
      </Section>
    </LegalPage>
  );
}
