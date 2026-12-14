import { createServerClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { supabasePublicEnv } from "./env";

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super("Supabase is not configured.");
    this.name = "SupabaseNotConfiguredError";
  }
}

// Create a new client per request; never share one across requests.
export async function createClient() {
  const env = supabasePublicEnv();
  if (!env) throw new SupabaseNotConfiguredError();

  const cookieStore = await cookies();
  // Supabase auth reads the clock (Date.now) to check token expiry. With Cache
  // Components on, that read must happen at request time, not while
  // prerendering. io() suspends during prerender and resolves instantly at
  // request time, in actions and in route handlers.
  await io();

  return createServerClient<Database>(
    env.url,
    env.key,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // Safe to ignore: proxy.ts refreshes the session on every request.
          }
        },
      },
    },
  );
}
