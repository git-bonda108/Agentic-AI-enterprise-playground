import type { Metadata } from "next";
import { auth } from "@/auth";
import { apiGet } from "@/lib/api-server";
import type { AppAnalytics } from "@/lib/playground-types";
import { AppAnalyticsDashboard } from "@/components/analytics/app-analytics";

export const metadata: Metadata = { title: "App analytics" };
export const dynamic = "force-dynamic";

export default async function AppAnalyticsPage() {
  const session = await auth();
  const leader = session?.user?.role === "admin" || session?.user?.role === "champion";
  const data = leader ? await apiGet<AppAnalytics>("/v1/analytics/summary?days=30") : null;
  if (!data) {
    return (
      <div className="mx-auto max-w-xl">
        <h1 className="text-2xl font-semibold tracking-tight">App analytics</h1>
        <p className="mt-3 rounded-2xl border bg-card p-6 text-sm text-muted-foreground">{leader ? "The API is not reachable, so analytics could not load." : "App analytics is for admins and champions. Your own activity is under Home → My work."}</p>
      </div>
    );
  }
  return <AppAnalyticsDashboard initial={data} />;
}
