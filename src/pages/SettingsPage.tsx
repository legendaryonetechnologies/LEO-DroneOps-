import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Save,
  Download,
  Upload,
  RotateCcw,
  Building2,
  Shield,
  History,
  FileSpreadsheet,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { DEMO_ROLES, PERMISSIONS_MATRIX } from '../domain/permissions';
import { repository } from '../data/repository';
import { downloadJsonFile, parseSpreadsheetFile } from '../utils/exportUtils';
import { ProjectTypeLabel } from '../types/domain';
import {
  Button,
  Card,
  ConfirmDialog,
  Field,
  Input,
  PageHeader,
  Select,
} from '../components/ui/Primitives';

type SettingsTab = 'profile' | 'branches' | 'roles' | 'import' | 'backup' | 'audit';

export function SettingsPage() {
  const {
    db,
    updateSettings,
    addBranch,
    restoreFromJson,
    resetDemoData,
    addProject,
    pushToast,
  } = useAppStore();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as SettingsTab) || 'profile';
  const [tab, setTab] = useState<SettingsTab>(initialTab);

  // Brand & billing settings draft
  const [companyName, setCompanyName] = useState(db.settings.companyName);
  const [tagline, setTagline] = useState(db.settings.tagline);
  const [gstin, setGstin] = useState(db.settings.gstinDemoPlaceholder);
  const [taxLabel, setTaxLabel] = useState(db.settings.defaultTaxLabel);
  const [taxRate, setTaxRate] = useState(String(db.settings.defaultTaxRatePercent));
  const [dateFormat, setDateFormat] = useState(db.settings.dateFormat);
  const [projectPrefix, setProjectPrefix] = useState(db.settings.projectPrefix);
  const [invoicePrefix, setInvoicePrefix] = useState(db.settings.invoicePrefix);
  const [watermark, setWatermark] = useState(db.settings.enableDemoWatermarkOnPrint);

  // Branch creation
  const [brCode, setBrCode] = useState('');
  const [brName, setBrName] = useState('');
  const [brRegion, setBrRegion] = useState('');

  // Reset confirmation
  const [resetOpen, setResetOpen] = useState(false);

  // CSV/Excel Import preview
  const [importRows, setImportRows] = useState<Record<string, string>[]>([]);
  const [importHeaders, setImportHeaders] = useState<string[]>([]);
  const [importClientCol, setImportClientCol] = useState('');
  const [importSiteCol, setImportSiteCol] = useState('');
  const [importPriceCol, setImportPriceCol] = useState('');

  const saveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      companyName,
      tagline,
      gstinDemoPlaceholder: gstin,
      defaultTaxLabel: taxLabel,
      defaultTaxRatePercent: Math.max(0, Math.min(100, Number(taxRate) || 0)),
      dateFormat,
      projectPrefix: projectPrefix.toUpperCase() || 'PRJ',
      invoicePrefix: invoicePrefix.toUpperCase() || 'INV',
      enableDemoWatermarkOnPrint: watermark,
    });
  };

  const handleAddBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brCode.trim() || !brName.trim()) return;
    const res = addBranch({
      code: brCode.trim().toUpperCase(),
      name: brName.trim(),
      regionLabel: brRegion.trim() || 'Demo Zone',
      addressLabel: 'Placeholder Office Address',
      contactPlaceholder: '+91-00000-00000',
      active: true,
    });
    if (!res.ok) {
      pushToast({ title: 'Could not add branch', description: res.error, variant: 'error' });
      return;
    }
    setBrCode('');
    setBrName('');
    setBrRegion('');
    pushToast({ title: 'Branch added', variant: 'success' });
  };

  const handleBackupDownload = () => {
    downloadJsonFile(
      `leo-droneops-backup-${new Date().toISOString().slice(0, 10)}.json`,
      repository.exportJson(db)
    );
    pushToast({ title: 'JSON backup downloaded', variant: 'success' });
  };

  const handleRestoreUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = restoreFromJson(text);
    if (!res.ok) {
      pushToast({ title: 'Restore failed safely', description: res.error, variant: 'error' });
    }
    e.target.value = '';
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      setImportHeaders(parsed.headers);
      setImportRows(parsed.rows.slice(0, 50));
      setImportClientCol(parsed.headers[0] ?? '');
      setImportSiteCol(parsed.headers[1] ?? '');
      setImportPriceCol(parsed.headers[2] ?? '');
    } catch {
      pushToast({ title: 'Could not parse spreadsheet file', variant: 'error' });
    }
    e.target.value = '';
  };

  const commitImportProjects = () => {
    if (!importClientCol || !importRows.length) return;
    let added = 0;
    let skipped = 0;
    importRows.forEach((r) => {
      const clientAlias = (r[importClientCol] ?? '').trim();
      if (!clientAlias || clientAlias.length < 2) {
        skipped++;
        return;
      }
      addProject({
        branchId: db.branches[0]?.id ?? 'br_chn',
        clientAlias,
        projectTypeLabel: 'Asset Documentation' as ProjectTypeLabel,
        siteLabel: (r[importSiteCol] ?? '').trim() || 'Imported Site Label',
        startDate: '2027-01-10',
        endDate: '2027-01-17',
        scopeNote: 'Imported via CSV/Excel preview tool (demo).',
        agreedDeliverable: 'Summary pack (demo)',
        quotedPrice: Math.max(0, Number(r[importPriceCol]) || 50000),
        status: 'Draft',
        coordinatorName: db.session.actorName.replace(' (Demo)', ''),
      });
      added++;
    });
    pushToast({
      title: `Import complete: ${added} added, ${skipped} skipped`,
      variant: 'success',
    });
    setImportRows([]);
    setImportHeaders([]);
  };

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'profile', label: 'Brand, Billing & Policies' },
    { id: 'branches', label: 'Branches & Sites' },
    { id: 'roles', label: 'Demo Roles Matrix' },
    { id: 'import', label: 'CSV / Excel Import' },
    { id: 'backup', label: 'Backup / Restore & Reset' },
    { id: 'audit', label: 'Activity Audit Log' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Administration"
        subtitle="Local workspace configuration, permissions matrix, backup/restore, and privacy notice."
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-graphite-700">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id);
              setSearchParams({ tab: t.id });
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === t.id
                ? 'bg-cobalt-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-graphite-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Profile / Billing / Policies */}
      {tab === 'profile' && (
        <Card className="p-5">
          <form onSubmit={saveGeneral} className="space-y-4 max-w-3xl">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Company Name">
                <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
              </Field>
              <Field label="Tagline">
                <Input value={tagline} onChange={(e) => setTagline(e.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="GSTIN Demo Placeholder">
                <Input value={gstin} onChange={(e) => setGstin(e.target.value)} />
              </Field>
              <Field label="Tax Label">
                <Input value={taxLabel} onChange={(e) => setTaxLabel(e.target.value)} />
              </Field>
              <Field label="Default Tax Rate (%)">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Date Format">
                <Select
                  value={dateFormat}
                  onChange={(e) => setDateFormat(e.target.value as 'YYYY-MM-DD' | 'DD/MM/YYYY')}
                >
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                </Select>
              </Field>
              <Field label="Project Ref Prefix">
                <Input value={projectPrefix} onChange={(e) => setProjectPrefix(e.target.value)} />
              </Field>
              <Field label="Invoice Ref Prefix">
                <Input value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value)} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={watermark}
                onChange={(e) => setWatermark(e.target.checked)}
              />
              Show &ldquo;Demo Document Only&rdquo; banner on printable invoices
            </label>
            <Button type="submit">
              <Save className="h-3.5 w-3.5" /> Save Settings
            </Button>
          </form>
        </Card>
      )}

      {/* Branches */}
      {tab === 'branches' && (
        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold">
              <Building2 className="h-4 w-4 text-cobalt-600" /> Active Branches / Field Offices
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {db.branches.map((b) => (
                <div
                  key={b.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-graphite-700 dark:bg-graphite-900/50"
                >
                  <div className="font-bold text-graphite-900 dark:text-white">
                    {b.code} — {b.name}
                  </div>
                  <div className="text-[11px] text-slate-500">{b.regionLabel}</div>
                  <div className="mt-1 text-[10px] text-slate-400">{b.addressLabel}</div>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-4 max-w-xl">
            <h3 className="mb-3 text-sm font-semibold">Add Demo Branch</h3>
            <form onSubmit={handleAddBranch} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                placeholder="Code (e.g. TRZ)"
                value={brCode}
                onChange={(e) => setBrCode(e.target.value)}
              />
              <Input
                placeholder="Name (e.g. Trichy Hub)"
                value={brName}
                onChange={(e) => setBrName(e.target.value)}
              />
              <Button type="submit">Add Branch</Button>
            </form>
          </Card>
        </div>
      )}

      {/* Demo Roles Matrix */}
      {tab === 'roles' && (
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-graphite-700 dark:bg-amber-500/10 dark:text-amber-300 flex items-center gap-2">
            <Shield className="h-4 w-4 shrink-0" />
            <strong>Demo roles — not secure authentication:</strong> This matrix drives UI visibility
            and client-side checks only. Do not use localStorage as production security.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-graphite-700 dark:bg-graphite-900/70">
                <tr>
                  <th className="px-3.5 py-2.5">Role</th>
                  <th className="px-3.5 py-2.5">Projects</th>
                  <th className="px-3.5 py-2.5">Registry</th>
                  <th className="px-3.5 py-2.5">Schedule</th>
                  <th className="px-3.5 py-2.5">Logs</th>
                  <th className="px-3.5 py-2.5">Reviews</th>
                  <th className="px-3.5 py-2.5">Billing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-graphite-700">
                {DEMO_ROLES.map((r) => {
                  const m = PERMISSIONS_MATRIX[r.id];
                  const fmt = (arr?: string[]) => (arr?.length ? arr.join(', ') : '—');
                  return (
                    <tr key={r.id}>
                      <td className="px-3.5 py-2.5 font-semibold text-graphite-900 dark:text-white whitespace-nowrap">
                        {r.label}
                      </td>
                      <td className="px-3.5 py-2.5 text-[11px] text-slate-500">{fmt(m.projects)}</td>
                      <td className="px-3.5 py-2.5 text-[11px] text-slate-500">{fmt(m.registry)}</td>
                      <td className="px-3.5 py-2.5 text-[11px] text-slate-500">{fmt(m.schedule)}</td>
                      <td className="px-3.5 py-2.5 text-[11px] text-slate-500">{fmt(m.flightLogs)}</td>
                      <td className="px-3.5 py-2.5 text-[11px] text-slate-500">{fmt(m.reviews)}</td>
                      <td className="px-3.5 py-2.5 text-[11px] text-slate-500">{fmt(m.billing)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* CSV/Excel Import */}
      {tab === 'import' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <FileSpreadsheet className="h-4 w-4 text-lime-600" /> Import Demo Projects (CSV / XLSX)
              </h3>
              <p className="text-xs text-slate-500">
                Map columns and preview rows before importing into Draft projects.
              </p>
            </div>
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium hover:bg-slate-50 dark:border-graphite-600 dark:bg-graphite-800">
              <Upload className="h-3.5 w-3.5" /> Select CSV/XLSX
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>
          </div>
          {importHeaders.length > 0 && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field label="Client Alias Column">
                  <Select value={importClientCol} onChange={(e) => setImportClientCol(e.target.value)}>
                    {importHeaders.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Site Label Column">
                  <Select value={importSiteCol} onChange={(e) => setImportSiteCol(e.target.value)}>
                    <option value="">(Use default)</option>
                    {importHeaders.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Quoted Price Column">
                  <Select value={importPriceCol} onChange={(e) => setImportPriceCol(e.target.value)}>
                    <option value="">(Default ₹50,000)</option>
                    {importHeaders.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="text-xs text-slate-500">
                Previewing {importRows.length} row(s).
              </div>
              <Button onClick={commitImportProjects}>Commit Import as Draft Projects</Button>
            </div>
          )}
        </Card>
      )}

      {/* Backup / Restore */}
      {tab === 'backup' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold">JSON Backup & Validated Restore</h3>
            <p className="text-xs text-slate-500">
              Export your complete local state as JSON. Restoring validates schema version and
              linked ID integrity before replacing data.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={handleBackupDownload}>
                <Download className="h-3.5 w-3.5" /> Export JSON Backup
              </Button>
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium hover:bg-slate-50 dark:border-graphite-600 dark:bg-graphite-800">
                <Upload className="h-3.5 w-3.5" /> Restore JSON Backup
                <input
                  type="file"
                  accept=".json"
                  onChange={handleRestoreUpload}
                  className="hidden"
                />
              </label>
            </div>
          </Card>

          <Card className="border-rose-200 p-5 space-y-3 dark:border-rose-500/30">
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">
              Reset Demo Data
            </h3>
            <p className="text-xs text-slate-500">
              Restores the original synthetic Tamil Nadu commercial drone dataset. All local edits
              will be permanently overwritten.
            </p>
            <Button size="sm" variant="danger" onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
          </Card>
        </div>
      )}

      {/* Audit Log */}
      {tab === 'audit' && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-2.5 text-xs font-semibold dark:border-graphite-700">
            <History className="h-4 w-4 text-cobalt-600" /> Local Activity Audit Trail ({db.auditLog.length})
          </div>
          <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100 dark:divide-graphite-700 text-xs">
            {db.auditLog.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div>
                  <span className="font-mono font-semibold text-cobalt-600 dark:text-cobalt-400">
                    {a.entityRef}
                  </span>{' '}
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium dark:bg-graphite-900">
                    {a.action}
                  </span>{' '}
                  <span className="text-slate-700 dark:text-slate-300">{a.summary}</span>
                  <div className="text-[10px] text-slate-400">{a.actorLabel}</div>
                </div>
                <span className="text-[10px] text-slate-400 tabular-nums">
                  {a.timestamp.replace('T', ' ')}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={resetOpen}
        title="Reset all demo data?"
        message="This will erase all locally added or edited projects, schedules, logs, reviews, invoices, and settings, restoring the initial LEO DroneOps seed data."
        confirmLabel="Reset Everything"
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          resetDemoData();
          setResetOpen(false);
        }}
      />
    </div>
  );
}
