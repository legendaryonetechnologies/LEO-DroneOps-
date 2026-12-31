import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Cpu,
  UserCircle2,
  Plus,
  Search,
  LayoutGrid,
  List,
  Wrench,
  Archive,
  RotateCcw,
  Edit3,
  Download,
  ShieldAlert,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import {
  formatDate,
  isMaintenanceDueOrOverdue,
  isMaintenanceOverdue,
  scopeByBranch,
} from '../domain/calculations';
import { droneAssetSchema, pilotSchema } from '../domain/validation';
import { exportRowsToCsv, exportRowsToExcel } from '../utils/exportUtils';
import { AssetStatus, DroneAsset, PilotRecord, PilotStatus } from '../types/domain';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

export function RegistryPage() {
  const {
    db,
    addDrone,
    updateDrone,
    transitionDroneStatus,
    archiveDrone,
    addPilot,
    updatePilot,
    archivePilot,
    pushToast,
  } = useAppStore();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'pilots' ? 'pilots' : 'assets';
  const [tab, setTab] = useState<'assets' | 'pilots'>(initialTab);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'ALL');

  const role = db.session.activeRole;
  const branchId = db.session.activeBranchId;
  const canCreate = can(role, 'registry', 'create');
  const canEdit = can(role, 'registry', 'edit');
  const canArchive = can(role, 'registry', 'archive');
  const canExport = can(role, 'registry', 'export');

  const defaultBranch = branchId === 'ALL' ? db.branches[0]?.id ?? 'br_chn' : branchId;

  // Drone modal state
  const [droneModal, setDroneModal] = useState(false);
  const [editingDrone, setEditingDrone] = useState<DroneAsset | null>(null);
  const [droneErrors, setDroneErrors] = useState<Record<string, string>>({});
  const [droneForm, setDroneForm] = useState({
    branchId: defaultBranch,
    droneId: '',
    modelLabel: '',
    serialPlaceholder: '',
    accessoryList: '',
    maintenanceDueDate: '2027-02-15',
    assignedPilotId: '',
    custodianName: 'Senthil Kumar',
    categoryLabel: 'Survey Quad',
    status: 'Available' as AssetStatus,
    lastServiceNote: '',
  });

  // Pilot modal state
  const [pilotModal, setPilotModal] = useState(false);
  const [editingPilot, setEditingPilot] = useState<PilotRecord | null>(null);
  const [pilotErrors, setPilotErrors] = useState<Record<string, string>>({});
  const [pilotForm, setPilotForm] = useState({
    branchId: defaultBranch,
    pilotAlias: '',
    qualificationLabel: db.settings.qualificationLabels[0] ?? 'Demo Category-A Rotorcraft (Entered)',
    contactPlaceholder: '',
    status: 'Available' as PilotStatus,
    assignedRoleNote: '',
  });

  const branchCode = (id: string) => db.branches.find((b) => b.id === id)?.code ?? id;

  const filteredDrones = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopeByBranch(db.drones, branchId)
      .filter((d) => !d.archived)
      .filter((d) => {
        if (statusFilter === 'SERVICE_DUE') return isMaintenanceDueOrOverdue(d);
        if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
        if (
          q &&
          !(
            d.droneId.toLowerCase().includes(q) ||
            d.refCode.toLowerCase().includes(q) ||
            d.modelLabel.toLowerCase().includes(q) ||
            d.serialPlaceholder.toLowerCase().includes(q)
          )
        )
          return false;
        return true;
      });
  }, [db.drones, branchId, search, statusFilter]);

  const filteredPilots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopeByBranch(db.pilots, branchId)
      .filter((p) => !p.archived)
      .filter((p) => {
        if (statusFilter !== 'ALL' && statusFilter !== 'SERVICE_DUE' && p.status !== statusFilter)
          return false;
        if (
          q &&
          !(
            p.pilotAlias.toLowerCase().includes(q) ||
            p.refCode.toLowerCase().includes(q) ||
            p.qualificationLabel.toLowerCase().includes(q)
          )
        )
          return false;
        return true;
      });
  }, [db.pilots, branchId, search, statusFilter]);

  const openCreateDrone = () => {
    setEditingDrone(null);
    setDroneErrors({});
    setDroneForm({
      branchId: defaultBranch,
      droneId: '',
      modelLabel: 'Quad-X4 Pro (Demo)',
      serialPlaceholder: 'SER-DEMO-',
      accessoryList: '3× Battery Packs, Dual Charger, Hard Case',
      maintenanceDueDate: '2027-02-20',
      assignedPilotId: '',
      custodianName: 'Senthil Kumar',
      categoryLabel: db.settings.assetCategories[0] ?? 'Survey Quad',
      status: 'Available',
      lastServiceNote: 'Initial demo entry.',
    });
    setDroneModal(true);
  };

  const openEditDrone = (d: DroneAsset) => {
    setEditingDrone(d);
    setDroneErrors({});
    setDroneForm({
      branchId: d.branchId,
      droneId: d.droneId,
      modelLabel: d.modelLabel,
      serialPlaceholder: d.serialPlaceholder,
      accessoryList: d.accessoryList,
      maintenanceDueDate: d.maintenanceDueDate,
      assignedPilotId: d.assignedPilotId ?? '',
      custodianName: d.custodianName,
      categoryLabel: d.categoryLabel,
      status: d.status,
      lastServiceNote: d.lastServiceNote,
    });
    setDroneModal(true);
  };

  const submitDrone = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = droneAssetSchema.safeParse(droneForm);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) errs[String(i.path[0])] = i.message;
      });
      setDroneErrors(errs);
      return;
    }
    const payload = {
      ...parsed.data,
      assignedPilotId: droneForm.assignedPilotId || null,
      status: droneForm.status,
      lastServiceNote: droneForm.lastServiceNote || 'Updated via registry.',
    };
    const res = editingDrone ? updateDrone(editingDrone.id, payload) : addDrone(payload);
    if (!res.ok) {
      setDroneErrors({ droneId: res.error ?? 'Error saving asset.' });
      return;
    }
    setDroneModal(false);
  };

  const openCreatePilot = () => {
    setEditingPilot(null);
    setPilotErrors({});
    setPilotForm({
      branchId: defaultBranch,
      pilotAlias: '',
      qualificationLabel: db.settings.qualificationLabels[0] ?? 'Demo Category-A Rotorcraft (Entered)',
      contactPlaceholder: '',
      status: 'Available',
      assignedRoleNote: '',
    });
    setPilotModal(true);
  };

  const openEditPilot = (p: PilotRecord) => {
    setEditingPilot(p);
    setPilotErrors({});
    setPilotForm({
      branchId: p.branchId,
      pilotAlias: p.pilotAlias,
      qualificationLabel: p.qualificationLabel,
      contactPlaceholder: p.contactPlaceholder,
      status: p.status,
      assignedRoleNote: p.assignedRoleNote,
    });
    setPilotModal(true);
  };

  const submitPilot = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = pilotSchema.safeParse(pilotForm);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) errs[String(i.path[0])] = i.message;
      });
      setPilotErrors(errs);
      return;
    }
    const payload = {
      ...parsed.data,
      status: pilotForm.status,
      assignedRoleNote: pilotForm.assignedRoleNote || 'Demo staff record',
    };
    if (editingPilot) updatePilot(editingPilot.id, payload);
    else addPilot(payload);
    setPilotModal(false);
  };

  const handleExport = (fmt: 'csv' | 'xlsx') => {
    if (tab === 'assets') {
      const rows = filteredDrones.map((d) => ({
        Ref: d.refCode,
        DroneID: d.droneId,
        Branch: branchCode(d.branchId),
        Model: d.modelLabel,
        SerialPlaceholder: d.serialPlaceholder,
        Category: d.categoryLabel,
        MaintenanceDue: d.maintenanceDueDate,
        PilotAlias: db.pilots.find((p) => p.id === d.assignedPilotId)?.pilotAlias ?? 'Unassigned',
        Status: d.status,
        Custodian: d.custodianName,
      }));
      if (fmt === 'csv') exportRowsToCsv('leo-droneops-assets.csv', rows);
      else exportRowsToExcel('leo-droneops-assets.xlsx', 'Drone Assets', rows);
    } else {
      const rows = filteredPilots.map((p) => ({
        Ref: p.refCode,
        PilotAlias: p.pilotAlias,
        Branch: branchCode(p.branchId),
        QualificationEntered: p.qualificationLabel,
        ContactPlaceholder: p.contactPlaceholder,
        Status: p.status,
      }));
      if (fmt === 'csv') exportRowsToCsv('leo-droneops-pilots.csv', rows);
      else exportRowsToExcel('leo-droneops-pilots.xlsx', 'Pilots', rows);
    }
  };

  return (
    <div>
      <PageHeader
        title="Asset & Pilot Registry"
        subtitle="Aircraft asset custody and staff record labels only — no certification verification or flight guidance."
        actions={
          <>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')}>
                  <Download className="h-3.5 w-3.5" /> Excel
                </Button>
              </>
            )}
            {canCreate && (
              <Button size="sm" onClick={tab === 'assets' ? openCreateDrone : openCreatePilot}>
                <Plus className="h-3.5 w-3.5" /> {tab === 'assets' ? 'Register Asset' : 'Add Pilot'}
              </Button>
            )}
          </>
        }
      />

      {/* Tabs + View toggle */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-graphite-700 dark:bg-graphite-800">
          <button
            onClick={() => {
              setTab('assets');
              setStatusFilter('ALL');
              setSearchParams({ tab: 'assets' });
            }}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'assets'
                ? 'bg-cobalt-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-graphite-700'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" /> Drone Assets ({filteredDrones.length})
          </button>
          <button
            onClick={() => {
              setTab('pilots');
              setStatusFilter('ALL');
              setSearchParams({ tab: 'pilots' });
            }}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'pilots'
                ? 'bg-cobalt-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-graphite-700'
            }`}
          >
            <UserCircle2 className="h-3.5 w-3.5" /> Pilots ({filteredPilots.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'assets' ? 'Search drone ID, model...' : 'Search pilot alias...'}
              className="h-8 w-52 pl-8 text-xs"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 w-40 text-xs"
          >
            <option value="ALL">All Statuses</option>
            {tab === 'assets' ? (
              <>
                <option value="SERVICE_DUE">Service Due / Overdue</option>
                <option value="Available">Available</option>
                <option value="Assigned">Assigned</option>
                <option value="On Hold">On Hold</option>
                <option value="Maintenance Due">Maintenance Due</option>
              </>
            ) : (
              <>
                <option value="Available">Available</option>
                <option value="Assigned">Assigned</option>
                <option value="On Review">On Review</option>
                <option value="Unavailable">Unavailable</option>
              </>
            )}
          </Select>
          {tab === 'assets' && (
            <div className="flex rounded-md border border-slate-200 bg-white p-0.5 dark:border-graphite-700 dark:bg-graphite-800">
              <button
                onClick={() => setViewMode('cards')}
                className={`rounded px-2 py-1 text-xs cursor-pointer ${
                  viewMode === 'cards' ? 'bg-graphite-900 text-white dark:bg-cobalt-600' : 'text-slate-500'
                }`}
                title="Aircraft Asset Cards"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`rounded px-2 py-1 text-xs cursor-pointer ${
                  viewMode === 'table' ? 'bg-graphite-900 text-white dark:bg-cobalt-600' : 'text-slate-500'
                }`}
                title="Table View"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Assets View */}
      {tab === 'assets' && (
        <>
          {filteredDrones.length === 0 ? (
            <EmptyState
              icon={<Cpu className="h-6 w-6" />}
              title="No matching drone assets"
              description="Adjust your search filter or register a new fictional asset record."
            />
          ) : viewMode === 'cards' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredDrones.map((d) => {
                const pilot = db.pilots.find((p) => p.id === d.assignedPilotId);
                const overdue = isMaintenanceOverdue(d);
                const dueSoon = !overdue && isMaintenanceDueOrOverdue(d);
                return (
                  <Card
                    key={d.id}
                    className={`overflow-hidden transition hover:border-cobalt-400 ${
                      overdue ? 'border-rose-300 dark:border-rose-500/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between border-b border-slate-100 bg-graphite-900 px-4 py-3 text-white dark:border-graphite-700">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold tracking-wide">{d.droneId}</span>
                          <span className="rounded bg-graphite-700 px-1.5 py-0.5 text-[10px] font-medium text-lime-300">
                            {branchCode(d.branchId)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-300">
                          {d.modelLabel} • {d.refCode}
                        </p>
                      </div>
                      <StatusBadge status={d.status} />
                    </div>
                    <div className="space-y-2.5 p-4 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[10px] uppercase text-slate-400">Serial (Placeholder)</span>
                          <div className="font-mono text-[11px] font-medium text-graphite-800 dark:text-slate-200">
                            {d.serialPlaceholder}
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400">Maintenance Due</span>
                          <div
                            className={`flex items-center gap-1 font-semibold tabular-nums ${
                              overdue
                                ? 'text-rose-600 dark:text-rose-400'
                                : dueSoon
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-graphite-800 dark:text-slate-200'
                            }`}
                          >
                            {overdue && <ShieldAlert className="h-3 w-3" />}
                            {formatDate(d.maintenanceDueDate, db.settings.dateFormat)}
                            {overdue && <span className="text-[9px] uppercase">(Overdue)</span>}
                          </div>
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] uppercase text-slate-400">Custody / Assigned Pilot</span>
                        <div className="text-graphite-800 dark:text-slate-200">
                          {pilot ? pilot.pilotAlias : 'Unassigned (In Locker)'} • Custodian: {d.custodianName}
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] uppercase text-slate-400">Accessory List</span>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-1">
                          {d.accessoryList}
                        </div>
                      </div>

                      <p className="rounded bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500 dark:bg-graphite-900/60 dark:text-slate-400 line-clamp-2">
                        {d.lastServiceNote}
                      </p>

                      {canEdit && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-graphite-700">
                          <div className="flex items-center gap-1.5">
                            {d.status !== 'On Hold' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                onClick={() =>
                                  transitionDroneStatus(d.id, 'On Hold', 'Placed on hold from registry.')
                                }
                              >
                                Hold
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="lime"
                                className="h-7 px-2 text-[11px]"
                                onClick={() =>
                                  transitionDroneStatus(d.id, 'Available', 'Released back to Available.')
                                }
                              >
                                Release
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() =>
                                transitionDroneStatus(
                                  d.id,
                                  'Available',
                                  `Routine desk check logged on ${formatDate('2026-12-31', db.settings.dateFormat)}.`
                                )
                              }
                            >
                              <Wrench className="h-3 w-3" /> Log Check
                            </Button>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => openEditDrone(d)}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 dark:hover:bg-graphite-700 cursor-pointer"
                              title="Edit asset"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            {canArchive && (
                              <button
                                onClick={() => {
                                  const res = archiveDrone(d.id, true);
                                  if (!res.ok) {
                                    pushToast({ title: 'Archive blocked', description: res.error, variant: 'error' });
                                  }
                                }}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-graphite-700 cursor-pointer"
                                title="Archive asset"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-graphite-700 dark:bg-graphite-900/70">
                    <tr>
                      <th className="px-3.5 py-2.5">Drone ID / Ref</th>
                      <th className="px-3.5 py-2.5">Model & Serial</th>
                      <th className="px-3.5 py-2.5">Branch</th>
                      <th className="px-3.5 py-2.5">Pilot Alias</th>
                      <th className="px-3.5 py-2.5">Maintenance Due</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-graphite-700/70">
                    {filteredDrones.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-graphite-800/60">
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-graphite-900 dark:text-white">{d.droneId}</div>
                          <div className="text-[10px] text-slate-500">{d.refCode}</div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div>{d.modelLabel}</div>
                          <div className="font-mono text-[10px] text-slate-500">{d.serialPlaceholder}</div>
                        </td>
                        <td className="px-3.5 py-2.5">{branchCode(d.branchId)}</td>
                        <td className="px-3.5 py-2.5">
                          {db.pilots.find((p) => p.id === d.assignedPilotId)?.pilotAlias ?? 'Unassigned'}
                        </td>
                        <td className="px-3.5 py-2.5 tabular-nums">
                          {formatDate(d.maintenanceDueDate, db.settings.dateFormat)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusBadge status={d.status} />
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          {canEdit && (
                            <button
                              onClick={() => openEditDrone(d)}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Pilots View */}
      {tab === 'pilots' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-graphite-700 dark:bg-graphite-900/70">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Pilot Alias</th>
                  <th className="px-3.5 py-2.5">Branch</th>
                  <th className="px-3.5 py-2.5">Qualification Label (Entered)</th>
                  <th className="px-3.5 py-2.5">Placeholder Contact</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-graphite-700/70">
                {filteredPilots.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-graphite-800/60">
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-cobalt-600 dark:text-cobalt-400">
                      {p.refCode}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-graphite-900 dark:text-white">{p.pilotAlias}</div>
                      <div className="text-[10px] text-slate-500">{p.assignedRoleNote}</div>
                    </td>
                    <td className="px-3.5 py-2.5">{branchCode(p.branchId)}</td>
                    <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                      {p.qualificationLabel}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-500">{p.contactPlaceholder}</td>
                    <td className="px-3.5 py-2.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="flex justify-end gap-1">
                        {canEdit && (
                          <button
                            onClick={() => openEditPilot(p)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canArchive && (
                          <button
                            onClick={() => archivePilot(p.id, !p.archived)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 cursor-pointer"
                          >
                            {p.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Drone Modal */}
      <Modal
        open={droneModal}
        onClose={() => setDroneModal(false)}
        title={editingDrone ? `Edit Asset ${editingDrone.droneId}` : 'Register Drone Asset (Demo)'}
        subtitle="Fictional custody record only — no real aircraft registration or certification."
      >
        <form onSubmit={submitDrone} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Drone ID (Unique)" required error={droneErrors.droneId}>
              <Input
                value={droneForm.droneId}
                onChange={(e) => setDroneForm({ ...droneForm, droneId: e.target.value })}
                placeholder="e.g., LEO-AIR-05"
              />
            </Field>
            <Field label="Branch" required error={droneErrors.branchId}>
              <Select
                value={droneForm.branchId}
                onChange={(e) => setDroneForm({ ...droneForm, branchId: e.target.value })}
              >
                {db.branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Model Label" required error={droneErrors.modelLabel}>
              <Input
                value={droneForm.modelLabel}
                onChange={(e) => setDroneForm({ ...droneForm, modelLabel: e.target.value })}
              />
            </Field>
            <Field label="Serial Placeholder" required error={droneErrors.serialPlaceholder}>
              <Input
                value={droneForm.serialPlaceholder}
                onChange={(e) => setDroneForm({ ...droneForm, serialPlaceholder: e.target.value })}
              />
            </Field>
            <Field label="Category" required error={droneErrors.categoryLabel}>
              <Select
                value={droneForm.categoryLabel}
                onChange={(e) => setDroneForm({ ...droneForm, categoryLabel: e.target.value })}
              >
                {db.settings.assetCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Maintenance Due Date" required error={droneErrors.maintenanceDueDate}>
              <Input
                type="date"
                value={droneForm.maintenanceDueDate}
                onChange={(e) => setDroneForm({ ...droneForm, maintenanceDueDate: e.target.value })}
              />
            </Field>
            <Field label="Assigned Pilot Alias">
              <Select
                value={droneForm.assignedPilotId}
                onChange={(e) => setDroneForm({ ...droneForm, assignedPilotId: e.target.value })}
              >
                <option value="">Unassigned (In Locker)</option>
                {db.pilots.filter((p) => !p.archived).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pilotAlias}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={droneForm.status}
                onChange={(e) => setDroneForm({ ...droneForm, status: e.target.value as AssetStatus })}
              >
                {['Available', 'Assigned', 'On Hold', 'Maintenance Due', 'Retired'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Accessory List" required error={droneErrors.accessoryList}>
            <Input
              value={droneForm.accessoryList}
              onChange={(e) => setDroneForm({ ...droneForm, accessoryList: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Custodian Name" required error={droneErrors.custodianName}>
              <Input
                value={droneForm.custodianName}
                onChange={(e) => setDroneForm({ ...droneForm, custodianName: e.target.value })}
              />
            </Field>
            <Field label="Service / Custody Note">
              <Input
                value={droneForm.lastServiceNote}
                onChange={(e) => setDroneForm({ ...droneForm, lastServiceNote: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-graphite-700">
            <Button type="button" variant="outline" onClick={() => setDroneModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingDrone ? 'Save Changes' : 'Register Asset'}</Button>
          </div>
        </form>
      </Modal>

      {/* Pilot Modal */}
      <Modal
        open={pilotModal}
        onClose={() => setPilotModal(false)}
        title={editingPilot ? `Edit Pilot ${editingPilot.refCode}` : 'Add Pilot Alias (Demo)'}
        subtitle="Human-entered staff label only — no regulatory certification verification."
      >
        <form onSubmit={submitPilot} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Pilot Alias" required error={pilotErrors.pilotAlias}>
              <Input
                value={pilotForm.pilotAlias}
                onChange={(e) => setPilotForm({ ...pilotForm, pilotAlias: e.target.value })}
              />
            </Field>
            <Field label="Branch" required error={pilotErrors.branchId}>
              <Select
                value={pilotForm.branchId}
                onChange={(e) => setPilotForm({ ...pilotForm, branchId: e.target.value })}
              >
                {db.branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Qualification Label (Entered)" required error={pilotErrors.qualificationLabel}>
            <Select
              value={pilotForm.qualificationLabel}
              onChange={(e) => setPilotForm({ ...pilotForm, qualificationLabel: e.target.value })}
            >
              {db.settings.qualificationLabels.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Placeholder Contact" required error={pilotErrors.contactPlaceholder}>
              <Input
                value={pilotForm.contactPlaceholder}
                onChange={(e) => setPilotForm({ ...pilotForm, contactPlaceholder: e.target.value })}
                placeholder="name.demo@example.invalid"
              />
            </Field>
            <Field label="Status">
              <Select
                value={pilotForm.status}
                onChange={(e) => setPilotForm({ ...pilotForm, status: e.target.value as PilotStatus })}
              >
                {['Available', 'Assigned', 'On Review', 'Unavailable'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Role Note">
            <Textarea
              value={pilotForm.assignedRoleNote}
              onChange={(e) => setPilotForm({ ...pilotForm, assignedRoleNote: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-graphite-700">
            <Button type="button" variant="outline" onClick={() => setPilotModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingPilot ? 'Save Changes' : 'Add Pilot'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
