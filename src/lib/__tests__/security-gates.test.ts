import { describe, expect, it } from "vitest";
import { PublicationStatus, SecurityStatus } from "@prisma/client";
import {
  getPublicSecurityLabel,
  isPubliclyDiscoverable,
  isSafeCanonicalExternalUrl,
  parseJsonStringArray,
} from "../security-gates";

describe("isPubliclyDiscoverable", () => {
  it("allows PUBLISHED + SECURITY_APPROVED", () => {
    expect(
      isPubliclyDiscoverable(
        PublicationStatus.PUBLISHED,
        SecurityStatus.SECURITY_APPROVED
      )
    ).toBe(true);
  });

  it("allows PUBLISHED + REVIEWED_FALSE_POSITIVE", () => {
    expect(
      isPubliclyDiscoverable(
        PublicationStatus.PUBLISHED,
        SecurityStatus.REVIEWED_FALSE_POSITIVE
      )
    ).toBe(true);
  });

  it("blocks REVIEWED_RISK_ACCEPTED under MVP policy", () => {
    expect(
      isPubliclyDiscoverable(
        PublicationStatus.PUBLISHED,
        SecurityStatus.REVIEWED_RISK_ACCEPTED
      )
    ).toBe(false);
  });

  it("blocks flagged, incomplete, failed, and rejected security states", () => {
    const blockedSecurity = [
      SecurityStatus.NOT_SCANNED,
      SecurityStatus.QUEUED,
      SecurityStatus.SCANNING,
      SecurityStatus.SCAN_INCOMPLETE,
      SecurityStatus.SCAN_FAILED,
      SecurityStatus.FLAGGED_NEEDS_REVIEW,
      SecurityStatus.HUMAN_REVIEW_IN_PROGRESS,
      SecurityStatus.SECURITY_REJECTED,
      SecurityStatus.SUSPENDED,
      SecurityStatus.RESCAN_REQUIRED,
    ];

    for (const sec of blockedSecurity) {
      expect(isPubliclyDiscoverable(PublicationStatus.PUBLISHED, sec)).toBe(
        false
      );
    }
  });

  it("blocks non-PUBLISHED publication states even if security approved", () => {
    const blockedPub = [
      PublicationStatus.DRAFT,
      PublicationStatus.PENDING_MODERATION,
      PublicationStatus.CHANGES_REQUESTED,
      PublicationStatus.REJECTED,
      PublicationStatus.UNPUBLISHED,
      PublicationStatus.REMOVED,
    ];

    for (const pub of blockedPub) {
      expect(
        isPubliclyDiscoverable(pub, SecurityStatus.SECURITY_APPROVED)
      ).toBe(false);
    }
  });
});

describe("getPublicSecurityLabel", () => {
  it("returns exact approved label without guaranteeing safety", () => {
    const res = getPublicSecurityLabel(SecurityStatus.SECURITY_APPROVED);
    expect(res.label).toBe("Security review passed");
    expect(res.description.toLowerCase()).not.toContain("guaranteed safe");
    expect(res.description.toLowerCase()).not.toContain("100% safe");
  });

  it("maps flagged, incomplete, not scanned, and rejected states accurately", () => {
    expect(getPublicSecurityLabel(SecurityStatus.FLAGGED_NEEDS_REVIEW).label).toBe(
      "Flagged — under review"
    );
    expect(getPublicSecurityLabel(SecurityStatus.SCAN_INCOMPLETE).label).toBe(
      "Review required"
    );
    expect(getPublicSecurityLabel(SecurityStatus.NOT_SCANNED).label).toBe(
      "Not yet scanned"
    );
    expect(getPublicSecurityLabel(SecurityStatus.SECURITY_REJECTED).label).toBe(
      "Security review rejected"
    );
  });
});

describe("isSafeCanonicalExternalUrl", () => {
  it("accepts valid public HTTPS URLs", () => {
    expect(
      isSafeCanonicalExternalUrl("https://github.com/example-org/skill")
    ).toBe(true);
  });

  it("rejects non-HTTPS, script schemes, and private/localhost addresses", () => {
    const unsafe = [
      null,
      undefined,
      "",
      "http://github.com/example-org/skill",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "https://localhost/skill",
      "https://127.0.0.1/skill",
      "https://10.0.0.5/skill",
      "https://192.168.1.10/skill",
      "https://169.254.169.254/latest/meta-data",
      "https://172.16.0.1/skill",
      "https://internal.local/skill",
    ];
    for (const url of unsafe) {
      expect(isSafeCanonicalExternalUrl(url)).toBe(false);
    }
  });
});

describe("parseJsonStringArray", () => {
  it("parses valid string arrays and ignores invalid inputs", () => {
    expect(parseJsonStringArray('["a","b"]')).toEqual(["a", "b"]);
    expect(parseJsonStringArray("not-json")).toEqual([]);
    expect(parseJsonStringArray('{"a":1}')).toEqual([]);
    expect(parseJsonStringArray(null)).toEqual([]);
  });
});
