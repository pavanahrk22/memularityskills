import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "@/components/AdminNav";
import { SecurityBadge } from "@/components/SecurityBadge";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "All Submissions",
};

export default async function AdminSubmissionsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?callbackUrl=/admin/submissions");
  if (
    user.role !== UserRole.ADMIN &&
    user.role !== UserRole.CONTENT_MODERATOR &&
    user.role !== UserRole.SECURITY_REVIEWER
  ) {
    redirect("/");
  }

  const skills = await prisma.skill.findMany({
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: {
      category: { select: { name: true } },
      creator: { select: { displayName: true } },
      versions: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        All Submissions
      </h1>
      <div className="mt-5">
        <AdminNav active="submissions" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Skill</th>
              <th className="px-4 py-3 font-semibold">Type</th>
              <th className="px-4 py-3 font-semibold">Publication</th>
              <th className="px-4 py-3 font-semibold">Security</th>
              <th className="px-4 py-3 font-semibold">Creator</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {skills.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium text-slate-900">
                  {s.name}
                  {s.versions[0] && (
                    <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                      v{s.versions[0].versionLabel}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-600">{s.listingType}</td>
                <td className="px-4 py-3 font-mono text-slate-700">
                  {s.publicationStatus}
                </td>
                <td className="px-4 py-3">
                  <SecurityBadge status={s.securityStatus} />
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {s.creator.displayName}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
