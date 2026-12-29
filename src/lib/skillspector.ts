import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import {
  FindingSeverity,
  ScanCompleteness,
  SecurityStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma";
import { resolveQuarantineDir, writeScanReportArtifacts } from "./storage";
import {
  computeSkillContentHash,
  type NativeSkillFileInput,
} from "./upload-validation";
import { recordAuditLog } from "./audit";

const rawFindingSchema = z.object({
  rule_id: z.string().optional(),
  ruleId: z.string().optional(),
  id: z.string().optional(),
  severity: z.string().default("MEDIUM"),
  title: z.string().optional(),
  name: z.string().optional(),
  description: z.string().optional(),
  message: z.string().optional(),
  file_path: z.string().optional().nullable(),
  filePath: z.string().optional().nullable(),
  line_start: z.number().int().optional().nullable(),
  lineStart: z.number().int().optional().nullable(),
  line_end: z.number().int().optional().nullable(),
  lineEnd: z.number().int().optional().nullable(),
  evidence: z.string().optional().nullable(),
  confidence: z.string().optional().nullable(),
  analysis_type: z.string().optional().nullable(),
  analysisType: z.string().optional().nullable(),
});

export const skillspectorReportSchema = z.object({
  scanner_version: z.string().optional(),
  version: z.string().optional(),
  risk_score: z.number().min(0).max(100).optional().nullable(),
  recommendation: z.string().optional().nullable(),
  findings: z.array(rawFindingSchema).default([]),
});

export type ParsedSkillSpectorReport = z.infer<typeof skillspectorReportSchema>;

export interface SkillSpectorExecutionResult {
  exitCode: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
  execError?: string;
}

export type SkillSpectorRunner = (
  targetDir: string,
  config: { timeoutMs: number; enableLlm: boolean }
) => Promise<SkillSpectorExecutionResult>;

export function normalizeSeverity(raw: string): FindingSeverity {
  const upper = raw.trim().toUpperCase();
  if (upper === "CRITICAL") return FindingSeverity.CRITICAL;
  if (upper === "HIGH") return FindingSeverity.HIGH;
  if (upper === "MEDIUM") return FindingSeverity.MEDIUM;
  if (upper === "LOW") return FindingSeverity.LOW;
  return FindingSeverity.INFO;
}

/**
 * Default real NVIDIA SkillSpector CLI runner.
 * - Uses static scanning (`--no-llm`) unless explicitly enabled.
 * - Reads JSON from stdout (safe on Windows where `--output` may fail O_NOFOLLOW).
 * - Strips DB/auth secrets from child environment.
 * - Supports optional Docker sandbox wrapper via SKILLSPECTOR_SANDBOX_MODE=docker.
 */
export const runSkillSpectorCli: SkillSpectorRunner = async (
  targetDir,
  config
) => {
  const bin = process.env.SKILLSPECTOR_BIN || "skillspector";
  const sandboxMode = process.env.SKILLSPECTOR_SANDBOX_MODE || "local";

  const cliArgs = ["scan", targetDir, "--format", "json"];
  if (!config.enableLlm) {
    cliArgs.push("--no-llm");
  }

  let command = bin;
  let args = cliArgs;

  if (sandboxMode === "docker") {
    const image =
      process.env.SKILLSPECTOR_DOCKER_IMAGE || "memularity/skillspector:latest";
    command = "docker";
    args = [
      "run",
      "--rm",
      "--network=none",
      "--read-only",
      "--cap-drop=ALL",
      "--cpus=1",
      "--memory=512m",
      "--pids-limit=64",
      "--security-opt=no-new-privileges",
      "-v",
      `${targetDir}:/scan:ro`,
      image,
      "scan",
      "/scan",
      "--format",
      "json",
      ...(config.enableLlm ? [] : ["--no-llm"]),
    ];
  }

  // Minimal environment: never pass DATABASE_URL, AUTH_SECRET, or app secrets
  const safeEnv: NodeJS.ProcessEnv = {
    NODE_ENV: process.env.NODE_ENV,
    PATH: process.env.PATH,
    SYSTEMROOT: process.env.SYSTEMROOT,
    TEMP: process.env.TEMP,
    TMP: process.env.TMP,
    HOME: process.env.HOME,
  };

  return new Promise<SkillSpectorExecutionResult>((resolve) => {
    const MAX_OUTPUT = 10 * 1024 * 1024;
    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const child = spawn(command, args, {
      shell: false,
      windowsHide: true,
      env: safeEnv,
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, config.timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT) {
        stdout += chunk.toString("utf8");
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT) {
        stderr += chunk.toString("utf8");
      }
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        exitCode: null,
        timedOut,
        stdout,
        stderr,
        execError: err.message,
      });
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: code,
        timedOut,
        stdout,
        stderr,
      });
    });
  });
};

async function readQuarantineFilesForHash(
  baseDir: string
): Promise<NativeSkillFileInput[]> {
  const files: NativeSkillFileInput[] = [];

  async function walk(dir: string, prefix: string) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) {
        throw new Error(`Symlink detected in quarantine: ${entry.name}`);
      }
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full, rel);
      } else if (entry.isFile()) {
        const content = await fs.readFile(full, "utf8");
        files.push({ relativePath: rel, content });
      }
    }
  }

  await walk(baseDir, "");
  return files;
}

export function interpretSkillSpectorResult(exec: SkillSpectorExecutionResult): {
  completeness: ScanCompleteness;
  report: ParsedSkillSpectorReport | null;
  errorSummary: string | null;
} {
  if (exec.timedOut) {
    return {
      completeness: ScanCompleteness.INCOMPLETE,
      report: null,
      errorSummary: "SkillSpector scan timed out.",
    };
  }

  if (exec.execError) {
    return {
      completeness: ScanCompleteness.FAILED,
      report: null,
      errorSummary: `SkillSpector execution error: ${exec.execError}`,
    };
  }

  if (exec.exitCode !== 0 && exec.exitCode !== 1) {
    return {
      completeness: ScanCompleteness.FAILED,
      report: null,
      errorSummary: `SkillSpector exited with error code ${exec.exitCode ?? "null"}: ${exec.stderr.slice(0, 500)}`,
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(exec.stdout);
  } catch {
    return {
      completeness: ScanCompleteness.INCOMPLETE,
      report: null,
      errorSummary: "SkillSpector stdout did not contain valid JSON.",
    };
  }

  const validated = skillspectorReportSchema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      completeness: ScanCompleteness.INCOMPLETE,
      report: null,
      errorSummary: "SkillSpector JSON output failed schema validation.",
    };
  }

  return {
    completeness: ScanCompleteness.COMPLETE,
    report: validated.data,
    errorSummary: null,
  };
}

/**
 * Executes a SkillSpector scan for a specific SkillVersion and contentHash.
 * Fails closed on any hash mismatch, timeout, execution error, or malformed output.
 */
export async function executeSkillSpectorScan(
  payload: {
    skillId: string;
    skillVersionId: string;
    contentHash: string;
    storageKey: string;
  },
  runner?: SkillSpectorRunner
) {
  if (process.env.NODE_ENV === "production" && runner) {
    throw new Error(
      "Custom/test-double SkillSpector runners are forbidden in production."
    );
  }

  const activeRunner = runner ?? runSkillSpectorCli;
  const enableLlm = process.env.SKILLSPECTOR_ENABLE_LLM === "true";
  const timeoutMs = Number.parseInt(
    process.env.SKILLSPECTOR_TIMEOUT_MS || "60000",
    10
  );

  const version = await prisma.skillVersion.findUnique({
    where: { id: payload.skillVersionId },
    include: { skill: true },
  });

  if (!version || version.skillId !== payload.skillId) {
    throw new Error("Target SkillVersion not found.");
  }

  // Verify contentHash matches DB version record
  if (version.contentHash !== payload.contentHash) {
    await prisma.skill.update({
      where: { id: payload.skillId },
      data: { securityStatus: SecurityStatus.SCAN_FAILED },
    });
    await recordAuditLog({
      actorUserId: null,
      action: "SCAN_BLOCKED_HASH_MISMATCH",
      targetType: "SkillVersion",
      targetId: version.id,
      versionHash: version.contentHash,
      afterState: { expected: version.contentHash, got: payload.contentHash },
    });
    throw new Error("Content hash mismatch before scan.");
  }

  const quarantineDir = resolveQuarantineDir(payload.storageKey);
  const diskFiles = await readQuarantineFilesForHash(quarantineDir);
  const actualHash = computeSkillContentHash(diskFiles);

  if (actualHash !== version.contentHash) {
    await prisma.skill.update({
      where: { id: payload.skillId },
      data: { securityStatus: SecurityStatus.SCAN_FAILED },
    });
    await recordAuditLog({
      actorUserId: null,
      action: "SCAN_BLOCKED_SNAPSHOT_TAMPERED",
      targetType: "SkillVersion",
      targetId: version.id,
      versionHash: version.contentHash,
      afterState: { expected: version.contentHash, actual: actualHash },
    });
    throw new Error("Quarantine snapshot hash mismatch.");
  }

  await prisma.skill.update({
    where: { id: payload.skillId },
    data: { securityStatus: SecurityStatus.SCANNING },
  });

  const scan = await prisma.securityScan.create({
    data: {
      skillVersionId: version.id,
      scannerName: "NVIDIA SkillSpector",
      scanConfiguration: enableLlm ? "--format json" : "--format json --no-llm",
      scanCompleteness: ScanCompleteness.INCOMPLETE,
    },
  });

  const execResult = await activeRunner(quarantineDir, {
    timeoutMs,
    enableLlm,
  });
  const interpreted = interpretSkillSpectorResult(execResult);

  const artifacts = await writeScanReportArtifacts(
    scan.id,
    execResult.stdout || "{}",
    execResult.stdout,
    execResult.stderr
  );

  await prisma.securityScan.update({
    where: { id: scan.id },
    data: {
      completedAt: new Date(),
      exitCode: execResult.exitCode,
      scanCompleteness: interpreted.completeness,
      scannerVersion:
        interpreted.report?.scanner_version ??
        interpreted.report?.version ??
        null,
      riskScore:
        interpreted.report?.risk_score != null
          ? Math.round(interpreted.report.risk_score)
          : null,
      recommendation: interpreted.report?.recommendation ?? null,
      rawReportStorageKey: artifacts.storageKey,
      reportHash: artifacts.reportHash,
      errorSummary: interpreted.errorSummary,
    },
  });

  if (interpreted.completeness !== ScanCompleteness.COMPLETE || !interpreted.report) {
    const nextStatus =
      interpreted.completeness === ScanCompleteness.INCOMPLETE
        ? SecurityStatus.SCAN_INCOMPLETE
        : SecurityStatus.SCAN_FAILED;

    await prisma.skill.update({
      where: { id: payload.skillId },
      data: { securityStatus: nextStatus },
    });

    await recordAuditLog({
      actorUserId: null,
      action: "SKILLSPECTOR_SCAN_FAILED",
      targetType: "SecurityScan",
      targetId: scan.id,
      versionHash: version.contentHash,
      afterState: {
        completeness: interpreted.completeness,
        errorSummary: interpreted.errorSummary,
      },
    });

    return { scanId: scan.id, securityStatus: nextStatus, findingCount: 0 };
  }

  // Persist every finding immutably in SecurityFinding
  for (const f of interpreted.report.findings) {
    await prisma.securityFinding.create({
      data: {
        securityScanId: scan.id,
        ruleId: f.rule_id ?? f.ruleId ?? f.id ?? "UNKNOWN_RULE",
        severity: normalizeSeverity(f.severity),
        title: f.title ?? f.name ?? "Security finding",
        description: f.description ?? f.message ?? "No description provided.",
        filePath: f.file_path ?? f.filePath ?? null,
        lineStart: f.line_start ?? f.lineStart ?? null,
        lineEnd: f.line_end ?? f.lineEnd ?? null,
        evidence: f.evidence ?? null,
        confidence: f.confidence ?? null,
        analysisType: f.analysis_type ?? f.analysisType ?? null,
      },
    });
  }

  const findingCount = interpreted.report.findings.length;
  const hasSeriousFinding = interpreted.report.findings.some((f) => {
    const sev = normalizeSeverity(f.severity);
    return (
      sev === FindingSeverity.CRITICAL || sev === FindingSeverity.HIGH
    );
  });

  const wasPreviouslyApproved =
    version.skill.publicationStatus === "PUBLISHED" ||
    version.skill.securityStatus === SecurityStatus.SECURITY_APPROVED ||
    version.skill.securityStatus === SecurityStatus.REVIEWED_FALSE_POSITIVE;

  const wasSuspendedOrRejected =
    version.skill.securityStatus === SecurityStatus.SUSPENDED ||
    version.skill.securityStatus === SecurityStatus.SECURITY_REJECTED;

  let nextSecurityStatus: SecurityStatus;
  if (findingCount === 0 && execResult.exitCode === 0) {
    // Rescanning a suspended or rejected skill must NEVER auto-restore approval
    nextSecurityStatus = wasSuspendedOrRejected
      ? SecurityStatus.HUMAN_REVIEW_IN_PROGRESS
      : SecurityStatus.SECURITY_APPROVED;
  } else if (wasPreviouslyApproved && hasSeriousFinding) {
    // Hard policy: immediately suspend previously approved skills on new serious findings
    nextSecurityStatus = SecurityStatus.SUSPENDED;
  } else if (wasSuspendedOrRejected) {
    nextSecurityStatus = SecurityStatus.SUSPENDED;
  } else {
    nextSecurityStatus = SecurityStatus.FLAGGED_NEEDS_REVIEW;
  }

  await prisma.skill.update({
    where: { id: payload.skillId },
    data: { securityStatus: nextSecurityStatus },
  });

  if (nextSecurityStatus === SecurityStatus.SUSPENDED) {
    await recordAuditLog({
      actorUserId: null,
      action: "SKILL_AUTO_SUSPENDED_SERIOUS_FINDING",
      targetType: "Skill",
      targetId: payload.skillId,
      versionHash: version.contentHash,
      beforeState: {
        publicationStatus: version.skill.publicationStatus,
        securityStatus: version.skill.securityStatus,
      },
      afterState: {
        securityStatus: SecurityStatus.SUSPENDED,
        scanId: scan.id,
        findingCount,
      },
    });
  }

  await recordAuditLog({
    actorUserId: null,
    action: "SKILLSPECTOR_SCAN_COMPLETED",
    targetType: "SecurityScan",
    targetId: scan.id,
    versionHash: version.contentHash,
    afterState: {
      completeness: interpreted.completeness,
      findingCount,
      securityStatus: nextSecurityStatus,
    },
  });

  return { scanId: scan.id, securityStatus: nextSecurityStatus, findingCount };
}
