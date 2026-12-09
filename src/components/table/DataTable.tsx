import type { ReactNode } from 'react';

export interface ColumnDef<T> {
  key: string;
  label: string;
  sortable?: boolean;
  align?: 'left' | 'right';
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  total,
  page,
  pageSize,
  totalPages,
  sortBy,
  sortDir,
  onSortChange,
  onPageChange,
  onPageSizeChange,
  onRowClick,
  emptyMessage = 'No matching records found.',
}: {
  columns: Array<ColumnDef<T>>;
  rows: T[];
  rowKey: (row: T) => string | number;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  onSortChange?: (key: string) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
}) {
  return (
    <div>
      <div className="ot-table-wrap">
        <table className="ot-table">
          <thead>
            <tr>
              {columns.map((col) => {
                const isSorted = sortBy === col.key;
                return (
                  <th
                    key={col.key}
                    className={col.sortable && onSortChange ? 'sortable' : undefined}
                    style={{ textAlign: col.align === 'right' ? 'right' : 'left' }}
                    onClick={() => col.sortable && onSortChange?.(col.key)}
                  >
                    {col.label}
                    {isSorted ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: 'center', padding: 28, color: 'var(--slate-500)' }}>
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className={onRowClick ? 'clickable' : undefined}
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={col.align === 'right' ? 'ot-num' : undefined}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="ot-pagination">
        <div>
          Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total.toLocaleString()} total records)
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {onPageSizeChange && (
            <select
              className="ot-select"
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              <option value={25}>25 rows</option>
              <option value={50}>50 rows</option>
              <option value={100}>100 rows</option>
            </select>
          )}
          <button
            type="button"
            className="ot-btn"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className="ot-btn"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
