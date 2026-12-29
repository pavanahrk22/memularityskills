import JSZip from "jszip";
import { afterAll, describe, expect, it } from "vitest";
import { PublicationStatus, SecurityStatus, UserRole, UserStatus } from "@prisma/client";
import { prisma } from "../prisma";
import {
  ExternalIngestionError,
  extractSafeZipBuffer,
  ingestExternalSkillVersion,
} from "../external-ingestion";
import { SsrfValidationError } from "../ssrf";

const createdSkillIds: string[] = [];
const testUserId = "test-phase3-ingestion-user";

async function makeZip(entries: Record<string, string>): Promise<Buffer> {
  const zip = new JSZip();
  for (const [k, v] of Object.entries(entries)) {
    zip.file(k, v);
  }
  return zip.generateAsync({ type: "nodebuffer" });
}

describe("Safe external ingestion & archive guards", () => {
  afterAll(async () => {
    for (const id of createdSkillIds) {
      await prisma.skill.deleteMany({ where: { id } });
    }
    await prisma.backgroundJob.deleteMany({
      where: { idempotencyKey: { contains: "phase3-ing-" } },
    });
    await prisma.user.deleteMany({ where: { id: testUserId } });
    await prisma.$disconnect();
  });

  it("rejects hidden dot-paths, unsupported extensions, symlinks, and oversized uncompressed archives", async () => {
    const hiddenDotZip = await makeZip({
      "SKILL.md": "# Ok",
      ".git/config.txt": "bad",
    });
    await expect(extractSafeZipBuffer(hiddenDotZip)).rejects.toThrow(
      ExternalIngestionError
    );

    const badExtZip = await makeZip({
      "SKILL.md": "# Ok",
      "bin/payload.exe": "MZ",
    });
    await expect(extractSafeZipBuffer(badExtZip)).rejects.toThrow(
      ExternalIngestionError
    );

    const symlinkZip = new JSZip();
    symlinkZip.file("SKILL.md", "# Ok");
    symlinkZip.file("link.txt", "/etc/passwd", {
      unixPermissions: 0o120777,
    });
    const symlinkBuf = await symlinkZip.generateAsync({
      type: "nodebuffer",
      platform: "UNIX",
    });
    await expect(extractSafeZipBuffer(symlinkBuf)).rejects.toThrow(
      /Symlink/i
    );

    const bigZip = await makeZip({
      "SKILL.md": "# Ok",
      "big.txt": "x".repeat(600 * 1024),
    });
    await expect(extractSafeZipBuffer(bigZip)).rejects.toThrow(/size limit/i);
  });

  it("ingests a pinned GitHub repo, stores quarantine snapshot, and queues scan", async () => {
    const user = await prisma.user.upsert({
      where: { id: testUserId },
      update: {},
      create: {
        id: testUserId,
        email: "phase3-ing@example.invalid",
        displayName: "Phase 3 Ingestion Tester",
        role: UserRole.CREATOR,
        status: UserStatus.ACTIVE,
      },
    });

    const cat = await prisma.category.findFirstOrThrow();
    const skill = await prisma.skill.create({
      data: {
        slug: `phase3-ing-${Date.now()}`,
        name: "Phase 3 Ingestion Test",
        summary: "Tests pinned GitHub ingestion.",
        description: "Detailed description for Phase 3 ingestion test.",
        categoryId: cat.id,
        listingType: "EXTERNAL",
        creatorUserId: user.id,
        maintainerName: "Tester",
        canonicalSourceUrl: "https://github.com/example-org/pinned-skill",
        publicationStatus: PublicationStatus.PENDING_MODERATION,
        securityStatus: SecurityStatus.QUEUED,
      },
    });
    createdSkillIds.push(skill.id);

    const pinnedSha = "a".repeat(40);
    const version = await prisma.skillVersion.create({
      data: {
        skillId: skill.id,
        versionLabel: "1.0.0",
        sourceCommitOrRelease: pinnedSha,
        contentHash: "placeholder",
        createdByUserId: user.id,
      },
    });

    const zipBuf = await makeZip({
      "pinned-skill-aaaa/SKILL.md": "# Pinned Skill",
      "pinned-skill-aaaa/scripts/run.py": "print('hello')",
    });

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/commits/")) {
        return new Response(JSON.stringify({ sha: pinnedSha }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(new Uint8Array(zipBuf), {
        status: 200,
        headers: { "content-type": "application/zip" },
      });
    };

    const result = await ingestExternalSkillVersion(
      {
        skillId: skill.id,
        skillVersionId: version.id,
        canonicalSourceUrl: "https://github.com/example-org/pinned-skill",
        sourceCommitOrRelease: pinnedSha,
      },
      {
        lookup: async () => [{ address: "140.82.121.4", family: 4 }],
        fetchImpl: mockFetch,
      }
    );

    expect(result.pinnedRef).toBe(pinnedSha);
    expect(result.storageKey).toContain("quarantine/");
    expect(result.contentHash).toHaveLength(64);

    const queuedScan = await prisma.backgroundJob.findUnique({
      where: {
        idempotencyKey: `scan:${version.id}:${result.contentHash}`,
      },
    });
    expect(queuedScan).not.toBeNull();
  });

  it("fails closed if pinned commit SHA mismatches or SSRF redirect occurs", async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: testUserId },
    });
    const cat = await prisma.category.findFirstOrThrow();
    const skill = await prisma.skill.create({
      data: {
        slug: `phase3-mismatch-${Date.now()}`,
        name: "Phase 3 Mismatch Test",
        summary: "Tests SHA mismatch & SSRF fail-closed.",
        description: "Detailed description for mismatch test.",
        categoryId: cat.id,
        listingType: "EXTERNAL",
        creatorUserId: user.id,
        maintainerName: "Tester",
        canonicalSourceUrl: "https://github.com/example-org/mismatch",
        publicationStatus: PublicationStatus.PENDING_MODERATION,
        securityStatus: SecurityStatus.QUEUED,
      },
    });
    createdSkillIds.push(skill.id);

    const expectedSha = "b".repeat(40);
    const differentSha = "c".repeat(40);
    const version = await prisma.skillVersion.create({
      data: {
        skillId: skill.id,
        versionLabel: "1.0.0",
        sourceCommitOrRelease: expectedSha,
        contentHash: "placeholder",
        createdByUserId: user.id,
      },
    });

    await expect(
      ingestExternalSkillVersion(
        {
          skillId: skill.id,
          skillVersionId: version.id,
          canonicalSourceUrl: "https://github.com/example-org/mismatch",
          sourceCommitOrRelease: expectedSha,
        },
        {
          lookup: async () => [{ address: "140.82.121.4", family: 4 }],
          fetchImpl: async () =>
            new Response(JSON.stringify({ sha: differentSha }), { status: 200 }),
        }
      )
    ).rejects.toThrow(/mismatch/i);

    await expect(
      ingestExternalSkillVersion(
        {
          skillId: skill.id,
          skillVersionId: version.id,
          canonicalSourceUrl: "https://github.com/example-org/mismatch",
          sourceCommitOrRelease: expectedSha,
        },
        {
          lookup: async (host) =>
            host === "api.github.com"
              ? [{ address: "127.0.0.1", family: 4 }]
              : [{ address: "140.82.121.4", family: 4 }],
        }
      )
    ).rejects.toThrow(SsrfValidationError);
  });
});
