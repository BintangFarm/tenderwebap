-- OpenTender Analytics Platform - PostgreSQL 15 Schema
-- Precision monetary columns use NUMERIC(20, 2); many-to-many award<->supplier handled via award_suppliers.

CREATE TABLE IF NOT EXISTS procurement_categories (
    id SERIAL PRIMARY KEY,
    code VARCHAR(64) NOT NULL UNIQUE,
    label VARCHAR(128) NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS buyers (
    id BIGSERIAL PRIMARY KEY,
    buyer_key VARCHAR(255) NOT NULL UNIQUE,
    external_id VARCHAR(128),
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    level VARCHAR(64),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS suppliers (
    id BIGSERIAL PRIMARY KEY,
    supplier_key VARCHAR(255) NOT NULL UNIQUE,
    external_id VARCHAR(128),
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    legal_form VARCHAR(32),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS import_jobs (
    id BIGSERIAL PRIMARY KEY,
    job_uuid VARCHAR(64) NOT NULL UNIQUE,
    filename TEXT NOT NULL,
    file_format VARCHAR(32) NOT NULL,
    file_size_bytes BIGINT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'queued',
    progress_pct INTEGER NOT NULL DEFAULT 0,
    stage VARCHAR(64) NOT NULL DEFAULT 'queued',
    detected_columns TEXT,
    column_mapping TEXT,
    total_rows BIGINT NOT NULL DEFAULT 0,
    valid_rows BIGINT NOT NULL DEFAULT 0,
    invalid_rows BIGINT NOT NULL DEFAULT 0,
    duplicate_rows BIGINT NOT NULL DEFAULT 0,
    inserted_tenders BIGINT NOT NULL DEFAULT 0,
    inserted_awards BIGINT NOT NULL DEFAULT 0,
    parquet_path TEXT,
    error_log TEXT,
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tenders (
    id BIGSERIAL PRIMARY KEY,
    ocid VARCHAR(128) NOT NULL UNIQUE,
    tender_id VARCHAR(128),
    title TEXT NOT NULL,
    buyer_id BIGINT REFERENCES buyers(id),
    category_id INTEGER REFERENCES procurement_categories(id),
    status VARCHAR(64) NOT NULL DEFAULT 'unknown',
    procurement_method VARCHAR(64),
    publication_date DATE,
    fiscal_year INTEGER,
    estimated_value NUMERIC(20, 2),
    budget_amount NUMERIC(20, 2),
    currency VARCHAR(10) NOT NULL DEFAULT 'IDR',
    source_import_id BIGINT REFERENCES import_jobs(id),
    is_valid BOOLEAN NOT NULL DEFAULT TRUE,
    quality_flags TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS awards (
    id BIGSERIAL PRIMARY KEY,
    award_uid VARCHAR(255) NOT NULL UNIQUE,
    award_id VARCHAR(128),
    tender_pk BIGINT NOT NULL REFERENCES tenders(id) ON DELETE CASCADE,
    title TEXT,
    status VARCHAR(64),
    award_date DATE,
    fiscal_year INTEGER,
    award_value NUMERIC(20, 2),
    currency VARCHAR(10) NOT NULL DEFAULT 'IDR',
    supplier_count INTEGER NOT NULL DEFAULT 0,
    source_import_id BIGINT REFERENCES import_jobs(id),
    is_valid BOOLEAN NOT NULL DEFAULT TRUE,
    quality_flags TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS award_suppliers (
    id BIGSERIAL PRIMARY KEY,
    award_pk BIGINT NOT NULL REFERENCES awards(id) ON DELETE CASCADE,
    supplier_id BIGINT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    allocated_share NUMERIC(10, 4),
    UNIQUE (award_pk, supplier_id)
);

CREATE TABLE IF NOT EXISTS data_quality_reports (
    id BIGSERIAL PRIMARY KEY,
    import_job_id BIGINT REFERENCES import_jobs(id),
    total_records BIGINT NOT NULL DEFAULT 0,
    valid_records BIGINT NOT NULL DEFAULT 0,
    invalid_records BIGINT NOT NULL DEFAULT 0,
    missing_values_count BIGINT NOT NULL DEFAULT 0,
    missing_values_pct NUMERIC(6, 2) NOT NULL DEFAULT 0,
    duplicate_records_count BIGINT NOT NULL DEFAULT 0,
    duplicate_pct NUMERIC(6, 2) NOT NULL DEFAULT 0,
    invalid_dates_count BIGINT NOT NULL DEFAULT 0,
    invalid_numeric_count BIGINT NOT NULL DEFAULT 0,
    inconsistent_categories_count BIGINT NOT NULL DEFAULT 0,
    empty_buyer_count BIGINT NOT NULL DEFAULT 0,
    empty_supplier_count BIGINT NOT NULL DEFAULT 0,
    invalid_currency_count BIGINT NOT NULL DEFAULT 0,
    duplicate_identifier_count BIGINT NOT NULL DEFAULT 0,
    broken_relationship_count BIGINT NOT NULL DEFAULT 0,
    quality_score NUMERIC(6, 2) NOT NULL DEFAULT 0,
    formula_explanation TEXT NOT NULL,
    issue_breakdown TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS anomaly_records (
    id BIGSERIAL PRIMARY KEY,
    record_id VARCHAR(255) NOT NULL,
    entity_type VARCHAR(32) NOT NULL,
    anomaly_type VARCHAR(64) NOT NULL,
    observed_value TEXT NOT NULL,
    numeric_value NUMERIC(20, 2),
    detection_method VARCHAR(64) NOT NULL,
    threshold TEXT NOT NULL,
    severity VARCHAR(16) NOT NULL,
    review_status VARCHAR(32) NOT NULL DEFAULT 'Pending Review',
    explanation TEXT NOT NULL,
    import_job_id BIGINT REFERENCES import_jobs(id),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Core Indexes for Millions of Records
CREATE INDEX IF NOT EXISTS idx_tenders_buyer_id ON tenders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_tenders_category_id ON tenders(category_id);
CREATE INDEX IF NOT EXISTS idx_tenders_status ON tenders(status);
CREATE INDEX IF NOT EXISTS idx_tenders_fiscal_year ON tenders(fiscal_year);
CREATE INDEX IF NOT EXISTS idx_tenders_pub_date ON tenders(publication_date);
CREATE INDEX IF NOT EXISTS idx_tenders_tender_id ON tenders(tender_id);
CREATE INDEX IF NOT EXISTS idx_tenders_est_val ON tenders(estimated_value);
CREATE INDEX IF NOT EXISTS idx_tenders_filter_combo ON tenders(fiscal_year, category_id, status, buyer_id);

CREATE INDEX IF NOT EXISTS idx_awards_tender_pk ON awards(tender_pk);
CREATE INDEX IF NOT EXISTS idx_awards_fiscal_year ON awards(fiscal_year);
CREATE INDEX IF NOT EXISTS idx_awards_award_date ON awards(award_date);
CREATE INDEX IF NOT EXISTS idx_awards_value ON awards(award_value);
CREATE INDEX IF NOT EXISTS idx_awards_currency ON awards(currency);

CREATE INDEX IF NOT EXISTS idx_award_suppliers_award_pk ON award_suppliers(award_pk);
CREATE INDEX IF NOT EXISTS idx_award_suppliers_supplier_id ON award_suppliers(supplier_id);

CREATE INDEX IF NOT EXISTS idx_buyers_norm_name ON buyers(normalized_name);
CREATE INDEX IF NOT EXISTS idx_suppliers_norm_name ON suppliers(normalized_name);
CREATE INDEX IF NOT EXISTS idx_anomalies_severity ON anomaly_records(severity, anomaly_type);
CREATE INDEX IF NOT EXISTS idx_anomalies_record_id ON anomaly_records(record_id);

-- Materialized View for Pre-Aggregated Annual Metrics (PostgreSQL)
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_annual_summary AS
SELECT
    t.fiscal_year,
    COALESCE(c.label, 'Unspecified') AS category_label,
    t.status AS tender_status,
    t.currency,
    COUNT(DISTINCT t.id) AS tender_count,
    COALESCE(SUM(t.estimated_value), 0) AS total_estimated_value,
    COALESCE(SUM(t.budget_amount), 0) AS total_budget_amount
FROM tenders t
LEFT JOIN procurement_categories c ON c.id = t.category_id
GROUP BY t.fiscal_year, COALESCE(c.label, 'Unspecified'), t.status, t.currency;
