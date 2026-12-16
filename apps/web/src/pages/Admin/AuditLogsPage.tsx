import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Eye, Lock, ScrollText } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Modal } from '@/components/common/Modal';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { SearchBar } from '@/components/portal/SearchBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { adminService } from '@/services/api/adminService';
import type { AdminAuditLog } from '@/types/admin';
import { formatDateTime, triggerFileDownload } from '@/utils/formatters';

type DateRangeFilter = 'all' | 'today' | '7d' | '30d';

export function AuditLogsPage() {
  const [searchParams] = useSearchParams();

  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [eventTypeFilter, setEventTypeFilter] = useState('all');
  const [actorFilter, setActorFilter] = useState('all');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');

  const [inspectLog, setInspectLog] = useState<AdminAuditLog | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminService.listAuditLogs();
      setLogs(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const actorOptions = useMemo(() => {
    const unique = new Map<string, string>();
    for (const l of logs) {
      unique.set(l.actorEmail, `${l.actorName} (${l.actorEmail})`);
    }
    return Array.from(unique.entries()).map(([value, label]) => ({ value, label }));
  }, [logs]);

  const eventTypeOptions = useMemo(() => {
    const unique = new Map<string, string>();
    for (const l of logs) {
      unique.set(l.action, l.actionLabel);
    }
    return Array.from(unique.entries()).map(([value, label]) => ({ value, label }));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    return logs.filter((entry) => {
      if (eventTypeFilter !== 'all' && entry.action !== eventTypeFilter) return false;
      if (actorFilter !== 'all' && entry.actorEmail !== actorFilter) return false;
      if (dateRange !== 'all') {
        const ageHours = (now - new Date(entry.timestamp).getTime()) / 3600_000;
        if (dateRange === 'today' && ageHours > 24) return false;
        if (dateRange === '7d' && ageHours > 24 * 7) return false;
        if (dateRange === '30d' && ageHours > 24 * 30) return false;
      }
      if (q) {
        return (
          entry.id.toLowerCase().includes(q) ||
          entry.actorName.toLowerCase().includes(q) ||
          entry.actorEmail.toLowerCase().includes(q) ||
          entry.actionLabel.toLowerCase().includes(q) ||
          entry.resourceName.toLowerCase().includes(q) ||
          entry.details.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, search, eventTypeFilter, actorFilter, dateRange]);

  const handleExport = (format: 'json' | 'csv') => {
    const file = adminService.exportAuditLogs(filteredLogs, format);
    triggerFileDownload(file.filename, file.content, file.mimeType);
  };

  const columns: DataTableColumn<AdminAuditLog>[] = [
    {
      key: 'id',
      header: 'Event ID',
      sortable: true,
      sortValue: (l) => l.id,
      render: (l) => (
        <span className="font-mono text-xs font-semibold text-slate-700">
          {l.id}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      sortable: true,
      sortValue: (l) => l.actorName,
      render: (l) => (
        <div>
          <p className="text-xs font-semibold text-slate-900">{l.actorName}</p>
          <p className="text-[11px] text-slate-500">{l.actorEmail}</p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      sortable: true,
      sortValue: (l) => l.actionLabel,
      render: (l) => (
        <span className="text-xs font-medium text-slate-800">{l.actionLabel}</span>
      ),
    },
    {
      key: 'resource',
      header: 'Resource',
      sortable: true,
      sortValue: (l) => l.resourceName,
      render: (l) => (
        <div>
          <p className="text-xs font-medium text-slate-900">{l.resourceName}</p>
          <p className="text-[11px] uppercase tracking-wide text-slate-400">
            {l.resourceType}
          </p>
        </div>
      ),
    },
    {
      key: 'timestamp',
      header: 'Timestamp',
      sortable: true,
      sortValue: (l) => new Date(l.timestamp).getTime(),
      render: (l) => (
        <span className="whitespace-nowrap font-mono text-xs text-slate-500">
          {formatDateTime(l.timestamp)}
        </span>
      ),
    },
    {
      key: 'ipAddress',
      header: 'IP Address',
      render: (l) => (
        <span className="font-mono text-xs text-slate-500">
          {l.ipAddress ?? '—'}
        </span>
      ),
    },
    {
      key: 'result',
      header: 'Result',
      sortable: true,
      sortValue: (l) => l.result,
      render: (l) => <StatusBadge status={l.result} />,
    },
    {
      key: 'details',
      header: 'Details',
      align: 'right',
      render: (l) => (
        <button
          type="button"
          onClick={() => setInspectLog(l)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Eye className="h-3.5 w-3.5" />
          Inspect
        </button>
      ),
    },
  ];

  if (loading) return <LoadingState label="Loading platform audit logs..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadLogs()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Transparent, append-only record of authentication, user governance, workflow lifecycle, approval, and configuration events."
        actions={
          <div className="flex items-center gap-2">
            <SecondaryButton
              size="sm"
              onClick={() => handleExport('csv')}
              leftIcon={<Download className="h-3.5 w-3.5" />}
            >
              Export CSV
            </SecondaryButton>
            <SecondaryButton
              size="sm"
              onClick={() => handleExport('json')}
              leftIcon={<Download className="h-3.5 w-3.5" />}
            >
              Export JSON
            </SecondaryButton>
          </div>
        }
      />

      <AlertBanner variant="info" title="Immutable Audit Trail">
        Audit records are append-only and cannot be modified or deleted through the
        Admin Portal.
      </AlertBanner>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle xl:flex-row xl:items-center xl:justify-between">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by event ID, actor, action, or resource..."
          className="w-full xl:max-w-sm"
        />
        <div className="flex flex-wrap items-center gap-3">
          <FilterDropdown
            label="Event"
            value={eventTypeFilter}
            onChange={setEventTypeFilter}
            options={[{ value: 'all', label: 'All Events' }, ...eventTypeOptions]}
          />
          <FilterDropdown
            label="Actor"
            value={actorFilter}
            onChange={setActorFilter}
            options={[{ value: 'all', label: 'All Actors' }, ...actorOptions]}
          />
          <FilterDropdown
            label="Date"
            value={dateRange}
            onChange={(v) => setDateRange(v as DateRangeFilter)}
            options={[
              { value: 'all', label: 'All Time' },
              { value: 'today', label: 'Last 24 Hours' },
              { value: '7d', label: 'Last 7 Days' },
              { value: '30d', label: 'Last 30 Days' },
            ]}
          />
        </div>
      </div>

      <DataTable
        data={filteredLogs}
        columns={columns}
        rowKey={(l) => l.id}
        initialSortKey="timestamp"
        initialSortDir="desc"
        headerBanner={
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              Immutable Platform Audit Log (Read-Only)
            </span>
            <span className="font-mono">{filteredLogs.length} events</span>
          </div>
        }
        emptyState={
          <EmptyState
            icon={<ScrollText className="h-5 w-5" />}
            title="No matching audit events"
            description="Adjust your search query or filters to inspect recorded events."
          />
        }
      />

      {/* Event Details Modal */}
      <Modal
        isOpen={Boolean(inspectLog)}
        onClose={() => setInspectLog(null)}
        title={inspectLog ? `${inspectLog.actionLabel} (${inspectLog.id})` : ''}
        subtitle={inspectLog ? formatDateTime(inspectLog.timestamp) : undefined}
        maxWidthClass="max-w-xl"
      >
        {inspectLog && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  {inspectLog.actorName}
                </p>
                <p className="font-mono text-[11px] text-slate-500">
                  {inspectLog.actorEmail}
                </p>
              </div>
              <StatusBadge status={inspectLog.result} size="md" />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Resource</p>
                <p className="mt-1 text-xs font-semibold text-slate-900">
                  {inspectLog.resourceName}
                </p>
                <p className="text-[11px] uppercase text-slate-400">
                  {inspectLog.resourceType} {inspectLog.resourceId ?? ''}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">IP Address</p>
                <p className="mt-1 font-mono text-xs text-slate-800">
                  {inspectLog.ipAddress ?? 'Not recorded'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Event Description
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                {inspectLog.details}
              </p>
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              Immutable audit record — read-only integrity enforced.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
