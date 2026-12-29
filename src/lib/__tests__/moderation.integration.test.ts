import { afterAll, describe, expect, it } from "vitest";
import {
  FindingDecision,
  PublicationStatus,
  SecurityStatus,
  UserRole,
  UserStatus,
} from "@prisma/client";
import { prisma } from "../prisma";
import { saveOrSubmitNativeSkill } from "../submissions";
import { executeSkillSpectorScan } from "../skillspector";
import { submitFindingReview } from "../security-review";
import { ModerationError, submitModerationDecision } from "../moderation";
import { ForbiddenError } from "../rbac";
import { isPubliclyDiscoverable } from "../security-gates";

const createdSkillIds: string[] = [];
const ids = {
  creator: "phase4-creator",
  secReviewer: "phase4-sec-rev",
  moderator: "phase4-moderator",
};

describe("Phase 4 moderation & security gate enforcement", () => {
  afterAll(async () => {
    for (const id of createdSkillIds) {
      await prisma.backgroundJob.deleteMany({
        where: { payloadJson: { contains: id } },
      });
      await prisma.skill.deleteMany({ where: { id } });
    }
    await prisma.auditLog.deleteMany({
      where: {
        actorUserId: { in: [ids.creator, ids.secReviewer, ids.moderator] },
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.creator, ids.secReviewer, ids.moderator] } },
    });
    await prisma.$disconnect();
  });

  it("blocks content moderation from bypassing security gates and publishes only after both gates pass", async () => {
    const creator = await prisma.user.upsert({
      where: { id: ids.creator },
      update: {},
      create: {
        id: ids.creator,
        email: "p4-creator@example.invalid",
        displayName: "P4 Creator",
        role: UserRole.CREATOR,
        status: UserStatus.ACTIVE,
      },
    });

    const secReviewer = await prisma.user.upsert({
      where: { id: ids.secReviewer },
      update: {},
      create: {
        id: ids.secReviewer,
        email: "p4-sec@example.invalid",
        displayName: "P4 Security Reviewer",
        role: UserRole.SECURITY_REVIEWER,
        status: UserStatus.ACTIVE,
      },
    });

    const moderator = await prisma.user.upsert({
      where: { id: ids.moderator },
      update: {},
      create: {
        id: ids.moderator,
        email: "p4-mod@example.invalid",
        displayName: "P4 Moderator",
        role: UserRole.CONTENT_MODERATOR,
        status: UserStatus.ACTIVE,
      },
    });

    const sub = await saveOrSubmitNativeSkill(creator, {
      name: "P4 Gate Test Skill",
      summary: "Tests that content moderation cannot bypass security review.",
      description: "Detailed description for Phase 4 moderation test.",
      categorySlug: "code-review",
      versionLabel: "1.0.0",
      licenceIdentifier: "MIT",
      submitForReview: true,
      files: [{ relativePath: "SKILL.md", content: "# P4 Skill" }],
    });
    createdSkillIds.push(sub.skill.id);

    // Scan produces a MEDIUM finding -> FLAGGED_NEEDS_REVIEW
    const scanRes = await executeSkillSpectorScan(
      {
        skillId: sub.skill.id,
        skillVersionId: sub.version.id,
        contentHash: sub.version.contentHash,
        storageKey: sub.version.snapshotStorageKey!,
      },
      async () => ({
        exitCode: 1,
        timedOut: false,
        stdout: JSON.stringify({
          scanner_version: "1.0.0",
          risk_score: 40,
          findings: [
            {
              rule_id: "SS-MED-01",
              severity: "MEDIUM",
              title: "Flagged pattern",
              description: "Needs human review.",
            },
          ],
        }),
        stderr: "",
      })
    );
    expect(scanRes.securityStatus).toBe(SecurityStatus.FLAGGED_NEEDS_REVIEW);

    // Unauthorized role cannot moderate
    await expect(
      submitModerationDecision(creator, {
        skillVersionId: sub.version.id,
        decision: "APPROVE_PUBLISH",
        rationale: "Attempting unauthorized publish.",
      })
    ).rejects.toThrow(ForbiddenError);

    // Moderator CANNOT publish while security is FLAGGED_NEEDS_REVIEW
    await expect(
      submitModerationDecision(moderator, {
        skillVersionId: sub.version.id,
        decision: "APPROVE_PUBLISH",
        rationale: "Metadata looks good.",
      })
    ).rejects.toThrow(ModerationError);

    // Security reviewer marks finding FALSE_POSITIVE with rationale
    const finding = await prisma.securityFinding.findFirstOrThrow({
      where: { securityScanId: scanRes.scanId },
    });
    const revRes = await submitFindingReview(secReviewer, {
      findingId: finding.id,
      decision: FindingDecision.FALSE_POSITIVE,
      rationale: "Reviewed exact snapshot; benign documentation example.",
    });
    expect(revRes.securityStatus).toBe(SecurityStatus.REVIEWED_FALSE_POSITIVE);

    // Now moderator can publish
    const modRes = await submitModerationDecision(moderator, {
      skillVersionId: sub.version.id,
      decision: "APPROVE_PUBLISH",
      rationale: "Metadata, licence, and attribution verified.",
    });
    expect(modRes.publicationStatus).toBe(PublicationStatus.PUBLISHED);
    expect(
      isPubliclyDiscoverable(modRes.publicationStatus, revRes.securityStatus)
    ).toBe(true);
  });
});
