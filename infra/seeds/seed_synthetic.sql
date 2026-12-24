-- Synthetic Seed Data for PeopleCore

INSERT INTO tenants (id, slug, name)
VALUES ('11111111-1111-1111-1111-111111111111', 'peoplecore-demo', 'PeopleCore Demo Corp')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO roles (code, name, description) VALUES
  ('employee', 'Employee', 'Standard self-service access'),
  ('manager', 'Manager', 'Team approvals and reviews'),
  ('hr_officer', 'HR Officer', 'Lifecycle, leave, and policy administration'),
  ('payroll_specialist', 'Payroll Specialist', 'Compensation and payroll runs'),
  ('administrator', 'Administrator', 'Full system administration')
ON CONFLICT (code) DO NOTHING;

INSERT INTO departments (id, tenant_id, name, location) VALUES
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111111', 'Engineering', 'San Francisco / Remote'),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111111', 'People Operations', 'New York'),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111111', 'Finance & Payroll', 'Chicago'),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111111', 'Product Design', 'Austin / Remote')
ON CONFLICT (tenant_id, name) DO NOTHING;

-- Employees across all 5 roles
INSERT INTO employees (id, tenant_id, employee_code, full_name, email, title, department_id, manager_id, status, joined_at) VALUES
  ('33333333-3333-3333-3333-333333333305', '11111111-1111-1111-1111-111111111111', 'PC-1001', 'David Chen', 'david.chen@peoplecore.io', 'Chief Operating Officer', '22222222-2222-2222-2222-222222222202', NULL, 'Active', '2020-01-10'),
  ('33333333-3333-3333-3333-333333333302', '11111111-1111-1111-1111-111111111111', 'PC-1011', 'Elena Vance', 'elena.vance@peoplecore.io', 'VP of Engineering', '22222222-2222-2222-2222-222222222201', '33333333-3333-3333-3333-333333333305', 'Active', '2021-02-01'),
  ('33333333-3333-3333-3333-333333333303', '11111111-1111-1111-1111-111111111111', 'PC-1018', 'Marcus Sterling', 'marcus.sterling@peoplecore.io', 'Director of People', '22222222-2222-2222-2222-222222222202', '33333333-3333-3333-3333-333333333305', 'Active', '2021-09-15'),
  ('33333333-3333-3333-3333-333333333304', '11111111-1111-1111-1111-111111111111', 'PC-1025', 'Priya Nair', 'priya.nair@peoplecore.io', 'Lead Payroll Specialist', '22222222-2222-2222-2222-222222222203', '33333333-3333-3333-3333-333333333305', 'Active', '2022-03-10'),
  ('33333333-3333-3333-3333-333333333301', '11111111-1111-1111-1111-111111111111', 'PC-1042', 'Jordan Taylor', 'jordan.taylor@peoplecore.io', 'Senior Product Engineer', '22222222-2222-2222-2222-222222222201', '33333333-3333-3333-3333-333333333302', 'Active', '2023-04-12')
ON CONFLICT (tenant_id, employee_code) DO NOTHING;

-- Shifts (Day & Overnight)
INSERT INTO shifts (tenant_id, name, start_time, end_time, is_overnight, timezone) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Standard Hybrid Day', '09:00', '17:30', FALSE, 'America/Los_Angeles'),
  ('11111111-1111-1111-1111-111111111111', 'SRE Night Watch', '22:00', '06:00', TRUE, 'UTC')
ON CONFLICT (tenant_id, name) DO NOTHING;

-- Leave Types & Balances
INSERT INTO leave_types (id, tenant_id, code, name, annual_allowance_days) VALUES
  ('44444444-4444-4444-4444-444444444401', '11111111-1111-1111-1111-111111111111', 'ANNUAL', 'Annual Leave', 20.00),
  ('44444444-4444-4444-4444-444444444402', '11111111-1111-1111-1111-111111111111', 'SICK', 'Sick Leave', 10.00),
  ('44444444-4444-4444-4444-444444444403', '11111111-1111-1111-1111-111111111111', 'PERSONAL', 'Personal Leave', 5.00)
ON CONFLICT (tenant_id, code) DO NOTHING;

INSERT INTO leave_balances (tenant_id, employee_id, leave_type_id, year, balance_days, pending_days, used_days) VALUES
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333301', '44444444-4444-4444-4444-444444444401', 2026, 11.00, 2.00, 7.00),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333301', '44444444-4444-4444-4444-444444444402', 2026, 8.00, 0.00, 2.00)
ON CONFLICT (tenant_id, employee_id, leave_type_id, year) DO NOTHING;

-- Salary Components & Payroll Period
INSERT INTO salary_components (tenant_id, code, name, category, calculation_type, is_taxable) VALUES
  ('11111111-1111-1111-1111-111111111111', 'BASE', 'Base Salary', 'Earning', 'Fixed', TRUE),
  ('11111111-1111-1111-1111-111111111111', 'STIPEND_HYB', 'Hybrid Work Stipend', 'Earning', 'Fixed', TRUE),
  ('11111111-1111-1111-1111-111111111111', 'RET_401K', '401(k) Contribution', 'Deduction', 'Percentage of Base', FALSE)
ON CONFLICT (tenant_id, code) DO NOTHING;

INSERT INTO payroll_periods (tenant_id, period_label, start_date, end_date, pay_date)
VALUES ('11111111-1111-1111-1111-111111111111', 'December 2026', '2026-12-01', '2026-12-31', '2026-12-31')
ON CONFLICT (tenant_id, period_label) DO NOTHING;

-- Sample Approved HR Policy Document Metadata for RAG
INSERT INTO ai_documents (id, tenant_id, source_type, source_id, source_reference, allowed_roles, embedding_version, content_hash, metadata)
VALUES (
  '55555555-5555-5555-5555-555555555501',
  '11111111-1111-1111-1111-111111111111',
  'handbook',
  'leave-policy-2026',
  'PeopleCore Leave Policy — Section 3.1',
  ARRAY['employee', 'manager', 'hr_officer', 'payroll_specialist', 'administrator'],
  'v1',
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  '{"category": "Policies"}'::jsonb
)
ON CONFLICT (tenant_id, source_type, source_id) DO NOTHING;
