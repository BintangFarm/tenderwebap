import { useState } from 'react';
import { DataTable, type ColumnDef } from '../components/table/DataTable';
import { EmptyDatasetState, ErrorState, LoadingState, StatusBadge } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { navigate, useRoute } from '../router/Router';
import { apiClient } from '../services/api';
import type { TenderRow } from '../types/api';
import { formatExactCurrency } from '../utils/format';

export function TenderExplorerPage() {
  const { query } = useRoute();
  const [search, setSearch] = useState(() => query.get('search') || '');
  const [ocid, setOcid] = useState('');
  const [tenderId, setTenderId] = useState('');
  const [title, setTitle] = useState('');
  const [year, setYear] = useState<string>('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [buyer, setBuyer] = useState('');
  const [minVal, setMinVal] = useState('');
  const [maxVal, setMaxVal] = useState('');

  const [applied, setApplied] = useState({
    search: query.get('search') || '',
    ocid: '',
    tender_id: '',
    title: '',
    year: undefined as number | undefined,
    status: '',
    category: '',
    buyer: '',
    min_value: undefined as number | undefined,
    max_value: undefined as number | undefined,
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState('publication_date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const { data, loading, error, refetch } = useApiQuery(
    () =>
      apiClient.getTenders({
        page,
        page_size: pageSize,
        sort_by: sortBy,
        sort_dir: sortDir,
        search: applied.search || undefined,
        ocid: applied.ocid || undefined,
        tender_id: applied.tender_id || undefined,
        title: applied.title || undefined,
        year: applied.year,
        status: applied.status || undefined,
        category: applied.category || undefined,
        buyer: applied.buyer || undefined,
        min_value: applied.min_value,
        max_value: applied.max_value,
      }),
    [page, pageSize, sortBy, sortDir, JSON.stringify(applied)]
  );

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setApplied({
      search: search.trim(),
      ocid: ocid.trim(),
      tender_id: tenderId.trim(),
      title: title.trim(),
      year: year ? Number(year) : undefined,
      status: status.trim(),
      category: category.trim(),
      buyer: buyer.trim(),
      min_value: minVal ? Number(minVal) : undefined,
      max_value: maxVal ? Number(maxVal) : undefined,
    });
  };

  const handleReset = () => {
    setSearch('');
    setOcid('');
    setTenderId('');
    setTitle('');
    setYear('');
    setStatus('');
    setCategory('');
    setBuyer('');
    setMinVal('');
    setMaxVal('');
    setPage(1);
    setApplied({
      search: '',
      ocid: '',
      tender_id: '',
      title: '',
      year: undefined,
      status: '',
      category: '',
      buyer: '',
      min_value: undefined,
      max_value: undefined,
    });
  };

  const toggleSort = (key: string) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir('desc');
    }
    setPage(1);
  };

  const columns: Array<ColumnDef<TenderRow>> = [
    {
      key: 'ocid',
      label: 'OCID',
      sortable: true,
      render: (r) => <span className="ot-mono">{r.ocid}</span>,
    },
    {
      key: 'title',
      label: 'Tender Title',
      sortable: true,
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>{r.title}</div>
          {r.tender_id && (
            <div style={{ fontSize: 11, color: 'var(--slate-500)' }}>ID: {r.tender_id}</div>
          )}
        </div>
      ),
    },
    {
      key: 'buyer_name',
      label: 'Buyer',
      sortable: true,
      render: (r) => r.buyer_name,
    },
    {
      key: 'category',
      label: 'Category',
      sortable: true,
      render: (r) => <span className="ot-badge ot-badge-slate">{r.category}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'publication_date',
      label: 'Pub. Date',
      sortable: true,
      render: (r) => r.publication_date || '—',
    },
    {
      key: 'estimated_value',
      label: 'Estimated Value',
      sortable: true,
      align: 'right',
      render: (r) => formatExactCurrency(r.estimated_value, r.currency),
    },
    {
      key: 'award_value',
      label: 'Award Value',
      sortable: true,
      align: 'right',
      render: (r) => formatExactCurrency(r.award_value, r.currency),
    },
  ];

  if (loading && !data) return <LoadingState message="Searching tender records..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;
  if (data.dataset_status === 'not_loaded') return <EmptyDatasetState />;

  return (
    <div>
      <form className="ot-filter-bar" onSubmit={handleApply}>
        <div className="ot-field" style={{ flex: 2, minWidth: 200 }}>
          <label htmlFor="te-global">Global Search</label>
          <input
            id="te-global"
            className="ot-input"
            placeholder="Search OCID, tender ID, or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="ot-field">
          <label htmlFor="te-ocid">OCID</label>
          <input id="te-ocid" className="ot-input" value={ocid} onChange={(e) => setOcid(e.target.value)} />
        </div>
        <div className="ot-field">
          <label htmlFor="te-tid">Tender ID</label>
          <input
            id="te-tid"
            className="ot-input"
            value={tenderId}
            onChange={(e) => setTenderId(e.target.value)}
          />
        </div>
        <div className="ot-field">
          <label htmlFor="te-title">Title</label>
          <input id="te-title" className="ot-input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="ot-field">
          <label htmlFor="te-buyer">Buyer</label>
          <input id="te-buyer" className="ot-input" value={buyer} onChange={(e) => setBuyer(e.target.value)} />
        </div>
        <div className="ot-field" style={{ minWidth: 100 }}>
          <label htmlFor="te-year">Year</label>
          <input
            id="te-year"
            type="number"
            className="ot-input"
            placeholder="e.g. 2024"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </div>
        <div className="ot-field">
          <label htmlFor="te-cat">Category</label>
          <select id="te-cat" className="ot-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All</option>
            <option value="Works">Works</option>
            <option value="Goods">Goods</option>
            <option value="Services">Services</option>
            <option value="Consulting Services">Consulting Services</option>
          </select>
        </div>
        <div className="ot-field">
          <label htmlFor="te-status">Status</label>
          <select id="te-status" className="ot-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            <option value="complete">complete</option>
            <option value="planning">planning</option>
            <option value="active">active</option>
            <option value="cancelled">cancelled</option>
          </select>
        </div>
        <div className="ot-field" style={{ minWidth: 120 }}>
          <label htmlFor="te-min">Min Est. Value</label>
          <input
            id="te-min"
            type="number"
            className="ot-input"
            value={minVal}
            onChange={(e) => setMinVal(e.target.value)}
          />
        </div>
        <div className="ot-field" style={{ minWidth: 120 }}>
          <label htmlFor="te-max">Max Est. Value</label>
          <input
            id="te-max"
            type="number"
            className="ot-input"
            value={maxVal}
            onChange={(e) => setMaxVal(e.target.value)}
          />
        </div>
        <button type="submit" className="ot-btn ot-btn-primary">
          Search
        </button>
        <button type="button" className="ot-btn" onClick={handleReset}>
          Reset
        </button>
      </form>

      <div className="ot-card">
        <div className="ot-card-header">
          <div>
            <h2 className="ot-card-title">Tender Records (Server-Side Paginated)</h2>
            <div className="ot-card-sub">Click any row to inspect tender, buyer, award, and supplier relationships</div>
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={data.items}
          rowKey={(r) => r.id}
          total={data.total}
          page={data.page}
          pageSize={data.page_size}
          totalPages={data.total_pages}
          sortBy={sortBy}
          sortDir={sortDir}
          onSortChange={toggleSort}
          onPageChange={setPage}
          onPageSizeChange={(sz) => {
            setPageSize(sz);
            setPage(1);
          }}
          onRowClick={(row) => navigate(`/tenders/${row.id}`)}
        />
      </div>
    </div>
  );
}
