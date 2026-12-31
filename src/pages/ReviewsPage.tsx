import React, { useMemo, useState } from 'react';
import {
  Plus,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Search,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { formatDate, scopeByBranch } from '../domain/calculations';
import { reviewSchema } from '../domain/validation';
import { DeliverableReviewStatus, ReviewDisposition } from '../types/domain';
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

export function ReviewsPage() {
  const { db, addReview, decideReview } = useAppStore();
  const role = db.session.activeRole;
  const branchId = db.session.activeBranchId;
  const canCreate = can(role, 'reviews', 'create');
  const canReview = can(role, 'reviews', 'review');

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const defaultBranch = branchId === 'ALL' ? db.branches[0]?.id ?? 'br_chn' : branchId;
  const [form, setForm] = useState({
    branchId: defaultBranch,
    targetType: 'Both' as 'Project' | 'Asset' | 'Both',
    projectId: db.projects[0]?.id ?? '',
    droneAssetId: db.drones[0]?.id ?? '',
    localEvidenceMetadata: '',
    maintenanceRequest: 'N/A',
    inspectionObservation: '',
    reviewerName: 'Divya Krishnan',
    reviewStatus: 'Pending' as DeliverableReviewStatus,
    recordedDisposition: 'Follow-up Required' as ReviewDisposition,
    placeAssetOnHold: false,
  });

  const reviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopeByBranch(db.reviews, branchId)
      .filter((r) => !r.archived)
      .filter((r) => {
        if (statusFilter !== 'ALL' && r.reviewStatus !== statusFilter) return false;
        if (
          q &&
          !(
            r.refCode.toLowerCase().includes(q) ||
            r.inspectionObservation.toLowerCase().includes(q) ||
            r.localEvidenceMetadata.toLowerCase().includes(q)
          )
        )
          return false;
        return true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [db.reviews, branchId, statusFilter, search]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = reviewSchema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) errs[String(i.path[0])] = i.message;
      });
      setFormErrors(errs);
      return;
    }
    setFormErrors({});
    addReview({
      branchId: form.branchId,
      targetType: form.targetType,
      projectId: form.targetType === 'Asset' ? null : form.projectId || null,
      droneAssetId: form.targetType === 'Project' ? null : form.droneAssetId || null,
      localEvidenceMetadata: parsed.data.localEvidenceMetadata,
      maintenanceRequest: parsed.data.maintenanceRequest,
      inspectionObservation: parsed.data.inspectionObservation,
      reviewerName: parsed.data.reviewerName,
      reviewStatus: form.placeAssetOnHold ? 'Asset Hold' : form.reviewStatus,
      recordedDisposition: form.placeAssetOnHold
        ? 'Asset Held Pending Check'
        : form.recordedDisposition,
      placeAssetOnHold: form.placeAssetOnHold,
    });
    setModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="Equipment & Deliverable Review"
        subtitle="Documentation review queue and administrative asset hold — no repair instructions or regulatory certification."
        actions={
          canCreate ? (
            <Button
              size="sm"
              onClick={() => {
                setFormErrors({});
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> New Review Item
            </Button>
          ) : undefined
        }
      />

      {/* Quick Filter Pills */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'Pending', 'In Review', 'Asset Hold', 'Approved', 'Rejected'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                statusFilter === st
                  ? 'border-cobalt-600 bg-cobalt-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-graphite-700 dark:bg-graphite-800 dark:text-slate-300'
              }`}
            >
              {st === 'ALL' ? 'All Queue' : st}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ref, observation..."
            className="h-8 w-56 pl-8 text-xs"
          />
        </div>
      </div>

      {reviews.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" />}
          title="No review items in this queue"
          description="Create a deliverable review or administrative asset hold record."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {reviews.map((r) => {
            const prj = r.projectId ? db.projects.find((p) => p.id === r.projectId) : null;
            const drn = r.droneAssetId ? db.drones.find((d) => d.id === r.droneAssetId) : null;
            return (
              <Card
                key={r.id}
                className={`p-4 ${
                  r.reviewStatus === 'Asset Hold'
                    ? 'border-rose-300 dark:border-rose-500/40'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-cobalt-600 dark:text-cobalt-400">
                        {r.refCode}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-graphite-900 dark:text-slate-300">
                        {r.targetType}
                      </span>
                      <StatusBadge status={r.reviewStatus} />
                    </div>
                    <div className="mt-1 text-xs font-semibold text-graphite-900 dark:text-white">
                      {prj ? `${prj.refCode} — ${prj.clientAlias}` : ''}
                      {prj && drn ? ' • ' : ''}
                      {drn ? `${drn.droneId} (${drn.status})` : ''}
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-400 tabular-nums whitespace-nowrap">
                    {formatDate(r.updatedAt, db.settings.dateFormat)}
                  </span>
                </div>

                <div className="mt-3 space-y-2 text-xs">
                  <div>
                    <span className="text-[10px] font-medium uppercase text-slate-400">
                      Local Evidence Metadata
                    </span>
                    <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {r.localEvidenceMetadata}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-medium uppercase text-slate-400">
                      Inspection Observation
                    </span>
                    <p className="text-slate-700 dark:text-slate-300">{r.inspectionObservation}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 px-2.5 py-1.5 text-[11px] dark:bg-graphite-900/50">
                    <span>
                      <strong>Maintenance Req:</strong> {r.maintenanceRequest}
                    </span>
                    <span className="text-slate-500">
                      Disposition: <strong>{r.recordedDisposition}</strong>
                    </span>
                  </div>
                </div>

                {canReview && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-graphite-700">
                    <span className="text-[11px] text-slate-500">Reviewer: {r.reviewerName}</span>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        variant="lime"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={() => decideReview(r.id, 'Approved', 'Deliverable Accepted', false)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve / Release
                      </Button>
                      {drn && (
                        <Button
                          size="sm"
                          variant="danger"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() =>
                            decideReview(r.id, 'Asset Hold', 'Asset Held Pending Check', true)
                          }
                        >
                          <ShieldAlert className="h-3.5 w-3.5" /> Hold Asset
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={() => decideReview(r.id, 'Rejected', 'Deliverable Returned', false)}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Return
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Equipment / Deliverable Review"
        subtitle="Checking 'Place asset on administrative hold' immediately blocks scheduling that drone."
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Target Type">
              <Select
                value={form.targetType}
                onChange={(e) =>
                  setForm({ ...form, targetType: e.target.value as 'Project' | 'Asset' | 'Both' })
                }
              >
                <option value="Both">Project & Asset</option>
                <option value="Project">Project Deliverable</option>
                <option value="Asset">Drone Asset</option>
              </Select>
            </Field>
            <Field label="Branch">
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
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {form.targetType !== 'Asset' && (
              <Field label="Linked Project">
                <Select
                  value={form.projectId}
                  onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                >
                  {db.projects.filter((p) => !p.archived).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.refCode} — {p.clientAlias}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {form.targetType !== 'Project' && (
              <Field label="Linked Drone Asset">
                <Select
                  value={form.droneAssetId}
                  onChange={(e) => setForm({ ...form, droneAssetId: e.target.value })}
                >
                  {db.drones.filter((d) => !d.archived).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.droneId} ({d.status})
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
          <Field label="Local Evidence Metadata" required error={formErrors.localEvidenceMetadata}>
            <Input
              value={form.localEvidenceMetadata}
              onChange={(e) => setForm({ ...form, localEvidenceMetadata: e.target.value })}
              placeholder="e.g., review_pack_v1.pdf (meta only, 2.4 MB)"
            />
          </Field>
          <Field label="Maintenance Request (or N/A)" required error={formErrors.maintenanceRequest}>
            <Input
              value={form.maintenanceRequest}
              onChange={(e) => setForm({ ...form, maintenanceRequest: e.target.value })}
            />
          </Field>
          <Field label="Inspection Observation" required error={formErrors.inspectionObservation}>
            <Textarea
              value={form.inspectionObservation}
              onChange={(e) => setForm({ ...form, inspectionObservation: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Reviewer Name" required error={formErrors.reviewerName}>
              <Input
                value={form.reviewerName}
                onChange={(e) => setForm({ ...form, reviewerName: e.target.value })}
              />
            </Field>
            <div className="flex items-end pb-1.5">
              {form.targetType !== 'Project' && (
                <label className="flex items-center gap-2 text-xs font-medium text-rose-600 dark:text-rose-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.placeAssetOnHold}
                    onChange={(e) => setForm({ ...form, placeAssetOnHold: e.target.checked })}
                  />
                  Place asset on administrative hold
                </label>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-graphite-700">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Review</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
