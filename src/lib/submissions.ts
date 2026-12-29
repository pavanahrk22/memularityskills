import crypto from "node:crypto";
import {
  ListingType,
  PublicationStatus,
  SecurityStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma";
import { assertSafeExternalUrl, type DnsLookupFn } from "./ssrf";
import {
  computeSkillContentHash,
  validateNativeSkillFiles,
  type NativeSkillFileInput,
} from "./upload-validation";
import { writeQuarantineVersionFiles } from "./storage";
import { recordAuditLog } from "./audit";
import { assertCanManageOwnSkill, type AuthenticatedUser } from "./rbac";

export const externalSubmissionSchema = z.object({
  name: z.string().trim().min(3).max(80),
  summary: z.string().trim().min(10).max(240),
  description: z.string().trim().min(20).max(20000),
  categorySlug: z.string().trim().min(1),
  canonicalSourceUrl: z.string().trim().url(),
  sourcePlatform: z.string().trim().min(1).max(40).default("GitHub"),
  maintainerName: z.string().trim().min(2).max(80),
  maintainerUrl: z.string().trim().url().optional().or(z.literal("")),
  versionLabel: z.string().trim().min(1).max(40),
  sourceCommitOrRelease: z.string().trim().min(1).max(100),
  licenceIdentifier: z.string().trim().max(40).optional().or(z.literal("")),
  supportedAgents: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
});

export const nativeSubmissionSchema = z.object({
  skillId: z.string().trim().optional(),
  name: z.string().trim().min(3).max(80),
  summary: z.string().trim().min(10).max(240),
  description: z.string().trim().min(20).max(20000),
  categorySlug: z.string().trim().min(1),
  versionLabel: z.string().trim().min(1).max(40),
  licenceIdentifier: z.string().trim().min(1).max(40),
  supportedAgents: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  declaredPermissions: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  submitForReview: z.boolean().default(false),
  files: z
    .array(
      z.object({
        relativePath: z.string(),
        content: z.string(),
      })
    )
    .min(1),
});

export function slugifyName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "skill";
}

async function generateUniqueSlug(name: string): Promise<string> {
  const base = slugifyName(name);
  const existing = await prisma.skill.findUnique({ where: { slug: base } });
  if (!existing) return base;
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base}-${suffix}`;
}

export async function submitExternalSkill(
  user: AuthenticatedUser,
  rawInput: unknown,
  dnsLookup?: DnsLookupFn
) {
  const input = externalSubmissionSchema.parse(rawInput);

  // SSRF check: HTTPS only + DNS resolution against private/link-local IPs
  await assertSafeExternalUrl(input.canonicalSourceUrl, dnsLookup);
  if (input.maintainerUrl) {
    await assertSafeExternalUrl(input.maintainerUrl, dnsLookup);
  }

  const category = await prisma.category.findUnique({
    where: { slug: input.categorySlug },
  });
  if (!category) {
    throw new Error("Selected category does not exist.");
  }

  const slug = await generateUniqueSlug(input.name);
  const contentHash = crypto
    .createHash("sha256")
    .update(
      `${input.canonicalSourceUrl}@${input.sourceCommitOrRelease}:${input.versionLabel}`
    )
    .digest("hex");

  const skill = await prisma.skill.create({
    data: {
      slug,
      name: input.name,
      summary: input.summary,
      description: input.description,
      categoryId: category.id,
      tagsJson: JSON.stringify(input.tags),
      listingType: ListingType.EXTERNAL,
      creatorUserId: user.id,
      maintainerName: input.maintainerName,
      maintainerUrl: input.maintainerUrl || null,
      canonicalSourceUrl: input.canonicalSourceUrl,
      sourcePlatform: input.sourcePlatform,
      licenceIdentifier: input.licenceIdentifier || null,
      licenceStatus: input.licenceIdentifier ? "DECLARED" : "UNKNOWN",
      supportedAgentsJson: JSON.stringify(input.supportedAgents),
      publicationStatus: PublicationStatus.PENDING_MODERATION,
      securityStatus: SecurityStatus.QUEUED,
    },
  });

  const version = await prisma.skillVersion.create({
    data: {
      skillId: skill.id,
      versionLabel: input.versionLabel,
      sourceCommitOrRelease: input.sourceCommitOrRelease,
      contentHash,
      createdByUserId: user.id,
      immutable: true,
    },
  });

  await prisma.backgroundJob.create({
    data: {
      jobType: "FETCH_EXTERNAL_SOURCE",
      idempotencyKey: `fetch:${version.id}:${contentHash}`,
      payloadJson: JSON.stringify({
        skillId: skill.id,
        skillVersionId: version.id,
        canonicalSourceUrl: input.canonicalSourceUrl,
        sourceCommitOrRelease: input.sourceCommitOrRelease,
      }),
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    action: "EXTERNAL_SKILL_SUBMITTED",
    targetType: "SkillVersion",
    targetId: version.id,
    versionHash: contentHash,
    afterState: {
      skillId: skill.id,
      slug: skill.slug,
      publicationStatus: skill.publicationStatus,
      securityStatus: skill.securityStatus,
    },
  });

  return { skill, version };
}

export async function saveOrSubmitNativeSkill(
  user: AuthenticatedUser,
  rawInput: unknown
) {
  const input = nativeSubmissionSchema.parse(rawInput);

  const validatedFiles: NativeSkillFileInput[] = validateNativeSkillFiles(
    input.files
  );
  const contentHash = computeSkillContentHash(validatedFiles);

  const category = await prisma.category.findUnique({
    where: { slug: input.categorySlug },
  });
  if (!category) {
    throw new Error("Selected category does not exist.");
  }

  const nextPublicationStatus = input.submitForReview
    ? PublicationStatus.PENDING_MODERATION
    : PublicationStatus.DRAFT;
  const nextSecurityStatus = input.submitForReview
    ? SecurityStatus.QUEUED
    : SecurityStatus.NOT_SCANNED;

  let skill;
  if (input.skillId) {
    const existing = await prisma.skill.findUnique({
      where: { id: input.skillId },
    });
    if (!existing) {
      throw new Error("Skill not found.");
    }
    assertCanManageOwnSkill(user, existing);
    if (existing.listingType !== ListingType.NATIVE) {
      throw new Error("Cannot upload native files to an external listing.");
    }

    // Ensure versionLabel is new (never overwrite an existing immutable SkillVersion)
    const duplicateVersion = await prisma.skillVersion.findUnique({
      where: {
        skillId_versionLabel: {
          skillId: existing.id,
          versionLabel: input.versionLabel,
        },
      },
    });
    if (duplicateVersion) {
      throw new Error(
        `Version "${input.versionLabel}" already exists and is immutable. Choose a new version label.`
      );
    }

    skill = await prisma.skill.update({
      where: { id: existing.id },
      data: {
        name: input.name,
        summary: input.summary,
        description: input.description,
        categoryId: category.id,
        tagsJson: JSON.stringify(input.tags),
        licenceIdentifier: input.licenceIdentifier,
        licenceStatus: "DECLARED",
        supportedAgentsJson: JSON.stringify(input.supportedAgents),
        declaredPermissionsJson: JSON.stringify(input.declaredPermissions),
        publicationStatus: nextPublicationStatus,
        securityStatus: nextSecurityStatus,
      },
    });
  } else {
    const slug = await generateUniqueSlug(input.name);
    skill = await prisma.skill.create({
      data: {
        slug,
        name: input.name,
        summary: input.summary,
        description: input.description,
        categoryId: category.id,
        tagsJson: JSON.stringify(input.tags),
        listingType: ListingType.NATIVE,
        creatorUserId: user.id,
        maintainerName: user.displayName,
        sourcePlatform: "Memularity Skills",
        licenceIdentifier: input.licenceIdentifier,
        licenceStatus: "DECLARED",
        supportedAgentsJson: JSON.stringify(input.supportedAgents),
        declaredPermissionsJson: JSON.stringify(input.declaredPermissions),
        publicationStatus: nextPublicationStatus,
        securityStatus: nextSecurityStatus,
      },
    });
  }

  const version = await prisma.skillVersion.create({
    data: {
      skillId: skill.id,
      versionLabel: input.versionLabel,
      contentHash,
      manifestPath: "SKILL.md",
      createdByUserId: user.id,
      immutable: true,
    },
  });

  const storageKey = await writeQuarantineVersionFiles(
    skill.id,
    version.id,
    validatedFiles
  );

  const updatedVersion = await prisma.skillVersion.update({
    where: { id: version.id },
    data: { snapshotStorageKey: storageKey },
  });

  if (input.submitForReview) {
    await prisma.backgroundJob.create({
      data: {
        jobType: "RUN_SKILLSPECTOR_SCAN",
        idempotencyKey: `scan:${version.id}:${contentHash}`,
        payloadJson: JSON.stringify({
          skillId: skill.id,
          skillVersionId: version.id,
          contentHash,
          storageKey,
        }),
      },
    });
  }

  await recordAuditLog({
    actorUserId: user.id,
    action: input.submitForReview
      ? "NATIVE_SKILL_SUBMITTED"
      : "NATIVE_SKILL_DRAFT_SAVED",
    targetType: "SkillVersion",
    targetId: version.id,
    versionHash: contentHash,
    afterState: {
      skillId: skill.id,
      versionLabel: version.versionLabel,
      publicationStatus: skill.publicationStatus,
      securityStatus: skill.securityStatus,
      fileCount: validatedFiles.length,
    },
  });

  return { skill, version: updatedVersion };
}
