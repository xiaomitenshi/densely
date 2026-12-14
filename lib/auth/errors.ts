type AuthFailure = { message: string; code?: string };

/**
 * Turns a Supabase Auth error into calm copy. Callers log the raw error.
 * Matching prefers the stable `code`, then the message text GoTrue sends.
 */
export function friendlyAuthError(error: AuthFailure): string {
  const code = (error.code ?? "").toLowerCase();
  const msg = error.message.toLowerCase();

  if (code === "invalid_credentials" || msg.includes("invalid login credentials") || msg.includes("invalid credentials")) {
    return "Email or password is incorrect.";
  }
  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
    return "Confirm your email before signing in. Check your inbox for the link.";
  }
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || msg.includes("rate limit")) {
    return "Too many attempts, try again in a few minutes";
  }
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    msg.includes("already registered") ||
    msg.includes("already been registered") ||
    msg.includes("user already exists")
  ) {
    return "An account with that email already exists. Sign in instead.";
  }
  if (code === "weak_password" || (msg.includes("password") && (msg.includes("at least") || msg.includes("weak")))) {
    return "Use a stronger password. It should be at least 6 characters.";
  }
  if (
    code === "email_address_invalid" ||
    msg.includes("unable to validate email") ||
    msg.includes("invalid email") ||
    (msg.includes("email address") && msg.includes("invalid"))
  ) {
    return "That email address doesn't look valid.";
  }
  return "Something went wrong. Please try again.";
}
