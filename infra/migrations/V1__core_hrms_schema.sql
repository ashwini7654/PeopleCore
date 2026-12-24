-- PeopleCore Core HRMS Schema
-- Transaction-safe, multi-tenant relational schema with strict constraints and indexes.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tenants & Identity
CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) NOT NULL UNIQUE CHECK (
        code IN ('employee', 'manager', 'hr_officer', 'payroll_specialist', 'administrator')
    ),
    name VARCHAR(80) NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    email VARCHAR(160) NOT NULL,
    password_hash TEXT NOT NULL,
    role_code VARCHAR(40) NOT NULL REFERENCES roles(code),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, email)
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Organization & Employees
CREATE TABLE IF NOT EXISTS departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    location VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    employee_code VARCHAR(32) NOT NULL,
    full_name VARCHAR(140) NOT NULL,
    email VARCHAR(160) NOT NULL,
    title VARCHAR(120) NOT NULL,
    department_id UUID NOT NULL REFERENCES departments(id),
    manager_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    employment_type VARCHAR(32) NOT NULL DEFAULT 'Full-Time'
        CHECK (employment_type IN ('Full-Time', 'Part-Time', 'Contract')),
    status VARCHAR(32) NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'On Leave', 'Onboarding', 'Offboarding', 'Terminated')),
    joined_at DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, employee_code),
    UNIQUE (tenant_id, email)
);

CREATE TABLE IF NOT EXISTS onboarding_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    workflow_type VARCHAR(20) NOT NULL CHECK (workflow_type IN ('Onboarding', 'Offboarding')),
    title VARCHAR(200) NOT NULL,
    owner_role VARCHAR(32) NOT NULL CHECK (owner_role IN ('HR', 'IT', 'Employee', 'Manager')),
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    due_date DATE,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Shifts & Attendance
CREATE TABLE IF NOT EXISTS shifts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    is_overnight BOOLEAN NOT NULL DEFAULT FALSE,
    timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS attendance_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    shift_id UUID REFERENCES shifts(id) ON DELETE SET NULL,
    work_date DATE NOT NULL,
    clock_in TIMESTAMPTZ,
    clock_out TIMESTAMPTZ,
    status VARCHAR(32) NOT NULL DEFAULT 'Present'
        CHECK (status IN ('Present', 'Late', 'On Leave', 'Correction Pending', 'Weekend')),
    idempotency_key VARCHAR(128) NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, idempotency_key)
);

-- 4. Leave Management
CREATE TABLE IF NOT EXISTS leave_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(64) NOT NULL,
    annual_allowance_days NUMERIC(5, 2) NOT NULL CHECK (annual_allowance_days >= 0),
    UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS leave_balances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    leave_type_id UUID NOT NULL REFERENCES leave_types(id) ON DELETE CASCADE,
    year INTEGER NOT NULL,
    balance_days NUMERIC(5, 2) NOT NULL CHECK (balance_days >= 0),
    pending_days NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (pending_days >= 0),
    used_days NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (used_days >= 0),
    UNIQUE (tenant_id, employee_id, leave_type_id, year)
);

CREATE TABLE IF NOT EXISTS leave_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    leave_type_id UUID NOT NULL REFERENCES leave_types(id),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    days_count NUMERIC(5, 2) NOT NULL CHECK (days_count > 0),
    reason TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
    reviewed_by UUID REFERENCES employees(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_date >= start_date)
);

-- 5. Payroll & Compensation
CREATE TABLE IF NOT EXISTS salary_components (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(100) NOT NULL,
    category VARCHAR(32) NOT NULL CHECK (category IN ('Earning', 'Deduction', 'Employer Contribution')),
    calculation_type VARCHAR(32) NOT NULL CHECK (calculation_type IN ('Fixed', 'Percentage of Base')),
    is_taxable BOOLEAN NOT NULL DEFAULT TRUE,
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS employee_salaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    base_salary NUMERIC(14, 2) NOT NULL CHECK (base_salary >= 0),
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    effective_from DATE NOT NULL,
    effective_to DATE,
    CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

CREATE TABLE IF NOT EXISTS payroll_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    period_label VARCHAR(64) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    pay_date DATE NOT NULL,
    UNIQUE (tenant_id, period_label),
    CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS payroll_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    period_id UUID NOT NULL REFERENCES payroll_periods(id),
    idempotency_key VARCHAR(128) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'Draft'
        CHECK (status IN ('Draft', 'Pending Approval', 'Processed', 'Locked')),
    gross_total NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (gross_total >= 0),
    deductions_total NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (deductions_total >= 0),
    net_total NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (net_total >= 0),
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, period_id),
    UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS payroll_run_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    payroll_run_id UUID NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id),
    gross_pay NUMERIC(14, 2) NOT NULL CHECK (gross_pay >= 0),
    total_deductions NUMERIC(14, 2) NOT NULL CHECK (total_deductions >= 0),
    net_pay NUMERIC(14, 2) NOT NULL CHECK (net_pay >= 0),
    UNIQUE (payroll_run_id, employee_id)
);

CREATE TABLE IF NOT EXISTS deductions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    payroll_run_item_id UUID NOT NULL REFERENCES payroll_run_items(id) ON DELETE CASCADE,
    component_id UUID NOT NULL REFERENCES salary_components(id),
    label VARCHAR(120) NOT NULL,
    amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0)
);

CREATE TABLE IF NOT EXISTS payslips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    payroll_run_id UUID NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
    period_id UUID NOT NULL REFERENCES payroll_periods(id),
    employee_id UUID NOT NULL REFERENCES employees(id),
    gross_pay NUMERIC(14, 2) NOT NULL CHECK (gross_pay >= 0),
    total_deductions NUMERIC(14, 2) NOT NULL CHECK (total_deductions >= 0),
    net_pay NUMERIC(14, 2) NOT NULL CHECK (net_pay >= 0),
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, period_id, employee_id)
);

-- 6. Performance, Documents & Append-Only Audit Logs
CREATE TABLE IF NOT EXISTS performance_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    reviewer_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    cycle VARCHAR(64) NOT NULL,
    rating NUMERIC(3, 2) CHECK (rating >= 0 AND rating <= 5),
    status VARCHAR(32) NOT NULL DEFAULT 'Scheduled'
        CHECK (status IN ('Scheduled', 'Self-Review Due', 'Completed')),
    self_reflection TEXT,
    manager_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(40) NOT NULL CHECK (category IN ('Policies', 'Contracts', 'Tax Forms')),
    storage_key TEXT NOT NULL,
    allowed_roles TEXT[] NOT NULL DEFAULT ARRAY['employee', 'manager', 'hr_officer', 'payroll_specialist', 'administrator'],
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Append-only audit log table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_role VARCHAR(40) NOT NULL,
    action VARCHAR(80) NOT NULL,
    target_entity VARCHAR(120) NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Practical B-Tree Indexes
CREATE INDEX IF NOT EXISTS idx_employees_tenant_dept ON employees (tenant_id, department_id);
CREATE INDEX IF NOT EXISTS idx_employees_tenant_manager ON employees (tenant_id, manager_id);
CREATE INDEX IF NOT EXISTS idx_attendance_tenant_emp_date ON attendance_events (tenant_id, employee_id, work_date DESC);
CREATE INDEX IF NOT EXISTS idx_leave_req_tenant_status ON leave_requests (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_leave_req_tenant_emp ON leave_requests (tenant_id, employee_id, start_date);
CREATE INDEX IF NOT EXISTS idx_payslips_tenant_period ON payslips (tenant_id, period_id);
CREATE INDEX IF NOT EXISTS idx_payslips_tenant_emp ON payslips (tenant_id, employee_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created ON audit_logs (tenant_id, created_at DESC);
