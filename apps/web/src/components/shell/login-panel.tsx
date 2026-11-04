"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Building2, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { devSignIn, passwordSignIn, requestAccess, ssoSignIn } from "@/app/login/actions";
import { ROLE_LABEL, type DevUser } from "@/lib/users";
import { BrandLogo } from "@/components/shell/brand-mark";
import { BRAND } from "@/lib/brand";

const FIELD = "h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-brand-violet/60";

const PASSWORD_ERRORS: Record<string, string> = {
  invalid: "Wrong e-mail or password.",
  locked: "Too many attempts. Wait 15 minutes and try again.",
  not_allowed: "This e-mail address cannot be used here. Use your work e-mail.",
  mismatch: "The two passwords do not match.",
  exists: "An account with this e-mail already exists. Sign in instead, or ask the administrator to reset it.",
  missing: "Enter your name and work e-mail.",
};

export function LoginPanel({
  next,
  error,
  ssoProviders,
  devUsers,
  passwordLogin = false,
  mode = "signin",
  email = "",
  name = "",
  detail = "",
}: {
  next: string;
  error?: string;
  ssoProviders: { id: string; name: string }[];
  devUsers: DevUser[];
  passwordLogin?: boolean;
  mode?: "signin" | "request";
  email?: string;
  name?: string;
  detail?: string;
}) {
  const [tab, setTab] = useState<"signin" | "request">(mode);
  const formError = error === "weak" ? detail || "Choose a stronger password." : error ? PASSWORD_ERRORS[error] : undefined;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
      className="w-full max-w-md"
    >
      <div className="mb-8 flex items-center gap-3 lg:hidden">
        <BrandLogo height={36} />
        <span className="font-medium">{BRAND.productName}</span>
      </div>
      <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
      <p className="mt-1 text-sm text-muted-foreground">Use your organization account. Every session is governed, metered and auditable.</p>

      {error === "pending" ? (
        <div role="status" className="mt-4 rounded-lg border border-brand-amber/40 bg-brand-amber/10 px-3 py-2.5 text-sm">
          <p className="font-medium">Your access request has been sent</p>
          <p className="mt-0.5 text-muted-foreground">The administrator has been notified and will approve your account shortly. Once approved, sign in with the same e-mail and password.</p>
        </div>
      ) : error === "paused" || error === "ended" ? (
        <div role="status" className="mt-4 rounded-lg border border-brand-amber/40 bg-brand-amber/10 px-3 py-2.5 text-sm">
          <p className="font-medium">{error === "paused" ? "The evaluation is paused" : "The evaluation has ended"}</p>
          <p className="mt-0.5 text-muted-foreground">Your account is fine; access is closed for now. Contact the person who invited you.</p>
        </div>
      ) : error === "revoked" ? (
        <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Your access to this playground has been removed. Contact the person who invited you.
        </p>
      ) : error === "rejected" ? (
        <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Your access request was not approved. Contact your administrator if you think this is a mistake.
        </p>
      ) : error === "AccessDenied" ? (
        <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          This account is not allowed to sign in here. Use your organization account.
        </p>
      ) : formError ? (
        <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p>
      ) : error ? (
        <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Sign-in did not complete ({error === "unavailable" ? "the service is starting up" : error}). Try again.
        </p>
      ) : null}

      {ssoProviders.length > 0 ? (
        <div className="mt-6 space-y-2">
          {ssoProviders.map((p, i) => (
            <form key={p.id} action={ssoSignIn}>
              <input type="hidden" name="next" value={next} />
              <input type="hidden" name="provider" value={p.id} />
              <Button type="submit" size="lg" variant={i === 0 ? "default" : "outline"} className={i === 0 ? "w-full gap-2 glow-violet" : "w-full gap-2"}>
                <Building2 className="size-4" /> Continue with {p.name}
              </Button>
            </form>
          ))}
        </div>
      ) : passwordLogin ? null : (
        <div className="mt-6 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
          <KeyRound className="mr-1 inline size-3.5" /> Single sign-on is not configured yet. Microsoft Entra ID, Google Workspace, Okta or any OpenID Connect provider can be enabled with environment variables.
        </div>
      )}

      {passwordLogin ? (
        <div className="mt-6">
          <div role="tablist" aria-label="Sign in or request access" className="mb-4 grid grid-cols-2 rounded-lg border bg-muted/40 p-1 text-sm">
            {(["signin", "request"] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={tab === t ? "h-8 rounded-md bg-card font-medium shadow-sm" : "h-8 rounded-md text-muted-foreground hover:text-foreground"}>
                {t === "signin" ? "Sign in" : "Request access"}
              </button>
            ))}
          </div>
          {tab === "signin" ? (
            <form action={passwordSignIn} className="space-y-3">
              <input type="hidden" name="next" value={next} />
              <label className="block text-sm"><span className="mb-1 block text-muted-foreground">Work e-mail</span><input name="email" type="email" autoComplete="email" required defaultValue={email} className={FIELD} /></label>
              <label className="block text-sm"><span className="mb-1 block text-muted-foreground">Password</span><input name="password" type="password" autoComplete="current-password" required className={FIELD} /></label>
              <Button type="submit" size="lg" className="w-full">Sign in</Button>
              <p className="text-xs text-muted-foreground">First time here? Choose <button type="button" onClick={() => setTab("request")} className="font-medium text-brand-violet-soft hover:underline">Request access</button>. Forgot your password? Ask the administrator to reset it.</p>
            </form>
          ) : (
            <form action={requestAccess} className="space-y-3">
              <label className="block text-sm"><span className="mb-1 block text-muted-foreground">Full name</span><input name="name" autoComplete="name" required defaultValue={name} className={FIELD} /></label>
              <label className="block text-sm"><span className="mb-1 block text-muted-foreground">Work e-mail</span><input name="email" type="email" autoComplete="email" required defaultValue={email} className={FIELD} /></label>
              <label className="block text-sm"><span className="mb-1 block text-muted-foreground">Choose a password</span><input name="password" type="password" autoComplete="new-password" required minLength={10} className={FIELD} /></label>
              <label className="block text-sm"><span className="mb-1 block text-muted-foreground">Confirm password</span><input name="confirm" type="password" autoComplete="new-password" required minLength={10} className={FIELD} /></label>
              <p className="text-xs text-muted-foreground">At least 10 characters, with upper and lower case letters and a number. Your request is approved by the administrator before first use.</p>
              <Button type="submit" size="lg" className="w-full">Request access</Button>
            </form>
          )}
        </div>
      ) : null}

      {devUsers.length > 0 ? (
        <div className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Pilot accounts for this environment</p>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">pilot</span>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {devUsers.map((u, i) => (
              <motion.li
                key={u.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * i, duration: 0.3 }}
              >
                <form action={devSignIn}>
                  <input type="hidden" name="email" value={u.email} />
                  <input type="hidden" name="next" value={next} />
                  <button
                    type="submit"
                    aria-label={`Sign in as ${u.name}`}
                    className="card-hover flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left"
                  >
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
                      style={{ background: `linear-gradient(135deg, hsl(${u.hue} 80% 55%), hsl(${(u.hue + 40) % 360} 80% 45%))` }}
                      aria-hidden
                    >
                      {u.initials}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{u.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{ROLE_LABEL[u.role]} · {u.department}</span>
                    </span>
                  </button>
                </form>
              </motion.li>
            ))}
          </ul>
        </div>
      ) : null}
    </motion.div>
  );
}
