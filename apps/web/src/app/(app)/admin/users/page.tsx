import type { Metadata } from "next";
import { apiGet } from "@/lib/api-server";
import { AdminShell } from "@/components/admin/admin-shell";
import { UsersTable, type AdminUser } from "@/components/admin/users-table";
import { AccessRequestsPanel, type AccessRequests } from "@/components/admin/access-requests";

export const metadata: Metadata = { title: "Users" };
export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const [data, access] = await Promise.all([apiGet<{ users: AdminUser[] }>("/v1/admin/users"), apiGet<AccessRequests>("/v1/access/requests")]);
  return (
    <AdminShell title="Users" blurb="People, roles and departments. Roles decide which models and budgets apply." active="/admin/users">
      {access && <AccessRequestsPanel initial={access} />}
      <UsersTable initial={data?.users ?? []} />
    </AdminShell>
  );
}
