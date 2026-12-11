// The one password rule for every account, checked on the server for every
// new or changed password (and mirrored in the forms for quick feedback).
// Sign-in does NOT apply it, so older, shorter passwords keep working until
// they are changed.
export const PASSWORD_MIN_LENGTH = 12;
// bcrypt ignores everything after 72 bytes, so longer passwords would give
// a false sense of strength.
export const PASSWORD_MAX_LENGTH = 72;

export const PASSWORD_RULE_TEXT = `At least ${PASSWORD_MIN_LENGTH} characters. A short phrase is easiest to remember.`;

/** Returns an error message, or null when the password is acceptable. */
export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || password.length === 0) return "Password is required";
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_LENGTH) {
    return `Password must be at most ${PASSWORD_MAX_LENGTH} characters`;
  }
  return null;
}
