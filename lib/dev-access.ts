/**
 * Prototype-only tools (like resetting the organization) are limited to the
 * emails in ORG_RESET_EMAILS (comma-separated, case-insensitive). Unset = nobody.
 */
export function canResetOrganization(email: string | null | undefined): boolean {
  if (!email) return false;
  const allowed = (process.env.ORG_RESET_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}
