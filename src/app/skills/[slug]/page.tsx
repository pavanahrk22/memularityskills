import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingType } from "@prisma/client";
import {
  AlertTriangle,
  ExternalLink,
  Layers,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { getPublicSkillBySlug } from "@/lib/skills";
import {
  getPublicSecurityLabel,
  isSafeCanonicalExternalUrl,
} from "@/lib/security-gates";
import { renderSafeMarkdown } from "@/lib/markdown";
import { getCurrentUser } from "@/lib/session";
import { SecurityBadge } from "@/components/SecurityBadge";
import { ReportListingForm } from "@/components/ReportListingForm";

export const dynamic = "force-dynamic";

export default async function SkillDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [skill, user] = await Promise.all([
    getPublicSkillBySlug(slug),
    getCurrentUser(),
  ]);

  if (!skill) {
    notFound();
  }

  const isExternal = skill.listingType === ListingType.EXTERNAL;
  const securityInfo = getPublicSecurityLabel(skill.securityStatus);
  const safeHtml = renderSafeMarkdown(skill.description);
  const hasSafeExternalUrl =
    isExternal && isSafeCanonicalExternalUrl(skill.canonicalSourceUrl);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="text-xs font-medium text-slate-500">
        <Link href="/skills" className="hover:text-slate-900">
          Catalogue
        </Link>{" "}
        /{" "}
        <Link
          href={`/categories/${skill.category.slug}`}
          className="hover:text-slate-900"
        >
          {skill.category.name}
        </Link>{" "}
        / <span className="text-slate-900">{skill.name}</span>
      </nav>

      <div className="mt-5 grid gap-8 lg:grid-cols-3">
        {/* Main content */}
        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  isExternal
                    ? "bg-blue-50 text-blue-700"
                    : "bg-indigo-50 text-indigo-700"
                }`}
              >
                {isExternal ? (
                  <>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    External skill
                    {skill.sourcePlatform ? ` · ${skill.sourcePlatform}` : ""}
                  </>
                ) : (
                  <>
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    Memularity-hosted
                  </>
                )}
              </span>

              {skill.isLocalFixture && (
                <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  Local fixture
                </span>
              )}

              <SecurityBadge
                status={skill.securityStatus}
                scanDate={skill.latestVersion?.lastScan?.completedAt}
              />
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {skill.name}
            </h1>

            <p className="mt-2 text-base text-slate-600">{skill.summary}</p>

            {skill.tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {skill.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={`/skills?q=${encodeURIComponent(tag)}`}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-700 hover:bg-slate-100"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            )}

            <hr className="my-6 border-slate-200" />

            <div
              className="prose-skill"
              dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
          </div>
        </div>

        {/* Sidebar metadata & actions */}
        <aside className="space-y-5">
          {/* Primary Action */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            {isExternal ? (
              <>
                <h2 className="text-sm font-semibold text-slate-900">
                  Canonical Source
                </h2>
                <p className="mt-1.5 text-xs text-slate-600">
                  This skill is hosted by its original maintainer. Memularity
                  Skills does not rehost or execute external skill files.
                </p>
                {hasSafeExternalUrl ? (
                  <a
                    href={`/skills/${skill.slug}/source`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
                  >
                    View original skill
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                ) : (
                  <p className="mt-3 text-xs text-amber-700">
                    Canonical source URL is unavailable.
                  </p>
                )}
              </>
            ) : (
              <>
                <h2 className="text-sm font-semibold text-slate-900">
                  Memularity-Hosted Skill
                </h2>
                <p className="mt-1.5 text-xs text-slate-600">
                  This native skill is stored as an immutable, content-hashed
                  version on Memularity Skills. Files are inert and never
                  executed by the platform.
                </p>
              </>
            )}
          </div>

          {/* Security Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 text-emerald-700"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-slate-900">
                Security Assessment
              </h2>
            </div>

            <div className="mt-3">
              <SecurityBadge
                status={skill.securityStatus}
                scanDate={skill.latestVersion?.lastScan?.completedAt}
              />
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              {securityInfo.description}
            </p>

            {skill.latestVersion?.lastScan && (
              <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Scanner</dt>
                  <dd className="font-medium text-slate-800">
                    {skill.latestVersion.lastScan.scannerName}
                  </dd>
                </div>
                {skill.latestVersion.lastScan.completedAt && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Last scanned</dt>
                    <dd className="font-medium text-slate-800">
                      {new Date(
                        skill.latestVersion.lastScan.completedAt
                      ).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </dd>
                  </div>
                )}
              </dl>
            )}

            <div className="mt-4 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-600">
              <AlertTriangle
                className="mr-1 inline h-3.5 w-3.5 text-slate-500"
                aria-hidden="true"
              />
              Passing a scan does not guarantee safety or grant runtime
              permissions. Always review skills before using them in an agent.
            </div>
          </div>

          {/* Metadata Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-sm font-semibold text-slate-900">Metadata</h2>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Maintainer</dt>
                <dd className="font-medium text-slate-900 text-right">
                  {skill.maintainerName}
                </dd>
              </div>

              {skill.latestVersion && (
                <>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Reviewed version</dt>
                    <dd className="font-mono font-medium text-slate-900">
                      v{skill.latestVersion.versionLabel}
                    </dd>
                  </div>
                  {skill.latestVersion.sourceCommitOrRelease && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Source ref</dt>
                      <dd className="font-mono text-slate-800 truncate max-w-[160px]">
                        {skill.latestVersion.sourceCommitOrRelease}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Content hash</dt>
                    <dd
                      title={skill.latestVersion.contentHash}
                      className="font-mono text-slate-700"
                    >
                      {skill.latestVersion.contentHash.slice(0, 12)}…
                    </dd>
                  </div>
                </>
              )}

              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Licence</dt>
                <dd className="inline-flex items-center gap-1 font-medium text-slate-900">
                  <Scale className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {skill.licenceIdentifier ?? "Unspecified"}
                </dd>
              </div>

              {skill.supportedAgents.length > 0 && (
                <div>
                  <dt className="text-slate-500">Supported agents</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {skill.supportedAgents.map((agent) => (
                      <span
                        key={agent}
                        className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {agent}
                      </span>
                    ))}
                  </dd>
                </div>
              )}

              {skill.declaredPermissions.length > 0 && (
                <div>
                  <dt className="text-slate-500">Declared permissions</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {skill.declaredPermissions.map((perm) => (
                      <span
                        key={perm}
                        className="rounded bg-amber-50 px-2 py-0.5 font-mono text-[11px] text-amber-800"
                      >
                        {perm}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-5 border-t border-slate-100 pt-4">
              <ReportListingForm
                skillId={skill.id}
                isAuthenticated={Boolean(user)}
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
