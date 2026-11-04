import "server-only";

/**
 * Calls to the API that happen before (or without) a session: the sign-in approval check, approval links and page hits.
 * They carry only the shared internal key. Kept apart from api-server.ts, which imports auth and would make a cycle.
 */
const API_URL = process.env.PLAYGROUND_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const INTERNAL_KEY = process.env.PLAYGROUND_INTERNAL_KEY ?? "local-internal-key";

export async function apiInternal<T>(path: string, init: { method?: "GET" | "POST"; body?: unknown; headers?: Record<string, string>; timeoutMs?: number } = {}): Promise<{ ok: boolean; status: number; data: T | null }> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: { "X-Internal-Key": INTERNAL_KEY, ...(init.body !== undefined ? { "content-type": "application/json" } : {}), ...init.headers },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(init.timeoutMs ?? 8000),
    });
    const data = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export type AccessResult = { id: string; email: string; name: string; role: "admin" | "champion" | "builder" | "explorer"; department: string; status: "approved" | "pending" | "rejected" | "revoked" | "paused" | "ended" };

/** First-party cookie that counts anonymous visitors in App analytics. */
export const VISITOR_COOKIE = "pg_vid";
