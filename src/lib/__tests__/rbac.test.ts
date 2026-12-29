import { describe, expect, it } from "vitest";
import { UserRole, UserStatus } from "@prisma/client";
import {
  assertCanManageOwnSkill,
  canReviewSecurity,
  ForbiddenError,
  requireRole,
  type AuthenticatedUser,
} from "../rbac";

const creator: AuthenticatedUser = {
  id: "user-creator",
  email: "creator@example.com",
  displayName: "Creator",
  role: UserRole.CREATOR,
  status: UserStatus.ACTIVE,
};

const otherCreator: AuthenticatedUser = {
  id: "user-other",
  email: "other@example.com",
  displayName: "Other",
  role: UserRole.CREATOR,
  status: UserStatus.ACTIVE,
};

const reviewer: AuthenticatedUser = {
  id: "user-reviewer",
  email: "sec@example.com",
  displayName: "Reviewer",
  role: UserRole.SECURITY_REVIEWER,
  status: UserStatus.ACTIVE,
};

const admin: AuthenticatedUser = {
  id: "user-admin",
  email: "admin@example.com",
  displayName: "Admin",
  role: UserRole.ADMIN,
  status: UserStatus.ACTIVE,
};

describe("RBAC permissions", () => {
  it("enforces ownership on manageOwnSkill", () => {
    expect(() =>
      assertCanManageOwnSkill(creator, { creatorUserId: creator.id })
    ).not.toThrow();

    expect(() =>
      assertCanManageOwnSkill(otherCreator, { creatorUserId: creator.id })
    ).toThrow(ForbiddenError);

    expect(() =>
      assertCanManageOwnSkill(admin, { creatorUserId: creator.id })
    ).not.toThrow();
  });

  it("prevents creators from reviewing security of their own skills", () => {
    expect(canReviewSecurity(creator, { creatorUserId: creator.id })).toBe(
      false
    );
    expect(canReviewSecurity(admin, { creatorUserId: admin.id })).toBe(false);
    expect(canReviewSecurity(reviewer, { creatorUserId: creator.id })).toBe(
      true
    );
  });

  it("rejects unauthorized roles via requireRole", () => {
    expect(() =>
      requireRole(creator, [UserRole.SECURITY_REVIEWER, UserRole.ADMIN])
    ).toThrow(ForbiddenError);
  });
});
