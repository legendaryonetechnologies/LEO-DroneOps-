import React, { useMemo, useState } from 'react';
import { Copy, CheckCircle2, MessageSquareText, Plus } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { can } from '../domain/permissions';
import { formatDate, scopeByBranch } from '../domain/calculations';
import { CommunicationDraft } from '../types/domain';
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

export function CommunicationsPage() {
  const { db, addCommunication, updateCommunication, pushToast } = useAppStore();
  const role = db.session.activeRole;
  const branchId = db.session.activeBranchId;
  const canCreate = can(role, 'communications', 'create');

  const [modalOpen, setModalOpen] = useState(false);
  const [recipientAlias, setRecipientAlias] = useState('');
  const [eventType, setEventType] = useState<CommunicationDraft['eventType']>('Booking Confirmation');
  const [relatedRef, setRelatedRef] = useState('PRJ-1001');
  const [messageBody, setMessageBody] = useState('');

  const drafts = useMemo(
    () =>
      scopeByBranch(db.communications, branchId).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      ),
    [db.communications, branchId]
  );

  const applyTemplate = (evt: CommunicationDraft['eventType'], ref: string, alias: string) => {
    const tpl = db.settings.notificationTemplates.find((t) => t.eventType === evt);
    const body = tpl
      ? tpl.bodyTemplate
          .replace('{{ref}}', ref || 'REF-DEMO')
          .replace('{{alias}}', alias || 'Client Alias')
      : `DEMO NOTICE: Update regarding ${ref} for ${alias}.`;
    setMessageBody(body);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientAlias.trim() || !messageBody.trim()) return;
    addCommunication({
      branchId: branchId === 'ALL' ? db.branches[0]?.id ?? 'br_chn' : branchId,
      recipientAlias: recipientAlias.trim(),
      eventType,
      relatedRef: relatedRef.trim() || 'GENERAL',
      messageBody: messageBody.trim(),
      status: 'Draft',
    });
    setModalOpen(false);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      pushToast({ title: 'Draft copied to clipboard', variant: 'info' });
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Communications Workspace (Demo)"
        subtitle="WhatsApp notification demo draft previews — never sends external messages or connects to WhatsApp."
        actions={
          canCreate ? (
            <Button
              size="sm"
              onClick={() => {
                setRecipientAlias('');
                setEventType('Booking Confirmation');
                setRelatedRef('SCH-1001');
                applyTemplate('Booking Confirmation', 'SCH-1001', 'Client Alias');
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> New Draft Preview
            </Button>
          ) : undefined
        }
      />

      <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        <strong>Simulated local records only:</strong> No phone numbers are collected, no external API
        is called, and marking a draft as &ldquo;Simulated Sent (Local)&rdquo; only updates local browser history.
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {drafts.map((d) => (
          <Card key={d.id} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-cobalt-600 dark:text-cobalt-400">
                    {d.refCode}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-graphite-900 dark:text-slate-300">
                    {d.channelLabel}
                  </span>
                  <StatusBadge status={d.status} />
                </div>
                <div className="mt-1 text-xs font-semibold text-graphite-900 dark:text-white">
                  To: {d.recipientAlias} • {d.eventType} ({d.relatedRef})
                </div>
              </div>
              <span className="text-[10px] text-slate-400 tabular-nums">
                {formatDate(d.updatedAt, db.settings.dateFormat)}
              </span>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-graphite-700 dark:bg-graphite-900/60 dark:text-slate-300">
              {d.messageBody}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => handleCopy(d.messageBody)}>
                <Copy className="h-3.5 w-3.5" /> Copy Text
              </Button>
              {d.status === 'Draft' && (
                <Button
                  size="sm"
                  variant="lime"
                  onClick={() => {
                    updateCommunication(d.id, { status: 'Simulated Sent (Local)' });
                    pushToast({
                      title: `${d.refCode} marked Simulated Sent (Local)`,
                      description: 'No external message was sent.',
                      variant: 'success',
                    });
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark Simulated Sent
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New WhatsApp Notification Demo Draft"
        subtitle="Uses fictional recipient alias only — stored locally."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Recipient Alias (No Phone Numbers)" required>
              <Input
                value={recipientAlias}
                onChange={(e) => setRecipientAlias(e.target.value)}
                placeholder="e.g., Kaveri Solar Parks (Demo)"
              />
            </Field>
            <Field label="Related Record Ref">
              <Input value={relatedRef} onChange={(e) => setRelatedRef(e.target.value)} />
            </Field>
          </div>
          <Field label="Event Type">
            <Select
              value={eventType}
              onChange={(e) => {
                const next = e.target.value as CommunicationDraft['eventType'];
                setEventType(next);
                applyTemplate(next, relatedRef, recipientAlias);
              }}
            >
              {[
                'Booking Confirmation',
                'Schedule Update',
                'Maintenance Reminder',
                'Invoice Notice',
                'Review Follow-up',
              ].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Draft Message Body" required>
            <Textarea
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              rows={4}
            />
          </Field>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-graphite-700">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <MessageSquareText className="h-3.5 w-3.5" /> Save Local Draft
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
