import { ListingType, PublicationStatus } from "@prisma/client";
import { prisma } from "./prisma";
import {
  getPublicSecurityLabel,
  isSafeCanonicalExternalUrl,
  parseJsonStringArray,
  PUBLIC_ELIGIBLE_SECURITY_STATUSES,
} from "./security-gates";

export interface PublicApiSkillDto {
  id: string;
  slug: string;
  name: string;
  summary: string;
  listingType: ListingType;
  category: {
    slug: string;
    name: string;
  };
  tags: string[];
  maintainerName: string;
  canonicalSourceUrl: string | null;
  sourcePlatform: string | null;
  licence: string | null;
  supportedAgents: string[];
  version: {
    versionLabel: string;
    sourceCommitOrRelease: string | null;
    contentHash: string;
  } | null;
  security: {
    status: string;
    label: string;
    disclaimer: string;
    lastScannedAt: string | null;
  };
  publishedAt: string | null;
}

/**
 * Strictly maps a DB skill record to the public read-only API DTO.
 * Never exposes creatorUserId, internal review notes, findings, scanner logs,
 * or non-published listings.
 */
export async function getPublicApiSkill(
  idOrSlug: string
): Promise<PublicApiSkillDto | null> {
  const row = await prisma.skill.findFirst({
    where: {
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: { in: [...PUBLIC_ELIGIBLE_SECURITY_STATUSES] },
    },
    include: {
      category: { select: { slug: true, name: true } },
      versions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          securityScans: {
            where: { scanCompleteness: "COMPLETE" },
            orderBy: { completedAt: "desc" },
            take: 1,
            select: { completedAt: true },
          },
        },
      },
    },
  });

  if (!row) return null;

  const v = row.versions[0] ?? null;
  const secLabel = getPublicSecurityLabel(row.securityStatus);

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    summary: row.summary,
    listingType: row.listingType,
    category: row.category,
    tags: parseJsonStringArray(row.tagsJson),
    maintainerName: row.maintainerName,
    canonicalSourceUrl:
      row.listingType === ListingType.EXTERNAL &&
      isSafeCanonicalExternalUrl(row.canonicalSourceUrl)
        ? row.canonicalSourceUrl
        : null,
    sourcePlatform: row.sourcePlatform,
    licence: row.licenceIdentifier,
    supportedAgents: parseJsonStringArray(row.supportedAgentsJson),
    version: v
      ? {
          versionLabel: v.versionLabel,
          sourceCommitOrRelease: v.sourceCommitOrRelease,
          contentHash: v.contentHash,
        }
      : null,
    security: {
      status: row.securityStatus,
      label: secLabel.label,
      disclaimer:
        "SkillSpector scanning identifies potential risks and does not guarantee safety.",
      lastScannedAt: v?.securityScans[0]?.completedAt?.toISOString() ?? null,
    },
    publishedAt: row.publishedAt?.toISOString() ?? null,
  };
}
