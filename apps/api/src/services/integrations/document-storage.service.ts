import crypto from "crypto";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../lib/errors";
import { recordAuditEvent } from "../../lib/security/access-control";
import { db } from "../../repositories/memory-store";
import { Role } from "../../types/domain";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "text/csv",
  "application/json",
]);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const documentStorageService = {
  createMockSignedUrl(params: {
    documentId: string;
    mimeType?: string;
    fileSizeBytes?: number;
    actorName: string;
    actorRole: Role;
  }) {
    const mimeType = params.mimeType || "application/pdf";
    const fileSizeBytes = params.fileSizeBytes ?? 512_000;

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new BadRequestError(`Unsupported MIME type '${mimeType}'.`);
    }
    if (fileSizeBytes <= 0 || fileSizeBytes > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestError("File size exceeds 10 MB sandbox storage limit.");
    }

    const doc = db.documents.find((d) => d.id === params.documentId);
    if (!doc || doc.isDeleted || doc.isRevoked) {
      throw new NotFoundError("Document not found.");
    }

    if (doc.restrictedToRoles && !doc.restrictedToRoles.includes(params.actorRole)) {
      recordAuditEvent({
        actorName: params.actorName,
        actorRole: params.actorRole,
        action: "AUTHORIZATION_DENIED",
        targetEntity: `DocumentStorage:${doc.id}`,
        metadataBadge: "Security",
      });
      throw new ForbiddenError("You are not authorized to export this document.");
    }

    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    const token = crypto.randomBytes(16).toString("hex");

    recordAuditEvent({
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: "SANDBOX_DOCUMENT_URL_ISSUED",
      targetEntity: `Document:${doc.id}`,
      metadataBadge: "Integrations",
    });

    return {
      mode: "SANDBOX_MOCK" as const,
      documentId: doc.id,
      title: doc.title,
      mimeType,
      expiresAt,
      signedUrl: `https://sandbox-storage.peoplecore.local/documents/${doc.id}?token=${token}`,
    };
  },
};
