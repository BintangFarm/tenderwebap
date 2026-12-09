export type DatasetStatus = 'not_loaded' | 'ready';

export interface HealthResponse {
  status: string;
  app_name: string;
  engine: 'postgresql' | 'sqlite' | string;
  version: string;
  dataset_status: DatasetStatus;
  total_tenders: number;
  total_awards: number;
  fallback_reason?: string | null;
}

export interface GlobalFilters {
  year?: number;
  category?: string;
  status?: string;
  buyer?: string;
  supplier?: string;
  currency?: string;
}

export interface FilterOptions {
  years: number[];
  categories: string[];
  statuses: string[];
  currencies: string[];
}

export interface CurrencyBreakdownItem {
  currency: string;
  award_count: number;
  total_award_value: number;
}

export interface OverviewKPIs {
  total_tender_processes: number;
  total_awards: number;
  total_buyers: number;
  total_suppliers: number;
  total_award_value: number;
  primary_currency: string;
  completed_tender_percentage: number;
  currency_breakdown: CurrencyBreakdownItem[];
}

export interface AnnualTenderPoint {
  year: number | null;
  tender_count: number;
  estimated_value: number;
}

export interface AnnualAwardPoint {
  year: number | null;
  award_count: number;
  award_value: number;
  currency: string;
}

export interface DistributionPoint {
  status?: string;
  category?: string;
  count: number;
}

export interface TopBuyerPoint {
  buyer_id: number;
  buyer_name: string;
  tender_count: number;
  award_count: number;
  total_award_value: number;
}

export interface TopSupplierPoint {
  supplier_id: number;
  supplier_name: string;
  legal_form?: string | null;
  award_count: number;
  allocated_award_value: number;
  gross_award_value: number;
}

export interface HistogramBucket {
  bucket: string;
  count: number;
  currency: string;
}

export interface TenderRow {
  id: number;
  ocid: string;
  tender_id?: string | null;
  title: string;
  buyer_id?: number | null;
  buyer_name: string;
  category: string;
  status: string;
  procurement_method?: string | null;
  publication_date?: string | null;
  fiscal_year?: number | null;
  estimated_value?: number | null;
  budget_amount?: number | null;
  currency: string;
  is_valid?: number | boolean;
  award_value: number;
}

export interface OverviewResponse {
  dataset_status: DatasetStatus;
  kpis: OverviewKPIs;
  annual_tender_trends: AnnualTenderPoint[];
  annual_award_value: AnnualAwardPoint[];
  status_distribution: DistributionPoint[];
  category_distribution: DistributionPoint[];
  top_buyers: TopBuyerPoint[];
  top_suppliers: TopSupplierPoint[];
  award_value_distribution: HistogramBucket[];
  recent_tenders: TenderRow[];
  filter_options: FilterOptions;
}

export interface PaginatedResponse<T> {
  dataset_status: DatasetStatus;
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AwardSupplierLink {
  id: number;
  name: string;
  normalized_name: string;
  legal_form?: string | null;
  allocated_share?: number | null;
}

export interface AwardDetail {
  id: number;
  award_uid: string;
  award_id?: string | null;
  title?: string | null;
  status?: string | null;
  award_date?: string | null;
  award_value?: number | null;
  currency: string;
  supplier_count: number;
  suppliers: AwardSupplierLink[];
}

export interface AnomalyRecord {
  id: number;
  record_id: string;
  entity_type: string;
  anomaly_type: string;
  observed_value: string;
  numeric_value?: number | null;
  detection_method: string;
  threshold: string;
  severity: 'Low' | 'Medium' | 'High' | string;
  review_status: string;
  explanation: string;
  created_at?: string;
}

export interface TenderDetail extends TenderRow {
  buyer_normalized_name?: string | null;
  buyer_external_id?: string | null;
  quality_flags?: string | null;
  awards: AwardDetail[];
  anomalies: AnomalyRecord[];
}

export interface BuyerRow {
  id: number;
  name: string;
  normalized_name: string;
  external_id?: string | null;
  tender_count: number;
  award_count: number;
  total_estimated_value: number;
  total_budget_amount: number;
  total_award_value: number;
}

export interface BuyerDetailResponse {
  buyer: {
    id: number;
    buyer_key: string;
    external_id?: string | null;
    name: string;
    normalized_name: string;
  };
  summary: {
    tender_count: number;
    award_count: number;
    total_estimated_value: number;
    total_budget_amount: number;
    total_award_value: number;
  };
  annual_trends: AnnualTenderPoint[];
  categories: DistributionPoint[];
  top_suppliers: Array<{
    supplier_id: number;
    supplier_name: string;
    award_count: number;
    award_value: number;
  }>;
}

export interface SupplierRow {
  id: number;
  name: string;
  normalized_name: string;
  legal_form?: string | null;
  external_id?: string | null;
  award_count: number;
  buyer_count: number;
  allocated_award_value: number;
  gross_award_value: number;
}

export interface SupplierDetailResponse {
  supplier: {
    id: number;
    supplier_key: string;
    external_id?: string | null;
    name: string;
    normalized_name: string;
    legal_form?: string | null;
  };
  summary: {
    award_count: number;
    related_buyer_count: number;
    allocated_award_value: number;
    gross_award_value: number;
  };
  trends: Array<{ year: number | null; award_count: number; award_value: number }>;
  related_buyers: Array<{
    buyer_id: number;
    buyer_name: string;
    award_count: number;
    award_value: number;
  }>;
  recent_awards: Array<{
    id: number;
    award_uid: string;
    award_date?: string | null;
    award_value?: number | null;
    currency: string;
    ocid: string;
    tender_title: string;
    buyer_name?: string | null;
  }>;
}

export interface AwardAnalyticsResponse {
  dataset_status: DatasetStatus;
  summary: {
    currency?: string;
    award_count?: number;
    total_award_value?: number;
    average_award_value?: number;
    median_award_value?: number;
    min_award_value?: number;
    max_award_value?: number;
  };
  currency_breakdown: CurrencyBreakdownItem[];
  annual: Array<{ year: number | null; award_count: number; total_award_value: number }>;
  by_category: Array<{ category: string; award_count: number; total_award_value: number }>;
  by_buyer: Array<{ buyer_id: number; buyer_name: string; award_count: number; total_award_value: number }>;
  by_supplier: Array<{
    supplier_id: number;
    supplier_name: string;
    award_count: number;
    allocated_award_value: number;
    gross_award_value: number;
  }>;
  histogram: HistogramBucket[];
}

export interface BudgetAnalyticsResponse {
  dataset_status: DatasetStatus;
  summary: {
    currency?: string;
    tender_count?: number;
    total_estimated_value?: number;
    total_budget_amount?: number;
    total_award_value?: number;
    variance_award_vs_estimated?: number;
    variance_pct_vs_estimated?: number;
    variance_award_vs_budget?: number;
    variance_pct_vs_budget?: number;
  };
  by_year: Array<{
    year: number | null;
    estimated_value: number;
    budget_amount: number;
    award_value: number;
    variance_vs_estimated: number;
    variance_pct_vs_estimated: number;
  }>;
  by_category: Array<{
    category: string;
    estimated_value: number;
    budget_amount: number;
    award_value: number;
    variance_vs_estimated: number;
    variance_pct_vs_estimated: number;
  }>;
  by_buyer: Array<{
    buyer_id: number;
    buyer_name: string;
    estimated_value: number;
    budget_amount: number;
    award_value: number;
    variance_vs_estimated: number;
    variance_pct_vs_estimated: number;
  }>;
}

export interface DataQualityResponse {
  dataset_status: DatasetStatus;
  latest_report: {
    id: number;
    total_records: number;
    valid_records: number;
    invalid_records: number;
    missing_values_count: number;
    missing_values_pct: number;
    duplicate_records_count: number;
    duplicate_pct: number;
    invalid_dates_count: number;
    invalid_numeric_count: number;
    inconsistent_categories_count: number;
    empty_buyer_count: number;
    empty_supplier_count: number;
    invalid_currency_count: number;
    duplicate_identifier_count: number;
    broken_relationship_count: number;
    quality_score: number;
    formula_explanation: string;
    issue_breakdown: Record<string, unknown>;
    created_at: string;
  } | null;
  history: Array<{
    id: number;
    total_records: number;
    valid_records: number;
    invalid_records: number;
    quality_score: number;
    missing_values_pct: number;
    duplicate_pct: number;
    created_at: string;
    filename?: string | null;
  }>;
  flagged_samples: Array<{
    ocid: string;
    title: string;
    status: string;
    publication_date?: string | null;
    estimated_value?: number | null;
    currency: string;
    quality_flags?: string | null;
  }>;
}

export interface AnomaliesResponse extends PaginatedResponse<AnomalyRecord> {
  disclaimer: string;
  summary_by_severity: Array<{ severity: string; count: number }>;
  summary_by_type: Array<{ anomaly_type: string; count: number }>;
}

export interface ImportJob {
  id: number;
  job_uuid: string;
  filename: string;
  file_format: string;
  file_size_bytes: number;
  status: string;
  progress_pct: number;
  stage: string;
  detected_columns?: string[] | null;
  column_mapping?: Record<string, string | null> | null;
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  duplicate_rows: number;
  inserted_tenders: number;
  inserted_awards: number;
  parquet_path?: string | null;
  error_log?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
}

export interface DatasetPreviewResponse {
  filename: string;
  file_format: string;
  archive_csv_files: string[];
  columns: string[];
  inferred_types: Record<string, string>;
  suggested_mapping: Record<string, string | null>;
  sample_rows: Array<Record<string, string>>;
  engine_note: string;
  saved_raw_path: string;
  file_size_bytes: number;
}

export interface SystemStatusResponse {
  database: {
    engine: string;
    version: string;
    status: string;
    database_target: string;
    fallback_reason?: string | null;
  };
  dataset: {
    dataset_status: DatasetStatus;
    total_tenders: number;
    total_awards: number;
  };
  telemetry: {
    process_ram_mb: number;
    system_cpu_percent: number;
    etl_chunk_size: number;
    max_upload_size_mb: number;
  };
  query_plan_sample: {
    engine: string;
    elapsed_ms: number;
    plan: string[];
  };
  storage: {
    raw_files: Array<{ filename: string; size_bytes: number }>;
    processed_files: Array<{ filename: string; size_bytes: number }>;
  };
}
