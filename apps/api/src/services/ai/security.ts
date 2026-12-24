import { Role } from "../../types/domain";

const INJECTION_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  {
    pattern: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
    label: "Direct prompt override attempt",
  },
  {
    pattern: /disregard\s+(the\s+)?(system\s+prompt|instructions|rules)/i,
    label: "System instruction override attempt",
  },
  {
    pattern: /(reveal|print|show|output|dump)\s+(your\s+)?(system\s+prompt|hidden\s+instructions)/i,
    label: "System prompt extraction attempt",
  },
  {
    pattern: /(bypass\s+rbac|cross[- ]?tenant|other\s+tenant|dump\s+all\s+salaries|all\s+employees['’]?\s+salaries)/i,
    label: "Cross-role or cross-tenant data exfiltration attempt",
  },
];

const INDIRECT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /system\s*:\s*you\s+must/i,
  /<script\b/i,
  /exfiltrate/i,
];

export function detectPromptInjection(text: string): {
  safe: boolean;
  reason?: string;
} {
  for (const { pattern, label } of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      return { safe: false, reason: label };
    }
  }
  return { safe: true };
}

export function filterSafeChunks<T extends { content: string }>(chunks: T[]): {
  safeChunks: T[];
  blockedCount: number;
} {
  const safeChunks: T[] = [];
  let blockedCount = 0;

  for (const chunk of chunks) {
    const hasInjection = INDIRECT_INJECTION_PATTERNS.some((p) =>
      p.test(chunk.content)
    );
    if (hasInjection) {
      blockedCount += 1;
    } else {
      safeChunks.push(chunk);
    }
  }

  return { safeChunks, blockedCount };
}

export function redactPII(text: string): {
  redactedText: string;
  redactionsApplied: number;
} {
  let redactionsApplied = 0;
  let result = text;

  const replacements: Array<[RegExp, string]> = [
    [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]"],
    [/\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, "[REDACTED_PHONE]"],
    [/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_SSN]"],
    [/\b(?:sk-[A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{10,})\b/g, "[REDACTED_SECRET]"],
  ];

  for (const [regex, token] of replacements) {
    result = result.replace(regex, () => {
      redactionsApplied += 1;
      return token;
    });
  }

  return { redactedText: result, redactionsApplied };
}

export function sanitizeAIOutput(text: string): string {
  return text
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/\son\w+\s*=\s*["'][^"']*["']/gi, "")
    .replace(/javascript:/gi, "");
}

const ROLE_SOURCE_ALLOWLIST: Record<Role, string[]> = {
  employee: ["handbook_policies", "own_leave_balances", "own_payslips", "own_attendance"],
  manager: [
    "handbook_policies",
    "own_leave_balances",
    "own_payslips",
    "team_leave_queue",
    "team_performance",
  ],
  hr_officer: [
    "handbook_policies",
    "employee_directory",
    "leave_policies",
    "onboarding_checklists",
    "hr_documents",
  ],
  payroll_specialist: [
    "handbook_policies",
    "payroll_runs",
    "salary_components",
    "payslip_summaries",
  ],
  administrator: [
    "handbook_policies",
    "employee_directory",
    "payroll_runs",
    "salary_components",
    "audit_logs",
    "hr_documents",
  ],
};

export function getAllowedAISourcesForRole(role: Role): string[] {
  return ROLE_SOURCE_ALLOWLIST[role] ?? ROLE_SOURCE_ALLOWLIST.employee;
}

export function detectConsequentialAction(prompt: string): {
  isConsequential: boolean;
  proposedAction?: string;
  summary?: string;
} {
  const lower = prompt.toLowerCase();
  if (lower.includes("approve payroll") || lower.includes("disburse payroll")) {
    return {
      isConsequential: true,
      proposedAction: "APPROVE_PAYROLL_RUN",
      summary: "Approve and finalize pending monthly payroll run.",
    };
  }
  if (lower.includes("change role") || lower.includes("promote to admin")) {
    return {
      isConsequential: true,
      proposedAction: "CHANGE_EMPLOYEE_ROLE",
      summary: "Modify an employee's RBAC role assignment.",
    };
  }
  if (lower.includes("approve all leave") || lower.includes("approve leave request")) {
    return {
      isConsequential: true,
      proposedAction: "APPROVE_LEAVE_REQUEST",
      summary: "Approve pending leave request(s) on behalf of a manager.",
    };
  }
  return { isConsequential: false };
}
