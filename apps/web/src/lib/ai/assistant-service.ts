import { getAccessToken, tryApiRequest } from "@/lib/api/http";
import { AISourceReference, UserRole } from "@/types/hrms";

export interface AIStreamCallbacks {
  onChunk: (partialText: string) => void;
  onComplete: (fullText: string, sources: AISourceReference[]) => void;
  onError: (errorMessage: string) => void;
}

export function isAIEnabled(): boolean {
  const flag = process.env.NEXT_PUBLIC_AI_ENABLED;
  if (flag === "false" || flag === "0") {
    return false;
  }
  return true;
}

interface KnowledgeEntry {
  keywords: string[];
  answer: string;
  sources: AISourceReference[];
}

const HANDBOOK_KB: KnowledgeEntry[] = [
  {
    keywords: ["leave", "balance", "pto", "vacation", "sick", "holiday"],
    answer:
      "You currently have 11 Annual Leave days remaining (7 used, 2 pending out of 20), 8 Sick Leave days remaining, and 4 Personal days. Full-time employees receive 20 Annual, 10 Sick, and 5 Personal days per year with automatic date-overlap checks.",
    sources: [
      {
        title: "PeopleCore Leave Policy",
        section: "Section 3.1 — Annual & Sick Leave Entitlements",
        excerpt: "20 Annual days, 10 Sick days, and 5 Personal days per year with overlap checks.",
      },
      {
        title: "Employee Handbook",
        section: "Chapter 4 — Time Off & Holidays",
        excerpt: "Manager approval is routed automatically via the Leave Queue.",
      },
    ],
  },
  {
    keywords: ["payroll", "payslip", "summarize", "salary", "tax", "pay", "deduction", "401k"],
    answer:
      "Your latest November 2026 payslip shows $10,833.33 Gross Pay ($9,833.33 Base + $250 Hybrid Stipend + $750 On-Call), $2,925.00 in total taxes & deductions (Federal/State tax, Health & Dental, 3% 401k), and $7,908.33 Net Pay.",
    sources: [
      {
        title: "Payslip Summary (Nov 2026)",
        section: "Earnings & Statutory Deductions",
        excerpt: "Net Take-Home Pay: $7,908.33 USD disbursed on 2026-11-30.",
      },
      {
        title: "Payroll & Compensation Guide",
        section: "Section 2.4 — Monthly Pay Schedule",
        excerpt: "Disbursement occurs on the final business day of each month.",
      },
    ],
  },
  {
    keywords: ["draft", "self-review", "performance", "review", "goal", "okr", "feedback"],
    answer:
      "Draft H2 Self-Review: 'In H2 2026, I delivered 85% of the PeopleCore Self-Service Portal v2 milestone, reduced CI/CD build & test cycles under 4 minutes (100% complete), and mentored 2 engineers through Q4 onboarding. Next cycle, I aim to lead cross-module API integration.'",
    sources: [
      {
        title: "Performance & Growth Handbook",
        section: "Section 5.1 — Bi-Annual Review Cycles",
        excerpt: "H2 self-reviews are due January 10.",
      },
      {
        title: "Active OKRs Summary",
        section: "H2 2026 Goals",
        excerpt: "2 On Track, 1 Completed (CI/CD optimization).",
      },
    ],
  },
  {
    keywords: ["attendance", "shift", "clock", "late", "correction", "hours", "overnight"],
    answer:
      "Standard Hybrid shifts run 09:00 to 17:30, Monday through Friday (SRE Night Watch runs 22:00–06:00 overnight). If you miss a punch, click 'Request Correction' on the Attendance page to submit an adjustment for manager approval.",
    sources: [
      {
        title: "Attendance & Shift Policy",
        section: "Section 1.2 — Core Hours & Overnight Shifts",
        excerpt: "Core hybrid schedule is 09:00–17:30; overnight shifts are marked on the roster.",
      },
    ],
  },
];

function findGroundedResponse(prompt: string, role: UserRole): { text: string; sources: AISourceReference[] } {
  const lower = prompt.toLowerCase();
  const match = HANDBOOK_KB.find((entry) =>
    entry.keywords.some((kw) => lower.includes(kw))
  );

  if (match) {
    return {
      text: match.answer,
      sources: match.sources,
    };
  }

  return {
    text: `As a ${role} in PeopleCore, you can manage your daily workflow from the left navigation: check shifts in Attendance, submit or review time off in Leave, view compensation in Payroll, and track goals in Performance. Ask me about leave policies, payroll dates, shift hours, or review cycles for policy-grounded answers.`,
    sources: [
      {
        title: "PeopleCore Employee Handbook",
        section: "Quick Start & Role Guide",
        excerpt: "Overview of self-service and role-based HRMS capabilities.",
      },
    ],
  };
}

export async function streamAssistantResponse(
  prompt: string,
  role: UserRole,
  signal: AbortSignal,
  callbacks: AIStreamCallbacks,
  options?: { simulateError?: boolean }
): Promise<void> {
  if (!isAIEnabled()) {
    callbacks.onError(
      "AI Assistant is currently disabled (NEXT_PUBLIC_AI_ENABLED=false). Core HRMS workflows remain fully available."
    );
    return;
  }

  if (options?.simulateError || prompt.toLowerCase().includes("[simulate-error]")) {
    await new Promise((r) => setTimeout(r, 150));
    callbacks.onError(
      "The AI service is temporarily unreachable. You can continue using all HRMS modules normally."
    );
    return;
  }

  let { text, sources } = findGroundedResponse(prompt, role);

  if (getAccessToken()) {
    const live = await tryApiRequest<{
      answer: string;
      sources?: AISourceReference[];
    }>("/api/v1/ai/assistant", {
      method: "POST",
      body: JSON.stringify({ prompt }),
      signal,
    });
    if (live.ok) {
      if (live.data.answer) {
        text = live.data.answer;
        if (live.data.sources && live.data.sources.length > 0) {
          sources = live.data.sources;
        }
      }
    } else if (!live.unreachable && live.message) {
      callbacks.onError(live.message);
      return;
    }
  }

  const words = text.split(" ");
  let accumulated = "";

  for (let i = 0; i < words.length; i++) {
    if (signal.aborted) {
      return;
    }
    accumulated = i === 0 ? words[i] : `${accumulated} ${words[i]}`;
    callbacks.onChunk(accumulated);
    await new Promise((resolve) => setTimeout(resolve, 18));
  }

  if (!signal.aborted) {
    callbacks.onComplete(text, sources);
  }
}
