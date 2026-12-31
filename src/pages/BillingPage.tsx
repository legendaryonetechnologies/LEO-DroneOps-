import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Download,
  Eye,
  Trash2,
  ReceiptIndianRupee,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import {
  calculateInvoiceTotals,
  formatDate,
  formatINR,
  isInvoiceOverdue,
  roundCurrency,
  scopeByBranch,
} from '../domain/calculations';
import { exportRowsToCsv, exportRowsToExcel } from '../utils/exportUtils';
import { InvoiceLineItem } from '../types/domain';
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
} from '../components/ui/Primitives';

export function BillingPage() {
  const { db, addInvoice, pushToast } = useAppStore();
  const navigate = useNavigate();
  const role = db.session.activeRole;
  const branchId = db.session.activeBranchId;

  const canCreate = can(role, 'billing', 'create');
  const canExport = can(role, 'billing', 'export');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const [projectId, setProjectId] = useState(db.projects[0]?.id ?? '');
  const [billingPeriod, setBillingPeriod] = useState('2026-12');
  const [issueDate, setIssueDate] = useState('2026-12-31');
  const [dueDate, setDueDate] = useState('2027-01-15');
  const [taxRatePercent, setTaxRatePercent] = useState(String(db.settings.defaultTaxRatePercent));
  const [extraCharges, setExtraCharges] = useState('0');
  const [depositApplied, setDepositApplied] = useState('0');
  const [notes, setNotes] = useState('DEMO DOCUMENT — Not an official tax invoice.');
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([
    {
      id: 'li_new_1',
      description: 'Commercial drone documentation service (demo)',
      quantity: 1,
      unitLabel: 'Project',
      rate: 50000,
      discountPercent: 0,
    },
  ]);

  const invoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopeByBranch(db.invoices, branchId)
      .filter((i) => !i.archived)
      .filter((i) => {
        if (statusFilter === 'OVERDUE') return isInvoiceOverdue(i);
        if (statusFilter !== 'ALL' && i.status !== statusFilter) return false;
        if (
          q &&
          !(
            i.refCode.toLowerCase().includes(q) ||
            i.clientAlias.toLowerCase().includes(q)
          )
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  }, [db.invoices, branchId, search, statusFilter]);

  const summary = useMemo(() => {
    const active = invoices.filter((i) => i.status !== 'Void' && i.status !== 'Draft');
    return {
      totalBilled: roundCurrency(active.reduce((s, i) => s + i.grandTotal, 0)),
      totalCollected: roundCurrency(active.reduce((s, i) => s + i.paidAmount + i.depositApplied, 0)),
      totalBalance: roundCurrency(active.reduce((s, i) => s + i.balanceDue, 0)),
    };
  }, [invoices]);

  const previewTotals = useMemo(
    () =>
      calculateInvoiceTotals(
        lineItems,
        Number(taxRatePercent) || 0,
        Number(extraCharges) || 0,
        Number(depositApplied) || 0,
        0
      ),
    [lineItems, taxRatePercent, extraCharges, depositApplied]
  );

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const prj = db.projects.find((p) => p.id === projectId);
    if (!prj) {
      pushToast({ title: 'Select a valid project', variant: 'error' });
      return;
    }
    const res = addInvoice({
      branchId: prj.branchId,
      projectId: prj.id,
      billingPeriod,
      issueDate,
      dueDate,
      lineItems: lineItems.filter((l) => l.description.trim().length > 0),
      taxLabel: db.settings.defaultTaxLabel,
      taxRatePercent: Number(taxRatePercent) || 0,
      extraCharges: Number(extraCharges) || 0,
      depositApplied: Number(depositApplied) || 0,
      notes,
      status: 'Draft',
    });
    if (!res.ok) {
      pushToast({ title: 'Error creating invoice', description: res.error, variant: 'error' });
      return;
    }
    setModalOpen(false);
    if (res.data) navigate(`/billing/${res.data.id}`);
  };

  const handleExport = (fmt: 'csv' | 'xlsx') => {
    const rows = invoices.map((i) => ({
      InvoiceRef: i.refCode,
      ClientAlias: i.clientAlias,
      Project: db.projects.find((p) => p.id === i.projectId)?.refCode ?? i.projectId,
      Period: i.billingPeriod,
      IssueDate: i.issueDate,
      DueDate: i.dueDate,
      RecordedHours: i.recordedHours,
      SubtotalINR: i.subtotal,
      TaxINR: i.taxAmount,
      TotalINR: i.grandTotal,
      PaidINR: i.paidAmount,
      BalanceINR: i.balanceDue,
      Status: i.status,
      Delivery: i.deliveryStatus,
    }));
    if (fmt === 'csv') exportRowsToCsv('leo-droneops-invoices.csv', rows);
    else exportRowsToExcel('leo-droneops-invoices.xlsx', 'Invoices', rows);
  };

  return (
    <div>
      <PageHeader
        title="Billing & Invoices"
        subtitle="Demo invoices with configurable tax breakdown & local payment records — not official tax filings."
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
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Demo Invoice
              </Button>
            )}
          </>
        }
      />

      {/* Summary Strip */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Posted Billed Total</p>
          <p className="mt-1 text-xl font-bold text-graphite-900 dark:text-white tabular-nums">
            {formatINR(summary.totalBilled, db.settings.currencySymbol)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Collected + Deposits Applied</p>
          <p className="mt-1 text-xl font-bold text-lime-600 dark:text-lime-400 tabular-nums">
            {formatINR(summary.totalCollected, db.settings.currencySymbol)}
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500">Outstanding Balance</p>
          <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatINR(summary.totalBalance, db.settings.currencySymbol)}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="mb-4 p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice ref or client alias..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 w-44 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="OVERDUE">Overdue Only</option>
            {['Draft', 'Posted', 'Partially Paid', 'Paid', 'Void'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {invoices.length === 0 ? (
        <EmptyState
          icon={<ReceiptIndianRupee className="h-6 w-6" />}
          title="No invoices found"
          description="Create a draft demo invoice from a project record."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-graphite-700 dark:bg-graphite-900/70">
                <tr>
                  <th className="px-3.5 py-2.5">Invoice Ref</th>
                  <th className="px-3.5 py-2.5">Project & Client</th>
                  <th className="px-3.5 py-2.5">Period / Due</th>
                  <th className="px-3.5 py-2.5 text-right">Hrs</th>
                  <th className="px-3.5 py-2.5 text-right">Total</th>
                  <th className="px-3.5 py-2.5 text-right">Paid</th>
                  <th className="px-3.5 py-2.5 text-right">Balance</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-graphite-700/70">
                {invoices.map((inv) => {
                  const overdue = isInvoiceOverdue(inv);
                  const prj = db.projects.find((p) => p.id === inv.projectId);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-graphite-800/60">
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <Link
                          to={`/billing/${inv.id}`}
                          className="font-mono font-semibold text-cobalt-600 hover:underline dark:text-cobalt-400"
                        >
                          {inv.refCode}
                        </Link>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-graphite-900 dark:text-white">
                          {inv.clientAlias}
                        </div>
                        <div className="text-[10px] text-slate-500">{prj?.refCode}</div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap tabular-nums">
                        <div>{inv.billingPeriod}</div>
                        <div
                          className={`text-[10px] ${
                            overdue ? 'font-bold text-rose-600' : 'text-slate-400'
                          }`}
                        >
                          Due {formatDate(inv.dueDate, db.settings.dateFormat)}
                          {overdue ? ' (OVERDUE)' : ''}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {inv.recordedHours.toFixed(2)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">
                        {formatINR(inv.grandTotal, db.settings.currencySymbol)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-lime-700 dark:text-lime-400">
                        {formatINR(inv.paidAmount, db.settings.currencySymbol)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                        {formatINR(inv.balanceDue, db.settings.currencySymbol)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <StatusBadge status={overdue ? 'Overdue' : inv.status} />
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <Link
                          to={`/billing/${inv.id}`}
                          className="inline-flex rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-cobalt-600 dark:hover:bg-graphite-700"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* New Invoice Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Draft Demo Invoice"
        subtitle="Transparent arithmetic with configurable tax label/rate — marked as demo document."
        size="xl"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <Field label="Linked Project" required>
                <Select
                  value={projectId}
                  onChange={(e) => {
                    const p = db.projects.find((x) => x.id === e.target.value);
                    setProjectId(e.target.value);
                    if (p) {
                      setLineItems([
                        {
                          id: `li_${Date.now()}`,
                          description: `${p.projectTypeLabel} — ${p.agreedDeliverable}`,
                          quantity: 1,
                          unitLabel: 'Project',
                          rate: p.quotedPrice,
                          discountPercent: 0,
                        },
                      ]);
                    }
                  }}
                >
                  {db.projects.filter((p) => !p.archived).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.refCode} — {p.clientAlias}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Billing Period">
              <Input value={billingPeriod} onChange={(e) => setBillingPeriod(e.target.value)} placeholder="YYYY-MM" />
            </Field>
            <Field label={`${db.settings.defaultTaxLabel} Rate %`}>
              <Input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Field label="Issue Date">
              <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </Field>
            <Field label="Due Date">
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
            <Field label="Extra Charges (INR)">
              <Input type="number" min="0" value={extraCharges} onChange={(e) => setExtraCharges(e.target.value)} />
            </Field>
            <Field label="Deposit Applied (INR)">
              <Input type="number" min="0" value={depositApplied} onChange={(e) => setDepositApplied(e.target.value)} />
            </Field>
          </div>

          {/* Line Items */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold">Line Items</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setLineItems([
                    ...lineItems,
                    {
                      id: `li_${Date.now()}`,
                      description: '',
                      quantity: 1,
                      unitLabel: 'Hrs',
                      rate: 3500,
                      discountPercent: 0,
                    },
                  ])
                }
              >
                <Plus className="h-3 w-3" /> Add Line
              </Button>
            </div>
            <div className="space-y-2">
              {lineItems.map((li, idx) => (
                <div key={li.id} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-5">
                    <Input
                      placeholder="Description"
                      value={li.description}
                      onChange={(e) => {
                        const copy = [...lineItems];
                        copy[idx] = { ...li, description: e.target.value };
                        setLineItems(copy);
                      }}
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Qty"
                      value={li.quantity}
                      onChange={(e) => {
                        const copy = [...lineItems];
                        copy[idx] = { ...li, quantity: Number(e.target.value) };
                        setLineItems(copy);
                      }}
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="0"
                      placeholder="Rate"
                      value={li.rate}
                      onChange={(e) => {
                        const copy = [...lineItems];
                        copy[idx] = { ...li, rate: Number(e.target.value) };
                        setLineItems(copy);
                      }}
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      placeholder="Disc %"
                      value={li.discountPercent}
                      onChange={(e) => {
                        const copy = [...lineItems];
                        copy[idx] = { ...li, discountPercent: Number(e.target.value) };
                        setLineItems(copy);
                      }}
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={lineItems.length === 1}
                      onClick={() => setLineItems(lineItems.filter((_, i) => i !== idx))}
                      className="rounded p-1.5 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Calculation Preview */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-graphite-700 dark:bg-graphite-800/60">
            <div className="grid grid-cols-2 gap-1 sm:grid-cols-5 tabular-nums">
              <div>
                <span className="text-slate-500">Subtotal:</span>{' '}
                <strong>{formatINR(previewTotals.subtotal, db.settings.currencySymbol)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Discount:</span>{' '}
                <strong>-{formatINR(previewTotals.discountTotal, db.settings.currencySymbol)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Tax:</span>{' '}
                <strong>{formatINR(previewTotals.taxAmount, db.settings.currencySymbol)}</strong>
              </div>
              <div>
                <span className="text-slate-500">Grand Total:</span>{' '}
                <strong className="text-cobalt-600 dark:text-cobalt-400">
                  {formatINR(previewTotals.grandTotal, db.settings.currencySymbol)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Est. Balance:</span>{' '}
                <strong>{formatINR(previewTotals.balanceDue, db.settings.currencySymbol)}</strong>
              </div>
            </div>
          </div>

          <Field label="Notes">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-graphite-700">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Draft Invoice</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
