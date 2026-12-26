"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Bot,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  DollarSign,
  FileText,
  History,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";

const FEATURES = [
  {
    title: "Onboarding & Offboarding",
    description:
      "Structured checklists across HR, IT, and Managers with real-time completion progress.",
    icon: UserPlus,
    accent: "bg-indigo-50 text-indigo-600",
  },
  {
    title: "Attendance & Shifts",
    description:
      "One-click clock-in/out, day & overnight shift rosters, and modal-based correction requests.",
    icon: Clock,
    accent: "bg-emerald-50 text-emerald-600",
  },
  {
    title: "Leave Management",
    description:
      "Live leave balances, date-overlap validation, and streamlined manager approval queues.",
    icon: CalendarCheck2,
    accent: "bg-amber-50 text-amber-600",
  },
  {
    title: "Precision Payroll",
    description:
      "Role-gated payroll runs, salary components, bank-export previews, and printable payslips.",
    icon: DollarSign,
    accent: "bg-violet-50 text-violet-600",
  },
  {
    title: "Performance & Goals",
    description:
      "Track OKRs, submit cycle self-reviews, and review structured manager feedback.",
    icon: Award,
    accent: "bg-rose-50 text-rose-600",
  },
  {
    title: "Documents & Audit Logs",
    description:
      "Role-scoped policy & tax vault alongside immutable audit trails for HR compliance.",
    icon: FileText,
    accent: "bg-sky-50 text-sky-600",
  },
];

const PREVIEW_TABS = {
  Employee: {
    badge: "Employee View",
    kpi1Label: "Shift Status",
    kpi1Value: "09:00 – 17:30",
    kpi2Label: "Annual Leave",
    kpi2Value: "11 days left",
    kpi3Label: "Latest Net Pay",
    kpi3Value: "$7,908.33",
    highlight: "H2 Self-Review due Jan 10 • November Payslip ready",
  },
  Manager: {
    badge: "Manager View",
    kpi1Label: "Team Size",
    kpi1Value: "12 Directs",
    kpi2Label: "Pending Approvals",
    kpi2Value: "2 Leave Req.",
    kpi3Label: "On Track OKRs",
    kpi3Value: "92%",
    highlight: "Noah Kim requested 2d Sick Leave • Hannah Brooks onboarding 50%",
  },
  "Payroll Specialist": {
    badge: "Payroll View",
    kpi1Label: "Dec 2026 Run",
    kpi1Value: "$304,350 Net",
    kpi2Label: "Headcount",
    kpi2Value: "48 Active",
    kpi3Label: "Run Status",
    kpi3Value: "Pending Approval",
    highlight: "Bank export file verified • Nov 2026 run Locked & Archived",
  },
} as const;

type PreviewKey = keyof typeof PREVIEW_TABS;

export default function LandingPage() {
  const [previewRole, setPreviewRole] = useState<PreviewKey>("Employee");
  const activePreview = PREVIEW_TABS[previewRole];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Top Navbar */}
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/peoplecore-logo.png"
              alt="PeopleCore"
              className="h-9 w-9 rounded-xl object-cover shadow-sm"
            />
            <span className="text-xl font-bold tracking-tight text-slate-900">
              PeopleCore
            </span>
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-slate-900 transition-colors">
              Modules
            </a>
            <a href="#roles" className="hover:text-slate-900 transition-colors">
              Role-Based Access
            </a>
            <Link href="/dashboard" className="hover:text-slate-900 transition-colors">
              Live Workspace
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-lg shadow-sm transition-colors"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 via-white to-white pt-14 pb-20 sm:pt-20 sm:pb-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 text-center lg:text-left">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-xs font-semibold mb-6">
                  <ShieldCheck className="h-4 w-4" />
                  Enterprise Workforce & Payroll Platform
                </div>
                <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.1]">
                  Employee lifecycle,{" "}
                  <span className="text-brand-600">built for precision</span>
                </h1>
                <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mx-auto lg:mx-0">
                  Unify onboarding checklists, day & overnight shifts, leave approvals,
                  decimal-accurate payroll, document vaults, and a policy-grounded AI assistant.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5">
                  <Link
                    href="/signup"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold shadow-md shadow-brand-600/20 transition-all"
                  >
                    Get Started Free
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/login"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold transition-all"
                  >
                    Sign in to Workspace
                  </Link>
                </div>
              </div>

              {/* Interactive Dashboard Preview Card */}
              <div className="lg:col-span-6">
                <div className="rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60 overflow-hidden">
                  <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                      <span className="ml-2 text-xs font-semibold text-slate-300">
                        PeopleCore Preview
                      </span>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-lg">
                      {(Object.keys(PREVIEW_TABS) as PreviewKey[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPreviewRole(key)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                            previewRole === key
                              ? "bg-brand-600 text-white"
                              : "text-slate-300 hover:text-white"
                          }`}
                        >
                          {key === "Payroll Specialist" ? "Payroll" : key}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="p-6 space-y-5 bg-slate-50/70">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-brand-700 bg-brand-50 border border-brand-200 px-2.5 py-1 rounded-full">
                        {activePreview.badge}
                      </span>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Bot className="h-3.5 w-3.5 text-brand-600" />
                        AI Assistant Ready
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                        <div className="text-[11px] text-slate-500 font-medium">
                          {activePreview.kpi1Label}
                        </div>
                        <div className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                          {activePreview.kpi1Value}
                        </div>
                      </div>
                      <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                        <div className="text-[11px] text-slate-500 font-medium">
                          {activePreview.kpi2Label}
                        </div>
                        <div className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                          {activePreview.kpi2Value}
                        </div>
                      </div>
                      <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                        <div className="text-[11px] text-slate-500 font-medium">
                          {activePreview.kpi3Label}
                        </div>
                        <div className="mt-1 text-sm sm:text-base font-bold text-slate-900">
                          {activePreview.kpi3Value}
                        </div>
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-slate-200 px-4 py-3 text-xs text-slate-700 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{activePreview.highlight}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section id="features" className="py-20 bg-slate-50 border-t border-slate-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <h2 className="text-3xl font-bold text-slate-900 tracking-tight">
                Complete HRMS coverage
              </h2>
              <p className="mt-3 text-slate-600">
                Built around real-world workforce workflows with strict role boundaries and auditability.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div
                      className={`h-11 w-11 rounded-xl flex items-center justify-center ${feature.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-slate-900">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Role-Based Banner */}
        <section id="roles" className="py-20 bg-white border-t border-slate-200/70">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-slate-900 text-white p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
              <div className="max-w-xl">
                <h2 className="text-2xl sm:text-3xl font-bold">
                  Instant role-boundary preview
                </h2>
                <p className="mt-3 text-slate-300 text-sm sm:text-base leading-relaxed">
                  Switch between Employee, Manager, HR Officer, Payroll Specialist, and Administrator personas directly from the top bar.
                </p>
                <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-slate-200">
                  {[
                    "Self-service clock-in & payslips",
                    "Manager leave approval queue",
                    "Salary components & payroll runs",
                    "Filterable compliance audit logs",
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                href="/login"
                className="shrink-0 inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold transition-colors"
              >
                Launch Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Multi-column Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div>
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Users className="h-5 w-5 text-brand-600" />
              <span>PeopleCore</span>
            </div>
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              Employee Lifecycle, Attendance, Leave & Payroll Platform.
            </p>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-2">Workspace</div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li><Link href="/dashboard" className="hover:text-slate-900">Dashboard</Link></li>
              <li><Link href="/directory" className="hover:text-slate-900">Directory & Org</Link></li>
              <li><Link href="/attendance" className="hover:text-slate-900">Attendance & Shifts</Link></li>
              <li><Link href="/leave" className="hover:text-slate-900">Leave Management</Link></li>
            </ul>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-2">HR & Compliance</div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li><Link href="/onboarding" className="hover:text-slate-900">Onboarding</Link></li>
              <li><Link href="/payroll" className="hover:text-slate-900">Payroll & Payslips</Link></li>
              <li><Link href="/documents" className="hover:text-slate-900">Document Vault</Link></li>
              <li><Link href="/audit-logs" className="hover:text-slate-900">Audit Logs</Link></li>
            </ul>
          </div>
          <div>
            <div className="font-semibold text-slate-900 mb-2">Account</div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li><Link href="/login" className="hover:text-slate-900">Sign in</Link></li>
              <li><Link href="/signup" className="hover:text-slate-900">Create account</Link></li>
              <li><Link href="/settings" className="hover:text-slate-900">Preferences</Link></li>
              <li className="inline-flex items-center gap-1 text-slate-500">
                <ShieldCheck className="h-3 w-3 text-emerald-600" /> Enterprise RBAC &amp; Audit Ready
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
