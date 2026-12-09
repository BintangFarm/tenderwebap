import { useState } from 'react';
import { BarChart } from '../components/charts/Charts';
import { DataTable, type ColumnDef } from '../components/table/DataTable';
import { EmptyDatasetState, ErrorState, LoadingState, StatusBadge } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { apiClient } from '../services/api';
import type { AnomalyRecord } from '../types/api';
import { formatNumber } from '../utils/format';

export function AnomalyMonitoringPage() {
  const [severity, setSeverity] = useState('');
  const [anomalyType, setAnomalyType] = useState('');
  const [reviewStatus, setReviewStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const { data, loading, error, refetch } = useApiQuery(
    () =>
      apiClient.getAnomalies({
        page,
        page_size: pageSize,
        severity: severity || undefined,
        anomaly_type: anomalyType || undefined,
        review_status: reviewStatus || undefined,
      }),
    [page, pageSize, severity, anomalyType, reviewStatus]
  );

  const handleStatusChange = async (id: number, nextStatus: string) => {
    setUpdateError(null);
    const adminKey = sessionStorage.getItem('opentender_admin_key') || undefined;
    try {
      await apiClient.updateAnomalyStatus(id, nextStatus, adminKey);
      refetch();
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Failed to update review status');
    }
  };

  if (loading && !data) return <LoadingState message="Loading statistical anomaly signals..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;
  if (data.dataset_status === 'not_loaded') return <EmptyDatasetState />;

  const sevMap = Object.fromEntries(data.summary_by_severity.map((s) => [s.severity, s.count]));

  const columns: Array<ColumnDef<AnomalyRecord>> = [
    {
      key: 'record_id',
      label: 'Record ID',
      render: (r) => <span className="ot-mono">{r.record_id}</span>,
    },
    {
      key: 'anomaly_type',
      label: 'Anomaly Type',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.anomaly_type}</div>
          <div style={{ fontSize: 11, color: 'var(--slate-500)' }}>{r.explanation}</div>
        </div>
      ),
    },
    {
      key: 'observed_value',
      label: 'Observed Value',
      render: (r) => r.observed_value,
    },
    {
      key: 'detection_method',
      label: 'Method & Threshold',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 500 }}>{r.detection_method}</div>
          <div style={{ fontSize: 11, color: 'var(--slate-500)' }}>{r.threshold}</div>
        </div>
      ),
    },
    {
      key: 'severity',
      label: 'Severity',
      render: (r) => <StatusBadge status={r.severity} />,
    },
    {
      key: 'review_status',
      label: 'Review Status',
      render: (r) => (
        <select
          className="ot-select"
          value={r.review_status}
          onChange={(e) => handleStatusChange(r.id, e.target.value)}
          aria-label={`Review status for ${r.record_id}`}
        >
          <option value="Pending Review">Pending Review</option>
          <option value="Under Investigation">Under Investigation</option>
          <option value="Explained">Explained</option>
          <option value="Dismissed">Dismissed</option>
        </select>
      ),
    },
  ];

  return (
    <div>
      <div className="ot-banner ot-banner-amber">
        <div>
          <strong>Statistical Screening Notice:</strong> {data.disclaimer}
        </div>
      </div>

      {updateError && <ErrorState error={updateError} />}

      <div className="ot-kpi-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Flagged Signals</div>
          <div className="ot-kpi-value">{formatNumber(data.total)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">High Severity</div>
          <div className="ot-kpi-value" style={{ color: 'var(--red-600)' }}>
            {formatNumber(sevMap['High'] || 0)}
          </div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Medium Severity</div>
          <div className="ot-kpi-value" style={{ color: 'var(--amber-600)' }}>
            {formatNumber(sevMap['Medium'] || 0)}
          </div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Low Severity</div>
          <div className="ot-kpi-value">{formatNumber(sevMap['Low'] || 0)}</div>
        </div>
      </div>

      <div className="ot-card" style={{ marginBottom: 16 }}>
        <div className="ot-card-header">
          <h2 className="ot-card-title">Anomalies by Statistical Category</h2>
        </div>
        <BarChart
          horizontal
          color="#ef4444"
          data={data.summary_by_type.map((t) => ({ label: t.anomaly_type, value: t.count }))}
          valueFormatter={(v) => `${formatNumber(v)} signals`}
        />
      </div>

      <div className="ot-filter-bar">
        <div className="ot-field">
          <label htmlFor="an-sev">Severity</label>
          <select
            id="an-sev"
            className="ot-select"
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Severities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
        <div className="ot-field">
          <label htmlFor="an-type">Anomaly Type</label>
          <select
            id="an-type"
            className="ot-select"
            value={anomalyType}
            onChange={(e) => {
              setAnomalyType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Types</option>
            <option value="Extreme Award Value">Extreme Award Value</option>
            <option value="Unusual Procurement Value">Unusual Procurement Value</option>
            <option value="Duplicate Award">Duplicate Award</option>
            <option value="Supplier Concentration">Supplier Concentration</option>
            <option value="Missing Information">Missing Information</option>
            <option value="Unusual Data Pattern">Unusual Data Pattern</option>
          </select>
        </div>
        <div className="ot-field">
          <label htmlFor="an-rev">Review Status</label>
          <select
            id="an-rev"
            className="ot-select"
            value={reviewStatus}
            onChange={(e) => {
              setReviewStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Review Statuses</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Under Investigation">Under Investigation</option>
            <option value="Explained">Explained</option>
            <option value="Dismissed">Dismissed</option>
          </select>
        </div>
      </div>

      <div className="ot-card">
        <DataTable
          columns={columns}
          rows={data.items}
          rowKey={(r) => r.id}
          total={data.total}
          page={data.page}
          pageSize={data.page_size}
          totalPages={data.total_pages}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPageSize(sz);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
}
