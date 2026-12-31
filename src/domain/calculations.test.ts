import { describe, expect, it } from 'vitest';
import {
  calculateInvoiceTotals,
  computeDashboardMetrics,
  detectScheduleConflicts,
  isMaintenanceDueOrOverdue,
  isMaintenanceOverdue,
  minutesToHours,
  windowsOverlap,
} from './calculations';
import { validateBackupPayload } from './validation';
import { createSeedDatabase } from '../data/seed';
import { ScheduleAssignment } from '../types/domain';

describe('LEO DroneOps domain calculations', () => {
  it('calculates invoice totals with discount, extra charges, tax, deposit, and payments accurately', () => {
    const result = calculateInvoiceTotals(
      [
        {
          id: '1',
          description: 'Solar inspection (demo)',
          quantity: 1,
          unitLabel: 'Project',
          rate: 100000,
          discountPercent: 10,
        },
        {
          id: '2',
          description: 'Extra log hours',
          quantity: 2.5,
          unitLabel: 'Hrs',
          rate: 4000,
          discountPercent: 0,
        },
      ],
      18,
      2000,
      10000,
      25000
    );

    expect(result.subtotal).toBe(110000);
    expect(result.discountTotal).toBe(10000);
    expect(result.taxableAmount).toBe(102000);
    expect(result.taxAmount).toBe(18360);
    expect(result.grandTotal).toBe(120360);
    expect(result.balanceDue).toBe(85360);
  });

  it('converts duration minutes to decimal hours with rounding', () => {
    expect(minutesToHours(90)).toBe(1.5);
    expect(minutesToHours(155)).toBe(2.58);
  });

  it('detects overlapping schedule windows accurately', () => {
    expect(
      windowsOverlap('2027-01-02T09:00', '2027-01-02T12:00', '2027-01-02T11:00', '2027-01-02T14:00')
    ).toBe(true);
    expect(
      windowsOverlap('2027-01-02T09:00', '2027-01-02T12:00', '2027-01-02T12:00', '2027-01-02T15:00')
    ).toBe(false);
  });

  it('flags pilot and drone conflicts while ignoring cancelled assignments', () => {
    const existing: ScheduleAssignment[] = [
      {
        id: 'a1',
        refCode: 'SCH-1001',
        branchId: 'br_chn',
        projectId: 'prj_1',
        pilotId: 'pil_1',
        droneAssetId: 'drn_1',
        startWindow: '2027-01-02T09:00',
        endWindow: '2027-01-02T12:00',
        checklist: [],
        assigneeName: 'Demo',
        notes: '',
        status: 'Scheduled',
        createdAt: '',
        updatedAt: '',
        archived: false,
      },
      {
        id: 'a2',
        refCode: 'SCH-1002',
        branchId: 'br_chn',
        projectId: 'prj_1',
        pilotId: 'pil_2',
        droneAssetId: 'drn_2',
        startWindow: '2027-01-02T09:00',
        endWindow: '2027-01-02T12:00',
        checklist: [],
        assigneeName: 'Demo',
        notes: '',
        status: 'Cancelled',
        createdAt: '',
        updatedAt: '',
        archived: false,
      },
    ];

    const pilotConflict = detectScheduleConflicts(
      {
        pilotId: 'pil_1',
        droneAssetId: 'drn_9',
        startWindow: '2027-01-02T10:00',
        endWindow: '2027-01-02T11:30',
      },
      existing
    );
    expect(pilotConflict).toHaveLength(1);
    expect(pilotConflict[0].resourceType).toBe('Pilot');

    const noConflictOnCancelled = detectScheduleConflicts(
      {
        pilotId: 'pil_2',
        droneAssetId: 'drn_2',
        startWindow: '2027-01-02T10:00',
        endWindow: '2027-01-02T11:30',
      },
      existing
    );
    expect(noConflictOnCancelled).toHaveLength(0);
  });

  it('validates seed database integrity and computes dashboard metrics', () => {
    const db = createSeedDatabase();
    const validation = validateBackupPayload(db);
    expect(validation.valid).toBe(true);

    const metrics = computeDashboardMetrics(db, 'ALL');
    expect(metrics.projectsTotal).toBe(10);
    expect(metrics.equipmentHeld).toBeGreaterThanOrEqual(2);
    expect(metrics.flightLogsCount).toBe(12);
    expect(metrics.revenuePosted).toBeGreaterThan(0);

    const overdueDrone = db.drones.find((d) => d.id === 'drn_2')!;
    expect(isMaintenanceOverdue(overdueDrone, '2026-12-31')).toBe(true);
    expect(isMaintenanceDueOrOverdue(overdueDrone, '2026-12-31')).toBe(true);
  });

  it('rejects corrupted backup payloads with broken references', () => {
    const db = createSeedDatabase();
    db.flightLogs[0].projectId = 'missing_prj_id';
    const validation = validateBackupPayload(db);
    expect(validation.valid).toBe(false);
    expect(validation.error).toContain('broken linked reference');
  });
});
