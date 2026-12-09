import { BarChart, DonutChart, LineTrendChart } from '../components/charts/Charts';
import { ErrorState, LoadingState } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { navigate } from '../router/Router';
import { apiClient } from '../services/api';
import { formatCurrency, formatNumber } from '../utils/format';

export function BuyerDetailPage({ buyerId }: { buyerId: number }) {
  const { data, loading, error, refetch } = useApiQuery(
    () => apiClient.getBuyerDetail(buyerId),
    [buyerId]
  );

  if (loading) return <LoadingState message="Loading buyer profile..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <button type="button" className="ot-btn" onClick={() => navigate('/buyers')}>
          ← Back to Buyer Analytics
        </button>
      </div>

      <div className="ot-card" style={{ marginBottom: 16 }}>
        <h2 style={{ margin: '0 0 6px' }}>{data.buyer.name}</h2>
        <div style={{ fontSize: 12, color: 'var(--slate-500)', marginBottom: 14 }}>
          Normalized: <code>{data.buyer.normalized_name}</code> · Key: <code>{data.buyer.buyer_key}</code>
        </div>
        <div className="ot-kpi-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', marginBottom: 0 }}>
          <div className="ot-kpi-card">
            <div className="ot-kpi-label">Tender Count</div>
            <div className="ot-kpi-value">{formatNumber(data.summary.tender_count)}</div>
          </div>
          <div className="ot-kpi-card">
            <div className="ot-kpi-label">Award Count</div>
            <div className="ot-kpi-value">{formatNumber(data.summary.award_count)}</div>
          </div>
          <div className="ot-kpi-card">
            <div className="ot-kpi-label">Estimated Value</div>
            <div className="ot-kpi-value">{formatCurrency(data.summary.total_estimated_value)}</div>
          </div>
          <div className="ot-kpi-card">
            <div className="ot-kpi-label">Award Value</div>
            <div className="ot-kpi-value">{formatCurrency(data.summary.total_award_value)}</div>
          </div>
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Annual Buyer Tender Trends</h2>
          </div>
          <LineTrendChart
            data={data.annual_trends.map((t) => ({
              label: t.year ? String(t.year) : 'N/A',
              value: t.tender_count,
            }))}
            valueFormatter={(v) => formatNumber(v)}
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Procurement Category Mix</h2>
          </div>
          <DonutChart
            data={data.categories.map((c) => ({
              label: c.category || 'Unspecified',
              value: c.count,
            }))}
          />
        </div>
      </div>

      <div className="ot-card">
        <div className="ot-card-header">
          <h2 className="ot-card-title">Top Suppliers for this Buyer</h2>
        </div>
        <BarChart
          horizontal
          color="#10b981"
          data={data.top_suppliers.map((s) => ({
            label: s.supplier_name,
            value: s.award_value,
            hint: String(s.supplier_id),
          }))}
          valueFormatter={(v) => formatCurrency(v)}
          onItemClick={(item) => item.hint && navigate(`/suppliers/${item.hint}`)}
        />
      </div>
    </div>
  );
}
