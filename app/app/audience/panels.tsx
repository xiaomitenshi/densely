import { Loader } from "@/components/brand/loader";

/** Panel with a numbered step header, in the app's panel style. */
export function StepPanel({ ref, step, title, note, accent = false, className = "", children, ...rest }: {
  ref?: React.Ref<HTMLElement>;
  step: number;
  title: string;
  note?: string;
  /** The panel where the user starts: block shadow and a pink corner dot. */
  accent?: boolean;
  className?: string;
  children: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "title">) {
  const id = `audience-step-${step}`;
  return (
    <section ref={ref} aria-labelledby={id} className={`relative flex min-w-0 flex-col border border-line bg-background ${accent ? "shadow-block-sm" : ""} ${className}`} {...rest}>
      {accent && <span className="absolute -top-1.5 -right-1.5 size-3 rounded-full bg-blush" aria-hidden="true" />}
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full border border-line text-[11px] text-muted" aria-hidden="true">
          {step}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <h2 id={id} className="text-sm font-semibold tracking-tight">{title}</h2>
          {note && <span className="text-xs text-muted">{note}</span>}
        </span>
      </header>
      {children}
    </section>
  );
}

/** Same grid, panels and headers as the studio, with loaders in the bodies. */
export function AudienceSkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]" aria-busy="true">
      <div className="flex flex-col gap-6">
        <StepPanel step={1} title="Content" note={CONTENT_NOTE} accent>
          <div className="flex h-[22rem] items-center justify-center">
            <Loader label="Loading Audience" className="text-[12px] text-foreground" />
          </div>
        </StepPanel>
        <StepPanel step={3} title="Share" note={SHARE_NOTE} className="hidden lg:flex">
          <div className="h-[5.5rem]" />
        </StepPanel>
      </div>
      <StepPanel step={2} title="Preview" note={PREVIEW_NOTE}>
        <div className="p-4">
          <div className="aspect-square w-full border border-dashed border-line bg-surface" />
        </div>
      </StepPanel>
    </div>
  );
}

export const CONTENT_NOTE = "Start from a blog post, a topic, or both.";
export const PREVIEW_NOTE = "Drawn in your brand colors, 1200 × 1200 px.";
export const SHARE_NOTE = "Nothing is posted until you confirm.";
