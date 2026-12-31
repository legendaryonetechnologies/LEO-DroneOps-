import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { RegistryPage } from './pages/RegistryPage';
import { SchedulePage } from './pages/SchedulePage';
import { FlightLogsPage } from './pages/FlightLogsPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { BillingPage } from './pages/BillingPage';
import { InvoiceDetailPage } from './pages/InvoiceDetailPage';
import { ReportsPage } from './pages/ReportsPage';
import { AssistantPage } from './pages/AssistantPage';
import { CommunicationsPage } from './pages/CommunicationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { useAppStore } from './store/useAppStore';
import { can } from './domain/permissions';
import { ModuleKey } from './types/domain';
import { Card, EmptyState } from './components/ui/Primitives';
import { ShieldAlert } from 'lucide-react';

function Guard({ module, children }: { module: ModuleKey; children: React.ReactNode }) {
  const role = useAppStore((s) => s.db.session.activeRole);
  if (!can(role, module, 'view')) {
    return (
      <Card className="p-6">
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6 text-rose-500" />}
          title="Access restricted for current demo role"
          description="Switch to an authorized demo persona in the top-right header switcher to view this module. (Demo roles — not secure authentication.)"
        />
      </Card>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/projects" element={<Guard module="projects"><ProjectsPage /></Guard>} />
          <Route path="/projects/:id" element={<Guard module="projects"><ProjectDetailPage /></Guard>} />
          <Route path="/registry" element={<Guard module="registry"><RegistryPage /></Guard>} />
          <Route path="/schedule" element={<Guard module="schedule"><SchedulePage /></Guard>} />
          <Route path="/flight-logs" element={<Guard module="flightLogs"><FlightLogsPage /></Guard>} />
          <Route path="/reviews" element={<Guard module="reviews"><ReviewsPage /></Guard>} />
          <Route path="/billing" element={<Guard module="billing"><BillingPage /></Guard>} />
          <Route path="/billing/:id" element={<Guard module="billing"><InvoiceDetailPage /></Guard>} />
          <Route path="/reports" element={<Guard module="reports"><ReportsPage /></Guard>} />
          <Route path="/assistant" element={<Guard module="assistant"><AssistantPage /></Guard>} />
          <Route path="/communications" element={<Guard module="communications"><CommunicationsPage /></Guard>} />
          <Route path="/settings" element={<Guard module="settings"><SettingsPage /></Guard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
