import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SIGNED_OUT_AT_COOKIE, sessionIsCurrent } from "@/lib/session-epoch";
import { identityHeaders } from "@/lib/api-server";
import { apiInternal } from "@/lib/api-internal";
import type { TrialState } from "@/lib/trial";
import { AppShell } from "@/components/shell/app-shell";
import { AccessBlocked } from "@/components/shell/access-blocked";

type AccessMe = { status: string; role: string | null; blocked: "paused" | "ended" | null; message: string; trial: TrialState };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user || !sessionIsCurrent(session.signedInAt, (await cookies()).get(SIGNED_OUT_AT_COOKIE)?.value)) redirect("/login");
  const user = {
    name: session.user.name ?? "Playground user",
    email: session.user.email ?? "",
    role: session.user.role,
    department: session.user.department,
    image: session.user.image,
  };
  // Evaluation controls and revoked access apply to sessions that are already open, not only to new sign-ins.
  const who = await identityHeaders();
  const me = who ? (await apiInternal<AccessMe>("/v1/access/me", { headers: { "X-User-Id": who["X-User-Id"], "X-User-Email": who["X-User-Email"] }, timeoutMs: 4000 })).data : null;
  if (me && me.role !== "admin" && (me.blocked || me.status === "revoked" || me.status === "rejected")) {
    return <AccessBlocked reason={me.blocked ?? "revoked"} message={me.message} contact={me.trial?.contact ?? ""} />;
  }
  return <AppShell user={user} trial={me?.trial ?? null}>{children}</AppShell>;
}
