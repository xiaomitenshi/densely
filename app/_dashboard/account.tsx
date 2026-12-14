import { createClient } from "@/lib/supabase/server";
import { supabasePublicEnv } from "@/lib/supabase/env";
import { signout } from "@/app/login/actions";

async function getEmail() {
  if (!supabasePublicEnv()) return "";
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.email as string | undefined) ?? "";
}

/** People are circles: the avatar is a pink disc with the user's initial. */
function Avatar({ email }: { email: string }) {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-blush text-xs font-semibold text-[#0b0a10] uppercase">
      {email.charAt(0) || "?"}
    </span>
  );
}

function SignOut() {
  return (
    <form action={signout}>
      <button aria-label="Sign out" title="Sign out"
        className="grid size-8 cursor-pointer place-items-center border border-line text-muted hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="M6 2.5H3v11h3M10 5l3 3-3 3M13 8H6" />
        </svg>
      </button>
    </form>
  );
}

/** Sidebar footer: avatar, email, sign out. `compact` drops the email (mobile top bar). */
export async function Account({ compact = false }: { compact?: boolean }) {
  const email = await getEmail();
  return (
    <div className={`flex items-center ${compact ? "gap-2" : "gap-3"}`}>
      <Avatar email={email} />
      {!compact && <span className="min-w-0 flex-1 truncate text-xs text-muted" title={email}>{email}</span>}
      <SignOut />
    </div>
  );
}

export const AccountFallback = () => <span className="size-8 rounded-full bg-line" />;
