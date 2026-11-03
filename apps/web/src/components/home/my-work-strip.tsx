import Link from "next/link";
import { ArrowRight, Blocks, Clock, NotebookPen, Wallet } from "lucide-react";
import { formatUsd, type MyWork } from "@/lib/playground-types";
import { cn } from "@/lib/utils";

function hours(h: number): string {
  if (h <= 0) return "0 min";
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h.toFixed(1)} h`;
}

/** The signed-in person's own numbers on the console, above the organisation view: their budget, time and work. */
export function MyWorkStrip({ work }: { work: MyWork }) {
  const b = work.budget;
  const t = work.totals;
  const pct = Math.min(b.used_pct ?? 0, 100);
  const bar = b.status === "ok" || b.status === "uncapped" ? "bg-brand-emerald" : b.status === "warning" ? "bg-brand-amber" : "bg-brand-rose";
  const tiles = [
    { icon: Clock, label: `Your time, ${work.days} days`, value: hours(t.hours), foot: `${t.sessions} sessions · ${t.active_days} active days` },
    { icon: NotebookPen, label: "Notebooks", value: String(t.notebooks), foot: `${work.notebook_totals.executions} ${work.notebook_totals.executions === 1 ? "run" : "runs"}` },
    { icon: Blocks, label: "Blueprints", value: String(t.blueprints), foot: `${t.runs} ${t.runs === 1 ? "run" : "runs"}` },
  ];
  return (
    <section aria-label="Your work" className="rounded-2xl border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight">Your work and budget</h2>
        <Link href="/home/my-work" className="flex items-center gap-1 text-xs font-medium text-brand-violet-soft hover:underline">
          See my work <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <div className="grid gap-3 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="rounded-xl bg-muted/50 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"><Wallet className="size-3.5 text-brand-emerald" /> Budget left this month</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {b.remaining_usd === null ? "No cap" : formatUsd(b.remaining_usd)}
            {b.monthly_cap_usd > 0 && <span className="ml-1 text-xs font-normal text-muted-foreground">of {formatUsd(b.monthly_cap_usd)}</span>}
          </p>
          {b.monthly_cap_usd > 0 && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className={cn("h-full rounded-full", bar)} style={{ width: `${pct}%` }} />
            </div>
          )}
          <p className="mt-1.5 text-[11px] text-muted-foreground">{formatUsd(b.spent_month_usd)} spent · {b.days_left} days left · forecast {formatUsd(b.forecast_month_usd)}</p>
        </div>
        {tiles.map((x) => (
          <div key={x.label} className="rounded-xl bg-muted/50 p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"><x.icon className="size-3.5 text-brand-violet-soft" /> {x.label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{x.value}</p>
            <p className="mt-1.5 text-[11px] text-muted-foreground">{x.foot}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
