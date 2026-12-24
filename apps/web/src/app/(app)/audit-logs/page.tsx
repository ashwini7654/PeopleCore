"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, Lock, Search, ShieldAlert } from "lucide-react";
import { EmptyState, TableSkeleton } from "@/components/ui/status-pill";
import { hrmsApi } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { HR_ADMIN_ROLES } from "@/types/hrms";

const BADGES = ["All", "Payroll", "Leave", "Lifecycle", "Compensation"];

export default function AuditLogsPage() {
  const { user } = useAuth();
  const role = user?.role ?? "Employee";
  const hasAccess = HR_ADMIN_ROLES.includes(role);

  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["auditLogs", category, query],
    queryFn: () => hrmsApi.getAuditLogs(category, query),
    enabled: hasAccess,
  });

  if (!hasAccess) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center max-w-lg mx-auto mt-8 shadow-sm">
        <div className="h-12 w-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-slate-900">
          Restricted Compliance View
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Audit Logs are available only to HR Officers, Payroll Specialists, and Administrators. Your current role is{" "}
          <span className="font-semibold text-slate-900">{role}</span>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Immutable record of payroll, leave, lifecycle, and compensation actions.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-xs font-semibold self-start">
          <Lock className="h-3.5 w-3.5" />
          {role} Access
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by actor, action, or target entity..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
        <select
          aria-label="Filter by audit category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          {BADGES.map((b) => (
            <option key={b} value={b}>
              {b === "All" ? "All Categories" : b}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={4} />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={History}
            title="No audit events found"
            description="No audit entries match your current filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">Actor</th>
                  <th className="px-5 py-3 font-semibold">Action</th>
                  <th className="px-5 py-3 font-semibold">Target Entity</th>
                  <th className="px-5 py-3 font-semibold">Category</th>
                  <th className="px-5 py-3 font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">{log.actorName}</div>
                      <div className="text-xs text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-800">
                      {log.action}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                      {log.targetEntity}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold">
                        {log.metadataBadge}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {log.timestamp}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
