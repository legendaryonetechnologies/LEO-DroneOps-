import React, { useMemo, useState } from 'react';
import { Download, Printer, BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import {
  formatINR,
  minutesToHours,
  roundCurrency,
  scopeByBranch,
} from '../domain/calculations';
import { exportRowsToCsv, exportRowsToExcel } from '../utils/exportUtils';
import { Button, Card, PageHeader, Select } from '../components/ui/Primitives';

type ReportType = 'asset_util' | 'billing_summary' | 'project_status' | 'review_exceptions';

export function ReportsPage() {
  const { db } = useAppStore();
  const branchId = db.session.activeBranchId;
  const canExport = can(db.session.activeRole, 'reports', 'export');

  const [reportType, setReportType] = useState<ReportType>('asset_util');
  const [branchFilter, setBranchFilter] = useState<string>(branchId);

  const effectiveBranch = branchFilter;

  const assetUtilRows = useMemo(() => {
    const drones = scopeByBranch(db.drones, effectiveBranch).filter((d) => !d.archived);
    const logs = scopeByBranch(db.flightLogs, effectiveBranch).filter((l) => !l.archived);
    return drones.map((d) => {
      const dLogs = logs.filter((l) => l.droneAssetId === d.id);
      const totalMins = dLogs.reduce((s, l) => s + l.durationMinutes, 0);
      return {
        DroneID: d.droneId,
        Model: d.modelLabel,
        Branch: db.branches.find((b) => b.id === d.branchId)?.code ?? d.branchId,
        Status: d.status,
        LogEntries: dLogs.length,
        LoggedMinutes: totalMins,
        LoggedHours: minutesToHours(totalMins),
        MaintenanceDue: d.maintenanceDueDate,
      };
    });
  }, [db.drones, db.flightLogs, db.branches, effectiveBranch]);

  const billingRows = useMemo(() => {
    const invoices = scopeByBranch(db.invoices, effectiveBranch).filter(
      (i) => !i.archived && i.status !== 'Void'
    );
    return invoices.map((i) => ({
      InvoiceRef: i.refCode,
      ClientAlias: i.clientAlias,
      Branch: db.branches.find((b) => b.id === i.branchId)?.code ?? i.branchId,
      Period: i.billingPeriod,
      Status: i.status,
      RecordedHours: i.recordedHours,
      SubtotalINR: i.subtotal,
      TaxINR: i.taxAmount,
      GrandTotalINR: i.grandTotal,
      PaidINR: roundCurrency(i.paidAmount + i.depositApplied),
      BalanceINR: i.balanceDue,
    }));
  }, [db.invoices, db.branches, effectiveBranch]);

  const projectRows = useMemo(() => {
    return scopeByBranch(db.projects, effectiveBranch)
      .filter((p) => !p.archived)
      .map((p) => ({
        Ref: p.refCode,
        ClientAlias: p.clientAlias,
        Type: p.projectTypeLabel,
        Branch: db.branches.find((b) => b.id === p.branchId)?.code ?? p.branchId,
        StartDate: p.startDate,
        EndDate: p.endDate,
        QuotedINR: p.quotedPrice,
        Status: p.status,
      }));
  }, [db.projects, db.branches, effectiveBranch]);

  const reviewRows = useMemo(() => {
    return scopeByBranch(db.reviews, effectiveBranch)
      .filter((r) => !r.archived)
      .map((r) => ({
        Ref: r.refCode,
        Target: r.targetType,
        Branch: db.branches.find((b) => b.id === r.branchId)?.code ?? r.branchId,
        Status: r.reviewStatus,
        Disposition: r.recordedDisposition,
        AssetHold: r.placeAssetOnHold ? 'Yes' : 'No',
        Reviewer: r.reviewerName,
        Observation: r.inspectionObservation,
      }));
  }, [db.reviews, db.branches, effectiveBranch]);

  const activeData =
    reportType === 'asset_util'
      ? { title: 'Asset Utilisation Report', rows: assetUtilRows, chartKey: 'DroneID', valueKey: 'LoggedHours' }
      : reportType === 'billing_summary'
      ? { title: 'Billing & Revenue Summary', rows: billingRows, chartKey: 'InvoiceRef', valueKey: 'GrandTotalINR' }
      : reportType === 'project_status'
      ? { title: 'Projects Portfolio Report', rows: projectRows, chartKey: 'Ref', valueKey: 'QuotedINR' }
      : { title: 'Equipment & Deliverable Exceptions', rows: reviewRows, chartKey: 'Status', valueKey: 'count' };

  const chartData = useMemo(() => {
    if (reportType === 'review_exceptions') {
      const counts: Record<string, number> = {};
      reviewRows.forEach((r) => {
        counts[r.Status] = (counts[r.Status] ?? 0) + 1;
      });
      return Object.entries(counts).map(([label, value]) => ({ label, value }));
    }
    return (activeData.rows as Array<Record<string, unknown>>).map((row) => ({
      label: String(row[activeData.chartKey]),
      value: Number(row[activeData.valueKey] ?? 0),
    }));
  }, [reportType, reviewRows, activeData]);

  const headers = activeData.rows.length ? Object.keys(activeData.rows[0]) : [];

  const handleExport = (fmt: 'csv' | 'xlsx') => {
    const filename = `leo-droneops-${reportType}`;
    if (fmt === 'csv') exportRowsToCsv(`${filename}.csv`, activeData.rows);
    else exportRowsToExcel(`${filename}.xlsx`, activeData.title, activeData.rows);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports Centre"
        subtitle="Reconciled charts and underlying rows derived directly from stored local records."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => window.print()} className="no-print">
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </Button>
            {canExport && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleExport('csv')} className="no-print">
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleExport('xlsx')} className="no-print">
                  <Download className="h-3.5 w-3.5" /> Excel
                </Button>
              </>
            )}
          </>
        }
      />

      <Card className="no-print p-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-cobalt-600" />
          <Select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as ReportType)}
            className="h-8 w-64 text-xs"
          >
            <option value="asset_util">Asset Utilisation (Logged Hours)</option>
            <option value="billing_summary">Billing & Revenue Summary</option>
            <option value="project_status">Projects Portfolio Report</option>
            <option value="review_exceptions">Reviews & Equipment Exceptions</option>
          </Select>
        </div>
        <Select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="h-8 w-48 text-xs"
        >
          <option value="ALL">All Branches</option>
          {db.branches.filter((b) => b.active).map((b) => (
            <option key={b.id} value={b.id}>
              {b.code} — {b.name}
            </option>
          ))}
        </Select>
        <span className="ml-auto text-[11px] text-slate-500">
          {activeData.rows.length} reconciled rows
        </span>
      </Card>

      {/* Summary Totals for Billing */}
      {reportType === 'billing_summary' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card className="p-3.5">
            <div className="text-[11px] text-slate-500">Total Grand Value</div>
            <div className="mt-1 text-lg font-bold tabular-nums">
              {formatINR(
                billingRows.reduce((s, r) => s + r.GrandTotalINR, 0),
                db.settings.currencySymbol
              )}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] text-slate-500">Total Collected</div>
            <div className="mt-1 text-lg font-bold text-lime-600 dark:text-lime-400 tabular-nums">
              {formatINR(
                billingRows.reduce((s, r) => s + r.PaidINR, 0),
                db.settings.currencySymbol
              )}
            </div>
          </Card>
          <Card className="p-3.5">
            <div className="text-[11px] text-slate-500">Total Balance Due</div>
            <div className="mt-1 text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {formatINR(
                billingRows.reduce((s, r) => s + r.BalanceINR, 0),
                db.settings.currencySymbol
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Chart */}
      <Card className="print-surface p-4">
        <h2 className="mb-3 text-sm font-semibold text-graphite-900 dark:text-white">
          {activeData.title}
        </h2>
        <div className="h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.25} />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={50} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="value" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Reconciled Data Table */}
      <Card className="print-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-graphite-700 dark:bg-graphite-900/70">
              <tr>
                {headers.map((h) => (
                  <th key={h} className="px-3.5 py-2.5 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-graphite-700/70 tabular-nums">
              {activeData.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-graphite-800/60">
                  {headers.map((h) => (
                    <td key={h} className="px-3.5 py-2 whitespace-nowrap text-graphite-800 dark:text-slate-200">
                      {String((row as Record<string, unknown>)[h] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
