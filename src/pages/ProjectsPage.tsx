import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  LayoutGrid,
  List,
  Copy,
  Archive,
  RotateCcw,
  Download,
  Edit3,
  Eye,
  Briefcase,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { formatDate, formatINR, scopeByBranch } from '../domain/calculations';
import { projectSchema } from '../domain/validation';
import { exportRowsToCsv, exportRowsToExcel } from '../utils/exportUtils';
import { ProjectRecord, ProjectStatus, ProjectTypeLabel } from '../types/domain';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

const KANBAN_COLUMNS: ProjectStatus[] = [
  'Draft',
  'Pending Approval',
  'Approved',
  'Scheduled',
  'In Review',
  'Completed',
  'On Hold',
];

export function ProjectsPage() {
  const { db, addProject, updateProject, duplicateProject, transitionProjectStatus, archiveProject } =
    useAppStore();
  const [searchParams] = useSearchParams();
  const role = db.session.activeRole;
  const branchId = db.session.activeBranchId;

  const canCreate = can(role, 'projects', 'create');
  const canEdit = can(role, 'projects', 'edit');
  const canApprove = can(role, 'projects', 'approve');
  const canArchive = can(role, 'projects', 'archive');
  const canExport = can(role, 'projects', 'export');

  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'updatedAt' | 'quotedPrice' | 'startDate'>('updatedAt');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectRecord | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ProjectRecord | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const defaultBranch = branchId === 'ALL' ? db.branches[0]?.id ?? 'br_chn' : branchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    clientAlias: '',
    projectTypeLabel: 'Solar Farm Inspection' as ProjectTypeLabel,
    siteLabel: '',
    startDate: '2027-01-05',
    endDate: '2027-01-12',
    scopeNote: '',
    agreedDeliverable: '',
    quotedPrice: '75000',
    status: 'Draft' as ProjectStatus,
    coordinatorName: db.session.actorName.replace(' (Demo)', ''),
  });

  const filtered = useMemo(() => {
    const scoped = scopeByBranch(db.projects, branchId).filter((p) =>
      showArchived ? true : !p.archived
    );
    const q = search.trim().toLowerCase();
    return scoped
      .filter((p) => {
        if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
        if (typeFilter !== 'ALL' && p.projectTypeLabel !== typeFilter) return false;
        if (
          q &&
          !(
            p.refCode.toLowerCase().includes(q) ||
            p.clientAlias.toLowerCase().includes(q) ||
            p.siteLabel.toLowerCase().includes(q) ||
            p.scopeNote.toLowerCase().includes(q)
          )
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'quotedPrice') return b.quotedPrice - a.quotedPrice;
        if (sortBy === 'startDate') return b.startDate.localeCompare(a.startDate);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [db.projects, branchId, showArchived, search, statusFilter, typeFilter, sortBy]);

  const branchName = (id: string) => db.branches.find((b) => b.id === id)?.code ?? id;

  const openCreate = () => {
    setEditing(null);
    setFormErrors({});
    setForm({
      branchId: defaultBranch,
      clientAlias: '',
      projectTypeLabel: (db.settings.projectTypes[0] ?? 'Solar Farm Inspection') as ProjectTypeLabel,
      siteLabel: '',
      startDate: '2027-01-05',
      endDate: '2027-01-12',
      scopeNote: '',
      agreedDeliverable: '',
      quotedPrice: '75000',
      status: 'Draft',
      coordinatorName: db.session.actorName.replace(' (Demo)', ''),
    });
    setModalOpen(true);
  };

  const openEdit = (p: ProjectRecord) => {
    setEditing(p);
    setFormErrors({});
    setForm({
      branchId: p.branchId,
      clientAlias: p.clientAlias,
      projectTypeLabel: p.projectTypeLabel,
      siteLabel: p.siteLabel,
      startDate: p.startDate,
      endDate: p.endDate,
      scopeNote: p.scopeNote,
      agreedDeliverable: p.agreedDeliverable,
      quotedPrice: String(p.quotedPrice),
      status: p.status,
      coordinatorName: p.coordinatorName,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = projectSchema.safeParse({
      ...form,
      quotedPrice: Number(form.quotedPrice),
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((iss) => {
        if (iss.path[0]) errs[String(iss.path[0])] = iss.message;
      });
      setFormErrors(errs);
      return;
    }
    setFormErrors({});
    if (editing) {
      updateProject(editing.id, {
        ...parsed.data,
        projectTypeLabel: parsed.data.projectTypeLabel as ProjectTypeLabel,
        status: form.status,
      });
    } else {
      addProject({
        ...parsed.data,
        projectTypeLabel: parsed.data.projectTypeLabel as ProjectTypeLabel,
        status: form.status,
      });
    }
    setModalOpen(false);
  };

  const handleExport = (fmt: 'csv' | 'xlsx') => {
    const rows = filtered.map((p) => ({
      Reference: p.refCode,
      Branch: branchName(p.branchId),
      ClientAlias: p.clientAlias,
      ProjectType: p.projectTypeLabel,
      SiteLabel: p.siteLabel,
      StartDate: p.startDate,
      EndDate: p.endDate,
      Deliverable: p.agreedDeliverable,
      QuotedINR: p.quotedPrice,
      Status: p.status,
      Coordinator: p.coordinatorName,
      UpdatedAt: p.updatedAt,
    }));
    if (fmt === 'csv') exportRowsToCsv('leo-droneops-projects.csv', rows);
    else exportRowsToExcel('leo-droneops-projects.xlsx', 'Projects', rows);
  };

  return (
    <div>
      <PageHeader
        title="Clients & Projects"
        subtitle="Synthetic commercial project records — no real mission planning, surveillance targeting, or coordinates."
        badge={
          <span className="rounded-md bg-cobalt-50 px-2 py-0.5 text-[11px] font-semibold text-cobalt-700 dark:bg-cobalt-500/15 dark:text-cobalt-300">
            {filtered.length} records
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
            <div className="flex rounded-md border border-slate-200 bg-white p-0.5 dark:border-graphite-700 dark:bg-graphite-800">
              <button
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1 rounded px-2 py-1 text-xs cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-graphite-900 text-white dark:bg-cobalt-600'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
              <button
                onClick={() => setViewMode('board')}
                className={`flex items-center gap-1 rounded px-2 py-1 text-xs cursor-pointer ${
                  viewMode === 'board'
                    ? 'bg-graphite-900 text-white dark:bg-cobalt-600'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Board
              </button>
            </div>
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> New Project
              </Button>
            )}
          </>
        }
      />

      {/* Filter Bar */}
      <Card className="mb-4 p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref, client alias, site label..."
              className="pl-8 h-8 text-xs"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 text-xs"
          >
            <option value="ALL">All Statuses</option>
            {['Draft', 'Pending Approval', 'Approved', 'Scheduled', 'In Review', 'Completed', 'On Hold', 'Cancelled', 'Archived'].map(
              (s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              )
            )}
          </Select>
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-8 text-xs"
          >
            <option value="ALL">All Project Types</option>
            {db.settings.projectTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
          <div className="flex items-center justify-between gap-2">
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'quotedPrice' | 'startDate')}
              className="h-8 text-xs"
            >
              <option value="updatedAt">Sort: Recent</option>
              <option value="startDate">Sort: Start Date</option>
              <option value="quotedPrice">Sort: Price (High)</option>
            </Select>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-slate-300"
              />
              Archived
            </label>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="No matching projects"
          description="Adjust your filters or create a new fictional commercial project record."
          action={
            canCreate ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Create Project
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === 'board' ? (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {KANBAN_COLUMNS.map((col) => {
            const colItems = filtered.filter((p) => p.status === col);
            return (
              <div
                key={col}
                className="flex w-72 shrink-0 flex-col rounded-lg border border-slate-200 bg-slate-100/70 p-2.5 dark:border-graphite-700 dark:bg-graphite-900/60"
              >
                <div className="mb-2 flex items-center justify-between px-1">
                  <StatusBadge status={col} />
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    {colItems.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colItems.length === 0 ? (
                    <div className="rounded-md border border-dashed border-slate-300 py-6 text-center text-[11px] text-slate-400 dark:border-graphite-700">
                      Empty
                    </div>
                  ) : (
                    colItems.map((p) => (
                      <Link
                        key={p.id}
                        to={`/projects/${p.id}`}
                        className="block rounded-md border border-slate-200 bg-white p-3 shadow-xs transition hover:border-cobalt-400 dark:border-graphite-700 dark:bg-graphite-800"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-cobalt-600 dark:text-cobalt-400">
                            {p.refCode}
                          </span>
                          <span className="text-[10px] font-medium text-slate-500">
                            {branchName(p.branchId)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-graphite-900 dark:text-white line-clamp-1">
                          {p.clientAlias}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                          {p.projectTypeLabel} • {p.siteLabel}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] dark:border-graphite-700">
                          <span className="text-slate-500">
                            {formatDate(p.startDate, db.settings.dateFormat)}
                          </span>
                          <span className="font-semibold text-graphite-900 dark:text-white tabular-nums">
                            {formatINR(p.quotedPrice, db.settings.currencySymbol)}
                          </span>
                        </div>
                      </Link>
                    ))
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
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-graphite-700 dark:bg-graphite-900/70 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5">Ref / Branch</th>
                  <th className="px-3.5 py-2.5">Client Alias</th>
                  <th className="px-3.5 py-2.5">Type & Site Label</th>
                  <th className="px-3.5 py-2.5">Dates</th>
                  <th className="px-3.5 py-2.5">Agreed Deliverable</th>
                  <th className="px-3.5 py-2.5 text-right">Quoted Value</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-graphite-700/70">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 dark:hover:bg-graphite-800/60">
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <Link
                        to={`/projects/${p.id}`}
                        className="font-semibold text-cobalt-600 hover:underline dark:text-cobalt-400"
                      >
                        {p.refCode}
                      </Link>
                      <div className="text-[10px] text-slate-500">{branchName(p.branchId)}</div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-medium text-graphite-900 dark:text-white">{p.clientAlias}</div>
                      <div className="text-[10px] text-slate-500 line-clamp-1">{p.scopeNote}</div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="text-graphite-800 dark:text-slate-200">{p.projectTypeLabel}</div>
                      <div className="text-[10px] text-slate-500">{p.siteLabel}</div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300 tabular-nums">
                      <div>{formatDate(p.startDate, db.settings.dateFormat)}</div>
                      <div className="text-[10px] text-slate-400">
                        to {formatDate(p.endDate, db.settings.dateFormat)}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 max-w-[180px] text-slate-600 dark:text-slate-300">
                      <div className="line-clamp-2">{p.agreedDeliverable}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold text-graphite-900 dark:text-white tabular-nums whitespace-nowrap">
                      {formatINR(p.quotedPrice, db.settings.currencySymbol)}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/projects/${p.id}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 dark:hover:bg-graphite-700"
                          title="View Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        {canEdit && !p.archived && (
                          <button
                            onClick={() => openEdit(p)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 dark:hover:bg-graphite-700 cursor-pointer"
                            title="Edit"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canCreate && !p.archived && (
                          <button
                            onClick={() => duplicateProject(p.id)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 dark:hover:bg-graphite-700 cursor-pointer"
                            title="Duplicate"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canApprove && p.status === 'Pending Approval' && (
                          <Button
                            size="sm"
                            variant="lime"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => transitionProjectStatus(p.id, 'Approved', 'Approved via workspace')}
                          >
                            Approve
                          </Button>
                        )}
                        {canArchive && (
                          <button
                            onClick={() => setArchiveTarget(p)}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-graphite-700 cursor-pointer"
                            title={p.archived ? 'Restore' : 'Archive'}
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Project ${editing.refCode}` : 'New Commercial Project (Demo)'}
        subtitle="Use fictional client aliases and site labels only — no real coordinates."
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Branch / Office" required error={formErrors.branchId}>
              <Select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
              >
                {db.branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}
              >
                {['Draft', 'Pending Approval', 'Approved', 'Scheduled', 'In Review', 'Completed', 'On Hold', 'Cancelled'].map(
                  (s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  )
                )}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Client Alias" required error={formErrors.clientAlias}>
              <Input
                value={form.clientAlias}
                onChange={(e) => setForm({ ...form, clientAlias: e.target.value })}
                placeholder="e.g., Cauvery Solar Demo Ltd"
              />
            </Field>
            <Field label="Project Type Label" required error={formErrors.projectTypeLabel}>
              <Select
                value={form.projectTypeLabel}
                onChange={(e) => setForm({ ...form, projectTypeLabel: e.target.value as ProjectTypeLabel })}
              >
                {db.settings.projectTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Site Label (No Coordinates)" required error={formErrors.siteLabel}>
              <Input
                value={form.siteLabel}
                onChange={(e) => setForm({ ...form, siteLabel: e.target.value })}
                placeholder="e.g., North Block — Demo"
              />
            </Field>
            <Field label="Start Date" required error={formErrors.startDate}>
              <Input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
            </Field>
            <Field label="End Date" required error={formErrors.endDate}>
              <Input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              />
            </Field>
          </div>

          <Field label="Scope Note" required error={formErrors.scopeNote}>
            <Textarea
              value={form.scopeNote}
              onChange={(e) => setForm({ ...form, scopeNote: e.target.value })}
              placeholder="Describe the synthetic administrative scope..."
            />
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Agreed Deliverable" required error={formErrors.agreedDeliverable}>
              <Input
                value={form.agreedDeliverable}
                onChange={(e) => setForm({ ...form, agreedDeliverable: e.target.value })}
                placeholder="e.g., PDF summary sheet"
              />
            </Field>
            <Field label={`Quoted Price (${db.settings.currencyCode})`} required error={formErrors.quotedPrice}>
              <Input
                type="number"
                min="0"
                step="100"
                value={form.quotedPrice}
                onChange={(e) => setForm({ ...form, quotedPrice: e.target.value })}
              />
            </Field>
            <Field label="Coordinator" required error={formErrors.coordinatorName}>
              <Input
                value={form.coordinatorName}
                onChange={(e) => setForm({ ...form, coordinatorName: e.target.value })}
              />
            </Field>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-graphite-700">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Project'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={archiveTarget?.archived ? 'Restore Project?' : 'Archive Project?'}
        message={
          archiveTarget?.archived
            ? `Restore ${archiveTarget.refCode} back into the active project list as Draft?`
            : `Archive ${archiveTarget?.refCode}? Linked historical schedules, logs, and invoices remain preserved.`
        }
        confirmLabel={archiveTarget?.archived ? 'Restore' : 'Archive'}
        variant={archiveTarget?.archived ? 'primary' : 'danger'}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => {
          if (archiveTarget) {
            archiveProject(archiveTarget.id, !archiveTarget.archived);
            setArchiveTarget(null);
          }
        }}
      />
    </div>
  );
}
