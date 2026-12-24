"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { CalendarCheck2, Check, Plus, X } from "lucide-react";
import { hrmsApi } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { LeaveType } from "@/types/hrms";

const leaveSchema = z
  .object({
    type: z.enum(["Annual", "Sick", "Personal", "Parental"]),
    startDate: z.string().min(1, "Start date is required."),
    endDate: z.string().min(1, "End date is required."),
    reason: z.string().min(5, "Please enter a reason (at least 5 characters)."),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "End date must be on or after the start date.",
    path: ["endDate"],
  });

export default function LeavePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const role = user?.role ?? "Employee";
  const canApprove =
    role === "Manager" || role === "HR Officer" || role === "Administrator";

  const [type, setType] = useState<LeaveType>("Annual");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const { data: balances = [] } = useQuery({
    queryKey: ["leaveBalances"],
    queryFn: () => hrmsApi.getLeaveBalances(),
  });

  const { data: requests = [] } = useQuery({
    queryKey: ["leaveRequests"],
    queryFn: () => hrmsApi.getLeaveRequests(),
  });

  const createMutation = useMutation({
    mutationFn: (input: { type: LeaveType; startDate: string; endDate: string; reason: string }) =>
      hrmsApi.createLeaveRequest(
        input,
        user?.name ?? "Jordan Taylor",
        user?.department ?? "Engineering",
        user?.employeeId ?? "emp-101"
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leaveRequests"] });
      queryClient.invalidateQueries({ queryKey: ["leaveBalances"] });
      setStartDate("");
      setEndDate("");
      setReason("");
      setApiError("");
      setSuccessMsg("Leave request submitted successfully.");
    },
    onError: (err: Error) => {
      setSuccessMsg("");
      setApiError(err.message);
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "Approved" | "Rejected" }) =>
      hrmsApi.reviewLeaveRequest(id, decision, user?.name ?? "Manager"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leaveRequests"] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    setSuccessMsg("");

    const result = leaveSchema.safeParse({ type, startDate, endDate, reason });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] || "form");
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setErrors({});
    createMutation.mutate(result.data);
  };

  const pendingQueue = requests.filter((r) => r.status === "Pending");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Leave Management</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Check your leave balances, submit time-off requests, and manage team approvals.
        </p>
      </div>

      {/* Balances */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {balances.map((bal) => (
          <div
            key={bal.type}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {bal.type} Leave
              </span>
              <CalendarCheck2 className="h-4 w-4 text-brand-600" />
            </div>
            <div className="mt-3 text-2xl font-bold text-slate-900">
              {bal.remainingDays}{" "}
              <span className="text-sm font-normal text-slate-500">
                / {bal.totalDays} days
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Used: {bal.usedDays}d • Pending: {bal.pendingDays}d
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Apply for Leave Form */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <Plus className="h-4 w-4 text-brand-600" />
            <h2 className="text-base font-bold text-slate-900">Apply for Leave</h2>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="leave-type" className="block text-xs font-semibold text-slate-700">
                Leave Type
              </label>
              <select
                id="leave-type"
                value={type}
                onChange={(e) => setType(e.target.value as LeaveType)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="Annual">Annual</option>
                <option value="Sick">Sick</option>
                <option value="Personal">Personal</option>
                <option value="Parental">Parental</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="leave-start" className="block text-xs font-semibold text-slate-700">
                  Start Date
                </label>
                <input
                  id="leave-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                {errors.startDate && (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {errors.startDate}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="leave-end" className="block text-xs font-semibold text-slate-700">
                  End Date
                </label>
                <input
                  id="leave-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                {errors.endDate && (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {errors.endDate}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="leave-reason" className="block text-xs font-semibold text-slate-700">
                Reason
              </label>
              <textarea
                id="leave-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Briefly describe your leave request..."
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              {errors.reason && (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {errors.reason}
                </p>
              )}
            </div>

            {apiError && (
              <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 p-2.5 rounded-xl">
                {apiError}
              </p>
            )}
            {successMsg && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 p-2.5 rounded-xl">
                {successMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={createMutation.isPending}
              className="w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors"
            >
              Submit Leave Request
            </button>
          </form>
        </div>

        {/* Requests & Manager Approval Queue */}
        <div className="lg:col-span-2 space-y-6">
          {canApprove && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900 mb-4">
                Manager Approval Queue ({pendingQueue.length})
              </h2>
              {pendingQueue.length === 0 ? (
                <p className="text-sm text-slate-500">All pending requests have been reviewed.</p>
              ) : (
                <div className="space-y-3">
                  {pendingQueue.map((req) => (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {req.employeeName} • {req.type} ({req.days}d)
                        </div>
                        <div className="text-xs text-slate-500">
                          {req.startDate} to {req.endDate} — {req.reason}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            reviewMutation.mutate({ id: req.id, decision: "Approved" })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            reviewMutation.mutate({ id: req.id, decision: "Rejected" })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Request History */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">Leave Requests History</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {requests.map((req) => (
                <div key={req.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {req.employeeName} — {req.type} ({req.days} day{req.days > 1 ? "s" : ""})
                    </div>
                    <div className="text-xs text-slate-500">
                      {req.startDate} to {req.endDate} • {req.reason}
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
        </div>
      </div>
    </div>
  );
}
