import Link from "next/link";
import { ListingType } from "@prisma/client";
import { ExternalLink, Layers } from "lucide-react";
import type { PublicSkillSummary } from "@/lib/skills";
import { SecurityBadge } from "./SecurityBadge";

export function SkillCard({ skill }: { skill: PublicSkillSummary }) {
  const isExternal = skill.listingType === ListingType.EXTERNAL;

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition-all hover:border-slate-300 hover:shadow-sm">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
              isExternal
                ? "bg-blue-50 text-blue-700"
                : "bg-indigo-50 text-indigo-700"
            }`}
          >
            {isExternal ? (
              <>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                External{skill.sourcePlatform ? ` · ${skill.sourcePlatform}` : ""}
              </>
            ) : (
              <>
                <Layers className="h-3 w-3" aria-hidden="true" />
                Memularity-hosted
              </>
            )}
          </span>

          {skill.isLocalFixture && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              Local fixture
            </span>
          )}
        </div>

        <h3 className="mt-3 text-base font-semibold text-slate-900 group-hover:text-blue-700">
          <Link
            href={`/skills/${skill.slug}`}
            className="focus:outline-none focus-visible:underline"
          >
            {skill.name}
          </Link>
        </h3>

        <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
          {skill.summary}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <Link
            href={`/categories/${skill.category.slug}`}
            className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
          >
            {skill.category.name}
          </Link>
          {skill.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-md border border-slate-200 px-2 py-0.5 text-xs text-slate-600"
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span className="truncate font-medium text-slate-700">
            {skill.maintainerName}
          </span>
          {skill.latestVersion && (
            <span className="font-mono text-[11px] text-slate-500">
              v{skill.latestVersion.versionLabel}
            </span>
          )}
        </div>

        {skill.supportedAgents.length > 0 && (
          <p className="mt-1.5 truncate text-xs text-slate-500">
            Agents: {skill.supportedAgents.join(", ")}
          </p>
        )}

        <div className="mt-3">
          <SecurityBadge
            status={skill.securityStatus}
            scanDate={skill.latestVersion?.lastScannedAt}
          />
        </div>
      </div>
    </article>
  );
}
