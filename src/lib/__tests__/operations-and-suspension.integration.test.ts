import { afterAll, describe, expect, it } from "vitest";
import {
  PublicationStatus,
  ReportStatus,
  SecurityStatus,
  UserRole,
  UserStatus,
} from "@prisma/client";
import { prisma } from "../prisma";
import { saveOrSubmitNativeSkill, submitExternalSkill } from "../submissions";
import { executeSkillSpectorScan } from "../skillspector";
import { submitModerationDecision } from "../moderation";
import {
  checkExternalSkillLink,
  requestVersionRescan,
  resolveSkillReport,
  submitSkillReport,
} from "../operations";
import { isPubliclyDiscoverable } from "../security-gates";

const createdSkillIds: string[] = [];
const ids = {
  creator: "phase5-creator",
  admin: "phase5-admin",
};

describe("Phase 5 automatic suspension, reporting & link checks", () => {
  afterAll(async () => {
    for (const id of createdSkillIds) {
      await prisma.backgroundJob.deleteMany({
        where: { payloadJson: { contains: id } },
      });
      await prisma.skill.deleteMany({ where: { id } });
    }
    await prisma.auditLog.deleteMany({
      where: {
        actorUserId: { in: [ids.creator, ids.admin] },
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.creator, ids.admin] } },
    });
    await prisma.$disconnect();
  });

  it("automatically suspends a previously published & approved skill when a rescan finds a serious (HIGH/CRITICAL) issue", async () => {
    const creator = await prisma.user.upsert({
      where: { id: ids.creator },
      update: {},
      create: {
        id: ids.creator,
        email: "p5-creator@example.invalid",
        displayName: "P5 Creator",
        role: UserRole.CREATOR,
        status: UserStatus.ACTIVE,
      },
    });

    const admin = await prisma.user.upsert({
      where: { id: ids.admin },
      update: {},
      create: {
        id: ids.admin,
        email: "p5-admin@example.invalid",
        displayName: "P5 Admin",
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
      },
    });

    const sub = await saveOrSubmitNativeSkill(creator, {
      name: "P5 Auto-Suspend Skill",
      summary: "Initially clean and published, later receives a serious finding.",
      description: "Detailed description for Phase 5 auto-suspension test.",
      categorySlug: "code-review",
      versionLabel: "1.0.0",
      licenceIdentifier: "MIT",
      submitForReview: true,
      files: [{ relativePath: "SKILL.md", content: "# Clean initially" }],
    });
    createdSkillIds.push(sub.skill.id);

    // 1. Initial clean scan -> SECURITY_APPROVED
    const clean = await executeSkillSpectorScan(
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
    expect(clean.securityStatus).toBe(SecurityStatus.SECURITY_APPROVED);

    // 2. Moderator publishes the skill
    const mod = await submitModerationDecision(admin, {
      skillVersionId: sub.version.id,
      decision: "APPROVE_PUBLISH",
      rationale: "Initial clean scan verified.",
    });
    expect(mod.publicationStatus).toBe(PublicationStatus.PUBLISHED);
    expect(
      isPubliclyDiscoverable(mod.publicationStatus, clean.securityStatus)
    ).toBe(true);

    // 3. Admin requests a rescan
    await requestVersionRescan(admin, {
      skillVersionId: sub.version.id,
      rationale: "Scheduled rule update rescan.",
    });

    // 4. Rescan discovers a new HIGH finding -> must AUTO-SUSPEND
    const rescan = await executeSkillSpectorScan(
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
              rule_id: "SS-HIGH-NEW",
              severity: "HIGH",
              title: "Newly detected exfiltration pattern",
              description: "Serious issue detected by updated rules.",
            },
          ],
        }),
        stderr: "",
      })
    );

    expect(rescan.securityStatus).toBe(SecurityStatus.SUSPENDED);
    expect(
      isPubliclyDiscoverable(PublicationStatus.PUBLISHED, rescan.securityStatus)
    ).toBe(false);

    const suspendAudit = await prisma.auditLog.findFirst({
      where: {
        targetId: sub.skill.id,
        action: "SKILL_AUTO_SUSPENDED_SERIOUS_FINDING",
      },
    });
    expect(suspendAudit).not.toBeNull();
  });

  it("handles listing reports and SSRF-safe external link health checks", async () => {
    const creator = await prisma.user.findUniqueOrThrow({
      where: { id: ids.creator },
    });
    const admin = await prisma.user.findUniqueOrThrow({
      where: { id: ids.admin },
    });

    const ext = await submitExternalSkill(
      creator,
      {
        name: "P5 External Link Check Skill",
        summary: "Tests reporting and external link health checks.",
        description: "Detailed description for Phase 5 external link test.",
        categorySlug: "documentation",
        canonicalSourceUrl: "https://github.com/example-org/p5-link",
        maintainerName: "P5 Creator",
        versionLabel: "1.0.0",
        sourceCommitOrRelease: "v1.0.0",
      },
      async () => [{ address: "140.82.121.4", family: 4 }]
    );
    createdSkillIds.push(ext.skill.id);

    // Report & resolve with SUSPEND
    const report = await submitSkillReport(creator, {
      skillId: ext.skill.id,
      reason: "MALICIOUS",
      details: "Suspicious behaviour reported for verification.",
    });
    expect(report.status).toBe(ReportStatus.OPEN);

    const resolved = await resolveSkillReport(admin, {
      reportId: report.id,
      status: ReportStatus.RESOLVED,
      skillAction: "SUSPEND",
      rationale: "Suspended pending security investigation.",
    });
    expect(resolved.status).toBe(ReportStatus.RESOLVED);

    const updatedSkill = await prisma.skill.findUniqueOrThrow({
      where: { id: ext.skill.id },
    });
    expect(updatedSkill.securityStatus).toBe(SecurityStatus.SUSPENDED);

    // Link health checks: OK, BROKEN, SSRF_BLOCKED
    const okCheck = await checkExternalSkillLink(ext.skill.id, {
      lookup: async () => [{ address: "140.82.121.4", family: 4 }],
      fetchImpl: async () => new Response("ok", { status: 200 }),
    });
    expect(okCheck.linkStatus).toBe("OK");

    const brokenCheck = await checkExternalSkillLink(ext.skill.id, {
      lookup: async () => [{ address: "140.82.121.4", family: 4 }],
      fetchImpl: async () => new Response("not found", { status: 404 }),
    });
    expect(brokenCheck.linkStatus).toBe("BROKEN");

    const ssrfCheck = await checkExternalSkillLink(ext.skill.id, {
      lookup: async () => [{ address: "169.254.169.254", family: 4 }],
    });
    expect(ssrfCheck.linkStatus).toBe("SSRF_BLOCKED");
  });
});
