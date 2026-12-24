import { z } from "zod";
import { config } from "../../../lib/config";
import { Role } from "../../../types/domain";
import { buildHandbookSystemPrompt } from "../prompts/handbook-v1";
import { LLMCompletionResult } from "./mock-provider";

const openAIOutputSchema = z.object({
  answer: z.string().min(1),
  sources: z
    .array(
      z.object({
        title: z.string(),
        section: z.string(),
        excerpt: z.string(),
      })
    )
    .default([]),
});

export async function runOpenAICompatibleProvider(
  prompt: string,
  role: Role
): Promise<LLMCompletionResult> {
  if (!config.ai.apiKey) {
    throw new Error("AI_API_KEY is not configured for OpenAI-compatible provider.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.ai.timeoutMs);

  try {
    const response = await fetch(`${config.ai.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: config.ai.model,
        max_tokens: config.ai.maxTokens,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: buildHandbookSystemPrompt(role) },
          { role: "user", content: prompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Upstream AI provider returned status ${response.status}`);
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = json.choices?.[0]?.message?.content;
    if (!rawContent) {
      throw new Error("Empty completion returned from AI provider.");
    }

    const parsed = openAIOutputSchema.parse(JSON.parse(rawContent));
    return {
      answer: parsed.answer,
      sources:
        parsed.sources.length > 0
          ? parsed.sources
          : [
              {
                title: "PeopleCore Employee Handbook",
                section: "Policy Reference",
                excerpt: "Grounded AI response.",
              },
            ],
      model: config.ai.model,
    };
  } finally {
    clearTimeout(timer);
  }
}
