import { BarChart } from '../components/charts/Charts';
import { EmptyDatasetState, ErrorState, LoadingState, StatusBadge } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { apiClient } from '../services/api';
import { formatNumber } from '../utils/format';

export function DataQualityPage() {
  const { data, loading, error, refetch } = useApiQuery(() => apiClient.getDataQuality(), []);

  if (loading && !data) return <LoadingState message="Loading data quality metrics..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;
  if (data.dataset_status === 'not_loaded' || !data.latest_report) {
    return (
      <EmptyDatasetState
        title="No Data Quality Report Available"
        description="Import an OpenTender dataset in Data Management to generate automated quality scoring and rule checks."
      />
    );
  }

  const r = data.latest_report;
  const issueBars = [
    { label: 'Missing Values', value: r.missing_values_count },
    { label: 'Duplicate Records', value: r.duplicate_records_count },
    { label: 'Invalid Dates', value: r.invalid_dates_count },
    { label: 'Invalid Numerics', value: r.invalid_numeric_count },
    { label: 'Inconsistent Categories', value: r.inconsistent_categories_count },
    { label: 'Empty Buyer Names', value: r.empty_buyer_count },
    { label: 'Empty Supplier Names', value: r.empty_supplier_count },
    { label: 'Invalid Currencies', value: r.invalid_currency_count },
    { label: 'Duplicate Identifiers', value: r.duplicate_identifier_count },
    { label: 'Broken Relationships', value: r.broken_relationship_count },
  ];

  return (
    <div>
      <div className="ot-banner ot-banner-blue">
        <div>
          <strong>Data Quality Score Formula:</strong> {r.formula_explanation}
        </div>
      </div>

      <div className="ot-kpi-grid" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Data Quality Score</div>
          <div className="ot-kpi-value" style={{ color: r.quality_score >= 85 ? 'var(--green-600)' : 'var(--amber-600)' }}>
            {Number(r.quality_score).toFixed(1)} / 100
          </div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Valid Records</div>
          <div className="ot-kpi-value">{formatNumber(r.valid_records)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Invalid Records</div>
          <div className="ot-kpi-value" style={{ color: r.invalid_records > 0 ? 'var(--red-600)' : 'var(--navy-900)' }}>
            {formatNumber(r.invalid_records)}
          </div>
          <div className="ot-kpi-hint">Preserved & flagged (not deleted)</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Missing Value Rate</div>
          <div className="ot-kpi-value">{Number(r.missing_values_pct).toFixed(2)}%</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Duplicate Rate</div>
          <div className="ot-kpi-value">{Number(r.duplicate_pct).toFixed(2)}%</div>
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Detected Quality Issues Breakdown</h2>
          </div>
          <BarChart
            horizontal
            color="#f59e0b"
            data={issueBars}
            valueFormatter={(v) => `${formatNumber(v)}`}
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Quality Audit History</h2>
          </div>
          <div className="ot-table-wrap">
            <table className="ot-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th className="ot-num">Total</th>
                  <th className="ot-num">Valid</th>
                  <th className="ot-num">Score</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((h) => (
                  <tr key={h.id}>
                    <td>{h.filename || `Run #${h.id}`}</td>
                    <td className="ot-num">{formatNumber(h.total_records)}</td>
                    <td className="ot-num">{formatNumber(h.valid_records)}</td>
                    <td className="ot-num">{Number(h.quality_score).toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="ot-card">
        <div className="ot-card-header">
          <div>
            <h2 className="ot-card-title">Preserved Flagged Sample Records</h2>
            <div className="ot-card-sub">Invalid or flagged records retained for audit transparency</div>
          </div>
        </div>
        <div className="ot-table-wrap">
          <table className="ot-table">
            <thead>
              <tr>
                <th>OCID</th>
                <th>Title</th>
                <th>Status</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {data.flagged_samples.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: 20 }}>
                    No flagged records found.
                  </td>
                </tr>
              ) : (
                data.flagged_samples.map((s) => (
                  <tr key={s.ocid}>
                    <td className="ot-mono">{s.ocid}</td>
                    <td>{s.title}</td>
                    <td>
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="ot-mono">{s.quality_flags || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
