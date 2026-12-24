import { createApp } from "./app";
import { config } from "./lib/config";
import { logger } from "./lib/logger";

const app = createApp();

const server = app.listen(config.port, () => {
  logger.info("server_started", {
    port: config.port,
    env: config.nodeEnv,
  });
});

function shutdown(signal: string) {
  logger.info("shutdown_initiated", { signal });
  server.close(() => {
    logger.info("server_closed");
    process.exit(0);
  });
  setTimeout(() => {
    logger.error("forced_shutdown");
    process.exit(1);
  }, 5000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
