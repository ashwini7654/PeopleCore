"use client";

import React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Award,
  CalendarCheck2,
  Clock,
  DollarSign,
  Play,
  Square,
  Users,
} from "lucide-react";
import { hrmsApi } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { PAYROLL_ADMIN_ROLES } from "@/types/hrms";

export default function DashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const role = user?.role ?? "Employee";

  const { data: clockState } = useQuery({
    queryKey: ["clockState"],
    queryFn: () => hrmsApi.getClockState(),
  });

  const { data: shift } = useQuery({
    queryKey: ["shiftSchedule"],
    queryFn: () => hrmsApi.getShiftSchedule(),
  });

  const { data: leaveBalances = [] } = useQuery({
    queryKey: ["leaveBalances"],
    queryFn: () => hrmsApi.getLeaveBalances(),
  });

  const { data: leaveRequests = [] } = useQuery({
    queryKey: ["leaveRequests"],
    queryFn: () => hrmsApi.getLeaveRequests(),
  });

  const { data: payslips = [] } = useQuery({
    queryKey: ["payslips"],
    queryFn: () => hrmsApi.getPayslips(),
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ["reviews"],
    queryFn: () => hrmsApi.getReviews(),
  });

  const clockMutation = useMutation({
    mutationFn: () => hrmsApi.toggleClock(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clockState"] });
      queryClient.invalidateQueries({ queryKey: ["attendanceLogs"] });
    },
  });

  const annualRemaining =
    leaveBalances.find((b) => b.type === "Annual")?.remainingDays ?? 0;
  const pendingLeaves = leaveRequests.filter((r) => r.status === "Pending");
  const latestPayslip = payslips[0];
  const upcomingReview = reviews[0];
  const isPayrollAdmin = PAYROLL_ADMIN_ROLES.includes(role);
  const isManagerOrHR =
    role === "Manager" || role === "HR Officer" || role === "Administrator";

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back, {user?.name?.split(" ")[0] ?? "Jordan"}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {role} Dashboard • {user?.department ?? "Engineering"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => clockMutation.mutate()}
            disabled={clockMutation.isPending}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition-colors ${
              clockState?.clockedIn
                ? "bg-rose-600 hover:bg-rose-700 text-white"
                : "bg-emerald-600 hover:bg-emerald-700 text-white"
            }`}
          >
            {clockState?.clockedIn ? (
              <>
                <Square className="h-4 w-4 fill-current" />
                Clock Out ({clockState.clockInTime})
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                Clock In for Shift
              </>
            )}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Today&apos;s Shift
            </span>
            <Clock className="h-4 w-4 text-brand-600" />
          </div>
          <div className="mt-3 text-xl font-bold text-slate-900">
            {shift ? `${shift.startTime} – ${shift.endTime}` : "09:00 – 17:30"}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {clockState?.clockedIn
              ? `Clocked in at ${clockState.clockInTime}`
              : "Not clocked in yet"}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Annual Leave Left
            </span>
            <CalendarCheck2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-3 text-xl font-bold text-slate-900">
            {annualRemaining} days
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {pendingLeaves.length} pending request(s)
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Latest Net Pay
            </span>
            <DollarSign className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-3 text-xl font-bold text-slate-900">
            {latestPayslip
              ? `$${latestPayslip.netPay.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}`
              : "—"}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {latestPayslip?.periodLabel ?? "No payslip yet"}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Performance Cycle
            </span>
            <Award className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-3 text-xl font-bold text-slate-900">
            {upcomingReview?.status ?? "On Track"}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {upcomingReview?.cycle ?? "H2 2026"}
          </p>
        </div>
      </div>

      {/* Role-Aware Action Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pending Leave & Quick Actions */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">
              {isManagerOrHR ? "Team Leave Requests" : "My Recent Leave Status"}
            </h2>
            <Link
              href="/leave"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              Manage Leave
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {leaveRequests.slice(0, 4).map((req) => (
              <div key={req.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {req.employeeName} • {req.type} Leave
                  </div>
                  <div className="text-xs text-slate-500">
                    {req.startDate} to {req.endDate} ({req.days}d) — {req.reason}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                    req.status === "Approved"
                      ? "bg-emerald-50 text-emerald-700"
                      : req.status === "Rejected"
                      ? "bg-rose-50 text-rose-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Shortcuts & Role Panel */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-900">Quick Shortcuts</h2>
          <div className="space-y-2.5">
            <Link
              href="/payroll"
              className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-brand-300 hover:bg-brand-50/40 transition-colors"
            >
              <div className="flex items-center gap-3">
                <DollarSign className="h-4 w-4 text-brand-600" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {isPayrollAdmin ? "Payroll Run & Payslips" : "View Recent Payslip"}
                  </div>
                  <div className="text-xs text-slate-500">
                    {latestPayslip?.periodLabel}
                  </div>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 text-slate-400" />
            </Link>

            <Link
              href="/performance"
              className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-brand-300 hover:bg-brand-50/40 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Award className="h-4 w-4 text-amber-600" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Upcoming Review
                  </div>
                  <div className="text-xs text-slate-500">
                    {upcomingReview?.cycle}
                  </div>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 text-slate-400" />
            </Link>

            <Link
              href="/directory"
              className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-brand-300 hover:bg-brand-50/40 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Users className="h-4 w-4 text-emerald-600" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Team Directory
                  </div>
                  <div className="text-xs text-slate-500">
                    Browse departments & org
                  </div>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 text-slate-400" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
