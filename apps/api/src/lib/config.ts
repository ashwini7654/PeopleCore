import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: Number(process.env.API_PORT || 4000),
  nodeEnv: process.env.NODE_ENV || "development",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:3000",
  jwtSecret: process.env.JWT_SECRET || "dev-only-peoplecore-jwt-secret-change-me",
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET || "dev-only-peoplecore-refresh-secret-change-me",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "15m",
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  ai: {
    enabled: process.env.AI_ENABLED !== "false",
    provider: process.env.AI_PROVIDER || "mock",
    baseUrl: process.env.AI_BASE_URL || "https://api.openai.com/v1",
    apiKey: process.env.AI_API_KEY || "",
    model: process.env.AI_MODEL || "gpt-4o-mini",
    timeoutMs: Number(process.env.AI_TIMEOUT_MS || 8000),
    maxTokens: Number(process.env.AI_MAX_TOKENS || 500),
    maxRetries: Number(process.env.AI_MAX_RETRIES || 2),
  },
};
