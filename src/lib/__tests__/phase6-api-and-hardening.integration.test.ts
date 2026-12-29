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
import { submitModerationDecision } from "../moderation";
import { getPublicApiSkill } from "../public-api";
import { isPubliclyDiscoverable } from "../security-gates";
import { checkRateLimit } from "../rate-limit";

const createdSkillIds: string[] = [];
const ids = {
  creator: "phase6-creator",
  reviewer: "phase6-reviewer",
  moderator: "phase6-moderator",
};

describe("Phase 6 API security, rescan integrity & rate limiting", () => {
  afterAll(async () => {
    for (const id of createdSkillIds) {
      await prisma.backgroundJob.deleteMany({
        where: { payloadJson: { contains: id } },
      });
      await prisma.skill.deleteMany({ where: { id } });
    }
    await prisma.auditLog.deleteMany({
      where: {
        actorUserId: { in: [ids.creator, ids.reviewer, ids.moderator] },
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.creator, ids.reviewer, ids.moderator] } },
    });
    await prisma.$disconnect();
  });

  it("never leaks private reports, reviewer identities, findings, or unpublished skills via public API", async () => {
    const creator = await prisma.user.upsert({
      where: { id: ids.creator },
      update: {},
      create: {
        id: ids.creator,
        email: "p6-creator@example.invalid",
        displayName: "P6 Creator",
        role: UserRole.CREATOR,
        status: UserStatus.ACTIVE,
      },
    });
    const reviewer = await prisma.user.upsert({
      where: { id: ids.reviewer },
      update: {},
      create: {
        id: ids.reviewer,
        email: "p6-reviewer@example.invalid",
        displayName: "Secret Reviewer Name",
        role: UserRole.SECURITY_REVIEWER,
        status: UserStatus.ACTIVE,
      },
    });
    const moderator = await prisma.user.upsert({
      where: { id: ids.moderator },
      update: {},
      create: {
        id: ids.moderator,
        email: "p6-mod@example.invalid",
        displayName: "Secret Moderator Name",
        role: UserRole.CONTENT_MODERATOR,
        status: UserStatus.ACTIVE,
      },
    });

    const sub = await saveOrSubmitNativeSkill(creator, {
      name: "P6 API Security Skill",
      summary: "Verifies strict public API DTO isolation.",
      description: "Detailed description for Phase 6 API security test.",
      categorySlug: "code-review",
      versionLabel: "1.0.0",
      licenceIdentifier: "MIT",
      submitForReview: true,
      files: [{ relativePath: "SKILL.md", content: "# P6 Skill" }],
    });
    createdSkillIds.push(sub.skill.id);

    // Unpublished / pending skill must return null from public API
    expect(await getPublicApiSkill(sub.skill.slug)).toBeNull();
    expect(await getPublicApiSkill(sub.skill.id)).toBeNull();

    // Flagged scan -> review -> publish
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
          findings: [
            {
              rule_id: "SS-INTERNAL-SECRET-RULE",
              severity: "LOW",
              title: "Internal finding title",
              description: "Internal finding evidence",
              evidence: "SENSITIVE_INTERNAL_EVIDENCE",
            },
          ],
        }),
        stderr: "",
      })
    );

    const finding = await prisma.securityFinding.findFirstOrThrow({
      where: { securityScanId: scanRes.scanId },
    });

    await submitFindingReview(reviewer, {
      findingId: finding.id,
      decision: FindingDecision.FALSE_POSITIVE,
      rationale: "Internal reviewer rationale that must never leak publicly.",
    });

    await submitModerationDecision(moderator, {
      skillVersionId: sub.version.id,
      decision: "APPROVE_PUBLISH",
      rationale: "Approved for public listing.",
    });

    const dto = await getPublicApiSkill(sub.skill.slug);
    expect(dto).not.toBeNull();

    const serialized = JSON.stringify(dto);
    expect(serialized).not.toContain(ids.creator);
    expect(serialized).not.toContain("Secret Reviewer Name");
    expect(serialized).not.toContain("Secret Moderator Name");
    expect(serialized).not.toContain("SS-INTERNAL-SECRET-RULE");
    expect(serialized).not.toContain("SENSITIVE_INTERNAL_EVIDENCE");
    expect(serialized).not.toContain("Internal reviewer rationale");
    expect(serialized).not.toContain("quarantine/");
    expect(serialized).not.toContain("reports/");
  });

  it("ensures rescanning a SUSPENDED skill with 0 findings does NOT auto-restore SECURITY_APPROVED", async () => {
    const creator = await prisma.user.findUniqueOrThrow({
      where: { id: ids.creator },
    });
    const moderator = await prisma.user.findUniqueOrThrow({
      where: { id: ids.moderator },
    });

    const sub = await saveOrSubmitNativeSkill(creator, {
      name: "P6 Rescan Integrity Skill",
      summary: "Verifies suspended skills cannot be auto-restored by clean rescan.",
      description: "Detailed description for Phase 6 rescan integrity test.",
      categorySlug: "security-auditing",
      versionLabel: "1.0.0",
      licenceIdentifier: "MIT",
      submitForReview: true,
      files: [{ relativePath: "SKILL.md", content: "# Rescan Integrity" }],
    });
    createdSkillIds.push(sub.skill.id);

    // 1. Clean scan + publish
    await executeSkillSpectorScan(
      {
        skillId: sub.skill.id,
        skillVersionId: sub.version.id,
        contentHash: sub.version.contentHash,
        storageKey: sub.version.snapshotStorageKey!,
      },
      async () => ({
        exitCode: 0,
        timedOut: false,
        stdout: JSON.stringify({ findings: [] }),
        stderr: "",
      })
    );
    await submitModerationDecision(moderator, {
      skillVersionId: sub.version.id,
      decision: "APPROVE_PUBLISH",
      rationale: "Initial publish.",
    });

    // 2. Serious finding -> auto-SUSPENDED
    const seriousRes = await executeSkillSpectorScan(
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
          findings: [
            {
              rule_id: "SS-CRIT-99",
              severity: "CRITICAL",
              title: "Critical issue",
              description: "Triggers auto-suspension.",
            },
          ],
        }),
        stderr: "",
      })
    );
    expect(seriousRes.securityStatus).toBe(SecurityStatus.SUSPENDED);

    // 3. Subsequent clean rescan (0 findings) must NOT auto-approve!
    const cleanRescan = await executeSkillSpectorScan(
      {
        skillId: sub.skill.id,
        skillVersionId: sub.version.id,
        contentHash: sub.version.contentHash,
        storageKey: sub.version.snapshotStorageKey!,
      },
      async () => ({
        exitCode: 0,
        timedOut: false,
        stdout: JSON.stringify({ findings: [] }),
        stderr: "",
      })
    );

    expect(cleanRescan.securityStatus).not.toBe(
      SecurityStatus.SECURITY_APPROVED
    );
    expect(cleanRescan.securityStatus).toBe(
      SecurityStatus.HUMAN_REVIEW_IN_PROGRESS
    );
    expect(
      isPubliclyDiscoverable(
        PublicationStatus.PUBLISHED,
        cleanRescan.securityStatus
      )
    ).toBe(false);
    expect(await getPublicApiSkill(sub.skill.slug)).toBeNull();
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});
