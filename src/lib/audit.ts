import { prisma } from "./prisma";

export interface AuditLogInput {
  actorUserId?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  versionHash?: string | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

export async function recordAuditLog(input: AuditLogInput) {
  return prisma.auditLog.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      versionHash: input.versionHash ?? null,
      beforeState: input.beforeState ? JSON.stringify(input.beforeState) : null,
      afterState: input.afterState ? JSON.stringify(input.afterState) : null,
    },
  });
}
