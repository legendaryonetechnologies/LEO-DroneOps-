import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  CheckCircle2,
  CreditCard,
  Ban,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { formatDate, formatINR } from '../domain/calculations';
import { BrandLogo } from '../components/layout/BrandLogo';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  StatusBadge,
} from '../components/ui/Primitives';

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { db, postInvoice, recordPayment, voidInvoice, pushToast } = useAppStore();
  const role = db.session.activeRole;
  const canApprove = can(role, 'billing', 'approve');
  const canEdit = can(role, 'billing', 'edit');

  const invoice = db.invoices.find((i) => i.id === id);
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('NEFT (Demo)');
  const [payRef, setPayRef] = useState('');
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');

  if (!invoice) {
    return (
      <EmptyState
        icon={<ArrowLeft className="h-6 w-6" />}
        title="Invoice not found"
        description="This invoice record could not be located."
        action={<Button size="sm" onClick={() => navigate('/billing')}>Back to Billing</Button>}
      />
    );
  }

  const project = db.projects.find((p) => p.id === invoice.projectId);
  const branch = db.branches.find((b) => b.id === invoice.branchId);

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordPayment(invoice.id, {
      date: '2026-12-31',
      amount: Number(payAmount),
      methodLabel: payMethod,
      referenceNote: payRef || `DEMO-PAY-${Date.now().toString().slice(-4)}`,
      recordedBy: db.session.actorName,
    });
    if (!res.ok) {
      pushToast({ title: 'Payment rejected', description: res.error, variant: 'error' });
      return;
    }
    setPayOpen(false);
  };

  const handleVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidReason.trim()) return;
    voidInvoice(invoice.id, voidReason.trim());
    setVoidOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/billing"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-cobalt-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Billing
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </Button>
          {canApprove && invoice.status === 'Draft' && (
            <Button size="sm" onClick={() => postInvoice(invoice.id)}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Post Invoice
            </Button>
          )}
          {canEdit &&
            invoice.status !== 'Void' &&
            invoice.status !== 'Draft' &&
            invoice.balanceDue > 0 && (
              <Button
                size="sm"
                variant="lime"
                onClick={() => {
                  setPayAmount(String(invoice.balanceDue));
                  setPayOpen(true);
                }}
              >
                <CreditCard className="h-3.5 w-3.5" /> Record Payment (Demo)
              </Button>
            )}
          {canApprove && invoice.status !== 'Void' && (
            <Button size="sm" variant="danger" onClick={() => setVoidOpen(true)}>
              <Ban className="h-3.5 w-3.5" /> Void
            </Button>
          )}
        </div>
      </div>

      {/* Printable Invoice Surface */}
      <Card className="print-surface mx-auto max-w-4xl p-6 sm:p-8 relative overflow-hidden">
        {db.settings.enableDemoWatermarkOnPrint && (
          <div className="pointer-events-none mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
            Demo Document Only — Synthetic Data — Not Valid for Tax / GST Filing
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-graphite-700">
          <div className="flex items-start gap-3">
            <BrandLogo className="h-11 w-11" />
            <div>
              <h1 className="text-lg font-bold text-graphite-900 dark:text-white">
                {db.settings.productName}
              </h1>
              <p className="text-xs text-slate-500">
                Powered by {db.settings.companyName} • {branch?.name}
              </p>
              <p className="text-[11px] text-slate-400">{branch?.addressLabel}</p>
              <p className="text-[11px] font-mono text-slate-500">
                GSTIN Placeholder: {invoice.gstinPlaceholder}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xl font-bold tracking-tight text-cobalt-600 dark:text-cobalt-400">
              {invoice.refCode}
            </div>
            <div className="mt-1">
              <StatusBadge status={invoice.status} />
            </div>
            <div className="mt-2 space-y-0.5 text-xs text-slate-500 tabular-nums">
              <div>Issue Date: {formatDate(invoice.issueDate, db.settings.dateFormat)}</div>
              <div>Due Date: {formatDate(invoice.dueDate, db.settings.dateFormat)}</div>
              <div>Period: {invoice.billingPeriod}</div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
          <div>
            <span className="text-[10px] font-semibold uppercase text-slate-400">Billed To (Alias)</span>
            <p className="mt-0.5 text-sm font-semibold text-graphite-900 dark:text-white">
              {invoice.clientAlias}
            </p>
            <p className="text-slate-500">
              Project: {project?.refCode} • {project?.projectTypeLabel}
            </p>
          </div>
          <div className="sm:text-right">
            <span className="text-[10px] font-semibold uppercase text-slate-400">
              Flight Log Reconciliation
            </span>
            <p className="mt-0.5 text-sm font-semibold text-graphite-900 dark:text-white tabular-nums">
              {invoice.recordedHours.toFixed(2)} Recorded Hours
            </p>
            <p className="text-slate-500">Delivery Status: {invoice.deliveryStatus}</p>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-graphite-700 dark:bg-graphite-900/60">
              <tr>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3">Unit</th>
                <th className="py-2.5 px-3 text-right">Rate</th>
                <th className="py-2.5 px-3 text-right">Disc %</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-graphite-700/70 tabular-nums">
              {invoice.lineItems.map((li) => {
                const net = li.quantity * li.rate * (1 - (li.discountPercent || 0) / 100);
                return (
                  <tr key={li.id}>
                    <td className="py-2.5 px-3 text-graphite-900 dark:text-white">{li.description}</td>
                    <td className="py-2.5 px-3 text-right">{li.quantity}</td>
                    <td className="py-2.5 px-3 text-slate-500">{li.unitLabel}</td>
                    <td className="py-2.5 px-3 text-right">
                      {formatINR(li.rate, db.settings.currencySymbol)}
                    </td>
                    <td className="py-2.5 px-3 text-right">{li.discountPercent}%</td>
                    <td className="py-2.5 px-3 text-right font-semibold">
                      {formatINR(net, db.settings.currencySymbol)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="mt-5 flex justify-end">
          <div className="w-full max-w-xs space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-500">Subtotal</span>
              <span>{formatINR(invoice.subtotal, db.settings.currencySymbol)}</span>
            </div>
            {invoice.discountTotal > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">Discount</span>
                <span className="text-rose-600">
                  -{formatINR(invoice.discountTotal, db.settings.currencySymbol)}
                </span>
              </div>
            )}
            {invoice.extraCharges > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">Extra Charges</span>
                <span>{formatINR(invoice.extraCharges, db.settings.currencySymbol)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">
                {invoice.taxLabel} ({invoice.taxRatePercent}%)
              </span>
              <span>{formatINR(invoice.taxAmount, db.settings.currencySymbol)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-graphite-900 dark:border-graphite-700 dark:text-white">
              <span>Grand Total</span>
              <span>{formatINR(invoice.grandTotal, db.settings.currencySymbol)}</span>
            </div>
            {invoice.depositApplied > 0 && (
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Deposit Applied</span>
                <span>-{formatINR(invoice.depositApplied, db.settings.currencySymbol)}</span>
              </div>
            )}
            <div className="flex justify-between text-lime-700 dark:text-lime-400">
              <span>Payments Recorded</span>
              <span>-{formatINR(invoice.paidAmount, db.settings.currencySymbol)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-amber-700 dark:border-graphite-700 dark:text-amber-400">
              <span>Balance Due</span>
              <span>{formatINR(invoice.balanceDue, db.settings.currencySymbol)}</span>
            </div>
          </div>
        </div>

        {/* Payments History */}
        {invoice.payments.length > 0 && (
          <div className="mt-6 border-t border-slate-200 pt-4 dark:border-graphite-700">
            <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">
              Recorded Demo Payments
            </h3>
            <div className="space-y-1.5 text-xs">
              {invoice.payments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap justify-between rounded bg-slate-50 px-3 py-1.5 dark:bg-graphite-900/50"
                >
                  <span>
                    {formatDate(p.date, db.settings.dateFormat)} • <strong>{p.methodLabel}</strong> • Ref:{' '}
                    {p.referenceNote}
                  </span>
                  <span className="font-semibold text-lime-700 dark:text-lime-400 tabular-nums">
                    {formatINR(p.amount, db.settings.currencySymbol)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 border-t border-slate-200 pt-3 text-[10px] text-slate-500 dark:border-graphite-700">
          <p>{invoice.notes}</p>
          <p className="mt-1">{db.settings.invoiceTermsNote}</p>
        </div>
      </Card>

      {/* Record Payment Modal */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record Local Demo Payment" size="sm">
        <form onSubmit={handlePay} className="space-y-3">
          <Field label="Amount (INR)" required hint={`Max balance: ${formatINR(invoice.balanceDue)}`}>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              max={invoice.balanceDue}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
          </Field>
          <Field label="Payment Method (Demo)">
            <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="NEFT (Demo)">NEFT (Demo)</option>
              <option value="UPI (Demo)">UPI (Demo)</option>
              <option value="Bank Transfer (Demo)">Bank Transfer (Demo)</option>
              <option value="Cheque (Demo)">Cheque (Demo)</option>
            </Select>
          </Field>
          <Field label="Reference Note">
            <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="DEMO-REF-..." />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="lime">
              Save Payment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Void Modal */}
      <Modal open={voidOpen} onClose={() => setVoidOpen(false)} title="Void Demo Invoice" size="sm">
        <form onSubmit={handleVoid} className="space-y-3">
          <Field label="Reason for voiding" required>
            <Input
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="e.g., Project cancelled prior to work"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setVoidOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger">
              Confirm Void
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
