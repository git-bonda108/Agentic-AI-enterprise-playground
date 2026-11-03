"use server";

import { redirect } from "next/navigation";
import { apiInternal } from "@/lib/api-internal";

/** Approve or reject from the e-mailed link. The signed token is the authority; it expires after 14 days. */
export async function decideAccess(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const approve = formData.get("decision") === "approve";
  const role = String(formData.get("role") ?? "") || null;
  const res = await apiInternal<{ person: { status: string } }>("/v1/access/review", { method: "POST", body: { token, approve, role } });
  redirect(`/access/review?token=${encodeURIComponent(token)}&done=${res.ok ? (approve ? "approved" : "rejected") : "failed"}`);
}
