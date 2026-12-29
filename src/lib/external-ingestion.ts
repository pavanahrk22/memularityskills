import JSZip from "jszip";
import { SecurityStatus } from "@prisma/client";
import { prisma } from "./prisma";
import {
  safeFetchExternal,
  type DnsLookupFn,
} from "./ssrf";
import {
  computeSkillContentHash,
  MAX_NATIVE_FILE_COUNT,
  MAX_NATIVE_FILE_SIZE_BYTES,
  MAX_NATIVE_TOTAL_SIZE_BYTES,
  UploadValidationError,
  validateNativeSkillFiles,
  type NativeSkillFileInput,
} from "./upload-validation";
import { writeQuarantineVersionFiles } from "./storage";
import { recordAuditLog } from "./audit";
import { enqueueIdempotentJob } from "@/worker/queue";

const MAX_ARCHIVE_BYTES = 5 * 1024 * 1024; // 5 MB compressed archive cap
const MUTABLE_BRANCH_NAMES = new Set(["main", "master", "head", "develop", "dev"]);
const SHA40_REGEX = /^[a-f0-9]{40}$/i;

export class ExternalIngestionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExternalIngestionError";
  }
}

export interface ParsedGitHubSource {
  owner: string;
  repo: string;
}

export function parseGitHubRepoUrl(rawUrl: string): ParsedGitHubSource | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== "github.com") {
      return null;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, "");
    if (!/^[a-zA-Z0-9_.-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(repo)) {
      return null;
    }
    return { owner, repo };
  } catch {
    return null;
  }
}

/**
 * Safely inspects and extracts a ZIP archive buffer into validated inert files.
 * Enforces file count, per-file size, total uncompressed size, symlink rejection,
 * and path-traversal rejection.
 */
export async function extractSafeZipBuffer(
  buffer: Buffer,
  options: { stripSingleRootDir?: boolean } = {}
): Promise<NativeSkillFileInput[]> {
  if (buffer.byteLength > MAX_ARCHIVE_BYTES) {
    throw new ExternalIngestionError("Archive exceeds maximum compressed size.");
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new ExternalIngestionError("Invalid or corrupted ZIP archive.");
  }

  const fileEntries: { rawPath: string; entry: JSZip.JSZipObject }[] = [];
  for (const [rawPath, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;

    // Reject POSIX symlinks (S_IFLNK = 0o120000)
    const unixPerm = (entry as unknown as { unixPermissions?: number }).unixPermissions;
    if (typeof unixPerm === "number" && (unixPerm & 0o170000) === 0o120000) {
      throw new ExternalIngestionError(`Symlink entry rejected: ${rawPath}`);
    }

    fileEntries.push({ rawPath, entry });
  }

  if (fileEntries.length === 0) {
    throw new ExternalIngestionError("Archive contains no files.");
  }

  if (fileEntries.length > MAX_NATIVE_FILE_COUNT) {
    throw new ExternalIngestionError(
      `Archive contains too many files (${fileEntries.length} > ${MAX_NATIVE_FILE_COUNT}).`
    );
  }

  // Optionally strip single top-level directory (e.g. GitHub's repo-<sha>/)
  let prefixToStrip = "";
  if (options.stripSingleRootDir) {
    const firstSegments = new Set(
      fileEntries.map((f) => f.rawPath.replace(/\\/g, "/").split("/")[0])
    );
    if (firstSegments.size === 1) {
      const onlyRoot = Array.from(firstSegments)[0];
      if (onlyRoot && fileEntries.every((f) => f.rawPath.includes("/"))) {
        prefixToStrip = `${onlyRoot}/`;
      }
    }
  }

  const extracted: NativeSkillFileInput[] = [];
  let totalUncompressed = 0;

  for (const { rawPath, entry } of fileEntries) {
    const normalizedRaw = rawPath.replace(/\\/g, "/");
    if (normalizedRaw.includes("..") || normalizedRaw.startsWith("/")) {
      throw new ExternalIngestionError(`Unsafe archive path rejected: ${rawPath}`);
    }

    const relativePath =
      prefixToStrip && normalizedRaw.startsWith(prefixToStrip)
        ? normalizedRaw.slice(prefixToStrip.length)
        : normalizedRaw;

    const bytes = await entry.async("nodebuffer");
    if (bytes.byteLength > MAX_NATIVE_FILE_SIZE_BYTES) {
      throw new ExternalIngestionError(
        `Archive file ${relativePath} exceeds size limit.`
      );
    }

    totalUncompressed += bytes.byteLength;
    if (totalUncompressed > MAX_NATIVE_TOTAL_SIZE_BYTES) {
      throw new ExternalIngestionError(
        "Archive uncompressed content exceeds total size limit (zip-bomb guard)."
      );
    }

    extracted.push({
      relativePath,
      content: bytes.toString("utf8"),
    });
  }

  try {
    return validateNativeSkillFiles(extracted);
  } catch (err) {
    if (err instanceof UploadValidationError) {
      throw new ExternalIngestionError(err.message);
    }
    throw err;
  }
}

export interface ExternalIngestionDeps {
  lookup?: DnsLookupFn;
  fetchImpl?: typeof fetch;
}

/**
 * Ingests an external skill version into quarantine storage, pinning an exact
 * immutable commit SHA (never relying on a mutable branch as the final scanned artifact).
 */
export async function ingestExternalSkillVersion(
  payload: {
    skillId: string;
    skillVersionId: string;
    canonicalSourceUrl: string;
    sourceCommitOrRelease: string;
  },
  deps: ExternalIngestionDeps = {}
): Promise<{ pinnedRef: string; contentHash: string; storageKey: string }> {
  const { skillId, skillVersionId, canonicalSourceUrl, sourceCommitOrRelease } =
    payload;

  const version = await prisma.skillVersion.findUnique({
    where: { id: skillVersionId },
    include: { skill: true },
  });

  if (!version || version.skillId !== skillId) {
    throw new ExternalIngestionError("Target SkillVersion not found.");
  }

  const gh = parseGitHubRepoUrl(canonicalSourceUrl);
  let files: NativeSkillFileInput[];
  let pinnedRef = sourceCommitOrRelease.trim();

  try {
    if (gh) {
      // Resolve exact commit SHA via GitHub API using SSRF-safe fetch
      const commitApiUrl = `https://api.github.com/repos/${gh.owner}/${gh.repo}/commits/${encodeURIComponent(pinnedRef)}`;
      const commitRes = await safeFetchExternal(commitApiUrl, {
        lookup: deps.lookup,
        fetchImpl: deps.fetchImpl,
        maxBytes: 512 * 1024,
      });

      if (commitRes.status !== 200) {
        throw new ExternalIngestionError(
          `Failed to resolve GitHub ref "${pinnedRef}" (HTTP ${commitRes.status}).`
        );
      }

      const commitJson = JSON.parse(commitRes.body.toString("utf8")) as {
        sha?: string;
      };
      const resolvedSha = commitJson.sha?.trim();
      if (!resolvedSha || !SHA40_REGEX.test(resolvedSha)) {
        throw new ExternalIngestionError(
          "GitHub API did not return a valid 40-character commit SHA."
        );
      }

      // If caller specified a 40-char SHA, it must match exactly
      if (
        SHA40_REGEX.test(pinnedRef) &&
        pinnedRef.toLowerCase() !== resolvedSha.toLowerCase()
      ) {
        throw new ExternalIngestionError(
          "Pinned commit SHA mismatch between submission and resolved target."
        );
      }

      // If caller passed a mutable branch name, pin to the resolved SHA;
      // fail closed if another branch ref was expected
      if (MUTABLE_BRANCH_NAMES.has(pinnedRef.toLowerCase())) {
        // Record exact pinned SHA so we never scan a mutable branch
        pinnedRef = resolvedSha;
      } else {
        pinnedRef = resolvedSha;
      }

      const zipUrl = `https://codeload.github.com/${gh.owner}/${gh.repo}/zip/${pinnedRef}`;
      const zipRes = await safeFetchExternal(zipUrl, {
        lookup: deps.lookup,
        fetchImpl: deps.fetchImpl,
        maxBytes: MAX_ARCHIVE_BYTES,
      });

      if (zipRes.status !== 200) {
        throw new ExternalIngestionError(
          `Failed to download pinned GitHub archive (HTTP ${zipRes.status}).`
        );
      }

      files = await extractSafeZipBuffer(zipRes.body, {
        stripSingleRootDir: true,
      });
    } else {
      // Direct HTTPS source URL (.zip or SKILL.md)
      const res = await safeFetchExternal(canonicalSourceUrl, {
        lookup: deps.lookup,
        fetchImpl: deps.fetchImpl,
        maxBytes: MAX_ARCHIVE_BYTES,
      });

      if (res.status !== 200) {
        throw new ExternalIngestionError(
          `Failed to fetch external source (HTTP ${res.status}).`
        );
      }

      const isZip =
        canonicalSourceUrl.toLowerCase().endsWith(".zip") ||
        (res.contentType ?? "").toLowerCase().includes("zip");

      if (isZip) {
        files = await extractSafeZipBuffer(res.body, {
          stripSingleRootDir: false,
        });
      } else {
        files = validateNativeSkillFiles([
          {
            relativePath: "SKILL.md",
            content: res.body.toString("utf8"),
          },
        ]);
      }
    }

    const contentHash = computeSkillContentHash(files);
    const storageKey = await writeQuarantineVersionFiles(
      skillId,
      skillVersionId,
      files
    );

    await prisma.skillVersion.update({
      where: { id: skillVersionId },
      data: {
        sourceCommitOrRelease: pinnedRef,
        contentHash,
        snapshotStorageKey: storageKey,
        manifestPath: "SKILL.md",
      },
    });

    await enqueueIdempotentJob(
      "RUN_SKILLSPECTOR_SCAN",
      `scan:${skillVersionId}:${contentHash}`,
      {
        skillId,
        skillVersionId,
        contentHash,
        storageKey,
      }
    );

    await recordAuditLog({
      actorUserId: null,
      action: "EXTERNAL_SOURCE_INGESTED",
      targetType: "SkillVersion",
      targetId: skillVersionId,
      versionHash: contentHash,
      afterState: {
        pinnedRef,
        storageKey,
        fileCount: files.length,
      },
    });

    return { pinnedRef, contentHash, storageKey };
  } catch (err) {
    // Fail closed: mark skill SCAN_FAILED on ingestion error
    await prisma.skill.update({
      where: { id: skillId },
      data: { securityStatus: SecurityStatus.SCAN_FAILED },
    });

    await recordAuditLog({
      actorUserId: null,
      action: "EXTERNAL_SOURCE_INGESTION_FAILED",
      targetType: "SkillVersion",
      targetId: skillVersionId,
      afterState: {
        error: err instanceof Error ? err.message : String(err),
      },
    });

    throw err;
  }
}
