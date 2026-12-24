import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { db } from "../repositories/memory-store";
import { calculateShiftDurationMinutes } from "../services/attendance-engine.service";
import { clearBankExports } from "../services/integrations/bank-export.service";

const app = createApp();

async function loginAs(email: string, password = "Password123!") {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
  return res.body.data as { accessToken: string; refreshToken: string };
}

describe("HR & Workflow Edge Cases", () => {
  beforeEach(() => {
    db.seed();
    clearBankExports();
  });

  it("handles overnight shifts crossing midnight and preserves timezone metadata", async () => {
    expect(calculateShiftDurationMinutes("23:30", "05:15", true)).toBe(345);

    const { accessToken } = await loginAs("jordan.taylor@peoplecore.io");
    const cin = await request(app)
      .post("/api/v1/attendance/clock")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        idempotencyKey: "tz-in-1",
        shiftId: "sr-3",
        timezone: "Asia/Kolkata",
        workDate: "2026-12-30",
        clockTime: "23:30",
      });
    expect(cin.status).toBe(200);
    expect(cin.body.data.record.timezone).toBe("Asia/Kolkata");

    const cout = await request(app)
      .post("/api/v1/attendance/clock")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        idempotencyKey: "tz-out-1",
        shiftId: "sr-3",
        timezone: "Asia/Kolkata",
        workDate: "2026-12-30",
        clockTime: "05:15",
      });
    expect(cout.status).toBe(200);
    expect(cout.body.data.record.durationMinutes).toBe(345);
    expect(cout.body.data.record.totalHours).toBe("5h 45m");
  });

  it("detects exact and partial leave overlaps while allowing adjacent dates", async () => {
    const { accessToken } = await loginAs("jordan.taylor@peoplecore.io");

    // Seeded lv-201 is 2027-01-14 (Thu) to 2027-01-15 (Fri)
    // Exact match -> 409
    const exact = await request(app)
      .post("/api/v1/leave")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "Annual",
        startDate: "2027-01-14",
        endDate: "2027-01-15",
        reason: "Exact overlap test",
      });
    expect(exact.status).toBe(409);

    // Partial overlap -> 409
    const partial = await request(app)
      .post("/api/v1/leave")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "Annual",
        startDate: "2027-01-13",
        endDate: "2027-01-14",
        reason: "Partial overlap test",
      });
    expect(partial.status).toBe(409);

    // Adjacent non-overlapping date (2027-01-13 Wed) -> 201
    const adjacent = await request(app)
      .post("/api/v1/leave")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "Annual",
        startDate: "2027-01-13",
        endDate: "2027-01-13",
        reason: "Adjacent non-overlapping day",
      });
    expect(adjacent.status).toBe(201);
  });

  it("enforces salary visibility across employee, manager, and HR/payroll/admin roles", async () => {
    const { accessToken: empToken } = await loginAs("jordan.taylor@peoplecore.io");
    const { accessToken: mgrToken } = await loginAs("elena.vance@peoplecore.io");
    const { accessToken: hrToken } = await loginAs("marcus.sterling@peoplecore.io");

    // Employee viewing peer -> masked
    const empPeer = await request(app)
      .get("/api/v1/employees/emp-102")
      .set("Authorization", `Bearer ${empToken}`);
    expect(empPeer.body.data.salaryMasked).toBe(true);
    expect(empPeer.body.data.baseSalary).toBeNull();

    // Manager viewing peer/report -> still masked (only HR/Payroll/Admin/Owner)
    const mgrView = await request(app)
      .get("/api/v1/employees/emp-101")
      .set("Authorization", `Bearer ${mgrToken}`);
    expect(mgrView.body.data.salaryMasked).toBe(true);
    expect(mgrView.body.data.baseSalary).toBeNull();

    // HR Officer viewing employee -> unmasked
    const hrView = await request(app)
      .get("/api/v1/employees/emp-101")
      .set("Authorization", `Bearer ${hrToken}`);
    expect(hrView.body.data.salaryMasked).toBe(false);
    expect(hrView.body.data.baseSalary).toBe(118000);
  });

  it("completes attendance correction lifecycle with manager approval and audit log", async () => {
    const { accessToken: empToken } = await loginAs("jordan.taylor@peoplecore.io");
    const { accessToken: mgrToken } = await loginAs("elena.vance@peoplecore.io");

    const submit = await request(app)
      .post("/api/v1/attendance/corrections")
      .set("Authorization", `Bearer ${empToken}`)
      .send({
        date: "2026-12-22",
        requestedClockIn: "09:00",
        requestedClockOut: "17:30",
        reason: "Forgot badge tap at morning entry",
      });
    expect(submit.status).toBe(201);
    expect(submit.body.data.status).toBe("Correction Pending");
    const corrId = submit.body.data.id as string;

    const review = await request(app)
      .patch(`/api/v1/attendance/corrections/${corrId}/review`)
      .set("Authorization", `Bearer ${mgrToken}`)
      .send({ decision: "Approved" });
    expect(review.status).toBe(200);
    expect(review.body.data.status).toBe("Present");
    expect(
      db.auditLogs.some((l) => l.action === "APPROVED_ATTENDANCE_CORRECTION")
    ).toBe(true);
  });
});
