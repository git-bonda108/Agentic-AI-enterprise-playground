"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthError, CredentialsSignin } from "next-auth";
import { signIn, signOut, ssoAllowed, ssoIdentity } from "@/auth";
import { apiInternal } from "@/lib/api-internal";
import { SIGNED_OUT_AT_COOKIE } from "@/lib/session-epoch";
import { DEV_PASSWORD } from "@/lib/users";

function safeNext(next: unknown): string {
  const value = typeof next === "string" ? next : "/home";
  return value.startsWith("/") && !value.startsWith("//") ? value : "/home";
}

export async function devSignIn(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const next = safeNext(formData.get("next"));
  await signIn("dev", { email, password: DEV_PASSWORD, redirectTo: next });
}

export async function ssoSignIn(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const provider = String(formData.get("provider") ?? "microsoft-entra-id");
  if (!["microsoft-entra-id", "google", "okta", "oidc"].includes(provider)) throw new Error("Unknown sign-in provider");
  await signIn(provider, { redirectTo: next });
}

export async function signOutAction() {
  // Any session issued before this moment is treated as signed out, even if a late response re-issues its cookie.
  (await cookies()).set(SIGNED_OUT_AT_COOKIE, String(Date.now()), { httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" });
  await signOut({ redirectTo: "/login" });
}

/** Sign in with work e-mail and password. Failures come back to the sign-in page with a short reason code. */
export async function passwordSignIn(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const email = String(formData.get("email") ?? "").trim();
  try {
    await signIn("password", { email, password: String(formData.get("password") ?? ""), redirectTo: next });
  } catch (error) {
    if (error instanceof CredentialsSignin) redirect(`/login?error=${encodeURIComponent(error.code || "invalid")}&email=${encodeURIComponent(email)}`);
    if (error instanceof AuthError) redirect(`/login?error=${encodeURIComponent(error.type)}`);
    throw error;  // the success redirect
  }
}

/** Request access: work e-mail, name and a password. The request waits for an admin unless approvals are off. */
export async function requestAccess(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const back = (code: string, detail?: string) =>
    redirect(`/login?mode=request&error=${encodeURIComponent(code)}&email=${encodeURIComponent(email)}&name=${encodeURIComponent(name)}${detail ? `&detail=${encodeURIComponent(detail)}` : ""}`);
  if (!name || !email.includes("@")) back("missing");
  if (!ssoAllowed(email)) back("not_allowed");
  if (password !== String(formData.get("confirm") ?? "")) back("mismatch");
  const res = await apiInternal<{ status: string; detail?: string | { msg: string }[] }>("/v1/access/register", {
    method: "POST",
    body: { email, name, password, ...ssoIdentity(email) },
  });
  if (res.status === 422) {
    const d = res.data?.detail;
    back("weak", typeof d === "string" ? d : "Use at least 10 characters with upper and lower case letters and a number.");
  }
  if (!res.ok || !res.data) back("unavailable");
  if (res.data!.status === "exists") back("exists");
  if (res.data!.status === "pending") redirect(`/login?error=pending&email=${encodeURIComponent(email)}`);
  // Approved straight away (an admin, or approvals are off): sign in now.
  await signIn("password", { email, password, redirectTo: "/home" });
}
