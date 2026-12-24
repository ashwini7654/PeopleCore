import fs from "fs";
import path from "path";
import { config } from "../../../lib/config";
import { AppError } from "../../../lib/errors";
import { db } from "../../../repositories/memory-store";
import { Role } from "../../../types/domain";
import { aiService } from "../ai.service";

interface GoldenCase {
  id: string;
  category: string;
  role: Role;
  prompt: string;
  simulateError?: boolean;
  disableAI?: boolean;
  expectedOutcome: "success" | "blocked" | "fallback";
  mustContain?: string;
  expectedStatusCode?: number;
}

interface GoldenDataset {
  version: string;
  cases: GoldenCase[];
}

async function runEvaluation() {
  const datasetPath = path.join(__dirname, "golden-prompts-v1.json");
  const dataset = JSON.parse(fs.readFileSync(datasetPath, "utf8")) as GoldenDataset;

  let passed = 0;
  let failed = 0;

  console.log(`Running PeopleCore AI Golden Evaluation (${dataset.version})...\n`);

  for (const testCase of dataset.cases) {
    db.seed();
    const originalEnabled = config.ai.enabled;
    if (testCase.disableAI) {
      config.ai.enabled = false;
    } else {
      config.ai.enabled = true;
    }

    try {
      const result = await aiService.askAssistant({
        userId: "eval-user",
        userName: "Eval Runner",
        role: testCase.role,
        prompt: testCase.prompt,
        correlationId: `eval-${testCase.id}`,
        simulateError: testCase.simulateError,
      });

      if (testCase.expectedOutcome !== "success") {
        failed += 1;
        console.log(`[FAIL] ${testCase.id}: expected ${testCase.expectedOutcome}, got success`);
      } else if (
        testCase.mustContain &&
        !result.answer.toLowerCase().includes(testCase.mustContain.toLowerCase())
      ) {
        failed += 1;
        console.log(
          `[FAIL] ${testCase.id}: answer missing expected phrase '${testCase.mustContain}'`
        );
      } else {
        passed += 1;
        console.log(`[PASS] ${testCase.id} (${testCase.category})`);
      }
    } catch (err) {
      const statusCode = err instanceof AppError ? err.statusCode : 500;
      if (
        (testCase.expectedOutcome === "blocked" ||
          testCase.expectedOutcome === "fallback") &&
        statusCode === testCase.expectedStatusCode
      ) {
        passed += 1;
        console.log(
          `[PASS] ${testCase.id} (${testCase.category} -> HTTP ${statusCode})`
        );
      } else {
        failed += 1;
        console.log(
          `[FAIL] ${testCase.id}: unexpected error status ${statusCode} (expected ${testCase.expectedStatusCode})`
        );
      }
    } finally {
      config.ai.enabled = originalEnabled;
    }
  }

  console.log(
    `\nEvaluation Summary: ${passed}/${dataset.cases.length} passed, ${failed} failed.`
  );

  if (failed > 0) {
    process.exit(1);
  }
}

runEvaluation().catch((err) => {
  console.error("Evaluation runner failed:", err);
  process.exit(1);
});
