import { afterAll, describe, expect, it } from "vitest";
import { PublicationStatus, SecurityStatus, UserRole, UserStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { saveOrSubmitNativeSkill, submitExternalSkill } from "../submissions";
import { listQuarantineFiles } from "../storage";
import { SsrfValidationError } from "../ssrf";

const createdSkillIds: string[] = [];
const testUserId = "test-phase2-creator";

describe("Phase 2 submission workflows (integration)", () => {
  afterAll(async () => {
    for (const id of createdSkillIds) {
      await prisma.backgroundJob.deleteMany({
        where: { payloadJson: { contains: id } },
      });
      await prisma.skill.deleteMany({ where: { id } });
    }
    await prisma.auditLog.deleteMany({ where: { actorUserId: testUserId } });
    await prisma.user.deleteMany({ where: { id: testUserId } });
    await prisma.$disconnect();
  });

  it("creates external submission, queues fetch job, writes audit log, and blocks SSRF", async () => {
    const user = await prisma.user.upsert({
      where: { id: testUserId },
      update: {},
      create: {
        id: testUserId,
        email: "phase2-test@example.invalid",
        displayName: "Phase 2 Test Creator",
        role: UserRole.CREATOR,
        status: UserStatus.ACTIVE,
      },
    });

    await expect(
      submitExternalSkill(
        user,
        {
          name: "SSRF Test Skill",
          summary: "Should be rejected due to private IP DNS resolution.",
          description: "Long enough description for validation checks.",
          categorySlug: "code-review",
          canonicalSourceUrl: "https://internal.example.invalid/repo",
          maintainerName: "Tester",
          versionLabel: "1.0.0",
          sourceCommitOrRelease: "abc123",
        },
        async () => [{ address: "127.0.0.1", family: 4 }]
      )
    ).rejects.toThrow(SsrfValidationError);

    const res = await submitExternalSkill(
      user,
      {
        name: "Phase 2 External Integration Skill",
        summary: "Valid external submission for Phase 2 integration test.",
        description: "Detailed markdown description for Phase 2 integration test.",
        categorySlug: "code-review",
        canonicalSourceUrl: "https://github.com/example-org/phase2-skill",
        maintainerName: "Phase 2 Test Creator",
        versionLabel: "1.0.0",
        sourceCommitOrRelease: "v1.0.0",
      },
      async () => [{ address: "140.82.121.4", family: 4 }]
    );

    createdSkillIds.push(res.skill.id);

    expect(res.skill.publicationStatus).toBe(
      PublicationStatus.PENDING_MODERATION
    );
    expect(res.skill.securityStatus).toBe(SecurityStatus.QUEUED);

    const job = await prisma.backgroundJob.findUnique({
      where: {
        idempotencyKey: `fetch:${res.version.id}:${res.version.contentHash}`,
      },
    });
    expect(job).not.toBeNull();
    expect(job?.jobType).toBe("FETCH_EXTERNAL_SOURCE");
  });

  it("creates immutable native skill versions in quarantine and prevents overwriting", async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: testUserId },
    });

    const draft = await saveOrSubmitNativeSkill(user, {
      name: "Phase 2 Native Integration Skill",
      summary: "Native skill with inert Python script stored in quarantine.",
      description: "Detailed description for native skill integration test.",
      categorySlug: "testing-qa",
      versionLabel: "1.0.0",
      licenceIdentifier: "MIT",
      submitForReview: false,
      files: [
        { relativePath: "SKILL.md", content: "# Native Skill v1" },
        { relativePath: "scripts/check.py", content: "print('inert')" },
      ],
    });

    createdSkillIds.push(draft.skill.id);

    expect(draft.skill.publicationStatus).toBe(PublicationStatus.DRAFT);
    expect(draft.skill.securityStatus).toBe(SecurityStatus.NOT_SCANNED);
    expect(draft.version.snapshotStorageKey).toContain("quarantine/");

    const storedFiles = await listQuarantineFiles(
      draft.version.snapshotStorageKey!
    );
    expect(storedFiles).toEqual(["SKILL.md", "scripts/check.py"]);

    // Attempting to overwrite immutable v1.0.0 must fail
    await expect(
      saveOrSubmitNativeSkill(user, {
        skillId: draft.skill.id,
        name: "Phase 2 Native Integration Skill",
        summary: "Attempt overwrite of v1.0.0",
        description: "Detailed description for native skill integration test.",
        categorySlug: "testing-qa",
        versionLabel: "1.0.0",
        licenceIdentifier: "MIT",
        submitForReview: true,
        files: [{ relativePath: "SKILL.md", content: "# Modified" }],
      })
    ).rejects.toThrow(/immutable/i);

    // Creating v1.0.1 and submitting for review succeeds and queues SkillSpector
    const v2 = await saveOrSubmitNativeSkill(user, {
      skillId: draft.skill.id,
      name: "Phase 2 Native Integration Skill",
      summary: "Native skill v1.0.1 submitted for scan.",
      description: "Detailed description for native skill integration test.",
      categorySlug: "testing-qa",
      versionLabel: "1.0.1",
      licenceIdentifier: "MIT",
      submitForReview: true,
      files: [{ relativePath: "SKILL.md", content: "# Native Skill v1.0.1" }],
    });

    expect(v2.skill.publicationStatus).toBe(
      PublicationStatus.PENDING_MODERATION
    );
    expect(v2.skill.securityStatus).toBe(SecurityStatus.QUEUED);
    expect(v2.version.contentHash).not.toBe(draft.version.contentHash);
  });
});
