import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../prisma";
import {
  claimNextJob,
  enqueueIdempotentJob,
  processOneJob,
} from "@/worker/queue";

const createdJobKeys: string[] = [];

describe("Background worker job queue", () => {
  afterAll(async () => {
    await prisma.backgroundJob.deleteMany({
      where: { idempotencyKey: { in: createdJobKeys } },
    });
    await prisma.$disconnect();
  });

  it("prevents duplicate job creation via idempotencyKey", async () => {
    const key = `test-idem-${Date.now()}`;
    createdJobKeys.push(key);

    const j1 = await enqueueIdempotentJob("TEST_IDEM_JOB", key, { a: 1 });
    const j2 = await enqueueIdempotentJob("TEST_IDEM_JOB", key, { a: 2 });
    expect(j1.id).toBe(j2.id);

    await prisma.backgroundJob.delete({ where: { id: j1.id } });
  });

  it("prevents concurrent workers from claiming the same job", async () => {
    const key = `test-conc-${Date.now()}`;
    createdJobKeys.push(key);
    await enqueueIdempotentJob("TEST_CONC_JOB", key, { x: 1 });

    const [c1, c2] = await Promise.all([
      claimNextJob(60_000, new Date(), ["TEST_CONC_JOB"]),
      claimNextJob(60_000, new Date(), ["TEST_CONC_JOB"]),
    ]);
    const claimedIds = [c1?.id, c2?.id].filter(Boolean);
    expect(claimedIds).toHaveLength(1);

    await prisma.backgroundJob.update({
      where: { id: claimedIds[0]! },
      data: { status: "COMPLETED", lockedUntil: null },
    });
  });

  it("reclaims expired leases from crashed workers and dead-letters after maxAttempts", async () => {
    const key = `test-crash-${Date.now()}`;
    createdJobKeys.push(key);

    const job = await prisma.backgroundJob.create({
      data: {
        jobType: "TEST_CRASH_JOB",
        idempotencyKey: key,
        payloadJson: "{}",
        status: "RUNNING",
        attempts: 1,
        maxAttempts: 2,
        lockedUntil: new Date(Date.now() - 10_000), // expired lease
      },
    });

    const processed = await processOneJob({
      baseBackoffMs: 100,
      handlers: {
        TEST_CRASH_JOB: async () => {
          throw new Error("Simulated worker failure");
        },
      },
    });

    expect(processed).toBe(true);
    const updated = await prisma.backgroundJob.findUniqueOrThrow({
      where: { id: job.id },
    });
    expect(updated.status).toBe("DEAD_LETTER");
    expect(updated.attempts).toBe(2);
    expect(updated.lastError).toContain("Simulated worker failure");
  });
});
