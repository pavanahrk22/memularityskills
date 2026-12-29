import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "@/components/AdminNav";
import { AdminReportActionForm } from "@/components/AdminReportActionForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Skill Reports",
};

export default async function AdminReportsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?callbackUrl=/admin/reports");
  if (
    user.role !== UserRole.ADMIN &&
    user.role !== UserRole.CONTENT_MODERATOR &&
    user.role !== UserRole.SECURITY_REVIEWER
  ) {
    redirect("/");
  }

  const reports = await prisma.skillReport.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      skill: {
        select: {
          name: true,
          slug: true,
          publicationStatus: true,
          securityStatus: true,
        },
      },
      reporter: { select: { displayName: true } },
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Listing Reports
      </h1>
      <div className="mt-5">
        <AdminNav active="reports" />
      </div>

      {reports.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
          No reports submitted.
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <div
              key={report.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {report.skill.name} —{" "}
                    <span className="font-mono text-xs">{report.reason}</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Reported by {report.reporter?.displayName ?? "Anonymous"} ·
                    Listing: {report.skill.publicationStatus} /{" "}
                    {report.skill.securityStatus}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-700">
                  {report.status}
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-700">{report.details}</p>
              <AdminReportActionForm reportId={report.id} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
