import { useState } from 'react';
import { BarChart, DonutChart, LineTrendChart } from '../components/charts/Charts';
import { EmptyDatasetState, ErrorState, LoadingState, StatusBadge } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { navigate } from '../router/Router';
import { apiClient } from '../services/api';
import type { GlobalFilters } from '../types/api';
import { formatCurrency, formatNumber } from '../utils/format';

export function OverviewPage() {
  const [filters, setFilters] = useState<GlobalFilters>({});
  const [buyerInput, setBuyerInput] = useState('');
  const [supplierInput, setSupplierInput] = useState('');

  const { data, loading, error, refetch } = useApiQuery(
    () => apiClient.getOverview(filters),
    [JSON.stringify(filters)]
  );

  const applyTextFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setFilters((prev) => ({
      ...prev,
      buyer: buyerInput.trim() || undefined,
      supplier: supplierInput.trim() || undefined,
    }));
  };

  const resetFilters = () => {
    setBuyerInput('');
    setSupplierInput('');
    setFilters({});
  };

  if (loading && !data) return <LoadingState message="Loading Overview KPIs and charts..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;

  if (data.dataset_status === 'not_loaded') {
    return <EmptyDatasetState />;
  }

  const { kpis, filter_options } = data;
  const curr = kpis.primary_currency || 'IDR';

  return (
    <div>
      <form className="ot-filter-bar" onSubmit={applyTextFilters}>
        <div className="ot-field">
          <label htmlFor="ov-year">Year</label>
          <select
            id="ov-year"
            className="ot-select"
            value={filters.year ?? ''}
            onChange={(e) =>
              setFilters((p) => ({ ...p, year: e.target.value ? Number(e.target.value) : undefined }))
            }
          >
            <option value="">All Years</option>
            {filter_options.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div className="ot-field">
          <label htmlFor="ov-cat">Category</label>
          <select
            id="ov-cat"
            className="ot-select"
            value={filters.category ?? ''}
            onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value || undefined }))}
          >
            <option value="">All Categories</option>
            {filter_options.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="ot-field">
          <label htmlFor="ov-status">Status</label>
          <select
            id="ov-status"
            className="ot-select"
            value={filters.status ?? ''}
            onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value || undefined }))}
          >
            <option value="">All Statuses</option>
            {filter_options.statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="ot-field">
          <label htmlFor="ov-curr">Currency</label>
          <select
            id="ov-curr"
            className="ot-select"
            value={filters.currency ?? ''}
            onChange={(e) => setFilters((p) => ({ ...p, currency: e.target.value || undefined }))}
          >
            <option value="">Primary ({curr})</option>
            {filter_options.currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="ot-field" style={{ flex: 1, minWidth: 160 }}>
          <label htmlFor="ov-buyer">Buyer</label>
          <input
            id="ov-buyer"
            className="ot-input"
            placeholder="Filter buyer name..."
            value={buyerInput}
            onChange={(e) => setBuyerInput(e.target.value)}
          />
        </div>

        <div className="ot-field" style={{ flex: 1, minWidth: 160 }}>
          <label htmlFor="ov-supplier">Supplier</label>
          <input
            id="ov-supplier"
            className="ot-input"
            placeholder="Filter supplier name..."
            value={supplierInput}
            onChange={(e) => setSupplierInput(e.target.value)}
          />
        </div>

        <button type="submit" className="ot-btn ot-btn-primary">
          Apply
        </button>
        <button type="button" className="ot-btn" onClick={resetFilters}>
          Reset
        </button>
      </form>

      <div className="ot-kpi-grid">
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Tender Processes</div>
          <div className="ot-kpi-value">{formatNumber(kpis.total_tender_processes)}</div>
          <div className="ot-kpi-hint">Unique OCID tender processes</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Awards</div>
          <div className="ot-kpi-value">{formatNumber(kpis.total_awards)}</div>
          <div className="ot-kpi-hint">Deduplicated award records</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Buyers</div>
          <div className="ot-kpi-value">{formatNumber(kpis.total_buyers)}</div>
          <div className="ot-kpi-hint">Procuring entities</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Suppliers</div>
          <div className="ot-kpi-value">{formatNumber(kpis.total_suppliers)}</div>
          <div className="ot-kpi-hint">Distinct awarded suppliers</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Award Value ({curr})</div>
          <div className="ot-kpi-value">{formatCurrency(kpis.total_award_value, curr)}</div>
          <div className="ot-kpi-hint">
            {kpis.currency_breakdown.length > 1
              ? `${kpis.currency_breakdown.length} currencies separated`
              : `Currency: ${curr}`}
          </div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Completed Tenders</div>
          <div className="ot-kpi-value">{kpis.completed_tender_percentage.toFixed(1)}%</div>
          <div className="ot-kpi-hint">Share with complete status</div>
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Annual Tender Trends</h2>
              <div className="ot-card-sub">Number of tender processes per fiscal year</div>
            </div>
          </div>
          <LineTrendChart
            data={data.annual_tender_trends.map((d) => ({
              label: d.year ? String(d.year) : 'N/A',
              value: d.tender_count,
            }))}
            valueFormatter={(v) => formatNumber(v)}
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Annual Award Value ({curr})</h2>
              <div className="ot-card-sub">Aggregated award values by fiscal year</div>
            </div>
          </div>
          <BarChart
            data={data.annual_award_value.map((d) => ({
              label: d.year ? String(d.year) : 'N/A',
              value: d.award_value,
            }))}
            valueFormatter={(v) => formatCurrency(v, curr)}
            color="#0ea5e9"
          />
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Tender Status Distribution</h2>
              <div className="ot-card-sub">Click a segment to filter status</div>
            </div>
          </div>
          <DonutChart
            data={data.status_distribution.map((d) => ({
              label: d.status || 'unknown',
              value: d.count,
            }))}
            onSegmentClick={(label) =>
              setFilters((p) => ({ ...p, status: p.status === label ? undefined : label }))
            }
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Procurement Category Distribution</h2>
              <div className="ot-card-sub">Click a segment to filter category</div>
            </div>
          </div>
          <DonutChart
            data={data.category_distribution.map((d) => ({
              label: d.category || 'Unspecified',
              value: d.count,
            }))}
            onSegmentClick={(label) =>
              setFilters((p) => ({ ...p, category: p.category === label ? undefined : label }))
            }
          />
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Top 10 Buyers by Award Value</h2>
              <div className="ot-card-sub">Click a buyer to inspect institutional profile</div>
            </div>
          </div>
          <BarChart
            horizontal
            data={data.top_buyers.map((b) => ({
              label: b.buyer_name,
              value: b.total_award_value,
              hint: String(b.buyer_id),
            }))}
            valueFormatter={(v) => formatCurrency(v, curr)}
            color="#2563eb"
            onItemClick={(item) => item.hint && navigate(`/buyers/${item.hint}`)}
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Top 10 Suppliers (Allocated Award Value)</h2>
              <div className="ot-card-sub">Click a supplier to view buyer relationships</div>
            </div>
          </div>
          <BarChart
            horizontal
            data={data.top_suppliers.map((s) => ({
              label: s.supplier_name,
              value: s.allocated_award_value,
              hint: String(s.supplier_id),
            }))}
            valueFormatter={(v) => formatCurrency(v, curr)}
            color="#10b981"
            onItemClick={(item) => item.hint && navigate(`/suppliers/${item.hint}`)}
          />
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Award Value Distribution ({curr})</h2>
              <div className="ot-card-sub">Award counts across monetary brackets</div>
            </div>
          </div>
          <BarChart
            data={data.award_value_distribution.map((b) => ({
              label: b.bucket,
              value: b.count,
            }))}
            valueFormatter={(v) => `${formatNumber(v)} awards`}
            color="#6366f1"
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Recent Tender Records</h2>
              <div className="ot-card-sub">Latest 10 records matching active filters</div>
            </div>
            <button type="button" className="ot-btn" onClick={() => navigate('/tenders')}>
              Explore All
            </button>
          </div>
          <div className="ot-table-wrap">
            <table className="ot-table">
              <thead>
                <tr>
                  <th>OCID</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th className="ot-num">Award Value</th>
                </tr>
              </thead>
              <tbody>
                {data.recent_tenders.map((t) => (
                  <tr
                    key={t.id}
                    className="clickable"
                    onClick={() => navigate(`/tenders/${t.id}`)}
                  >
                    <td className="ot-mono">{t.ocid}</td>
                    <td>{t.title}</td>
                    <td>
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="ot-num">{formatCurrency(t.award_value, t.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
