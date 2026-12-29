import { UserRole, UserStatus } from "@prisma/client";

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
}

export class UnauthorizedError extends Error {
  constructor(message = "Authentication required.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function requireRole(
  user: AuthenticatedUser,
  allowedRoles: readonly UserRole[]
): void {
  if (!allowedRoles.includes(user.role)) {
    throw new ForbiddenError();
  }
}

export function canManageOwnSkill(
  user: AuthenticatedUser,
  skill: { creatorUserId: string }
): boolean {
  return user.id === skill.creatorUserId || user.role === UserRole.ADMIN;
}

export function assertCanManageOwnSkill(
  user: AuthenticatedUser,
  skill: { creatorUserId: string }
): void {
  if (!canManageOwnSkill(user, skill)) {
    throw new ForbiddenError("You can only manage your own submissions.");
  }
}

/**
 * Enforces separation of duties: a creator can never approve their own
 * security findings or alter security status.
 */
export function canReviewSecurity(
  user: AuthenticatedUser,
  skill: { creatorUserId: string }
): boolean {
  if (user.id === skill.creatorUserId) return false;
  return (
    user.role === UserRole.SECURITY_REVIEWER || user.role === UserRole.ADMIN
  );
}
