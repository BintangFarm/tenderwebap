import { useState } from 'react';
import { ErrorState, LoadingState, StatusBadge } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { apiClient } from '../services/api';
import { formatBytes, formatNumber } from '../utils/format';

export function SettingsPage() {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem('opentender_admin_key') || '');
  const [savedNotice, setSavedNotice] = useState(false);

  const { data, loading, error, refetch } = useApiQuery(() => apiClient.getSystemStatus(), []);

  const saveAdminKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminKey.trim()) {
      sessionStorage.setItem('opentender_admin_key', adminKey.trim());
    } else {
      sessionStorage.removeItem('opentender_admin_key');
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  if (loading && !data) return <LoadingState message="Inspecting system and database telemetry..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;

  return (
    <div>
      {data.database.fallback_reason && (
        <div className="ot-banner ot-banner-amber">
          <div>
            <strong>Database Engine Notice:</strong> {data.database.fallback_reason}
          </div>
        </div>
      )}

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Database & Engine Status</h2>
            <StatusBadge status={data.database.status} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <strong>Engine:</strong> {data.database.engine.toUpperCase()} ({data.database.version})
            </div>
            <div>
              <strong>Target:</strong> <span className="ot-mono">{data.database.database_target}</span>
            </div>
            <div>
              <strong>Dataset Status:</strong> <StatusBadge status={data.dataset.dataset_status} />
            </div>
            <div>
              <strong>Loaded Tenders / Awards:</strong> {formatNumber(data.dataset.total_tenders)} /{' '}
              {formatNumber(data.dataset.total_awards)}
            </div>
          </div>
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Runtime & ETL Performance Telemetry</h2>
            <button type="button" className="ot-btn" onClick={refetch}>
              Refresh
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <strong>Backend Process RAM:</strong> {data.telemetry.process_ram_mb} MB
            </div>
            <div>
              <strong>System CPU Usage:</strong> {data.telemetry.system_cpu_percent}%
            </div>
            <div>
              <strong>ETL Chunk Size:</strong> {formatNumber(data.telemetry.etl_chunk_size)} rows/batch
            </div>
            <div>
              <strong>Max Upload Size:</strong> {formatNumber(data.telemetry.max_upload_size_mb)} MB
            </div>
          </div>
        </div>
      </div>

      <div className="ot-card" style={{ marginBottom: 16 }}>
        <div className="ot-card-header">
          <div>
            <h2 className="ot-card-title">Administrator API Key (Session Only)</h2>
            <div className="ot-card-sub">
              Required for dataset uploads and anomaly review updates when ADMIN_API_KEY is configured in backend .env
            </div>
          </div>
        </div>
        <form onSubmit={saveAdminKey} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input
            type="password"
            className="ot-input"
            style={{ width: 320 }}
            placeholder="Enter X-Admin-Key..."
            value={adminKey}
            onChange={(e) => setAdminKey(e.target.value)}
          />
          <button type="submit" className="ot-btn ot-btn-primary">
            Save to Session
          </button>
          {savedNotice && <span className="ot-badge ot-badge-green">Saved</span>}
        </form>
      </div>

      <div className="ot-grid-2">
        <div className="ot-card">
          <div className="ot-card-header">
            <div>
              <h2 className="ot-card-title">Live Query Execution Plan</h2>
              <div className="ot-card-sub">
                Engine: {data.query_plan_sample.engine} · Planning/Exec: {data.query_plan_sample.elapsed_ms} ms
              </div>
            </div>
          </div>
          <pre
            className="ot-mono"
            style={{
              background: 'var(--slate-50)',
              padding: 12,
              borderRadius: 6,
              overflowX: 'auto',
              margin: 0,
            }}
          >
            {data.query_plan_sample.plan.join('\n')}
          </pre>
        </div>

        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Data Storage Inventory</h2>
          </div>
          <div style={{ fontSize: 13 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>data/raw/ ({data.storage.raw_files.length})</div>
            {data.storage.raw_files.map((f) => (
              <div key={f.filename} className="ot-mono">
                {f.filename} ({formatBytes(f.size_bytes)})
              </div>
            ))}
            <div style={{ fontWeight: 600, margin: '12px 0 6px' }}>
              data/processed/ ({data.storage.processed_files.length})
            </div>
            {data.storage.processed_files.map((f) => (
              <div key={f.filename} className="ot-mono">
                {f.filename} ({formatBytes(f.size_bytes)})
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
