import { navigate } from '../../router/Router';

export function LoadingState({ message = 'Loading analytics from backend...' }: { message?: string }) {
  return (
    <div className="ot-card">
      <div className="ot-empty-state">
        <div style={{ fontWeight: 600, color: 'var(--navy-900)', marginBottom: 6 }}>{message}</div>
        <div style={{ fontSize: 12 }}>Querying aggregated database views...</div>
      </div>
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
}: {
  error: string;
  onRetry?: () => void;
}) {
  return (
    <div className="ot-banner ot-banner-red" role="alert">
      <div>
        <strong>API Request Failed:</strong> {error}
        <div style={{ fontSize: 12, marginTop: 4 }}>
          Ensure the FastAPI backend is running. API base URL: {' '}
          <code>{import.meta.env.VITE_API_BASE_URL || '/api/v1 (same origin / Vite proxy)'}</code>.
          For a separate backend host, set VITE_API_BASE_URL in the frontend deployment settings.
        </div>
      </div>
      {onRetry && (
        <button type="button" className="ot-btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyDatasetState({
  title = 'Dataset Not Loaded Yet',
  description = 'The connected database currently contains no OpenTender tender records. If you already imported the dataset into Supabase, verify that the backend DATABASE_URL points to that same Supabase project. You can also upload a supported CSV, CSV.GZ, ZIP, or TAR.GZ dataset from Data Management.',
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="ot-card">
      <div className="ot-empty-state">
        <h3>{title}</h3>
        <p style={{ maxWidth: 560, margin: '0 auto 16px' }}>{description}</p>
        <button
          type="button"
          className="ot-btn ot-btn-primary"
          onClick={() => navigate('/data-management')}
        >
          Go to Data Management
        </button>
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status?: string | null }) {
  const s = (status || 'unknown').toLowerCase();
  let cls = 'ot-badge ot-badge-slate';
  if (s === 'complete' || s === 'completed' || s === 'explained') cls = 'ot-badge ot-badge-green';
  else if (s === 'planning' || s === 'active' || s === 'queued' || s === 'processing')
    cls = 'ot-badge ot-badge-blue';
  else if (s === 'medium' || s === 'under investigation' || s === 'pending review')
    cls = 'ot-badge ot-badge-amber';
  else if (s === 'cancelled' || s === 'unsuccessful' || s === 'failed' || s === 'high')
    cls = 'ot-badge ot-badge-red';
  else if (s === 'low') cls = 'ot-badge ot-badge-slate';
  return <span className={cls}>{status || 'unknown'}</span>;
}
