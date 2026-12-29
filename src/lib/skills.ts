import { ListingType, Prisma, PublicationStatus } from "@prisma/client";
import { prisma } from "./prisma";
import {
  PUBLIC_ELIGIBLE_SECURITY_STATUSES,
  parseJsonStringArray,
} from "./security-gates";

export type SkillSortOption = "relevance" | "newest" | "popular";

export interface PublicSkillFilter {
  query?: string;
  categorySlug?: string;
  listingType?: ListingType;
  agent?: string;
  licence?: string;
  sort?: SkillSortOption;
  featuredOnly?: boolean;
  limit?: number;
  offset?: number;
}

export interface PublicSkillSummary {
  id: string;
  slug: string;
  name: string;
  summary: string;
  listingType: ListingType;
  maintainerName: string;
  canonicalSourceUrl: string | null;
  sourcePlatform: string | null;
  licenceIdentifier: string | null;
  supportedAgents: string[];
  tags: string[];
  securityStatus: Prisma.SkillGetPayload<object>["securityStatus"];
  featured: boolean;
  outboundClicks: number;
  isLocalFixture: boolean;
  publishedAt: Date | null;
  updatedAt: Date;
  category: {
    slug: string;
    name: string;
  };
  latestVersion: {
    versionLabel: string;
    sourceCommitOrRelease: string | null;
    contentHash: string;
    lastScannedAt: Date | null;
  } | null;
}

function buildPublicWhereClause(filter: PublicSkillFilter): Prisma.SkillWhereInput {
  const where: Prisma.SkillWhereInput = {
    publicationStatus: PublicationStatus.PUBLISHED,
    securityStatus: { in: [...PUBLIC_ELIGIBLE_SECURITY_STATUSES] },
  };

  if (filter.categorySlug) {
    where.category = { slug: filter.categorySlug };
  }

  if (filter.listingType) {
    where.listingType = filter.listingType;
  }

  if (filter.licence) {
    where.licenceIdentifier = filter.licence;
  }

  if (filter.featuredOnly) {
    where.featured = true;
  }

  if (filter.agent) {
    where.supportedAgentsJson = { contains: filter.agent };
  }

  const trimmedQuery = filter.query?.trim();
  if (trimmedQuery) {
    where.OR = [
      { name: { contains: trimmedQuery } },
      { summary: { contains: trimmedQuery } },
      { description: { contains: trimmedQuery } },
      { tagsJson: { contains: trimmedQuery } },
      { category: { name: { contains: trimmedQuery } } },
    ];
  }

  return where;
}

function buildOrderBy(sort: SkillSortOption | undefined): Prisma.SkillOrderByWithRelationInput[] {
  switch (sort) {
    case "popular":
      return [{ outboundClicks: "desc" }, { publishedAt: "desc" }];
    case "newest":
      return [{ publishedAt: "desc" }, { createdAt: "desc" }];
    case "relevance":
    default:
      return [{ featured: "desc" }, { outboundClicks: "desc" }, { publishedAt: "desc" }];
  }
}

export async function listPublicSkills(
  filter: PublicSkillFilter = {}
): Promise<{ skills: PublicSkillSummary[]; total: number }> {
  const where = buildPublicWhereClause(filter);
  const orderBy = buildOrderBy(filter.sort);
  const take = Math.min(Math.max(filter.limit ?? 24, 1), 60);
  const skip = Math.max(filter.offset ?? 0, 0);

  const [rows, total] = await Promise.all([
    prisma.skill.findMany({
      where,
      orderBy,
      take,
      skip,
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
    }),
    prisma.skill.count({ where }),
  ]);

  const skills: PublicSkillSummary[] = rows.map((row) => {
    const v = row.versions[0] ?? null;
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      summary: row.summary,
      listingType: row.listingType,
      maintainerName: row.maintainerName,
      canonicalSourceUrl: row.canonicalSourceUrl,
      sourcePlatform: row.sourcePlatform,
      licenceIdentifier: row.licenceIdentifier,
      supportedAgents: parseJsonStringArray(row.supportedAgentsJson),
      tags: parseJsonStringArray(row.tagsJson),
      securityStatus: row.securityStatus,
      featured: row.featured,
      outboundClicks: row.outboundClicks,
      isLocalFixture: row.isLocalFixture,
      publishedAt: row.publishedAt,
      updatedAt: row.updatedAt,
      category: row.category,
      latestVersion: v
        ? {
            versionLabel: v.versionLabel,
            sourceCommitOrRelease: v.sourceCommitOrRelease,
            contentHash: v.contentHash,
            lastScannedAt: v.securityScans[0]?.completedAt ?? null,
          }
        : null,
    };
  });

  return { skills, total };
}

export async function getPublicSkillBySlug(slug: string) {
  const row = await prisma.skill.findFirst({
    where: {
      slug,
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
            select: {
              completedAt: true,
              scannerName: true,
              scannerVersion: true,
              scanCompleteness: true,
            },
          },
        },
      },
    },
  });

  if (!row) return null;

  const v = row.versions[0] ?? null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    summary: row.summary,
    description: row.description,
    listingType: row.listingType,
    maintainerName: row.maintainerName,
    maintainerUrl: row.maintainerUrl,
    canonicalSourceUrl: row.canonicalSourceUrl,
    sourcePlatform: row.sourcePlatform,
    repositoryIdentifier: row.repositoryIdentifier,
    licenceIdentifier: row.licenceIdentifier,
    licenceUrl: row.licenceUrl,
    licenceStatus: row.licenceStatus,
    supportedAgents: parseJsonStringArray(row.supportedAgentsJson),
    declaredPermissions: parseJsonStringArray(row.declaredPermissionsJson),
    dependencies: parseJsonStringArray(row.dependenciesJson),
    tags: parseJsonStringArray(row.tagsJson),
    securityStatus: row.securityStatus,
    featured: row.featured,
    outboundClicks: row.outboundClicks,
    isLocalFixture: row.isLocalFixture,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    category: row.category,
    latestVersion: v
      ? {
          id: v.id,
          versionLabel: v.versionLabel,
          sourceCommitOrRelease: v.sourceCommitOrRelease,
          contentHash: v.contentHash,
          manifestPath: v.manifestPath,
          lastScan: v.securityScans[0] ?? null,
        }
      : null,
  };
}

export async function listCategoriesWithCounts() {
  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: {
          skills: {
            where: {
              publicationStatus: PublicationStatus.PUBLISHED,
              securityStatus: { in: [...PUBLIC_ELIGIBLE_SECURITY_STATUSES] },
            },
          },
        },
      },
    },
  });

  return categories.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    icon: c.icon,
    skillCount: c._count.skills,
  }));
}

export async function getFilterFacets() {
  const rows = await prisma.skill.findMany({
    where: {
      publicationStatus: PublicationStatus.PUBLISHED,
      securityStatus: { in: [...PUBLIC_ELIGIBLE_SECURITY_STATUSES] },
    },
    select: {
      supportedAgentsJson: true,
      licenceIdentifier: true,
    },
  });

  const agents = new Set<string>();
  const licences = new Set<string>();

  for (const row of rows) {
    for (const a of parseJsonStringArray(row.supportedAgentsJson)) {
      agents.add(a);
    }
    if (row.licenceIdentifier) {
      licences.add(row.licenceIdentifier);
    }
  }

  return {
    agents: Array.from(agents).sort(),
    licences: Array.from(licences).sort(),
  };
}
