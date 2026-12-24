"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Building2, GitBranch, Mail, MapPin, Search, Table2, Users } from "lucide-react";
import { EmptyState, StatusPill, TableSkeleton } from "@/components/ui/status-pill";
import { hrmsApi } from "@/lib/api/client";

function DirectoryContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const [query, setQuery] = useState(initialQuery);
  const [department, setDepartment] = useState("All");
  const [viewMode, setViewMode] = useState<"table" | "org">("table");

  const { data: departments = [] } = useQuery({
    queryKey: ["departments"],
    queryFn: () => hrmsApi.getDepartments(),
  });

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ["employees", query, department],
    queryFn: () => hrmsApi.getEmployees(query, department),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employee Directory</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Browse the employee table or inspect the department reporting tree.
          </p>
        </div>

        {/* View Mode Tabs */}
        <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              viewMode === "table"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Employee Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode("org")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              viewMode === "org"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            Org Structure
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, title, email, or employee ID..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
        <select
          aria-label="Filter by department"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          className="px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          <option value="All">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {viewMode === "table" ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {isLoading ? (
            <TableSkeleton rows={5} />
          ) : employees.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No employees found"
              description="Try adjusting your search query or department filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Employee</th>
                    <th className="px-5 py-3 font-semibold">Department</th>
                    <th className="px-5 py-3 font-semibold">Manager</th>
                    <th className="px-5 py-3 font-semibold">Location</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-bold text-xs shrink-0">
                            {emp.avatarInitials}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">
                              {emp.name}{" "}
                              <span className="text-xs font-normal text-slate-400">
                                ({emp.employeeCode})
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-1">
                              <span>{emp.title}</span>
                              <span>•</span>
                              <Mail className="h-3 w-3" />
                              <span>{emp.email}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">{emp.department}</td>
                      <td className="px-5 py-3.5 text-slate-600">{emp.managerName}</td>
                      <td className="px-5 py-3.5 text-slate-600">
                        <span className="inline-flex items-center gap-1 text-xs">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {emp.location}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusPill status={emp.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Visual Org Structure / Reporting Tree */
        <div className="space-y-6">
          <div className="bg-slate-900 text-white rounded-2xl p-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-brand-600 flex items-center justify-center font-bold text-sm">
                DC
              </div>
              <div>
                <div className="text-sm font-bold">David Chen</div>
                <div className="text-xs text-slate-300">
                  Chief Operating Officer • Executive Leadership
                </div>
              </div>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-800 text-slate-200">
              {departments.length} Departments
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {departments.map((dept) => {
              const members = employees.filter((e) => e.department === dept.name);
              return (
                <div
                  key={dept.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4"
                >
                  <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-brand-600" />
                        <h2 className="text-base font-bold text-slate-900">{dept.name}</h2>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Head: <span className="font-semibold text-slate-700">{dept.headName}</span> ({dept.headTitle})
                      </p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                      {dept.memberCount} total
                    </span>
                  </div>

                  <div className="pl-4 border-l-2 border-brand-200 space-y-2.5">
                    {members.length === 0 ? (
                      <p className="text-xs text-slate-400">No matching members in current filter.</p>
                    ) : (
                      members.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 bg-slate-50 rounded-xl px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="h-7 w-7 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-[11px] font-bold">
                              {m.avatarInitials}
                            </div>
                            <div>
                              <div className="text-xs font-semibold text-slate-900">{m.name}</div>
                              <div className="text-[11px] text-slate-500">{m.title}</div>
                            </div>
                          </div>
                          <StatusPill status={m.status} />
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DirectoryPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} />}>
      <DirectoryContent />
    </Suspense>
  );
}
