import NextAuth, { CredentialsSignin } from "next-auth";
import { authConfig } from "./auth.config";
import Credentials from "next-auth/providers/credentials";
import { getUserByEmail, verifyPassword } from "./lib/auth";
import { logAudit } from "./lib/audit";
import { db } from "./lib/db";
import { auditLogs } from "./lib/db/schema";
import { and, eq, gte, sql } from "drizzle-orm";
import { normalizeEmail } from "@/lib/utils/normalizeEmail";
import { decryptMfaSecret, isMfaRequired, verifyTotp } from "@/lib/mfa";
import { RETIRED_DEFAULT_PASSWORDS } from "@/lib/passwordTokens";
import { users } from "./lib/db/schema";

// Sent back to the login form (as result.code) to ask for, or reject, the
// authenticator-app code. Neither reveals anything before the password
// has been checked.
class MfaCodeRequired extends CredentialsSignin {
  code = "mfa_required";
}
class MfaCodeInvalid extends CredentialsSignin {
  code = "mfa_invalid";
}
// The password was right, but it's a retired shared default (e.g. the old
// patient-portal "Password1"), so the owner must choose a new one first.
class PasswordResetRequired extends CredentialsSignin {
  code = "password_reset_required";
}

// Failed-login lockout: after LOCKOUT_THRESHOLD failures for an email within
// LOCKOUT_WINDOW_MS, further attempts are blocked until the window elapses.
const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

async function recentLoginFailures(email: string): Promise<number> {
  const since = new Date(Date.now() - LOCKOUT_WINDOW_MS);
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.userEmail, email),
        eq(auditLogs.action, "login.failure"),
        gte(auditLogs.createdAt, since),
      ),
    );
  return row?.n ?? 0;
}

export const { handlers, signIn, signOut, auth, unstable_update } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        mfaCode: { label: "Authenticator code", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const email = normalizeEmail(credentials.email as string);

        // Lockout / backoff: block if too many recent failures for this email.
        if ((await recentLoginFailures(email)) >= LOCKOUT_THRESHOLD) {
          void logAudit({
            action: "login.lockout",
            entityType: "auth",
            userEmail: email,
            details: { reason: "too_many_failed_attempts", windowMinutes: 15 },
          });
          return null;
        }

        const user = await getUserByEmail(email);

        if (!user) {
          void logAudit({
            action: "login.failure",
            entityType: "auth",
            userEmail: email,
            details: { reason: "unknown_or_deactivated_user" },
          });
          return null;
        }

        const isValidPassword = await verifyPassword(
          credentials.password as string,
          user.password
        );

        if (!isValidPassword) {
          void logAudit({
            organisationId: user.organisationId,
            userId: user.id,
            userEmail: user.email,
            action: "login.failure",
            entityType: "auth",
            details: { reason: "invalid_password" },
          });
          return null;
        }

        if (RETIRED_DEFAULT_PASSWORDS.has(credentials.password as string)) {
          void logAudit({
            organisationId: user.organisationId,
            userId: user.id,
            userEmail: user.email,
            action: "login.failure",
            entityType: "auth",
            details: { reason: "retired_default_password" },
          });
          throw new PasswordResetRequired();
        }

        // Two-step sign-in, once the user has set it up.
        if (user.mfaEnabledAt && user.mfaSecret) {
          const code = typeof credentials.mfaCode === "string" ? credentials.mfaCode : "";
          if (!code) throw new MfaCodeRequired();
          let valid = false;
          try {
            valid = verifyTotp(decryptMfaSecret(user.mfaSecret), code);
          } catch (err) {
            console.error("[auth] could not read MFA secret:", err);
          }
          if (!valid) {
            void logAudit({
              organisationId: user.organisationId,
              userId: user.id,
              userEmail: user.email,
              action: "login.failure",
              entityType: "auth",
              details: { reason: "invalid_mfa_code" },
            });
            throw new MfaCodeInvalid();
          }
        }

        void logAudit({
          organisationId: user.organisationId,
          userId: user.id,
          userEmail: user.email,
          action: "login.success",
          entityType: "auth",
          details: { mfa: Boolean(user.mfaEnabledAt) },
        });

        // Return user object without password
        return {
          id: String(user.id),
          email: user.email,
          username: user.username,
          firstname: user.firstname,
          lastname: user.lastname,
          role: user.roleName || "User",
          patientId: user.patientId ?? null,
          organisationId: user.organisationId,
          isPlatformAdmin: user.isPlatformAdmin ?? false,
          // Superadmins without two-step sign-in are sent to set it up
          // before they can use anything else (see auth.config.ts).
          mfaSetupRequired: !user.mfaEnabledAt && isMfaRequired(user.roleName, user.isPlatformAdmin ?? false),
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt(params) {
      const token = await authConfig.callbacks.jwt(params);
      // After setting up two-step sign-in the client calls update(); the
      // flag is re-read from the database, never taken from the client.
      if (params.trigger === "update" && token.mfaSetupRequired && token.id) {
        const [row] = await db
          .select({ mfaEnabledAt: users.mfaEnabledAt })
          .from(users)
          .where(eq(users.id, Number(token.id)))
          .limit(1);
        if (row?.mfaEnabledAt) token.mfaSetupRequired = false;
      }
      return token;
    },
  },
});
