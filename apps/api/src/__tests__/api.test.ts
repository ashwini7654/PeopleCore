import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { config } from "../lib/config";
import { db } from "../repositories/memory-store";

const app = createApp();

async function loginAs(email: string, password = "Password123!") {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
  return res.body.data as { accessToken: string; refreshToken: string };
}

describe("PeopleCore API", () => {
  beforeEach(() => {
    db.seed();
    config.ai.enabled = true;
  });

  describe("Health & Envelope", () => {
    it("returns consistent envelope on GET /health and GET /ready", async () => {
      const health = await request(app).get("/health");
      expect(health.status).toBe(200);
      expect(health.body.success).toBe(true);
      expect(health.body.data.status).toBe("ok");
      expect(health.body.requestId).toBeTruthy();
      expect(health.headers["x-request-id"]).toBeTruthy();

      const ready = await request(app).get("/ready");
      expect(ready.status).toBe(200);
      expect(ready.body.data.status).toBe("ready");

      const metrics = await request(app).get("/metrics");
      expect(metrics.status).toBe(200);
      expect(typeof metrics.body.data.requestCount).toBe("number");
      expect(metrics.body.data.toolCalls).toBeDefined();
    });
  });

  describe("Authentication & Refresh Rotation", () => {
    it("registers a new user, logs in, fetches /me, and rotates refresh tokens", async () => {
      const reg = await request(app).post("/api/v1/auth/register").send({
        name: "Taylor Reed",
        email: "taylor.reed@peoplecore.io",
        password: "StrongPassword1!",
        department: "Engineering",
        role: "employee",
      });
      expect(reg.status).toBe(201);
      expect(reg.body.data.user.email).toBe("taylor.reed@peoplecore.io");
      expect(reg.body.data.user.passwordHash).toBeUndefined();

      const me = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${reg.body.data.accessToken}`);
      expect(me.status).toBe(200);
      expect(me.body.data.email).toBe("taylor.reed@peoplecore.io");

      const refreshed = await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken: reg.body.data.refreshToken });
      expect(refreshed.status).toBe(200);
      expect(refreshed.body.data.accessToken).toBeTruthy();

      // Reusing old rotated refresh token must fail
      const reused = await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken: reg.body.data.refreshToken });
      expect(reused.status).toBe(401);
    });

    it("rejects invalid credentials with 401 and no stack trace", async () => {
      const res = await request(app).post("/api/v1/auth/login").send({
        email: "jordan.taylor@peoplecore.io",
        password: "WrongPassword!",
      });
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
      expect(res.body.stack).toBeUndefined();
    });
  });

  describe("RBAC Boundaries", () => {
    it("denies employee from payroll runs, salary components, and audit logs", async () => {
      const { accessToken } = await loginAs("jordan.taylor@peoplecore.io");

      const runs = await request(app)
        .get("/api/v1/payroll/runs")
        .set("Authorization", `Bearer ${accessToken}`);
      expect(runs.status).toBe(403);

      const comps = await request(app)
        .get("/api/v1/payroll/components")
        .set("Authorization", `Bearer ${accessToken}`);
      expect(comps.status).toBe(403);

      const logs = await request(app)
        .get("/api/v1/audit-logs")
        .set("Authorization", `Bearer ${accessToken}`);
      expect(logs.status).toBe(403);
    });

    it("allows payroll_specialist to access payroll runs and audit logs", async () => {
      const { accessToken } = await loginAs("priya.nair@peoplecore.io");

      const runs = await request(app)
        .get("/api/v1/payroll/runs")
        .set("Authorization", `Bearer ${accessToken}`);
      expect(runs.status).toBe(200);
      expect(runs.body.data.length).toBeGreaterThan(0);

      const logs = await request(app)
        .get("/api/v1/audit-logs")
        .set("Authorization", `Bearer ${accessToken}`);
      expect(logs.status).toBe(200);
    });
  });

  describe("Leave Overlap & Approval Workflow", () => {
    it("rejects overlapping leave dates with 409 and accepts valid dates", async () => {
      const { accessToken: empToken } = await loginAs("jordan.taylor@peoplecore.io");

      // Overlaps seeded lv-201 (2027-01-14 to 2027-01-15)
      const overlap = await request(app)
        .post("/api/v1/leave")
        .set("Authorization", `Bearer ${empToken}`)
        .send({
          type: "Annual",
          startDate: "2027-01-14",
          endDate: "2027-01-16",
          reason: "Overlapping trip",
        });
      expect(overlap.status).toBe(409);

      const valid = await request(app)
        .post("/api/v1/leave")
        .set("Authorization", `Bearer ${empToken}`)
        .send({
          type: "Annual",
          startDate: "2027-04-12",
          endDate: "2027-04-13",
          reason: "Spring holiday",
        });
      expect(valid.status).toBe(201);
      expect(valid.body.data.status).toBe("Pending");
    });
  });

  describe("AI Assistant Endpoints", () => {
    it("returns grounded mock response with sources and records metadata", async () => {
      const { accessToken } = await loginAs("jordan.taylor@peoplecore.io");

      const res = await request(app)
        .post("/api/v1/ai/assistant")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ prompt: "What is our annual leave policy?" });

      expect(res.status).toBe(200);
      expect(res.body.data.answer).toContain("20 Annual Leave");
      expect(res.body.data.sources.length).toBeGreaterThan(0);
      expect(db.aiMetadata.length).toBe(1);
      expect(db.aiMetadata[0].outcome).toBe("success");

      const fb = await request(app)
        .post("/api/v1/ai/feedback")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ messageId: res.body.data.id, feedback: "up" });
      expect(fb.status).toBe(200);
      expect(fb.body.data.feedback).toBe("up");
    });

    it("handles simulated provider error and disabled flag gracefully", async () => {
      const { accessToken } = await loginAs("jordan.taylor@peoplecore.io");

      const errRes = await request(app)
        .post("/api/v1/ai/assistant")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ prompt: "Hello", simulateError: true });
      expect(errRes.status).toBe(503);
      expect(errRes.body.error.code).toBe("SERVICE_UNAVAILABLE");

      config.ai.enabled = false;
      const disabledRes = await request(app)
        .post("/api/v1/ai/assistant")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ prompt: "Check leave" });
      expect(disabledRes.status).toBe(503);
      expect(disabledRes.body.error.message).toContain("AI_ENABLED=false");
    });
  });
});
