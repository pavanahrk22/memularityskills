import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { NativeSkillFileInput } from "./upload-validation";

export function getStorageRoot(): string {
  const configured = process.env.STORAGE_ROOT || "./.data/storage";
  const resolved = path.resolve(process.cwd(), configured);
  const publicDir = path.resolve(process.cwd(), "public");
  if (resolved === publicDir || resolved.startsWith(publicDir + path.sep)) {
    throw new Error("STORAGE_ROOT must never be inside public/");
  }
  return resolved;
}

export function resolveConfinedPath(root: string, ...segments: string[]): string {
  const target = path.resolve(root, ...segments);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error("Storage path escape attempt blocked.");
  }
  return target;
}

export function resolveQuarantineDir(storageKey: string): string {
  const root = getStorageRoot();
  return resolveConfinedPath(root, ...storageKey.split("/"));
}

/**
 * Stores submitted or ingested skill files in quarantine storage outside public/.
 * Files are stored inertly and never executed.
 */
export async function writeQuarantineVersionFiles(
  skillId: string,
  versionId: string,
  files: NativeSkillFileInput[]
): Promise<string> {
  const root = getStorageRoot();
  const storageKey = path.posix.join("quarantine", skillId, versionId);
  const versionDir = resolveConfinedPath(root, "quarantine", skillId, versionId);

  await fs.mkdir(versionDir, { recursive: true });

  for (const file of files) {
    const destPath = resolveConfinedPath(versionDir, ...file.relativePath.split("/"));
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.writeFile(destPath, file.content, { encoding: "utf8", mode: 0o600 });
  }

  return storageKey;
}

export async function listQuarantineFiles(storageKey: string): Promise<string[]> {
  const baseDir = resolveQuarantineDir(storageKey);
  const results: string[] = [];

  async function walk(dir: string, prefix: string) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(path.join(dir, entry.name), rel);
      } else if (entry.isFile()) {
        results.push(rel);
      }
    }
  }

  try {
    await walk(baseDir, "");
  } catch {
    return [];
  }
  return results.sort();
}

/**
 * Stores immutable raw SkillSpector report JSON and stdout/stderr logs outside public/.
 */
export async function writeScanReportArtifacts(
  scanId: string,
  rawJson: string,
  stdout: string,
  stderr: string
): Promise<{ storageKey: string; reportHash: string }> {
  const root = getStorageRoot();
  const storageKey = path.posix.join("reports", scanId);
  const reportDir = resolveConfinedPath(root, "reports", scanId);

  await fs.mkdir(reportDir, { recursive: true });
  await fs.writeFile(
    resolveConfinedPath(reportDir, "report.json"),
    rawJson,
    { encoding: "utf8", mode: 0o444 }
  );
  await fs.writeFile(
    resolveConfinedPath(reportDir, "stdout.log"),
    stdout,
    { encoding: "utf8", mode: 0o444 }
  );
  await fs.writeFile(
    resolveConfinedPath(reportDir, "stderr.log"),
    stderr,
    { encoding: "utf8", mode: 0o444 }
  );

  const reportHash = crypto
    .createHash("sha256")
    .update(rawJson, "utf8")
    .digest("hex");

  return { storageKey, reportHash };
}
