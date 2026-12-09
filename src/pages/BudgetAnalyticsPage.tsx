import { useState } from 'react';
import { GroupedComparisonChart } from '../components/charts/Charts';
import { EmptyDatasetState, ErrorState, LoadingState } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { apiClient } from '../services/api';
import { formatCurrency } from '../utils/format';

export function BudgetAnalyticsPage() {
  const [year, setYear] = useState('');
  const [category, setCategory] = useState('');
  const [currency, setCurrency] = useState('IDR');

  const { data, loading, error, refetch } = useApiQuery(
    () =>
      apiClient.getBudgetAnalytics({
        year: year ? Number(year) : undefined,
        category: category || undefined,
        currency: currency || 'IDR',
      }),
    [year, category, currency]
  );

  if (loading && !data) return <LoadingState message="Analyzing budget vs estimate vs award..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;
  if (data.dataset_status === 'not_loaded') return <EmptyDatasetState />;

  const s = data.summary;
  const curr = s.currency || 'IDR';

  return (
    <div>
      <div className="ot-filter-bar">
        <div className="ot-field">
          <label htmlFor="bg-year">Year</label>
          <input
            id="bg-year"
            type="number"
            className="ot-input"
            placeholder="All years"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </div>
        <div className="ot-field">
          <label htmlFor="bg-cat">Category</label>
          <select id="bg-cat" className="ot-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Categories</option>
            <option value="Works">Works</option>
            <option value="Goods">Goods</option>
            <option value="Services">Services</option>
            <option value="Consulting Services">Consulting Services</option>
          </select>
        </div>
        <div className="ot-field">
          <label htmlFor="bg-curr">Currency</label>
          <select id="bg-curr" className="ot-select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="IDR">IDR</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
          </select>
        </div>
      </div>

      <div className="ot-kpi-grid" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Estimated Tender Value</div>
          <div className="ot-kpi-value">{formatCurrency(s.total_estimated_value, curr)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Budget Amount (Pagu)</div>
          <div className="ot-kpi-value">{formatCurrency(s.total_budget_amount, curr)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Award Value</div>
          <div className="ot-kpi-value">{formatCurrency(s.total_award_value, curr)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Award vs Estimated</div>
          <div className="ot-kpi-value">{formatCurrency(s.variance_award_vs_estimated, curr)}</div>
          <div className="ot-kpi-hint">{(s.variance_pct_vs_estimated ?? 0).toFixed(2)}% variance</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Award vs Budget</div>
          <div className="ot-kpi-value">{formatCurrency(s.variance_award_vs_budget, curr)}</div>
          <div className="ot-kpi-hint">{(s.variance_pct_vs_budget ?? 0).toFixed(2)}% variance</div>
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Annual Estimated vs Budget vs Award ({curr})</h2>
          </div>
          <GroupedComparisonChart
            data={data.by_year.map((y) => ({
              label: y.year ? String(y.year) : 'N/A',
              values: [y.estimated_value, y.budget_amount, y.award_value],
            }))}
            series={[
              { name: 'Estimated Value', color: '#64748b' },
              { name: 'Budget Amount', color: '#0ea5e9' },
              { name: 'Award Value', color: '#2563eb' },
            ]}
            valueFormatter={(v) => formatCurrency(v, curr)}
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Comparison by Category ({curr})</h2>
          </div>
          <GroupedComparisonChart
            data={data.by_category.map((c) => ({
              label: c.category,
              values: [c.estimated_value, c.budget_amount, c.award_value],
            }))}
            series={[
              { name: 'Estimated Value', color: '#64748b' },
              { name: 'Budget Amount', color: '#0ea5e9' },
              { name: 'Award Value', color: '#2563eb' },
            ]}
            valueFormatter={(v) => formatCurrency(v, curr)}
          />
        </div>
      </div>

      <div className="ot-card">
        <div className="ot-card-header">
          <h2 className="ot-card-title">Institution Variance Table ({curr})</h2>
        </div>
        <div className="ot-table-wrap">
          <table className="ot-table">
            <thead>
              <tr>
                <th>Buyer</th>
                <th className="ot-num">Estimated Value</th>
                <th className="ot-num">Budget Amount</th>
                <th className="ot-num">Award Value</th>
                <th className="ot-num">Diff (Award - Est)</th>
                <th className="ot-num">% Diff</th>
              </tr>
            </thead>
            <tbody>
              {data.by_buyer.map((b) => (
                <tr key={b.buyer_id}>
                  <td style={{ fontWeight: 600 }}>{b.buyer_name}</td>
                  <td className="ot-num">{formatCurrency(b.estimated_value, curr)}</td>
                  <td className="ot-num">{formatCurrency(b.budget_amount, curr)}</td>
                  <td className="ot-num">{formatCurrency(b.award_value, curr)}</td>
                  <td className="ot-num">{formatCurrency(b.variance_vs_estimated, curr)}</td>
                  <td className="ot-num">{b.variance_pct_vs_estimated.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
