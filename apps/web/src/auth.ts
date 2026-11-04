import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import Okta from "next-auth/providers/okta";
import { cookies, headers } from "next/headers";
import { DEV_PASSWORD, findDevUser, type Role } from "@/lib/users";
import { apiInternal, VISITOR_COOKIE, type AccessResult } from "@/lib/api-internal";

declare module "next-auth" {
  interface Session {
    user: { role: Role; department: string } & DefaultSession["user"];
    /** When this session was issued, compared with the sign-out epoch cookie (see lib/session-epoch). */
    signedInAt?: number;
  }
  interface User {
    role?: Role;
    department?: string;
  }
}

type AppClaims = { role?: Role; department?: string; signedInAt?: number };

export const entraConfigured = Boolean(process.env.AUTH_MICROSOFT_ENTRA_ID_ID);
const googleConfigured = Boolean(process.env.AUTH_GOOGLE_ID);
const oktaConfigured = Boolean(process.env.AUTH_OKTA_ID);
const oidcConfigured = Boolean(process.env.AUTH_OIDC_ISSUER && process.env.AUTH_OIDC_ID);

/** Single sign-on providers available on this deployment, in the order the sign-in page shows them. */
export const ssoProviders: { id: string; name: string }[] = [
  ...(entraConfigured ? [{ id: "microsoft-entra-id", name: process.env.AUTH_MICROSOFT_ENTRA_ID_NAME || "Microsoft (work account)" }] : []),
  ...(googleConfigured ? [{ id: "google", name: "Google" }] : []),
  ...(oktaConfigured ? [{ id: "okta", name: "Okta" }] : []),
  ...(oidcConfigured ? [{ id: "oidc", name: process.env.AUTH_OIDC_NAME || "Company sign-in" }] : []),
];
export const ssoConfigured = ssoProviders.length > 0;

/** Direct sign-in with work e-mail and password (request access, an admin approves). On unless AUTH_PASSWORD_LOGIN=false. */
export const passwordLoginEnabled = process.env.AUTH_PASSWORD_LOGIN !== "false";

class PasswordSignInError extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

/** Seeded pilot accounts are for environments without single sign-on; ALLOW_DEV_LOGIN=true keeps them alongside SSO on purpose. */
export const devLoginAllowed =
  process.env.ALLOW_DEV_LOGIN === "true" || (process.env.NODE_ENV !== "production" && !ssoConfigured);

const list = (value: string | undefined) => (value ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean);
const allowedDomains = list(process.env.AUTH_ALLOWED_DOMAINS);
const allowedEmails = list(process.env.AUTH_ALLOWED_EMAILS);
const adminEmails = list(process.env.AUTH_ADMIN_EMAILS);
const defaultRole = (process.env.AUTH_DEFAULT_ROLE as Role | undefined) ?? "explorer";

/** Who may sign in through single sign-on: any account of the identity provider unless domains or e-mails are listed. */
export function ssoAllowed(email: string | null | undefined): boolean {
  const e = (email ?? "").toLowerCase();
  if (!e) return false;
  if (allowedDomains.length === 0 && allowedEmails.length === 0) return true;
  return allowedEmails.includes(e) || allowedDomains.includes(e.split("@")[1] ?? "");
}

/** Role and department for a person arriving through single sign-on: admins by e-mail, everyone else the default role; the department is the e-mail domain until an admin changes it. */
export function ssoIdentity(email: string | null | undefined): { role: Role; department: string } {
  const e = (email ?? "").toLowerCase();
  return { role: adminEmails.includes(e) ? "admin" : defaultRole, department: process.env.AUTH_DEFAULT_DEPARTMENT || (e.split("@")[1] ?? "General") };
}

const devSecret = process.env.NODE_ENV !== "production" ? "playground-dev-secret-not-for-production" : undefined;

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET ?? devSecret,
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    ...(entraConfigured
      ? [
          MicrosoftEntraID({
            clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
            clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
            // Empty means .../common/v2.0: any organisation's Microsoft 365 account (WNS included), each tenant validated by Auth.js.
            issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER || undefined,
            // Work accounts often carry no `email` claim, only preferred_username (the UPN); and the default profile puts the
            // Graph photo into the session cookie, which can push it past the browser's size limit.
            profile(p) {
              const email = String(p.email ?? p.preferred_username ?? p.upn ?? "").toLowerCase();
              return { id: String(p.sub), name: String(p.name ?? email), email, image: null };
            },
          }),
        ]
      : []),
    ...(googleConfigured ? [Google({ clientId: process.env.AUTH_GOOGLE_ID, clientSecret: process.env.AUTH_GOOGLE_SECRET })] : []),
    ...(oktaConfigured ? [Okta({ clientId: process.env.AUTH_OKTA_ID, clientSecret: process.env.AUTH_OKTA_SECRET, issuer: process.env.AUTH_OKTA_ISSUER })] : []),
    ...(oidcConfigured
      ? [
          {
            id: "oidc",
            name: process.env.AUTH_OIDC_NAME || "Company sign-in",
            type: "oidc" as const,
            issuer: process.env.AUTH_OIDC_ISSUER,
            clientId: process.env.AUTH_OIDC_ID,
            clientSecret: process.env.AUTH_OIDC_SECRET,
            authorization: { params: { scope: "openid profile email" } },
          },
        ]
      : []),
    ...(passwordLoginEnabled
      ? [
          Credentials({
            id: "password",
            name: "Work e-mail",
            credentials: { email: { label: "Work e-mail", type: "email" }, password: { label: "Password", type: "password" } },
            authorize: async (credentials) => {
              const email = String(credentials?.email ?? "").trim().toLowerCase();
              if (!ssoAllowed(email)) throw new PasswordSignInError("not_allowed");
              const res = await apiInternal<{ id: string; email: string; name: string; role: Role; department: string }>("/v1/access/password-check", {
                method: "POST",
                body: { email, password: String(credentials?.password ?? "") },
              });
              if (res.status === 429) throw new PasswordSignInError("locked");
              if (!res.ok || !res.data) throw new PasswordSignInError(res.status === 0 ? "unavailable" : "invalid");
              return { id: res.data.id, name: res.data.name, email: res.data.email, image: null, role: res.data.role, department: res.data.department };
            },
          }),
        ]
      : []),
    ...(devLoginAllowed
      ? [
          Credentials({
            id: "dev",
            name: "Development users",
            credentials: {
              email: { label: "Email", type: "email" },
              password: { label: "Password", type: "password" },
            },
            authorize: async (credentials) => {
              const user = findDevUser(String(credentials?.email ?? ""));
              if (!user || String(credentials?.password ?? "") !== DEV_PASSWORD) return null;
              return {
                id: user.id,
                name: user.name,
                email: user.email,
                image: null,
                role: user.role,
                department: user.department,
              };
            },
          }),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ user, account }) {
      // Seeded pilot accounts are checked by the credentials provider; single sign-on accounts by the allow-list.
      const provider = account?.provider ?? "dev";
      if (provider !== "dev" && !ssoAllowed(user.email)) return false;
      // Then the API decides: it keys people by e-mail (single sign-on hands out a new random id on every sign-in),
      // records the sign-in for App analytics and, when approvals are on, parks new people as pending and e-mails the approver.
      const identity = provider === "dev" || provider === "password" ? { role: user.role ?? "explorer", department: user.department ?? "General" } : ssoIdentity(user.email);
      let userAgent = "";
      let visitorId: string | undefined;
      try {
        userAgent = (await headers()).get("user-agent") ?? "";
        visitorId = (await cookies()).get(VISITOR_COOKIE)?.value;
      } catch {
        // Outside a request (never in practice): analytics just lose the browser details.
      }
      const res = await apiInternal<AccessResult>("/v1/access/sign-in", {
        method: "POST",
        body: { id: user.id ?? "", email: user.email ?? "", name: user.name ?? "", provider, ...identity, user_agent: userAgent.slice(0, 400), visitor_id: visitorId },
      });
      if (!res.ok || !res.data) return provider === "dev" ? true : "/login?error=unavailable";
      if (res.data.status !== "approved") return `/login?error=${encodeURIComponent(res.data.status)}`;  // pending | rejected | revoked | paused | ended
      user.id = res.data.id;
      user.role = res.data.role;
      user.department = res.data.department;
      return true;
    },
    jwt({ token, user, account }) {
      const claims = token as typeof token & AppClaims;
      if (user) {
        if (user.id) claims.sub = user.id;
        const fromSso = account?.provider && account.provider !== "dev" ? ssoIdentity(user.email) : null;
        claims.role = user.role ?? fromSso?.role ?? "explorer";
        claims.department = user.department ?? fromSso?.department ?? "General";
        claims.signedInAt = Date.now();
      }
      return claims;
    },
    session({ session, token }) {
      const claims = token as typeof token & AppClaims;
      if (token.sub) session.user.id = token.sub;
      session.user.role = claims.role ?? "explorer";
      session.user.department = claims.department ?? "General";
      session.signedInAt = claims.signedInAt;
      return session;
    },
  },
});
