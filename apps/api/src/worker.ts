import dotenv from "dotenv";
import { logger } from "./lib/logger";
import { checkRedisHealth, popBackgroundJob } from "./lib/redis";

dotenv.config();

const POLL_INTERVAL_MS = Number(process.env.WORKER_POLL_MS || 5000);
let running = true;

async function processNextJob(): Promise<void> {
  const job = await popBackgroundJob();
  if (!job) return;

  logger.info("worker_job_started", {
    jobId: job.id,
    type: job.type,
    idempotencyKey: job.idempotencyKey,
  });

  // Idempotent, retry-safe sandbox handlers
  switch (job.type) {
    case "bank_export":
      logger.info("worker_bank_export_completed", {
        jobId: job.id,
        mode: "SANDBOX_MOCK",
        period: job.payload.periodLabel,
      });
      break;
    case "leave_accrual_sync":
      logger.info("worker_leave_accrual_synced", { jobId: job.id });
      break;
    case "ai_reindex":
      logger.info("worker_ai_reindex_completed", { jobId: job.id });
      break;
  }
}

async function startWorker() {
  const redisStatus = await checkRedisHealth();
  logger.info("worker_started", {
    redisMode: redisStatus.mode,
    pollIntervalMs: POLL_INTERVAL_MS,
  });

  while (running) {
    try {
      await processNextJob();
    } catch (err) {
      logger.error("worker_loop_error", {
        message: err instanceof Error ? err.message : "unknown_error",
      });
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

function shutdown(signal: string) {
  logger.info("worker_shutdown", { signal });
  running = false;
  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

startWorker().catch((err) => {
  logger.error("worker_fatal", {
    message: err instanceof Error ? err.message : "startup_failed",
  });
  process.exit(1);
});
