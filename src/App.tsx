import { AppShell } from './components/layout/AppShell';
import { useApiQuery } from './hooks/useApiQuery';
import { AnomalyMonitoringPage } from './pages/AnomalyMonitoringPage';
import { AwardAnalyticsPage } from './pages/AwardAnalyticsPage';
import { BudgetAnalyticsPage } from './pages/BudgetAnalyticsPage';
import { BuyerAnalyticsPage } from './pages/BuyerAnalyticsPage';
import { BuyerDetailPage } from './pages/BuyerDetailPage';
import { DataManagementPage } from './pages/DataManagementPage';
import { DataQualityPage } from './pages/DataQualityPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { SupplierAnalyticsPage } from './pages/SupplierAnalyticsPage';
import { SupplierDetailPage } from './pages/SupplierDetailPage';
import { TenderDetailPage } from './pages/TenderDetailPage';
import { TenderExplorerPage } from './pages/TenderExplorerPage';
import { useRoute } from './router/Router';
import { apiClient } from './services/api';

function resolvePage(path: string, onImportDone: () => void) {
  if (path === '/' || path === '') {
    return { title: 'Overview Dashboard', element: <OverviewPage /> };
  }
  if (path === '/tenders') {
    return { title: 'Tender Explorer', element: <TenderExplorerPage /> };
  }
  if (path.startsWith('/tenders/')) {
    const ref = decodeURIComponent(path.slice('/tenders/'.length));
    return { title: 'Tender Detail', element: <TenderDetailPage tenderRef={ref} /> };
  }
  if (path === '/buyers') {
    return { title: 'Buyer Analytics', element: <BuyerAnalyticsPage /> };
  }
  if (path.startsWith('/buyers/')) {
    const id = Number(path.slice('/buyers/'.length));
    return { title: 'Buyer Profile', element: <BuyerDetailPage buyerId={id} /> };
  }
  if (path === '/suppliers') {
    return { title: 'Supplier Analytics', element: <SupplierAnalyticsPage /> };
  }
  if (path.startsWith('/suppliers/')) {
    const id = Number(path.slice('/suppliers/'.length));
    return { title: 'Supplier Profile', element: <SupplierDetailPage supplierId={id} /> };
  }
  if (path === '/awards') {
    return { title: 'Award Analytics', element: <AwardAnalyticsPage /> };
  }
  if (path === '/budget') {
    return { title: 'Budget Analytics', element: <BudgetAnalyticsPage /> };
  }
  if (path === '/data-quality') {
    return { title: 'Data Quality Monitoring', element: <DataQualityPage /> };
  }
  if (path === '/anomalies') {
    return { title: 'Anomaly Monitoring', element: <AnomalyMonitoringPage /> };
  }
  if (path === '/data-management') {
    return {
      title: 'Data Management & ETL',
      element: <DataManagementPage onImportCompleted={onImportDone} />,
    };
  }
  if (path === '/settings') {
    return { title: 'Settings & System Diagnostics', element: <SettingsPage /> };
  }
  return { title: 'Overview Dashboard', element: <OverviewPage /> };
}

export function App() {
  const { path } = useRoute();
  const healthQuery = useApiQuery(() => apiClient.getHealth(), []);
  const { title, element } = resolvePage(path, healthQuery.refetch);

  return (
    <AppShell currentPath={path} pageTitle={title} health={healthQuery.data} healthError={healthQuery.error}>
      {element}
    </AppShell>
  );
}

export default App;
