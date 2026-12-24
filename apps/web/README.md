# PeopleCore Web (`apps/web`)

Frontend application for **PeopleCore**, an Employee Lifecycle, Attendance, Leave & Payroll Platform (HRMS / Workforce Management).

## Tech Stack

- **Framework**: Next.js (App Router), React, TypeScript
- **Styling**: Tailwind CSS
- **Data Fetching & Caching**: TanStack Query (`@tanstack/react-query`)
- **Validation**: Zod
- **Icons**: Lucide React
- **Testing**: Vitest + React Testing Library (`jsdom`)

## Folder Structure

```text
apps/web/
├── src/
│   ├── app/
│   │   ├── page.tsx                  # Public landing page
│   │   ├── login/page.tsx            # Login with Zod validation & role selection
│   │   ├── signup/page.tsx           # Signup with Zod validation
│   │   └── (app)/
│   │       ├── layout.tsx            # Authenticated shell (sidebar, topbar, AI drawer)
│   │       ├── dashboard/page.tsx    # Role-aware KPI overview & clock-in/out
│   │       ├── directory/page.tsx    # Employee directory & department org cards
│   │       ├── attendance/page.tsx   # Shift schedule, logs, correction form
│   │       ├── leave/page.tsx        # Balances, overlap-validated form, manager queue
│   │       ├── payroll/page.tsx      # Role-gated payroll runs & printable payslips
│   │       ├── performance/page.tsx  # Goals, self-review & manager feedback
│   │       └── settings/page.tsx     # Profile & notification preferences
│   ├── components/
│   │   ├── providers.tsx             # QueryClientProvider + AuthProvider
│   │   └── ai-assistant-drawer.tsx   # Slide-over AI Assistant with sources & feedback
│   ├── lib/
│   │   ├── api/client.ts             # Service layer (isolated for Express swap)
│   │   ├── auth/auth-context.tsx     # Client-side auth & demo role switcher
│   │   ├── ai/assistant-service.ts   # Streaming mock AI service + fallback
│   │   └── mock-data.ts              # Synthetic employee, payroll & HR datasets
│   ├── types/hrms.ts                 # Shared domain types
│   └── __tests__/                    # Vitest + React Testing Library suites
└── package.json
```

## Design Decisions

- **Service Isolation**: All data reads and mutations go through `src/lib/api/client.ts` (`hrmsApi`) so UI components can be connected to the Express backend in the next phase without component rewrites.
- **Role-Based Views**: The `AuthProvider` supports instant role switching (`Employee`, `Manager`, `HR Officer`, `Payroll Specialist`, `Administrator`) to preview role-gated features such as Manager Leave Approvals and Payroll Run Administration.
- **AI Resilience**: `NEXT_PUBLIC_AI_ENABLED` controls the PeopleCore AI Assistant drawer. When disabled or encountering an error, core HRMS workflows remain unaffected.

## Local Development & Testing

From `apps/web` (or via root workspace scripts):

```bash
# Run development server
npm run dev

# Production build
npm run build

# Run unit & component tests
npm test

# Typecheck
npm run typecheck
```
