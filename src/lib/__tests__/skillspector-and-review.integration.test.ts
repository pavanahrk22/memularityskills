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
import {
  evaluateVersionSecurityGate,
  SecurityReviewError,
  submitFindingReview,
} from "../security-review";
import { ForbiddenError } from "../rbac";
import { isPubliclyDiscoverable } from "../security-gates";

const createdSkillIds: string[] = [];
const testIds = {
  creator: "phase3-creator",
  reviewer1: "phase3-reviewer-1",
  reviewer2: "phase3-reviewer-2",
};

describe("SkillSpector integration, human review & security gate", () => {
  afterAll(async () => {
    for (const id of createdSkillIds) {
      await prisma.skill.deleteMany({ where: { id } });
    }
    await prisma.auditLog.deleteMany({
      where: {
        actorUserId: { in: [testIds.creator, testIds.reviewer1, testIds.reviewer2] },
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [testIds.creator, testIds.reviewer1, testIds.reviewer2] } },
    });
    await prisma.$disconnect();
  });

  async function ensureUsers() {
    const creator = await prisma.user.upsert({
      where: { id: testIds.creator },
      update: {},
      create: {
        id: testIds.creator,
        email: "p3-creator@example.invalid",
        displayName: "P3 Creator",
        role: UserRole.CREATOR,
        status: UserStatus.ACTIVE,
      },
    });
    const reviewer1 = await prisma.user.upsert({
      where: { id: testIds.reviewer1 },
      update: {},
      create: {
        id: testIds.reviewer1,
        email: "p3-rev1@example.invalid",
        displayName: "P3 Reviewer 1",
        role: UserRole.SECURITY_REVIEWER,
        status: UserStatus.ACTIVE,
      },
    });
    const reviewer2 = await prisma.user.upsert({
      where: { id: testIds.reviewer2 },
      update: {},
      create: {
        id: testIds.reviewer2,
        email: "p3-rev2@example.invalid",
        displayName: "P3 Reviewer 2",
        role: UserRole.SECURITY_REVIEWER,
        status: UserStatus.ACTIVE,
      },
    });
    return { creator, reviewer1, reviewer2 };
  }

  it("approves clean complete scans and blocks timeouts, failures, malformed JSON, and hash mismatches", async () => {
    const { creator } = await ensureUsers();

    const sub = await saveOrSubmitNativeSkill(creator, {
      name: "P3 Clean Scan Skill",
      summary: "Tests clean SkillSpector scan and failure modes.",
      description: "Detailed description for clean scan test.",
      categorySlug: "code-review",
      versionLabel: "1.0.0",
      licenceIdentifier: "MIT",
      submitForReview: true,
      files: [{ relativePath: "SKILL.md", content: "# Clean Skill" }],
    });
    createdSkillIds.push(sub.skill.id);

    // 1. Timeout -> SCAN_INCOMPLETE
    const timeoutRes = await executeSkillSpectorScan(
      {
        skillId: sub.skill.id,
        skillVersionId: sub.version.id,
        contentHash: sub.version.contentHash,
        storageKey: sub.version.snapshotStorageKey!,
      },
      async () => ({ exitCode: null, timedOut: true, stdout: "", stderr: "" })
    );
    expect(timeoutRes.securityStatus).toBe(SecurityStatus.SCAN_INCOMPLETE);

    // 2. Malformed JSON -> SCAN_INCOMPLETE
    const malformedRes = await executeSkillSpectorScan(
      {
        skillId: sub.skill.id,
        skillVersionId: sub.version.id,
        contentHash: sub.version.contentHash,
        storageKey: sub.version.snapshotStorageKey!,
      },
      async () => ({
        exitCode: 0,
        timedOut: false,
        stdout: "not-json",
        stderr: "",
      })
    );
    expect(malformedRes.securityStatus).toBe(SecurityStatus.SCAN_INCOMPLETE);

    // 3. Exec error -> SCAN_FAILED
    const failRes = await executeSkillSpectorScan(
      {
        skillId: sub.skill.id,
        skillVersionId: sub.version.id,
        contentHash: sub.version.contentHash,
        storageKey: sub.version.snapshotStorageKey!,
      },
      async () => ({
        exitCode: 2,
        timedOut: false,
        stdout: "",
        stderr: "binary error",
      })
    );
    expect(failRes.securityStatus).toBe(SecurityStatus.SCAN_FAILED);

    // 4. Hash mismatch -> throws & blocks
    await expect(
      executeSkillSpectorScan(
        {
          skillId: sub.skill.id,
          skillVersionId: sub.version.id,
          contentHash: "wrong-hash",
          storageKey: sub.version.snapshotStorageKey!,
        },
        async () => ({
          exitCode: 0,
          timedOut: false,
          stdout: JSON.stringify({ findings: [] }),
          stderr: "",
        })
      )
    ).rejects.toThrow(/hash mismatch/i);

    // 5. Clean complete scan -> SECURITY_APPROVED
    const cleanRes = await executeSkillSpectorScan(
      {
        skillId: sub.skill.id,
        skillVersionId: sub.version.id,
        contentHash: sub.version.contentHash,
        storageKey: sub.version.snapshotStorageKey!,
      },
      async () => ({
        exitCode: 0,
        timedOut: false,
        stdout: JSON.stringify({
          scanner_version: "1.0.0",
          risk_score: 0,
          recommendation: "INSTALL",
          findings: [],
        }),
        stderr: "",
      })
    );
    expect(cleanRes.securityStatus).toBe(SecurityStatus.SECURITY_APPROVED);
  });

  it("enforces individual finding review, rationale, creator separation, MVP accepted-risk block, and critical second review", async () => {
    const { creator, reviewer1, reviewer2 } = await ensureUsers();

    const sub = await saveOrSubmitNativeSkill(creator, {
      name: "P3 Flagged Skill",
      summary: "Tests finding review, critical second review, and MVP policy.",
      description: "Detailed description for flagged skill test.",
      categorySlug: "security-auditing",
      versionLabel: "1.0.0",
      licenceIdentifier: "MIT",
      submitForReview: true,
      files: [{ relativePath: "SKILL.md", content: "# Flagged Skill" }],
    });
    createdSkillIds.push(sub.skill.id);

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
          risk_score: 75,
          recommendation: "DO_NOT_INSTALL",
          findings: [
            {
              rule_id: "SS-CRIT-01",
              severity: "CRITICAL",
              title: "Suspected command pattern",
              description: "Static pattern matched.",
              file_path: "SKILL.md",
              line_start: 1,
            },
            {
              rule_id: "SS-LOW-02",
              severity: "LOW",
              title: "Informational note",
              description: "Minor heuristic.",
              file_path: "SKILL.md",
              line_start: 1,
            },
          ],
        }),
        stderr: "",
      })
    );

    expect(scanRes.securityStatus).toBe(SecurityStatus.FLAGGED_NEEDS_REVIEW);
    expect(scanRes.findingCount).toBe(2);

    const findings = await prisma.securityFinding.findMany({
      where: { securityScanId: scanRes.scanId },
      orderBy: { ruleId: "asc" },
    });
    const critFinding = findings[0];
    const lowFinding = findings[1];

    // Creator cannot review own skill
    await expect(
      submitFindingReview(creator, {
        findingId: lowFinding.id,
        decision: FindingDecision.FALSE_POSITIVE,
        rationale: "Attempting self-approval.",
      })
    ).rejects.toThrow(ForbiddenError);

    // Missing rationale for FALSE_POSITIVE is rejected
    await expect(
      submitFindingReview(reviewer1, {
        findingId: lowFinding.id,
        decision: FindingDecision.FALSE_POSITIVE,
        rationale: "short",
      })
    ).rejects.toThrow(SecurityReviewError);

    // ACCEPTED_RISK blocks publication under MVP policy
    const acceptedRes = await submitFindingReview(reviewer1, {
      findingId: lowFinding.id,
      decision: FindingDecision.ACCEPTED_RISK,
      rationale: "Recorded for audit, should still block MVP.",
    });
    expect(acceptedRes.securityStatus).toBe(SecurityStatus.FLAGGED_NEEDS_REVIEW);

    // Mark low finding FALSE_POSITIVE with rationale
    await submitFindingReview(reviewer1, {
      findingId: lowFinding.id,
      decision: FindingDecision.FALSE_POSITIVE,
      rationale: "Verified heuristic does not apply to documentation text.",
    });

    // Mark critical finding FALSE_POSITIVE by reviewer1 -> requires second reviewer!
    const critFirst = await submitFindingReview(reviewer1, {
      findingId: critFinding.id,
      decision: FindingDecision.FALSE_POSITIVE,
      rationale: "Verified benign documentation example, not executable.",
    });
    expect(critFirst.securityStatus).toBe(
      SecurityStatus.HUMAN_REVIEW_IN_PROGRESS
    );
    expect(
      isPubliclyDiscoverable(
        PublicationStatus.PUBLISHED,
        critFirst.securityStatus
      )
    ).toBe(false);

    // Second authorised reviewer signs off -> REVIEWED_FALSE_POSITIVE
    const critSecond = await submitFindingReview(reviewer2, {
      findingId: critFinding.id,
      decision: FindingDecision.FALSE_POSITIVE,
      rationale: "Second reviewer confirmed false positive.",
    });
    expect(critSecond.securityStatus).toBe(
      SecurityStatus.REVIEWED_FALSE_POSITIVE
    );
    expect(
      isPubliclyDiscoverable(
        PublicationStatus.PUBLISHED,
        critSecond.securityStatus
      )
    ).toBe(true);

    // Original SecurityFinding remains intact
    const intactFinding = await prisma.securityFinding.findUniqueOrThrow({
      where: { id: critFinding.id },
    });
    expect(intactFinding.ruleId).toBe("SS-CRIT-01");

    // Hash mismatch check on security gate
    const mismatchGate = await evaluateVersionSecurityGate(
      sub.version.id,
      "different-hash"
    );
    expect(mismatchGate).toBe(SecurityStatus.RESCAN_REQUIRED);
  });
});
