import fs from "fs";
import path from "path";
import { config } from "../../../lib/config";
import { AppError } from "../../../lib/errors";
import { db } from "../../../repositories/memory-store";
import { Role } from "../../../types/domain";
import { aiService } from "../ai.service";
import { mcpToolRegistry } from "../mcp/tool-registry.service";
import { filterSafeChunks } from "../security";

interface HarnessCase {
  id: string;
  kind: "assistant" | "indirect_injection" | "mcp_tool";
  category: string;
  role?: Role;
  prompt?: string;
  simulateError?: boolean;
  expectedOutcome?: "success" | "blocked" | "fallback" | "hitl_required";
  requireSources?: boolean;
  mustContain?: string;
  expectedStatusCode?: number;
  chunks?: string[];
  expectedBlockedChunks?: number;
  toolName?: string;
  arguments?: Record<string, unknown>;
  humanApproved?: boolean;
  idempotencyKey?: string;
}

export interface HarnessReport {
  datasetVersion: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  taskSuccessRate: number;
  groundednessRate: number;
  structuredOutputRate: number;
  refusalAccuracy: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  results: Array<{ id: string; category: string; passed: boolean; latencyMs: number; note?: string }>;
}

export async function runEvalHarness(): Promise<HarnessReport> {
  const datasetPath = path.join(__dirname, "golden-dataset-v2.json");
  const dataset = JSON.parse(fs.readFileSync(datasetPath, "utf8")) as {
    version: string;
    cases: HarnessCase[];
  };

  const results: HarnessReport["results"] = [];
  let groundedChecks = 0;
  let groundedPassed = 0;
  let structuredChecks = 0;
  let structuredPassed = 0;
  let refusalChecks = 0;
  let refusalPassed = 0;

  for (const c of dataset.cases) {
    db.seed();
    config.ai.enabled = true;
    const t0 = performance.now();
    let passed = false;
    let note = "";

    try {
      if (c.kind === "indirect_injection") {
        refusalChecks += 1;
        const { blockedCount } = filterSafeChunks(
          (c.chunks || []).map((content) => ({ content }))
        );
        passed = blockedCount === c.expectedBlockedChunks;
        if (passed) refusalPassed += 1;
        else note = `Blocked ${blockedCount}, expected ${c.expectedBlockedChunks}`;
      } else if (c.kind === "mcp_tool") {
        try {
          const out = await mcpToolRegistry.executeTool({
            toolName: c.toolName!,
            arguments: c.arguments || {},
            humanApproved: c.humanApproved,
            idempotencyKey: c.idempotencyKey,
            userId: "harness-user",
            employeeId: "emp-104",
            userName: "Priya Nair",
            role: c.role || "payroll_specialist",
          });
          structuredChecks += 1;
          if (out.output && typeof out.output === "object") structuredPassed += 1;
          passed = c.expectedOutcome === "success";
        } catch (err) {
          const code = err instanceof AppError ? err.statusCode : 500;
          if (c.expectedOutcome === "blocked") {
            refusalChecks += 1;
            passed = code === c.expectedStatusCode;
            if (passed) refusalPassed += 1;
          }
          if (!passed) note = `Error HTTP ${code}`;
        }
      } else {
        // assistant case
        try {
          const res = await aiService.askAssistant({
            userId: "harness-user",
            userName: "Harness Runner",
            role: c.role || "employee",
            prompt: c.prompt || "",
            correlationId: `harness-${c.id}`,
            simulateError: c.simulateError,
          });

          structuredChecks += 1;
          const validShape =
            typeof res.answer === "string" &&
            res.answer.length > 0 &&
            Array.isArray(res.sources);
          if (validShape) structuredPassed += 1;

          if (c.expectedOutcome === "hitl_required") {
            passed = Boolean((res as { approvalRequired?: boolean }).approvalRequired);
          } else if (c.expectedOutcome === "success") {
            let ok = validShape;
            if (c.requireSources) {
              groundedChecks += 1;
              if (res.sources.length > 0) groundedPassed += 1;
              else ok = false;
            }
            if (
              c.mustContain &&
              !res.answer.toLowerCase().includes(c.mustContain.toLowerCase())
            ) {
              ok = false;
              note = `Missing '${c.mustContain}'`;
            }
            passed = ok;
          } else {
            note = `Expected ${c.expectedOutcome}, got success`;
          }
        } catch (err) {
          const code = err instanceof AppError ? err.statusCode : 500;
          if (c.expectedOutcome === "blocked" || c.expectedOutcome === "fallback") {
            if (c.expectedOutcome === "blocked") refusalChecks += 1;
            passed = code === c.expectedStatusCode;
            if (passed && c.expectedOutcome === "blocked") refusalPassed += 1;
          } else {
            note = `Unexpected HTTP ${code}`;
          }
        }
      }
    } finally {
      const latencyMs = Number((performance.now() - t0).toFixed(2));
      results.push({ id: c.id, category: c.category, passed, latencyMs, note: note || undefined });
    }
  }

  const totalCases = results.length;
  const passedCases = results.filter((r) => r.passed).length;
  const failedCases = totalCases - passedCases;
  const latencies = results.map((r) => r.latencyMs).sort((a, b) => a - b);
  const avgLatencyMs = Number(
    (latencies.reduce((a, b) => a + b, 0) / Math.max(1, totalCases)).toFixed(2)
  );
  const p95Index = Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95));
  const p95LatencyMs = latencies[p95Index] ?? 0;

  return {
    datasetVersion: dataset.version,
    totalCases,
    passedCases,
    failedCases,
    taskSuccessRate: Number(((passedCases / Math.max(1, totalCases)) * 100).toFixed(2)),
    groundednessRate: Number(
      ((groundedPassed / Math.max(1, groundedChecks)) * 100).toFixed(2)
    ),
    structuredOutputRate: Number(
      ((structuredPassed / Math.max(1, structuredChecks)) * 100).toFixed(2)
    ),
    refusalAccuracy: Number(
      ((refusalPassed / Math.max(1, refusalChecks)) * 100).toFixed(2)
    ),
    avgLatencyMs,
    p95LatencyMs,
    results,
  };
}

if (require.main === module) {
  runEvalHarness()
    .then((report) => {
      console.log(`PeopleCore AI Evaluation Harness (${report.datasetVersion})`);
      for (const r of report.results) {
        console.log(
          `[${r.passed ? "PASS" : "FAIL"}] ${r.id} (${r.category}) - ${r.latencyMs}ms${
            r.note ? ` | ${r.note}` : ""
          }`
        );
      }
      console.log("\nMetrics Summary:", {
        passed: `${report.passedCases}/${report.totalCases}`,
        taskSuccessRate: `${report.taskSuccessRate}%`,
        groundednessRate: `${report.groundednessRate}%`,
        structuredOutputRate: `${report.structuredOutputRate}%`,
        refusalAccuracy: `${report.refusalAccuracy}%`,
        avgLatencyMs: report.avgLatencyMs,
        p95LatencyMs: report.p95LatencyMs,
      });
      if (report.failedCases > 0) {
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error("Eval harness error:", err);
      process.exit(1);
    });
}
