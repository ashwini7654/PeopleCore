import fs from "fs";
import path from "path";
import { beforeEach, describe, expect, it } from "vitest";
import { checkDatabaseHealth } from "../lib/db";
import { RetrievalService } from "../services/ai/retrieval.service";

const REPO_ROOT = path.resolve(__dirname, "../../../..");
const V1_PATH = path.join(REPO_ROOT, "infra/migrations/V1__core_hrms_schema.sql");
const V2_PATH = path.join(REPO_ROOT, "infra/migrations/V2__ai_rag_pgvector.sql");
const SEED_PATH = path.join(REPO_ROOT, "infra/seeds/seed_synthetic.sql");

describe("Database Migrations & AI Retrieval Service", () => {
  it("contains required core tables, constraints, and pgvector columns in SQL migrations", () => {
    expect(fs.existsSync(V1_PATH)).toBe(true);
    expect(fs.existsSync(V2_PATH)).toBe(true);
    expect(fs.existsSync(SEED_PATH)).toBe(true);

    const v1 = fs.readFileSync(V1_PATH, "utf8");
    expect(v1).toContain("CREATE TABLE IF NOT EXISTS tenants");
    expect(v1).toContain("CREATE TABLE IF NOT EXISTS employees");
    expect(v1).toContain("manager_id UUID REFERENCES employees(id)");
    expect(v1).toContain("CHECK (balance_days >= 0)");
    expect(v1).toContain("UNIQUE (tenant_id, period_id)");
    expect(v1).toContain("CREATE TABLE IF NOT EXISTS audit_logs");

    const v2 = fs.readFileSync(V2_PATH, "utf8");
    expect(v2).toContain("CREATE EXTENSION IF NOT EXISTS vector");
    expect(v2).toContain("CREATE TABLE IF NOT EXISTS ai_documents");
    expect(v2).toContain("CREATE TABLE IF NOT EXISTS ai_document_chunks");
    expect(v2).toContain("embedding vector(1536)");
    expect(v2).toContain("vector_cosine_ops");
  });

  it("gracefully falls back when DATABASE_URL is not configured", async () => {
    const originalUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    const health = await checkDatabaseHealth();
    expect(health.connected).toBe(false);
    expect(health.mode).toBe("in-memory-fallback");

    if (originalUrl !== undefined) {
      process.env.DATABASE_URL = originalUrl;
    }
  });

  describe("RetrievalService isolation & re-indexing", () => {
    let service: RetrievalService;

    beforeEach(() => {
      service = new RetrievalService();
    });

    it("isolates tenants and blocks unauthorized roles from restricted chunks", () => {
      service.indexDocument({
        tenantId: "tenant-a",
        sourceType: "policy",
        sourceId: "leave-policy",
        sourceReference: "Leave Policy 3.1",
        content: "Employees receive 20 annual leave days and 10 sick leave days.",
        allowedRoles: ["employee", "manager", "hr_officer", "payroll_specialist", "administrator"],
      });

      service.indexDocument({
        tenantId: "tenant-a",
        sourceType: "sop",
        sourceId: "payroll-sop",
        sourceReference: "Payroll Audit SOP",
        content: "Payroll run locks and ACH bank disbursement verification rules.",
        allowedRoles: ["hr_officer", "payroll_specialist", "administrator"],
      });

      service.indexDocument({
        tenantId: "tenant-b",
        sourceType: "policy",
        sourceId: "other-tenant-doc",
        sourceReference: "Tenant B Policy",
        content: "Tenant B confidential payroll and leave policy.",
        allowedRoles: ["employee", "payroll_specialist", "administrator"],
      });

      // Regular employee in tenant-a cannot see payroll-sop or tenant-b
      const empResults = service.retrieveRelevantChunks({
        tenantId: "tenant-a",
        role: "employee",
        query: "payroll bank disbursement",
      });
      expect(empResults.some((r) => r.sourceId === "payroll-sop")).toBe(false);
      expect(empResults.some((r) => r.sourceId === "other-tenant-doc")).toBe(false);

      // Payroll specialist in tenant-a CAN see payroll-sop, still isolated from tenant-b
      const payrollResults = service.retrieveRelevantChunks({
        tenantId: "tenant-a",
        role: "payroll_specialist",
        query: "payroll bank disbursement",
      });
      expect(payrollResults.some((r) => r.sourceId === "payroll-sop")).toBe(true);
      expect(payrollResults.some((r) => r.sourceId === "other-tenant-doc")).toBe(false);
    });

    it("excludes revoked and soft-deleted documents from retrieval", () => {
      service.indexDocument({
        tenantId: "tenant-a",
        sourceType: "policy",
        sourceId: "doc-revoke",
        sourceReference: "Revocable Policy",
        content: "Remote stipend eligibility details.",
        allowedRoles: ["employee"],
      });

      service.indexDocument({
        tenantId: "tenant-a",
        sourceType: "policy",
        sourceId: "doc-delete",
        sourceReference: "Deletable Policy",
        content: "Legacy travel reimbursement policy.",
        allowedRoles: ["employee"],
      });

      service.revokeDocument("tenant-a", "policy", "doc-revoke");
      service.softDeleteDocument("tenant-a", "policy", "doc-delete");

      const results = service.retrieveRelevantChunks({
        tenantId: "tenant-a",
        role: "employee",
        query: "stipend travel policy",
      });
      expect(results).toHaveLength(0);
    });

    it("skips identical content hashes and re-indexes when content changes", () => {
      const first = service.indexDocument({
        tenantId: "tenant-a",
        sourceType: "handbook",
        sourceId: "hb-1",
        sourceReference: "Handbook v1",
        content: "Initial handbook text about shifts.",
        allowedRoles: ["employee"],
      });
      expect(first.indexed).toBe(true);
      expect(first.reindexed).toBe(false);

      const second = service.indexDocument({
        tenantId: "tenant-a",
        sourceType: "handbook",
        sourceId: "hb-1",
        sourceReference: "Handbook v1",
        content: "Initial handbook text about shifts.",
        allowedRoles: ["employee"],
      });
      expect(second.indexed).toBe(false);
      expect(second.reindexed).toBe(false);

      const third = service.indexDocument({
        tenantId: "tenant-a",
        sourceType: "handbook",
        sourceId: "hb-1",
        sourceReference: "Handbook v2",
        content: "Updated handbook text covering overnight shifts and core hours.",
        allowedRoles: ["employee"],
      });
      expect(third.indexed).toBe(true);
      expect(third.reindexed).toBe(true);
      expect(third.contentHash).not.toBe(first.contentHash);
    });
  });
});
