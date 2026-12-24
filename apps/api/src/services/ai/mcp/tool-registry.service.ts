import { z } from "zod";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../../lib/errors";
import { apiMetrics } from "../../../lib/metrics";
import {
  recordAuditEvent,
  serializeEmployeeForViewer,
} from "../../../lib/security/access-control";
import { db } from "../../../repositories/memory-store";
import { ALL_ROLES, HR_PAYROLL_ADMIN_ROLES, Role } from "../../../types/domain";
import { getOrInitLeaveBalances } from "../../leave-engine.service";
import { bankExportService } from "../../integrations/bank-export.service";
import { emailCalendarService } from "../../integrations/email-calendar.service";
import { retrievalService } from "../retrieval.service";

export interface MCPToolManifest {
  name: string;
  description: string;
  mode: "read" | "write";
  requiredRoles: Role[];
  timeoutMs: number;
  inputSchema: Record<string, unknown>;
}

interface InternalToolDefinition extends MCPToolManifest {
  zodInput: z.ZodTypeAny;
  zodOutput: z.ZodTypeAny;
  compensatingNote?: string;
  handler: (
    args: Record<string, unknown>,
    ctx: {
      userId: string;
      employeeId: string;
      userName: string;
      role: Role;
      idempotencyKey?: string;
    }
  ) => Promise<unknown>;
}

const UNSAFE_ARG_PATTERN =
  /(https?:\/\/|;\s*drop\s+table|\bselect\s+\*\s+from\b|\brm\s+-rf\b|\$\(|`)/i;

function assertSafeArguments(args: Record<string, unknown>) {
  const serialized = JSON.stringify(args);
  if (UNSAFE_ARG_PATTERN.test(serialized)) {
    throw new BadRequestError(
      "Tool arguments contain blocked URL, SQL, or shell-like patterns."
    );
  }
}

const TOOL_DEFINITIONS: Record<string, InternalToolDefinition> = {
  get_employee_summary: {
    name: "get_employee_summary",
    description: "Fetch a role-masked summary for an employee by employee ID.",
    mode: "read",
    requiredRoles: ALL_ROLES,
    timeoutMs: 2000,
    inputSchema: {
      type: "object",
      properties: {
        employeeId: { type: "string", description: "Target employee ID (e.g. emp-101)" },
      },
      required: ["employeeId"],
    },
    zodInput: z.object({ employeeId: z.string().min(1).max(64) }),
    zodOutput: z.object({
      id: z.string(),
      name: z.string(),
      department: z.string(),
      title: z.string(),
      status: z.string(),
      salaryMasked: z.boolean(),
      baseSalary: z.number().nullable().optional(),
    }),
    handler: async (args, ctx) => {
      const emp = db.employees.find((e) => e.id === args.employeeId);
      if (!emp) throw new NotFoundError("Employee not found.");
      const safe = serializeEmployeeForViewer(emp, ctx.employeeId, ctx.role);
      return {
        id: safe.id,
        name: safe.name,
        department: safe.department,
        title: safe.title,
        status: safe.status,
        salaryMasked: safe.salaryMasked,
        baseSalary: safe.baseSalary ?? null,
      };
    },
  },

  get_leave_balance: {
    name: "get_leave_balance",
    description: "Retrieve current leave balances for the authenticated caller.",
    mode: "read",
    requiredRoles: ALL_ROLES,
    timeoutMs: 2000,
    inputSchema: {
      type: "object",
      properties: {
        leaveType: {
          type: "string",
          enum: ["Annual", "Sick", "Personal", "Parental"],
        },
      },
    },
    zodInput: z.object({
      leaveType: z.enum(["Annual", "Sick", "Personal", "Parental"]).optional(),
    }),
    zodOutput: z.object({
      employeeId: z.string(),
      balances: z.array(
        z.object({
          type: z.string(),
          remainingDays: z.number(),
          usedDays: z.number(),
        })
      ),
    }),
    handler: async (args, ctx) => {
      const all = getOrInitLeaveBalances(ctx.employeeId);
      const filtered = args.leaveType
        ? all.filter((b) => b.type === args.leaveType)
        : all;
      return {
        employeeId: ctx.employeeId,
        balances: filtered.map((b) => ({
          type: b.type,
          remainingDays: b.remainingDays,
          usedDays: b.usedDays,
        })),
      };
    },
  },

  search_hr_policies: {
    name: "search_hr_policies",
    description: "Search role-scoped HR policy chunks in the PeopleCore knowledge store.",
    mode: "read",
    requiredRoles: ALL_ROLES,
    timeoutMs: 3000,
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
      },
      required: ["query"],
    },
    zodInput: z.object({ query: z.string().min(2).max(200) }),
    zodOutput: z.object({
      matches: z.array(
        z.object({
          sourceId: z.string(),
          sourceReference: z.string(),
          content: z.string(),
        })
      ),
    }),
    handler: async (args, ctx) => {
      const chunks = retrievalService.retrieveRelevantChunks({
        tenantId: "tenant-default",
        role: ctx.role,
        query: String(args.query),
        topK: 3,
      });
      return {
        matches: chunks.map((c) => ({
          sourceId: c.sourceId,
          sourceReference: c.sourceReference,
          content: c.content,
        })),
      };
    },
  },

  create_mock_bank_export: {
    name: "create_mock_bank_export",
    description: "Generate a sandbox mock ACH bank export file for a payroll run.",
    mode: "write",
    requiredRoles: HR_PAYROLL_ADMIN_ROLES,
    timeoutMs: 3000,
    compensatingNote: "Void mock export batch ID in sandbox ledger if generated in error.",
    inputSchema: {
      type: "object",
      properties: {
        payrollRunId: { type: "string" },
        format: { type: "string", enum: ["csv", "json"] },
      },
      required: ["payrollRunId"],
    },
    zodInput: z.object({
      payrollRunId: z.string().min(1),
      format: z.enum(["csv", "json"]).default("csv"),
    }),
    zodOutput: z.object({
      exportId: z.string(),
      mode: z.literal("SANDBOX_MOCK"),
      checksum: z.string(),
      idempotentReplay: z.boolean(),
    }),
    handler: async (args, ctx) => {
      const { exportResult, idempotentReplay } =
        bankExportService.generateMockBankExport({
          payrollRunId: String(args.payrollRunId),
          format: (args.format as "csv" | "json") || "csv",
          idempotencyKey: ctx.idempotencyKey!,
          actorName: ctx.userName,
          actorRole: ctx.role,
        });
      return {
        exportId: exportResult.exportId,
        mode: exportResult.mode,
        checksum: exportResult.checksum,
        idempotentReplay,
      };
    },
  },

  send_sandbox_notification: {
    name: "send_sandbox_notification",
    description: "Send a sandbox mock email or calendar notification.",
    mode: "write",
    requiredRoles: ["manager", "hr_officer", "payroll_specialist", "administrator"],
    timeoutMs: 3000,
    compensatingNote: "Send follow-up cancellation notice in sandbox notification log.",
    inputSchema: {
      type: "object",
      properties: {
        recipientEmail: { type: "string" },
        subject: { type: "string" },
        body: { type: "string" },
        kind: { type: "string", enum: ["email", "calendar_invite"] },
      },
      required: ["recipientEmail", "subject", "body"],
    },
    zodInput: z.object({
      recipientEmail: z.string().email(),
      subject: z.string().min(2).max(150),
      body: z.string().min(2).max(1000),
      kind: z.enum(["email", "calendar_invite"]).default("email"),
    }),
    zodOutput: z.object({
      id: z.string(),
      mode: z.literal("SANDBOX_MOCK"),
      status: z.literal("SENT_MOCK"),
      idempotentReplay: z.boolean(),
    }),
    handler: async (args, ctx) => {
      const { record, idempotentReplay } =
        await emailCalendarService.sendSandboxNotification(
          {
            recipientEmail: String(args.recipientEmail),
            subject: String(args.subject),
            body: String(args.body),
            kind: (args.kind as "email" | "calendar_invite") || "email",
            idempotencyKey: ctx.idempotencyKey!,
          },
          ctx.userName,
          ctx.role
        );
      return {
        id: record.id,
        mode: record.mode,
        status: record.status,
        idempotentReplay,
      };
    },
  },
};

export const mcpToolRegistry = {
  listManifests(): MCPToolManifest[] {
    return Object.values(TOOL_DEFINITIONS).map((tool) => ({
      name: tool.name,
      description: tool.description,
      mode: tool.mode,
      requiredRoles: tool.requiredRoles,
      timeoutMs: tool.timeoutMs,
      inputSchema: tool.inputSchema,
    }));
  },

  async executeTool(params: {
    toolName: string;
    arguments: Record<string, unknown>;
    humanApproved?: boolean;
    idempotencyKey?: string;
    userId: string;
    employeeId: string;
    userName: string;
    role: Role;
  }) {
    const tool = TOOL_DEFINITIONS[params.toolName];
    if (!tool) {
      apiMetrics.recordToolCall("blocked");
      recordAuditEvent({
        actorName: params.userName,
        actorRole: params.role,
        action: "MCP_UNREGISTERED_TOOL_BLOCKED",
        targetEntity: `Tool:${params.toolName}`,
        metadataBadge: "AI Security",
      });
      throw new NotFoundError(`Tool '${params.toolName}' is not registered.`);
    }

    if (!tool.requiredRoles.includes(params.role)) {
      apiMetrics.recordToolCall("blocked");
      recordAuditEvent({
        actorName: params.userName,
        actorRole: params.role,
        action: "AUTHORIZATION_DENIED",
        targetEntity: `MCPTool:${tool.name}`,
        metadataBadge: "Security",
      });
      throw new ForbiddenError(
        `Role '${params.role}' is not authorized to execute tool '${tool.name}'.`
      );
    }

    assertSafeArguments(params.arguments);

    const parsedInput = tool.zodInput.safeParse(params.arguments);
    if (!parsedInput.success) {
      throw new BadRequestError(
        "Invalid tool arguments.",
        parsedInput.error.flatten().fieldErrors
      );
    }

    if (tool.mode === "write") {
      if (params.humanApproved !== true) {
        throw new ForbiddenError(
          `Write tool '${tool.name}' requires explicit humanApproved: true.`
        );
      }
      if (!params.idempotencyKey || params.idempotencyKey.trim().length < 4) {
        throw new BadRequestError(
          `Write tool '${tool.name}' requires a valid idempotencyKey.`
        );
      }
    }

    const rawOutput = await tool.handler(
      parsedInput.data as Record<string, unknown>,
      {
        userId: params.userId,
        employeeId: params.employeeId,
        userName: params.userName,
        role: params.role,
        idempotencyKey: params.idempotencyKey,
      }
    );

    const validatedOutput = tool.zodOutput.parse(rawOutput);

    if (tool.mode === "write") {
      recordAuditEvent({
        actorName: params.userName,
        actorRole: params.role,
        action: `MCP_WRITE_TOOL_EXECUTED:${tool.name}`,
        targetEntity: `Idempotency:${params.idempotencyKey} | Rollback:${tool.compensatingNote}`,
        metadataBadge: "MCP Governance",
      });
    }

    apiMetrics.recordToolCall("success");
    return {
      tool: tool.name,
      mode: tool.mode,
      output: validatedOutput,
    };
  },
};
