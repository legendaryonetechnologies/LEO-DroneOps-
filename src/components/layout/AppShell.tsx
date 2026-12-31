import React, { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  Cpu,
  CalendarRange,
  ClipboardList,
  ShieldCheck,
  ReceiptIndianRupee,
  BarChart3,
  Bot,
  MessageSquareText,
  Settings,
  Menu,
  X,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Building2,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { ToastContainer } from '../ui/ToastContainer';
import { useAppStore } from '../../store/useAppStore';
import { can, DEMO_ROLES, getRoleMeta } from '../../domain/permissions';
import { isInvoiceOverdue, isMaintenanceOverdue, scopeByBranch } from '../../domain/calculations';
import { ModuleKey, RoleId } from '../../types/domain';
import { cn } from '../ui/Primitives';

interface NavItem {
  key: ModuleKey;
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', to: '/', icon: LayoutDashboard, group: 'Overview' },
  { key: 'projects', label: 'Clients & Projects', to: '/projects', icon: Briefcase, group: 'Operations' },
  { key: 'registry', label: 'Asset & Pilot Registry', to: '/registry', icon: Cpu, group: 'Operations' },
  { key: 'schedule', label: 'Schedule & Assignments', to: '/schedule', icon: CalendarRange, group: 'Operations' },
  { key: 'flightLogs', label: 'Flight Log Records', to: '/flight-logs', icon: ClipboardList, group: 'Operations' },
  { key: 'reviews', label: 'Equipment & Review', to: '/reviews', icon: ShieldCheck, group: 'Quality & Billing' },
  { key: 'billing', label: 'Billing & Invoices', to: '/billing', icon: ReceiptIndianRupee, group: 'Quality & Billing' },
  { key: 'reports', label: 'Reports Centre', to: '/reports', icon: BarChart3, group: 'Intelligence' },
  { key: 'assistant', label: 'Local AI Assistant', to: '/assistant', icon: Bot, group: 'Intelligence' },
  { key: 'communications', label: 'Comms Demo', to: '/communications', icon: MessageSquareText, group: 'Intelligence' },
  { key: 'settings', label: 'Settings', to: '/settings', icon: Settings, group: 'System' },
];

const GROUPS = ['Overview', 'Operations', 'Quality & Billing', 'Intelligence', 'System'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { db, setRole, setActiveBranch, toggleTheme } = useAppStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const activeRole = db.session.activeRole;
  const activeBranchId = db.session.activeBranchId;
  const roleMeta = getRoleMeta(activeRole);

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => can(activeRole, item.key, 'view')),
    [activeRole]
  );

  // Derive live local alerts
  const alerts = useMemo(() => {
    const list: Array<{ id: string; title: string; subtitle: string; to: string; level: 'danger' | 'warning' }> = [];
    const drones = scopeByBranch(db.drones, activeBranchId).filter((d) => !d.archived);
    drones.forEach((d) => {
      if (isMaintenanceOverdue(d)) {
        list.push({
          id: `mnt_${d.id}`,
          title: `Service overdue: ${d.droneId}`,
          subtitle: `Due date ${d.maintenanceDueDate}`,
          to: `/registry?tab=assets&search=${encodeURIComponent(d.droneId)}`,
          level: 'danger',
        });
      } else if (d.status === 'On Hold') {
        list.push({
          id: `hld_${d.id}`,
          title: `Asset held: ${d.droneId}`,
          subtitle: d.lastServiceNote.slice(0, 60),
          to: `/reviews`,
          level: 'warning',
        });
      }
    });
    const invoices = scopeByBranch(db.invoices, activeBranchId);
    invoices.forEach((inv) => {
      if (isInvoiceOverdue(inv)) {
        list.push({
          id: `inv_${inv.id}`,
          title: `Invoice overdue: ${inv.refCode}`,
          subtitle: `${inv.clientAlias} • Due ${inv.dueDate}`,
          to: `/billing/${inv.id}`,
          level: 'danger',
        });
      }
    });
    const pendingReviews = scopeByBranch(db.reviews, activeBranchId).filter(
      (r) => !r.archived && (r.reviewStatus === 'Pending' || r.reviewStatus === 'In Review')
    );
    if (pendingReviews.length > 0) {
      list.push({
        id: 'rev_pending',
        title: `${pendingReviews.length} review(s) pending`,
        subtitle: 'Deliverable & equipment documentation queue',
        to: '/reviews',
        level: 'warning',
      });
    }
    return list;
  }, [db.drones, db.invoices, db.reviews, activeBranchId]);

  // Global record search
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ id: string; type: string; ref: string; title: string; to: string }> = [];

    scopeByBranch(db.projects, activeBranchId).forEach((p) => {
      if (
        p.refCode.toLowerCase().includes(q) ||
        p.clientAlias.toLowerCase().includes(q) ||
        p.siteLabel.toLowerCase().includes(q)
      ) {
        results.push({ id: p.id, type: 'Project', ref: p.refCode, title: p.clientAlias, to: `/projects/${p.id}` });
      }
    });
    scopeByBranch(db.drones, activeBranchId).forEach((d) => {
      if (
        d.refCode.toLowerCase().includes(q) ||
        d.droneId.toLowerCase().includes(q) ||
        d.modelLabel.toLowerCase().includes(q)
      ) {
        results.push({ id: d.id, type: 'Drone Asset', ref: d.droneId, title: d.modelLabel, to: `/registry?tab=assets&search=${encodeURIComponent(d.droneId)}` });
      }
    });
    scopeByBranch(db.pilots, activeBranchId).forEach((p) => {
      if (p.refCode.toLowerCase().includes(q) || p.pilotAlias.toLowerCase().includes(q)) {
        results.push({ id: p.id, type: 'Pilot', ref: p.refCode, title: p.pilotAlias, to: `/registry?tab=pilots&search=${encodeURIComponent(p.pilotAlias)}` });
      }
    });
    scopeByBranch(db.assignments, activeBranchId).forEach((a) => {
      if (a.refCode.toLowerCase().includes(q) || a.notes.toLowerCase().includes(q)) {
        results.push({ id: a.id, type: 'Schedule', ref: a.refCode, title: a.status, to: `/schedule` });
      }
    });
    scopeByBranch(db.flightLogs, activeBranchId).forEach((l) => {
      if (l.refCode.toLowerCase().includes(q) || l.eventNote.toLowerCase().includes(q)) {
        results.push({ id: l.id, type: 'Flight Log', ref: l.refCode, title: l.recordedOutcome, to: `/flight-logs` });
      }
    });
    scopeByBranch(db.invoices, activeBranchId).forEach((i) => {
      if (i.refCode.toLowerCase().includes(q) || i.clientAlias.toLowerCase().includes(q)) {
        results.push({ id: i.id, type: 'Invoice', ref: i.refCode, title: i.clientAlias, to: `/billing/${i.id}` });
      }
    });
    return results.slice(0, 10);
  }, [searchQuery, db, activeBranchId]);

  // Breadcrumb label
  const currentTitle = useMemo(() => {
    const path = location.pathname;
    if (path === '/') return 'Dashboard';
    const match = NAV_ITEMS.find((n) => n.to !== '/' && path.startsWith(n.to));
    return match ? match.label : 'Workspace';
  }, [location.pathname]);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-graphite-900 text-slate-300">
      {/* Brand */}
      <div className="flex h-14 items-center gap-2.5 border-b border-graphite-800 px-3.5">
        <BrandLogo className="h-8 w-8" />
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold tracking-tight text-white">
              {db.settings.productName}
            </div>
            <div className="truncate text-[10px] text-lime-400">
              Powered by {db.settings.companyName}
            </div>
          </div>
        )}
        <button
          onClick={() => setMobileOpen(false)}
          className="ml-auto rounded p-1 text-slate-400 hover:bg-graphite-800 lg:hidden cursor-pointer"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {GROUPS.map((group) => {
          const items = visibleNav.filter((i) => i.group === group);
          if (!items.length) return null;
          return (
            <div key={group}>
              {!collapsed && (
                <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {group}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.key}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors',
                          isActive
                            ? 'bg-cobalt-600 text-white shadow-xs'
                            : 'text-slate-300 hover:bg-graphite-800 hover:text-white'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Footer notice */}
      <div className="border-t border-graphite-800 p-3">
        {!collapsed && (
          <div className="mb-2 rounded-md border border-graphite-700 bg-graphite-800/70 px-2.5 py-2 text-[10px] leading-snug text-slate-400">
            <span className="font-semibold text-lime-400">OFFLINE DEMO</span> — Local storage only.
            No real flights, telemetry, or external backend.
          </div>
        )}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="hidden w-full items-center justify-center gap-1.5 rounded-md border border-graphite-700 py-1.5 text-xs text-slate-400 hover:bg-graphite-800 hover:text-white lg:flex cursor-pointer"
        >
          {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <><ChevronLeft className="h-3.5 w-3.5" /> Collapse</>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-graphite-50 dark:bg-graphite-950">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 transition-all duration-200 lg:block border-r border-graphite-800',
          collapsed ? 'w-[64px]' : 'w-[244px]'
        )}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-[260px] max-w-[85vw]">{SidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-graphite-800 dark:bg-graphite-900/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-graphite-800 lg:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-medium text-cobalt-600 dark:text-cobalt-400">
                  {db.settings.productName}
                </span>
                <span>/</span>
                <span className="truncate">{currentTitle}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search */}
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search PRJ, drone, pilot, INV..."
                className="h-8 w-52 rounded-md border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs text-graphite-900 placeholder:text-slate-400 focus:w-64 focus:border-cobalt-500 focus:bg-white focus:outline-none dark:border-graphite-700 dark:bg-graphite-800 dark:text-slate-100 transition-all"
              />
              {searchOpen && searchQuery.trim().length > 0 && (
                <div className="absolute right-0 mt-1.5 w-80 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-graphite-700 dark:bg-graphite-800">
                  {searchResults.length === 0 ? (
                    <div className="px-3.5 py-4 text-xs text-slate-500">No matching local records.</div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-graphite-700">
                      {searchResults.map((r) => (
                        <button
                          key={`${r.type}_${r.id}`}
                          onMouseDown={() => {
                            navigate(r.to);
                            setSearchQuery('');
                            setSearchOpen(false);
                          }}
                          className="flex w-full items-center justify-between px-3.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-graphite-700 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-graphite-900 dark:text-white truncate">
                              {r.ref} — {r.title}
                            </div>
                          </div>
                          <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-graphite-900 dark:text-slate-300">
                            {r.type}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Branch Selector */}
            <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 h-8 dark:border-graphite-700 dark:bg-graphite-800">
              <Building2 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <select
                value={activeBranchId}
                onChange={(e) => setActiveBranch(e.target.value)}
                aria-label="Active branch"
                className="bg-transparent text-xs font-medium text-graphite-800 focus:outline-none dark:text-slate-200 max-w-[115px] cursor-pointer"
              >
                <option value="ALL">All Branches</option>
                {db.branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              aria-label="Toggle light/dark theme"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-graphite-700 dark:bg-graphite-800 dark:text-slate-300 dark:hover:bg-graphite-700 cursor-pointer"
            >
              {db.settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setRoleOpen(false);
                }}
                aria-label="Notifications"
                className="relative flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-graphite-700 dark:bg-graphite-800 dark:text-slate-300 dark:hover:bg-graphite-700 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {alerts.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-1.5 w-80 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-graphite-700 dark:bg-graphite-800 z-40">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5 dark:border-graphite-700">
                    <span className="text-xs font-semibold">Local Operational Alerts</span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-graphite-700">
                    {alerts.length === 0 ? (
                      <div className="px-3.5 py-6 text-center text-xs text-slate-500">
                        No due or hold alerts in current branch scope.
                      </div>
                    ) : (
                      alerts.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(a.to);
                          }}
                          className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-graphite-700 cursor-pointer"
                        >
                          <AlertTriangle
                            className={cn(
                              'mt-0.5 h-3.5 w-3.5 shrink-0',
                              a.level === 'danger' ? 'text-rose-500' : 'text-amber-500'
                            )}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-graphite-900 dark:text-white truncate">
                              {a.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {a.subtitle}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setRoleOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-graphite-800 hover:bg-slate-50 dark:border-graphite-700 dark:bg-graphite-800 dark:text-slate-200 cursor-pointer"
              >
                <UserCheck className="h-3.5 w-3.5 text-cobalt-600 dark:text-cobalt-400" />
                <span className="hidden sm:inline">{roleMeta.shortLabel}</span>
              </button>
              {roleOpen && (
                <div className="absolute right-0 mt-1.5 w-72 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-graphite-700 dark:bg-graphite-800 z-40">
                  <div className="border-b border-slate-100 px-3.5 py-2.5 dark:border-graphite-700">
                    <p className="text-xs font-semibold text-graphite-900 dark:text-white">
                      Switch Demo Persona
                    </p>
                    <p className="text-[10px] text-amber-600 dark:text-amber-400">
                      Demo roles — not secure authentication
                    </p>
                  </div>
                  <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
                    {DEMO_ROLES.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setRole(r.id as RoleId);
                          setRoleOpen(false);
                        }}
                        className={cn(
                          'w-full rounded-md px-2.5 py-2 text-left transition-colors cursor-pointer',
                          activeRole === r.id
                            ? 'bg-cobalt-50 text-cobalt-700 dark:bg-cobalt-500/20 dark:text-cobalt-300'
                            : 'hover:bg-slate-50 dark:hover:bg-graphite-700'
                        )}
                      >
                        <div className="text-xs font-semibold">{r.label}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {r.description}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-5 lg:p-6">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>

        {/* Subtle Footer */}
        <footer className="no-print border-t border-slate-200 bg-white px-5 py-2.5 text-[11px] text-slate-500 dark:border-graphite-800 dark:bg-graphite-900 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="text-graphite-800 dark:text-slate-200">{db.settings.productName}</strong>{' '}
            • Powered by{' '}
            <a
              href={db.settings.websiteUrl}
              target="_blank"
              rel="noreferrer"
              className="text-cobalt-600 hover:underline dark:text-cobalt-400"
            >
              {db.settings.companyName}
            </a>{' '}
            — {db.settings.tagline}
          </span>
          <span>Offline Local Demo • Synthetic Data Only • No External Backend</span>
        </footer>
      </div>

      <ToastContainer />
    </div>
  );
}
