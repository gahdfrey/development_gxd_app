// Login emails are stored and compared in one canonical form, so
// "John@Gmail.com" and "john@gmail.com" are the same account everywhere:
// sign-in, lockout counting, duplicate checks and patient matching.
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
