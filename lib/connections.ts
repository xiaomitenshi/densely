import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** The signed-in user's connected social accounts (profile data only). Deduped per request. */
export const getConnections = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("channel_connections").select("*").order("connected_at");
  if (error) throw error;
  return data;
});
