import type { Metadata } from "next";
import { apiGet } from "@/lib/api-server";
import type { MyWork } from "@/lib/playground-types";
import { MyWorkDashboard } from "@/components/my-work/my-work-dashboard";

export const metadata: Metadata = { title: "My work" };
export const dynamic = "force-dynamic";

export default async function MyWorkPage() {
  const [data, people] = await Promise.all([
    apiGet<MyWork>("/v1/me/work?days=30"),
    apiGet<{ people: { id: string; name: string; department: string }[] }>("/v1/me/people"),
  ]);
  if (!data) return <div className="mx-auto max-w-xl rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">The API is not reachable, so your work summary could not load.</div>;
  return <MyWorkDashboard initial={data} people={people?.people ?? []} viewerId={data.person.id} />;
}
