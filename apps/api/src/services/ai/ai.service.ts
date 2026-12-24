import { config } from "../../lib/config";
import { NotFoundError, ServiceUnavailableError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { db } from "../../repositories/memory-store";
import { Role } from "../../types/domain";
import { HANDBOOK_PROMPT_VERSION } from "./prompts/handbook-v1";
import { LLMCompletionResult, runMockLLMProvider } from "./providers/mock-provider";
import { runOpenAICompatibleProvider } from "./providers/openai-provider";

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

    try {
      const result: LLMCompletionResult = await withRetries(async () => {
        if (config.ai.provider === "openai" && !params.simulateError) {
          return runOpenAICompatibleProvider(params.prompt, params.role);
        }
        return runMockLLMProvider(params.prompt, params.role, params.simulateError);
      }, config.ai.maxRetries);

      const entry = {
        id: `ai-${Date.now()}`,
        userId: params.userId,
        role: params.role,
        prompt: params.prompt,
        answer: result.answer,
        sources: result.sources,
        promptVersion: HANDBOOK_PROMPT_VERSION,
        model: result.model,
        createdAt: new Date().toISOString(),
        feedback: null,
      };
      db.aiHistory.unshift(entry);

      const latencyMs = Date.now() - startedAt;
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
      });

      return entry;
    } catch {
      const latencyMs = Date.now() - startedAt;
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
};
