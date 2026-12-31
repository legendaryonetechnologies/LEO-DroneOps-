import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ClipboardList,
  CheckCircle2,
  Flag,
  Download,
  Edit3,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { formatDate, minutesToHours, scopeByBranch } from '../domain/calculations';
import { flightLogSchema } from '../domain/validation';
import { exportRowsToCsv, exportRowsToExcel } from '../utils/exportUtils';
import { FlightLogOutcome, FlightLogRecord } from '../types/domain';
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

export function FlightLogsPage() {
  const { db, addFlightLog, updateFlightLog, reviewFlightLog } = useAppStore();
  const role = db.session.activeRole;
  const branchId = db.session.activeBranchId;

  const canCreate = can(role, 'flightLogs', 'create');
  const canEdit = can(role, 'flightLogs', 'edit');
  const canReview = can(role, 'flightLogs', 'review');
  const canExport = can(role, 'flightLogs', 'export');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FlightLogRecord | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const defaultBranch = branchId === 'ALL' ? db.branches[0]?.id ?? 'br_chn' : branchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    projectId: db.projects[0]?.id ?? '',
    droneAssetId: db.drones[0]?.id ?? '',
    pilotId: db.pilots[0]?.id ?? '',
    assignmentId: '',
    fictionalDate: '2026-12-31',
    durationMinutes: '60',
    eventNote: '',
    recordedOutcome: 'Completed' as FlightLogOutcome,
    reviewerName: 'Divya Krishnan',
  });

  const logs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopeByBranch(db.flightLogs, branchId)
      .filter((l) => !l.archived)
      .filter((l) => {
        if (statusFilter !== 'ALL' && l.reviewStatus !== statusFilter) return false;
        if (
          q &&
          !(
            l.refCode.toLowerCase().includes(q) ||
            l.eventNote.toLowerCase().includes(q) ||
            (db.projects.find((p) => p.id === l.projectId)?.refCode.toLowerCase().includes(q) ?? false)
          )
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.fictionalDate.localeCompare(a.fictionalDate));
  }, [db.flightLogs, db.projects, branchId, search, statusFilter]);

  const totalHours = useMemo(
    () => minutesToHours(logs.reduce((s, l) => s + l.durationMinutes, 0)),
    [logs]
  );

  const openCreate = () => {
    setEditing(null);
    setFormErrors({});
    const prj = db.projects.find((p) => !p.archived && (branchId === 'ALL' || p.branchId === branchId));
    setForm({
      branchId: prj?.branchId ?? defaultBranch,
      projectId: prj?.id ?? '',
      droneAssetId: db.drones.find((d) => !d.archived)?.id ?? '',
      pilotId: db.pilots.find((p) => !p.archived)?.id ?? '',
      assignmentId: '',
      fictionalDate: '2026-12-31',
      durationMinutes: '60',
      eventNote: '',
      recordedOutcome: 'Completed',
      reviewerName: 'Divya Krishnan',
    });
    setModalOpen(true);
  };

  const openEdit = (l: FlightLogRecord) => {
    setEditing(l);
    setFormErrors({});
    setForm({
      branchId: l.branchId,
      projectId: l.projectId,
      droneAssetId: l.droneAssetId,
      pilotId: l.pilotId,
      assignmentId: l.assignmentId ?? '',
      fictionalDate: l.fictionalDate,
      durationMinutes: String(l.durationMinutes),
      eventNote: l.eventNote,
      recordedOutcome: l.recordedOutcome,
      reviewerName: l.reviewerName,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = flightLogSchema.safeParse({
      ...form,
      durationMinutes: Number(form.durationMinutes),
    });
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
      assignmentId: form.assignmentId || null,
      recordedOutcome: form.recordedOutcome,
      reviewStatus: editing ? editing.reviewStatus : ('Pending Review' as const),
    };
    if (editing) updateFlightLog(editing.id, payload);
    else addFlightLog(payload);
    setModalOpen(false);
  };

  const handleExport = (fmt: 'csv' | 'xlsx') => {
    const rows = logs.map((l) => ({
      Ref: l.refCode,
      Project: db.projects.find((p) => p.id === l.projectId)?.refCode ?? l.projectId,
      Asset: db.drones.find((d) => d.id === l.droneAssetId)?.droneId ?? l.droneAssetId,
      Pilot: db.pilots.find((p) => p.id === l.pilotId)?.pilotAlias ?? l.pilotId,
      FictionalDate: l.fictionalDate,
      DurationMin: l.durationMinutes,
      DurationHrs: minutesToHours(l.durationMinutes),
      Outcome: l.recordedOutcome,
      ReviewStatus: l.reviewStatus,
      Reviewer: l.reviewerName,
      Note: l.eventNote,
    }));
    if (fmt === 'csv') exportRowsToCsv('leo-droneops-flight-logs.csv', rows);
    else exportRowsToExcel('leo-droneops-flight-logs.xlsx', 'Flight Logs', rows);
  };

  return (
    <div>
      <PageHeader
        title="Flight Log Records Demo"
        subtitle="Manual fictitious post-event records only — no telemetry, coordinates, navigation, or automated missions."
        badge={
          <span className="rounded-md bg-lime-100 px-2 py-0.5 text-[11px] font-semibold text-lime-700 dark:bg-lime-500/15 dark:text-lime-300 tabular-nums">
            {totalHours.toFixed(2)} hrs logged
          </span>
        }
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
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Log Entry
              </Button>
            )}
          </>
        }
      />

      <Card className="mb-4 p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search log ref, project ref, event note..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 w-44 text-xs"
          >
            <option value="ALL">All Review Statuses</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Reviewed">Reviewed</option>
            <option value="Flagged">Flagged</option>
          </Select>
        </div>
      </Card>

      {logs.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title="No flight log entries"
          description="Record a manual fictional post-event log linked to a project, asset, and pilot."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-graphite-700 dark:bg-graphite-900/70">
                <tr>
                  <th className="px-3.5 py-2.5">Ref / Date</th>
                  <th className="px-3.5 py-2.5">Project</th>
                  <th className="px-3.5 py-2.5">Asset & Pilot</th>
                  <th className="px-3.5 py-2.5 text-right">Duration</th>
                  <th className="px-3.5 py-2.5">Event Note</th>
                  <th className="px-3.5 py-2.5">Outcome</th>
                  <th className="px-3.5 py-2.5">Review Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-graphite-700/70">
                {logs.map((l) => {
                  const prj = db.projects.find((p) => p.id === l.projectId);
                  const drn = db.drones.find((d) => d.id === l.droneAssetId);
                  const pil = db.pilots.find((p) => p.id === l.pilotId);
                  return (
                    <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-graphite-800/60">
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <div className="font-mono font-semibold text-cobalt-600 dark:text-cobalt-400">
                          {l.refCode}
                        </div>
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {formatDate(l.fictionalDate, db.settings.dateFormat)}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-graphite-900 dark:text-white">{prj?.refCode}</div>
                        <div className="text-[10px] text-slate-500 line-clamp-1">{prj?.clientAlias}</div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <div className="font-semibold text-graphite-800 dark:text-slate-200">{drn?.droneId}</div>
                        <div className="text-[10px] text-slate-500">{pil?.pilotAlias}</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-graphite-900 dark:text-white">
                          {l.durationMinutes} min
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {minutesToHours(l.durationMinutes).toFixed(2)} hrs
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 max-w-[230px] text-slate-600 dark:text-slate-300">
                        <div className="line-clamp-2">{l.eventNote}</div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <StatusBadge status={l.recordedOutcome} />
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <StatusBadge status={l.reviewStatus} />
                        <div className="mt-0.5 text-[10px] text-slate-400">{l.reviewerName}</div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-right">
                        <div className="flex justify-end gap-1">
                          {canEdit && (
                            <button
                              onClick={() => openEdit(l)}
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 cursor-pointer"
                              title="Edit"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canReview && l.reviewStatus !== 'Reviewed' && (
                            <button
                              onClick={() => reviewFlightLog(l.id, 'Reviewed')}
                              className="rounded p-1.5 text-lime-600 hover:bg-lime-50 dark:hover:bg-lime-500/10 cursor-pointer"
                              title="Mark Reviewed"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canReview && l.reviewStatus !== 'Flagged' && (
                            <button
                              onClick={() => reviewFlightLog(l.id, 'Flagged')}
                              className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                              title="Flag entry"
                            >
                              <Flag className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Flight Log ${editing.refCode}` : 'New Fictional Flight Log Entry'}
        subtitle="Manual administrative entry only — do not enter real telemetry or coordinates."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Project" required error={formErrors.projectId}>
              <Select
                value={form.projectId}
                onChange={(e) => {
                  const p = db.projects.find((x) => x.id === e.target.value);
                  setForm({ ...form, projectId: e.target.value, branchId: p?.branchId ?? form.branchId });
                }}
              >
                {db.projects.filter((p) => !p.archived).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.refCode} — {p.clientAlias}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Linked Assignment (Optional)">
              <Select
                value={form.assignmentId}
                onChange={(e) => setForm({ ...form, assignmentId: e.target.value })}
              >
                <option value="">None</option>
                {db.assignments
                  .filter((a) => !a.archived && (!form.projectId || a.projectId === form.projectId))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.refCode} ({a.startWindow.slice(0, 10)})
                    </option>
                  ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Asset" required error={formErrors.droneAssetId}>
              <Select
                value={form.droneAssetId}
                onChange={(e) => setForm({ ...form, droneAssetId: e.target.value })}
              >
                {db.drones.filter((d) => !d.archived).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.droneId} ({d.modelLabel})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Pilot Alias" required error={formErrors.pilotId}>
              <Select value={form.pilotId} onChange={(e) => setForm({ ...form, pilotId: e.target.value })}>
                {db.pilots.filter((p) => !p.archived).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.pilotAlias}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Fictional Date" required error={formErrors.fictionalDate}>
              <Input
                type="date"
                value={form.fictionalDate}
                onChange={(e) => setForm({ ...form, fictionalDate: e.target.value })}
              />
            </Field>
            <Field label="Duration (Minutes)" required error={formErrors.durationMinutes} hint="Bounds: 1–720 min">
              <Input
                type="number"
                min="1"
                max="720"
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
              />
            </Field>
            <Field label="Recorded Outcome">
              <Select
                value={form.recordedOutcome}
                onChange={(e) => setForm({ ...form, recordedOutcome: e.target.value as FlightLogOutcome })}
              >
                {['Completed', 'Partial', 'Weather Delay (Demo)', 'Aborted (Demo)'].map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Event Note" required error={formErrors.eventNote}>
            <Textarea
              value={form.eventNote}
              onChange={(e) => setForm({ ...form, eventNote: e.target.value })}
              placeholder="Fictional post-event summary note..."
            />
          </Field>
          <Field label="Reviewer Name" required error={formErrors.reviewerName}>
            <Input
              value={form.reviewerName}
              onChange={(e) => setForm({ ...form, reviewerName: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-graphite-700">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Save Log Entry'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
