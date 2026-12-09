import { ErrorState, LoadingState, StatusBadge } from '../components/ui/States';
import { useApiQuery } from '../hooks/useApiQuery';
import { navigate } from '../router/Router';
import { apiClient } from '../services/api';
import { formatExactCurrency } from '../utils/format';

export function TenderDetailPage({ tenderRef }: { tenderRef: string }) {
  const { data, loading, error, refetch } = useApiQuery(
    () => apiClient.getTenderDetail(tenderRef),
    [tenderRef]
  );

  if (loading) return <LoadingState message="Loading tender detail..." />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <button type="button" className="ot-btn" onClick={() => navigate('/tenders')}>
          ← Back to Tender Explorer
        </button>
      </div>

      <div className="ot-card" style={{ marginBottom: 16 }}>
        <div className="ot-card-header">
          <div>
            <div className="ot-mono" style={{ color: 'var(--slate-500)', marginBottom: 4 }}>
              {data.ocid} {data.tender_id ? `· Tender ID: ${data.tender_id}` : ''}
            </div>
            <h2 style={{ margin: 0, fontSize: 18, color: 'var(--navy-900)' }}>{data.title}</h2>
          </div>
          <StatusBadge status={data.status} />
        </div>

        <div className="ot-grid-3" style={{ marginBottom: 0 }}>
          <div>
            <div className="ot-kpi-label">Buyer / Institution</div>
            <div style={{ fontWeight: 600 }}>
              {data.buyer_id ? (
                <a
                  href={`/buyers/${data.buyer_id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/buyers/${data.buyer_id}`);
                  }}
                >
                  {data.buyer_name}
                </a>
              ) : (
                data.buyer_name || 'Unknown'
              )}
            </div>
          </div>
          <div>
            <div className="ot-kpi-label">Category & Method</div>
            <div>
              {data.category} {data.procurement_method ? `· ${data.procurement_method}` : ''}
            </div>
          </div>
          <div>
            <div className="ot-kpi-label">Publication Date & Fiscal Year</div>
            <div>
              {data.publication_date || '—'} {data.fiscal_year ? `(FY ${data.fiscal_year})` : ''}
            </div>
          </div>
          <div>
            <div className="ot-kpi-label">Estimated Value</div>
            <div style={{ fontWeight: 700 }}>{formatExactCurrency(data.estimated_value, data.currency)}</div>
          </div>
          <div>
            <div className="ot-kpi-label">Budget Amount</div>
            <div style={{ fontWeight: 700 }}>{formatExactCurrency(data.budget_amount, data.currency)}</div>
          </div>
          <div>
            <div className="ot-kpi-label">Data Quality Flags</div>
            <div>{data.quality_flags || 'Valid (No quality flags)'}</div>
          </div>
        </div>
      </div>

      <div className="ot-card" style={{ marginBottom: 16 }}>
        <div className="ot-card-header">
          <h2 className="ot-card-title">Awards & Linked Suppliers ({data.awards.length})</h2>
        </div>
        {data.awards.length === 0 ? (
          <div className="ot-empty-state">No award records linked to this tender.</div>
        ) : (
          <div className="ot-table-wrap">
            <table className="ot-table">
              <thead>
                <tr>
                  <th>Award UID</th>
                  <th>Award Date</th>
                  <th>Status</th>
                  <th className="ot-num">Award Value</th>
                  <th>Suppliers</th>
                </tr>
              </thead>
              <tbody>
                {data.awards.map((awd) => (
                  <tr key={awd.id}>
                    <td className="ot-mono">{awd.award_uid}</td>
                    <td>{awd.award_date || '—'}</td>
                    <td>
                      <StatusBadge status={awd.status} />
                    </td>
                    <td className="ot-num">{formatExactCurrency(awd.award_value, awd.currency)}</td>
                    <td>
                      {awd.suppliers.length === 0 ? (
                        <span style={{ color: 'var(--slate-400)' }}>No supplier recorded</span>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {awd.suppliers.map((s) => (
                            <div key={s.id}>
                              <a
                                href={`/suppliers/${s.id}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  navigate(`/suppliers/${s.id}`);
                                }}
                              >
                                {s.name}
                              </a>{' '}
                              {s.allocated_share && s.allocated_share < 1 && (
                                <span className="ot-badge ot-badge-slate">
                                  {(s.allocated_share * 100).toFixed(0)}% share
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data.anomalies.length > 0 && (
        <div className="ot-card">
          <div className="ot-card-header">
            <h2 className="ot-card-title">Statistical Anomaly Indicators ({data.anomalies.length})</h2>
          </div>
          <div className="ot-table-wrap">
            <table className="ot-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Method</th>
                  <th>Observed</th>
                  <th>Severity</th>
                  <th>Explanation</th>
                </tr>
              </thead>
              <tbody>
                {data.anomalies.map((an) => (
                  <tr key={an.id}>
                    <td>{an.anomaly_type}</td>
                    <td>{an.detection_method}</td>
                    <td>{an.observed_value}</td>
                    <td>
                      <StatusBadge status={an.severity} />
                    </td>
                    <td>{an.explanation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
