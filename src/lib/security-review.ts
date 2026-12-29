import {
  FindingDecision,
  FindingSeverity,
  ScanCompleteness,
  SecurityStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma";
import {
  canReviewSecurity,
  ForbiddenError,
  type AuthenticatedUser,
} from "./rbac";
import { recordAuditLog } from "./audit";

export const findingReviewSchema = z.object({
  findingId: z.string().min(1),
  decision: z.nativeEnum(FindingDecision),
  rationale: z.string().trim().max(5000).default(""),
  evidenceNotes: z.string().trim().max(5000).optional(),
});

export class SecurityReviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SecurityReviewError";
  }
}

/**
 * Evaluates the fail-closed security gate for a specific SkillVersion.
 * Returns the resulting SecurityStatus for the Skill.
 */
export async function evaluateVersionSecurityGate(
  skillVersionId: string,
  expectedContentHash?: string
): Promise<SecurityStatus> {
  const version = await prisma.skillVersion.findUnique({
    where: { id: skillVersionId },
    include: {
      securityScans: {
        orderBy: { startedAt: "desc" },
        take: 1,
        include: {
          findings: {
            include: { review: true },
          },
        },
      },
    },
  });

  if (!version) {
    return SecurityStatus.NOT_SCANNED;
  }

  if (expectedContentHash && version.contentHash !== expectedContentHash) {
    return SecurityStatus.RESCAN_REQUIRED;
  }

  const latestScan = version.securityScans[0];
  if (!latestScan) {
    return SecurityStatus.NOT_SCANNED;
  }

  if (latestScan.scanCompleteness === ScanCompleteness.INCOMPLETE) {
    return SecurityStatus.SCAN_INCOMPLETE;
  }

  if (latestScan.scanCompleteness === ScanCompleteness.FAILED) {
    return SecurityStatus.SCAN_FAILED;
  }

  const findings = latestScan.findings;
  if (findings.length === 0) {
    return latestScan.exitCode === 0
      ? SecurityStatus.SECURITY_APPROVED
      : SecurityStatus.SCAN_FAILED;
  }

  let hasConfirmedRisk = false;
  let hasAcceptedRisk = false;
  let hasUnresolved = false;
  let missingSecondReview = false;

  for (const finding of findings) {
    const review = finding.review;
    if (!review || review.decision === FindingDecision.UNRESOLVED) {
      hasUnresolved = true;
      continue;
    }

    if (review.decision === FindingDecision.CONFIRMED_RISK) {
      hasConfirmedRisk = true;
      continue;
    }

    if (review.decision === FindingDecision.ACCEPTED_RISK) {
      hasAcceptedRisk = true;
      continue;
    }

    // FALSE_POSITIVE requires non-empty rationale
    if (
      review.decision === FindingDecision.FALSE_POSITIVE &&
      !review.rationale.trim()
    ) {
      hasUnresolved = true;
      continue;
    }

    // CRITICAL findings require a second authorised reviewer
    if (
      finding.severity === FindingSeverity.CRITICAL &&
      (!review.secondReviewerUserId ||
        review.secondReviewerUserId === review.reviewerUserId ||
        review.secondReviewDecision !== FindingDecision.FALSE_POSITIVE)
    ) {
      if (review.secondReviewDecision === FindingDecision.CONFIRMED_RISK) {
        hasConfirmedRisk = true;
      } else {
        missingSecondReview = true;
      }
    }
  }

  if (hasConfirmedRisk) {
    return SecurityStatus.SECURITY_REJECTED;
  }

  if (hasUnresolved) {
    return SecurityStatus.FLAGGED_NEEDS_REVIEW;
  }

  // MVP policy: ACCEPTED_RISK is recordable for audit, but never clears the gate
  if (hasAcceptedRisk) {
    return SecurityStatus.REVIEWED_RISK_ACCEPTED;
  }

  if (missingSecondReview) {
    return SecurityStatus.HUMAN_REVIEW_IN_PROGRESS;
  }

  return SecurityStatus.REVIEWED_FALSE_POSITIVE;
}

/**
 * Records an individual human security review decision on a SkillSpector finding.
 * Never mutates or deletes the original SecurityFinding.
 */
export async function submitFindingReview(
  reviewer: AuthenticatedUser,
  rawInput: unknown
) {
  const input = findingReviewSchema.parse(rawInput);

  if (
    (input.decision === FindingDecision.FALSE_POSITIVE ||
      input.decision === FindingDecision.ACCEPTED_RISK) &&
    input.rationale.trim().length < 10
  ) {
    throw new SecurityReviewError(
      "A written rationale (at least 10 characters) is required for FALSE_POSITIVE and ACCEPTED_RISK decisions."
    );
  }

  const finding = await prisma.securityFinding.findUnique({
    where: { id: input.findingId },
    include: {
      review: true,
      securityScan: {
        include: {
          skillVersion: {
            include: { skill: true },
          },
        },
      },
    },
  });

  if (!finding) {
    throw new SecurityReviewError("Security finding not found.");
  }

  const version = finding.securityScan.skillVersion;
  const skill = version.skill;

  if (!canReviewSecurity(reviewer, skill)) {
    throw new ForbiddenError(
      "You are not authorised to review security findings for this skill."
    );
  }

  let reviewRecord;
  const existing = finding.review;

  if (
    existing &&
    finding.severity === FindingSeverity.CRITICAL &&
    existing.reviewerUserId !== reviewer.id
  ) {
    // Second-reviewer sign-off on a CRITICAL finding
    reviewRecord = await prisma.findingReview.update({
      where: { id: existing.id },
      data: {
        secondReviewerUserId: reviewer.id,
        secondReviewDecision: input.decision,
        secondReviewedAt: new Date(),
        evidenceNotes: input.evidenceNotes ?? existing.evidenceNotes,
      },
    });
  } else if (existing) {
    reviewRecord = await prisma.findingReview.update({
      where: { id: existing.id },
      data: {
        reviewerUserId: reviewer.id,
        decision: input.decision,
        rationale: input.rationale,
        evidenceNotes: input.evidenceNotes ?? existing.evidenceNotes,
        reviewedAt: new Date(),
        // Reset second review if primary decision changed
        secondReviewerUserId: null,
        secondReviewDecision: null,
        secondReviewedAt: null,
      },
    });
  } else {
    reviewRecord = await prisma.findingReview.create({
      data: {
        findingId: finding.id,
        reviewerUserId: reviewer.id,
        decision: input.decision,
        rationale: input.rationale,
        evidenceNotes: input.evidenceNotes ?? null,
      },
    });
  }

  const nextSecurityStatus = await evaluateVersionSecurityGate(version.id);
  const previousStatus = skill.securityStatus;

  await prisma.skill.update({
    where: { id: skill.id },
    data: { securityStatus: nextSecurityStatus },
  });

  await recordAuditLog({
    actorUserId: reviewer.id,
    action: "FINDING_REVIEW_RECORDED",
    targetType: "SecurityFinding",
    targetId: finding.id,
    versionHash: version.contentHash,
    beforeState: { securityStatus: previousStatus },
    afterState: {
      decision: input.decision,
      rationale: input.rationale,
      securityStatus: nextSecurityStatus,
    },
  });

  return { review: reviewRecord, securityStatus: nextSecurityStatus };
}
