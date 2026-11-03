"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { CURRENT_BATCH, NAV } from "@/lib/nav";
import { BrandLogo, BrandMark } from "@/components/shell/brand-mark";
import { BRAND } from "@/lib/brand";

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();
  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "sticky top-0 flex h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200",
        collapsed ? "w-[68px]" : "w-[248px]",
      )}
    >
      <div className={cn("flex h-14 items-center gap-2.5 border-b border-sidebar-border px-3", collapsed && "justify-center px-0")}>
        <Link href="/home" className="flex min-w-0 items-center gap-2.5" aria-label={`${BRAND.productName} home`}>
          {BRAND.mark ? (
            collapsed ? <BrandLogo compact height={14} /> : <BrandLogo compact height={20} />
          ) : (
            <BrandMark size={32} />
          )}
          {!collapsed && (
            <span className={cn("min-w-0 leading-tight", BRAND.mark && "border-l border-sidebar-border pl-2.5")}>
              <span className="block truncate text-[13px] font-semibold tracking-tight">{BRAND.mark ? BRAND.edition : "AI Playground"}</span>
              <span className="block truncate text-[10px] text-muted-foreground">{BRAND.mark ? "Enterprise edition" : BRAND.edition}</span>
            </span>
          )}
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {NAV.map((section) => (
          <div key={section.title} className="mb-3">
            {!collapsed && (
              <p className="px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{section.title}</p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active = pathname === item.href;
                const pending = item.batch > CURRENT_BATCH;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.title : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13px] transition-colors",
                        active ? "text-sidebar-accent-foreground" : "text-sidebar-foreground/90 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                        collapsed && "justify-center px-0",
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active"
                          className="absolute inset-0 rounded-lg bg-sidebar-accent"
                          transition={{ type: "spring", stiffness: 500, damping: 40 }}
                        />
                      )}
                      <item.icon className={cn("relative size-4 shrink-0", active ? "text-brand-violet-soft" : "text-muted-foreground group-hover:text-foreground")} />
                      {!collapsed && <span className="relative truncate">{item.title}</span>}
                      {!collapsed && pending && (
                        <span className="relative ml-auto rounded-md border border-border px-1.5 py-px font-mono text-[9.5px] text-muted-foreground">B{item.batch}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("border-t border-sidebar-border p-2", collapsed && "flex justify-center")}>
        {!collapsed && BRAND.clientName && (
          <p className="px-2 pb-2 text-[10px] leading-snug text-muted-foreground">Licensed to {BRAND.clientName}{BRAND.poweredBy ? <><br />{BRAND.poweredBy}</> : null}</p>
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-8 w-full items-center justify-center gap-2 rounded-lg text-xs text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <><PanelLeftClose className="size-4" /> Collapse</>}
        </button>
      </div>
    </aside>
  );
}
