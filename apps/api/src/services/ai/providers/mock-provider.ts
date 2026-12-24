import { AISourceCitation, Role } from "../../../types/domain";

export interface LLMCompletionResult {
  answer: string;
  sources: AISourceCitation[];
  model: string;
}

const KB: Array<{ keywords: string[]; answer: string; sources: AISourceCitation[] }> = [
  {
    keywords: ["leave", "balance", "pto", "vacation", "sick"],
    answer:
      "Full-time employees receive 20 Annual Leave days, 10 Sick Leave days, and 5 Personal days per year. Date overlaps are validated automatically before routing to your manager.",
    sources: [
      {
        title: "PeopleCore Leave Policy",
        section: "Section 3.1 — Annual & Sick Leave Entitlements",
        excerpt: "20 Annual, 10 Sick, and 5 Personal days per calendar year.",
      },
    ],
  },
  {
    keywords: ["payroll", "payslip", "salary", "tax", "pay"],
    answer:
      "Payroll is processed on the last business day of each month. Itemized payslips include Base Salary, stipends, Federal/State taxes, and benefit deductions.",
    sources: [
      {
        title: "Payroll & Compensation Guide",
        section: "Section 2.4 — Monthly Pay Schedule",
        excerpt: "Disbursement occurs on the final business day of each month.",
      },
    ],
  },
  {
    keywords: ["shift", "attendance", "clock", "overnight", "correction"],
    answer:
      "Standard Hybrid shifts run 09:00–17:30 Mon–Fri, while overnight SRE shifts run 22:00–06:00. Missed punches can be corrected via Attendance Correction Requests.",
    sources: [
      {
        title: "Attendance & Shift Policy",
        section: "Section 1.2 — Core Hours & Overnight Shifts",
        excerpt: "Correction requests are reviewed by your direct manager.",
      },
    ],
  },
];

export async function runMockLLMProvider(
  prompt: string,
  role: Role,
  simulateError?: boolean
): Promise<LLMCompletionResult> {
  if (simulateError || prompt.toLowerCase().includes("[simulate-error]")) {
    throw new Error("Simulated upstream LLM provider failure.");
  }

  const lower = prompt.toLowerCase();
  const match = KB.find((entry) => entry.keywords.some((kw) => lower.includes(kw)));

  if (match) {
    return {
      answer: match.answer,
      sources: match.sources,
      model: "peoplecore-mock-v1",
    };
  }

  return {
    answer: `As a ${role} in PeopleCore, you can ask about leave balances, payroll schedules, shift policies, or performance cycles.`,
    sources: [
      {
        title: "PeopleCore Employee Handbook",
        section: "Quick Start Guide",
        excerpt: "Overview of self-service and role-based HRMS capabilities.",
      },
    ],
    model: "peoplecore-mock-v1",
  };
}
