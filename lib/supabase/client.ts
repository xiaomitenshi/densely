import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { supabasePublicEnv } from "./env";

/** Browser client, or null when the public Supabase env vars are missing. */
export function createClient() {
  const env = supabasePublicEnv();
  if (!env) return null;
  return createBrowserClient<Database>(env.url, env.key);
}
