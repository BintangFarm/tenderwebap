import { useState } from 'react';
import { BarChart, GroupedComparisonChart } from '../components/charts/Charts';
import { DataTable, type ColumnDef } from '../components/table/DataTable';
import { EmptyDatasetState, ErrorState, LoadingState } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { navigate } from '../router/Router';
import { apiClient } from '../services/api';
import type { BuyerRow } from '../types/api';
import { formatCurrency, formatExactCurrency, formatNumber } from '../utils/format';

export function BuyerAnalyticsPage() {
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState('total_award_value');
  const [compareIds, setCompareIds] = useState<number[]>([]);

  const { data, loading, error, refetch } = useApiQuery(
    () =>
      apiClient.getBuyersAnalytics({
        page,
        page_size: pageSize,
        sort_by: sortBy,
        search: appliedSearch || undefined,
      }),
    [page, pageSize, sortBy, appliedSearch]
  );

  const compareQuery = useApiQuery(
    () => (compareIds.length >= 2 ? apiClient.compareBuyers(compareIds) : Promise.resolve({ items: [] })),
    [compareIds.join(',')]
  );

  const toggleCompare = (id: number) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 5 ? [...prev, id] : prev
    );
  };

  if (loading && !data) return <LoadingState message="Loading buyer analytics..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;
  if (data.dataset_status === 'not_loaded') return <EmptyDatasetState />;

  const columns: Array<ColumnDef<BuyerRow>> = [
    {
      key: 'compare',
      label: 'Compare',
      render: (r) => (
        <input
          type="checkbox"
          checked={compareIds.includes(r.id)}
          onClick={(e) => e.stopPropagation()}
          onChange={() => toggleCompare(r.id)}
          aria-label={`Compare ${r.name}`}
        />
      ),
    },
    {
      key: 'name',
      label: 'Buyer Name',
      sortable: true,
      render: (r) => <span style={{ fontWeight: 600 }}>{r.name}</span>,
    },
    {
      key: 'tender_count',
      label: 'Tenders',
      sortable: true,
      align: 'right',
      render: (r) => formatNumber(r.tender_count),
    },
    {
      key: 'award_count',
      label: 'Awards',
      sortable: true,
      align: 'right',
      render: (r) => formatNumber(r.award_count),
    },
    {
      key: 'total_estimated_value',
      label: 'Total Estimated',
      sortable: true,
      align: 'right',
      render: (r) => formatExactCurrency(r.total_estimated_value),
    },
    {
      key: 'total_award_value',
      label: 'Total Award Value',
      sortable: true,
      align: 'right',
      render: (r) => formatExactCurrency(r.total_award_value),
    },
  ];

  return (
    <div>
      <div className="ot-kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Total Procuring Buyers</div>
          <div className="ot-kpi-value">{formatNumber(data.total_buyers)}</div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Top Buyer (Value)</div>
          <div className="ot-kpi-value" style={{ fontSize: 15 }}>
            {data.top_by_value[0]?.name || '—'}
          </div>
          <div className="ot-kpi-hint">
            {data.top_by_value[0] ? formatCurrency(data.top_by_value[0].total_award_value) : ''}
          </div>
        </div>
        <div className="ot-kpi-card">
          <div className="ot-kpi-label">Top Buyer (Tender Count)</div>
          <div className="ot-kpi-value" style={{ fontSize: 15 }}>
            {data.top_by_count[0]?.name || '—'}
          </div>
          <div className="ot-kpi-hint">
            {data.top_by_count[0] ? `${formatNumber(data.top_by_count[0].tender_count)} tenders` : ''}
          </div>
        </div>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Top Buyers by Award Value</h2>
          </div>
          <BarChart
            horizontal
            data={data.top_by_value.map((b) => ({ label: b.name, value: b.total_award_value, hint: String(b.id) }))}
            valueFormatter={(v) => formatCurrency(v)}
            onItemClick={(item) => item.hint && navigate(`/buyers/${item.hint}`)}
          />
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Top Buyers by Tender Count</h2>
          </div>
          <BarChart
            horizontal
            color="#0ea5e9"
            data={data.top_by_count.map((b) => ({ label: b.name, value: b.tender_count, hint: String(b.id) }))}
            valueFormatter={(v) => `${formatNumber(v)} tenders`}
            onItemClick={(item) => item.hint && navigate(`/buyers/${item.hint}`)}
          />
        </div>
      </div>

      {compareIds.length >= 2 && compareQuery.data && compareQuery.data.items.length >= 2 && (
        <div className="ot-card" style={{ marginBottom: 16 }}>
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Buyer Comparison ({compareIds.length} Selected)</h2>
              <div className="ot-card-sub">Estimated Value vs Award Value across selected institutions</div>
            </div>
            <button type="button" className="ot-btn" onClick={() => setCompareIds([])}>
              Clear Selection
            </button>
          </div>
          <GroupedComparisonChart
            data={compareQuery.data.items.map((d) => ({
              label: d.buyer.name,
              values: [d.summary.total_estimated_value, d.summary.total_award_value],
            }))}
            series={[
              { name: 'Estimated Value', color: '#64748b' },
              { name: 'Award Value', color: '#2563eb' },
            ]}
            valueFormatter={(v) => formatCurrency(v)}
          />
        </div>
      )}

      <div className="ot-card">
        <div className="ot-card-header">
          <div>
            <h2 className="ot-card-title">Buyer Ranking Table</h2>
            <div className="ot-card-sub">
              Select 2–5 buyers to compare side-by-side, or click a row for detailed buyer trends
            </div>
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
              placeholder="Search buyer..."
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
            if (k !== 'compare') {
              setSortBy(k);
              setPage(1);
            }
          }}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPageSize(sz);
            setPage(1);
          }}
          onRowClick={(r) => navigate(`/buyers/${r.id}`)}
        />
      </div>
    </div>
  );
}
