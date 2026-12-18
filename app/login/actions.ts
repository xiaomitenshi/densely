"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { friendlyAuthError } from "@/lib/auth/errors";
import { supabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string } | undefined;

const NOT_CONFIGURED = "Supabase is not configured.";

function credentials(formData: FormData) {
  return {
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
}

function authFailure(kind: "Sign-in" | "Sign-up", error: { message: string; code?: string }): AuthState {
  console.error(`${kind} failed:`, error.code ?? "no_code", error.message);
  return { error: friendlyAuthError(error) };
}

export async function login(_: AuthState, formData: FormData): Promise<AuthState> {
  if (!supabasePublicEnv()) return { error: NOT_CONFIGURED };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials(formData));
  if (error) return authFailure("Sign-in", error);
  redirect("/app");
}

export async function signup(_: AuthState, formData: FormData): Promise<AuthState> {
  if (!supabasePublicEnv()) return { error: NOT_CONFIGURED };
  const supabase = await createClient();
  const origin = (await headers()).get("origin");
  const { data, error } = await supabase.auth.signUp({
    ...credentials(formData),
    options: { emailRedirectTo: `${origin}/auth/confirm` },
  });
  if (error) return authFailure("Sign-up", error);
  // With email confirmation on (the Supabase default), there is no session yet.
  if (!data.session) return { message: "Check your email to confirm your account." };
  redirect("/app");
}

export async function signout() {
  if (supabasePublicEnv()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
