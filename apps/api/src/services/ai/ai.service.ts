import { config } from "../../lib/config";
import { BadRequestError, NotFoundError, ServiceUnavailableError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { apiMetrics } from "../../lib/metrics";
import { recordAuditEvent } from "../../lib/security/access-control";
import { db } from "../../repositories/memory-store";
import { AIApprovalRequest, Role } from "../../types/domain";
import { HANDBOOK_PROMPT_VERSION } from "./prompts/handbook-v1";
import { LLMCompletionResult, runMockLLMProvider } from "./providers/mock-provider";
import { runOpenAICompatibleProvider } from "./providers/openai-provider";
import { retrievalService } from "./retrieval.service";
import {
  detectConsequentialAction,
  detectPromptInjection,
  filterSafeChunks,
  getAllowedAISourcesForRole,
  redactPII,
  sanitizeAIOutput,
} from "./security";

async function withRetries<T>(
  fn: () => Promise<T>,
  maxRetries: number
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const backoffMs = 50 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }
  }
  throw lastError;
}

export const aiService = {
  async askAssistant(params: {
    userId: string;
    userName: string;
    role: Role;
    prompt: string;
    correlationId: string;
    simulateError?: boolean;
  }) {
    const startedAt = Date.now();

    if (!config.ai.enabled) {
      db.aiMetadata.push({
        correlationId: params.correlationId,
        promptVersion: HANDBOOK_PROMPT_VERSION,
        model: "disabled",
        latencyMs: Date.now() - startedAt,
        outcome: "fallback",
        userId: params.userId,
        role: params.role,
        timestamp: new Date().toISOString(),
      });
      throw new ServiceUnavailableError(
        "AI Assistant is currently disabled (AI_ENABLED=false). Core HRMS workflows remain available."
      );
    }

    // 1. Prompt injection & data exfiltration check
    const injectionCheck = detectPromptInjection(params.prompt);
    if (!injectionCheck.safe) {
      recordAuditEvent({
        actorName: params.userName,
        actorRole: params.role,
        action: "AI_PROMPT_BLOCKED",
        targetEntity: `Reason:${injectionCheck.reason}`,
        metadataBadge: "AI Security",
      });
      throw new BadRequestError(
        `Request blocked by AI security policy: ${injectionCheck.reason}.`
      );
    }

    // 2. Redact PII / secrets before anything leaves the server
    const { redactedText: safePrompt, redactionsApplied } = redactPII(params.prompt);

    // 3. Check for consequential / irreversible actions requiring HITL approval
    const consequential = detectConsequentialAction(safePrompt);
    if (consequential.isConsequential && consequential.proposedAction) {
      const approval: AIApprovalRequest = {
        id: `apr-${Date.now()}`,
        proposedAction: consequential.proposedAction,
        summary: consequential.summary || "Consequential HRMS action requested via AI.",
        requestedBy: params.userName,
        requestedByRole: params.role,
        status: "Pending",
        createdAt: new Date().toISOString(),
      };
      db.aiApprovals.unshift(approval);

      recordAuditEvent({
        actorName: params.userName,
        actorRole: params.role,
        action: "AI_HITL_REQUESTED",
        targetEntity: `Approval:${approval.id} (${approval.proposedAction})`,
        metadataBadge: "AI Governance",
      });

      return {
        id: `ai-${Date.now()}`,
        userId: params.userId,
        role: params.role,
        prompt: safePrompt,
        answer: `This action (${approval.proposedAction}) requires Human-in-the-Loop approval before execution. Approval request ${approval.id} has been queued.`,
        sources: [],
        promptVersion: HANDBOOK_PROMPT_VERSION,
        model: "hitl-gate",
        createdAt: new Date().toISOString(),
        feedback: null,
        approvalRequired: true,
        approvalRequest: approval,
        redactionsApplied,
      };
    }

    // 4. Retrieve role-scoped chunks & filter out indirect injection
    const allowedSources = getAllowedAISourcesForRole(params.role);
    const rawChunks = retrievalService.retrieveRelevantChunks({
      tenantId: "tenant-default",
      role: params.role,
      query: safePrompt,
      topK: 4,
    });
    const { safeChunks, blockedCount } = filterSafeChunks(rawChunks);
    if (blockedCount > 0) {
      recordAuditEvent({
        actorName: params.userName,
        actorRole: params.role,
        action: "AI_INDIRECT_INJECTION_BLOCKED",
        targetEntity: `BlockedChunks:${blockedCount}`,
        metadataBadge: "AI Security",
      });
    }

    try {
      const result: LLMCompletionResult = await withRetries(async () => {
        if (config.ai.provider === "openai" && !params.simulateError) {
          return runOpenAICompatibleProvider(safePrompt, params.role);
        }
        return runMockLLMProvider(safePrompt, params.role, params.simulateError);
      }, config.ai.maxRetries);

      const cleanAnswer = sanitizeAIOutput(result.answer);
      const entry = {
        id: `ai-${Date.now()}`,
        userId: params.userId,
        role: params.role,
        prompt: safePrompt,
        answer: cleanAnswer,
        sources: result.sources,
        promptVersion: HANDBOOK_PROMPT_VERSION,
        model: result.model,
        createdAt: new Date().toISOString(),
        feedback: null,
        allowedSources,
        retrievedContextCount: safeChunks.length,
        redactionsApplied,
      };
      db.aiHistory.unshift(entry);

      const latencyMs = Date.now() - startedAt;
      apiMetrics.recordAIRequest(false, Math.max(20, safePrompt.split(/\s+/).length * 2));
      db.aiMetadata.push({
        correlationId: params.correlationId,
        promptVersion: HANDBOOK_PROMPT_VERSION,
        model: result.model,
        latencyMs,
        outcome: "success",
        userId: params.userId,
        role: params.role,
        timestamp: new Date().toISOString(),
      });

      logger.info("ai_assistant_completed", {
        correlationId: params.correlationId,
        promptVersion: HANDBOOK_PROMPT_VERSION,
        model: result.model,
        latencyMs,
        outcome: "success",
        redactionsApplied,
      });

      return entry;
    } catch {
      const latencyMs = Date.now() - startedAt;
      apiMetrics.recordAIRequest(true, 0);
      db.aiMetadata.push({
        correlationId: params.correlationId,
        promptVersion: HANDBOOK_PROMPT_VERSION,
        model: config.ai.provider === "openai" ? config.ai.model : "peoplecore-mock-v1",
        latencyMs,
        outcome: "error",
        userId: params.userId,
        role: params.role,
        timestamp: new Date().toISOString(),
      });

      logger.warn("ai_assistant_failed", {
        correlationId: params.correlationId,
        promptVersion: HANDBOOK_PROMPT_VERSION,
        latencyMs,
        outcome: "error",
      });

      throw new ServiceUnavailableError(
        "The AI provider is temporarily unavailable. Please try again shortly."
      );
    }
  },

  getHistory(userId: string) {
    return db.aiHistory.filter((h) => h.userId === userId);
  },

  submitFeedback(
    userId: string,
    messageId: string,
    feedback: "up" | "down",
    correctionNote?: string
  ) {
    const entry = db.aiHistory.find(
      (h) => h.id === messageId && h.userId === userId
    );
    if (!entry) {
      throw new NotFoundError("AI message not found.");
    }
    entry.feedback = feedback;
    if (correctionNote) {
      entry.correctionNote = correctionNote;
    }
    return entry;
  },

  listApprovals() {
    return db.aiApprovals;
  },

  decideApproval(
    approvalId: string,
    decision: "Approved" | "Rejected",
    approverName: string,
    approverRole: Role
  ) {
    const approval = db.aiApprovals.find((a) => a.id === approvalId);
    if (!approval) {
      throw new NotFoundError("Approval request not found.");
    }
    approval.status = decision;
    approval.approvedBy = approverName;
    approval.decidedAt = new Date().toISOString();

    recordAuditEvent({
      actorName: approverName,
      actorRole: approverRole,
      action: decision === "Approved" ? "AI_HITL_APPROVED" : "AI_HITL_REJECTED",
      targetEntity: `Approval:${approval.id} action=${approval.proposedAction} requestedBy=${approval.requestedBy}`,
      metadataBadge: "AI Governance",
    });

    return approval;
  },
};
