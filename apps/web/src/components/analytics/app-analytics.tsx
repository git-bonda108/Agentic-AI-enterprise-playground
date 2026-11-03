"use client";

import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Eye, Loader2, LogIn, UserPlus, Users, UserCheck } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import type { AppAnalytics } from "@/lib/playground-types";
import { formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";

const RANGES = [1, 7, 30, 90] as const;
const tooltip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 };

function Panel({ title, children, className, action }: { title: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-4", className)}>
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold tracking-tight">{title}</h2>{action}</div>
      {children}
    </section>
  );
}

function Shares({ rows }: { rows: { name: string; views: number }[] }) {
  const total = rows.reduce((s, r) => s + r.views, 0) || 1;
  if (!rows.length) return <p className="text-xs text-muted-foreground">No data yet.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.name} className="text-xs">
          <div className="flex justify-between"><span>{r.name}</span><span className="tabular-nums text-muted-foreground">{Math.round((r.views / total) * 100)}%</span></div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand-violet" style={{ width: `${(r.views / total) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function AppAnalyticsDashboard({ initial }: { initial: AppAnalytics }) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const load = async (days: number) => {
    setLoading(true);
    const res = await fetch(`/api/pg/v1/analytics/summary?days=${days}`);
    setLoading(false);
    if (!res.ok) { toast.error("Could not load analytics"); return; }
    setData(await res.json());
  };
  const t = data.totals;
  const kpis = [
    { icon: Eye, label: "Page views", value: t.views.toLocaleString("en-US"), foot: `${t.views_per_visitor} per visitor` },
    { icon: Users, label: "Visitors", value: t.visitors.toLocaleString("en-US"), foot: `${t.signed_in_visitors} signed in · ${t.anonymous_visitors} anonymous` },
    { icon: LogIn, label: "Sign-ins", value: t.sign_ins.toLocaleString("en-US"), foot: `${t.people_signed_in} people${t.blocked_sign_ins ? ` · ${t.blocked_sign_ins} held or refused` : ""}` },
    { icon: UserPlus, label: "New people", value: String(t.new_people), foot: "First single sign-on in this window" },
    { icon: UserCheck, label: "Waiting for approval", value: String(t.pending_approvals), foot: t.pending_approvals ? "Decide under Admin → Users" : "No one is waiting", href: "/admin/users" },
  ];
  const days = data.by_day.map((d) => ({ ...d, label: d.day.slice(5) }));
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Operate</p>
          <h1 className="text-2xl font-semibold tracking-tight">App analytics</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Who opens the playground, which pages they use, when, and on what. Sign-ins and access requests included.</p>
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Time range" className="flex rounded-lg border bg-card p-0.5">
            {RANGES.map((d) => (
              <button key={d} type="button" aria-pressed={data.days === d} onClick={() => void load(d)} className={cn("h-7 rounded-md px-2.5 text-xs", data.days === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{d === 1 ? "24h" : `${d}d`}</button>
            ))}
          </div>
          {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading" />}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((k) => {
          const inner = (
            <>
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"><k.icon className="size-3.5 text-brand-violet-soft" /> {k.label}</p>
              <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{k.value}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{k.foot}</p>
            </>
          );
          return k.href ? <Link key={k.label} href={k.href} className="card-hover rounded-2xl border bg-card p-4">{inner}</Link> : <div key={k.label} className="rounded-2xl border bg-card p-4">{inner}</div>;
        })}
      </div>

      <Panel title="Views and visitors per day">
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={days} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
              <defs>
                <linearGradient id="views" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--brand-violet)" stopOpacity={0.4} /><stop offset="100%" stopColor="var(--brand-violet)" stopOpacity={0} /></linearGradient>
              </defs>
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} minTickGap={16} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} width={40} />
              <Tooltip contentStyle={tooltip} />
              <Area type="monotone" dataKey="views" name="Page views" stroke="var(--brand-violet)" fill="url(#views)" strokeWidth={1.8} isAnimationActive={false} />
              <Area type="monotone" dataKey="visitors" name="Visitors" stroke="var(--brand-cyan)" fill="transparent" strokeWidth={1.8} isAnimationActive={false} />
              <Area type="monotone" dataKey="sign_ins" name="Sign-ins" stroke="var(--brand-emerald)" fill="transparent" strokeWidth={1.4} strokeDasharray="4 3" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Top pages">
          {data.top_pages.length ? (
            <table className="w-full text-xs">
              <thead className="text-left text-muted-foreground"><tr><th className="pb-2 font-medium">Page</th><th className="pb-2 text-right font-medium">Views</th><th className="pb-2 text-right font-medium">Visitors</th><th className="pb-2 text-right font-medium">Last view</th></tr></thead>
              <tbody className="divide-y">
                {data.top_pages.map((p) => (
                  <tr key={p.path}><td className="max-w-[260px] truncate py-1.5 font-mono text-[11px]">{p.path}</td><td className="py-1.5 text-right tabular-nums">{p.views}</td><td className="py-1.5 text-right tabular-nums">{p.visitors}</td><td className="py-1.5 text-right text-muted-foreground">{formatWhen(p.last_at)}</td></tr>
                ))}
              </tbody>
            </table>
          ) : <p className="text-xs text-muted-foreground">No page views yet.</p>}
        </Panel>
        <Panel title="When people use it (UTC)">
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.by_hour} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} interval={2} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} width={36} />
                <Tooltip contentStyle={tooltip} cursor={{ fill: "var(--muted)" }} labelFormatter={(h) => `${h}:00 UTC`} />
                <Bar dataKey="views" name="Page views" fill="var(--brand-violet)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-4">
            <div><p className="mb-2 text-[11px] font-medium text-muted-foreground">Device</p><Shares rows={data.devices} /></div>
            <div><p className="mb-2 text-[11px] font-medium text-muted-foreground">Browser</p><Shares rows={data.browsers.slice(0, 4)} /></div>
            <div><p className="mb-2 text-[11px] font-medium text-muted-foreground">System</p><Shares rows={data.systems.slice(0, 4)} /></div>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Most active people">
          {data.top_people.length ? (
            <table className="w-full text-xs">
              <thead className="text-left text-muted-foreground"><tr><th className="pb-2 font-medium">Person</th><th className="pb-2 text-right font-medium">Views</th><th className="pb-2 text-right font-medium">Days</th><th className="pb-2 text-right font-medium">Pages</th><th className="pb-2 text-right font-medium">Last seen</th></tr></thead>
              <tbody className="divide-y">
                {data.top_people.map((p) => (
                  <tr key={p.user_id}>
                    <td className="py-1.5"><span className="block font-medium">{p.name}</span><span className="text-muted-foreground">{p.email}{p.department ? ` · ${p.department}` : ""}</span></td>
                    <td className="py-1.5 text-right tabular-nums">{p.views}</td><td className="py-1.5 text-right tabular-nums">{p.days}</td><td className="py-1.5 text-right tabular-nums">{p.pages}</td>
                    <td className="py-1.5 text-right text-muted-foreground">{formatWhen(p.last_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="text-xs text-muted-foreground">No signed-in views yet.</p>}
        </Panel>
        <Panel title="Sign-ins" action={<Link href="/admin/users" className="text-xs font-medium text-brand-violet-soft hover:underline">Access requests</Link>}>
          {data.recent_sign_ins.length ? (
            <ul className="divide-y text-xs">
              {data.recent_sign_ins.map((s, i) => (
                <li key={`${s.at}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0"><span className="font-medium">{s.name || s.email}</span> <span className="text-muted-foreground">· {s.email}{s.provider ? ` · ${s.provider}` : ""}</span></span>
                  <span className="flex items-center gap-2">
                    <span className={cn("rounded px-1.5 py-px text-[10.5px]", s.outcome === "signed in" ? "bg-brand-emerald/15 text-brand-emerald" : s.outcome === "rejected" ? "bg-brand-rose/15 text-brand-rose" : "bg-brand-amber/15 text-brand-amber")}>{s.outcome}</span>
                    <span className="text-muted-foreground">{formatWhen(s.at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="text-xs text-muted-foreground">No sign-ins in this window.</p>}
          {data.referrers.length > 0 && (
            <div className="mt-4"><p className="mb-2 text-[11px] font-medium text-muted-foreground">Arrived from</p><Shares rows={data.referrers} /></div>
          )}
        </Panel>
      </div>
      <p className="text-[11px] text-muted-foreground">{data.method}</p>
    </div>
  );
}
