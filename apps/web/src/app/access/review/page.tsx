import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { apiInternal } from "@/lib/api-internal";
import { BrandLogo } from "@/components/shell/brand-mark";
import { BRAND } from "@/lib/brand";
import { formatWhen } from "@/lib/format";
import { decideAccess } from "./actions";

export const metadata: Metadata = { title: "Access request" };
export const dynamic = "force-dynamic";

type Person = { id: string; name: string; email: string; role: string; department: string; status: string; provider: string | null; requested_at: string | null; decided_at: string | null; decided_by: string | null };

export default async function AccessReviewPage({ searchParams }: { searchParams: Promise<{ token?: string; done?: string }> }) {
  const { token = "", done } = await searchParams;
  const res = token ? await apiInternal<{ person: Person; detail?: string }>(`/v1/access/review?token=${encodeURIComponent(token)}`) : null;
  const person = res?.ok ? res.data?.person ?? null : null;
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-lg rounded-2xl border bg-card p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <BrandLogo height={32} />
          <span className="text-sm font-medium text-muted-foreground">{BRAND.productName}</span>
        </div>
        <h1 className="text-xl font-semibold tracking-tight">Access request</h1>
        {!person ? (
          <p className="mt-3 text-sm text-muted-foreground">This link is invalid or has expired. Sign in as an administrator and decide under <Link href="/admin/users" className="text-brand-violet-soft hover:underline">Admin → Users</Link>.</p>
        ) : (
          <>
            {done === "failed" && <p role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">The decision could not be saved. Try again.</p>}
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Name</dt><dd className="font-medium">{person.name}</dd>
              <dt className="text-muted-foreground">E-mail</dt><dd>{person.email}</dd>
              <dt className="text-muted-foreground">Signed in with</dt><dd className="capitalize">{person.provider ?? "single sign-on"}</dd>
              <dt className="text-muted-foreground">Department</dt><dd>{person.department}</dd>
              {person.requested_at && <><dt className="text-muted-foreground">Requested</dt><dd>{formatWhen(person.requested_at)}</dd></>}
            </dl>
            <div className="mt-5 flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2.5 text-sm">
              {person.status === "approved" ? <CheckCircle2 className="size-4 text-brand-emerald" /> : person.status === "rejected" ? <XCircle className="size-4 text-brand-rose" /> : <Clock className="size-4 text-brand-amber" />}
              <span>
                {person.status === "pending" ? "Waiting for a decision." : `${person.status === "approved" ? "Approved" : "Rejected"}${person.decided_at ? ` on ${formatWhen(person.decided_at)}` : ""}${person.decided_by ? ` by ${person.decided_by}` : ""}.`}
                {done && done !== "failed" ? " They have been told by e-mail." : ""}
              </span>
            </div>
            <form action={decideAccess} className="mt-5 space-y-3">
              <input type="hidden" name="token" value={token} />
              <label className="flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Role when approved</span>
                <select name="role" defaultValue={person.role === "admin" ? "builder" : person.role} className="h-9 rounded-lg border bg-background px-2 text-sm">
                  <option value="explorer">Explorer: chat and notebooks</option>
                  <option value="builder">Builder: plus premium models and agents</option>
                  <option value="champion">Champion: plus frontier models and team analytics</option>
                </select>
              </label>
              <div className="flex gap-2">
                <button type="submit" name="decision" value="approve" className="h-10 flex-1 rounded-lg bg-primary text-sm font-medium text-primary-foreground hover:opacity-90">
                  {person.status === "approved" ? "Approve again" : "Approve"}
                </button>
                <button type="submit" name="decision" value="reject" className="h-10 flex-1 rounded-lg border text-sm font-medium hover:bg-muted">
                  {person.status === "rejected" ? "Keep rejected" : "Reject"}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
