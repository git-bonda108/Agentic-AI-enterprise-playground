"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Sends one hit per page the app renders, for Operate -> App analytics. Fire-and-forget; never blocks navigation. */
export function HitTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    const body = JSON.stringify({ path: pathname, referrer: document.referrer });
    try {
      if (!navigator.sendBeacon?.("/api/hit", new Blob([body], { type: "application/json" }))) {
        void fetch("/api/hit", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
      }
    } catch {
      // Analytics must never break a page.
    }
  }, [pathname]);
  return null;
}
