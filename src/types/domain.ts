export type RoleId =
  | 'super_admin'
  | 'business_admin'
  | 'project_coordinator'
  | 'pilot_demo'
  | 'equipment_custodian'
  | 'review_user'
  | 'billing'
  | 'employee';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'approve'
  | 'review'
  | 'archive'
  | 'export'
  | 'configure';

export type ModuleKey =
  | 'dashboard'
  | 'projects'
  | 'registry'
  | 'schedule'
  | 'flightLogs'
  | 'reviews'
  | 'billing'
  | 'reports'
  | 'assistant'
  | 'communications'
  | 'settings';

export interface BranchRecord {
  id: string;
  code: string;
  name: string;
  regionLabel: string;
  addressLabel: string;
  contactPlaceholder: string;
  active: boolean;
}

export type ProjectStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Scheduled'
  | 'In Review'
  | 'Completed'
  | 'On Hold'
  | 'Cancelled'
  | 'Archived';

export type ProjectTypeLabel =
  | 'Agricultural Survey'
  | 'Solar Farm Inspection'
  | 'Infrastructure Progress'
  | 'Industrial Roof Check'
  | 'Stockpile Volume Demo'
  | 'Media Showcase'
  | 'Asset Documentation';

export interface ProjectRecord {
  id: string;
  refCode: string;
  branchId: string;
  clientAlias: string;
  projectTypeLabel: ProjectTypeLabel;
  siteLabel: string;
  startDate: string;
  endDate: string;
  scopeNote: string;
  agreedDeliverable: string;
  quotedPrice: number;
  status: ProjectStatus;
  coordinatorName: string;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
}

export type AssetStatus = 'Available' | 'Assigned' | 'On Hold' | 'Maintenance Due' | 'Retired' | 'Archived';

export interface DroneAsset {
  id: string;
  refCode: string;
  branchId: string;
  droneId: string;
  modelLabel: string;
  serialPlaceholder: string;
  accessoryList: string;
  maintenanceDueDate: string;
  assignedPilotId: string | null;
  custodianName: string;
  categoryLabel: string;
  status: AssetStatus;
  lastServiceNote: string;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
}

export type PilotStatus = 'Available' | 'Assigned' | 'Unavailable' | 'On Review' | 'Archived';

export interface PilotRecord {
  id: string;
  refCode: string;
  branchId: string;
  pilotAlias: string;
  qualificationLabel: string;
  contactPlaceholder: string;
  status: PilotStatus;
  assignedRoleNote: string;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
}

export type AssignmentStatus =
  | 'Draft'
  | 'Scheduled'
  | 'Confirmed'
  | 'Completed'
  | 'On Hold'
  | 'Cancelled'
  | 'Archived';

export interface ChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface ScheduleAssignment {
  id: string;
  refCode: string;
  branchId: string;
  projectId: string;
  pilotId: string;
  droneAssetId: string;
  startWindow: string; // ISO local datetime YYYY-MM-DDTHH:mm
  endWindow: string;   // ISO local datetime YYYY-MM-DDTHH:mm
  checklist: ChecklistItem[];
  assigneeName: string;
  notes: string;
  status: AssignmentStatus;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
}

export type FlightLogOutcome = 'Completed' | 'Partial' | 'Aborted (Demo)' | 'Weather Delay (Demo)';
export type FlightLogReviewStatus = 'Pending Review' | 'Reviewed' | 'Flagged' | 'Archived';

export interface FlightLogRecord {
  id: string;
  refCode: string;
  branchId: string;
  projectId: string;
  droneAssetId: string;
  pilotId: string;
  assignmentId: string | null;
  fictionalDate: string; // YYYY-MM-DD
  durationMinutes: number;
  eventNote: string;
  recordedOutcome: FlightLogOutcome;
  reviewerName: string;
  reviewStatus: FlightLogReviewStatus;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
}

export type DeliverableReviewStatus = 'Pending' | 'In Review' | 'Approved' | 'Rejected' | 'Asset Hold';
export type ReviewDisposition =
  | 'Cleared for Archive'
  | 'Follow-up Required'
  | 'Asset Held Pending Check'
  | 'Deliverable Accepted'
  | 'Deliverable Returned';

export interface EquipmentReviewRecord {
  id: string;
  refCode: string;
  branchId: string;
  targetType: 'Project' | 'Asset' | 'Both';
  projectId: string | null;
  droneAssetId: string | null;
  localEvidenceMetadata: string;
  reviewStatus: DeliverableReviewStatus;
  maintenanceRequest: string;
  inspectionObservation: string;
  recordedDisposition: ReviewDisposition;
  reviewerName: string;
  placeAssetOnHold: boolean;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
}

export type InvoiceStatus = 'Draft' | 'Posted' | 'Partially Paid' | 'Paid' | 'Void' | 'Archived';

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitLabel: string;
  rate: number;
  discountPercent: number;
}

export interface PaymentEntry {
  id: string;
  date: string;
  amount: number;
  methodLabel: string;
  referenceNote: string;
  recordedBy: string;
}

export interface BillingInvoice {
  id: string;
  refCode: string;
  branchId: string;
  projectId: string;
  clientAlias: string;
  billingPeriod: string; // e.g., "2026-12"
  issueDate: string;
  dueDate: string;
  lineItems: InvoiceLineItem[];
  recordedHours: number;
  taxLabel: string;      // e.g., "GST (Demo)"
  taxRatePercent: number; // configurable, e.g. 18
  extraCharges: number;
  depositApplied: number;
  subtotal: number;
  discountTotal: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  balanceDue: number;
  payments: PaymentEntry[];
  deliveryStatus: 'Pending' | 'Shared (Demo)' | 'Delivered';
  status: InvoiceStatus;
  gstinPlaceholder: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorRole: RoleId;
  actorLabel: string;
  branchId: string;
  entityType: string;
  entityId: string;
  entityRef: string;
  action: string;
  summary: string;
}

export interface CommunicationDraft {
  id: string;
  refCode: string;
  branchId: string;
  channelLabel: 'WhatsApp notification demo';
  recipientAlias: string;
  eventType: 'Booking Confirmation' | 'Schedule Update' | 'Maintenance Reminder' | 'Invoice Notice' | 'Review Follow-up';
  relatedRef: string;
  messageBody: string;
  status: 'Draft' | 'Simulated Sent (Local)' | 'Archived';
  createdAt: string;
  updatedAt: string;
}

export interface NotificationTemplate {
  id: string;
  name: string;
  eventType: CommunicationDraft['eventType'];
  bodyTemplate: string;
}

export interface AppSettings {
  companyName: string;
  productName: string;
  tagline: string;
  websiteUrl: string;
  logoUrl: string;
  gstinDemoPlaceholder: string;
  defaultTaxLabel: string;
  defaultTaxRatePercent: number;
  currencySymbol: string;
  currencyCode: string;
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY';
  workingHoursStart: string;
  workingHoursEnd: string;
  projectPrefix: string;
  assetPrefix: string;
  assignmentPrefix: string;
  flightLogPrefix: string;
  reviewPrefix: string;
  invoicePrefix: string;
  theme: 'light' | 'dark';
  enableDemoWatermarkOnPrint: boolean;
  projectTypes: string[];
  assetCategories: string[];
  qualificationLabels: string[];
  notificationTemplates: NotificationTemplate[];
  invoiceTermsNote: string;
}

export interface SessionState {
  activeRole: RoleId;
  activeBranchId: string; // 'ALL' or branch.id
  actorName: string;
}

export interface AppDatabase {
  schemaVersion: number;
  lastUpdated: string;
  branches: BranchRecord[];
  projects: ProjectRecord[];
  drones: DroneAsset[];
  pilots: PilotRecord[];
  assignments: ScheduleAssignment[];
  flightLogs: FlightLogRecord[];
  reviews: EquipmentReviewRecord[];
  invoices: BillingInvoice[];
  communications: CommunicationDraft[];
  auditLog: AuditLogEntry[];
  settings: AppSettings;
  session: SessionState;
}
