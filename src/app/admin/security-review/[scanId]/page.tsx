import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/session";
import { getSecurityScanDetail } from "@/lib/moderation";
import { AdminNav } from "@/components/AdminNav";
import { SecurityBadge } from "@/components/SecurityBadge";
import { FindingReviewCard } from "@/components/FindingReviewCard";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Inspect Security Scan",
};

export default async function SecurityScanDetailPage({
  params,
}: {
  params: Promise<{ scanId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login?callbackUrl=/admin/security-review");
  if (
    user.role !== UserRole.SECURITY_REVIEWER &&
    user.role !== UserRole.ADMIN
  ) {
    redirect("/");
  }

  const { scanId } = await params;
  const scan = await getSecurityScanDetail(scanId);
  if (!scan) notFound();

  const version = scan.skillVersion;
  const skill = version.skill;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <AdminNav active="security" />

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link
              href="/admin/security-review"
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              &larr; Back to security review queue
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              {skill.name}{" "}
              <span className="font-mono text-sm text-slate-500">
                v{version.versionLabel}
              </span>
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              {skill.listingType} · Maintainer: {skill.maintainerName}
            </p>
          </div>
          <SecurityBadge
            status={skill.securityStatus}
            scanDate={scan.completedAt}
          />
        </div>

        <dl className="mt-5 grid gap-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Version Content Hash (SHA-256)</dt>
            <dd className="font-mono text-slate-800 break-all">
              {version.contentHash}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Scanner &amp; Config</dt>
            <dd className="font-mono text-slate-800">
              {scan.scannerName} {scan.scannerVersion ?? ""} (
              {scan.scanConfiguration ?? "default"})
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Completeness &amp; Exit Code</dt>
            <dd className="font-mono text-slate-800">
              {scan.scanCompleteness} (exit: {scan.exitCode ?? "null"})
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Recommendation / Risk Score</dt>
            <dd className="font-mono text-slate-800">
              {scan.recommendation ?? "N/A"} / {scan.riskScore ?? "N/A"}
            </dd>
          </div>
          {skill.canonicalSourceUrl && (
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Canonical Source URL</dt>
              <dd className="font-mono text-blue-700 break-all">
                {skill.canonicalSourceUrl}
              </dd>
            </div>
          )}
        </dl>

        {scan.errorSummary && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <strong>Scanner error / incomplete summary:</strong>{" "}
            {scan.errorSummary}
          </div>
        )}
      </div>

      <h2 className="mt-8 text-lg font-semibold text-slate-900">
        Immutable Scanner Findings ({scan.findings.length})
      </h2>

      {scan.findings.length === 0 ? (
        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          No findings were reported in this scan.
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {scan.findings.map((finding) => (
            <FindingReviewCard
              key={finding.id}
              currentUserId={user.id}
              isCreator={skill.creatorUserId === user.id}
              finding={{
                id: finding.id,
                ruleId: finding.ruleId,
                severity: finding.severity,
                title: finding.title,
                description: finding.description,
                filePath: finding.filePath,
                lineStart: finding.lineStart,
                lineEnd: finding.lineEnd,
                evidence: finding.evidence,
                analysisType: finding.analysisType,
                review: finding.review
                  ? {
                      decision: finding.review.decision,
                      rationale: finding.review.rationale,
                      evidenceNotes: finding.review.evidenceNotes,
                      reviewedAt: finding.review.reviewedAt.toISOString(),
                      reviewer: {
                        id: finding.review.reviewer.id,
                        displayName: finding.review.reviewer.displayName,
                      },
                      secondReviewer: finding.review.secondReviewer
                        ? {
                            id: finding.review.secondReviewer.id,
                            displayName:
                              finding.review.secondReviewer.displayName,
                          }
                        : null,
                      secondReviewDecision: finding.review.secondReviewDecision,
                    }
                  : null,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
