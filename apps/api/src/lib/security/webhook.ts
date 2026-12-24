import crypto from "crypto";

export function getWebhookSecret(): string {
  return process.env.WEBHOOK_SECRET || "dev-only-peoplecore-webhook-secret";
}

export function signWebhookPayload(
  payload: string | Record<string, unknown>,
  secret = getWebhookSecret()
): string {
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  return crypto.createHmac("sha256", secret).update(raw, "utf8").digest("hex");
}

export function verifyWebhookSignature(
  payload: string | Record<string, unknown>,
  signatureHeader: string | undefined,
  secret = getWebhookSecret()
): boolean {
  if (!signatureHeader || !signatureHeader.trim()) {
    return false;
  }

  const normalizedSig = signatureHeader.startsWith("sha256=")
    ? signatureHeader.slice(7).trim()
    : signatureHeader.trim();

  const expected = signWebhookPayload(payload, secret);

  const sigBuf = Buffer.from(normalizedSig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");

  if (sigBuf.length !== expBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(sigBuf, expBuf);
}
