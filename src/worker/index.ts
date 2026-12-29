import { processOneJob, type JobHandler } from "./queue";
import { ingestExternalSkillVersion } from "@/lib/external-ingestion";
import { executeSkillSpectorScan } from "@/lib/skillspector";
import { checkExternalSkillLink } from "@/lib/operations";

export const defaultWorkerHandlers: Record<string, JobHandler> = {
  FETCH_EXTERNAL_SOURCE: async (payload) => {
    await ingestExternalSkillVersion({
      skillId: String(payload.skillId),
      skillVersionId: String(payload.skillVersionId),
      canonicalSourceUrl: String(payload.canonicalSourceUrl),
      sourceCommitOrRelease: String(payload.sourceCommitOrRelease),
    });
  },
  RUN_SKILLSPECTOR_SCAN: async (payload) => {
    await executeSkillSpectorScan({
      skillId: String(payload.skillId),
      skillVersionId: String(payload.skillVersionId),
      contentHash: String(payload.contentHash),
      storageKey: String(payload.storageKey),
    });
  },
  RESCAN_SKILL_VERSION: async (payload) => {
    await executeSkillSpectorScan({
      skillId: String(payload.skillId),
      skillVersionId: String(payload.skillVersionId),
      contentHash: String(payload.contentHash),
      storageKey: String(payload.storageKey),
    });
  },
  CHECK_EXTERNAL_LINKS: async (payload) => {
    await checkExternalSkillLink(String(payload.skillId));
  },
};

async function runWorkerLoop() {
  console.log("Memularity Skills background worker started.");
  let stopping = false;

  process.on("SIGINT", () => {
    stopping = true;
  });
  process.on("SIGTERM", () => {
    stopping = true;
  });

  while (!stopping) {
    try {
      const processed = await processOneJob({
        handlers: defaultWorkerHandlers,
      });
      if (!processed) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    } catch (err) {
      console.error("Worker loop error:", err);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

if (require.main === module) {
  runWorkerLoop().catch((err) => {
    console.error("Fatal worker error:", err);
    process.exit(1);
  });
}
