let warned = false;

/** The public Supabase URL and key, or null when either is unset. */
export function supabasePublicEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

/** One clear warning per process when the app is started without Supabase env. */
export function warnMissingSupabaseEnv() {
  if (warned || supabasePublicEnv()) return;
  warned = true;
  console.warn(
    "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Public pages still render; other routes redirect to /login.",
  );
}
