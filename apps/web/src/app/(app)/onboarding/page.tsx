"use client";

import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, UserPlus } from "lucide-react";
import { StatusPill, TableSkeleton } from "@/components/ui/status-pill";
import { hrmsApi } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { HR_ADMIN_ROLES } from "@/types/hrms";

export default function OnboardingPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const role = user?.role ?? "Employee";
  const isHRAdmin = HR_ADMIN_ROLES.includes(role) || role === "Manager";

  const { data: cases = [], isLoading } = useQuery({
    queryKey: ["onboardingCases"],
    queryFn: () => hrmsApi.getOnboardingCases(),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ caseId, itemId }: { caseId: string; itemId: string }) =>
      hrmsApi.toggleOnboardingItem(caseId, itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["onboardingCases"] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Onboarding & Offboarding</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Track new-hire readiness and offboarding checklists across HR, IT, and Managers.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-xs font-semibold self-start">
          <UserPlus className="h-3.5 w-3.5" />
          {isHRAdmin ? "Checklist Management Enabled" : "Employee View"}
        </span>
      </div>

      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {cases.map((c) => {
            const completedCount = c.items.filter((i) => i.completed).length;
            const pct = Math.round((completedCount / c.items.length) * 100);

            return (
              <div
                key={c.id}
                className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        {c.employeeName}
                      </h2>
                      <span className="text-xs text-slate-400">({c.employeeCode})</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {c.title} • {c.department} • Target: {c.targetDate}
                    </p>
                  </div>
                  <StatusPill status={c.type} />
                </div>

                {/* Progress Bar */}
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                    <span>
                      {completedCount} of {c.items.length} tasks completed
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-brand-600 rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Checklist Items */}
                <div className="divide-y divide-slate-100">
                  {c.items.map((item) => {
                    const canToggle = isHRAdmin || item.owner === "Employee";
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!canToggle || toggleMutation.isPending}
                        onClick={() =>
                          toggleMutation.mutate({ caseId: c.id, itemId: item.id })
                        }
                        className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 px-2 rounded-xl transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <div className="flex items-center gap-3">
                          {item.completed ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Circle className="h-4 w-4 text-slate-300 shrink-0" />
                          )}
                          <div>
                            <div
                              className={`text-sm font-medium ${
                                item.completed
                                  ? "line-through text-slate-400"
                                  : "text-slate-900"
                              }`}
                            >
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Owner: {item.owner} • Due: {item.dueLabel}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
