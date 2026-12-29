import {
  ListingType,
  PublicationStatus,
  ReportStatus,
  SecurityStatus,
  UserRole,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma";
import { requireRole, type AuthenticatedUser } from "./rbac";
import { recordAuditLog } from "./audit";
import { enqueueIdempotentJob } from "@/worker/queue";
import {
  safeFetchExternal,
  SsrfValidationError,
  type SafeFetchOptions,
} from "./ssrf";

export const reportSubmissionSchema = z.object({
  skillId: z.string().min(1),
  reason: z.enum([
    "MALICIOUS",
    "BROKEN_LINK",
    "MISATTRIBUTED",
    "OUTDATED",
    "OTHER",
  ]),
  details: z.string().trim().min(10).max(2000),
});

export const reportActionSchema = z.object({
  reportId: z.string().min(1),
  status: z.nativeEnum(ReportStatus),
  skillAction: z.enum(["NONE", "SUSPEND", "UNPUBLISH"]).default("NONE"),
  rationale: z.string().trim().min(5).max(2000),
});

export const rescanRequestSchema = z.object({
  skillVersionId: z.string().min(1),
  rationale: z.string().trim().min(5).max(2000),
});

export async function submitSkillReport(
  reporter: AuthenticatedUser,
  rawInput: unknown
) {
  const input = reportSubmissionSchema.parse(rawInput);

  const skill = await prisma.skill.findUnique({
    where: { id: input.skillId },
    select: { id: true, slug: true },
  });
  if (!skill) {
    throw new Error("Skill not found.");
  }

  const report = await prisma.skillReport.create({
    data: {
      skillId: skill.id,
      reporterUserId: reporter.id,
      reason: input.reason,
      details: input.details,
      status: ReportStatus.OPEN,
    },
  });

  await recordAuditLog({
    actorUserId: reporter.id,
    action: "SKILL_REPORTED",
    targetType: "SkillReport",
    targetId: report.id,
    afterState: {
      skillId: skill.id,
      reason: input.reason,
    },
  });

  return report;
}

export async function resolveSkillReport(
  actor: AuthenticatedUser,
  rawInput: unknown
) {
  requireRole(actor, [
    UserRole.ADMIN,
    UserRole.CONTENT_MODERATOR,
    UserRole.SECURITY_REVIEWER,
  ]);
  const input = reportActionSchema.parse(rawInput);

  const report = await prisma.skillReport.findUnique({
    where: { id: input.reportId },
    include: { skill: true },
  });
  if (!report) {
    throw new Error("Report not found.");
  }

  const updatedReport = await prisma.skillReport.update({
    where: { id: report.id },
    data: { status: input.status },
  });

  if (input.skillAction === "SUSPEND") {
    await prisma.skill.update({
      where: { id: report.skillId },
      data: { securityStatus: SecurityStatus.SUSPENDED },
    });
  } else if (input.skillAction === "UNPUBLISH") {
    await prisma.skill.update({
      where: { id: report.skillId },
      data: { publicationStatus: PublicationStatus.UNPUBLISHED },
    });
  }

  await recordAuditLog({
    actorUserId: actor.id,
    action: "SKILL_REPORT_PROCESSED",
    targetType: "SkillReport",
    targetId: report.id,
    beforeState: {
      reportStatus: report.status,
      publicationStatus: report.skill.publicationStatus,
      securityStatus: report.skill.securityStatus,
    },
    afterState: {
      reportStatus: updatedReport.status,
      skillAction: input.skillAction,
      rationale: input.rationale,
    },
  });

  return updatedReport;
}

export async function requestVersionRescan(
  actor: AuthenticatedUser,
  rawInput: unknown
) {
  requireRole(actor, [UserRole.SECURITY_REVIEWER, UserRole.ADMIN]);
  const input = rescanRequestSchema.parse(rawInput);

  const version = await prisma.skillVersion.findUnique({
    where: { id: input.skillVersionId },
    include: { skill: true },
  });
  if (!version) {
    throw new Error("SkillVersion not found.");
  }

  const timestampKey = Date.now();
  if (version.snapshotStorageKey) {
    await enqueueIdempotentJob(
      "RESCAN_SKILL_VERSION",
      `rescan:${version.id}:${timestampKey}`,
      {
        skillId: version.skillId,
        skillVersionId: version.id,
        contentHash: version.contentHash,
        storageKey: version.snapshotStorageKey,
      }
    );
  } else if (
    version.skill.listingType === ListingType.EXTERNAL &&
    version.skill.canonicalSourceUrl
  ) {
    await enqueueIdempotentJob(
      "FETCH_EXTERNAL_SOURCE",
      `rescan-fetch:${version.id}:${timestampKey}`,
      {
        skillId: version.skillId,
        skillVersionId: version.id,
        canonicalSourceUrl: version.skill.canonicalSourceUrl,
        sourceCommitOrRelease: version.sourceCommitOrRelease ?? "HEAD",
      }
    );
  } else {
    throw new Error("No snapshot or canonical external URL available to rescan.");
  }

  await prisma.skill.update({
    where: { id: version.skillId },
    data: { securityStatus: SecurityStatus.RESCAN_REQUIRED },
  });

  await recordAuditLog({
    actorUserId: actor.id,
    action: "RESCAN_REQUESTED",
    targetType: "SkillVersion",
    targetId: version.id,
    versionHash: version.contentHash,
    beforeState: { securityStatus: version.skill.securityStatus },
    afterState: {
      securityStatus: SecurityStatus.RESCAN_REQUIRED,
      rationale: input.rationale,
    },
  });

  return { ok: true };
}

/**
 * Safely checks an external skill's canonical URL using SSRF-protected fetch.
 */
export async function checkExternalSkillLink(
  skillId: string,
  fetchOptions: SafeFetchOptions = {}
): Promise<{ linkStatus: "OK" | "BROKEN" | "SSRF_BLOCKED"; httpStatus?: number }> {
  const skill = await prisma.skill.findUnique({
    where: { id: skillId },
    select: { id: true, listingType: true, canonicalSourceUrl: true },
  });

  if (!skill || skill.listingType !== ListingType.EXTERNAL || !skill.canonicalSourceUrl) {
    throw new Error("External skill or canonical URL not found.");
  }

  let linkStatus: "OK" | "BROKEN" | "SSRF_BLOCKED" = "BROKEN";
  let httpStatus: number | undefined;

  try {
    const res = await safeFetchExternal(skill.canonicalSourceUrl, {
      ...fetchOptions,
      maxBytes: 256 * 1024,
      timeoutMs: fetchOptions.timeoutMs ?? 8000,
    });
    httpStatus = res.status;
    linkStatus = res.status >= 200 && res.status < 400 ? "OK" : "BROKEN";
  } catch (err) {
    if (err instanceof SsrfValidationError) {
      linkStatus = "SSRF_BLOCKED";
    } else {
      linkStatus = "BROKEN";
    }
  }

  await prisma.skill.update({
    where: { id: skill.id },
    data: {
      lastLinkCheckAt: new Date(),
      linkStatus,
    },
  });

  if (linkStatus !== "OK") {
    await recordAuditLog({
      actorUserId: null,
      action: "EXTERNAL_LINK_CHECK_FLAGGED",
      targetType: "Skill",
      targetId: skill.id,
      afterState: { linkStatus, httpStatus },
    });
  }

  return { linkStatus, httpStatus };
}
