import { z } from 'zod';
import { AppDatabase } from '../types/domain';

export const projectSchema = z
  .object({
    branchId: z.string().min(1, 'Branch is required'),
    clientAlias: z.string().trim().min(2, 'Client alias must be at least 2 characters'),
    projectTypeLabel: z.string().min(1, 'Project type is required'),
    siteLabel: z.string().trim().min(2, 'Site label is required'),
    startDate: z.string().min(10, 'Start date is required'),
    endDate: z.string().min(10, 'End date is required'),
    scopeNote: z.string().trim().min(5, 'Scope note is required'),
    agreedDeliverable: z.string().trim().min(3, 'Agreed deliverable is required'),
    quotedPrice: z.number().min(0, 'Price must be non-negative').max(50000000, 'Price exceeds demo bound'),
    coordinatorName: z.string().trim().min(2, 'Coordinator name is required'),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export const droneAssetSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  droneId: z.string().trim().min(3, 'Drone ID is required'),
  modelLabel: z.string().trim().min(2, 'Model label is required'),
  serialPlaceholder: z.string().trim().min(3, 'Serial placeholder is required'),
  accessoryList: z.string().trim().min(2, 'Accessory list is required'),
  maintenanceDueDate: z.string().min(10, 'Maintenance due date is required'),
  categoryLabel: z.string().trim().min(2, 'Category is required'),
  custodianName: z.string().trim().min(2, 'Custodian name is required'),
});

export const pilotSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  pilotAlias: z.string().trim().min(2, 'Pilot alias is required'),
  qualificationLabel: z.string().trim().min(2, 'Qualification label is required'),
  contactPlaceholder: z.string().trim().min(4, 'Placeholder contact is required'),
});

export const assignmentSchema = z
  .object({
    branchId: z.string().min(1, 'Branch is required'),
    projectId: z.string().min(1, 'Project is required'),
    pilotId: z.string().min(1, 'Pilot is required'),
    droneAssetId: z.string().min(1, 'Drone asset is required'),
    startWindow: z.string().min(16, 'Start time window is required'),
    endWindow: z.string().min(16, 'End time window is required'),
    assigneeName: z.string().trim().min(2, 'Assignee is required'),
  })
  .refine((d) => new Date(d.endWindow).getTime() > new Date(d.startWindow).getTime(), {
    message: 'End window must be after start window',
    path: ['endWindow'],
  });

export const flightLogSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  projectId: z.string().min(1, 'Project is required'),
  droneAssetId: z.string().min(1, 'Asset is required'),
  pilotId: z.string().min(1, 'Pilot is required'),
  fictionalDate: z.string().min(10, 'Fictional date is required'),
  durationMinutes: z
    .number()
    .min(1, 'Duration must be at least 1 minute')
    .max(720, 'Duration cannot exceed 720 minutes (12 hrs) per entry'),
  eventNote: z.string().trim().min(4, 'Event note is required'),
  reviewerName: z.string().trim().min(2, 'Reviewer name is required'),
});

export const reviewSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  targetType: z.enum(['Project', 'Asset', 'Both']),
  localEvidenceMetadata: z.string().trim().min(3, 'Evidence metadata is required'),
  inspectionObservation: z.string().trim().min(4, 'Inspection observation is required'),
  maintenanceRequest: z.string().trim().min(2, 'Maintenance request or N/A is required'),
  reviewerName: z.string().trim().min(2, 'Reviewer is required'),
});

export function validateBackupPayload(raw: unknown): { valid: boolean; error?: string; data?: AppDatabase } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Invalid JSON backup structure.' };
  }
  const db = raw as Partial<AppDatabase>;
  const requiredArrays: Array<keyof AppDatabase> = [
    'branches',
    'projects',
    'drones',
    'pilots',
    'assignments',
    'flightLogs',
    'reviews',
    'invoices',
    'communications',
    'auditLog',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(db[key])) {
      return { valid: false, error: `Missing or invalid collection: "${String(key)}".` };
    }
  }
  if (!db.settings || typeof db.settings !== 'object') {
    return { valid: false, error: 'Missing settings object.' };
  }
  if (typeof db.schemaVersion !== 'number') {
    return { valid: false, error: 'Missing numeric schemaVersion.' };
  }

  // Relationship integrity checks
  const branchIds = new Set(db.branches!.map((b) => b.id));
  const projectIds = new Set(db.projects!.map((p) => p.id));
  const droneIds = new Set(db.drones!.map((d) => d.id));
  const pilotIds = new Set(db.pilots!.map((p) => p.id));

  for (const p of db.projects!) {
    if (!branchIds.has(p.branchId)) {
      return { valid: false, error: `Project ${p.refCode} references missing branchId ${p.branchId}.` };
    }
  }
  for (const a of db.assignments!) {
    if (!projectIds.has(a.projectId)) {
      return { valid: false, error: `Assignment ${a.refCode} references missing projectId.` };
    }
    if (!droneIds.has(a.droneAssetId)) {
      return { valid: false, error: `Assignment ${a.refCode} references missing droneAssetId.` };
    }
    if (!pilotIds.has(a.pilotId)) {
      return { valid: false, error: `Assignment ${a.refCode} references missing pilotId.` };
    }
  }
  for (const l of db.flightLogs!) {
    if (!projectIds.has(l.projectId) || !droneIds.has(l.droneAssetId) || !pilotIds.has(l.pilotId)) {
      return { valid: false, error: `Flight log ${l.refCode} contains broken linked reference IDs.` };
    }
  }
  for (const inv of db.invoices!) {
    if (!projectIds.has(inv.projectId)) {
      return { valid: false, error: `Invoice ${inv.refCode} references missing projectId.` };
    }
  }

  return { valid: true, data: db as AppDatabase };
}
