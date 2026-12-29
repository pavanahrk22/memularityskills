import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "@/components/AdminNav";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Audit Log",
};

export default async function AdminAuditLogPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?callbackUrl=/admin/audit-log");
  if (
    user.role !== UserRole.ADMIN &&
    user.role !== UserRole.SECURITY_REVIEWER &&
    user.role !== UserRole.CONTENT_MODERATOR
  ) {
    redirect("/");
  }

  const logs = await prisma.auditLog.findMany({
    orderBy: { timestamp: "desc" },
    take: 100,
    include: {
      actor: { select: { displayName: true, email: true } },
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Audit Log
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Attributable, timestamped record of security reviews, moderation
        actions, and status changes.
      </p>

      <div className="mt-5">
        <AdminNav active="audit" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Timestamp</th>
              <th className="px-4 py-3 font-semibold">Actor</th>
              <th className="px-4 py-3 font-semibold">Action</th>
              <th className="px-4 py-3 font-semibold">Target</th>
              <th className="px-4 py-3 font-semibold">Hash / Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="px-4 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                  {log.timestamp.toISOString()}
                </td>
                <td className="px-4 py-3 text-slate-700">
                  {log.actor ? log.actor.displayName : "System / Worker"}
                </td>
                <td className="px-4 py-3 font-mono font-medium text-slate-900">
                  {log.action}
                </td>
                <td className="px-4 py-3 font-mono text-slate-600">
                  {log.targetType}:{log.targetId.slice(0, 10)}
                </td>
                <td className="px-4 py-3 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                  {log.versionHash ? `${log.versionHash.slice(0, 12)}… ` : ""}
                  {log.afterState ?? ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
