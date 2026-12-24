-- PeopleCore AI-Ready Retrieval Schema (pgvector)

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS ai_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    source_type VARCHAR(48) NOT NULL,
    source_id VARCHAR(120) NOT NULL,
    source_reference VARCHAR(200) NOT NULL,
    allowed_roles TEXT[] NOT NULL DEFAULT ARRAY['employee', 'manager', 'hr_officer', 'payroll_specialist', 'administrator'],
    embedding_version VARCHAR(40) NOT NULL DEFAULT 'v1',
    content_hash CHAR(64) NOT NULL,
    retention_until TIMESTAMPTZ,
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, source_type, source_id)
);

CREATE TABLE IF NOT EXISTS ai_document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES ai_documents(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
    content TEXT NOT NULL,
    source_type VARCHAR(48) NOT NULL,
    source_id VARCHAR(120) NOT NULL,
    source_reference VARCHAR(200) NOT NULL,
    allowed_roles TEXT[] NOT NULL,
    embedding_version VARCHAR(40) NOT NULL DEFAULT 'v1',
    content_hash CHAR(64) NOT NULL,
    retention_until TIMESTAMPTZ,
    is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at TIMESTAMPTZ,
    embedding vector(1536) NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (document_id, chunk_index)
);

-- Vector similarity search index (cosine distance)
CREATE INDEX IF NOT EXISTS idx_ai_chunks_embedding_hnsw
    ON ai_document_chunks
    USING hnsw (embedding vector_cosine_ops);

-- Filtering indexes for tenant, active/non-revoked status, and role arrays
CREATE INDEX IF NOT EXISTS idx_ai_chunks_tenant_active
    ON ai_document_chunks (tenant_id, is_revoked, deleted_at);

CREATE INDEX IF NOT EXISTS idx_ai_chunks_allowed_roles_gin
    ON ai_document_chunks
    USING gin (allowed_roles);

CREATE INDEX IF NOT EXISTS idx_ai_docs_content_hash
    ON ai_documents (tenant_id, content_hash);
