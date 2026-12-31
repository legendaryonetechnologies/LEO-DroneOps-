import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  UserCheck,
  Cpu,
  ClipboardList,
  Wrench,
  ReceiptIndianRupee,
  ArrowRight,
  AlertTriangle,
  CalendarRange,
  ShieldCheck,
  Bot,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import {
  computeDashboardMetrics,
  formatDate,
  formatINR,
  isInvoiceOverdue,
  isMaintenanceDueOrOverdue,
  isMaintenanceOverdue,
  scopeByBranch,
} from '../domain/calculations';
import { Button, Card, PageHeader, StatusBadge } from '../components/ui/Primitives';

const PIE_COLORS: Record<string, string> = {
  Available: '#84cc16',
  Assigned: '#2563eb',
  'On Hold': '#f43f5e',
  'Maintenance Due': '#f97316',
  Retired: '#64748b',
};

export function DashboardPage() {
  const { db } = useAppStore();
  const branchId = db.session.activeBranchId;

  const metrics = useMemo(() => computeDashboardMetrics(db, branchId), [db, branchId]);

  const activeBranchName =
    branchId === 'ALL'
      ? 'All Branches (Combined)'
      : db.branches.find((b) => b.id === branchId)?.name ?? branchId;

  const assetStatusData = useMemo(() => {
    const counts: Record<string, number> = {};
    scopeByBranch(db.drones, branchId)
      .filter((d) => !d.archived)
      .forEach((d) => {
        counts[d.status] = (counts[d.status] ?? 0) + 1;
      });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [db.drones, branchId]);

  const projectStatusData = useMemo(() => {
    const counts: Record<string, number> = {};
    scopeByBranch(db.projects, branchId)
      .filter((p) => !p.archived)
      .forEach((p) => {
        counts[p.status] = (counts[p.status] ?? 0) + 1;
      });
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [db.projects, branchId]);

  const upcomingSchedules = useMemo(
    () =>
      scopeByBranch(db.assignments, branchId)
        .filter((a) => !a.archived && (a.status === 'Scheduled' || a.status === 'Confirmed'))
        .sort((a, b) => a.startWindow.localeCompare(b.startWindow))
        .slice(0, 5),
    [db.assignments, branchId]
  );

  const serviceAlerts = useMemo(
    () =>
      scopeByBranch(db.drones, branchId)
        .filter((d) => !d.archived && (isMaintenanceDueOrOverdue(d) || d.status === 'On Hold'))
        .slice(0, 5),
    [db.drones, branchId]
  );

  const overdueInvoices = useMemo(
    () => scopeByBranch(db.invoices, branchId).filter((i) => isInvoiceOverdue(i)),
    [db.invoices, branchId]
  );

  const recentAudit = useMemo(
    () =>
      (branchId === 'ALL' ? db.auditLog : db.auditLog.filter((a) => a.branchId === branchId)).slice(
        0,
        6
      ),
    [db.auditLog, branchId]
  );

  const kpis = [
    {
      label: 'Projects Scheduled',
      value: metrics.projectsScheduled,
      sub: `${metrics.projectsTotal} active total • ${metrics.projectsPendingApproval} pending approval`,
      icon: Briefcase,
      color: 'text-cobalt-600 dark:text-cobalt-400',
      bg: 'bg-cobalt-50 dark:bg-cobalt-500/15',
      to: '/projects?status=Scheduled',
    },
    {
      label: 'Pilots Assigned',
      value: `${metrics.pilotsAssigned} / ${metrics.pilotsTotal}`,
      sub: 'Denominator: non-archived pilots in scope',
      icon: UserCheck,
      color: 'text-cobalt-600 dark:text-cobalt-400',
      bg: 'bg-cobalt-50 dark:bg-cobalt-500/15',
      to: '/registry?tab=pilots',
    },
    {
      label: 'Equipment Held / Available',
      value: `${metrics.equipmentHeld} / ${metrics.equipmentAvailable}`,
      sub: `${metrics.equipmentTotal} active drone assets total`,
      icon: Cpu,
      color: 'text-lime-600 dark:text-lime-400',
      bg: 'bg-lime-50 dark:bg-lime-500/15',
      to: '/registry?tab=assets',
    },
    {
      label: 'Recorded Flight Logs',
      value: metrics.flightLogsCount,
      sub: `${metrics.totalFlightHours.toFixed(2)} hrs logged • ${metrics.flightLogsPendingReview} pending review`,
      icon: ClipboardList,
      color: 'text-lime-600 dark:text-lime-400',
      bg: 'bg-lime-50 dark:bg-lime-500/15',
      to: '/flight-logs',
    },
    {
      label: 'Service Due',
      value: metrics.serviceDueCount,
      sub: `${metrics.serviceOverdueCount} overdue past due date`,
      icon: Wrench,
      color: metrics.serviceOverdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600',
      bg: metrics.serviceOverdueCount > 0 ? 'bg-rose-50 dark:bg-rose-500/15' : 'bg-amber-50 dark:bg-amber-500/15',
      to: '/registry?tab=assets&status=SERVICE_DUE',
    },
    {
      label: 'Posted Revenue',
      value: formatINR(metrics.revenuePosted, db.settings.currencySymbol),
      sub: `${formatINR(metrics.revenueOutstanding, db.settings.currencySymbol)} outstanding (${metrics.overdueInvoicesCount} overdue)`,
      icon: ReceiptIndianRupee,
      color: 'text-graphite-900 dark:text-white',
      bg: 'bg-slate-100 dark:bg-graphite-700',
      to: '/billing',
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operations Command Dashboard"
        subtitle={`Scope: ${activeBranchName} • Live derived metrics from local browser store (no backend).`}
        actions={
          <>
            <Link to="/assistant">
              <Button variant="outline" size="sm">
                <Bot className="h-3.5 w-3.5 text-cobalt-600" /> Local Assistant
              </Button>
            </Link>
            <Link to="/schedule">
              <Button variant="outline" size="sm">
                <CalendarRange className="h-3.5 w-3.5" /> Schedule Grid
              </Button>
            </Link>
            <Link to="/projects">
              <Button size="sm">
                <Briefcase className="h-3.5 w-3.5" /> New Project
              </Button>
            </Link>
          </>
        }
      />

      {/* Exception Strip */}
      {(metrics.serviceOverdueCount > 0 || overdueInvoices.length > 0 || metrics.equipmentHeld > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="flex flex-wrap items-center gap-3">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              <strong>Active Exceptions:</strong> {metrics.serviceOverdueCount} overdue maintenance asset(s),{' '}
              {metrics.equipmentHeld} asset(s) on administrative hold, {overdueInvoices.length} overdue invoice(s),{' '}
              {metrics.reviewsPending} pending review(s).
            </span>
          </div>
          <Link to="/reviews" className="font-semibold text-amber-800 hover:underline dark:text-amber-300">
            Open Review Queue →
          </Link>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} to={kpi.to} className="group">
              <Card className="h-full p-4 transition hover:border-cobalt-400">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {kpi.label}
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tracking-tight text-graphite-900 dark:text-white tabular-nums truncate">
                      {kpi.value}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {kpi.sub}
                    </p>
                  </div>
                  <div className={`rounded-lg p-2.5 ${kpi.bg}`}>
                    <Icon className={`h-5 w-5 ${kpi.color}`} />
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-1 text-[11px] font-medium text-cobalt-600 opacity-80 group-hover:opacity-100 dark:text-cobalt-400">
                  Open filtered view <ArrowRight className="h-3 w-3" />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-graphite-900 dark:text-white">
                Projects by Workflow Stage
              </h2>
              <p className="text-[11px] text-slate-500">Live counts from stored project records</p>
            </div>
            <Link to="/reports" className="text-[11px] font-medium text-cobalt-600 hover:underline">
              Full Reports →
            </Link>
          </div>
          <div className="h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={projectStatusData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.25} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={46} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-2">
            <h2 className="text-sm font-semibold text-graphite-900 dark:text-white">
              Aircraft Asset Status
            </h2>
            <p className="text-[11px] text-slate-500">Custody & availability distribution</p>
          </div>
          <div className="h-[190px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={assetStatusData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={2}
                >
                  {assetStatusData.map((entry) => (
                    <Cell key={entry.name} fill={PIE_COLORS[entry.name] ?? '#64748b'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px]">
            {assetStatusData.map((d) => (
              <span key={d.name} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: PIE_COLORS[d.name] ?? '#64748b' }}
                />
                {d.name}: <strong>{d.value}</strong>
              </span>
            ))}
          </div>
        </Card>
      </div>

      {/* Operational Lists Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Upcoming Schedule */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <CalendarRange className="h-4 w-4 text-cobalt-600" /> Upcoming Assignments
            </h2>
            <Link to="/schedule" className="text-[11px] text-cobalt-600 hover:underline">
              View All
            </Link>
          </div>
          <div className="space-y-2">
            {upcomingSchedules.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No active upcoming windows.</p>
            ) : (
              upcomingSchedules.map((a) => {
                const drn = db.drones.find((d) => d.id === a.droneAssetId);
                const pil = db.pilots.find((p) => p.id === a.pilotId);
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-graphite-700 dark:bg-graphite-900/50"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-graphite-900 dark:text-white truncate">
                        {a.refCode} • {drn?.droneId}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {pil?.pilotAlias} • {a.startWindow.replace('T', ' ')}
                      </div>
                    </div>
                    <StatusBadge status={a.status} className="ml-2 shrink-0" />
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* Service & Holds */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-rose-500" /> Asset Holds & Service Due
            </h2>
            <Link to="/registry?tab=assets&status=SERVICE_DUE" className="text-[11px] text-cobalt-600 hover:underline">
              Registry
            </Link>
          </div>
          <div className="space-y-2">
            {serviceAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">All assets clear.</p>
            ) : (
              serviceAlerts.map((d) => {
                const overdue = isMaintenanceOverdue(d);
                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-graphite-700 dark:bg-graphite-900/50"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-graphite-900 dark:text-white">{d.droneId}</div>
                      <div
                        className={`text-[11px] ${
                          overdue ? 'text-rose-600 font-medium' : 'text-slate-500'
                        }`}
                      >
                        Due: {formatDate(d.maintenanceDueDate, db.settings.dateFormat)}
                        {overdue ? ' (Overdue)' : ''}
                      </div>
                    </div>
                    <StatusBadge status={d.status} />
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* Recent Activity */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Activity</h2>
            <Link to="/settings?tab=audit" className="text-[11px] text-cobalt-600 hover:underline">
              Audit Log
            </Link>
          </div>
          <div className="space-y-2 text-xs">
            {recentAudit.map((a) => (
              <div
                key={a.id}
                className="border-b border-slate-100 pb-2 last:border-0 last:pb-0 dark:border-graphite-700"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-cobalt-600 dark:text-cobalt-400">
                    {a.entityRef}
                  </span>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {a.timestamp.slice(5, 16).replace('T', ' ')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-1">
                  {a.summary}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
