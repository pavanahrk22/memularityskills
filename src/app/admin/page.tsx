import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicationStatus, SecurityStatus, UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "@/components/AdminNav";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Console",
};

const STAFF_ROLES: UserRole[] = [
  UserRole.ADMIN,
  UserRole.SECURITY_REVIEWER,
  UserRole.CONTENT_MODERATOR,
];

export default async function AdminOverviewPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?callbackUrl=/admin");
  if (!STAFF_ROLES.includes(user.role)) redirect("/");

  const [
    flaggedCount,
    incompleteCount,
    pendingModerationCount,
    openReportsCount,
    deadLetterJobsCount,
  ] = await Promise.all([
    prisma.skill.count({
      where: {
        securityStatus: {
          in: [
            SecurityStatus.FLAGGED_NEEDS_REVIEW,
            SecurityStatus.HUMAN_REVIEW_IN_PROGRESS,
          ],
        },
      },
    }),
    prisma.skill.count({
      where: {
        securityStatus: {
          in: [SecurityStatus.SCAN_INCOMPLETE, SecurityStatus.SCAN_FAILED],
        },
      },
    }),
    prisma.skill.count({
      where: { publicationStatus: PublicationStatus.PENDING_MODERATION },
    }),
    prisma.skillReport.count({
      where: { status: "OPEN" },
    }),
    prisma.backgroundJob.count({
      where: { status: "DEAD_LETTER" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Reviewer &amp; Moderation Console
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Signed in as <span className="font-medium">{user.displayName}</span> (
        <span className="font-mono text-xs">{user.role}</span>)
      </p>

      <div className="mt-5">
        <AdminNav active="overview" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/admin/security-review"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs hover:border-slate-300"
        >
          <p className="text-xs font-medium text-slate-500">
            Security Review Queue
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {flaggedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Flagged or awaiting second review
          </p>
        </Link>

        <Link
          href="/admin/security-review"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs hover:border-slate-300"
        >
          <p className="text-xs font-medium text-slate-500">
            Incomplete / Failed Scans
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-700">
            {incompleteCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Fail-closed exception queue
          </p>
        </Link>

        <Link
          href="/admin/moderation"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs hover:border-slate-300"
        >
          <p className="text-xs font-medium text-slate-500">
            Pending Moderation
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {pendingModerationCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Awaiting content &amp; licence check
          </p>
        </Link>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            Open Reports / Dead-Letter Jobs
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {openReportsCount} / {deadLetterJobsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Operational &amp; report queues
          </p>
        </div>
      </div>
    </div>
  );
}
