import net from "net";
import { logger } from "./logger";

export interface BackgroundJob {
  id: string;
  type: "bank_export" | "leave_accrual_sync" | "ai_reindex";
  payload: Record<string, unknown>;
  idempotencyKey: string;
  attempts: number;
  createdAt: string;
}

const memoryQueue: BackgroundJob[] = [];
const processedJobKeys = new Set<string>();
const revokedTokens = new Set<string>();

function parseRedisUrl(): { host: string; port: number } | null {
  const raw = process.env.REDIS_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return {
      host: url.hostname || "localhost",
      port: Number(url.port || 6379),
    };
  } catch {
    return null;
  }
}

function sendRespCommand(
  host: string,
  port: number,
  args: string[],
  timeoutMs = 1500
): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let response = "";
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("Redis command timeout"));
    }, timeoutMs);

    const payload =
      `*${args.length}\r\n` +
      args.map((a) => `$${Buffer.byteLength(a)}\r\n${a}\r\n`).join("");

    socket.on("connect", () => {
      socket.write(payload);
    });
    socket.on("data", (chunk) => {
      response += chunk.toString("utf8");
      if (response.endsWith("\r\n")) {
        clearTimeout(timer);
        socket.end();
        resolve(response.trim());
      }
    });
    socket.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export async function checkRedisHealth(): Promise<{
  connected: boolean;
  mode: "redis" | "in-memory-fallback";
}> {
  const target = parseRedisUrl();
  if (!target) {
    return { connected: false, mode: "in-memory-fallback" };
  }
  try {
    const pong = await sendRespCommand(target.host, target.port, ["PING"]);
    return { connected: pong.includes("PONG"), mode: "redis" };
  } catch {
    return { connected: false, mode: "in-memory-fallback" };
  }
}

export async function revokeTokenInCache(token: string, ttlSeconds = 604800): Promise<void> {
  revokedTokens.add(token);
  const target = parseRedisUrl();
  if (!target) return;
  try {
    await sendRespCommand(target.host, target.port, [
      "SET",
      `revoked:${token}`,
      "1",
      "EX",
      String(ttlSeconds),
    ]);
  } catch (err) {
    logger.warn("redis_revoke_fallback", {
      reason: err instanceof Error ? err.message : "redis_unavailable",
    });
  }
}

export async function enqueueBackgroundJob(
  job: Omit<BackgroundJob, "id" | "attempts" | "createdAt">
): Promise<{ queued: boolean; deduplicated: boolean; jobId: string }> {
  if (processedJobKeys.has(job.idempotencyKey)) {
    return { queued: false, deduplicated: true, jobId: job.idempotencyKey };
  }
  processedJobKeys.add(job.idempotencyKey);

  const fullJob: BackgroundJob = {
    ...job,
    id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    attempts: 0,
    createdAt: new Date().toISOString(),
  };

  const target = parseRedisUrl();
  if (target) {
    try {
      await sendRespCommand(target.host, target.port, [
        "LPUSH",
        "peoplecore:jobs",
        JSON.stringify(fullJob),
      ]);
      return { queued: true, deduplicated: false, jobId: fullJob.id };
    } catch (err) {
      logger.warn("redis_enqueue_fallback", {
        reason: err instanceof Error ? err.message : "redis_unavailable",
      });
    }
  }

  memoryQueue.push(fullJob);
  return { queued: true, deduplicated: false, jobId: fullJob.id };
}

export async function popBackgroundJob(): Promise<BackgroundJob | null> {
  const target = parseRedisUrl();
  if (target) {
    try {
      const raw = await sendRespCommand(target.host, target.port, [
        "RPOP",
        "peoplecore:jobs",
      ]);
      const lines = raw.split("\r\n");
      if (lines.length >= 2 && !lines[0].startsWith("$-1")) {
        return JSON.parse(lines[1]) as BackgroundJob;
      }
    } catch {
      // Fall through to in-memory queue
    }
  }
  return memoryQueue.shift() ?? null;
}
