import { NextResponse } from "next/server";
import { ListingType } from "@prisma/client";
import { listPublicSkills, type SkillSortOption } from "@/lib/skills";
import { getPublicSecurityLabel } from "@/lib/security-gates";
import { checkRateLimit, getClientKey } from "@/lib/rate-limit";
import { recordAnalyticsEvent } from "@/lib/analytics";

export async function GET(request: Request) {
  if (process.env.FEATURE_PUBLIC_API === "false") {
    return NextResponse.json({ error: "Public API is disabled." }, { status: 404 });
  }

  const rl = checkRateLimit(getClientKey(request, "api-v1"), 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? undefined;
  const categorySlug = searchParams.get("category") ?? undefined;
  const rawType = searchParams.get("type");
  const listingType =
    rawType === "EXTERNAL"
      ? ListingType.EXTERNAL
      : rawType === "NATIVE"
        ? ListingType.NATIVE
        : undefined;
  const agent = searchParams.get("agent") ?? undefined;
  const licence = searchParams.get("licence") ?? undefined;
  const rawSort = searchParams.get("sort");
  const sort: SkillSortOption =
    rawSort === "popular" || rawSort === "newest" ? rawSort : "relevance";
  const limit = Number.parseInt(searchParams.get("limit") ?? "24", 10);
  const offset = Number.parseInt(searchParams.get("offset") ?? "0", 10);

  const { skills, total } = await listPublicSkills({
    query: q,
    categorySlug,
    listingType,
    agent,
    licence,
    sort,
    limit: Number.isNaN(limit) ? 24 : limit,
    offset: Number.isNaN(offset) ? 0 : offset,
  });

  if (q) {
    await recordAnalyticsEvent({
      eventType: "SEARCH_QUERY",
      query: q,
      resultCount: total,
    });
  }

  return NextResponse.json({
    apiVersion: "v1",
    total,
    skills: skills.map((s) => {
      const sec = getPublicSecurityLabel(s.securityStatus);
      return {
        id: s.id,
        slug: s.slug,
        name: s.name,
        summary: s.summary,
        listingType: s.listingType,
        category: s.category,
        tags: s.tags,
        maintainerName: s.maintainerName,
        canonicalSourceUrl: s.canonicalSourceUrl,
        sourcePlatform: s.sourcePlatform,
        licence: s.licenceIdentifier,
        supportedAgents: s.supportedAgents,
        version: s.latestVersion
          ? {
              versionLabel: s.latestVersion.versionLabel,
              sourceCommitOrRelease: s.latestVersion.sourceCommitOrRelease,
              contentHash: s.latestVersion.contentHash,
            }
          : null,
        security: {
          status: s.securityStatus,
          label: sec.label,
          lastScannedAt: s.latestVersion?.lastScannedAt?.toISOString() ?? null,
        },
        publishedAt: s.publishedAt?.toISOString() ?? null,
      };
    }),
  });
}
