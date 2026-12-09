import type {
  AnomaliesResponse,
  AnomalyRecord,
  AwardAnalyticsResponse,
  BudgetAnalyticsResponse,
  BuyerDetailResponse,
  BuyerRow,
  DataQualityResponse,
  DatasetPreviewResponse,
  GlobalFilters,
  HealthResponse,
  ImportJob,
  OverviewResponse,
  PaginatedResponse,
  SupplierDetailResponse,
  SupplierRow,
  SystemStatusResponse,
  TenderDetail,
  TenderRow,
} from '../types/api';

const BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').trim().replace(/\/+$/, '');
const API_PREFIX = '/api/v1';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${API_PREFIX}${path}`, init);
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { detail?: string };
      if (errBody.detail) message = errBody.detail;
    } catch {
      // keep default HTTP status message
    }
    throw new ApiError(message, res.status);
  }
  return (await res.json()) as T;
}

function adminHeaders(adminKey?: string): HeadersInit {
  return adminKey ? { 'X-Admin-Key': adminKey } : {};
}

export const apiClient = {
  getHealth(): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/health');
  },

  getSystemStatus(): Promise<SystemStatusResponse> {
    return requestJson<SystemStatusResponse>('/settings/status');
  },

  getOverview(filters: GlobalFilters = {}): Promise<OverviewResponse> {
    return requestJson<OverviewResponse>(
      `/overview${buildQuery({
        year: filters.year,
        category: filters.category,
        status: filters.status,
        buyer: filters.buyer,
        supplier: filters.supplier,
        currency: filters.currency,
      })}`
    );
  },

  getTenders(params: {
    page?: number;
    page_size?: number;
    sort_by?: string;
    sort_dir?: 'asc' | 'desc';
    year?: number;
    category?: string;
    status?: string;
    buyer?: string;
    search?: string;
    ocid?: string;
    tender_id?: string;
    title?: string;
    min_value?: number;
    max_value?: number;
  }): Promise<PaginatedResponse<TenderRow>> {
    return requestJson<PaginatedResponse<TenderRow>>(`/tenders${buildQuery(params)}`);
  },

  getTenderDetail(idOrOcid: string): Promise<TenderDetail> {
    return requestJson<TenderDetail>(`/tenders/${encodeURIComponent(idOrOcid)}`);
  },

  getBuyersAnalytics(params: {
    page?: number;
    page_size?: number;
    sort_by?: string;
    year?: number;
    search?: string;
  }): Promise<{
    dataset_status: string;
    total_buyers: number;
    top_by_value: BuyerRow[];
    top_by_count: BuyerRow[];
    table: PaginatedResponse<BuyerRow>;
  }> {
    return requestJson(`/analytics/buyers${buildQuery(params)}`);
  },

  getBuyerDetail(id: number): Promise<BuyerDetailResponse> {
    return requestJson<BuyerDetailResponse>(`/buyers/${id}`);
  },

  compareBuyers(ids: number[]): Promise<{ items: BuyerDetailResponse[] }> {
    return requestJson<{ items: BuyerDetailResponse[] }>(
      `/buyers/compare${buildQuery({ ids: ids.join(',') })}`
    );
  },

  getSuppliersAnalytics(params: {
    page?: number;
    page_size?: number;
    sort_by?: string;
    search?: string;
  }): Promise<{
    dataset_status: string;
    total_unique_suppliers: number;
    top5_award_share_pct: number;
    top_suppliers: SupplierRow[];
    table: PaginatedResponse<SupplierRow>;
  }> {
    return requestJson(`/analytics/suppliers${buildQuery(params)}`);
  },

  getSupplierDetail(id: number): Promise<SupplierDetailResponse> {
    return requestJson<SupplierDetailResponse>(`/suppliers/${id}`);
  },

  getAwardAnalytics(filters: {
    year?: number;
    category?: string;
    currency?: string;
  }): Promise<AwardAnalyticsResponse> {
    return requestJson<AwardAnalyticsResponse>(`/analytics/awards${buildQuery(filters)}`);
  },

  getBudgetAnalytics(filters: {
    year?: number;
    category?: string;
    currency?: string;
  }): Promise<BudgetAnalyticsResponse> {
    return requestJson<BudgetAnalyticsResponse>(`/analytics/budget${buildQuery(filters)}`);
  },

  getDataQuality(): Promise<DataQualityResponse> {
    return requestJson<DataQualityResponse>('/data-quality');
  },

  getAnomalies(params: {
    page?: number;
    page_size?: number;
    severity?: string;
    anomaly_type?: string;
    review_status?: string;
  }): Promise<AnomaliesResponse> {
    return requestJson<AnomaliesResponse>(`/anomalies${buildQuery(params)}`);
  },

  updateAnomalyStatus(id: number, reviewStatus: string, adminKey?: string): Promise<AnomalyRecord> {
    return requestJson<AnomalyRecord>(`/anomalies/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...adminHeaders(adminKey),
      },
      body: JSON.stringify({ review_status: reviewStatus }),
    });
  },

  getImports(): Promise<{ items: ImportJob[] }> {
    return requestJson<{ items: ImportJob[] }>('/imports');
  },

  getImportJob(jobUuid: string): Promise<ImportJob> {
    return requestJson<ImportJob>(`/imports/${encodeURIComponent(jobUuid)}`);
  },

  previewDataset(file: File, adminKey?: string): Promise<DatasetPreviewResponse> {
    const form = new FormData();
    form.append('file', file);
    return requestJson<DatasetPreviewResponse>('/imports/preview', {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: form,
    });
  },

  startImport(
    options: { file?: File; rawFilename?: string; columnMapping?: Record<string, string | null> },
    adminKey?: string
  ): Promise<ImportJob> {
    const form = new FormData();
    if (options.file) form.append('file', options.file);
    if (options.rawFilename) form.append('raw_filename', options.rawFilename);
    if (options.columnMapping) {
      form.append('column_mapping_json', JSON.stringify(options.columnMapping));
    }
    return requestJson<ImportJob>('/imports', {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: form,
    });
  },
};
