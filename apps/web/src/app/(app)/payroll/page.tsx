"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Printer,
  ShieldCheck,
  X,
} from "lucide-react";
import { StatusPill, TableSkeleton } from "@/components/ui/status-pill";
import { hrmsApi } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { PAYROLL_ADMIN_ROLES, PayrollRun, Payslip } from "@/types/hrms";

type PayrollTab = "payslips" | "components" | "runs";

export default function PayrollPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const role = user?.role ?? "Employee";
  const isPayrollAdmin = PAYROLL_ADMIN_ROLES.includes(role);

  const [activeTab, setActiveTab] = useState<PayrollTab>("payslips");
  const [selectedPayslip, setSelectedPayslip] = useState<Payslip | null>(null);
  const [bankExportRun, setBankExportRun] = useState<PayrollRun | null>(null);

  const { data: payrollRuns = [], isLoading: runsLoading } = useQuery({
    queryKey: ["payrollRuns"],
    queryFn: () => hrmsApi.getPayrollRuns(),
    enabled: isPayrollAdmin,
  });

  const { data: salaryComponents = [], isLoading: componentsLoading } = useQuery({
    queryKey: ["salaryComponents"],
    queryFn: () => hrmsApi.getSalaryComponents(),
    enabled: isPayrollAdmin,
  });

  const { data: payslips = [], isLoading: slipsLoading } = useQuery({
    queryKey: ["payslips"],
    queryFn: () => hrmsApi.getPayslips(),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.approvePayrollRun(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payrollRuns"] });
    },
  });

  const visibleTab: PayrollTab = isPayrollAdmin ? activeTab : "payslips";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payroll & Compensation</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {isPayrollAdmin
              ? "Manage payslips, salary components, and monthly payroll runs."
              : "View and print your itemized monthly payslips."}
          </p>
        </div>

        {/* Role-gated Tabs */}
        {isPayrollAdmin && (
          <div
            role="tablist"
            aria-label="Payroll sections"
            className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={visibleTab === "payslips"}
              onClick={() => setActiveTab("payslips")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                visibleTab === "payslips"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Payslips
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={visibleTab === "components"}
              onClick={() => setActiveTab("components")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                visibleTab === "components"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Salary Components
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={visibleTab === "runs"}
              onClick={() => setActiveTab("runs")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                visibleTab === "runs"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Payroll Runs
            </button>
          </div>
        )}
      </div>

      {/* Tab 1: Payslips (All Roles) */}
      {visibleTab === "payslips" && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">My Payslips</h2>
          </div>
          {slipsLoading ? (
            <TableSkeleton rows={3} />
          ) : (
            <div className="divide-y divide-slate-100">
              {payslips.map((slip) => (
                <div
                  key={slip.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {slip.periodLabel}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Pay Date: {slip.payDate} • Gross: $
                      {slip.grossPay.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                      })}{" "}
                      • Deductions: $
                      {slip.totalDeductions.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Net Pay</div>
                      <div className="text-base font-bold text-slate-900">
                        $
                        {slip.netPay.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                        })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPayslip(slip)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
                    >
                      <FileText className="h-4 w-4 text-brand-600" />
                      View Payslip
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Salary Components (HR / Payroll / Admin) */}
      {isPayrollAdmin && visibleTab === "components" && (
        <section
          aria-label="Salary Components"
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-bold text-slate-900">Salary Components</h2>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-brand-50 text-brand-700">
              {role} Access
            </span>
          </div>
          {componentsLoading ? (
            <TableSkeleton rows={4} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Component</th>
                    <th className="px-6 py-3 font-semibold">Code</th>
                    <th className="px-6 py-3 font-semibold">Category</th>
                    <th className="px-6 py-3 font-semibold">Formula</th>
                    <th className="px-6 py-3 font-semibold">Default</th>
                    <th className="px-6 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salaryComponents.map((comp) => (
                    <tr key={comp.id} className="hover:bg-slate-50/60">
                      <td className="px-6 py-3.5 font-semibold text-slate-900">
                        {comp.name}
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-slate-600">
                        {comp.code}
                      </td>
                      <td className="px-6 py-3.5 text-slate-700">{comp.category}</td>
                      <td className="px-6 py-3.5 text-slate-600">
                        {comp.calculationType}
                      </td>
                      <td className="px-6 py-3.5 text-slate-700">{comp.defaultValue}</td>
                      <td className="px-6 py-3.5">
                        <StatusPill status={comp.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Payroll Runs (HR / Payroll / Admin) */}
      {isPayrollAdmin && visibleTab === "runs" && (
        <section
          aria-label="Payroll Run Administration"
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-bold text-slate-900">
                Payroll Run Summary
              </h2>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-brand-50 text-brand-700">
              {role} Access
            </span>
          </div>
          {runsLoading ? (
            <TableSkeleton rows={3} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Period</th>
                    <th className="px-6 py-3 font-semibold">Pay Date</th>
                    <th className="px-6 py-3 font-semibold">Employees</th>
                    <th className="px-6 py-3 font-semibold">Gross Total</th>
                    <th className="px-6 py-3 font-semibold">Net Total</th>
                    <th className="px-6 py-3 font-semibold">Status</th>
                    <th className="px-6 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payrollRuns.map((run) => (
                    <tr key={run.id} className="hover:bg-slate-50/60">
                      <td className="px-6 py-3.5 font-semibold text-slate-900">
                        {run.periodLabel}
                      </td>
                      <td className="px-6 py-3.5 text-slate-600">{run.payDate}</td>
                      <td className="px-6 py-3.5 text-slate-600">{run.employeeCount}</td>
                      <td className="px-6 py-3.5 text-slate-700">
                        ${run.grossTotal.toLocaleString()}
                      </td>
                      <td className="px-6 py-3.5 font-semibold text-slate-900">
                        ${run.netTotal.toLocaleString()}
                      </td>
                      <td className="px-6 py-3.5">
                        <StatusPill status={run.status} />
                      </td>
                      <td className="px-6 py-3.5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setBankExportRun(run)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          Bank Export
                        </button>
                        {run.status === "Pending Approval" && (
                          <button
                            type="button"
                            onClick={() => approveMutation.mutate(run.id)}
                            disabled={approveMutation.isPending}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve Run
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Printable Payslip Modal */}
      {selectedPayslip && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-label="Payslip Details"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 no-print">
              <h3 className="text-base font-bold text-slate-900">
                Payslip — {selectedPayslip.periodLabel}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPayslip(null)}
                  aria-label="Close payslip modal"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <div className="text-lg font-bold text-slate-900">PeopleCore</div>
                  <div className="text-xs text-slate-500">
                    Employee: {selectedPayslip.employeeName} ({selectedPayslip.employeeCode})
                  </div>
                  <div className="text-xs text-slate-500">
                    {selectedPayslip.title} • {selectedPayslip.department}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold uppercase text-slate-500">
                    Pay Date
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {selectedPayslip.payDate}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {selectedPayslip.lineItems.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between text-sm py-1 border-b border-slate-100 last:border-0"
                  >
                    <span className="text-slate-700">{item.label}</span>
                    <span
                      className={`font-medium ${
                        item.category === "earning"
                          ? "text-slate-900"
                          : "text-rose-600"
                      }`}
                    >
                      {item.category === "earning" ? "" : "-"}$
                      {item.amount.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-500">Net Take-Home Pay</div>
                  <div className="text-xl font-bold text-slate-900">
                    $
                    {selectedPayslip.netPay.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}{" "}
                    {selectedPayslip.currency}
                  </div>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <div>
                    Gross: $
                    {selectedPayslip.grossPay.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}
                  </div>
                  <div>
                    Deductions: $
                    {selectedPayslip.totalDeductions.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mock Bank Export Preview Modal */}
      {bankExportRun && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-label="Bank Export Preview"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-bold text-slate-900">
                ACH Bank Export Preview — {bankExportRun.periodLabel}
              </h3>
              <button
                type="button"
                onClick={() => setBankExportRun(null)}
                aria-label="Close bank export preview"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="rounded-xl bg-slate-900 text-slate-100 p-4 font-mono text-xs overflow-x-auto space-y-1">
                <div>BATCH_ID,PAY_DATE,EMP_CODE,NET_AMOUNT,CURRENCY</div>
                <div>{bankExportRun.id},{bankExportRun.payDate},PC-1042,7908.33,USD</div>
                <div>{bankExportRun.id},{bankExportRun.payDate},PC-1011,11420.00,USD</div>
                <div>{bankExportRun.id},{bankExportRun.payDate},PC-1018,9850.50,USD</div>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>
                  Total Batch ({bankExportRun.employeeCount} employees):{" "}
                  <strong className="text-slate-900">
                    ${bankExportRun.netTotal.toLocaleString()}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setBankExportRun(null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold"
                >
                  <Download className="h-3.5 w-3.5" />
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
