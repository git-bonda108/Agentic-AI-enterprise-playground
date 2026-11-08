import type { Metadata } from "next";
import { devLoginAllowed, passwordLoginEnabled, ssoProviders } from "@/auth";
import { DEV_USERS } from "@/lib/users";
import { LoginPanel } from "@/components/shell/login-panel";
import { BeamField } from "@/components/motion/beam-field";
import { BrandLogo } from "@/components/shell/brand-mark";
import { BRAND } from "@/lib/brand";
import { AuroraHero } from "@/components/shell/aurora-hero";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; mode?: string; email?: string; name?: string; detail?: string }>;
}) {
  const params = await searchParams;
  return (
    <main className={`relative grid min-h-screen ${BRAND.id === "default" ? "lg:grid-cols-[1.35fr_1fr]" : "lg:grid-cols-[1.15fr_1fr]"}`}>
      {BRAND.id === "default" ? <AuroraHero /> : (
      <section className="relative hidden overflow-hidden bg-[#0a0a14] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="absolute inset-0 grid-bg opacity-40" aria-hidden />
        <div className="absolute -left-32 top-1/3 size-[520px] rounded-full blur-2xl" style={{ background: `radial-gradient(circle, ${BRAND.glow[0]}, transparent 60%)` }} aria-hidden />
        <div className="absolute right-[-120px] bottom-[-80px] size-[460px] rounded-full blur-2xl" style={{ background: `radial-gradient(circle, ${BRAND.glow[1]}, transparent 60%)` }} aria-hidden />
        <header className="relative flex items-center gap-4">
          <BrandLogo height={BRAND.logo ? 64 : 40} onDark />
          <div className={BRAND.logo ? "border-l border-white/15 pl-4" : undefined}>
            <p className="text-sm font-medium tracking-wide text-white/90">{BRAND.logo ? BRAND.edition : BRAND.productName}</p>
            <p className="text-xs text-white/50">{BRAND.tagline}</p>
          </div>
        </header>
        <div className="relative">
          <h1 className="max-w-xl text-4xl font-semibold leading-tight tracking-tight">
            Every model, every framework, every cloud.
            <span className="block gradient-text">One governed place to build.</span>
          </h1>
          <p className="mt-4 max-w-lg text-base text-white/60">
            Explore frontier and open models, run agent blueprints on mock data, and watch every token and dollar in real time.
          </p>
          <div className="mt-10">
            <BeamField />
          </div>
        </div>
        <footer className="relative flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/45">
          <span>Entra ID single sign-on</span>
          <span>Per-user budgets</span>
          <span>Evaluation gates</span>
          <span>Nightly canary</span>
        </footer>
      </section>
      )}
      <section className="flex items-center justify-center p-6 sm:p-10">
        <LoginPanel
          next={params.next ?? "/home"}
          error={params.error}
          ssoProviders={ssoProviders}
          devUsers={devLoginAllowed ? DEV_USERS.filter((u) => !u.real || BRAND.id !== "default") : []}
          passwordLogin={passwordLoginEnabled}
          mode={params.mode === "request" ? "request" : "signin"}
          email={params.email ?? ""}
          name={params.name ?? ""}
          detail={params.detail ?? ""}
        />
      </section>
    </main>
  );
}
