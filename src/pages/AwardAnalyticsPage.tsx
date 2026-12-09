import { useState } from 'react';
import { BarChart } from '../components/charts/Charts';
import { EmptyDatasetState, ErrorState, LoadingState } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { navigate } from '../router/Router';
import { apiClient } from '../services/api';
import { formatCurrency, formatExactCurrency, formatNumber } from '../utils/format';

export function AwardAnalyticsPage() {
  const [year, setYear] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [currency, setCurrency] = useState<string>('');

  const { data, loading, error, refetch } = useApiQuery(
    () =>
      apiClient.getAwardAnalytics({
        year: year ? Number(year) : undefined,
        category: category || undefined,
        currency: currency || undefined,
      }),
    [year, category, currency]
  );

  if (loading && !data) return <LoadingState message="Calculating award statistics..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;
  if (data.dataset_status === 'not_loaded') return <EmptyDatasetState />;

  const curr = data.summary.currency || 'IDR';

  return (
    <div>
      <div className="ot-filter-bar">
        <div className="ot-field">
          <label htmlFor="aw-year">Year</label>
          <input
            id="aw-year"
            type="number"
            className="ot-input"
            placeholder="All years"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </div>
        <div className="ot-field">
          <label htmlFor="aw-cat">Category</label>
          <select id="aw-cat" className="ot-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Categories</option>
            <option value="Works">Works</option>
            <option value="Goods">Goods</option>
            <option value="Services">Services</option>
            <option value="Consulting Services">Consulting Services</option>
          </select>
        </div>
        <div className="ot-field">
          <label htmlFor="aw-curr">Currency Scope</label>
          <select id="aw-curr" className="ot-select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="">Primary ({curr})</option>
            {data.currency_breakdown.map((c) => (
              <option key={c.currency} value={c.currency}>
                {c.currency} ({c.award_count.toLocaleString()})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="ot-kpi-grid" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Award Value ({curr})</div>
          <div className="ot-kpi-value">{formatCurrency(data.summary.total_award_value, curr)}</div>
          <div className="ot-kpi-hint">{formatNumber(data.summary.award_count)} awards</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Average Award</div>
          <div className="ot-kpi-value">{formatCurrency(data.summary.average_award_value, curr)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Median Award</div>
          <div className="ot-kpi-value">{formatCurrency(data.summary.median_award_value, curr)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Minimum Award</div>
          <div className="ot-kpi-value">{formatExactCurrency(data.summary.min_award_value, curr)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Maximum Award</div>
          <div className="ot-kpi-value">{formatCurrency(data.summary.max_award_value, curr)}</div>
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Award Value Histogram ({curr})</h2>
          </div>
          <BarChart
            data={data.histogram.map((h) => ({ label: h.bucket, value: h.count }))}
            valueFormatter={(v) => `${formatNumber(v)} awards`}
            color="#6366f1"
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Annual Award Value ({curr})</h2>
          </div>
          <BarChart
            data={data.annual.map((a) => ({
              label: a.year ? String(a.year) : 'N/A',
              value: a.total_award_value,
            }))}
            valueFormatter={(v) => formatCurrency(v, curr)}
          />
        </div>
      </div>

      <div className="ot-grid-3">
        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Award by Category</h2>
          </div>
          <BarChart
            horizontal
            color="#0ea5e9"
            data={data.by_category.map((c) => ({ label: c.category, value: c.total_award_value }))}
            valueFormatter={(v) => formatCurrency(v, curr)}
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Top Buyers by Award</h2>
          </div>
          <BarChart
            horizontal
            data={data.by_buyer.slice(0, 8).map((b) => ({
              label: b.buyer_name,
              value: b.total_award_value,
              hint: String(b.buyer_id),
            }))}
            valueFormatter={(v) => formatCurrency(v, curr)}
            onItemClick={(item) => item.hint && navigate(`/buyers/${item.hint}`)}
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Top Suppliers (Allocated)</h2>
          </div>
          <BarChart
            horizontal
            color="#10b981"
            data={data.by_supplier.slice(0, 8).map((s) => ({
              label: s.supplier_name,
              value: s.allocated_award_value,
              hint: String(s.supplier_id),
            }))}
            valueFormatter={(v) => formatCurrency(v, curr)}
            onItemClick={(item) => item.hint && navigate(`/suppliers/${item.hint}`)}
          />
        </div>
      </div>
    </div>
  );
}
