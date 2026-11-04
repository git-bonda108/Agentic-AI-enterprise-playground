"use client";

import { createContext, useContext } from "react";

/** GET /v1/trial: the evaluation controls as everyone sees them. */
export type TrialState = {
  ends_at: string | null;
  paused: boolean;
  pause_message: string;
  evaluation_mode: boolean;
  licensee: string;
  contact: string;
  ended: boolean;
  days_left: number | null;
  blocked: boolean;
  reason: "paused" | "ended" | null;
  updated_by: string | null;
  updated_at: string | null;
};

const TrialContext = createContext<{ trial: TrialState | null; downloadsOff: boolean }>({ trial: null, downloadsOff: false });

export function TrialProvider({ trial, isAdmin, children }: { trial: TrialState | null; isAdmin: boolean; children: React.ReactNode }) {
  return <TrialContext.Provider value={{ trial, downloadsOff: Boolean(trial?.evaluation_mode) && !isAdmin }}>{children}</TrialContext.Provider>;
}

/** Evaluation mode hides the download buttons for generated projects, scripts, flows and notebooks (admins keep them). */
export function useTrial() {
  return useContext(TrialContext);
}
