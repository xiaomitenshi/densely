"use client";

import { useActionState, useState } from "react";
import { login, signup, type AuthState } from "./actions";

type Mode = "login" | "signup";

const COPY = {
  login: { title: <>Sign in to <EditorWord>Zensely</EditorWord></>, cta: "Sign in", pending: "Signing in…", switchText: "New to Zensely?", switchCta: "Create an account" },
  signup: { title: "Create your account", cta: "Create account", pending: "Creating account…", switchText: "Already have an account?", switchCta: "Sign in" },
} as const;

export function LoginForm({ configured = true }: { configured?: boolean }) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [loginState, loginAction, loggingIn] = useActionState<AuthState, FormData>(login, undefined);
  const [signupState, signupAction, signingUp] = useActionState<AuthState, FormData>(signup, undefined);

  const state = mode === "login" ? loginState : signupState;
  const pending = mode === "login" ? loggingIn : signingUp;
  const copy = COPY[mode];

  if (!configured) {
    return (
      <div className="flex w-full max-w-[380px] flex-col gap-[clamp(0.75rem,4dvh,2rem)]">
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight">
          Sign in to <EditorWord>Zensely</EditorWord>
        </h1>
        <Notice tone="error">Supabase is not configured.</Notice>
        <p className="text-sm text-muted">
          Add the project URL and publishable key, then restart the app.
        </p>
      </div>
    );
  }

  if (mode === "signup" && signupState?.message) {
    return (
      <div className="flex w-full max-w-[380px] flex-col gap-[clamp(0.75rem,4dvh,2rem)]">
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight">Check your email</h1>
        <Notice tone="info">{signupState.message}</Notice>
        <p className="text-sm text-muted">
          {email ? (
            <>
              We sent the link to <span className="text-foreground">{email}</span>. Open it to confirm your account, then sign in.
            </>
          ) : (
            "Open the link to confirm your account, then sign in."
          )}
        </p>
        <button type="button" onClick={() => setMode("login")} className="btn btn-primary w-full">
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-[380px] flex-col gap-[clamp(0.75rem,4dvh,2rem)]">
      <h1 className="text-[28px] leading-tight font-semibold tracking-tight">{copy.title}</h1>

      <form action={mode === "login" ? loginAction : signupAction} className="flex flex-col gap-[clamp(0.5rem,2.5dvh,1.25rem)]">
        <label className="flex flex-col gap-2">
          <span className="label">Email</span>
          <input name="email" type="email" required autoComplete="email" placeholder="you@company.com"
            value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
        </label>
        <label className="flex flex-col gap-2">
          <span className="label">Password</span>
          <input name="password" type="password" required minLength={6} placeholder="At least 6 characters"
            autoComplete={mode === "login" ? "current-password" : "new-password"} className="field" />
        </label>

        {state?.error && <Notice tone="error">{state.error}</Notice>}

        <button type="submit" disabled={pending} className="btn btn-primary mt-1 w-full">
          {pending ? copy.pending : copy.cta}
        </button>
      </form>

      <p className="text-sm text-muted">
        {copy.switchText}{" "}
        <button type="button" onClick={() => setMode(mode === "login" ? "signup" : "login")}
          className="cursor-pointer font-medium text-accent underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
          {copy.switchCta}
        </button>
      </p>
    </div>
  );
}

/**
 * A word shown like a selection in a text editor: inverted block behind it
 * and a blinking caret after it (violet, pink in dark mode). The caret holds still under
 * reduced motion.
 */
function EditorWord({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap">
      <span className="bg-foreground px-1.5 text-background">{children}</span>
      <span aria-hidden="true" className="ml-1 inline-block h-[1.1em] w-[3px] bg-accent motion-safe:animate-caret" />
    </span>
  );
}

/** A square panel with a status circle: structure plus a marker. */
function Notice({ tone, children }: { tone: "error" | "info"; children: React.ReactNode }) {
  return (
    <p role={tone === "error" ? "alert" : "status"}
      className="flex items-start gap-3 border border-line bg-surface px-3 py-2.5 text-sm">
      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${tone === "error" ? "bg-blush" : "bg-brand"}`} />
      {children}
    </p>
  );
}
