"use client";

import { useState } from "react";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar, type ShellUser } from "@/components/shell/topbar";
import { CommandPalette } from "@/components/shell/command-palette";
import { HowToPanel } from "@/components/shell/howto";
import { useStoredBoolean } from "@/lib/use-client-store";
import { TrialProvider, type TrialState } from "@/lib/trial";
import { TrialBanner } from "@/components/shell/trial-banner";

export function AppShell({ user, trial = null, children }: { user: ShellUser; trial?: TrialState | null; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useStoredBoolean("playground.sidebar.collapsed", false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const isAdmin = user.role === "admin";
  return (
    <TrialProvider trial={trial} isAdmin={isAdmin}>
    <div className="flex min-h-screen w-full">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TrialBanner trial={trial} isAdmin={isAdmin} />
        <Topbar user={user} onOpenSearch={() => setPaletteOpen(true)} />
        <main id="main" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <HowToPanel />
    </div>
    </TrialProvider>
  );
}
