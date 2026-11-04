"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ROLE_LABEL, type Role } from "@/lib/users";
import { formatDay } from "@/lib/format";

export type AdminUser = { id: string; name: string; email: string; role: Role; department: string; created_at: string; status?: "approved" | "pending" | "rejected" | "revoked"; provider?: string | null; has_password?: boolean };

export function UsersTable({ initial }: { initial: AdminUser[] }) {
  const [users, setUsers] = useState(initial);
  const save = async (u: AdminUser, patch: Partial<Pick<AdminUser, "role" | "department">>) => {
    const res = await fetch(`/api/pg/v1/admin/users/${u.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(patch) });
    if (!res.ok) { toast.error("Could not save"); return; }
    const updated = await res.json();
    setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, ...updated } : x)));
    toast.success(`${updated.name} is now ${ROLE_LABEL[updated.role as Role]} in ${updated.department}`);
  };
  const setAccess = async (u: AdminUser, allow: boolean) => {
    if (!allow && !window.confirm(`Remove ${u.name}'s access? Their work is kept; approving them again restores it.`)) return;
    const res = allow
      ? await fetch(`/api/pg/v1/access/requests/${u.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ approve: true }) })
      : await fetch(`/api/pg/v1/access/people/${u.id}/revoke`, { method: "POST" });
    if (!res.ok) { const j = await res.json().catch(() => ({})); toast.error(j.detail ?? "Could not change access"); return; }
    const { person } = await res.json();
    setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, status: person.status } : x)));
    toast.success(allow ? `${u.name} can sign in again` : `${u.name}'s access removed`);
  };
  const resetPassword = async (u: AdminUser) => {
    if (!window.confirm(`Reset ${u.name}'s password? They choose a new one with "Request access" on the sign-in page and you approve them again.`)) return;
    const res = await fetch(`/api/pg/v1/access/people/${u.id}/reset-sign-in`, { method: "POST" });
    if (!res.ok) { toast.error("Could not reset"); return; }
    const { person } = await res.json();
    setUsers((list) => list.map((x) => (x.id === u.id ? { ...x, status: person.status, has_password: false } : x)));
    toast.success(`Password reset. Tell ${u.name} to request access again.`);
  };
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full text-xs" data-testid="users-table">
        <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
          <tr><th className="px-3 py-2">Person</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Department</th><th className="px-3 py-2">First seen</th><th className="px-3 py-2 text-right">Access</th></tr>
        </thead>
        <tbody>
          {users.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">People appear here after their first sign-in.</td></tr>}
          {users.map((u) => (
            <tr key={u.id} className="border-t">
              <td className="px-3 py-2">
                <span className="flex items-center gap-1.5 font-medium">
                  {u.name}
                  {u.status && u.status !== "approved" && <span className={u.status === "pending" ? "rounded bg-brand-amber/15 px-1.5 py-px text-[10px] text-brand-amber" : "rounded bg-brand-rose/15 px-1.5 py-px text-[10px] text-brand-rose"}>{u.status}</span>}
                </span>
                <span className="text-muted-foreground">{u.email}{u.provider && u.provider !== "dev" ? ` · ${u.provider}` : ""}</span>
              </td>
              <td className="px-3 py-2">
                <select aria-label={`Role for ${u.name}`} value={u.role} onChange={(e) => save(u, { role: e.target.value as Role })} className="h-8 rounded-lg border bg-background px-2 text-xs">
                  {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </select>
              </td>
              <td className="px-3 py-2">
                <input aria-label={`Department for ${u.name}`} defaultValue={u.department} onBlur={(e) => { if (e.target.value !== u.department) save(u, { department: e.target.value }); }} className="h-8 w-44 rounded-lg border bg-background px-2 text-xs" />
              </td>
              <td className="px-3 py-2 text-muted-foreground">{formatDay(u.created_at)}</td>
              <td className="space-x-1.5 whitespace-nowrap px-3 py-2 text-right">
                {u.has_password && <button type="button" onClick={() => void resetPassword(u)} className="h-7 rounded-lg border px-2.5 text-[11px] hover:bg-muted">Reset password</button>}
                {u.role === "admin" ? <span className="text-[11px] text-muted-foreground">Always</span>
                  : (u.status ?? "approved") === "approved"
                    ? <button type="button" onClick={() => void setAccess(u, false)} className="h-7 rounded-lg border px-2.5 text-[11px] hover:border-destructive/50 hover:text-destructive">Revoke</button>
                    : <button type="button" onClick={() => void setAccess(u, true)} className="h-7 rounded-lg border px-2.5 text-[11px] hover:border-brand-emerald/50 hover:text-brand-emerald">Restore</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
