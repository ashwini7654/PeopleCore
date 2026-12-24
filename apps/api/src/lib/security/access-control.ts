import { db } from "../../repositories/memory-store";
import { Employee, Payslip, Role } from "../../types/domain";

export const PRIVILEGED_SALARY_ROLES: Role[] = [
  "hr_officer",
  "payroll_specialist",
  "administrator",
];

export function canViewSalary(
  viewerEmployeeId: string,
  viewerRole: Role,
  targetEmployeeId: string
): boolean {
  if (viewerEmployeeId === targetEmployeeId) return true;
  return PRIVILEGED_SALARY_ROLES.includes(viewerRole);
}

export function serializeEmployeeForViewer(
  employee: Employee & { baseSalary?: number },
  viewerEmployeeId: string,
  viewerRole: Role
) {
  const allowed = canViewSalary(viewerEmployeeId, viewerRole, employee.id);
  if (allowed) {
    return {
      ...employee,
      salaryMasked: false,
    };
  }
  const { baseSalary: _omitted, ...safeEmployee } = employee;
  return {
    ...safeEmployee,
    baseSalary: null,
    salaryMasked: true,
  };
}

export function serializePayslipForViewer(
  payslip: Payslip,
  viewerEmployeeId: string,
  viewerRole: Role
) {
  const allowed = canViewSalary(viewerEmployeeId, viewerRole, payslip.employeeId);
  if (allowed) {
    return {
      ...payslip,
      salaryMasked: false,
    };
  }
  return {
    id: payslip.id,
    employeeId: payslip.employeeId,
    employeeName: payslip.employeeName,
    employeeCode: payslip.employeeCode,
    department: payslip.department,
    title: payslip.title,
    periodLabel: payslip.periodLabel,
    payDate: payslip.payDate,
    grossPay: null,
    totalDeductions: null,
    netPay: null,
    currency: payslip.currency,
    lineItems: [],
    salaryMasked: true,
  };
}

export function recordAuditEvent(params: {
  actorName: string;
  actorRole: Role;
  action: string;
  targetEntity: string;
  metadataBadge: string;
}) {
  const entry = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: params.action,
    targetEntity: params.targetEntity,
    timestamp: new Date().toISOString(),
    metadataBadge: params.metadataBadge,
  };
  db.auditLogs.unshift(entry);
  return entry;
}
