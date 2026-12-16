import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, History, ShieldCheck } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { AuditLogTable } from '@/components/portal/AuditLogTable';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { SearchBar } from '@/components/portal/SearchBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { auditService } from '@/services/api/auditService';
import type { AuditLogEntry } from '@/types/audit';
import { formatDateTime, triggerFileDownload } from '@/utils/formatters';

type DateRange = 'all' | 'today' | '7d' | '30d';

export function HistoryAuditPage() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [workflowFilter, setWorkflowFilter] = useState('all');
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await auditService.listAuditLogs();
      setEntries(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const workflowNames = useMemo(
    () => Array.from(new Set(entries.map((e) => e.workflowName))),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();

    return entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (workflowFilter !== 'all' && entry.workflowName !== workflowFilter) return false;
      if (dateRange !== 'all') {
        const ageHours = (now - new Date(entry.timestamp).getTime()) / 3600_000;
        if (dateRange === 'today' && ageHours > 24) return false;
        if (dateRange === '7d' && ageHours > 24 * 7) return false;
        if (dateRange === '30d' && ageHours > 24 * 30) return false;
      }
      if (q) {
        return (
          entry.workflowName.toLowerCase().includes(q) ||
          entry.actionLabel.toLowerCase().includes(q) ||
          entry.description.toLowerCase().includes(q) ||
          (entry.executionId ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entries, search, statusFilter, workflowFilter, dateRange]);

  const handleDownloadLogs = () => {
    const json = auditService.exportAuditLogsJson(filteredEntries);
    triggerFileDownload(
      `flowpilot-audit-log-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      'application/json'
    );
  };

  if (loading) return <LoadingState label="Loading immutable audit history..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadAudit()} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            History &amp; Audit
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Complete, chronological transparency into workflow executions, approvals,
            and security events.
          </p>
        </div>

        <SecondaryButton
          size="sm"
          disabled={filteredEntries.length === 0}
          onClick={handleDownloadLogs}
          leftIcon={<Download className="h-4 w-4" />}
        >
          Download Audit Log (JSON)
        </SecondaryButton>
      </div>

      <AlertBanner variant="info" title="Tamper-Resistant Audit Policy">
        Audit records are append-only and read-only. Ordinary users cannot edit or
        delete recorded decisions, executions, or safety gate blocks.
      </AlertBanner>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search action, description, workflow, or ID..."
          className="min-w-[220px] flex-1"
          ariaLabel="Search audit logs"
        />
        <FilterDropdown
          label="Workflow"
          value={workflowFilter}
          onChange={setWorkflowFilter}
          options={[
            { value: 'all', label: 'All Workflows' },
            ...workflowNames.map((w) => ({ value: w, label: w })),
          ]}
        />
        <FilterDropdown
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All Statuses' },
            { value: 'success', label: 'Success' },
            { value: 'warning', label: 'Warning' },
            { value: 'failure', label: 'Failure' },
            { value: 'blocked', label: 'Blocked' },
          ]}
        />
        <FilterDropdown
          label="Date Range"
          value={dateRange}
          onChange={(v) => setDateRange(v as DateRange)}
          options={[
            { value: 'all', label: 'All Time' },
            { value: 'today', label: 'Last 24 Hours' },
            { value: '7d', label: 'Last 7 Days' },
            { value: '30d', label: 'Last 30 Days' },
          ]}
        />
      </div>

      {/* Audit Table */}
      {entries.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="No audit history recorded yet"
          description="Workflow runs, approvals, and workspace changes will appear here automatically."
        />
      ) : filteredEntries.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="No audit records match your filters"
          description="Try clearing your search or widening the date range."
          action={
            <SecondaryButton
              size="sm"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setWorkflowFilter('all');
                setDateRange('all');
              }}
            >
              Reset Filters
            </SecondaryButton>
          }
        />
      ) : (
        <AuditLogTable
          entries={filteredEntries}
          onInspectEntry={(entry) => setSelectedEntry(entry)}
        />
      )}

      {/* Detailed Log View Modal */}
      <Modal
        isOpen={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        title={selectedEntry?.actionLabel ?? 'Audit Entry'}
        subtitle={selectedEntry ? formatDateTime(selectedEntry.timestamp) : undefined}
        maxWidthClass="max-w-lg"
      >
        {selectedEntry && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                {selectedEntry.action}
              </span>
              <StatusBadge status={selectedEntry.status} />
            </div>

            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className="text-slate-500">Workflow / Source</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {selectedEntry.workflowName}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Actor</dt>
                <dd className="mt-0.5 font-medium text-slate-800">
                  {selectedEntry.actor}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Description</dt>
                <dd className="mt-0.5 rounded-xl border border-slate-100 bg-slate-50 p-3 leading-relaxed text-slate-700">
                  {selectedEntry.description}
                </dd>
              </div>
              {selectedEntry.metadata && (
                <div>
                  <dt className="text-slate-500">Structured Metadata</dt>
                  <dd className="mt-1 rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-slate-100">
                    <pre>{JSON.stringify(selectedEntry.metadata, null, 2)}</pre>
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              {selectedEntry.executionId && (
                <Link
                  to={`/dashboard/executions/${selectedEntry.executionId}`}
                  onClick={() => setSelectedEntry(null)}
                  className="inline-flex h-9 items-center rounded-lg bg-navy-900 px-3.5 text-xs font-medium text-white hover:bg-indigo-950"
                >
                  Open Execution Details
                </Link>
              )}
              <SecondaryButton size="sm" onClick={() => setSelectedEntry(null)}>
                Close
              </SecondaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
