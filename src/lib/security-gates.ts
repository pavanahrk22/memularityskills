import { PublicationStatus, SecurityStatus } from "@prisma/client";

/**
 * Security statuses eligible for public discovery in the normal catalogue.
 * Per MVP policy:
 * - No APPROVE_WITH_DISCLOSED_RISK
 * - Only skills with a complete scan and either zero findings (SECURITY_APPROVED)
 *   or all findings reviewed & confirmed false positives (REVIEWED_FALSE_POSITIVE)
 *   may appear in the public catalogue.
 */
export const PUBLIC_ELIGIBLE_SECURITY_STATUSES: readonly SecurityStatus[] = [
  SecurityStatus.SECURITY_APPROVED,
  SecurityStatus.REVIEWED_FALSE_POSITIVE,
] as const;

export function isPubliclyDiscoverable(
  publicationStatus: PublicationStatus,
  securityStatus: SecurityStatus
): boolean {
  return (
    publicationStatus === PublicationStatus.PUBLISHED &&
    PUBLIC_ELIGIBLE_SECURITY_STATUSES.includes(securityStatus)
  );
}

export interface PublicSecurityLabel {
  label: string;
  description: string;
  tone: "approved" | "warning" | "pending" | "rejected";
}

/**
 * Maps internal SecurityStatus to honest, non-guaranteeing public wording.
 * Never claims a skill is "100% safe" or "guaranteed safe".
 */
export function getPublicSecurityLabel(
  status: SecurityStatus
): PublicSecurityLabel {
  switch (status) {
    case SecurityStatus.SECURITY_APPROVED:
      return {
        label: "Security review passed",
        description:
          "Completed static SkillSpector scan with no unresolved findings. Scanning identifies potential risks and does not guarantee safety.",
        tone: "approved",
      };
    case SecurityStatus.REVIEWED_FALSE_POSITIVE:
      return {
        label: "Security review passed",
        description:
          "Completed SkillSpector scan; flagged findings were assessed by human reviewers and documented as false positives for this exact version.",
        tone: "approved",
      };
    case SecurityStatus.FLAGGED_NEEDS_REVIEW:
    case SecurityStatus.HUMAN_REVIEW_IN_PROGRESS:
      return {
        label: "Flagged — under review",
        description:
          "SkillSpector findings are awaiting human security assessment.",
        tone: "warning",
      };
    case SecurityStatus.SCAN_INCOMPLETE:
    case SecurityStatus.SCAN_FAILED:
    case SecurityStatus.RESCAN_REQUIRED:
    case SecurityStatus.SUSPENDED:
      return {
        label: "Review required",
        description:
          "Scan incomplete, failed, or requires re-evaluation before this version can be listed as reviewed.",
        tone: "warning",
      };
    case SecurityStatus.SECURITY_REJECTED:
      return {
        label: "Security review rejected",
        description: "This version did not pass security review.",
        tone: "rejected",
      };
    case SecurityStatus.NOT_SCANNED:
    case SecurityStatus.QUEUED:
    case SecurityStatus.SCANNING:
    default:
      return {
        label: "Not yet scanned",
        description: "No completed SkillSpector scan is recorded for this version.",
        tone: "pending",
      };
  }
}

/**
 * Validates that a canonical external URL is a safe HTTPS URL (or HTTP only when explicitly
 * not blocked? PRD 8.2: "Support HTTPS only unless a documented exception is approved").
 * Prevents open redirects, javascript:/data: schemes, and localhost/private IP literals.
 */
export function isSafeCanonicalExternalUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") {
      return false;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^169\.254\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
    return [];
  } catch {
    return [];
  }
}
