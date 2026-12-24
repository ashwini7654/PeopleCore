import crypto from "crypto";
import { NotFoundError } from "../../lib/errors";
import { recordAuditEvent } from "../../lib/security/access-control";
import { db } from "../../repositories/memory-store";
import { Role } from "../../types/domain";

export interface BankExportResult {
  exportId: string;
  mode: "SANDBOX_MOCK";
  payrollRunId: string;
  periodLabel: string;
  format: "csv" | "json";
  checksum: string;
  idempotencyKey: string;
  payload: string;
  createdAt: string;
}

const bankExportStore = new Map<string, BankExportResult>();

export function clearBankExports() {
  bankExportStore.clear();
}

export const bankExportService = {
  generateMockBankExport(params: {
    payrollRunId: string;
    format: "csv" | "json";
    idempotencyKey: string;
    actorName: string;
    actorRole: Role;
  }): { exportResult: BankExportResult; idempotentReplay: boolean } {
    const existing = bankExportStore.get(params.idempotencyKey);
    if (existing) {
      return { exportResult: existing, idempotentReplay: true };
    }

    const run = db.payrollRuns.find((r) => r.id === params.payrollRunId);
    if (!run) {
      throw new NotFoundError(`Payroll run '${params.payrollRunId}' not found.`);
    }

    const rows = db.payslips.map((slip) => ({
      employeeCode: slip.employeeCode,
      employeeName: slip.employeeName,
      netPay: slip.netPay.toFixed(2),
      currency: slip.currency,
      payDate: run.payDate,
    }));

    let payload: string;
    if (params.format === "csv") {
      const header = "BATCH_ID,PAY_DATE,EMP_CODE,EMP_NAME,NET_AMOUNT,CURRENCY";
      const lines = rows.map(
        (r) =>
          `${run.id},${r.payDate},${r.employeeCode},${r.employeeName},${r.netPay},${r.currency}`
      );
      payload = [header, ...lines].join("\n");
    } else {
      payload = JSON.stringify(
        {
          mode: "SANDBOX_MOCK",
          payrollRunId: run.id,
          periodLabel: run.periodLabel,
          payDate: run.payDate,
          items: rows,
        },
        null,
        2
      );
    }

    const checksum = crypto.createHash("sha256").update(payload, "utf8").digest("hex");

    const exportResult: BankExportResult = {
      exportId: `exp-${crypto.randomUUID().slice(0, 8)}`,
      mode: "SANDBOX_MOCK",
      payrollRunId: run.id,
      periodLabel: run.periodLabel,
      format: params.format,
      checksum,
      idempotencyKey: params.idempotencyKey,
      payload,
      createdAt: new Date().toISOString(),
    };

    bankExportStore.set(params.idempotencyKey, exportResult);

    recordAuditEvent({
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: "SANDBOX_BANK_EXPORT_CREATED",
      targetEntity: `PayrollRun:${run.id} export=${exportResult.exportId}`,
      metadataBadge: "Payroll",
    });

    return { exportResult, idempotentReplay: false };
  },
};
