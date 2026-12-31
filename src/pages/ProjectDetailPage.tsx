import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarRange,
  ClipboardList,
  ShieldCheck,
  ReceiptIndianRupee,
  CheckCircle2,
  PauseCircle,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import {
  formatDate,
  formatDateTimeWindow,
  formatINR,
  getRecordedHoursForProject,
} from '../domain/calculations';
import { Button, Card, EmptyState, PageHeader, StatusBadge } from '../components/ui/Primitives';

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { db, transitionProjectStatus, addInvoice } = useAppStore();
  const role = db.session.activeRole;

  const project = db.projects.find((p) => p.id === id);
  if (!project) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-6 w-6" />}
        title="Project not found"
        description="This project record may have been removed or reset."
        action={
          <Button size="sm" onClick={() => navigate('/projects')}>
            Back to Projects
          </Button>
        }
      />
    );
  }

  const branch = db.branches.find((b) => b.id === project.branchId);
  const assignments = db.assignments.filter((a) => !a.archived && a.projectId === project.id);
  const flightLogs = db.flightLogs.filter((l) => !l.archived && l.projectId === project.id);
  const reviews = db.reviews.filter((r) => !r.archived && r.projectId === project.id);
  const invoices = db.invoices.filter((i) => !i.archived && i.projectId === project.id);
  const audit = db.auditLog.filter((a) => a.entityId === project.id || a.entityRef === project.refCode);
  const recordedHours = getRecordedHoursForProject(db.flightLogs, project.id);

  const canApprove = can(role, 'projects', 'approve');
  const canCreateInvoice = can(role, 'billing', 'create');

  const handleQuickInvoice = () => {
    const res = addInvoice({
      branchId: project.branchId,
      projectId: project.id,
      billingPeriod: project.startDate.slice(0, 7),
      issueDate: '2026-12-31',
      dueDate: '2027-01-15',
      lineItems: [
        {
          id: `li_${Date.now()}`,
          description: `${project.projectTypeLabel} — ${project.agreedDeliverable}`,
          quantity: 1,
          unitLabel: 'Project',
          rate: project.quotedPrice,
          discountPercent: 0,
        },
      ],
      taxLabel: db.settings.defaultTaxLabel,
      taxRatePercent: db.settings.defaultTaxRatePercent,
      extraCharges: 0,
      depositApplied: 0,
      notes: 'Draft generated from Project Detail view (DEMO DOCUMENT).',
      status: 'Draft',
    });
    if (res.ok && res.data) {
      navigate(`/billing/${res.data.id}`);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/projects"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-cobalt-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Clients & Projects
        </Link>
        <PageHeader
          title={`${project.refCode} — ${project.clientAlias}`}
          subtitle={`${project.projectTypeLabel} • ${project.siteLabel} • ${branch?.name ?? ''}`}
          badge={<StatusBadge status={project.status} />}
          actions={
            <>
              {canApprove && project.status === 'Pending Approval' && (
                <Button
                  size="sm"
                  variant="lime"
                  onClick={() => transitionProjectStatus(project.id, 'Approved')}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </Button>
              )}
              {canApprove && project.status !== 'On Hold' && project.status !== 'Completed' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => transitionProjectStatus(project.id, 'On Hold')}
                >
                  <PauseCircle className="h-3.5 w-3.5" /> Place Hold
                </Button>
              )}
              {canCreateInvoice && invoices.length === 0 && (
                <Button size="sm" onClick={handleQuickInvoice}>
                  <ReceiptIndianRupee className="h-3.5 w-3.5" /> Create Draft Invoice
                </Button>
              )}
            </>
          }
        />
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Quoted Price</p>
          <p className="mt-1 text-lg font-bold text-graphite-900 dark:text-white tabular-nums">
            {formatINR(project.quotedPrice, db.settings.currencySymbol)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Schedule Period</p>
          <p className="mt-1 text-sm font-semibold text-graphite-900 dark:text-white tabular-nums">
            {formatDate(project.startDate, db.settings.dateFormat)} →{' '}
            {formatDate(project.endDate, db.settings.dateFormat)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Recorded Log Hours</p>
          <p className="mt-1 text-lg font-bold text-cobalt-600 dark:text-cobalt-400 tabular-nums">
            {recordedHours.toFixed(2)} hrs
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Linked Records</p>
          <p className="mt-1 text-sm font-semibold text-graphite-900 dark:text-white tabular-nums">
            {assignments.length} sched • {flightLogs.length} logs • {reviews.length} rev • {invoices.length} inv
          </p>
        </Card>
      </div>

      {/* Scope */}
      <Card className="p-4">
        <h3 className="text-sm font-semibold text-graphite-900 dark:text-white">
          Scope Note & Agreed Deliverable
        </h3>
        <div className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
          <div>
            <span className="text-[11px] font-medium uppercase text-slate-400">Scope Note</span>
            <p className="mt-1 text-slate-700 dark:text-slate-300 leading-relaxed">{project.scopeNote}</p>
          </div>
          <div>
            <span className="text-[11px] font-medium uppercase text-slate-400">Agreed Deliverable</span>
            <p className="mt-1 text-slate-700 dark:text-slate-300">{project.agreedDeliverable}</p>
            <p className="mt-2 text-[11px] text-slate-500">
              Coordinator: <strong>{project.coordinatorName}</strong>
            </p>
          </div>
        </div>
      </Card>

      {/* Related Entities */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <CalendarRange className="h-4 w-4 text-cobalt-600" /> Schedule Assignments ({assignments.length})
            </h3>
            <Link to="/schedule" className="text-[11px] text-cobalt-600 hover:underline">
              Open Schedule
            </Link>
          </div>
          {assignments.length === 0 ? (
            <p className="text-xs text-slate-500">No assignments linked yet.</p>
          ) : (
            <div className="space-y-2">
              {assignments.map((a) => {
                const pilot = db.pilots.find((p) => p.id === a.pilotId);
                const drone = db.drones.find((d) => d.id === a.droneAssetId);
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-graphite-700 dark:bg-graphite-900/50"
                  >
                    <div>
                      <div className="font-semibold text-graphite-900 dark:text-white">
                        {a.refCode} • {pilot?.pilotAlias ?? '—'} • {drone?.droneId ?? '—'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatDateTimeWindow(a.startWindow, a.endWindow)}
                      </div>
                    </div>
                    <StatusBadge status={a.status} />
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <ClipboardList className="h-4 w-4 text-lime-600" /> Flight Log Records ({flightLogs.length})
            </h3>
            <Link to="/flight-logs" className="text-[11px] text-cobalt-600 hover:underline">
              Open Logs
            </Link>
          </div>
          {flightLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No fictional post-event logs filed yet.</p>
          ) : (
            <div className="space-y-2">
              {flightLogs.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-graphite-700 dark:bg-graphite-900/50"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-semibold text-graphite-900 dark:text-white">
                      {l.refCode} • {l.durationMinutes} min • {formatDate(l.fictionalDate, db.settings.dateFormat)}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{l.eventNote}</div>
                  </div>
                  <StatusBadge status={l.reviewStatus} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-amber-600" /> Deliverable & Equipment Reviews ({reviews.length})
            </h3>
            <Link to="/reviews" className="text-[11px] text-cobalt-600 hover:underline">
              Open Review Queue
            </Link>
          </div>
          {reviews.length === 0 ? (
            <p className="text-xs text-slate-500">No reviews linked to this project.</p>
          ) : (
            <div className="space-y-2">
              {reviews.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-graphite-700 dark:bg-graphite-900/50"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-semibold text-graphite-900 dark:text-white">{r.refCode}</div>
                    <div className="text-[11px] text-slate-500 truncate">{r.inspectionObservation}</div>
                  </div>
                  <StatusBadge status={r.reviewStatus} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <ReceiptIndianRupee className="h-4 w-4 text-cobalt-600" /> Linked Invoices ({invoices.length})
            </h3>
            <Link to="/billing" className="text-[11px] text-cobalt-600 hover:underline">
              Open Billing
            </Link>
          </div>
          {invoices.length === 0 ? (
            <p className="text-xs text-slate-500">No invoices generated yet.</p>
          ) : (
            <div className="space-y-2">
              {invoices.map((i) => (
                <Link
                  key={i.id}
                  to={`/billing/${i.id}`}
                  className="flex items-center justify-between rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-xs hover:border-cobalt-400 dark:border-graphite-700 dark:bg-graphite-900/50"
                >
                  <div>
                    <div className="font-semibold text-cobalt-600 dark:text-cobalt-400">
                      {i.refCode} • {formatINR(i.grandTotal, db.settings.currencySymbol)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Balance: {formatINR(i.balanceDue, db.settings.currencySymbol)}
                    </div>
                  </div>
                  <StatusBadge status={i.status} />
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Audit Timeline */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold">Activity Timeline</h3>
        {audit.length === 0 ? (
          <p className="text-xs text-slate-500">Created on {project.createdAt.replace('T', ' ')}.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {audit.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 last:border-0 dark:border-graphite-700">
                <div>
                  <span className="font-semibold text-graphite-900 dark:text-white">{a.action}</span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">— {a.summary}</span>
                  <div className="text-[10px] text-slate-400">{a.actorLabel}</div>
                </div>
                <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                  {a.timestamp.replace('T', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
