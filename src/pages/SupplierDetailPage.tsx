import { BarChart, LineTrendChart } from '../components/charts/Charts';
import { ErrorState, LoadingState } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { navigate } from '../router/Router';
import { apiClient } from '../services/api';
import { formatCurrency, formatExactCurrency, formatNumber } from '../utils/format';

export function SupplierDetailPage({ supplierId }: { supplierId: number }) {
  const { data, loading, error, refetch } = useApiQuery(
    () => apiClient.getSupplierDetail(supplierId),
    [supplierId]
  );

  if (loading) return <LoadingState message="Loading supplier profile..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <button type="button" className="ot-btn" onClick={() => navigate('/suppliers')}>
          ← Back to Supplier Analytics
        </button>
      </div>

      <div className="ot-card" style={{ marginBottom: 16 }}>
        <h2 style={{ margin: '0 0 6px' }}>{data.supplier.name}</h2>
        <div style={{ fontSize: 12, color: 'var(--slate-500)', marginBottom: 14 }}>
          Legal Form: <strong>{data.supplier.legal_form || 'OTHER'}</strong> · Key:{' '}
          <code>{data.supplier.supplier_key}</code>
        </div>
        <div className="ot-kpi-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', marginBottom: 0 }}>
          <div className="ot-kpi-card">
            <div className="ot-kpi-label">Award Count</div>
            <div className="ot-kpi-value">{formatNumber(data.summary.award_count)}</div>
          </div>
          <div className="ot-kpi-card">
            <div className="ot-kpi-label">Related Buyers</div>
            <div className="ot-kpi-value">{formatNumber(data.summary.related_buyer_count)}</div>
          </div>
          <div className="ot-kpi-card">
            <div className="ot-kpi-label">Allocated Award Value</div>
            <div className="ot-kpi-value">{formatCurrency(data.summary.allocated_award_value)}</div>
          </div>
          <div className="ot-kpi-card">
            <div className="ot-kpi-label">Gross Contract Value</div>
            <div className="ot-kpi-value">{formatCurrency(data.summary.gross_award_value)}</div>
          </div>
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Supplier Annual Award Trend</h2>
          </div>
          <LineTrendChart
            data={data.trends.map((t) => ({
              label: t.year ? String(t.year) : 'N/A',
              value: t.award_value,
            }))}
            valueFormatter={(v) => formatCurrency(v)}
            color="#10b981"
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Related Buyers</h2>
          </div>
          <BarChart
            horizontal
            data={data.related_buyers.map((b) => ({
              label: b.buyer_name,
              value: b.award_value,
              hint: String(b.buyer_id),
            }))}
            valueFormatter={(v) => formatCurrency(v)}
            onItemClick={(item) => item.hint && navigate(`/buyers/${item.hint}`)}
          />
        </div>
      </div>

      <div className="ot-card">
        <div className="ot-card-header">
          <h2 className="ot-card-title">Recent Awards</h2>
        </div>
        <div className="ot-table-wrap">
          <table className="ot-table">
            <thead>
              <tr>
                <th>OCID</th>
                <th>Tender Title</th>
                <th>Buyer</th>
                <th>Award Date</th>
                <th className="ot-num">Award Value</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_awards.map((a) => (
                <tr key={a.id} className="clickable" onClick={() => navigate(`/tenders/${a.ocid}`)}>
                  <td className="ot-mono">{a.ocid}</td>
                  <td>{a.tender_title}</td>
                  <td>{a.buyer_name || 'Unknown'}</td>
                  <td>{a.award_date || '—'}</td>
                  <td className="ot-num">{formatExactCurrency(a.award_value, a.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
