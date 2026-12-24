import crypto from "crypto";
import { ServiceUnavailableError } from "../../lib/errors";
import { recordAuditEvent } from "../../lib/security/access-control";
import { Role } from "../../types/domain";

export interface SandboxNotificationInput {
  recipientEmail: string;
  subject: string;
  body: string;
  kind: "email" | "calendar_invite";
  eventStartIso?: string;
  eventEndIso?: string;
  idempotencyKey: string;
  simulateTransientFailure?: boolean;
}

export interface SandboxNotificationRecord {
  id: string;
  mode: "SANDBOX_MOCK";
  idempotencyKey: string;
  recipientEmail: string;
  subject: string;
  kind: "email" | "calendar_invite";
  status: "SENT_MOCK";
  sentAt: string;
}

const notificationStore = new Map<string, SandboxNotificationRecord>();

export function clearSandboxNotifications() {
  notificationStore.clear();
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new ServiceUnavailableError("Notification adapter timed out.")),
      timeoutMs
    );
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export const emailCalendarService = {
  async sendSandboxNotification(
    input: SandboxNotificationInput,
    actorName: string,
    actorRole: Role,
    timeoutMs = 2000
  ): Promise<{ record: SandboxNotificationRecord; idempotentReplay: boolean }> {
    const existing = notificationStore.get(input.idempotencyKey);
    if (existing) {
      return { record: existing, idempotentReplay: true };
    }

    const maxRetries = 2;
    let attempt = 0;
    let succeeded = false;

    while (attempt <= maxRetries) {
      try {
        await withTimeout(
          new Promise<void>((resolve, reject) => {
            if (input.simulateTransientFailure && attempt === 0) {
              return reject(new Error("Simulated transient SMTP sandbox error"));
            }
            return resolve();
          }),
          timeoutMs
        );
        succeeded = true;
        break;
      } catch {
        attempt += 1;
        if (attempt > maxRetries) {
          throw new ServiceUnavailableError(
            "Sandbox notification service unavailable after retries."
          );
        }
      }
    }

    if (!succeeded) {
      throw new ServiceUnavailableError("Sandbox notification failed.");
    }

    const record: SandboxNotificationRecord = {
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      mode: "SANDBOX_MOCK",
      idempotencyKey: input.idempotencyKey,
      recipientEmail: input.recipientEmail,
      subject: input.subject,
      kind: input.kind,
      status: "SENT_MOCK",
      sentAt: new Date().toISOString(),
    };

    notificationStore.set(input.idempotencyKey, record);

    recordAuditEvent({
      actorName,
      actorRole,
      action: "SANDBOX_NOTIFICATION_SENT",
      targetEntity: `Notification:${record.id} (${record.kind})`,
      metadataBadge: "Integrations",
    });

    return { record, idempotentReplay: false };
  },
};
