import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Info, ArrowRight, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  computeDashboardMetrics,
  formatINR,
  isInvoiceOverdue,
  isMaintenanceDueOrOverdue,
  isMaintenanceOverdue,
  scopeByBranch,
} from '../domain/calculations';
import { Button, Card, Input, PageHeader } from '../components/ui/Primitives';

interface AssistantReply {
  id: string;
  query: string;
  answer: string;
  filterExplanation: string;
  items: Array<{ label: string; detail: string; to: string }>;
  abstained?: boolean;
}

const SUGGESTED_QUESTIONS = [
  'Which drone assets have service due or overdue?',
  'Show equipment currently on administrative hold',
  'Summarize pending deliverable and equipment reviews',
  'Which invoices are overdue or have balance due?',
  'How many projects are scheduled and total revenue?',
  'Summarize recorded flight log hours and pending logs',
];

export function AssistantPage() {
  const { db } = useAppStore();
  const branchId = db.session.activeBranchId;
  const branchLabel =
    branchId === 'ALL'
      ? 'All Branches'
      : db.branches.find((b) => b.id === branchId)?.name ?? branchId;

  const [input, setInput] = useState('');
  const [history, setHistory] = useState<AssistantReply[]>([]);

  const answerQuestion = (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;
    const lower = q.toLowerCase();
    const metrics = computeDashboardMetrics(db, branchId);
    const id = `rep_${Date.now()}`;

    let reply: AssistantReply;

    if (lower.includes('service') || lower.includes('maintenance') || lower.includes('due')) {
      const due = scopeByBranch(db.drones, branchId).filter((d) => isMaintenanceDueOrOverdue(d));
      const overdueCount = due.filter((d) => isMaintenanceOverdue(d)).length;
      reply = {
        id,
        query: q,
        answer: `Found ${due.length} drone asset(s) with maintenance due within 7 days or overdue (${overdueCount} strictly overdue past 2026-12-31).`,
        filterExplanation: `Branch scope: ${branchLabel} • Condition: status = "Maintenance Due" OR maintenanceDueDate <= today + 7 days • Excluding archived/retired.`,
        items: due.map((d) => ({
          label: `${d.droneId} (${d.modelLabel})`,
          detail: `Due: ${d.maintenanceDueDate} • Status: ${d.status}`,
          to: `/registry?tab=assets&search=${encodeURIComponent(d.droneId)}`,
        })),
      };
    } else if (lower.includes('hold') || lower.includes('held')) {
      const held = scopeByBranch(db.drones, branchId).filter((d) => !d.archived && d.status === 'On Hold');
      reply = {
        id,
        query: q,
        answer: `${held.length} drone asset(s) are currently placed on administrative Hold and blocked from new scheduling.`,
        filterExplanation: `Branch scope: ${branchLabel} • Condition: drones.status === "On Hold" && !archived.`,
        items: held.map((d) => ({
          label: `${d.droneId} (${d.refCode})`,
          detail: d.lastServiceNote,
          to: '/reviews',
        })),
      };
    } else if (lower.includes('review') || lower.includes('deliverable')) {
      const pending = scopeByBranch(db.reviews, branchId).filter(
        (r) => !r.archived && (r.reviewStatus === 'Pending' || r.reviewStatus === 'In Review')
      );
      reply = {
        id,
        query: q,
        answer: `There are ${pending.length} pending or in-review item(s) in the Equipment & Deliverable Review queue.`,
        filterExplanation: `Branch scope: ${branchLabel} • Condition: reviewStatus in ("Pending", "In Review").`,
        items: pending.map((r) => ({
          label: `${r.refCode} — ${r.reviewStatus}`,
          detail: r.inspectionObservation,
          to: '/reviews',
        })),
      };
    } else if (lower.includes('invoice') || lower.includes('overdue') || lower.includes('balance') || lower.includes('billing')) {
      const open = scopeByBranch(db.invoices, branchId).filter(
        (i) => !i.archived && i.status !== 'Void' && i.status !== 'Draft' && i.balanceDue > 0
      );
      const overdueCount = open.filter((i) => isInvoiceOverdue(i)).length;
      reply = {
        id,
        query: q,
        answer: `Found ${open.length} open invoice(s) totaling ${formatINR(metrics.revenueOutstanding, db.settings.currencySymbol)} outstanding (${overdueCount} overdue).`,
        filterExplanation: `Branch scope: ${branchLabel} • Condition: status not in ("Void","Draft") && balanceDue > 0.`,
        items: open.map((i) => ({
          label: `${i.refCode} — ${i.clientAlias}`,
          detail: `Balance: ${formatINR(i.balanceDue, db.settings.currencySymbol)} • Due: ${i.dueDate}${isInvoiceOverdue(i) ? ' (OVERDUE)' : ''}`,
          to: `/billing/${i.id}`,
        })),
      };
    } else if (lower.includes('project') || lower.includes('revenue') || lower.includes('scheduled')) {
      const prjs = scopeByBranch(db.projects, branchId).filter((p) => !p.archived);
      reply = {
        id,
        query: q,
        answer: `${metrics.projectsScheduled} project(s) are Approved/Scheduled out of ${metrics.projectsTotal} active projects. Posted revenue is ${formatINR(metrics.revenuePosted, db.settings.currencySymbol)} with ${formatINR(metrics.revenueCollected, db.settings.currencySymbol)} collected.`,
        filterExplanation: `Branch scope: ${branchLabel} • Derived directly from computeDashboardMetrics selector.`,
        items: prjs.slice(0, 6).map((p) => ({
          label: `${p.refCode} — ${p.clientAlias}`,
          detail: `${p.status} • ${formatINR(p.quotedPrice, db.settings.currencySymbol)}`,
          to: `/projects/${p.id}`,
        })),
      };
    } else if (lower.includes('flight') || lower.includes('log') || lower.includes('hour')) {
      const logs = scopeByBranch(db.flightLogs, branchId).filter((l) => !l.archived);
      const pendingLogs = logs.filter((l) => l.reviewStatus === 'Pending Review');
      reply = {
        id,
        query: q,
        answer: `${logs.length} fictional post-event flight log(s) recorded totaling ${metrics.totalFlightHours.toFixed(2)} hours. ${pendingLogs.length} log(s) are pending review.`,
        filterExplanation: `Branch scope: ${branchLabel} • Condition: flightLogs where !archived.`,
        items: pendingLogs.slice(0, 6).map((l) => ({
          label: `${l.refCode} (${l.durationMinutes} min)`,
          detail: `${l.fictionalDate} • ${l.eventNote}`,
          to: '/flight-logs',
        })),
      };
    } else {
      reply = {
        id,
        query: q,
        answer:
          'I abstained from answering because this simulated local assistant only supports rule-based queries over stored LEO DroneOps records (projects, assets, holds, maintenance due, reviews, flight logs, and invoices). It makes no predictions, flight-safety advice, or external AI calls.',
        filterExplanation: 'No matching local selector rule found.',
        items: [],
        abstained: true,
      };
    }

    setHistory((h) => [reply, ...h]);
    setInput('');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Local AI Assistant Demo"
        subtitle="Simulated local assistant — no external AI. Deterministic keyword & selector lookups over stored records."
        badge={
          <span className="inline-flex items-center gap-1 rounded-md border border-lime-300 bg-lime-100 px-2 py-0.5 text-[11px] font-semibold text-lime-700 dark:border-lime-500/30 dark:bg-lime-500/15 dark:text-lime-300">
            <Sparkles className="h-3 w-3" /> Simulated Local Only
          </span>
        }
      />

      <Card className="border-cobalt-200 bg-cobalt-50/40 p-3.5 text-xs text-cobalt-900 dark:border-cobalt-500/30 dark:bg-cobalt-500/10 dark:text-cobalt-200 flex items-start gap-2.5">
        <Info className="h-4 w-4 shrink-0 mt-0.5" />
        <div>
          <strong>Transparency notice:</strong> Queries are executed purely offline inside your browser
          against the active branch scope (<strong>{branchLabel}</strong>). No external LLM, API key,
          flight safety advice, financial prediction, or automated mutations are used.
        </div>
      </Card>

      {/* Prompt Bar */}
      <Card className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            answerQuestion(input);
          }}
          className="flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about service due, asset holds, reviews, overdue invoices, projects, or flight hours..."
          />
          <Button type="submit">
            <Send className="h-3.5 w-3.5" /> Query
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {SUGGESTED_QUESTIONS.map((sq) => (
            <button
              key={sq}
              onClick={() => answerQuestion(sq)}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-700 hover:border-cobalt-400 hover:text-cobalt-600 dark:border-graphite-600 dark:bg-graphite-800 dark:text-slate-300 cursor-pointer"
            >
              {sq}
            </button>
          ))}
        </div>
      </Card>

      {/* Answers */}
      <div className="space-y-4">
        {history.length === 0 ? (
          <Card className="p-10 text-center text-xs text-slate-500">
            <Bot className="mx-auto mb-2 h-8 w-8 text-slate-400" />
            Select a suggested question above or enter a keyword query to inspect live stored counts.
          </Card>
        ) : (
          history.map((rep) => (
            <Card key={rep.id} className="p-4 space-y-3">
              <div className="text-xs font-semibold text-cobalt-600 dark:text-cobalt-400">
                Q: {rep.query}
              </div>
              <p
                className={`text-sm ${
                  rep.abstained
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-graphite-900 dark:text-white'
                }`}
              >
                {rep.answer}
              </p>
              <div className="rounded bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500 dark:bg-graphite-900/60">
                <strong>Applied filter:</strong> {rep.filterExplanation}
              </div>
              {rep.items.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {rep.items.map((it, idx) => (
                    <Link
                      key={idx}
                      to={it.to}
                      className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-xs hover:border-cobalt-400 dark:border-graphite-700"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-graphite-900 dark:text-white truncate">
                          {it.label}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{it.detail}</div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-cobalt-600" />
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
