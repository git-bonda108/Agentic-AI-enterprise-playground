import { BrandMark } from "@/components/shell/brand-mark";
import { BRAND } from "@/lib/brand";

type Tile = { value: string; label: string; span?: 1 | 2; tone: "glass" | "hot" | "cool" | "gold" | "outline" };

/** What the playground holds, as a mosaic of pills: the unbranded edition's answer to a photo wall. */
const TILES: Tile[] = [
  { value: "30", label: "models", tone: "hot" },
  { value: "11", label: "providers", tone: "glass" },
  { value: "7,547", label: "MCP servers ready to connect", span: 2, tone: "glass" },
  { value: "175", label: "agent blueprints", span: 2, tone: "glass" },
  { value: "5", label: "frameworks", tone: "cool" },
  { value: "4", label: "clouds", tone: "glass" },
  { value: "Per person", label: "time, cost and budget", span: 2, tone: "gold" },
  { value: "338", label: "skills", tone: "glass" },
  { value: "0", label: "ungoverned calls", tone: "outline" },
];

const TONE: Record<Tile["tone"], string> = {
  hot: "bg-[linear-gradient(120deg,#ff1f6d,#ff6a1a)] text-white",
  cool: "bg-[linear-gradient(120deg,#00b8d4,#00d6a4)] text-[#04222b]",
  gold: "bg-[linear-gradient(120deg,#ff8a1a,#ffc23d)] text-[#2b1600]",
  glass: "border border-white/10 bg-white/[0.06] text-white backdrop-blur",
  outline: "border border-white/25 text-white",
};

export function AuroraHero() {
  return (
    <section className="relative hidden overflow-hidden bg-[#0a0a0b] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
      <div className="aurora-glow pointer-events-none absolute inset-x-[-10%] bottom-[-8%] h-[55%]" aria-hidden />
      <header className="relative flex items-center gap-3">
        <BrandMark size={40} />
        <div>
          <p className="font-heading text-sm font-semibold tracking-wide">{BRAND.productName}</p>
          <p className="text-xs text-white/55">{BRAND.tagline}</p>
        </div>
      </header>

      <div className="relative max-w-[760px]">
        <div>
          <h1 className="font-heading text-[38px] font-light leading-[1.1] tracking-[-0.02em] xl:text-[46px]">
            Every model, every agent.
            <span className="block bg-[linear-gradient(92deg,#ff2e7a,#ff7a1a_60%,#ffb000)] bg-clip-text pb-1 font-normal text-transparent">One governed place to build.</span>
          </h1>
          <p className="mt-5 max-w-md text-[17px] leading-relaxed text-white/70">
            Explore frontier and open models, run agent blueprints on real-looking data, and see every token, hour and dollar, for every person.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5 text-[13px]">
            {["Per-person budgets", "My Work", "Approvals", "Evaluation gates"].map((t) => (
              <span key={t} className="rounded-full border border-white/20 px-3.5 py-1.5 text-white/80">{t}</span>
            ))}
          </div>
        </div>
        <ul className="mt-10 grid grid-cols-4 gap-2.5" aria-label="What the playground includes">
          {TILES.map((t) => (
            <li key={t.label} className={`flex h-[68px] min-w-0 flex-col justify-center rounded-full px-5 ${t.span === 2 ? "col-span-2" : ""} ${TONE[t.tone]}`}>
              <span className="font-heading text-xl font-semibold leading-none tracking-tight">{t.value}</span>
              <span className="mt-1 truncate text-[11px] opacity-80">{t.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <footer className="relative flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/50">
        <span>Single sign-on or approved accounts</span>
        <span>Every call metered</span>
        <span>Azure, AWS and Google ready</span>
      </footer>
    </section>
  );
}
