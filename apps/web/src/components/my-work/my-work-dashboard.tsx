"use client";

import { useState } from "react";
import Link from "next/link";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Blocks, Clock, Coins, Download, Loader2, NotebookPen, Sparkles, Wallet } from "lucide-react";
import { toast } from "sonner";
import { formatTokens, formatUsd, type MyWork } from "@/lib/playground-types";
import { formatDay, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";

const RANGES = [7, 30, 90] as const;

const STATUS: Record<MyWork["budget"]["status"], { label: string; tone: string; bar: string }> = {
  ok: { label: "On track", tone: "bg-brand-emerald/15 text-brand-emerald", bar: "bg-brand-emerald" },
  warning: { label: "Watch", tone: "bg-brand-amber/15 text-brand-amber", bar: "bg-brand-amber" },
  critical: { label: "Nearly used", tone: "bg-brand-rose/15 text-brand-rose", bar: "bg-brand-rose" },
  exhausted: { label: "Exhausted", tone: "bg-brand-rose/20 text-brand-rose", bar: "bg-brand-rose" },
  uncapped: { label: "No cap", tone: "bg-muted text-muted-foreground", bar: "bg-brand-violet" },
};

const KIND_LABEL: Record<string, string> = { gallery: "Getting started", blueprint: "Blueprint MVP", run: "From a run", conversation: "From a chat", scratch: "Scratch", other: "Notebook" };

function hours(h: number): string {
  if (h <= 0) return "0 min";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  return `${h.toFixed(1)} h`;
}

function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-4", className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">{children}</p>;
}

function toCsv(data: MyWork): string {
  const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const lines: string[] = [];
  lines.push(["section", "item", "detail", "hours", "cost_usd", "count", "last_used"].join(","));
  for (const n of data.notebooks) lines.push(["notebook", n.title, KIND_LABEL[n.kind] ?? n.kind, n.hours, "", n.executions, n.last_used_at].map(esc).join(","));
  for (const b of data.blueprints) lines.push(["blueprint", b.name, `${b.completed} completed, ${b.failed} failed, ${b.waiting_review} waiting`, b.hours, b.cost_usd, b.runs, b.last_run_at].map(esc).join(","));
  for (const f of data.features) lines.push(["time", f.label, `${f.requests} requests`, f.hours, f.cost_usd, f.requests, ""].map(esc).join(","));
  for (const m of data.models) lines.push(["model", m.model, m.provider, "", m.cost_usd, m.requests, ""].map(esc).join(","));
  const b = data.budget;
  lines.push(["budget", b.period, `cap ${b.monthly_cap_usd} (${b.cap_source})`, "", b.spent_month_usd, "", ""].map(esc).join(","));
  return lines.join("\n");
}

export function MyWorkDashboard({ initial, people, viewerId }: { initial: MyWork; people: { id: string; name: string; department: string }[]; viewerId: string }) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const isSelf = data.person.id === viewerId;

  const load = async (days: number, userId: string) => {
    setLoading(true);
    const qs = new URLSearchParams({ days: String(days) });
    if (userId !== viewerId) qs.set("user_id", userId);
    const res = await fetch(`/api/pg/v1/me/work?${qs}`);
    setLoading(false);
    if (!res.ok) { toast.error("Could not load this view"); return; }
    setData(await res.json());
  };

  const download = () => {
    const blob = new Blob([toCsv(data)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `my-work-${data.person.name.replaceAll(" ", "-").toLowerCase()}-${data.days}d.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const b = data.budget;
  const t = data.totals;
  const st = STATUS[b.status];
  const usedPct = Math.min(b.used_pct ?? 0, 100);
  const forecastPct = b.monthly_cap_usd > 0 ? Math.min((b.forecast_month_usd / b.monthly_cap_usd) * 100, 100) : 0;
  const series = data.by_day.map((d) => ({ day: d.day.slice(5), cost: Number(d.cost_usd.toFixed(4)) }));
  const maxFeatureHours = Math.max(...data.features.map((f) => f.hours), 0.01);

  const kpis = [
    { icon: Wallet, label: "Budget left this month", value: b.remaining_usd === null ? "No cap" : formatUsd(b.remaining_usd), foot: b.monthly_cap_usd > 0 ? `of ${formatUsd(b.monthly_cap_usd)} · ${b.days_left} days left` : "Spending is not capped", accent: "text-brand-emerald" },
    { icon: Coins, label: `Spent, last ${data.days} days`, value: formatUsd(t.cost_usd), foot: `${formatTokens(t.tokens)} tokens · ${t.requests} requests`, accent: "text-brand-pink" },
    { icon: Clock, label: "Time in the playground", value: hours(t.hours), foot: `${t.sessions} sessions on ${t.active_days} ${t.active_days === 1 ? "day" : "days"}`, accent: "text-brand-cyan" },
    { icon: NotebookPen, label: "Notebooks used", value: String(t.notebooks), foot: `${data.notebook_totals.executions} runs · ${hours(data.notebook_totals.hours)}`, accent: "text-brand-violet-soft" },
    { icon: Blocks, label: "Blueprints run", value: String(t.blueprints), foot: `${t.runs} ${t.runs === 1 ? "run" : "runs"} · ${data.outcomes.agent ?? 0} completed`, accent: "text-brand-amber" },
    { icon: Sparkles, label: "Time saved (estimate)", value: hours(t.hours_saved), foot: `${t.outcomes} outcomes${t.savings_usd > 0 ? ` · ${formatUsd(t.savings_usd)} saved by Smart routing` : ""}`, accent: "text-brand-emerald" },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Home</p>
          <h1 className="text-2xl font-semibold tracking-tight">{isSelf ? "My work" : `${data.person.name}'s work`}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {isSelf ? "Everything you did in the playground" : `Everything ${data.person.name} did in the playground`}: notebooks, blueprints, time, cost and the budget left. Only {isSelf ? "your" : "their"} own ledger rows, nobody else&apos;s.
          </p>
          <p className="mt-2 inline-flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-md bg-secondary px-1.5 py-0.5 font-medium text-secondary-foreground">{data.person.department}</span>
            <span className="capitalize">{data.person.role}</span>
            <span>·</span>
            <span>{data.person.email}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {people.length > 1 && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="sr-only">Person</span>
              <select
                aria-label="Show work for"
                className="h-8 rounded-lg border bg-card px-2 text-xs text-foreground"
                value={data.person.id}
                onChange={(e) => void load(data.days, e.target.value)}
              >
                {people.map((p) => <option key={p.id} value={p.id}>{p.id === viewerId ? `${p.name} (you)` : `${p.name} · ${p.department}`}</option>)}
              </select>
            </label>
          )}
          <div role="group" aria-label="Time range" className="flex rounded-lg border bg-card p-0.5">
            {RANGES.map((d) => (
              <button key={d} type="button" aria-pressed={data.days === d} onClick={() => void load(d, data.person.id)} className={cn("h-7 rounded-md px-2.5 text-xs", data.days === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                {d}d
              </button>
            ))}
          </div>
          <button type="button" onClick={download} className="flex h-8 items-center gap-1.5 rounded-lg border bg-card px-2.5 text-xs text-muted-foreground hover:text-foreground">
            <Download className="size-3.5" /> CSV
          </button>
          {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading" />}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border bg-card p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"><k.icon className={cn("size-3.5", k.accent)} /> {k.label}</p>
            <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight">{k.value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{k.foot}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Panel title={`Budget · ${b.period}`} action={<span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-medium", st.tone)}>{st.label}</span>}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-3xl font-semibold tabular-nums tracking-tight">{formatUsd(b.spent_month_usd)}</p>
              <p className="text-xs text-muted-foreground">spent of {b.monthly_cap_usd > 0 ? formatUsd(b.monthly_cap_usd) : "an uncapped budget"} ({b.cap_source === "personal" ? "your own cap" : "the default per-person cap"})</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold tabular-nums text-brand-emerald">{b.remaining_usd === null ? "∞" : formatUsd(b.remaining_usd)}</p>
              <p className="text-xs text-muted-foreground">available</p>
            </div>
          </div>
          {b.monthly_cap_usd > 0 && (
            <div className="mt-4">
              <div className="relative h-3 overflow-hidden rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(usedPct)} aria-label="Share of monthly budget used">
                <div className={cn("h-full rounded-full transition-all", st.bar)} style={{ width: `${usedPct}%` }} />
                <span className="absolute top-0 h-full w-0.5 bg-foreground/60" style={{ left: `calc(${forecastPct}% - 1px)` }} title={`Forecast ${formatUsd(b.forecast_month_usd)}`} />
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
                <span>{b.used_pct ?? 0}% used</span>
                <span>Forecast by month end: {formatUsd(b.forecast_month_usd)}</span>
              </div>
            </div>
          )}
          <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-muted/50 p-2.5"><dt className="text-muted-foreground">Days left</dt><dd className="mt-0.5 font-semibold tabular-nums">{b.days_left}</dd></div>
            <div className="rounded-xl bg-muted/50 p-2.5"><dt className="text-muted-foreground">Per day to stay in budget</dt><dd className="mt-0.5 font-semibold tabular-nums">{b.daily_allowance_usd === null ? "n/a" : formatUsd(b.daily_allowance_usd)}</dd></div>
            {b.department ? (
              <div className="rounded-xl bg-muted/50 p-2.5"><dt className="text-muted-foreground">{b.department.name} pool left</dt><dd className="mt-0.5 font-semibold tabular-nums">{formatUsd(b.department.remaining_usd)} <span className="font-normal text-muted-foreground">of {formatUsd(b.department.cap_usd)}</span></dd></div>
            ) : (
              <div className="rounded-xl bg-muted/50 p-2.5"><dt className="text-muted-foreground">Blocked calls</dt><dd className="mt-0.5 font-semibold tabular-nums">{t.blocked}</dd></div>
            )}
          </dl>
        </Panel>

        <Panel title="Daily spend">
          {series.some((d) => d.cost > 0) ? (
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} tickFormatter={(v: number) => `$${v}`} width={52} />
                  <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }} formatter={(v) => [formatUsd(Number(v)), "Spend"]} />
                  <Bar dataKey="cost" fill="var(--brand-violet)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty>No spend in this window.</Empty>}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Panel title="Where the time went">
          {data.features.length ? (
            <ul className="space-y-2.5">
              {data.features.map((f) => (
                <li key={f.feature}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{f.label}</span>
                    <span className="tabular-nums text-muted-foreground">{hours(f.hours)} · {formatUsd(f.cost_usd)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-brand-cyan" style={{ width: `${(f.hours / maxFeatureHours) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : <Empty>No activity in this window yet.</Empty>}
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">{data.method}</p>
        </Panel>

        <Panel title="Notebooks" action={<Link href="/build/notebooks" className="text-xs font-medium text-brand-violet-soft hover:underline">Open notebooks</Link>}>
          {data.notebooks.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-left text-muted-foreground">
                  <tr><th className="pb-2 font-medium">Notebook</th><th className="pb-2 font-medium">Type</th><th className="pb-2 text-right font-medium">Opened</th><th className="pb-2 text-right font-medium">Runs</th><th className="pb-2 text-right font-medium">Time</th><th className="pb-2 text-right font-medium">Last used</th></tr>
                </thead>
                <tbody className="divide-y">
                  {data.notebooks.map((n) => (
                    <tr key={n.path}>
                      <td className="max-w-[220px] truncate py-2 pr-2"><Link href={n.href} className="font-medium hover:underline">{n.title}</Link></td>
                      <td className="py-2 pr-2 text-muted-foreground">{KIND_LABEL[n.kind] ?? n.kind}</td>
                      <td className="py-2 text-right tabular-nums">{n.opens}</td>
                      <td className="py-2 text-right tabular-nums">{n.executions}{n.errors ? <span className="text-brand-rose"> ({n.errors} failed)</span> : null}</td>
                      <td className="py-2 text-right tabular-nums">{hours(n.hours)}</td>
                      <td className="py-2 text-right text-muted-foreground">{formatDay(n.last_used_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>No notebooks opened in this window. <Link href="/build/notebooks" className="text-brand-violet-soft hover:underline">Start one</Link>.</Empty>}
          {data.notebook_totals.model_calls > 0 && <p className="mt-2 text-[11px] text-muted-foreground">{data.notebook_totals.model_calls} model calls from notebooks cost {formatUsd(data.notebook_totals.cost_usd)}.</p>}
        </Panel>
      </div>

      <Panel title="Blueprints" action={<Link href="/build/agents" className="text-xs font-medium text-brand-violet-soft hover:underline">Agent Hub</Link>}>
        {data.blueprints.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-muted-foreground">
                <tr><th className="pb-2 font-medium">Blueprint</th><th className="pb-2 text-right font-medium">Runs</th><th className="pb-2 font-medium pl-4">Outcome</th><th className="pb-2 text-right font-medium">Time</th><th className="pb-2 text-right font-medium">Tokens</th><th className="pb-2 text-right font-medium">Cost</th><th className="pb-2 text-right font-medium">Last run</th></tr>
              </thead>
              <tbody className="divide-y">
                {data.blueprints.map((bp) => (
                  <tr key={bp.blueprint_id}>
                    <td className="py-2 pr-2"><Link href={bp.href} className="font-medium hover:underline">{bp.name}</Link></td>
                    <td className="py-2 text-right tabular-nums">{bp.runs}</td>
                    <td className="py-2 pl-4">
                      <span className="flex flex-wrap gap-1">
                        {bp.completed > 0 && <span className="rounded bg-brand-emerald/15 px-1.5 py-px text-[10.5px] text-brand-emerald">{bp.completed} completed</span>}
                        {bp.waiting_review > 0 && <span className="rounded bg-brand-amber/15 px-1.5 py-px text-[10.5px] text-brand-amber">{bp.waiting_review} awaiting review</span>}
                        {bp.failed > 0 && <span className="rounded bg-brand-rose/15 px-1.5 py-px text-[10.5px] text-brand-rose">{bp.failed} failed</span>}
                        {bp.in_progress > 0 && <span className="rounded bg-muted px-1.5 py-px text-[10.5px] text-muted-foreground">{bp.in_progress} running</span>}
                        {bp.runs === 0 && <span className="text-muted-foreground">Evals and SDK calls</span>}
                      </span>
                    </td>
                    <td className="py-2 text-right tabular-nums">{hours(bp.hours)}</td>
                    <td className="py-2 text-right tabular-nums">{formatTokens(bp.tokens)}</td>
                    <td className="py-2 text-right tabular-nums">{formatUsd(bp.cost_usd)}</td>
                    <td className="py-2 text-right text-muted-foreground">{formatDay(bp.last_run_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No blueprint runs in this window. <Link href="/discover/blueprints" className="text-brand-violet-soft hover:underline">Pick a blueprint</Link> and run it on mock data.</Empty>}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Models used">
          {data.models.length ? (
            <ul className="divide-y text-xs">
              {data.models.slice(0, 8).map((m) => (
                <li key={m.model} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0 truncate"><span className="font-medium">{m.model}</span> <span className="text-muted-foreground">· {m.provider}</span></span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{m.requests} · {formatUsd(m.cost_usd)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty>No model calls yet.</Empty>}
        </Panel>
        <Panel title="Top conversations">
          {data.conversations.length ? (
            <ul className="divide-y text-xs">
              {data.conversations.slice(0, 8).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0 truncate">{c.title}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{formatUsd(c.cost_usd)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty>No conversations in this window.</Empty>}
        </Panel>
        <Panel title="What you own">
          <dl className="grid grid-cols-2 gap-2 text-xs">
            {[
              ["Knowledge Spaces", data.assets.knowledge_spaces, "/build/knowledge"],
              ["Wizard agents", data.assets.custom_agents, "/build/agents"],
              ["Evaluation runs", data.assets.eval_runs, "/evaluate/evals"],
              ["Showcase posts", data.assets.showcase_items, "/community/showcase"],
            ].map(([label, n, href]) => (
              <Link key={String(label)} href={String(href)} className="rounded-xl bg-muted/50 p-2.5 hover:bg-muted">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums">{n}</dd>
              </Link>
            ))}
          </dl>
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground"><AlertTriangle className="size-3.5" /> {t.errors} {t.errors === 1 ? "error" : "errors"} in {t.requests} requests this window.</p>
        </Panel>
      </div>

      <Panel title="Recent activity">
        {data.recent.length ? (
          <ol className="relative space-y-0 border-l pl-4">
            {data.recent.map((r, i) => (
              <li key={`${r.at}-${i}`} className="relative py-1.5 text-xs">
                <span className={cn("absolute -left-[21px] top-2.5 size-2 rounded-full", r.status === "ok" ? "bg-brand-violet" : "bg-brand-rose")} />
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="min-w-0">
                    {r.href ? <Link href={r.href} className="font-medium hover:underline">{r.what}</Link> : <span className="font-medium">{r.what}</span>}
                    {r.status !== "ok" && <span className="ml-1.5 text-brand-rose">({r.status})</span>}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{r.tokens > 0 ? `${formatTokens(r.tokens)} tokens · ` : ""}{formatUsd(r.cost_usd)} · {formatWhen(r.at)}</span>
                </div>
              </li>
            ))}
          </ol>
        ) : <Empty>Nothing yet. Open the Playground, a notebook or a blueprint and it shows up here within a second.</Empty>}
      </Panel>
    </div>
  );
}
