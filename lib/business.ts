import { cache } from "react";
import { supabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user's business (one per user), or null if they haven't
 * finished onboarding. Deduped per request.
 */
export const getBusiness = cache(async () => {
  if (!supabasePublicEnv()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("businesses").select("*").maybeSingle();
  if (error) throw error;
  return data;
});
