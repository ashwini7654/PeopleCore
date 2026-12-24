"use client";

import React from "react";
import { Lock } from "lucide-react";

type PillVariant =
  | "Approved"
  | "Present"
  | "Processed"
  | "Completed"
  | "Active"
  | "Pending"
  | "Pending Approval"
  | "Correction Pending"
  | "Self-Review Due"
  | "Late"
  | "On Leave"
  | "Rejected"
  | "At Risk"
  | "Locked"
  | "Onboarding"
  | "Offboarding"
  | "Overnight"
  | "On Track"
  | string;

const VARIANT_STYLES: Record<string, string> = {
  Approved: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  Present: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  Processed: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  Active: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  "On Track": "bg-brand-50 text-brand-700 border-brand-200/80",
  Pending: "bg-amber-50 text-amber-700 border-amber-200/80",
  "Pending Approval": "bg-amber-50 text-amber-700 border-amber-200/80",
  "Correction Pending": "bg-indigo-50 text-indigo-700 border-indigo-200/80",
  "Self-Review Due": "bg-amber-50 text-amber-700 border-amber-200/80",
  Late: "bg-amber-50 text-amber-700 border-amber-200/80",
  "On Leave": "bg-sky-50 text-sky-700 border-sky-200/80",
  Onboarding: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
  Offboarding: "bg-orange-50 text-orange-700 border-orange-200/80",
  Overnight: "bg-slate-900 text-indigo-200 border-slate-700",
  Rejected: "bg-rose-50 text-rose-700 border-rose-200/80",
  "At Risk": "bg-rose-50 text-rose-700 border-rose-200/80",
  Locked: "bg-slate-100 text-slate-700 border-slate-300",
};

export function StatusPill({ status }: { status: PillVariant }) {
  const classes =
    VARIANT_STYLES[status] ?? "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${classes}`}
    >
      {status === "Locked" && <Lock className="h-3 w-3" />}
      {status}
    </span>
  );
}

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="p-5 space-y-3 animate-pulse" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 bg-slate-100 rounded-xl w-full" />
      ))}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
      <div className="h-11 w-11 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">{description}</p>
    </div>
  );
}
