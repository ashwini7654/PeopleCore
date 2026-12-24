"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Calendar, Clock, Edit3, Moon, Play, Square, Sun, X } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import { hrmsApi } from "@/lib/api/client";

const correctionSchema = z.object({
  date: z.string().min(1, "Please select a date."),
  requestedClockIn: z.string().min(1, "Clock-in time is required."),
  requestedClockOut: z.string().min(1, "Clock-out time is required."),
  reason: z.string().min(5, "Please provide a brief reason (at least 5 characters)."),
});

export default function AttendancePage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [date, setDate] = useState("2026-12-22");
  const [requestedClockIn, setRequestedClockIn] = useState("09:00");
  const [requestedClockOut, setRequestedClockOut] = useState("17:30");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submittedMsg, setSubmittedMsg] = useState("");

  const { data: shift } = useQuery({
    queryKey: ["shiftSchedule"],
    queryFn: () => hrmsApi.getShiftSchedule(),
  });

  const { data: shiftRoster = [] } = useQuery({
    queryKey: ["shiftRoster"],
    queryFn: () => hrmsApi.getShiftRoster(),
  });

  const { data: clockState } = useQuery({
    queryKey: ["clockState"],
    queryFn: () => hrmsApi.getClockState(),
  });

  const { data: logs = [] } = useQuery({
    queryKey: ["attendanceLogs"],
    queryFn: () => hrmsApi.getAttendanceLogs(),
  });

  const clockMutation = useMutation({
    mutationFn: () => hrmsApi.toggleClock(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clockState"] });
      queryClient.invalidateQueries({ queryKey: ["attendanceLogs"] });
    },
  });

  const correctionMutation = useMutation({
    mutationFn: hrmsApi.submitAttendanceCorrection,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attendanceLogs"] });
      setReason("");
      setModalOpen(false);
      setSubmittedMsg("Correction request submitted for manager review.");
    },
  });

  const handleCorrectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = correctionSchema.safeParse({
      date,
      requestedClockIn,
      requestedClockOut,
      reason,
    });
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
    correctionMutation.mutate(result.data);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Attendance & Shifts</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Track daily clock-ins, inspect day & overnight shift schedules, and request corrections.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSubmittedMsg("");
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors"
          >
            <Edit3 className="h-4 w-4 text-brand-600" />
            Request Correction
          </button>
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
                Clock In Now
              </>
            )}
          </button>
        </div>
      </div>

      {submittedMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800">
          {submittedMsg}
        </div>
      )}

      {/* Active Shift Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">
              {shift?.name ?? "Standard Hybrid (9:00 AM - 5:30 PM)"}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {shift?.workDays.join(", ")} • {shift?.timezone}
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
          <Calendar className="h-3.5 w-3.5" />
          Your Assigned Shift
        </span>
      </div>

      {/* Shift Schedule Roster (Highlighting Overnight Shifts) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-900">Organization Shift Schedule</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {shiftRoster.map((entry) => (
            <div
              key={entry.id}
              className={`rounded-xl border p-4 ${
                entry.isOvernight
                  ? "border-slate-800 bg-slate-900 text-white"
                  : "border-slate-200 bg-slate-50/70 text-slate-900"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold">{entry.shiftName}</span>
                {entry.isOvernight ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/40 text-[11px] font-semibold">
                    <Moon className="h-3 w-3" />
                    Overnight
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold">
                    <Sun className="h-3 w-3" />
                    Day Shift
                  </span>
                )}
              </div>
              <div
                className={`mt-2 text-xs ${
                  entry.isOvernight ? "text-slate-300" : "text-slate-600"
                }`}
              >
                {entry.team} • {entry.days}
              </div>
              <div className="mt-2 text-sm font-semibold">
                {entry.startTime} – {entry.endTime}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Attendance Log Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Attendance Log</h2>
          <span className="text-xs text-slate-500">{logs.length} records</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold">Shift</th>
                <th className="px-5 py-3 font-semibold">Clock In</th>
                <th className="px-5 py-3 font-semibold">Clock Out</th>
                <th className="px-5 py-3 font-semibold">Total</th>
                <th className="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-medium text-slate-900">{row.date}</td>
                  <td className="px-5 py-3.5 text-slate-600">{row.shiftName}</td>
                  <td className="px-5 py-3.5 text-slate-600">{row.clockIn ?? "—"}</td>
                  <td className="px-5 py-3.5 text-slate-600">{row.clockOut ?? "—"}</td>
                  <td className="px-5 py-3.5 text-slate-600">{row.totalHours}</td>
                  <td className="px-5 py-3.5">
                    <StatusPill status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attendance Correction Request Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-label="Request Attendance Correction"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h2 className="text-base font-bold text-slate-900">
                Request Attendance Correction
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCorrectionSubmit} noValidate className="p-6 space-y-4">
              <div>
                <label htmlFor="corr-date" className="block text-xs font-semibold text-slate-700">
                  Date
                </label>
                <input
                  id="corr-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                {errors.date && (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {errors.date}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="corr-in" className="block text-xs font-semibold text-slate-700">
                    Clock In
                  </label>
                  <input
                    id="corr-in"
                    type="time"
                    value={requestedClockIn}
                    onChange={(e) => setRequestedClockIn(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label htmlFor="corr-out" className="block text-xs font-semibold text-slate-700">
                    Clock Out
                  </label>
                  <input
                    id="corr-out"
                    type="time"
                    value={requestedClockOut}
                    onChange={(e) => setRequestedClockOut(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="corr-reason" className="block text-xs font-semibold text-slate-700">
                  Reason
                </label>
                <textarea
                  id="corr-reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain the missed punch or adjustment..."
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
                {errors.reason && (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {errors.reason}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={correctionMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors"
                >
                  Submit Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
