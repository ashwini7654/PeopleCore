import { BadRequestError, NotFoundError } from "../lib/errors";
import { recordAuditEvent } from "../lib/security/access-control";
import { db } from "../repositories/memory-store";
import { AttendanceRecord, HolidayEntry, Role } from "../types/domain";

function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    throw new BadRequestError(`Invalid time format '${hhmm}'. Expected HH:MM.`);
  }
  return h * 60 + m;
}

export function calculateShiftDurationMinutes(
  clockIn: string,
  clockOut: string,
  isOvernight = false
): number {
  const startMins = parseTimeToMinutes(clockIn);
  let endMins = parseTimeToMinutes(clockOut);
  if (isOvernight || endMins < startMins) {
    endMins += 24 * 60;
  }
  return Math.max(0, endMins - startMins);
}

export function formatDurationMinutes(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

export function getHolidayForDate(dateStr: string): HolidayEntry | undefined {
  return db.holidays.find((h) => h.date === dateStr);
}

export const attendanceEngineService = {
  listHolidays(): HolidayEntry[] {
    return [...db.holidays];
  },

  listShifts() {
    return db.shiftRoster;
  },

  listAttendance(employeeId: string) {
    return db.attendanceLogs.filter((a) => a.employeeId === employeeId);
  },

  clockInOrOut(
    employeeId: string,
    input: {
      idempotencyKey?: string;
      shiftId?: string;
      timezone?: string;
      workDate?: string;
      clockTime?: string;
    } = {}
  ): {
    action: "clock_in" | "clock_out" | "idempotent_replay";
    record: AttendanceRecord;
    idempotentReplay: boolean;
  } {
    if (input.idempotencyKey) {
      const compositeKey = `${employeeId}::${input.idempotencyKey}`;
      const existingByKey = db.attendanceIdempotencyIndex.get(compositeKey);
      if (existingByKey) {
        return {
          action: "idempotent_replay",
          record: existingByKey,
          idempotentReplay: true,
        };
      }
    }

    const workDate = input.workDate || new Date().toISOString().slice(0, 10);
    const clockTime = input.clockTime || new Date().toTimeString().slice(0, 5);
    const timezone = input.timezone || "America/Los_Angeles";

    const shift = input.shiftId
      ? db.shiftRoster.find((s) => s.id === input.shiftId)
      : db.shiftRoster[0];
    const isOvernight = Boolean(shift?.isOvernight);
    const shiftName = shift?.shiftName || "Standard Hybrid Day";
    const holiday = getHolidayForDate(workDate);

    const existing = db.attendanceLogs.find(
      (a) => a.employeeId === employeeId && a.date === workDate
    );

    if (!existing) {
      const created: AttendanceRecord = {
        id: `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        employeeId,
        date: workDate,
        shiftName,
        timezone,
        isOvernight,
        isHoliday: Boolean(holiday),
        clockIn: clockTime,
        clockOut: null,
        totalHours: "In Progress",
        status: holiday ? "Holiday" : "Present",
        idempotencyKey: input.idempotencyKey,
        notes: holiday ? `Holiday: ${holiday.name}` : undefined,
      };
      db.attendanceLogs.unshift(created);
      if (input.idempotencyKey) {
        db.attendanceIdempotencyIndex.set(`${employeeId}::${input.idempotencyKey}`, created);
      }
      return { action: "clock_in", record: created, idempotentReplay: false };
    }

    if (!existing.clockOut) {
      const durationMins = calculateShiftDurationMinutes(
        existing.clockIn || clockTime,
        clockTime,
        Boolean(existing.isOvernight || isOvernight)
      );
      existing.clockOut = clockTime;
      existing.durationMinutes = durationMins;
      existing.totalHours = formatDurationMinutes(durationMins);
      if (input.idempotencyKey) {
        db.attendanceIdempotencyIndex.set(`${employeeId}::${input.idempotencyKey}`, existing);
      }
      return { action: "clock_out", record: existing, idempotentReplay: false };
    }

    throw new BadRequestError("You have already clocked in and out for this work date.");
  },

  submitCorrection(
    employeeId: string,
    input: { date: string; requestedClockIn: string; requestedClockOut: string; reason: string }
  ): AttendanceRecord {
    const durationMins = calculateShiftDurationMinutes(
      input.requestedClockIn,
      input.requestedClockOut
    );
    const record: AttendanceRecord = {
      id: `att-corr-${Date.now()}`,
      employeeId,
      date: input.date,
      shiftName: "Standard Hybrid Day",
      clockIn: input.requestedClockIn,
      clockOut: input.requestedClockOut,
      durationMinutes: durationMins,
      totalHours: formatDurationMinutes(durationMins),
      status: "Correction Pending",
      notes: input.reason,
    };
    db.attendanceLogs = [
      record,
      ...db.attendanceLogs.filter((r) => !(r.employeeId === employeeId && r.date === input.date)),
    ];
    return record;
  },

  reviewCorrection(
    id: string,
    decision: "Approved" | "Rejected",
    reviewerName: string,
    reviewerRole: Role
  ): AttendanceRecord {
    const record = db.attendanceLogs.find((r) => r.id === id);
    if (!record) {
      throw new NotFoundError("Attendance correction record not found.");
    }
    record.status = decision === "Approved" ? "Present" : "Late";
    record.notes = `${record.notes ?? ""} [Reviewed by ${reviewerName}: ${decision}]`.trim();

    recordAuditEvent({
      actorName: reviewerName,
      actorRole: reviewerRole,
      action:
        decision === "Approved"
          ? "APPROVED_ATTENDANCE_CORRECTION"
          : "REJECTED_ATTENDANCE_CORRECTION",
      targetEntity: `Attendance:${record.id}`,
      metadataBadge: "Attendance",
    });

    return record;
  },
};
