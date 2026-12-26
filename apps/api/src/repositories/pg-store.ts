import { PoolClient } from "pg";
import { getPool, isDatabaseConfigured } from "../lib/db";
import { logger } from "../lib/logger";
import { AuditLogEntry, Employee, PayrollRun, Payslip } from "../types/domain";

/**
 * Execute a callback inside a PostgreSQL transaction (BEGIN / COMMIT / ROLLBACK).
 * Returns null if PostgreSQL is not configured.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T | null> {
  const pool = getPool();
  if (!pool) return null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function persistEmployeeToPg(emp: Employee): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO employees (
           id, tenant_id, employee_code, full_name, email, title,
           employment_type, status, joined_at, base_salary
         )
         VALUES ($1, 'tenant-default', $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           title = EXCLUDED.title`,
        [
          emp.id,
          emp.employeeCode,
          emp.name,
          emp.email,
          emp.title,
          emp.employmentType,
          emp.status,
          emp.joinedAt,
          emp.baseSalary ?? 0,
        ]
      );
    });
  } catch (err) {
    logger.warn("pg_persist_employee_skipped", {
      employeeId: emp.id,
      reason: err instanceof Error ? err.message : "db_unavailable",
    });
  }
}

export async function persistPayrollRunToPg(
  run: PayrollRun,
  payslips: Payslip[]
): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO payroll_runs (
           id, tenant_id, period_label, employee_count, gross_total, net_total, status, idempotency_key
         )
         VALUES ($1, 'tenant-default', $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          run.id,
          run.periodLabel,
          run.employeeCount,
          run.grossTotal,
          run.netTotal,
          run.status,
          run.idempotencyKey ?? run.periodLabel,
        ]
      );

      for (const slip of payslips) {
        await client.query(
          `INSERT INTO payslips (
             id, payroll_run_id, employee_id, period_label, gross_pay, total_deductions, net_pay, issued_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (id) DO NOTHING`,
          [
            slip.id,
            run.id,
            slip.employeeId,
            slip.periodLabel,
            slip.grossPay,
            slip.totalDeductions,
            slip.netPay,
            slip.payDate,
          ]
        );
      }
    });
  } catch (err) {
    logger.warn("pg_persist_payroll_skipped", {
      runId: run.id,
      reason: err instanceof Error ? err.message : "db_unavailable",
    });
  }
}

export async function persistAuditLogToPg(entry: AuditLogEntry): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    const pool = getPool();
    if (!pool) return;
    await pool.query(
      `INSERT INTO audit_logs (id, tenant_id, actor_name, actor_role, action, target_entity, metadata_badge)
       VALUES ($1, 'tenant-default', $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [
        entry.id,
        entry.actorName,
        entry.actorRole,
        entry.action,
        entry.targetEntity,
        entry.metadataBadge,
      ]
    );
  } catch (err) {
    logger.warn("pg_persist_audit_skipped", {
      auditId: entry.id,
      reason: err instanceof Error ? err.message : "db_unavailable",
    });
  }
}
