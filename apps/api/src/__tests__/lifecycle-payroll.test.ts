import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { db } from "../repositories/memory-store";

const app = createApp();

async function loginAs(email: string) {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password: "Password123!" });
  return res.body.data.accessToken as string;
}

describe("Employee Lifecycle & Idempotent Payroll Runs", () => {
  beforeEach(() => {
    db.seed();
  });

  it("allows HR officer to onboard and offboard an employee, enforcing RBAC", async () => {
    const empToken = await loginAs("jordan.taylor@peoplecore.io");
    const forbidden = await request(app)
      .post("/api/v1/employees")
      .set("Authorization", `Bearer ${empToken}`)
      .send({
        name: "Jordan Lee",
        email: "jordan.lee@peoplecore.io",
        title: "Product Engineer",
        department: "Engineering",
      });
    expect(forbidden.status).toBe(403);

    const hrToken = await loginAs("marcus.sterling@peoplecore.io");
    const created = await request(app)
      .post("/api/v1/employees")
      .set("Authorization", `Bearer ${hrToken}`)
      .send({
        name: "Jordan Lee",
        email: "jordan.lee@peoplecore.io",
        title: "Product Engineer",
        department: "Engineering",
        baseSalary: 120000,
      });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("Onboarding");

    const empId = created.body.data.id as string;
    const offboarded = await request(app)
      .post(`/api/v1/employees/${empId}/offboard`)
      .set("Authorization", `Bearer ${hrToken}`)
      .send({
        lastWorkingDate: "2027-01-15",
        reason: "Voluntary resignation",
      });
    expect(offboarded.status).toBe(200);
    expect(offboarded.body.data.status).toBe("Offboarding");
  });

  it("executes a payroll run idempotently without duplicating runs or payslips", async () => {
    const payrollToken = await loginAs("priya.nair@peoplecore.io");
    const initialRunCount = db.payrollRuns.length;
    const initialPayslipCount = db.payslips.length;

    const first = await request(app)
      .post("/api/v1/payroll/runs")
      .set("Authorization", `Bearer ${payrollToken}`)
      .set("Idempotency-Key", "run-2027-01")
      .send({
        periodLabel: "January 2027",
        payDate: "2027-01-31",
      });
    expect(first.status).toBe(201);
    expect(db.payrollRuns.length).toBe(initialRunCount + 1);
    const afterFirstPayslips = db.payslips.length;
    expect(afterFirstPayslips).toBeGreaterThan(initialPayslipCount);

    const replay = await request(app)
      .post("/api/v1/payroll/runs")
      .set("Authorization", `Bearer ${payrollToken}`)
      .set("Idempotency-Key", "run-2027-01")
      .send({
        periodLabel: "January 2027",
        payDate: "2027-01-31",
      });
    expect(replay.status).toBe(200);
    expect(replay.body.data.id).toBe(first.body.data.id);
    expect(db.payrollRuns.length).toBe(initialRunCount + 1);
    expect(db.payslips.length).toBe(afterFirstPayslips);
  });
});
