import React, { useMemo, useState } from 'react';
import {
  Plus,
  CalendarRange,
  List,
  AlertTriangle,
  CheckSquare,
  Square,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import {
  detectScheduleConflicts,
  formatDate,
  formatDateTimeWindow,
  scopeByBranch,
} from '../domain/calculations';
import { assignmentSchema } from '../domain/validation';
import { exportRowsToCsv } from '../utils/exportUtils';
import { AssignmentStatus, ScheduleAssignment } from '../types/domain';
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

function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function SchedulePage() {
  const { db, addAssignment, updateAssignment, transitionAssignmentStatus } = useAppStore();
  const role = db.session.activeRole;
  const branchId = db.session.activeBranchId;
  const canCreate = can(role, 'schedule', 'create');
  const canEdit = can(role, 'schedule', 'edit');
  const canExport = can(role, 'schedule', 'export');

  const [viewMode, setViewMode] = useState<'timeline' | 'table'>('timeline');
  const [weekStart, setWeekStart] = useState('2026-12-29');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleAssignment | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);

  const defaultBranch = branchId === 'ALL' ? db.branches[0]?.id ?? 'br_chn' : branchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    projectId: db.projects[0]?.id ?? '',
    pilotId: db.pilots[0]?.id ?? '',
    droneAssetId: db.drones.find((d) => d.status !== 'On Hold')?.id ?? '',
    startWindow: '2027-01-02T09:00',
    endWindow: '2027-01-02T12:00',
    assigneeName: 'Karthik Balaji',
    notes: '',
    status: 'Scheduled' as AssignmentStatus,
  });

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const assignments = useMemo(() => {
    return scopeByBranch(db.assignments, branchId)
      .filter((a) => !a.archived)
      .filter((a) => (statusFilter === 'ALL' ? true : a.status === statusFilter))
      .sort((a, b) => a.startWindow.localeCompare(b.startWindow));
  }, [db.assignments, branchId, statusFilter]);

  const liveConflicts = useMemo(() => {
    if (!modalOpen || !form.pilotId || !form.droneAssetId || !form.startWindow || !form.endWindow) {
      return [];
    }
    return detectScheduleConflicts(
      {
        id: editing?.id,
        pilotId: form.pilotId,
        droneAssetId: form.droneAssetId,
        startWindow: form.startWindow,
        endWindow: form.endWindow,
      },
      db.assignments
    );
  }, [modalOpen, form, editing, db.assignments]);

  const openCreate = () => {
    setEditing(null);
    setFormErrors({});
    setConflictBanner(null);
    const activePrj = db.projects.find((p) => !p.archived && (branchId === 'ALL' || p.branchId === branchId));
    const availPil = db.pilots.find((p) => !p.archived && (branchId === 'ALL' || p.branchId === branchId));
    const availDrn = db.drones.find((d) => !d.archived && d.status !== 'On Hold' && (branchId === 'ALL' || d.branchId === branchId));
    setForm({
      branchId: activePrj?.branchId ?? defaultBranch,
      projectId: activePrj?.id ?? '',
      pilotId: availPil?.id ?? '',
      droneAssetId: availDrn?.id ?? '',
      startWindow: '2027-01-05T09:00',
      endWindow: '2027-01-05T12:00',
      assigneeName: db.session.actorName.replace(' (Demo)', ''),
      notes: '',
      status: 'Scheduled',
    });
    setModalOpen(true);
  };

  const openEdit = (a: ScheduleAssignment) => {
    setEditing(a);
    setFormErrors({});
    setConflictBanner(null);
    setForm({
      branchId: a.branchId,
      projectId: a.projectId,
      pilotId: a.pilotId,
      droneAssetId: a.droneAssetId,
      startWindow: a.startWindow,
      endWindow: a.endWindow,
      assigneeName: a.assigneeName,
      notes: a.notes,
      status: a.status,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = assignmentSchema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) errs[String(i.path[0])] = i.message;
      });
      setFormErrors(errs);
      return;
    }
    setFormErrors({});
    const payload = {
      ...parsed.data,
      notes: form.notes,
      status: form.status,
      checklist: editing
        ? editing.checklist
        : [
            { id: 'c1', label: 'Client alias acknowledgement recorded', checked: false },
            { id: 'c2', label: 'Asset custody check recorded (demo)', checked: false },
            { id: 'c3', label: 'Post-event log template prepared', checked: false },
          ],
    };
    const res = editing ? updateAssignment(editing.id, payload) : addAssignment(payload);
    if (!res.ok) {
      setConflictBanner(res.error ?? 'Unable to save assignment.');
      return;
    }
    setModalOpen(false);
  };

  const toggleChecklist = (a: ScheduleAssignment, itemId: string) => {
    const next = a.checklist.map((c) => (c.id === itemId ? { ...c, checked: !c.checked } : c));
    updateAssignment(a.id, { checklist: next }, true);
  };

  const handleExport = () => {
    const rows = assignments.map((a) => ({
      Ref: a.refCode,
      Project: db.projects.find((p) => p.id === a.projectId)?.refCode ?? a.projectId,
      Pilot: db.pilots.find((p) => p.id === a.pilotId)?.pilotAlias ?? a.pilotId,
      Drone: db.drones.find((d) => d.id === a.droneAssetId)?.droneId ?? a.droneAssetId,
      StartWindow: a.startWindow,
      EndWindow: a.endWindow,
      Assignee: a.assigneeName,
      Status: a.status,
      Notes: a.notes,
    }));
    exportRowsToCsv('leo-droneops-schedule.csv', rows);
  };

  return (
    <div>
      <PageHeader
        title="Schedule & Assignments"
        subtitle="Administrative time windows with real resource overlap checks — no routes, altitude, or live flight control."
        actions={
          <>
            {canExport && (
              <Button variant="outline" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            )}
            <div className="flex rounded-md border border-slate-200 bg-white p-0.5 dark:border-graphite-700 dark:bg-graphite-800">
              <button
                onClick={() => setViewMode('timeline')}
                className={`flex items-center gap-1 rounded px-2 py-1 text-xs cursor-pointer ${
                  viewMode === 'timeline' ? 'bg-graphite-900 text-white dark:bg-cobalt-600' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" /> Schedule Grid
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1 rounded px-2 py-1 text-xs cursor-pointer ${
                  viewMode === 'table' ? 'bg-graphite-900 text-white dark:bg-cobalt-600' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
            </div>
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> New Assignment
              </Button>
            )}
          </>
        }
      />

      {/* Toolbar */}
      <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setWeekStart(addDays(weekStart, -7))}>
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-xs font-semibold text-graphite-900 dark:text-white tabular-nums">
            {formatDate(weekDays[0], db.settings.dateFormat)} — {formatDate(weekDays[6], db.settings.dateFormat)}
          </span>
          <Button variant="outline" size="sm" onClick={() => setWeekStart(addDays(weekStart, 7))}>
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 w-40 text-xs"
          >
            <option value="ALL">All Statuses</option>
            {['Draft', 'Scheduled', 'Confirmed', 'Completed', 'On Hold', 'Cancelled'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {assignments.length === 0 ? (
        <EmptyState
          icon={<CalendarRange className="h-6 w-6" />}
          title="No assignments scheduled"
          description="Create an administrative assignment window linking a project, pilot, and drone asset."
        />
      ) : viewMode === 'timeline' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-7">
          {weekDays.map((day) => {
            const isToday = day === '2026-12-31';
            const dayItems = assignments.filter((a) => a.startWindow.slice(0, 10) === day);
            const weekday = new Date(day + 'T12:00:00').toLocaleDateString('en-IN', {
              weekday: 'short',
            });
            return (
              <div
                key={day}
                className={`flex min-h-[260px] flex-col rounded-lg border p-2 ${
                  isToday
                    ? 'border-cobalt-400 bg-cobalt-50/40 dark:border-cobalt-500/50 dark:bg-cobalt-500/5'
                    : 'border-slate-200 bg-white dark:border-graphite-700 dark:bg-graphite-900/60'
                }`}
              >
                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5 dark:border-graphite-700">
                  <div>
                    <span className="text-[11px] font-bold uppercase text-slate-500">{weekday}</span>
                    <div className="text-xs font-semibold text-graphite-900 dark:text-white tabular-nums">
                      {day.slice(8, 10)}/{day.slice(5, 7)}
                    </div>
                  </div>
                  {isToday && (
                    <span className="rounded bg-cobalt-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                      TODAY
                    </span>
                  )}
                </div>
                <div className="space-y-2 flex-1">
                  {dayItems.length === 0 ? (
                    <p className="py-6 text-center text-[10px] text-slate-400">Open</p>
                  ) : (
                    dayItems.map((a) => {
                      const prj = db.projects.find((p) => p.id === a.projectId);
                      const pil = db.pilots.find((p) => p.id === a.pilotId);
                      const drn = db.drones.find((d) => d.id === a.droneAssetId);
                      return (
                        <button
                          key={a.id}
                          onClick={() => canEdit && openEdit(a)}
                          className="w-full rounded-md border border-slate-200 bg-white p-2 text-left shadow-xs transition hover:border-cobalt-500 dark:border-graphite-700 dark:bg-graphite-800 cursor-pointer"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-cobalt-600 dark:text-cobalt-400">
                              {a.refCode}
                            </span>
                            <span className="text-[9px] text-slate-400 tabular-nums">
                              {a.startWindow.slice(11, 16)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] font-semibold text-graphite-900 dark:text-white line-clamp-1">
                            {prj?.refCode ?? '—'} • {drn?.droneId ?? '—'}
                          </div>
                          <div className="text-[10px] text-slate-500 line-clamp-1">{pil?.pilotAlias}</div>
                          <div className="mt-1.5">
                            <StatusBadge status={a.status} className="text-[9px] px-1.5 py-0" />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-graphite-700 dark:bg-graphite-900/70">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Project</th>
                  <th className="px-3.5 py-2.5">Pilot & Drone</th>
                  <th className="px-3.5 py-2.5">Planned Window</th>
                  <th className="px-3.5 py-2.5">Admin Checklist</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-graphite-700/70">
                {assignments.map((a) => {
                  const prj = db.projects.find((p) => p.id === a.projectId);
                  const pil = db.pilots.find((p) => p.id === a.pilotId);
                  const drn = db.drones.find((d) => d.id === a.droneAssetId);
                  const doneCount = a.checklist.filter((c) => c.checked).length;
                  return (
                    <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-graphite-800/60">
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-cobalt-600 dark:text-cobalt-400">
                        {a.refCode}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-graphite-900 dark:text-white">{prj?.refCode}</div>
                        <div className="text-[10px] text-slate-500">{prj?.clientAlias}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div>{pil?.pilotAlias}</div>
                        <div className="text-[10px] font-semibold text-slate-500">{drn?.droneId}</div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap tabular-nums">
                        {formatDateTimeWindow(a.startWindow, a.endWindow)}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="space-y-1">
                          {a.checklist.map((c) => (
                            <button
                              key={c.id}
                              disabled={!canEdit}
                              onClick={() => toggleChecklist(a, c.id)}
                              className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer disabled:cursor-default"
                            >
                              {c.checked ? (
                                <CheckSquare className="h-3.5 w-3.5 text-lime-600 shrink-0" />
                              ) : (
                                <Square className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              )}
                              <span className={c.checked ? 'line-through text-slate-400' : ''}>{c.label}</span>
                            </button>
                          ))}
                          <div className="text-[10px] text-slate-400">
                            {doneCount}/{a.checklist.length} checked
                          </div>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        {canEdit && (
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => openEdit(a)}>
                              Edit
                            </Button>
                            {a.status === 'Scheduled' && (
                              <Button
                                size="sm"
                                variant="lime"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => transitionAssignmentStatus(a.id, 'Confirmed')}
                              >
                                Confirm
                              </Button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Assignment ${editing.refCode}` : 'New Schedule Assignment'}
        subtitle="System automatically blocks overlapping bookings for the same pilot or drone asset."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {(conflictBanner || liveConflicts.length > 0) && (
            <div className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                {conflictBanner ??
                  `Live overlap warning: ${liveConflicts
                    .map((c) => `${c.resourceType} booked in ${c.refCode}`)
                    .join('; ')}.`}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Project" required error={formErrors.projectId}>
              <Select
                value={form.projectId}
                onChange={(e) => {
                  const prj = db.projects.find((p) => p.id === e.target.value);
                  setForm({
                    ...form,
                    projectId: e.target.value,
                    branchId: prj?.branchId ?? form.branchId,
                  });
                }}
              >
                <option value="">Select project...</option>
                {db.projects.filter((p) => !p.archived).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.refCode} — {p.clientAlias}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as AssignmentStatus })}
              >
                {['Draft', 'Scheduled', 'Confirmed', 'Completed', 'On Hold', 'Cancelled'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Pilot Alias" required error={formErrors.pilotId}>
              <Select value={form.pilotId} onChange={(e) => setForm({ ...form, pilotId: e.target.value })}>
                <option value="">Select pilot...</option>
                {db.pilots.filter((p) => !p.archived).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pilotAlias} ({p.status})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Drone Asset" required error={formErrors.droneAssetId}>
              <Select
                value={form.droneAssetId}
                onChange={(e) => setForm({ ...form, droneAssetId: e.target.value })}
              >
                <option value="">Select drone...</option>
                {db.drones.filter((d) => !d.archived).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.droneId} — {d.status}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Start Window" required error={formErrors.startWindow}>
              <Input
                type="datetime-local"
                value={form.startWindow}
                onChange={(e) => setForm({ ...form, startWindow: e.target.value })}
              />
            </Field>
            <Field label="End Window" required error={formErrors.endWindow}>
              <Input
                type="datetime-local"
                value={form.endWindow}
                onChange={(e) => setForm({ ...form, endWindow: e.target.value })}
              />
            </Field>
          </div>

          <Field label="Coordinator / Assignee" required error={formErrors.assigneeName}>
            <Input
              value={form.assigneeName}
              onChange={(e) => setForm({ ...form, assigneeName: e.target.value })}
            />
          </Field>

          <Field label="Administrative Notes">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional administrative coordination note..."
            />
          </Field>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-graphite-700">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Assignment'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
