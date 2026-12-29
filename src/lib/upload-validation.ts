import crypto from "node:crypto";
import path from "node:path";

export const ALLOWED_NATIVE_EXTENSIONS = new Set([
  ".md",
  ".txt",
  ".json",
  ".yaml",
  ".yml",
  ".py",
  ".js",
  ".ts",
  ".sh",
  ".bash",
]);

export const MAX_NATIVE_FILE_SIZE_BYTES = 512 * 1024; // 512 KB per file
export const MAX_NATIVE_TOTAL_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB total
export const MAX_NATIVE_FILE_COUNT = 25;

export interface NativeSkillFileInput {
  relativePath: string;
  content: string;
}

export class UploadValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadValidationError";
  }
}

/**
 * Normalizes and validates a relative file path inside a native skill package.
 * Rejects traversal, absolute paths, drive letters, hidden dot-segments, and disallowed extensions.
 */
export function normalizeAndValidateSkillFilePath(rawPath: string): string {
  if (!rawPath || typeof rawPath !== "string") {
    throw new UploadValidationError("File path is required.");
  }
  if (rawPath.includes("\0")) {
    throw new UploadValidationError("File path contains null bytes.");
  }

  const normalized = rawPath.replace(/\\/g, "/").trim();

  if (
    normalized.startsWith("/") ||
    /^[a-zA-Z]:/.test(normalized) ||
    normalized.includes("//")
  ) {
    throw new UploadValidationError(`Absolute or invalid path rejected: ${rawPath}`);
  }

  const segments = normalized.split("/");
  if (segments.some((s) => !s || s === "." || s === ".." || s.startsWith("."))) {
    throw new UploadValidationError(
      `Path traversal or hidden segment rejected: ${rawPath}`
    );
  }

  const ext = path.posix.extname(normalized).toLowerCase();
  if (!ALLOWED_NATIVE_EXTENSIONS.has(ext)) {
    throw new UploadValidationError(
      `Unsupported file extension "${ext || "(none)"}" for ${normalized}. Allowed: SKILL.md, .md, .txt, .json, .yaml, .yml, .py, .js, .ts, .sh, .bash`
    );
  }

  return normalized;
}

/**
 * Validates an entire native skill submission file set:
 * - File count and size limits
 * - Path safety & allowed extensions
 * - Inert text check (no null bytes)
 * - Mandatory SKILL.md at root
 */
export function validateNativeSkillFiles(
  files: NativeSkillFileInput[]
): NativeSkillFileInput[] {
  if (!Array.isArray(files) || files.length === 0) {
    throw new UploadValidationError("At least SKILL.md is required.");
  }

  if (files.length > MAX_NATIVE_FILE_COUNT) {
    throw new UploadValidationError(
      `Too many files (${files.length}). Maximum is ${MAX_NATIVE_FILE_COUNT}.`
    );
  }

  const seenPaths = new Set<string>();
  const validated: NativeSkillFileInput[] = [];
  let totalBytes = 0;

  for (const file of files) {
    const cleanPath = normalizeAndValidateSkillFilePath(file.relativePath);
    if (seenPaths.has(cleanPath)) {
      throw new UploadValidationError(`Duplicate file path: ${cleanPath}`);
    }
    seenPaths.add(cleanPath);

    if (typeof file.content !== "string") {
      throw new UploadValidationError(`File content must be UTF-8 text: ${cleanPath}`);
    }
    if (file.content.includes("\0")) {
      throw new UploadValidationError(
        `Binary or null-byte content rejected in ${cleanPath}`
      );
    }

    const byteLength = Buffer.byteLength(file.content, "utf8");
    if (byteLength > MAX_NATIVE_FILE_SIZE_BYTES) {
      throw new UploadValidationError(
        `File ${cleanPath} exceeds maximum size of ${MAX_NATIVE_FILE_SIZE_BYTES / 1024} KB.`
      );
    }

    totalBytes += byteLength;
    if (totalBytes > MAX_NATIVE_TOTAL_SIZE_BYTES) {
      throw new UploadValidationError(
        `Total submission size exceeds maximum of ${MAX_NATIVE_TOTAL_SIZE_BYTES / (1024 * 1024)} MB.`
      );
    }

    validated.push({
      relativePath: cleanPath,
      content: file.content,
    });
  }

  if (!seenPaths.has("SKILL.md")) {
    throw new UploadValidationError("A root SKILL.md file is required.");
  }

  return validated.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

/**
 * Computes a deterministic SHA-256 content hash over sorted (path, fileHash) pairs.
 */
export function computeSkillContentHash(files: NativeSkillFileInput[]): string {
  const sorted = [...files].sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
  const hash = crypto.createHash("sha256");
  for (const file of sorted) {
    const fileHash = crypto
      .createHash("sha256")
      .update(file.content, "utf8")
      .digest("hex");
    hash.update(`${file.relativePath}:${fileHash}\n`);
  }
  return hash.digest("hex");
}
