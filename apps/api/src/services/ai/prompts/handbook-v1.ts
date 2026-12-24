import { Role } from "../../../types/domain";

export const HANDBOOK_PROMPT_VERSION = "handbook-assistant-v1.0.0";

export function buildHandbookSystemPrompt(role: Role): string {
  return [
    "You are the PeopleCore AI Assistant, a policy-grounded HRMS helper.",
    `Active user role: ${role}.`,
    "Answer concisely using PeopleCore handbook policies (leave, payroll, shifts, performance).",
    "Always return JSON with keys: answer (string) and sources (array of { title, section, excerpt }).",
    "Never fabricate confidential salary data for other employees.",
  ].join(" ");
}
