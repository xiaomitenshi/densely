"use client";

import { Loader } from "@/components/brand/loader";
import { useActionState, useEffect, useId, useMemo, useRef, useState, startTransition } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Orbits } from "@/components/brand/illustrations";
import { Select } from "@/components/ui/select";
import { GOAL_COLORS, Tag, type TagColor } from "@/components/ui/tag";
import { CustomerTypeGlyph } from "@/components/brand/customer-type-glyph";
import {
  CUSTOMER_BASES,
  CUSTOMER_TYPES,
  MARKETING_GOALS,
  MAX_TOUCHPOINTS,
  REGIONS,
  normalizeLink,
  touchpointErrors,
  validateBusiness,
  validateCustomers,
  type FieldErrors,
  type OnboardingRaw,
} from "@/lib/onboarding/options";
import { suggestFromTouchpoints } from "@/lib/onboarding/suggest";
import { completeOnboarding, type OnboardingState } from "./actions";
import { LinkPreview, type LinkPreviewResult } from "./link-preview";

/** Step-2 fields that can be pre-filled from what the touchpoints' pages say. */
type SuggestibleKey = "customer_type" | "customer_regions" | "ideal_customer" | "marketing_goals";
type Row = { id: number; value: string };

const STEPS = [
  { title: "Tell us about your business", label: "Business" },
  { title: "Who are your customers?", label: "Customers" },
] as const;

/**
 * First-run onboarding. A native modal <dialog> (focus trap, inert page,
 * Escape disabled) that can't be dismissed until the business row is saved;
 * the server action then refreshes the route and this unmounts.
 *
 * Step 1 takes any number of touchpoints (website + social profiles), each
 * with a live preview. Step 2 starts from suggestions derived from those
 * previews: a suggested field shows the suggestion until the user changes it,
 * and is never overwritten after that.
 */
export function OnboardingModal() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<0 | 1>(0);
  const [values, setValues] = useState<OnboardingRaw>({ customer_regions: [], marketing_goals: [] });
  const [rows, setRows] = useState<Row[]>([{ id: 0, value: "" }]);
  const nextRowId = useRef(1);
  const [previews, setPreviews] = useState<Record<number, LinkPreviewResult>>({});
  const [touched, setTouched] = useState<ReadonlySet<SuggestibleKey>>(new Set());
  const [showRowErrors, setShowRowErrors] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  // Bumped when a step is blocked by validation, so the first error is brought into view.
  const [blocked, setBlocked] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [state, formAction, pending] = useActionState<OnboardingState, FormData>(completeOnboarding, undefined);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const shownErrors: FieldErrors = { ...state?.fieldErrors, ...errors };
  const hasErrors = Object.values(shownErrors).some(Boolean);

  // The step scrolls, so an error above the fold would make the button look
  // dead: scroll the first error into view and focus its field.
  useEffect(() => {
    if (!blocked && !state?.fieldErrors) return;
    const first = scrollRef.current?.querySelector<HTMLElement>("[data-field-error]");
    if (!first) return;
    first.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    first.closest("fieldset, .flex-col")?.querySelector<HTMLElement>("input, textarea, button[aria-haspopup]")?.focus({ preventScroll: true });
  }, [blocked, state]);

  // Only previews that still match what's typed in their row count.
  const suggestion = useMemo(() => {
    const current = rows.flatMap((row) => {
      const p = previews[row.id];
      const link = normalizeLink(row.value);
      return p?.ok && "url" in link && p.url === link.url ? [p] : [];
    });
    return suggestFromTouchpoints(current);
  }, [rows, previews]);

  const isSuggested = (key: SuggestibleKey) => !touched.has(key) && suggestion.values[key] !== undefined;
  const effective: OnboardingRaw = {
    ...values,
    touchpoints: rows.map((r) => r.value),
    ...Object.fromEntries(
      (Object.keys(suggestion.values) as SuggestibleKey[]).filter(isSuggested).map((k) => [k, suggestion.values[k]]),
    ),
  };

  const set = <K extends keyof OnboardingRaw>(key: K, value: OnboardingRaw[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    if (key === "customer_type" || key === "customer_regions" || key === "ideal_customer" || key === "marketing_goals") {
      setTouched((t) => new Set(t).add(key));
    }
  };
  const toggle = (key: "customer_regions" | "marketing_goals", value: string) => {
    const current = effective[key] ?? [];
    set(key, current.includes(value) ? current.filter((v) => v !== value) : [...current, value]);
  };

  const setRow = (id: number, value: string) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, value } : r)));
    setErrors((e) => ({ ...e, touchpoints: undefined }));
  };
  const addRow = () => setRows((rs) => [...rs, { id: nextRowId.current++, value: "" }]);
  const removeRow = (id: number) => setRows((rs) => rs.filter((r) => r.id !== id));
  const rowErrors = showRowErrors ? touchpointErrors(rows.map((r) => r.value)) : [];

  const next = () => {
    const e = validateBusiness(effective);
    setErrors(e);
    setShowRowErrors(!!e.touchpoints);
    if (Object.keys(e).length === 0) setStep(1);
    else setBlocked((n) => n + 1);
  };

  const submit = () => {
    const e = validateCustomers(effective);
    setErrors(e);
    if (Object.keys(e).length > 0) {
      setBlocked((n) => n + 1);
      return;
    }
    const fd = new FormData();
    for (const [key, value] of Object.entries(effective)) {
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

          <div ref={scrollRef} className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-6 [scrollbar-gutter:stable] sm:px-8">
            {step === 0 ? (
              <>
                <Field label="Business / Personality" error={shownErrors.name}>
                  {(id, describedBy) => (
                    <input id={id} aria-describedby={describedBy} aria-invalid={!!shownErrors.name}
                      className="field" autoFocus autoComplete="organization" placeholder="Acme Inc. or Jane Doe"
                      value={values.name ?? ""} onChange={(e) => set("name", e.target.value)} />
                  )}
                </Field>
                <fieldset className="flex flex-col gap-3">
                  <legend className="label mb-1">Touchpoints</legend>
                  <p className="-mt-1 text-xs text-muted">Your website and social profiles. We use them to fill in the next step.</p>
                  {rows.map((row, i) => (
                    <TouchpointRow
                      key={row.id}
                      index={i}
                      value={row.value}
                      error={rowErrors[i]}
                      autoFocus={row.id !== 0}
                      removable={rows.length > 1}
                      onChange={(v) => setRow(row.id, v)}
                      onRemove={() => removeRow(row.id)}
                      onResolved={(r) => setPreviews((p) => ({ ...p, [row.id]: r }))}
                    />
                  ))}
                  {!showRowErrors && shownErrors.touchpoints && <FieldError id="touchpoints-error">{shownErrors.touchpoints}</FieldError>}
                  {rows.length < MAX_TOUCHPOINTS && (
                    <button type="button" onClick={addRow}
                      className="inline-flex h-9 cursor-pointer items-center gap-2 self-start border border-dashed border-line px-3 text-sm hover:border-muted hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                      <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
                        <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" />
                      </svg>
                      Add touchpoint
                    </button>
                  )}
                </fieldset>
              </>
            ) : (
              <>
                {suggestion.sources.length > 0 && (
                  <p className="flex items-start gap-3 border border-line bg-surface px-4 py-3 text-sm">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
                    <span>
                      Pre-filled from {suggestion.sources.join(", ")}.{" "}
                      <span className="text-muted">Check the fields marked suggested and change anything that&apos;s off.</span>
                    </span>
                  </p>
                )}
                <ChoiceGroup label="Who do you sell to?" suggested={isSuggested("customer_type")} error={shownErrors.customer_type} columns="grid grid-cols-2 sm:grid-cols-4">
                  {CUSTOMER_TYPES.map((o) => (
                    <Choice key={o.value} name="customer_type" tall checked={effective.customer_type === o.value}
                      onChange={() => set("customer_type", o.value)}>
                      <CustomerTypeGlyph type={o.value} />
                      <span className="font-medium">{o.label}</span>
                      <span className="text-xs opacity-70">{o.hint}</span>
                    </Choice>
                  ))}
                </ChoiceGroup>
                <Field label="Summary" suggested={isSuggested("ideal_customer")} error={shownErrors.ideal_customer}>
                  {(id, describedBy) => (
                    <textarea id={id} aria-describedby={describedBy} aria-invalid={!!shownErrors.ideal_customer}
                      rows={3} maxLength={1000}
                      className="field h-auto resize-none py-2.5"
                      placeholder="What you offer and who it's for, e.g. Sustainable sneakers for eco-conscious shoppers."
                      value={effective.ideal_customer ?? ""} onChange={(e) => set("ideal_customer", e.target.value)} />
                  )}
                </Field>
                <ChoiceGroup label="Where are your customers?" suggested={isSuggested("customer_regions")} error={shownErrors.customer_regions} columns="flex flex-wrap">
                  {REGIONS.map((o) => (
                    <Chip key={o.value} checked={effective.customer_regions?.includes(o.value) ?? false}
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
                <ChoiceGroup label="Marketing goals" optional suggested={isSuggested("marketing_goals")} error={shownErrors.marketing_goals} columns="flex flex-wrap">
                  {MARKETING_GOALS.map((o) => (
                    <GoalTag key={o.value} color={GOAL_COLORS[o.value]} checked={effective.marketing_goals?.includes(o.value) ?? false}
                      onChange={() => toggle("marketing_goals", o.value)}>
                      {o.label}
                    </GoalTag>
                  ))}
                </ChoiceGroup>
              </>
            )}

          </div>

          {/* Outside the scroll area so a save error is always visible. */}
          {(state?.error || (blocked > 0 && hasErrors)) && (
            <p role="alert" className="flex items-center gap-3 border-t border-line bg-surface px-6 py-2.5 text-sm sm:px-8">
              <span className="size-2 shrink-0 rounded-full bg-blush" aria-hidden="true" />
              {state?.error ?? "Please check the highlighted fields."}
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
                {pending ? <><Loader className="text-[9px]" /> Saving…</> : "Finish setup"}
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
  suggested,
  error,
  children,
}: {
  label: string;
  optional?: boolean;
  suggested?: boolean;
  error?: string;
  children: (id: string, describedBy: string | undefined) => React.ReactNode;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="label">
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
        {suggested && <SuggestedTag />}
      </label>
      {children(id, error ? errorId : undefined)}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

function ChoiceGroup({
  label,
  optional,
  suggested,
  error,
  columns,
  children,
}: {
  label: string;
  optional?: boolean;
  suggested?: boolean;
  error?: string;
  columns: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="label mb-2">
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
        {suggested && <SuggestedTag />}
      </legend>
      <div className={`${columns} gap-2`}>{children}</div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </fieldset>
  );
}

function SuggestedTag() {
  return (
    <span className="ml-2 inline-flex items-center gap-1.5 border border-line px-1.5 py-px align-middle text-[11px] font-medium text-accent">
      <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
      Suggested
    </span>
  );
}

/** One touchpoint: link input, remove button, error and live preview. */
function TouchpointRow({
  index,
  value,
  error,
  autoFocus,
  removable,
  onChange,
  onRemove,
  onResolved,
}: {
  index: number;
  value: string;
  error?: string;
  autoFocus: boolean;
  removable: boolean;
  onChange: (value: string) => void;
  onRemove: () => void;
  onResolved: (result: LinkPreviewResult) => void;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input id={id} aria-label={`Touchpoint ${index + 1}`} aria-describedby={error ? errorId : undefined}
          aria-invalid={!!error} autoFocus={autoFocus}
          className="field min-w-0 flex-1" inputMode="url" autoComplete="url" spellCheck={false}
          placeholder="Website, Instagram, LinkedIn, TikTok, X, YouTube…"
          value={value} onChange={(e) => onChange(e.target.value)} />
        {removable && (
          <button type="button" onClick={onRemove} aria-label={`Remove touchpoint ${index + 1}`}
            className="grid size-10 shrink-0 cursor-pointer place-items-center border border-line text-muted hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        )}
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
      <LinkPreview input={value} onResolved={onResolved} />
    </div>
  );
}

function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} data-field-error className="flex items-center gap-2 text-xs text-foreground">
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

/** Goal toggle: a checkbox wearing the shared label-tag shape. */
function GoalTag({
  color,
  checked,
  onChange,
  children,
}: {
  color: TagColor;
  checked: boolean;
  onChange: () => void;
  children: React.ReactNode;
}) {
  return (
    <label className="group inline-flex cursor-pointer select-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
      <input type="checkbox" checked={checked} onChange={onChange} className="sr-only" />
      <Tag color={color} selected={checked}>
        {children}
      </Tag>
    </label>
  );
}
