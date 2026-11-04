"use client";

import { useTrial } from "@/lib/trial";

/** Renders its children unless evaluation mode hides downloads for this person (admins always see them). */
export function DownloadGate({ children }: { children: React.ReactNode }) {
  const { downloadsOff } = useTrial();
  return downloadsOff ? null : <>{children}</>;
}
