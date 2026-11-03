"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Mail, ShieldAlert, UserCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { formatWhen } from "@/lib/format";

export type AccessPerson = { id: string; name: string; email: string; role: string; department: string; status: string; provider: string | null; requested_at: string | null; decided_at: string | null; decided_by: string | null };
export type AccessRequests = { approval_required: boolean; approvers: string; mail_configured: boolean; pending: AccessPerson[]; decided: AccessPerson[] };

/** Sign-in approvals for admins: pending requests with Approve / Reject, and the latest decisions. */
export function AccessRequestsPanel({ initial }: { initial: AccessRequests }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [roles, setRoles] = useState<Record<string, string>>({});
  const decide = async (p: AccessPerson, approve: boolean) => {
    const res = await fetch(`/api/pg/v1/access/requests/${p.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ approve, role: approve ? roles[p.id] ?? "builder" : null }) });
    if (!res.ok) { toast.error("Could not save the decision"); return; }
    const { person } = (await res.json()) as { person: AccessPerson };
    setData((d) => ({ ...d, pending: d.pending.filter((x) => x.id !== p.id), decided: [person, ...d.decided] }));
    toast.success(`${p.name} ${approve ? "approved" : "rejected"}${data.mail_configured ? " and told by e-mail" : ""}`);
    router.refresh();
  };
  return (
    <section aria-label="Access requests" className="mb-5 rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold"><UserCheck className="size-4 text-brand-violet-soft" /> Access requests</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {data.approval_required ? "New single sign-on accounts wait here until approved." : "Approvals are off: everyone the sign-in allow-list admits gets in. Set PLAYGROUND_APPROVAL_REQUIRED=true to turn them on."}
          </p>
        </div>
        <span className="flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">
          {data.mail_configured ? <Mail className="size-3.5 text-brand-emerald" /> : <ShieldAlert className="size-3.5 text-brand-amber" />}
          {data.mail_configured ? `Requests e-mailed to ${data.approvers || "nobody yet"}` : "E-mail not configured: requests show here and in the bell only"}
        </span>
      </div>
      {data.pending.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">No one is waiting.</p>
      ) : (
        <ul className="mt-3 divide-y rounded-xl border">
          {data.pending.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-xs">
              <span className="min-w-0">
                <span className="block font-medium">{p.name}</span>
                <span className="text-muted-foreground">{p.email} · {p.provider ?? "sso"} · requested {formatWhen(p.requested_at)}</span>
              </span>
              <span className="flex items-center gap-2">
                <select aria-label={`Role for ${p.name}`} value={roles[p.id] ?? "builder"} onChange={(e) => setRoles((r) => ({ ...r, [p.id]: e.target.value }))} className="h-8 rounded-lg border bg-background px-2 text-xs">
                  <option value="explorer">Explorer</option><option value="builder">Builder</option><option value="champion">Champion</option><option value="admin">Admin</option>
                </select>
                <button type="button" onClick={() => void decide(p, true)} className="flex h-8 items-center gap-1 rounded-lg bg-primary px-3 font-medium text-primary-foreground hover:opacity-90"><CheckCircle2 className="size-3.5" /> Approve</button>
                <button type="button" onClick={() => void decide(p, false)} className="flex h-8 items-center gap-1 rounded-lg border px-3 hover:bg-muted"><XCircle className="size-3.5" /> Reject</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {data.decided.length > 0 && (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer text-muted-foreground">Recent decisions ({data.decided.length})</summary>
          <ul className="mt-2 space-y-1">
            {data.decided.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2">
                <span><span className={p.status === "approved" ? "text-brand-emerald" : "text-brand-rose"}>{p.status}</span> · {p.name} ({p.email})</span>
                <span className="text-muted-foreground">{formatWhen(p.decided_at)}{p.decided_by ? ` by ${p.decided_by}` : ""}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
