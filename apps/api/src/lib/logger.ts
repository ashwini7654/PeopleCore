const REDACT_KEYS = new Set([
  "password",
  "passwordHash",
  "token",
  "refreshToken",
  "accessToken",
  "authorization",
  "apiKey",
  "secret",
]);

function redact(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(redact);

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (REDACT_KEYS.has(k)) {
      out[k] = "[REDACTED]";
    } else if (v && typeof v === "object") {
      out[k] = redact(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV === "test") return;
    console.log(
      JSON.stringify({
        level: "info",
        timestamp: new Date().toISOString(),
        message,
        ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
      })
    );
  },
  warn(message: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV === "test") return;
    console.warn(
      JSON.stringify({
        level: "warn",
        timestamp: new Date().toISOString(),
        message,
        ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
      })
    );
  },
  error(message: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV === "test") return;
    console.error(
      JSON.stringify({
        level: "error",
        timestamp: new Date().toISOString(),
        message,
        ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
      })
    );
  },
};
