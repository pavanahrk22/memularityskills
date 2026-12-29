import Link from "next/link";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { listSecurityReviewQueue } from "@/lib/moderation";
import { AdminNav } from "@/components/AdminNav";
import { SecurityBadge } from "@/components/SecurityBadge";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Security Review Queue",
};

export default async function SecurityReviewQueuePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?callbackUrl=/admin/security-review");
  if (
    user.role !== UserRole.SECURITY_REVIEWER &&
    user.role !== UserRole.ADMIN
  ) {
    redirect("/");
  }

  const scans = await listSecurityReviewQueue();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Security Review Queue
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Every SkillSpector finding requires an individual human disposition.
        Original scanner reports remain immutable.
      </p>

      <div className="mt-5">
        <AdminNav active="security" />
      </div>

      {scans.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
          No scans currently require security review.
        </div>
      ) : (
        <div className="space-y-4">
          {scans.map((scan) => {
            const skill = scan.skillVersion.skill;
            const unresolvedCount = scan.findings.filter(
              (f) => !f.review || f.review.decision === "UNRESOLVED"
            ).length;

            return (
              <div
                key={scan.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      {skill.name}{" "}
                      <span className="font-mono text-xs text-slate-500">
                        v{scan.skillVersion.versionLabel}
                      </span>
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {skill.listingType} · Completeness:{" "}
                      <span className="font-mono">{scan.scanCompleteness}</span>{" "}
                      · Findings: {scan.findings.length} (Unresolved:{" "}
                      {unresolvedCount})
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      Hash: {scan.skillVersion.contentHash}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <SecurityBadge
                      status={skill.securityStatus}
                      scanDate={scan.completedAt}
                    />
                    <Link
                      href={`/admin/security-review/${scan.id}`}
                      className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      Inspect findings
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
