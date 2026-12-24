import crypto from "crypto";
import { Role } from "../../types/domain";

export const DEFAULT_EMBEDDING_DIM = 1536;

export interface IndexDocumentInput {
  tenantId: string;
  sourceType: string;
  sourceId: string;
  sourceReference: string;
  content: string;
  allowedRoles: Role[];
  embeddingVersion?: string;
  retentionUntil?: string | null;
  metadata?: Record<string, unknown>;
}

export interface StoredAIDocument {
  id: string;
  tenantId: string;
  sourceType: string;
  sourceId: string;
  sourceReference: string;
  allowedRoles: Role[];
  embeddingVersion: string;
  contentHash: string;
  retentionUntil: string | null;
  isRevoked: boolean;
  deletedAt: string | null;
  metadata: Record<string, unknown>;
}

export interface StoredAIChunk {
  id: string;
  documentId: string;
  tenantId: string;
  chunkIndex: number;
  content: string;
  sourceType: string;
  sourceId: string;
  sourceReference: string;
  allowedRoles: Role[];
  embeddingVersion: string;
  contentHash: string;
  retentionUntil: string | null;
  isRevoked: boolean;
  deletedAt: string | null;
  embedding: number[];
  metadata: Record<string, unknown>;
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  sourceType: string;
  sourceId: string;
  sourceReference: string;
  content: string;
  score: number;
  metadata: Record<string, unknown>;
}

export function computeContentHash(content: string): string {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

export function chunkText(
  text: string,
  maxChars = 400,
  overlap = 60
): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length) {
    const end = Math.min(start + maxChars, cleaned.length);
    chunks.push(cleaned.slice(start, end).trim());
    if (end >= cleaned.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

export function generateMockEmbedding(
  text: string,
  dimensions = DEFAULT_EMBEDDING_DIM
): number[] {
  const vec = new Array<number>(dimensions).fill(0);
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  for (const token of tokens) {
    const digest = crypto.createHash("sha256").update(token).digest();
    for (let i = 0; i < 8; i++) {
      const idx = ((digest[i] << 8) | digest[i + 8]) % dimensions;
      vec[idx] += 1;
    }
  }

  let norm = 0;
  for (let i = 0; i < dimensions; i++) {
    norm += vec[i] * vec[i];
  }
  norm = Math.sqrt(norm);

  if (norm === 0) {
    vec[0] = 1;
    return vec;
  }

  for (let i = 0; i < dimensions; i++) {
    vec[i] = vec[i] / norm;
  }
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
  }
  return dot;
}

export class RetrievalService {
  private documents = new Map<string, StoredAIDocument>();
  private chunks: StoredAIChunk[] = [];

  private docKey(tenantId: string, sourceType: string, sourceId: string): string {
    return `${tenantId}::${sourceType}::${sourceId}`;
  }

  public clear() {
    this.documents.clear();
    this.chunks = [];
  }

  public indexDocument(input: IndexDocumentInput): {
    indexed: boolean;
    reindexed: boolean;
    chunkCount: number;
    contentHash: string;
  } {
    const embeddingVersion = input.embeddingVersion ?? "v1";
    const contentHash = computeContentHash(input.content);
    const key = this.docKey(input.tenantId, input.sourceType, input.sourceId);
    const existing = this.documents.get(key);

    if (
      existing &&
      existing.contentHash === contentHash &&
      existing.embeddingVersion === embeddingVersion &&
      !existing.isRevoked &&
      !existing.deletedAt
    ) {
      const existingChunks = this.chunks.filter((c) => c.documentId === existing.id);
      return {
        indexed: false,
        reindexed: false,
        chunkCount: existingChunks.length,
        contentHash,
      };
    }

    const docId = existing?.id ?? crypto.randomUUID();
    const docRecord: StoredAIDocument = {
      id: docId,
      tenantId: input.tenantId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      sourceReference: input.sourceReference,
      allowedRoles: [...input.allowedRoles],
      embeddingVersion,
      contentHash,
      retentionUntil: input.retentionUntil ?? null,
      isRevoked: false,
      deletedAt: null,
      metadata: input.metadata ?? {},
    };

    this.documents.set(key, docRecord);
    this.chunks = this.chunks.filter((c) => c.documentId !== docId);

    const textChunks = chunkText(input.content);
    const newChunks: StoredAIChunk[] = textChunks.map((content, chunkIndex) => ({
      id: crypto.randomUUID(),
      documentId: docId,
      tenantId: input.tenantId,
      chunkIndex,
      content,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      sourceReference: input.sourceReference,
      allowedRoles: [...input.allowedRoles],
      embeddingVersion,
      contentHash,
      retentionUntil: input.retentionUntil ?? null,
      isRevoked: false,
      deletedAt: null,
      embedding: generateMockEmbedding(content),
      metadata: input.metadata ?? {},
    }));

    this.chunks.push(...newChunks);

    return {
      indexed: true,
      reindexed: Boolean(existing),
      chunkCount: newChunks.length,
      contentHash,
    };
  }

  public revokeDocument(tenantId: string, sourceType: string, sourceId: string): boolean {
    const key = this.docKey(tenantId, sourceType, sourceId);
    const doc = this.documents.get(key);
    if (!doc) return false;
    doc.isRevoked = true;
    for (const chunk of this.chunks) {
      if (chunk.documentId === doc.id) {
        chunk.isRevoked = true;
      }
    }
    return true;
  }

  public softDeleteDocument(tenantId: string, sourceType: string, sourceId: string): boolean {
    const key = this.docKey(tenantId, sourceType, sourceId);
    const doc = this.documents.get(key);
    if (!doc) return false;
    const now = new Date().toISOString();
    doc.deletedAt = now;
    for (const chunk of this.chunks) {
      if (chunk.documentId === doc.id) {
        chunk.deletedAt = now;
      }
    }
    return true;
  }

  public retrieveRelevantChunks(params: {
    tenantId: string;
    role: Role;
    query: string;
    topK?: number;
  }): RetrievedChunk[] {
    const topK = params.topK ?? 5;
    const queryEmbedding = generateMockEmbedding(params.query);
    const nowMs = Date.now();

    const eligible = this.chunks.filter((chunk) => {
      if (chunk.tenantId !== params.tenantId) return false;
      if (!chunk.allowedRoles.includes(params.role)) return false;
      if (chunk.isRevoked) return false;
      if (chunk.deletedAt !== null) return false;
      if (chunk.retentionUntil && new Date(chunk.retentionUntil).getTime() <= nowMs) {
        return false;
      }
      return true;
    });

    return eligible
      .map((chunk) => ({
        chunkId: chunk.id,
        documentId: chunk.documentId,
        sourceType: chunk.sourceType,
        sourceId: chunk.sourceId,
        sourceReference: chunk.sourceReference,
        content: chunk.content,
        score: cosineSimilarity(queryEmbedding, chunk.embedding),
        metadata: chunk.metadata,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }
}

export const retrievalService = new RetrievalService();
