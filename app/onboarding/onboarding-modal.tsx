"use client";

import { useActionState, useEffect, useId, useRef, useState, startTransition } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Orbits } from "@/components/brand/illustrations";
import { Select } from "@/components/ui/select";
import {
  CUSTOMER_BASES,
  CUSTOMER_TYPES,
  MARKETING_GOALS,
  REGIONS,
  validateBusiness,
  validateCustomers,
  type FieldErrors,
  type OnboardingRaw,
} from "@/lib/onboarding/options";
import { completeOnboarding, type OnboardingState } from "./actions";
import { LinkPreview } from "./link-preview";

const STEPS = [
  { title: "Tell us about your business", label: "Business" },
  { title: "Who are your customers?", label: "Customers" },
] as const;

/**
 * First-run onboarding. A native modal <dialog> (focus trap, inert page,
 * Escape disabled) that can't be dismissed until the business row is saved;
 * the server action then refreshes the route and this unmounts.
 */
export function OnboardingModal() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<0 | 1>(0);
  const [values, setValues] = useState<OnboardingRaw>({ customer_regions: [], marketing_goals: [] });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [state, formAction, pending] = useActionState<OnboardingState, FormData>(completeOnboarding, undefined);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const shownErrors: FieldErrors = { ...state?.fieldErrors, ...errors };

  const set = <K extends keyof OnboardingRaw>(key: K, value: OnboardingRaw[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const toggle = (key: "customer_regions" | "marketing_goals", value: string) => {
    const current = values[key] ?? [];
    set(key, current.includes(value) ? current.filter((v) => v !== value) : [...current, value]);
  };

  const next = () => {
    const e = validateBusiness(values);
    setErrors(e);
    if (Object.keys(e).length === 0) setStep(1);
  };

  const submit = () => {
    const e = validateCustomers(values);
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    const fd = new FormData();
    for (const [key, value] of Object.entries(values)) {
      if (Array.isArray(value)) value.forEach((v) => fd.append(key, v));
      else if (value) fd.set(key, value);
    }
    startTransition(() => formAction(fd));
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="onboarding-title"
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[min(100%-2rem,52rem)] max-w-none overflow-visible bg-transparent p-0 text-foreground backdrop:bg-[#0b0a10]/70"
    >
      <div className="grid overflow-hidden border border-line bg-background shadow-block-lg md:grid-cols-[14rem_minmax(0,1fr)]">
        {/* Rail: progress + brand illustration. Always dark. */}
        <aside className="hidden flex-col justify-between border-r border-line bg-[#0b0a10] p-6 text-white md:flex">
          <div className="flex flex-col gap-8">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <LogoMark className="size-5" />
              Setup
            </span>
            <ol className="flex flex-col gap-4">
              {STEPS.map((s, i) => {
                const done = i < step;
                const active = i === step;
                return (
                  <li key={s.label} className="flex items-center gap-3 text-sm">
                    <span
                      className={`grid size-6 place-items-center text-xs font-semibold ${
                        active || done ? "bg-[#5e17eb] text-white" : "border border-white/25 text-white/50"
                      }`}
                    >
                      {done ? "✓" : i + 1}
                    </span>
                    <span className={active ? "text-white" : "text-white/50"}>{s.label}</span>
                  </li>
                );
              })}
            </ol>
          </div>
          <Orbits animated className="size-32 self-center" />
        </aside>

        {/* Step content */}
        {/* Fixed size: the modal never resizes between steps or as the preview loads; the body scrolls instead. */}
        <div className="flex h-[min(40rem,calc(100dvh-2rem))] min-h-0 flex-col">
          <header className="border-b border-line px-6 pt-6 pb-5 sm:px-8">
            <p className="text-xs font-medium text-muted">
              Step {step + 1} of {STEPS.length}
            </p>
            <h2 id="onboarding-title" className="mt-1 text-xl font-semibold tracking-tight">
              {STEPS[step].title}
            </h2>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-6 [scrollbar-gutter:stable] sm:px-8">
            {step === 0 ? (
              <>
                <Field label="Business / Personality" error={shownErrors.name}>
                  {(id, describedBy) => (
                    <input id={id} aria-describedby={describedBy} aria-invalid={!!shownErrors.name}
                      className="field" autoFocus autoComplete="organization" placeholder="Acme Inc. or Jane Doe"
                      value={values.name ?? ""} onChange={(e) => set("name", e.target.value)} />
                  )}
                </Field>
                <Field label="Touchpoints" error={shownErrors.url}>
                  {(id, describedBy) => (
                    <input id={id} aria-describedby={describedBy} aria-invalid={!!shownErrors.url}
                      className="field" inputMode="url" autoComplete="url" spellCheck={false}
                      placeholder="Website, Instagram, LinkedIn, TikTok, X, YouTube…"
                      value={values.url ?? ""} onChange={(e) => set("url", e.target.value)} />
                  )}
                </Field>
                <LinkPreview input={values.url ?? ""} />
              </>
            ) : (
              <>
                <ChoiceGroup label="Who do you sell to?" error={shownErrors.customer_type} columns="grid grid-cols-2 sm:grid-cols-4">
                  {CUSTOMER_TYPES.map((o) => (
                    <Choice key={o.value} name="customer_type" tall checked={values.customer_type === o.value}
                      onChange={() => set("customer_type", o.value)}>
                      <CustomerTypeGlyph type={o.value} />
                      <span className="font-medium">{o.label}</span>
                      <span className="text-xs opacity-70">{o.hint}</span>
                    </Choice>
                  ))}
                </ChoiceGroup>
                <Field label="Describe your ideal customer" error={shownErrors.ideal_customer}>
                  {(id, describedBy) => (
                    <textarea id={id} aria-describedby={describedBy} aria-invalid={!!shownErrors.ideal_customer}
                      rows={3} maxLength={1000}
                      className="field h-auto resize-none py-2.5"
                      placeholder="e.g. Marketing leads at mid-size e-commerce brands who want to grow repeat purchases."
                      value={values.ideal_customer ?? ""} onChange={(e) => set("ideal_customer", e.target.value)} />
                  )}
                </Field>
                <ChoiceGroup label="Where are your customers?" error={shownErrors.customer_regions} columns="flex flex-wrap">
                  {REGIONS.map((o) => (
                    <Chip key={o.value} checked={values.customer_regions?.includes(o.value) ?? false}
                      onChange={() => toggle("customer_regions", o.value)}>
                      {o.label}
                    </Chip>
                  ))}
                </ChoiceGroup>
                <Field label="Current customer base" optional error={shownErrors.customer_base}>
                  {(id, describedBy) => (
                    <Select id={id} aria-describedby={describedBy} invalid={!!shownErrors.customer_base}
                      options={CUSTOMER_BASES} placeholder="Select a range" clearLabel="Not sure"
                      value={values.customer_base ?? ""} onChange={(v) => set("customer_base", v)} />
                  )}
                </Field>
                <ChoiceGroup label="Marketing goals" optional error={shownErrors.marketing_goals} columns="flex flex-wrap">
                  {MARKETING_GOALS.map((o) => (
                    <Chip key={o.value} checked={values.marketing_goals?.includes(o.value) ?? false}
                      onChange={() => toggle("marketing_goals", o.value)}>
                      {o.label}
                    </Chip>
                  ))}
                </ChoiceGroup>
              </>
            )}

          </div>

          {/* Outside the scroll area so a save error is always visible. */}
          {state?.error && (
            <p role="alert" className="flex items-center gap-3 border-t border-line bg-surface px-6 py-2.5 text-sm sm:px-8">
              <span className="size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
              {state.error}
            </p>
          )}
          <footer className="flex items-center justify-between gap-3 border-t border-line px-6 py-4 sm:px-8">
            {step === 1 ? (
              <button type="button" className="btn btn-secondary" disabled={pending} onClick={() => setStep(0)}>
                Back
              </button>
            ) : (
              <span />
            )}
            {step === 0 ? (
              <button type="button" className="btn btn-primary" onClick={next}>
                Continue
              </button>
            ) : (
              <button type="button" className="btn btn-primary" disabled={pending} onClick={submit}>
                {pending ? "Saving…" : "Finish setup"}
              </button>
            )}
          </footer>
        </div>
      </div>
    </dialog>
  );
}

/* ---------------------------------------------------------------------------
 * Form pieces
 * ------------------------------------------------------------------------ */

function Field({
  label,
  optional,
  error,
  children,
}: {
  label: string;
  optional?: boolean;
  error?: string;
  children: (id: string, describedBy: string | undefined) => React.ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="label">
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
      </label>
      {children(id, error ? errorId : undefined)}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

function ChoiceGroup({
  label,
  optional,
  error,
  columns,
  children,
}: {
  label: string;
  optional?: boolean;
  error?: string;
  columns: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="label mb-2">
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
      </legend>
      <div className={`${columns} gap-2`}>{children}</div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </fieldset>
  );
}

function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} className="flex items-center gap-2 text-xs text-foreground">
      <span className="size-1.5 shrink-0 rounded-full bg-blush" aria-hidden="true" />
      {children}
    </p>
  );
}

/** Square radio option. Selected = violet with the brand block. */
function Choice({
  name,
  checked,
  onChange,
  tall,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  tall?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label
      className={`flex cursor-pointer flex-col items-center justify-center gap-1 border text-sm select-none
        has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand
        motion-safe:transition-colors ${tall ? "px-3 py-4" : "h-10 px-2"} ${
        checked ? "border-brand bg-brand text-white shadow-block-sm" : "border-line hover:bg-surface"
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {children}
    </label>
  );
}

/** Square toggle chip for multi-select. */
function Chip({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label
      className={`inline-flex h-9 cursor-pointer items-center gap-2 border px-3 text-sm select-none
        has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand
        motion-safe:transition-colors ${
        checked ? "border-foreground bg-foreground text-background" : "border-line hover:bg-surface"
      }`}
    >
      <input type="checkbox" checked={checked} onChange={onChange} className="sr-only" />
      <span className={`size-1.5 rounded-full ${checked ? "bg-blush" : "bg-line"}`} aria-hidden="true" />
      {children}
    </label>
  );
}

/** Brand primitives as glyphs: businesses are squares, people are circles. */
function CustomerTypeGlyph({ type }: { type: string }) {
  return (
    <svg viewBox="0 0 32 24" className="mb-1 h-6 w-8" aria-hidden="true">
      {type === "b2b" && <rect x="8" y="4" width="16" height="16" fill="currentColor" />}
      {type === "b2c" && <circle cx="16" cy="12" r="8" fill="var(--blush)" />}
      {type === "c2c" && (
        <>
          <circle cx="10" cy="12" r="7" fill="var(--blush)" />
          <circle cx="22" cy="12" r="7" fill="currentColor" />
        </>
      )}
      {type === "both" && (
        <>
          <rect x="2" y="4" width="16" height="16" fill="currentColor" />
          <circle cx="22" cy="12" r="8" fill="var(--blush)" />
        </>
      )}
    </svg>
  );
}
