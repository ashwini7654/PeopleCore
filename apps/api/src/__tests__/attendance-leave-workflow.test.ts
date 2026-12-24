import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { db } from "../repositories/memory-store";
import { workflowCheckpointStore } from "../services/ai/workflows/leave-workflow.service";
import {
  calculateShiftDurationMinutes,
  formatDurationMinutes,
} from "../services/attendance-engine.service";
import { computeEffectiveLeaveDays } from "../services/leave-engine.service";

const app = createApp();

async function loginAs(email: string, password = "Password123!") {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
  return res.body.data as { accessToken: string; refreshToken: string };
}

describe("Attendance, Transactional Leave & Stateful Workflow", () => {
  beforeEach(() => {
    db.seed();
    workflowCheckpointStore.clear();
  });

  it("calculates overnight shift duration crossing midnight", async () => {
    const mins = calculateShiftDurationMinutes("22:00", "06:00", true);
    expect(mins).toBe(480);
    expect(formatDurationMinutes(mins)).toBe("8h 00m");

    const { accessToken } = await loginAs("jordan.taylor@peoplecore.io");

    const clockIn = await request(app)
      .post("/api/v1/attendance/clock")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        idempotencyKey: "clock-in-night-1",
        shiftId: "sr-3",
        timezone: "UTC",
        workDate: "2026-12-28",
        clockTime: "22:00",
      });
    expect(clockIn.status).toBe(200);
    expect(clockIn.body.data.action).toBe("clock_in");
    expect(clockIn.body.data.record.isOvernight).toBe(true);

    const clockOut = await request(app)
      .post("/api/v1/attendance/clock")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        idempotencyKey: "clock-out-night-1",
        shiftId: "sr-3",
        timezone: "UTC",
        workDate: "2026-12-28",
        clockTime: "06:00",
      });
    expect(clockOut.status).toBe(200);
    expect(clockOut.body.data.action).toBe("clock_out");
    expect(clockOut.body.data.record.durationMinutes).toBe(480);
    expect(clockOut.body.data.record.totalHours).toBe("8h 00m");
  });

  it("excludes public holidays and weekends from effective leave days", async () => {
    // 2026-12-31 (Thu) to 2027-01-04 (Mon):
    // Thu 12-31 (1) + Fri 01-01 (Holiday excluded) + Sat/Sun (excluded) + Mon 01-04 (1) = 2 effective days
    const calc = computeEffectiveLeaveDays("2026-12-31", "2027-01-04");
    expect(calc.effectiveDays).toBe(2);
    expect(calc.excludedHolidayDates).toEqual(["2027-01-01"]);

    const { accessToken } = await loginAs("jordan.taylor@peoplecore.io");
    const res = await request(app)
      .post("/api/v1/leave")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "Annual",
        startDate: "2026-12-31",
        endDate: "2027-01-04",
        reason: "New Year break",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.days).toBe(2);
    expect(res.body.data.excludedHolidayDates).toContain("2027-01-01");
  });

  it("rejects overlapping leave and insufficient balance", async () => {
    const { accessToken } = await loginAs("jordan.taylor@peoplecore.io");

    // Overlaps seeded lv-201 (2027-01-14 to 2027-01-15)
    const overlap = await request(app)
      .post("/api/v1/leave")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "Annual",
        startDate: "2027-01-14",
        endDate: "2027-01-15",
        reason: "Overlapping dates",
      });
    expect(overlap.status).toBe(409);

    // Jordan has 4 Personal days remaining; requesting 7 weekdays exceeds balance
    const insufficient = await request(app)
      .post("/api/v1/leave")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "Personal",
        startDate: "2027-06-07",
        endDate: "2027-06-15",
        reason: "Extended personal leave",
      });
    expect(insufficient.status).toBe(400);
    expect(insufficient.body.error.message).toContain("Insufficient Personal leave balance");
  });

  it("handles idempotent clock-in and prevents double balance deduction on leave approval", async () => {
    const { accessToken: empToken } = await loginAs("jordan.taylor@peoplecore.io");
    const { accessToken: mgrToken } = await loginAs("elena.vance@peoplecore.io");

    // Idempotent clock-in replay
    const firstClock = await request(app)
      .post("/api/v1/attendance/clock")
      .set("Authorization", `Bearer ${empToken}`)
      .send({ idempotencyKey: "idem-clk-99", workDate: "2026-12-29", clockTime: "09:00" });
    expect(firstClock.status).toBe(200);
    expect(firstClock.body.data.idempotentReplay).toBe(false);

    const replayClock = await request(app)
      .post("/api/v1/attendance/clock")
      .set("Authorization", `Bearer ${empToken}`)
      .send({ idempotencyKey: "idem-clk-99", workDate: "2026-12-29", clockTime: "09:00" });
    expect(replayClock.status).toBe(200);
    expect(replayClock.body.data.idempotentReplay).toBe(true);
    expect(replayClock.body.data.record.id).toBe(firstClock.body.data.record.id);

    // Create 2-day Annual leave
    const leaveRes = await request(app)
      .post("/api/v1/leave")
      .set("Authorization", `Bearer ${empToken}`)
      .send({
        type: "Annual",
        startDate: "2027-03-08",
        endDate: "2027-03-09",
        reason: "Spring getaway",
      });
    expect(leaveRes.status).toBe(201);
    const leaveId = leaveRes.body.data.id as string;

    const initialRemaining = db.leaveBalances["emp-101"].find(
      (b) => b.type === "Annual"
    )!.remainingDays;

    // Approve twice with same idempotencyKey
    const app1 = await request(app)
      .patch(`/api/v1/leave/${leaveId}/review`)
      .set("Authorization", `Bearer ${mgrToken}`)
      .send({ decision: "Approved", idempotencyKey: "idem-lv-approve-1" });
    expect(app1.status).toBe(200);

    const app2 = await request(app)
      .patch(`/api/v1/leave/${leaveId}/review`)
      .set("Authorization", `Bearer ${mgrToken}`)
      .send({ decision: "Approved", idempotencyKey: "idem-lv-approve-1" });
    expect(app2.status).toBe(200);

    const finalRemaining = db.leaveBalances["emp-101"].find(
      (b) => b.type === "Annual"
    )!.remainingDays;
    expect(finalRemaining).toBe(initialRemaining - 2);
  });

  it("pauses stateful leave workflow at AWAIT_HUMAN_APPROVAL and commits idempotently on approval", async () => {
    const { accessToken: empToken } = await loginAs("jordan.taylor@peoplecore.io");
    const { accessToken: mgrToken } = await loginAs("elena.vance@peoplecore.io");

    const initialRemaining = db.leaveBalances["emp-101"].find(
      (b) => b.type === "Annual"
    )!.remainingDays;

    const startRes = await request(app)
      .post("/api/v1/workflows/leave/start")
      .set("Authorization", `Bearer ${empToken}`)
      .send({
        type: "Annual",
        startDate: "2027-04-12",
        endDate: "2027-04-13",
        reason: "Conference travel",
      });

    expect(startRes.status).toBe(201);
    const wf = startRes.body.data;
    expect(wf.currentNode).toBe("AWAIT_HUMAN_APPROVAL");
    expect(wf.status).toBe("PAUSED");
    expect(wf.committed).toBe(false);

    // Balance must NOT be deducted while paused
    const pausedRemaining = db.leaveBalances["emp-101"].find(
      (b) => b.type === "Annual"
    )!.remainingDays;
    expect(pausedRemaining).toBe(initialRemaining);

    // Checkpoint lookup
    const getRes = await request(app)
      .get(`/api/v1/workflows/leave/${wf.id}`)
      .set("Authorization", `Bearer ${empToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.trace.length).toBeGreaterThanOrEqual(4);

    // Manager resumes & approves with idempotencyKey
    const approve1 = await request(app)
      .post(`/api/v1/workflows/leave/${wf.id}/approve`)
      .set("Authorization", `Bearer ${mgrToken}`)
      .send({ decision: "Approved", idempotencyKey: "wf-commit-1" });
    expect(approve1.status).toBe(200);
    expect(approve1.body.data.idempotentReplay).toBe(false);
    expect(approve1.body.data.workflow.currentNode).toBe("COMMIT_LEAVE");
    expect(approve1.body.data.workflow.status).toBe("COMPLETED");
    expect(approve1.body.data.workflow.committed).toBe(true);

    // Idempotent retry
    const approve2 = await request(app)
      .post(`/api/v1/workflows/leave/${wf.id}/approve`)
      .set("Authorization", `Bearer ${mgrToken}`)
      .send({ decision: "Approved", idempotencyKey: "wf-commit-1" });
    expect(approve2.status).toBe(200);
    expect(approve2.body.data.idempotentReplay).toBe(true);

    const afterRemaining = db.leaveBalances["emp-101"].find(
      (b) => b.type === "Annual"
    )!.remainingDays;
    expect(afterRemaining).toBe(initialRemaining - 2);
  });
});
