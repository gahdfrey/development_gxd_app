import nodemailer from "nodemailer";

// Account emails (password resets) over the same SMTP settings as the
// landing-page contact form (SMTP_* in env-template.txt).
export function isMailConfigured(): boolean {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  return Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);
}

export async function sendAccountEmail(to: string, subject: string, text: string, html: string): Promise<void> {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error("SMTP is not configured (missing SMTP_HOST/SMTP_USER/SMTP_PASS)");
  }
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT ? parseInt(SMTP_PORT, 10) : 587,
    secure: SMTP_PORT === "465",
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  await transporter.sendMail({ from: `"CareVault" <${SMTP_FROM || SMTP_USER}>`, to, subject, text, html });
}

/** The public base URL for links in emails. */
export function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || "https://carevault.com.ng").replace(/\/$/, "");
}
