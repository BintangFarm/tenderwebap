import { useState, type ReactNode } from 'react';
import {
  IconAlert,
  IconAward,
  IconBudget,
  IconBuilding,
  IconDatabase,
  IconMenu,
  IconOverview,
  IconSearch,
  IconSettings,
  IconShieldCheck,
  IconUsers,
} from '../icons/Icons';
import { navigate } from '../../router/Router';
import type { HealthResponse } from '../../types/api';

interface NavItem {
  path: string;
  label: string;
  section: 'Analytics' | 'Governance' | 'Platform';
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Overview', section: 'Analytics', icon: <IconOverview /> },
  { path: '/tenders', label: 'Tender Explorer', section: 'Analytics', icon: <IconSearch /> },
  { path: '/buyers', label: 'Buyer Analytics', section: 'Analytics', icon: <IconBuilding /> },
  { path: '/suppliers', label: 'Supplier Analytics', section: 'Analytics', icon: <IconUsers /> },
  { path: '/awards', label: 'Award Analytics', section: 'Analytics', icon: <IconAward /> },
  { path: '/budget', label: 'Budget Analytics', section: 'Analytics', icon: <IconBudget /> },
  { path: '/data-quality', label: 'Data Quality', section: 'Governance', icon: <IconShieldCheck /> },
  { path: '/anomalies', label: 'Anomaly Monitoring', section: 'Governance', icon: <IconAlert /> },
  { path: '/data-management', label: 'Data Management', section: 'Platform', icon: <IconDatabase /> },
  { path: '/settings', label: 'Settings', section: 'Platform', icon: <IconSettings /> },
];

export function AppShell({
  currentPath,
  pageTitle,
  health,
  healthError,
  children,
}: {
  currentPath: string;
  pageTitle: string;
  health: HealthResponse | null;
  healthError?: string | null;
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const isActive = (itemPath: string) => {
    if (itemPath === '/') return currentPath === '/';
    return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
  };

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    if (!q) return;
    navigate(`/tenders?search=${encodeURIComponent(q)}`);
  };

  const sections: Array<'Analytics' | 'Governance' | 'Platform'> = ['Analytics', 'Governance', 'Platform'];

  return (
    <div className="ot-shell">
      <aside className={`ot-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="ot-brand">
          <div className="ot-brand-mark">OT</div>
          <div>
            <div className="ot-brand-title">OpenTender</div>
            <div className="ot-brand-sub">Enterprise Analytics</div>
          </div>
        </div>

        <nav className="ot-nav" aria-label="Main Navigation">
          {sections.map((section) => (
            <div key={section}>
              <div className="ot-nav-section">{section}</div>
              {NAV_ITEMS.filter((i) => i.section === section).map((item) => (
                <button
                  key={item.path}
                  type="button"
                  className={`ot-nav-item ${isActive(item.path) ? 'active' : ''}`}
                  onClick={() => {
                    navigate(item.path);
                    setSidebarOpen(false);
                  }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      <div className="ot-main">
        <header className="ot-topbar">
          <div className="ot-topbar-left">
            <button
              type="button"
              className="ot-mobile-toggle"
              aria-label="Toggle Menu"
              onClick={() => setSidebarOpen((v) => !v)}
            >
              <IconMenu />
            </button>
            <h1 className="ot-page-title">{pageTitle}</h1>
          </div>

          <div className="ot-topbar-right">
            <form className="ot-quick-search" onSubmit={handleQuickSearch}>
              <IconSearch width={15} height={15} style={{ color: 'var(--slate-400)', flexShrink: 0 }} />
              <input
                type="search"
                placeholder="Search OCID, tender ID, title..."
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
              />
            </form>

            {health ? (
              <span
                className={`ot-badge ${health.dataset_status === 'ready' ? 'ot-badge-green' : 'ot-badge-amber'}`}
                title={health.fallback_reason || health.version}
              >
                {health.engine.toUpperCase()} ·{' '}
                {health.dataset_status === 'ready'
                  ? `${health.total_tenders.toLocaleString()} tenders`
                  : 'Dataset Not Loaded'}
              </span>
            ) : healthError ? (
              <span className="ot-badge ot-badge-red" title={healthError}>API Unavailable</span>
            ) : (
              <span className="ot-badge ot-badge-slate">Checking API...</span>
            )}
          </div>
        </header>

        <main className="ot-content">{children}</main>
      </div>
    </div>
  );
}
