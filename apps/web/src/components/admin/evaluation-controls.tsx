"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PauseCircle, PlayCircle, ShieldOff, Timer } from "lucide-react";
import { toast } from "sonner";
import type { TrialState } from "@/lib/trial";
import { formatWhen } from "@/lib/format";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** Admin -> Settings: the switches for running an evaluation and ending it cleanly. */
export function EvaluationControls({ initial }: { initial: TrialState }) {
  const router = useRouter();
  const [t, setT] = useState(initial);
  const [draft, setDraft] = useState({ ends_at: initial.ends_at ?? "", licensee: initial.licensee, contact: initial.contact, pause_message: initial.pause_message });
  const [busy, setBusy] = useState<string | null>(null);

  const save = async (patch: Partial<TrialState> & { ends_at?: string | null }, label: string) => {
    setBusy(label);
    const res = await fetch("/api/pg/v1/admin/trial", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(patch) });
    setBusy(null);
    if (!res.ok) { toast.error("Could not save"); return false; }
    setT(await res.json());
    router.refresh();
    return true;
  };
  const revokeAll = async () => {
    if (!window.confirm("Remove access for everyone except administrators? You can approve people again one by one under Admin → Users.")) return;
    setBusy("revoke");
    const res = await fetch("/api/pg/v1/access/revoke-all", { method: "POST" });
    setBusy(null);
    if (!res.ok) { toast.error("Could not revoke access"); return; }
    const { revoked } = await res.json();
    toast.success(`Access removed for ${revoked} ${revoked === 1 ? "person" : "people"}`);
    router.refresh();
  };

  const status = t.paused ? { label: "Paused", tone: "bg-brand-amber/15 text-brand-amber" } : t.ended ? { label: "Ended", tone: "bg-brand-rose/15 text-brand-rose" } : { label: "Open", tone: "bg-brand-emerald/15 text-brand-emerald" };
  return (
    <section id="evaluation" aria-label="Evaluation controls" className="mb-5 scroll-mt-20 rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold"><Timer className="size-4 text-brand-violet-soft" /> Evaluation controls</h2>
          <p className="mt-0.5 max-w-2xl text-xs text-muted-foreground">Run a time-boxed evaluation and end it cleanly. Admins are never locked out, so you can always sign in, check App analytics and switch it back on.</p>
        </div>
        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", status.tone)}>{status.label}{t.days_left !== null && !t.ended ? ` · ${t.days_left} days left` : ""}</span>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border p-3">
          <label className="flex items-center justify-between gap-3 text-xs">
            <span><span className="block font-medium">Last day of access (UTC)</span><span className="text-muted-foreground">After this date only admins can sign in.</span></span>
            <input type="date" value={draft.ends_at} onChange={(e) => setDraft({ ...draft, ends_at: e.target.value })} className="h-8 rounded-lg border bg-background px-2 text-xs" />
          </label>
          <label className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium">Licensed to</span>
            <input value={draft.licensee} onChange={(e) => setDraft({ ...draft, licensee: e.target.value })} placeholder="WNS" className="h-8 w-56 rounded-lg border bg-background px-2 text-xs" />
          </label>
          <label className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium">Contact shown when closed</span>
            <input value={draft.contact} onChange={(e) => setDraft({ ...draft, contact: e.target.value })} placeholder="you@example.com" className="h-8 w-56 rounded-lg border bg-background px-2 text-xs" />
          </label>
          <button type="button" disabled={busy !== null} onClick={() => void save({ ends_at: draft.ends_at, licensee: draft.licensee, contact: draft.contact }, "details").then((ok) => ok && toast.success("Evaluation details saved"))} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-50">
            {busy === "details" && <Loader2 className="size-3.5 animate-spin" />} Save details
          </button>
        </div>

        <div className="space-y-3 rounded-xl border p-3">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span><span className="block font-medium">Evaluation mode</span><span className="text-muted-foreground">Hide downloads of generated projects, deploy scripts and guides, low-code flows, Copilot manifests and notebooks. Everything can still be viewed and run.</span></span>
            <Switch checked={t.evaluation_mode} disabled={busy !== null} onCheckedChange={(v) => void save({ evaluation_mode: v }, "mode").then((ok) => ok && toast.success(v ? "Downloads hidden for everyone but admins" : "Downloads available again"))} aria-label="Evaluation mode" />
          </div>
          <div className="border-t pt-3 text-xs">
            <p className="font-medium">Pause</p>
            <p className="text-muted-foreground">Closes the playground for everyone but admins at once, with your message. Nothing is deleted.</p>
            <textarea value={draft.pause_message} onChange={(e) => setDraft({ ...draft, pause_message: e.target.value })} rows={2} placeholder="The evaluation is paused while we finalise the agreement." className="mt-2 w-full rounded-lg border bg-background px-2 py-1.5 text-xs" />
            <div className="mt-2 flex flex-wrap gap-2">
              {t.paused ? (
                <button type="button" disabled={busy !== null} onClick={() => void save({ paused: false }, "pause").then((ok) => ok && toast.success("The playground is open again"))} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 font-medium text-primary-foreground disabled:opacity-50"><PlayCircle className="size-3.5" /> Resume</button>
              ) : (
                <button type="button" disabled={busy !== null} onClick={() => void save({ paused: true, pause_message: draft.pause_message }, "pause").then((ok) => ok && toast.success("Paused for everyone except admins"))} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand-amber/50 px-3 font-medium text-brand-amber hover:bg-brand-amber/10 disabled:opacity-50"><PauseCircle className="size-3.5" /> Pause now</button>
              )}
              <button type="button" disabled={busy !== null} onClick={() => void revokeAll()} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-destructive/40 px-3 font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"><ShieldOff className="size-3.5" /> Revoke everyone except admins</button>
            </div>
          </div>
        </div>
      </div>
      {t.updated_by && <p className="mt-3 text-[11px] text-muted-foreground">Last changed by {t.updated_by}{t.updated_at ? ` on ${formatWhen(t.updated_at)}` : ""}.</p>}
    </section>
  );
}
