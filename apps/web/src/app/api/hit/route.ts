import { NextResponse, type NextRequest } from "next/server";
import { identityHeaders } from "@/lib/api-server";
import { apiInternal, VISITOR_COOKIE } from "@/lib/api-internal";

/**
 * Page-view beacon for App analytics. Public on purpose (the sign-in page counts too); it records who only when a
 * current session exists, and gives anonymous browsers a random first-party visitor id.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { path?: unknown; referrer?: unknown } | null;
  const path = typeof body?.path === "string" ? body.path.slice(0, 600) : "";
  if (!path.startsWith("/")) return new NextResponse(null, { status: 204 });
  let visitor = req.cookies.get(VISITOR_COOKIE)?.value;
  const fresh = !visitor || !/^[a-f0-9-]{8,64}$/.test(visitor);
  if (fresh) visitor = crypto.randomUUID();
  const who = await identityHeaders().catch(() => null);
  await apiInternal("/v1/analytics/hit", {
    method: "POST",
    timeoutMs: 3000,
    headers: who ? { "X-User-Id": who["X-User-Id"] } : { "X-User-Id": `visitor-${visitor}` },
    body: {
      path,
      referrer: typeof body?.referrer === "string" ? body.referrer.slice(0, 600) : "",
      user_agent: (req.headers.get("user-agent") ?? "").slice(0, 400),
      visitor_id: visitor,
      user_id: who?.["X-User-Id"] ?? null,
      email: who?.["X-User-Email"] ?? null,
    },
  });
  const res = new NextResponse(null, { status: 204 });
  if (fresh) res.cookies.set(VISITOR_COOKIE, visitor!, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365, secure: process.env.NODE_ENV === "production" });
  return res;
}
