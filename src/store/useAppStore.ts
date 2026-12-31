import { create } from 'zustand';
import { repository } from '../data/repository';
import {
  calculateInvoiceTotals,
  detectScheduleConflicts,
  generateNextRef,
  getRecordedHoursForProject,
  roundCurrency,
  safeId,
  todayISO,
} from '../domain/calculations';
import { getRoleMeta } from '../domain/permissions';
import { validateBackupPayload } from '../domain/validation';
import {
  AppDatabase,
  AppSettings,
  AssetStatus,
  AssignmentStatus,
  AuditLogEntry,
  BillingInvoice,
  BranchRecord,
  CommunicationDraft,
  DeliverableReviewStatus,
  DroneAsset,
  EquipmentReviewRecord,
  FlightLogRecord,
  FlightLogReviewStatus,
  InvoiceLineItem,
  InvoiceStatus,
  PaymentEntry,
  PilotRecord,
  PilotStatus,
  ProjectRecord,
  ProjectStatus,
  RoleId,
  ScheduleAssignment,
} from '../types/domain';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info' | 'warning';
}

interface ActionResult<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface AppStoreState {
  db: AppDatabase;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Session & Theme
  setRole: (role: RoleId) => void;
  setActiveBranch: (branchId: string) => void;
  toggleTheme: () => void;
  updateSettings: (patch: Partial<AppSettings>) => void;

  // Branches
  addBranch: (branch: Omit<BranchRecord, 'id'>) => ActionResult<BranchRecord>;
  updateBranch: (id: string, patch: Partial<BranchRecord>) => ActionResult;

  // 01. Projects
  addProject: (input: Omit<ProjectRecord, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'archived'>) => ActionResult<ProjectRecord>;
  updateProject: (id: string, patch: Partial<ProjectRecord>, auditSummary?: string) => ActionResult;
  duplicateProject: (id: string) => ActionResult<ProjectRecord>;
  transitionProjectStatus: (id: string, status: ProjectStatus, reason?: string) => ActionResult;
  archiveProject: (id: string, archived: boolean) => ActionResult;

  // 02. Assets & Pilots
  addDrone: (input: Omit<DroneAsset, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'archived'>) => ActionResult<DroneAsset>;
  updateDrone: (id: string, patch: Partial<DroneAsset>, auditSummary?: string) => ActionResult;
  transitionDroneStatus: (id: string, status: AssetStatus, note?: string) => ActionResult;
  archiveDrone: (id: string, archived: boolean) => ActionResult;

  addPilot: (input: Omit<PilotRecord, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'archived'>) => ActionResult<PilotRecord>;
  updatePilot: (id: string, patch: Partial<PilotRecord>) => ActionResult;
  transitionPilotStatus: (id: string, status: PilotStatus) => ActionResult;
  archivePilot: (id: string, archived: boolean) => ActionResult;

  // 03. Schedule & Assignments
  addAssignment: (
    input: Omit<ScheduleAssignment, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'archived'>,
    allowOverlap?: boolean
  ) => ActionResult<ScheduleAssignment>;
  updateAssignment: (
    id: string,
    patch: Partial<ScheduleAssignment>,
    allowOverlap?: boolean
  ) => ActionResult;
  transitionAssignmentStatus: (id: string, status: AssignmentStatus, reason?: string) => ActionResult;
  archiveAssignment: (id: string, archived: boolean) => ActionResult;

  // 04. Flight Logs
  addFlightLog: (
    input: Omit<FlightLogRecord, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'archived'>
  ) => ActionResult<FlightLogRecord>;
  updateFlightLog: (id: string, patch: Partial<FlightLogRecord>) => ActionResult;
  reviewFlightLog: (id: string, reviewStatus: FlightLogReviewStatus, reviewerName?: string) => ActionResult;
  archiveFlightLog: (id: string, archived: boolean) => ActionResult;

  // 05. Reviews & Equipment Holds
  addReview: (
    input: Omit<EquipmentReviewRecord, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'archived'>
  ) => ActionResult<EquipmentReviewRecord>;
  updateReview: (id: string, patch: Partial<EquipmentReviewRecord>) => ActionResult;
  decideReview: (
    id: string,
    reviewStatus: DeliverableReviewStatus,
    recordedDisposition: EquipmentReviewRecord['recordedDisposition'],
    placeAssetOnHold: boolean
  ) => ActionResult;
  archiveReview: (id: string, archived: boolean) => ActionResult;

  // 06. Billing & Invoices
  addInvoice: (input: {
    branchId: string;
    projectId: string;
    billingPeriod: string;
    issueDate: string;
    dueDate: string;
    lineItems: InvoiceLineItem[];
    taxLabel: string;
    taxRatePercent: number;
    extraCharges: number;
    depositApplied: number;
    notes: string;
    status?: InvoiceStatus;
  }) => ActionResult<BillingInvoice>;
  updateInvoice: (id: string, patch: Partial<BillingInvoice>) => ActionResult;
  postInvoice: (id: string) => ActionResult;
  voidInvoice: (id: string, reason: string) => ActionResult;
  recordPayment: (id: string, payment: Omit<PaymentEntry, 'id'>) => ActionResult;
  archiveInvoice: (id: string, archived: boolean) => ActionResult;

  // Communications
  addCommunication: (
    input: Omit<CommunicationDraft, 'id' | 'refCode' | 'createdAt' | 'updatedAt' | 'channelLabel'>
  ) => ActionResult<CommunicationDraft>;
  updateCommunication: (id: string, patch: Partial<CommunicationDraft>) => ActionResult;

  // Backup / Restore / Reset
  restoreFromJson: (jsonText: string) => ActionResult;
  resetDemoData: () => void;
}

function nowStamp(): string {
  return new Date().toISOString().slice(0, 19);
}

function appendAudit(
  db: AppDatabase,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'actorRole' | 'actorLabel'>
): AuditLogEntry[] {
  const newEntry: AuditLogEntry = {
    id: safeId('aud'),
    timestamp: nowStamp(),
    actorRole: db.session.activeRole,
    actorLabel: db.session.actorName,
    ...entry,
  };
  return [newEntry, ...db.auditLog].slice(0, 200);
}

function applyThemeClass(theme: 'light' | 'dark'): void {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

const initialDb = repository.load();
applyThemeClass(initialDb.settings.theme);

export const useAppStore = create<AppStoreState>((set, get) => {
  const commit = (updater: (db: AppDatabase) => AppDatabase) => {
    set((state) => {
      const next = updater(state.db);
      next.lastUpdated = nowStamp();
      repository.save(next);
      return { db: next };
    });
  };

  return {
    db: initialDb,
    toasts: [],

    pushToast: (toast) => {
      const id = safeId('tst');
      set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
      setTimeout(() => get().dismissToast(id), 4000);
    },

    dismissToast: (id) => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    },

    setRole: (role) => {
      const meta = getRoleMeta(role);
      commit((db) => ({
        ...db,
        session: { ...db.session, activeRole: role, actorName: meta.defaultActorName },
      }));
      get().pushToast({
        title: `Switched demo role: ${meta.shortLabel}`,
        description: 'Demo roles only — not secure authentication.',
        variant: 'info',
      });
    },

    setActiveBranch: (branchId) => {
      commit((db) => ({
        ...db,
        session: { ...db.session, activeBranchId: branchId },
      }));
    },

    toggleTheme: () => {
      const nextTheme = get().db.settings.theme === 'dark' ? 'light' : 'dark';
      applyThemeClass(nextTheme);
      commit((db) => ({
        ...db,
        settings: { ...db.settings, theme: nextTheme },
      }));
    },

    updateSettings: (patch) => {
      if (patch.theme) applyThemeClass(patch.theme);
      commit((db) => ({
        ...db,
        settings: { ...db.settings, ...patch },
        auditLog: appendAudit(db, {
          branchId: db.session.activeBranchId === 'ALL' ? db.branches[0]?.id ?? 'br_chn' : db.session.activeBranchId,
          entityType: 'Settings',
          entityId: 'settings',
          entityRef: 'SETTINGS',
          action: 'UPDATE',
          summary: `Updated workspace settings (${Object.keys(patch).join(', ')}).`,
        }),
      }));
      get().pushToast({ title: 'Settings saved locally', variant: 'success' });
    },

    addBranch: (input) => {
      const exists = get().db.branches.some(
        (b) => b.code.toLowerCase() === input.code.trim().toLowerCase()
      );
      if (exists) return { ok: false, error: 'Branch code already exists.' };
      const branch: BranchRecord = { ...input, id: safeId('br') };
      commit((db) => ({
        ...db,
        branches: [...db.branches, branch],
        auditLog: appendAudit(db, {
          branchId: branch.id,
          entityType: 'Branch',
          entityId: branch.id,
          entityRef: branch.code,
          action: 'CREATE',
          summary: `Created branch ${branch.name} (${branch.code}).`,
        }),
      }));
      return { ok: true, data: branch };
    },

    updateBranch: (id, patch) => {
      commit((db) => ({
        ...db,
        branches: db.branches.map((b) => (b.id === id ? { ...b, ...patch } : b)),
      }));
      return { ok: true };
    },

    // 01. Projects
    addProject: (input) => {
      const db = get().db;
      const refCode = generateNextRef(
        db.settings.projectPrefix,
        db.projects.map((p) => p.refCode)
      );
      const record: ProjectRecord = {
        ...input,
        id: safeId('prj'),
        refCode,
        createdAt: nowStamp(),
        updatedAt: nowStamp(),
        archived: false,
      };
      commit((curr) => ({
        ...curr,
        projects: [record, ...curr.projects],
        auditLog: appendAudit(curr, {
          branchId: record.branchId,
          entityType: 'Project',
          entityId: record.id,
          entityRef: record.refCode,
          action: 'CREATE',
          summary: `Created project ${record.refCode} for ${record.clientAlias}.`,
        }),
      }));
      get().pushToast({ title: `Project ${refCode} created`, variant: 'success' });
      return { ok: true, data: record };
    },

    updateProject: (id, patch, auditSummary) => {
      commit((db) => {
        const target = db.projects.find((p) => p.id === id);
        if (!target) return db;
        return {
          ...db,
          projects: db.projects.map((p) =>
            p.id === id ? { ...p, ...patch, updatedAt: nowStamp() } : p
          ),
          auditLog: appendAudit(db, {
            branchId: target.branchId,
            entityType: 'Project',
            entityId: target.id,
            entityRef: target.refCode,
            action: 'UPDATE',
            summary: auditSummary ?? `Updated project ${target.refCode}.`,
          }),
        };
      });
      get().pushToast({ title: 'Project updated', variant: 'success' });
      return { ok: true };
    },

    duplicateProject: (id) => {
      const target = get().db.projects.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Project not found.' };
      return get().addProject({
        branchId: target.branchId,
        clientAlias: `${target.clientAlias} (Copy)`,
        projectTypeLabel: target.projectTypeLabel,
        siteLabel: target.siteLabel,
        startDate: target.startDate,
        endDate: target.endDate,
        scopeNote: target.scopeNote,
        agreedDeliverable: target.agreedDeliverable,
        quotedPrice: target.quotedPrice,
        status: 'Draft',
        coordinatorName: target.coordinatorName,
      });
    },

    transitionProjectStatus: (id, status, reason) => {
      const target = get().db.projects.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Project not found.' };
      commit((db) => ({
        ...db,
        projects: db.projects.map((p) =>
          p.id === id ? { ...p, status, updatedAt: nowStamp() } : p
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'Project',
          entityId: target.id,
          entityRef: target.refCode,
          action: 'STATUS_CHANGE',
          summary: `Changed ${target.refCode} status from ${target.status} to ${status}${reason ? ` — ${reason}` : ''}.`,
        }),
      }));
      get().pushToast({ title: `${target.refCode} marked ${status}`, variant: 'success' });
      return { ok: true };
    },

    archiveProject: (id, archived) => {
      const target = get().db.projects.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Project not found.' };
      commit((db) => ({
        ...db,
        projects: db.projects.map((p) =>
          p.id === id ? { ...p, archived, status: archived ? 'Archived' : 'Draft', updatedAt: nowStamp() } : p
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'Project',
          entityId: target.id,
          entityRef: target.refCode,
          action: archived ? 'ARCHIVE' : 'RESTORE',
          summary: `${archived ? 'Archived' : 'Restored'} project ${target.refCode}.`,
        }),
      }));
      get().pushToast({
        title: `${target.refCode} ${archived ? 'archived' : 'restored'}`,
        variant: 'info',
      });
      return { ok: true };
    },

    // 02. Assets & Pilots
    addDrone: (input) => {
      const db = get().db;
      const duplicate = db.drones.some(
        (d) => !d.archived && d.droneId.toLowerCase() === input.droneId.trim().toLowerCase()
      );
      if (duplicate) {
        return { ok: false, error: `Drone ID "${input.droneId}" already exists.` };
      }
      const refCode = generateNextRef(
        db.settings.assetPrefix,
        db.drones.map((d) => d.refCode)
      );
      const record: DroneAsset = {
        ...input,
        id: safeId('drn'),
        refCode,
        createdAt: nowStamp(),
        updatedAt: nowStamp(),
        archived: false,
      };
      commit((curr) => ({
        ...curr,
        drones: [record, ...curr.drones],
        auditLog: appendAudit(curr, {
          branchId: record.branchId,
          entityType: 'DroneAsset',
          entityId: record.id,
          entityRef: record.refCode,
          action: 'CREATE',
          summary: `Registered drone asset ${record.droneId} (${record.refCode}).`,
        }),
      }));
      get().pushToast({ title: `Asset ${record.droneId} registered`, variant: 'success' });
      return { ok: true, data: record };
    },

    updateDrone: (id, patch, auditSummary) => {
      const db = get().db;
      if (patch.droneId) {
        const dup = db.drones.some(
          (d) =>
            d.id !== id &&
            !d.archived &&
            d.droneId.toLowerCase() === patch.droneId!.trim().toLowerCase()
        );
        if (dup) return { ok: false, error: `Drone ID "${patch.droneId}" already exists.` };
      }
      commit((curr) => {
        const target = curr.drones.find((d) => d.id === id);
        if (!target) return curr;
        return {
          ...curr,
          drones: curr.drones.map((d) =>
            d.id === id ? { ...d, ...patch, updatedAt: nowStamp() } : d
          ),
          auditLog: appendAudit(curr, {
            branchId: target.branchId,
            entityType: 'DroneAsset',
            entityId: target.id,
            entityRef: target.refCode,
            action: 'UPDATE',
            summary: auditSummary ?? `Updated asset ${target.droneId} (${target.refCode}).`,
          }),
        };
      });
      get().pushToast({ title: 'Asset updated', variant: 'success' });
      return { ok: true };
    },

    transitionDroneStatus: (id, status, note) => {
      const target = get().db.drones.find((d) => d.id === id);
      if (!target) return { ok: false, error: 'Asset not found.' };
      commit((db) => ({
        ...db,
        drones: db.drones.map((d) =>
          d.id === id
            ? { ...d, status, lastServiceNote: note ?? d.lastServiceNote, updatedAt: nowStamp() }
            : d
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'DroneAsset',
          entityId: target.id,
          entityRef: target.refCode,
          action: 'STATUS_CHANGE',
          summary: `Asset ${target.droneId} status changed to ${status}${note ? ` — ${note}` : ''}.`,
        }),
      }));
      get().pushToast({ title: `${target.droneId} marked ${status}`, variant: 'info' });
      return { ok: true };
    },

    archiveDrone: (id, archived) => {
      const target = get().db.drones.find((d) => d.id === id);
      if (!target) return { ok: false, error: 'Asset not found.' };
      if (archived) {
        const hasActiveSchedule = get().db.assignments.some(
          (a) =>
            !a.archived &&
            a.droneAssetId === id &&
            (a.status === 'Scheduled' || a.status === 'Confirmed')
        );
        if (hasActiveSchedule) {
          return {
            ok: false,
            error: 'Cannot archive asset with active Scheduled/Confirmed assignments.',
          };
        }
      }
      commit((db) => ({
        ...db,
        drones: db.drones.map((d) =>
          d.id === id ? { ...d, archived, status: archived ? 'Archived' : 'Available', updatedAt: nowStamp() } : d
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'DroneAsset',
          entityId: target.id,
          entityRef: target.refCode,
          action: archived ? 'ARCHIVE' : 'RESTORE',
          summary: `${archived ? 'Archived' : 'Restored'} asset ${target.droneId}.`,
        }),
      }));
      return { ok: true };
    },

    addPilot: (input) => {
      const db = get().db;
      const refCode = generateNextRef('PLT', db.pilots.map((p) => p.refCode));
      const record: PilotRecord = {
        ...input,
        id: safeId('pil'),
        refCode,
        createdAt: nowStamp(),
        updatedAt: nowStamp(),
        archived: false,
      };
      commit((curr) => ({
        ...curr,
        pilots: [record, ...curr.pilots],
        auditLog: appendAudit(curr, {
          branchId: record.branchId,
          entityType: 'Pilot',
          entityId: record.id,
          entityRef: record.refCode,
          action: 'CREATE',
          summary: `Added pilot alias ${record.pilotAlias} (${record.refCode}).`,
        }),
      }));
      get().pushToast({ title: `Pilot ${record.pilotAlias} added`, variant: 'success' });
      return { ok: true, data: record };
    },

    updatePilot: (id, patch) => {
      commit((db) => {
        const target = db.pilots.find((p) => p.id === id);
        if (!target) return db;
        return {
          ...db,
          pilots: db.pilots.map((p) =>
            p.id === id ? { ...p, ...patch, updatedAt: nowStamp() } : p
          ),
          auditLog: appendAudit(db, {
            branchId: target.branchId,
            entityType: 'Pilot',
            entityId: target.id,
            entityRef: target.refCode,
            action: 'UPDATE',
            summary: `Updated pilot record ${target.pilotAlias} (${target.refCode}).`,
          }),
        };
      });
      get().pushToast({ title: 'Pilot updated', variant: 'success' });
      return { ok: true };
    },

    transitionPilotStatus: (id, status) => {
      const target = get().db.pilots.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Pilot not found.' };
      commit((db) => ({
        ...db,
        pilots: db.pilots.map((p) => (p.id === id ? { ...p, status, updatedAt: nowStamp() } : p)),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'Pilot',
          entityId: target.id,
          entityRef: target.refCode,
          action: 'STATUS_CHANGE',
          summary: `Pilot ${target.pilotAlias} status changed to ${status}.`,
        }),
      }));
      return { ok: true };
    },

    archivePilot: (id, archived) => {
      const target = get().db.pilots.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Pilot not found.' };
      commit((db) => ({
        ...db,
        pilots: db.pilots.map((p) =>
          p.id === id ? { ...p, archived, status: archived ? 'Archived' : 'Available', updatedAt: nowStamp() } : p
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'Pilot',
          entityId: target.id,
          entityRef: target.refCode,
          action: archived ? 'ARCHIVE' : 'RESTORE',
          summary: `${archived ? 'Archived' : 'Restored'} pilot ${target.pilotAlias}.`,
        }),
      }));
      return { ok: true };
    },

    // 03. Schedule & Assignments
    addAssignment: (input, allowOverlap = false) => {
      const db = get().db;
      const drone = db.drones.find((d) => d.id === input.droneAssetId);
      if (drone && drone.status === 'On Hold') {
        return {
          ok: false,
          error: `Asset ${drone.droneId} is currently On Hold and cannot be scheduled until cleared in Equipment Review.`,
        };
      }
      if (!allowOverlap) {
        const conflicts = detectScheduleConflicts(input, db.assignments);
        if (conflicts.length > 0) {
          const desc = conflicts
            .map((c) => `${c.resourceType} overlaps ${c.refCode}`)
            .join('; ');
          return { ok: false, error: `Resource overlap detected: ${desc}.` };
        }
      }
      const refCode = generateNextRef(
        db.settings.assignmentPrefix,
        db.assignments.map((a) => a.refCode)
      );
      const record: ScheduleAssignment = {
        ...input,
        id: safeId('asg'),
        refCode,
        createdAt: nowStamp(),
        updatedAt: nowStamp(),
        archived: false,
      };
      commit((curr) => ({
        ...curr,
        assignments: [record, ...curr.assignments],
        projects: curr.projects.map((p) =>
          p.id === record.projectId && (p.status === 'Approved' || p.status === 'Draft')
            ? { ...p, status: 'Scheduled', updatedAt: nowStamp() }
            : p
        ),
        pilots: curr.pilots.map((pil) =>
          pil.id === record.pilotId && pil.status === 'Available'
            ? { ...pil, status: 'Assigned', updatedAt: nowStamp() }
            : pil
        ),
        drones: curr.drones.map((drn) =>
          drn.id === record.droneAssetId && drn.status === 'Available'
            ? { ...drn, status: 'Assigned', assignedPilotId: record.pilotId, updatedAt: nowStamp() }
            : drn
        ),
        auditLog: appendAudit(curr, {
          branchId: record.branchId,
          entityType: 'Assignment',
          entityId: record.id,
          entityRef: record.refCode,
          action: 'CREATE',
          summary: `Scheduled ${record.refCode} (Pilot & Drone assigned to project).`,
        }),
      }));
      get().pushToast({ title: `Assignment ${refCode} created`, variant: 'success' });
      return { ok: true, data: record };
    },

    updateAssignment: (id, patch, allowOverlap = false) => {
      const db = get().db;
      const target = db.assignments.find((a) => a.id === id);
      if (!target) return { ok: false, error: 'Assignment not found.' };
      const merged = { ...target, ...patch };
      if (!allowOverlap) {
        const conflicts = detectScheduleConflicts(merged, db.assignments);
        if (conflicts.length > 0) {
          const desc = conflicts
            .map((c) => `${c.resourceType} overlaps ${c.refCode}`)
            .join('; ');
          return { ok: false, error: `Resource overlap detected: ${desc}.` };
        }
      }
      commit((curr) => ({
        ...curr,
        assignments: curr.assignments.map((a) =>
          a.id === id ? { ...a, ...patch, updatedAt: nowStamp() } : a
        ),
        auditLog: appendAudit(curr, {
          branchId: target.branchId,
          entityType: 'Assignment',
          entityId: target.id,
          entityRef: target.refCode,
          action: 'UPDATE',
          summary: `Updated schedule assignment ${target.refCode}.`,
        }),
      }));
      get().pushToast({ title: `Assignment ${target.refCode} updated`, variant: 'success' });
      return { ok: true };
    },

    transitionAssignmentStatus: (id, status, reason) => {
      const target = get().db.assignments.find((a) => a.id === id);
      if (!target) return { ok: false, error: 'Assignment not found.' };
      commit((db) => ({
        ...db,
        assignments: db.assignments.map((a) =>
          a.id === id ? { ...a, status, updatedAt: nowStamp() } : a
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'Assignment',
          entityId: target.id,
          entityRef: target.refCode,
          action: 'STATUS_CHANGE',
          summary: `Assignment ${target.refCode} changed to ${status}${reason ? ` — ${reason}` : ''}.`,
        }),
      }));
      get().pushToast({ title: `${target.refCode} marked ${status}`, variant: 'info' });
      return { ok: true };
    },

    archiveAssignment: (id, archived) => {
      const target = get().db.assignments.find((a) => a.id === id);
      if (!target) return { ok: false, error: 'Assignment not found.' };
      commit((db) => ({
        ...db,
        assignments: db.assignments.map((a) =>
          a.id === id ? { ...a, archived, status: archived ? 'Archived' : 'Draft', updatedAt: nowStamp() } : a
        ),
      }));
      return { ok: true };
    },

    // 04. Flight Logs
    addFlightLog: (input) => {
      const db = get().db;
      const refCode = generateNextRef(
        db.settings.flightLogPrefix,
        db.flightLogs.map((l) => l.refCode)
      );
      const record: FlightLogRecord = {
        ...input,
        id: safeId('flg'),
        refCode,
        createdAt: nowStamp(),
        updatedAt: nowStamp(),
        archived: false,
      };
      commit((curr) => ({
        ...curr,
        flightLogs: [record, ...curr.flightLogs],
        auditLog: appendAudit(curr, {
          branchId: record.branchId,
          entityType: 'FlightLog',
          entityId: record.id,
          entityRef: record.refCode,
          action: 'CREATE',
          summary: `Logged fictional entry ${record.refCode} (${record.durationMinutes} min).`,
        }),
      }));
      get().pushToast({ title: `Flight log ${refCode} recorded`, variant: 'success' });
      return { ok: true, data: record };
    },

    updateFlightLog: (id, patch) => {
      commit((db) => {
        const target = db.flightLogs.find((l) => l.id === id);
        if (!target) return db;
        return {
          ...db,
          flightLogs: db.flightLogs.map((l) =>
            l.id === id ? { ...l, ...patch, updatedAt: nowStamp() } : l
          ),
          auditLog: appendAudit(db, {
            branchId: target.branchId,
            entityType: 'FlightLog',
            entityId: target.id,
            entityRef: target.refCode,
            action: 'UPDATE',
            summary: `Updated fictional flight log ${target.refCode}.`,
          }),
        };
      });
      get().pushToast({ title: 'Flight log updated', variant: 'success' });
      return { ok: true };
    },

    reviewFlightLog: (id, reviewStatus, reviewerName) => {
      const target = get().db.flightLogs.find((l) => l.id === id);
      if (!target) return { ok: false, error: 'Flight log not found.' };
      commit((db) => ({
        ...db,
        flightLogs: db.flightLogs.map((l) =>
          l.id === id
            ? {
                ...l,
                reviewStatus,
                reviewerName: reviewerName ?? db.session.actorName,
                updatedAt: nowStamp(),
              }
            : l
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'FlightLog',
          entityId: target.id,
          entityRef: target.refCode,
          action: 'REVIEW',
          summary: `Flight log ${target.refCode} marked ${reviewStatus}.`,
        }),
      }));
      get().pushToast({ title: `${target.refCode} marked ${reviewStatus}`, variant: 'success' });
      return { ok: true };
    },

    archiveFlightLog: (id, archived) => {
      commit((db) => ({
        ...db,
        flightLogs: db.flightLogs.map((l) =>
          l.id === id ? { ...l, archived, reviewStatus: archived ? 'Archived' : 'Pending Review', updatedAt: nowStamp() } : l
        ),
      }));
      return { ok: true };
    },

    // 05. Reviews & Equipment Holds
    addReview: (input) => {
      const db = get().db;
      const refCode = generateNextRef(
        db.settings.reviewPrefix,
        db.reviews.map((r) => r.refCode)
      );
      const record: EquipmentReviewRecord = {
        ...input,
        id: safeId('rev'),
        refCode,
        createdAt: nowStamp(),
        updatedAt: nowStamp(),
        archived: false,
      };
      commit((curr) => ({
        ...curr,
        reviews: [record, ...curr.reviews],
        drones:
          record.placeAssetOnHold && record.droneAssetId
            ? curr.drones.map((d) =>
                d.id === record.droneAssetId
                  ? {
                      ...d,
                      status: 'On Hold',
                      lastServiceNote: `Held by ${record.refCode}: ${record.inspectionObservation}`,
                      updatedAt: nowStamp(),
                    }
                  : d
              )
            : curr.drones,
        auditLog: appendAudit(curr, {
          branchId: record.branchId,
          entityType: 'Review',
          entityId: record.id,
          entityRef: record.refCode,
          action: record.placeAssetOnHold ? 'ASSET_HOLD' : 'CREATE',
          summary: `Created review ${record.refCode} (${record.reviewStatus}).`,
        }),
      }));
      get().pushToast({
        title: record.placeAssetOnHold
          ? `Review ${refCode} created & asset placed On Hold`
          : `Review ${refCode} created`,
        variant: record.placeAssetOnHold ? 'warning' : 'success',
      });
      return { ok: true, data: record };
    },

    updateReview: (id, patch) => {
      commit((db) => ({
        ...db,
        reviews: db.reviews.map((r) =>
          r.id === id ? { ...r, ...patch, updatedAt: nowStamp() } : r
        ),
      }));
      return { ok: true };
    },

    decideReview: (id, reviewStatus, recordedDisposition, placeAssetOnHold) => {
      const target = get().db.reviews.find((r) => r.id === id);
      if (!target) return { ok: false, error: 'Review record not found.' };
      commit((db) => ({
        ...db,
        reviews: db.reviews.map((r) =>
          r.id === id
            ? { ...r, reviewStatus, recordedDisposition, placeAssetOnHold, updatedAt: nowStamp() }
            : r
        ),
        drones: target.droneAssetId
          ? db.drones.map((d) => {
              if (d.id !== target.droneAssetId) return d;
              if (placeAssetOnHold || reviewStatus === 'Asset Hold') {
                return {
                  ...d,
                  status: 'On Hold',
                  lastServiceNote: `Held via ${target.refCode} (${recordedDisposition}).`,
                  updatedAt: nowStamp(),
                };
              }
              if (reviewStatus === 'Approved' && d.status === 'On Hold') {
                return {
                  ...d,
                  status: 'Available',
                  lastServiceNote: `Released via ${target.refCode} (${recordedDisposition}).`,
                  updatedAt: nowStamp(),
                };
              }
              return d;
            })
          : db.drones,
        projects:
          target.projectId && reviewStatus === 'Approved'
            ? db.projects.map((p) =>
                p.id === target.projectId && p.status === 'In Review'
                  ? { ...p, status: 'Completed', updatedAt: nowStamp() }
                  : p
              )
            : db.projects,
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'Review',
          entityId: target.id,
          entityRef: target.refCode,
          action: placeAssetOnHold ? 'ASSET_HOLD' : 'DECISION',
          summary: `${target.refCode} decided: ${reviewStatus} (${recordedDisposition}).`,
        }),
      }));
      get().pushToast({ title: `${target.refCode} updated to ${reviewStatus}`, variant: 'success' });
      return { ok: true };
    },

    archiveReview: (id, archived) => {
      commit((db) => ({
        ...db,
        reviews: db.reviews.map((r) => (r.id === id ? { ...r, archived, updatedAt: nowStamp() } : r)),
      }));
      return { ok: true };
    },

    // 06. Billing & Invoices
    addInvoice: (input) => {
      const db = get().db;
      const project = db.projects.find((p) => p.id === input.projectId);
      if (!project) return { ok: false, error: 'Linked project not found.' };
      if (!input.lineItems.length) return { ok: false, error: 'At least one line item is required.' };
      const refCode = generateNextRef(
        db.settings.invoicePrefix,
        db.invoices.map((i) => i.refCode)
      );
      const calc = calculateInvoiceTotals(
        input.lineItems,
        input.taxRatePercent,
        input.extraCharges,
        input.depositApplied,
        0
      );
      const recordedHours = getRecordedHoursForProject(db.flightLogs, project.id);
      const inv: BillingInvoice = {
        id: safeId('inv'),
        refCode,
        branchId: input.branchId,
        projectId: project.id,
        clientAlias: project.clientAlias,
        billingPeriod: input.billingPeriod,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        lineItems: input.lineItems,
        recordedHours,
        taxLabel: input.taxLabel,
        taxRatePercent: input.taxRatePercent,
        extraCharges: roundCurrency(input.extraCharges),
        depositApplied: roundCurrency(input.depositApplied),
        subtotal: calc.subtotal,
        discountTotal: calc.discountTotal,
        taxAmount: calc.taxAmount,
        grandTotal: calc.grandTotal,
        paidAmount: 0,
        balanceDue: calc.balanceDue,
        payments: [],
        deliveryStatus: 'Pending',
        status: input.status ?? 'Draft',
        gstinPlaceholder: db.settings.gstinDemoPlaceholder,
        notes: input.notes,
        createdAt: nowStamp(),
        updatedAt: nowStamp(),
        archived: false,
      };
      commit((curr) => ({
        ...curr,
        invoices: [inv, ...curr.invoices],
        auditLog: appendAudit(curr, {
          branchId: inv.branchId,
          entityType: 'Invoice',
          entityId: inv.id,
          entityRef: inv.refCode,
          action: 'CREATE',
          summary: `Created demo invoice ${inv.refCode} for ${inv.clientAlias} (₹${inv.grandTotal.toFixed(2)}).`,
        }),
      }));
      get().pushToast({ title: `Invoice ${refCode} created`, variant: 'success' });
      return { ok: true, data: inv };
    },

    updateInvoice: (id, patch) => {
      commit((db) => {
        const target = db.invoices.find((i) => i.id === id);
        if (!target) return db;
        const merged = { ...target, ...patch };
        const paidAmount = merged.payments.reduce((s, p) => s + p.amount, 0);
        const calc = calculateInvoiceTotals(
          merged.lineItems,
          merged.taxRatePercent,
          merged.extraCharges,
          merged.depositApplied,
          paidAmount
        );
        return {
          ...db,
          invoices: db.invoices.map((i) =>
            i.id === id
              ? {
                  ...merged,
                  subtotal: calc.subtotal,
                  discountTotal: calc.discountTotal,
                  taxAmount: calc.taxAmount,
                  grandTotal: calc.grandTotal,
                  paidAmount,
                  balanceDue: calc.balanceDue,
                  updatedAt: nowStamp(),
                }
              : i
          ),
        };
      });
      return { ok: true };
    },

    postInvoice: (id) => {
      const target = get().db.invoices.find((i) => i.id === id);
      if (!target) return { ok: false, error: 'Invoice not found.' };
      if (target.status !== 'Draft') {
        return { ok: false, error: 'Only Draft invoices can be posted.' };
      }
      commit((db) => ({
        ...db,
        invoices: db.invoices.map((i) =>
          i.id === id ? { ...i, status: 'Posted', deliveryStatus: 'Shared (Demo)', updatedAt: nowStamp() } : i
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'Invoice',
          entityId: target.id,
          entityRef: target.refCode,
          action: 'POST',
          summary: `Posted demo invoice ${target.refCode}.`,
        }),
      }));
      get().pushToast({ title: `${target.refCode} posted`, variant: 'success' });
      return { ok: true };
    },

    voidInvoice: (id, reason) => {
      const target = get().db.invoices.find((i) => i.id === id);
      if (!target) return { ok: false, error: 'Invoice not found.' };
      commit((db) => ({
        ...db,
        invoices: db.invoices.map((i) =>
          i.id === id
            ? {
                ...i,
                status: 'Void',
                notes: `${i.notes ? i.notes + ' | ' : ''}VOID: ${reason}`,
                updatedAt: nowStamp(),
              }
            : i
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'Invoice',
          entityId: target.id,
          entityRef: target.refCode,
          action: 'VOID',
          summary: `Voided demo invoice ${target.refCode} — ${reason}.`,
        }),
      }));
      get().pushToast({ title: `${target.refCode} voided`, variant: 'warning' });
      return { ok: true };
    },

    recordPayment: (id, payment) => {
      const target = get().db.invoices.find((i) => i.id === id);
      if (!target) return { ok: false, error: 'Invoice not found.' };
      if (target.status === 'Void' || target.status === 'Archived') {
        return { ok: false, error: 'Cannot record payment against a Void/Archived invoice.' };
      }
      if (payment.amount <= 0) {
        return { ok: false, error: 'Payment amount must be positive.' };
      }
      if (roundCurrency(payment.amount) > roundCurrency(target.balanceDue + 0.01)) {
        return { ok: false, error: 'Payment exceeds outstanding balance due.' };
      }
      const entry: PaymentEntry = { ...payment, id: safeId('pay'), amount: roundCurrency(payment.amount) };
      const newPayments = [...target.payments, entry];
      const paidAmount = roundCurrency(newPayments.reduce((s, p) => s + p.amount, 0));
      const calc = calculateInvoiceTotals(
        target.lineItems,
        target.taxRatePercent,
        target.extraCharges,
        target.depositApplied,
        paidAmount
      );
      const nextStatus: InvoiceStatus = calc.balanceDue <= 0.01 ? 'Paid' : 'Partially Paid';

      commit((db) => ({
        ...db,
        invoices: db.invoices.map((i) =>
          i.id === id
            ? {
                ...i,
                payments: newPayments,
                paidAmount,
                balanceDue: calc.balanceDue,
                status: nextStatus,
                deliveryStatus: nextStatus === 'Paid' ? 'Delivered' : i.deliveryStatus,
                updatedAt: nowStamp(),
              }
            : i
        ),
        auditLog: appendAudit(db, {
          branchId: target.branchId,
          entityType: 'Invoice',
          entityId: target.id,
          entityRef: target.refCode,
          action: 'PAYMENT',
          summary: `Recorded demo payment ₹${entry.amount.toFixed(2)} on ${target.refCode} (${nextStatus}).`,
        }),
      }));
      get().pushToast({ title: `Payment recorded on ${target.refCode}`, variant: 'success' });
      return { ok: true };
    },

    archiveInvoice: (id, archived) => {
      commit((db) => ({
        ...db,
        invoices: db.invoices.map((i) => (i.id === id ? { ...i, archived, updatedAt: nowStamp() } : i)),
      }));
      return { ok: true };
    },

    // Communications
    addCommunication: (input) => {
      const db = get().db;
      const refCode = generateNextRef('MSG', db.communications.map((c) => c.refCode));
      const draft: CommunicationDraft = {
        ...input,
        id: safeId('com'),
        refCode,
        channelLabel: 'WhatsApp notification demo',
        createdAt: nowStamp(),
        updatedAt: nowStamp(),
      };
      commit((curr) => ({
        ...curr,
        communications: [draft, ...curr.communications],
        auditLog: appendAudit(curr, {
          branchId: draft.branchId,
          entityType: 'Communication',
          entityId: draft.id,
          entityRef: draft.refCode,
          action: draft.status === 'Simulated Sent (Local)' ? 'SIMULATED_SEND' : 'DRAFT',
          summary: `Saved ${draft.channelLabel} ${draft.refCode} for ${draft.recipientAlias}.`,
        }),
      }));
      get().pushToast({ title: `Draft ${refCode} saved (local only)`, variant: 'success' });
      return { ok: true, data: draft };
    },

    updateCommunication: (id, patch) => {
      commit((db) => ({
        ...db,
        communications: db.communications.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: nowStamp() } : c
        ),
      }));
      return { ok: true };
    },

    restoreFromJson: (jsonText) => {
      try {
        const parsed = JSON.parse(jsonText);
        const result = validateBackupPayload(parsed);
        if (!result.valid || !result.data) {
          return { ok: false, error: result.error ?? 'Backup validation failed.' };
        }
        applyThemeClass(result.data.settings.theme);
        repository.save(result.data);
        set({ db: result.data });
        get().pushToast({ title: 'Backup restored successfully', variant: 'success' });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: `Invalid JSON file: ${err instanceof Error ? err.message : 'parse error'}` };
      }
    },

    resetDemoData: () => {
      const fresh = repository.reset();
      applyThemeClass(fresh.settings.theme);
      set({ db: fresh });
      get().pushToast({ title: 'Demo data reset to defaults', variant: 'info' });
    },
  };
});

export function getTodayISO(): string {
  return todayISO();
}
