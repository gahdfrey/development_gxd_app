-- Store login emails in lowercase, matching lib/utils/normalizeEmail.ts.
-- users.email is unique system-wide, so a row is skipped when another user
-- already holds the same email in a different case; sign-in still finds it,
-- because getUserByEmail compares lower(email).
UPDATE "users" AS u
SET "email" = lower(u."email")
WHERE u."email" <> lower(u."email")
  AND NOT EXISTS (
    SELECT 1 FROM "users" AS o
    WHERE o."id" <> u."id" AND lower(o."email") = lower(u."email")
  );
--> statement-breakpoint
-- Patient records hold the same email as the portal login (not unique here).
UPDATE "patients"
SET "email" = lower(trim("email"))
WHERE "email" IS NOT NULL AND "email" <> lower(trim("email"));
