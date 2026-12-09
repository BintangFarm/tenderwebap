import { useState } from 'react';
import { BarChart } from '../components/charts/Charts';
import { DataTable, type ColumnDef } from '../components/table/DataTable';
import { EmptyDatasetState, ErrorState, LoadingState } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { navigate } from '../router/Router';
import { apiClient } from '../services/api';
import type { SupplierRow } from '../types/api';
import { formatCurrency, formatExactCurrency, formatNumber } from '../utils/format';

export function SupplierAnalyticsPage() {
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState('allocated_award_value');

  const { data, loading, error, refetch } = useApiQuery(
    () =>
      apiClient.getSuppliersAnalytics({
        page,
        page_size: pageSize,
        sort_by: sortBy,
        search: appliedSearch || undefined,
      }),
    [page, pageSize, sortBy, appliedSearch]
  );

  if (loading && !data) return <LoadingState message="Loading supplier analytics..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;
  if (data.dataset_status === 'not_loaded') return <EmptyDatasetState />;

  const columns: Array<ColumnDef<SupplierRow>> = [
    {
      key: 'name',
      label: 'Supplier Name',
      sortable: true,
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.name}</div>
          <div style={{ fontSize: 11, color: 'var(--slate-500)' }}>Normalized: {r.normalized_name}</div>
        </div>
      ),
    },
    {
      key: 'legal_form',
      label: 'Entity Form',
      sortable: true,
      render: (r) => <span className="ot-badge ot-badge-slate">{r.legal_form || 'OTHER'}</span>,
    },
    {
      key: 'award_count',
      label: 'Awards',
      sortable: true,
      align: 'right',
      render: (r) => formatNumber(r.award_count),
    },
    {
      key: 'buyer_count',
      label: 'Related Buyers',
      sortable: true,
      align: 'right',
      render: (r) => formatNumber(r.buyer_count),
    },
    {
      key: 'allocated_award_value',
      label: 'Allocated Value',
      sortable: true,
      align: 'right',
      render: (r) => formatExactCurrency(r.allocated_award_value),
    },
    {
      key: 'gross_award_value',
      label: 'Gross Contract Value',
      sortable: true,
      align: 'right',
      render: (r) => formatExactCurrency(r.gross_award_value),
    },
  ];

  return (
    <div>
      <div className="ot-banner ot-banner-blue">
        <div>
          <strong>Entity Preservation Rule:</strong> Punctuation and casing variants (e.g. <code>PT. Maju</code> vs{' '}
          <code>PT Maju</code>) are normalized, while distinct legal forms (<code>PT</code> vs <code>CV</code>) and
          external IDs are never merged.
        </div>
      </div>

      <div className="ot-kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Unique Suppliers</div>
          <div className="ot-kpi-value">{formatNumber(data.total_unique_suppliers)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Top 5 Supplier Concentration</div>
          <div className="ot-kpi-value">{data.top5_award_share_pct.toFixed(1)}%</div>
          <div className="ot-kpi-hint">Share of total awarded contracts</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Leading Supplier</div>
          <div className="ot-kpi-value" style={{ fontSize: 15 }}>
            {data.top_suppliers[0]?.name || '—'}
          </div>
          <div className="ot-kpi-hint">
            {data.top_suppliers[0] ? formatCurrency(data.top_suppliers[0].allocated_award_value) : ''}
          </div>
        </div>
      </div>

      <div className="ot-card" style={{ marginBottom: 16 }}>
        <div className="ot-card-header">
          <h2 className="ot-card-title">Top 10 Suppliers by Allocated Award Value</h2>
        </div>
        <BarChart
          horizontal
          color="#10b981"
          data={data.top_suppliers.map((s) => ({
            label: s.name,
            value: s.allocated_award_value,
            hint: String(s.id),
          }))}
          valueFormatter={(v) => formatCurrency(v)}
          onItemClick={(item) => item.hint && navigate(`/suppliers/${item.hint}`)}
        />
      </div>

      <div className="ot-card">
        <div className="ot-card-header">
          <div>
            <h2 className="ot-card-title">Supplier Registry & Concentration Table</h2>
            <div className="ot-card-sub">Click any supplier to view related buyers and award history</div>
          </div>
          <form
            style={{ display: 'flex', gap: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setAppliedSearch(search.trim());
            }}
          >
            <input
              className="ot-input"
              placeholder="Search supplier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit" className="ot-btn ot-btn-primary">
              Search
            </button>
          </form>
        </div>

        <DataTable
          columns={columns}
          rows={data.table.items}
          rowKey={(r) => r.id}
          total={data.table.total}
          page={data.table.page}
          pageSize={data.table.page_size}
          totalPages={data.table.total_pages}
          sortBy={sortBy}
          sortDir="desc"
          onSortChange={(k) => {
            setSortBy(k);
            setPage(1);
          }}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPageSize(sz);
            setPage(1);
          }}
          onRowClick={(r) => navigate(`/suppliers/${r.id}`)}
        />
      </div>
    </div>
  );
}
