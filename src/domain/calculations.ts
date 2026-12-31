import {
  AppDatabase,
  BillingInvoice,
  DroneAsset,
  FlightLogRecord,
  InvoiceLineItem,
  ScheduleAssignment,
} from '../types/domain';

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number, symbol = '₹'): string {
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roundCurrency(amount || 0));
  return `${symbol}${formatted}`;
}

export function formatDate(dateStr: string, fmt: 'YYYY-MM-DD' | 'DD/MM/YYYY' = 'DD/MM/YYYY'): string {
  if (!dateStr) return '—';
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  if (fmt === 'DD/MM/YYYY') {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return clean;
}

export function formatDateTimeWindow(start: string, end: string): string {
  if (!start || !end) return '—';
  const [sDate, sTime = ''] = start.split('T');
  const [eDate, eTime = ''] = end.split('T');
  if (sDate === eDate) {
    return `${formatDate(sDate)} ${sTime.slice(0, 5)}–${eTime.slice(0, 5)}`;
  }
  return `${formatDate(sDate)} ${sTime.slice(0, 5)} → ${formatDate(eDate)} ${eTime.slice(0, 5)}`;
}

export function minutesToHours(minutes: number): number {
  return roundCurrency((minutes || 0) / 60);
}

export function calculateInvoiceTotals(
  lineItems: InvoiceLineItem[],
  taxRatePercent: number,
  extraCharges = 0,
  depositApplied = 0,
  paidAmount = 0
): {
  subtotal: number;
  discountTotal: number;
  taxableAmount: number;
  taxAmount: number;
  grandTotal: number;
  balanceDue: number;
} {
  let subtotal = 0;
  let discountTotal = 0;
  for (const item of lineItems) {
    const lineGross = Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.rate) || 0);
    const discPct = Math.min(100, Math.max(0, Number(item.discountPercent) || 0));
    const lineDiscount = lineGross * (discPct / 100);
    subtotal += lineGross;
    discountTotal += lineDiscount;
  }
  subtotal = roundCurrency(subtotal);
  discountTotal = roundCurrency(discountTotal);
  const safeExtra = roundCurrency(Math.max(0, Number(extraCharges) || 0));
  const taxableAmount = roundCurrency(Math.max(0, subtotal - discountTotal + safeExtra));
  const taxRate = Math.min(100, Math.max(0, Number(taxRatePercent) || 0));
  const taxAmount = roundCurrency(taxableAmount * (taxRate / 100));
  const grandTotal = roundCurrency(taxableAmount + taxAmount);
  const safeDeposit = roundCurrency(Math.max(0, Number(depositApplied) || 0));
  const safePaid = roundCurrency(Math.max(0, Number(paidAmount) || 0));
  const balanceDue = roundCurrency(Math.max(0, grandTotal - safeDeposit - safePaid));

  return {
    subtotal,
    discountTotal,
    taxableAmount,
    taxAmount,
    grandTotal,
    balanceDue,
  };
}

export interface ResourceConflict {
  assignmentId: string;
  refCode: string;
  resourceType: 'Pilot' | 'Drone Asset';
  startWindow: string;
  endWindow: string;
}

export function windowsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const aS = new Date(aStart).getTime();
  const aE = new Date(aEnd).getTime();
  const bS = new Date(bStart).getTime();
  const bE = new Date(bEnd).getTime();
  if ([aS, aE, bS, bE].some((v) => Number.isNaN(v))) return false;
  return aS < bE && bS < aE;
}

export function detectScheduleConflicts(
  candidate: {
    id?: string;
    pilotId: string;
    droneAssetId: string;
    startWindow: string;
    endWindow: string;
  },
  existingAssignments: ScheduleAssignment[]
): ResourceConflict[] {
  const conflicts: ResourceConflict[] = [];
  for (const a of existingAssignments) {
    if (a.archived || a.status === 'Cancelled' || a.status === 'Archived') continue;
    if (candidate.id && a.id === candidate.id) continue;
    if (!windowsOverlap(candidate.startWindow, candidate.endWindow, a.startWindow, a.endWindow)) {
      continue;
    }
    if (a.pilotId === candidate.pilotId) {
      conflicts.push({
        assignmentId: a.id,
        refCode: a.refCode,
        resourceType: 'Pilot',
        startWindow: a.startWindow,
        endWindow: a.endWindow,
      });
    }
    if (a.droneAssetId === candidate.droneAssetId) {
      conflicts.push({
        assignmentId: a.id,
        refCode: a.refCode,
        resourceType: 'Drone Asset',
        startWindow: a.startWindow,
        endWindow: a.endWindow,
      });
    }
  }
  return conflicts;
}

export function isMaintenanceDueOrOverdue(drone: DroneAsset, referenceDateISO = todayISO()): boolean {
  if (drone.archived || drone.status === 'Retired' || drone.status === 'Archived') return false;
  if (drone.status === 'Maintenance Due') return true;
  if (!drone.maintenanceDueDate) return false;
  const due = new Date(drone.maintenanceDueDate + 'T23:59:59').getTime();
  const ref = new Date(referenceDateISO + 'T00:00:00').getTime();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return due <= ref + sevenDaysMs;
}

export function isMaintenanceOverdue(drone: DroneAsset, referenceDateISO = todayISO()): boolean {
  if (drone.archived || drone.status === 'Retired' || drone.status === 'Archived') return false;
  if (!drone.maintenanceDueDate) return false;
  return drone.maintenanceDueDate < referenceDateISO;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function scopeByBranch<T extends { branchId: string }>(
  items: T[],
  branchId: string
): T[] {
  if (!branchId || branchId === 'ALL') return items;
  return items.filter((item) => item.branchId === branchId);
}

export interface DashboardMetrics {
  projectsTotal: number;
  projectsScheduled: number;
  projectsPendingApproval: number;
  pilotsTotal: number;
  pilotsAssigned: number;
  equipmentTotal: number;
  equipmentAvailable: number;
  equipmentHeld: number;
  serviceDueCount: number;
  serviceOverdueCount: number;
  flightLogsCount: number;
  flightLogsPendingReview: number;
  totalFlightHours: number;
  reviewsPending: number;
  revenuePosted: number;
  revenueCollected: number;
  revenueOutstanding: number;
  overdueInvoicesCount: number;
}

export function computeDashboardMetrics(db: AppDatabase, branchId: string): DashboardMetrics {
  const projects = scopeByBranch(db.projects, branchId).filter((p) => !p.archived);
  const pilots = scopeByBranch(db.pilots, branchId).filter((p) => !p.archived);
  const drones = scopeByBranch(db.drones, branchId).filter((d) => !d.archived && d.status !== 'Retired');
  const assignments = scopeByBranch(db.assignments, branchId).filter(
    (a) => !a.archived && a.status !== 'Cancelled'
  );
  const flightLogs = scopeByBranch(db.flightLogs, branchId).filter((l) => !l.archived);
  const reviews = scopeByBranch(db.reviews, branchId).filter((r) => !r.archived);
  const invoices = scopeByBranch(db.invoices, branchId).filter(
    (i) => !i.archived && i.status !== 'Void'
  );

  const today = todayISO();
  const activeAssignedPilotIds = new Set(
    assignments
      .filter((a) => a.status === 'Scheduled' || a.status === 'Confirmed')
      .map((a) => a.pilotId)
  );
  pilots.forEach((p) => {
    if (p.status === 'Assigned') activeAssignedPilotIds.add(p.id);
  });

  const postedOrPaidInvoices = invoices.filter((i) => i.status !== 'Draft');
  const revenuePosted = roundCurrency(
    postedOrPaidInvoices.reduce((sum, i) => sum + i.grandTotal, 0)
  );
  const revenueCollected = roundCurrency(
    postedOrPaidInvoices.reduce((sum, i) => sum + i.paidAmount + i.depositApplied, 0)
  );
  const revenueOutstanding = roundCurrency(
    postedOrPaidInvoices.reduce((sum, i) => sum + i.balanceDue, 0)
  );
  const overdueInvoicesCount = postedOrPaidInvoices.filter(
    (i) => i.balanceDue > 0 && i.dueDate < today
  ).length;

  return {
    projectsTotal: projects.length,
    projectsScheduled: projects.filter((p) => p.status === 'Scheduled' || p.status === 'Approved').length,
    projectsPendingApproval: projects.filter((p) => p.status === 'Pending Approval').length,
    pilotsTotal: pilots.length,
    pilotsAssigned: activeAssignedPilotIds.size,
    equipmentTotal: drones.length,
    equipmentAvailable: drones.filter((d) => d.status === 'Available').length,
    equipmentHeld: drones.filter((d) => d.status === 'On Hold').length,
    serviceDueCount: drones.filter((d) => isMaintenanceDueOrOverdue(d, today)).length,
    serviceOverdueCount: drones.filter((d) => isMaintenanceOverdue(d, today)).length,
    flightLogsCount: flightLogs.length,
    flightLogsPendingReview: flightLogs.filter((l) => l.reviewStatus === 'Pending Review').length,
    totalFlightHours: minutesToHours(flightLogs.reduce((sum, l) => sum + l.durationMinutes, 0)),
    reviewsPending: reviews.filter((r) => r.reviewStatus === 'Pending' || r.reviewStatus === 'In Review').length,
    revenuePosted,
    revenueCollected,
    revenueOutstanding,
    overdueInvoicesCount,
  };
}

export function getRecordedHoursForProject(logs: FlightLogRecord[], projectId: string): number {
  const mins = logs
    .filter((l) => !l.archived && l.projectId === projectId)
    .reduce((sum, l) => sum + l.durationMinutes, 0);
  return minutesToHours(mins);
}

export function generateNextRef(prefix: string, existingRefs: string[]): string {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  let maxNum = 1000;
  for (const ref of existingRefs) {
    const match = ref.match(pattern);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${maxNum + 1}`;
}

export function safeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function isInvoiceOverdue(inv: BillingInvoice, today = todayISO()): boolean {
  return (
    !inv.archived &&
    inv.status !== 'Void' &&
    inv.status !== 'Draft' &&
    inv.status !== 'Paid' &&
    inv.balanceDue > 0 &&
    inv.dueDate < today
  );
}
