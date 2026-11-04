"use client";

import Link from "next/link";
import { Lock, PauseCircle } from "lucide-react";
import type { TrialState } from "@/lib/trial";
import { formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One line above every page during an evaluation: who it is licensed to, until when, and whether downloads are off. */
export function TrialBanner({ trial, isAdmin }: { trial: TrialState | null; isAdmin: boolean }) {
  if (!trial || (!trial.ends_at && !trial.licensee && !trial.evaluation_mode && !trial.blocked)) return null;
  const until = trial.ends_at ? ` until ${formatDay(trial.ends_at)}` : "";
  const left = trial.days_left !== null && !trial.ended ? ` · ${trial.days_left} ${trial.days_left === 1 ? "day" : "days"} left` : "";
  const warn = trial.blocked || (trial.days_left !== null && trial.days_left <= 7);
  return (
    <div role="status" className={cn("flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 border-b px-4 py-1.5 text-center text-[11.5px]", warn ? "bg-brand-amber/10" : "bg-muted/40")}>
      <span className="font-medium">Evaluation edition{trial.licensee ? `, licensed to ${trial.licensee}` : ""}{until}{left}</span>
      {trial.evaluation_mode && <span className="inline-flex items-center gap-1 text-muted-foreground"><Lock className="size-3" /> Downloads off{isAdmin ? " (not for admins)" : ""}</span>}
      {isAdmin && trial.blocked && (
        <span className="inline-flex items-center gap-1 font-medium text-brand-amber"><PauseCircle className="size-3.5" /> {trial.reason === "paused" ? "Paused" : "Ended"} for everyone except admins</span>
      )}
      {isAdmin && <Link href="/admin/settings#evaluation" className="text-brand-violet-soft hover:underline">Evaluation controls</Link>}
    </div>
  );
}
