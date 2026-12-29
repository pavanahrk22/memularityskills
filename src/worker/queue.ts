import { prisma } from "@/lib/prisma";

export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;

export interface WorkerOptions {
  leaseDurationMs?: number;
  baseBackoffMs?: number;
  handlers: Record<string, JobHandler>;
}

/**
 * Claims at most one eligible job atomically using a DB lease so concurrent
 * workers cannot process the same job simultaneously.
 */
export async function claimNextJob(
  leaseDurationMs = 60_000,
  now = new Date(),
  jobTypes?: string[]
) {
  const candidates = await prisma.backgroundJob.findMany({
    where: {
      ...(jobTypes && jobTypes.length > 0 ? { jobType: { in: jobTypes } } : {}),
      OR: [
        { status: "PENDING", OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] },
        { status: "FAILED", lockedUntil: { lte: now } },
        // Reclaim crashed worker jobs whose lease expired
        { status: "RUNNING", lockedUntil: { lt: now } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 5,
  });

  const leaseUntil = new Date(now.getTime() + leaseDurationMs);

  for (const candidate of candidates) {
    if (candidate.attempts >= candidate.maxAttempts) {
      continue;
    }

    const claimed = await prisma.backgroundJob.updateMany({
      where: {
        id: candidate.id,
        status: candidate.status,
        lockedUntil: candidate.lockedUntil,
      },
      data: {
        status: "RUNNING",
        attempts: { increment: 1 },
        lockedUntil: leaseUntil,
      },
    });

    if (claimed.count === 1) {
      return prisma.backgroundJob.findUnique({ where: { id: candidate.id } });
    }
  }

  return null;
}

/**
 * Processes a single claimed job with fail-closed error handling,
 * exponential backoff retries, and dead-lettering when attempts are exhausted.
 */
export async function processOneJob(options: WorkerOptions): Promise<boolean> {
  const leaseMs = options.leaseDurationMs ?? 60_000;
  const baseBackoffMs = options.baseBackoffMs ?? 5_000;
  const registeredTypes = Object.keys(options.handlers);
  const job = await claimNextJob(leaseMs, new Date(), registeredTypes);
  if (!job) return false;

  const handler = options.handlers[job.jobType];
  if (!handler) {
    await prisma.backgroundJob.update({
      where: { id: job.id },
      data: {
        status: "DEAD_LETTER",
        lastError: `No handler registered for jobType "${job.jobType}".`,
        lockedUntil: null,
      },
    });
    return true;
  }

  try {
    const payload = JSON.parse(job.payloadJson) as Record<string, unknown>;
    await handler(payload);

    await prisma.backgroundJob.update({
      where: { id: job.id },
      data: {
        status: "COMPLETED",
        lastError: null,
        lockedUntil: null,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const exhausted = job.attempts >= job.maxAttempts;
    const backoffMs = baseBackoffMs * Math.pow(2, Math.max(0, job.attempts - 1));
    const nextRetryAt = new Date(Date.now() + backoffMs);

    await prisma.backgroundJob.update({
      where: { id: job.id },
      data: {
        status: exhausted ? "DEAD_LETTER" : "FAILED",
        lastError: message.slice(0, 2000),
        lockedUntil: exhausted ? null : nextRetryAt,
      },
    });
  }

  return true;
}

/**
 * Enqueues a job idempotently (no-op if idempotencyKey already exists).
 */
export async function enqueueIdempotentJob(
  jobType: string,
  idempotencyKey: string,
  payload: Record<string, unknown>
) {
  return prisma.backgroundJob.upsert({
    where: { idempotencyKey },
    update: {},
    create: {
      jobType,
      idempotencyKey,
      payloadJson: JSON.stringify(payload),
    },
  });
}
