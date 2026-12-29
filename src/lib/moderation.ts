import { PublicationStatus, SecurityStatus, UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma";
import {
  ForbiddenError,
  requireRole,
  type AuthenticatedUser,
} from "./rbac";
import { PUBLIC_ELIGIBLE_SECURITY_STATUSES } from "./security-gates";
import { recordAuditLog } from "./audit";

export const moderationDecisionSchema = z.object({
  skillVersionId: z.string().min(1),
  decision: z.enum([
    "APPROVE_PUBLISH",
    "REQUEST_CHANGES",
    "REJECT",
    "UNPUBLISH",
  ]),
  rationale: z.string().trim().min(5).max(5000),
});

export class ModerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ModerationError";
  }
}

/**
 * Records a content moderation decision on a SkillVersion.
 * Hard security gate: Content moderation can NEVER publish a skill whose
 * securityStatus does not satisfy PUBLIC_ELIGIBLE_SECURITY_STATUSES.
 */
export async function submitModerationDecision(
  moderator: AuthenticatedUser,
  rawInput: unknown
) {
  requireRole(moderator, [UserRole.CONTENT_MODERATOR, UserRole.ADMIN]);
  const input = moderationDecisionSchema.parse(rawInput);

  const version = await prisma.skillVersion.findUnique({
    where: { id: input.skillVersionId },
    include: { skill: true },
  });

  if (!version) {
    throw new ModerationError("SkillVersion not found.");
  }

  const skill = version.skill;
  if (skill.creatorUserId === moderator.id && moderator.role !== UserRole.ADMIN) {
    throw new ForbiddenError("Moderators cannot moderate their own submissions.");
  }

  let nextPublicationStatus: PublicationStatus;
  let publishedAt: Date | null | undefined = undefined;

  switch (input.decision) {
    case "APPROVE_PUBLISH": {
      if (!PUBLIC_ELIGIBLE_SECURITY_STATUSES.includes(skill.securityStatus)) {
        throw new ModerationError(
          `Cannot publish skill: security status is "${skill.securityStatus}". Security review gate must pass first.`
        );
      }
      nextPublicationStatus = PublicationStatus.PUBLISHED;
      publishedAt = skill.publishedAt ?? new Date();
      break;
    }
    case "REQUEST_CHANGES":
      nextPublicationStatus = PublicationStatus.CHANGES_REQUESTED;
      break;
    case "REJECT":
      nextPublicationStatus = PublicationStatus.REJECTED;
      break;
    case "UNPUBLISH":
      nextPublicationStatus = PublicationStatus.UNPUBLISHED;
      break;
  }

  const review = await prisma.moderationReview.create({
    data: {
      skillVersionId: version.id,
      reviewerUserId: moderator.id,
      decision: input.decision,
      rationale: input.rationale,
    },
  });

  const previousStatus = skill.publicationStatus;
  const updatedSkill = await prisma.skill.update({
    where: { id: skill.id },
    data: {
      publicationStatus: nextPublicationStatus,
      ...(publishedAt !== undefined ? { publishedAt } : {}),
    },
  });

  await recordAuditLog({
    actorUserId: moderator.id,
    action: `MODERATION_${input.decision}`,
    targetType: "SkillVersion",
    targetId: version.id,
    versionHash: version.contentHash,
    beforeState: {
      publicationStatus: previousStatus,
      securityStatus: skill.securityStatus,
    },
    afterState: {
      publicationStatus: updatedSkill.publicationStatus,
      securityStatus: updatedSkill.securityStatus,
      rationale: input.rationale,
    },
  });

  return { review, publicationStatus: updatedSkill.publicationStatus };
}

export async function listSecurityReviewQueue() {
  return prisma.securityScan.findMany({
    where: {
      skillVersion: {
        skill: {
          securityStatus: {
            in: [
              SecurityStatus.FLAGGED_NEEDS_REVIEW,
              SecurityStatus.HUMAN_REVIEW_IN_PROGRESS,
              SecurityStatus.SUSPENDED,
              SecurityStatus.SCAN_INCOMPLETE,
              SecurityStatus.SCAN_FAILED,
              SecurityStatus.REVIEWED_RISK_ACCEPTED,
            ],
          },
        },
      },
    },
    orderBy: { startedAt: "desc" },
    take: 50,
    include: {
      skillVersion: {
        include: {
          skill: {
            select: {
              id: true,
              slug: true,
              name: true,
              listingType: true,
              canonicalSourceUrl: true,
              publicationStatus: true,
              securityStatus: true,
              creatorUserId: true,
              maintainerName: true,
            },
          },
        },
      },
      findings: {
        include: {
          review: {
            include: {
              reviewer: { select: { displayName: true } },
              secondReviewer: { select: { displayName: true } },
            },
          },
        },
      },
    },
  });
}

export async function getSecurityScanDetail(scanId: string) {
  return prisma.securityScan.findUnique({
    where: { id: scanId },
    include: {
      skillVersion: {
        include: {
          skill: {
            select: {
              id: true,
              slug: true,
              name: true,
              listingType: true,
              canonicalSourceUrl: true,
              publicationStatus: true,
              securityStatus: true,
              creatorUserId: true,
              maintainerName: true,
            },
          },
        },
      },
      findings: {
        orderBy: [{ severity: "asc" }, { createdAt: "asc" }],
        include: {
          review: {
            include: {
              reviewer: { select: { id: true, displayName: true, email: true } },
              secondReviewer: {
                select: { id: true, displayName: true, email: true },
              },
            },
          },
        },
      },
    },
  });
}

export async function listModerationQueue() {
  return prisma.skill.findMany({
    where: {
      publicationStatus: {
        in: [
          PublicationStatus.PENDING_MODERATION,
          PublicationStatus.CHANGES_REQUESTED,
        ],
      },
    },
    orderBy: { updatedAt: "asc" },
    take: 50,
    include: {
      category: { select: { name: true } },
      creator: { select: { displayName: true, email: true } },
      versions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          moderationReviews: {
            orderBy: { reviewedAt: "desc" },
            take: 3,
            include: {
              reviewer: { select: { displayName: true } },
            },
          },
        },
      },
    },
  });
}
