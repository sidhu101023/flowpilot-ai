import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  HardDrive,
  HeartPulse,
  RefreshCw,
  Server,
} from 'lucide-react';
import { PageHeader } from '@/components/admin/PageHeader';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { ErrorState } from '@/components/portal/ErrorState';
import { LoadingState } from '@/components/portal/LoadingState';
import { ProgressBar } from '@/components/portal/ProgressBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { adminService } from '@/services/api/adminService';
import type { SystemHealthSnapshot } from '@/types/admin';
import { formatDateTime } from '@/utils/formatters';

export function SystemHealthPage() {
  const [health, setHealth] = useState<SystemHealthSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const snapshot = await adminService.getSystemHealth();
      setHealth(snapshot);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to probe system health.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth(false);
  }, [loadHealth]);

  if (loading) return <LoadingState label="Checking platform service health..." />;
  if (error || !health) {
    return (
      <ErrorState
        message={error ?? 'Failed to load health telemetry.'}
        onRetry={() => void loadHealth(false)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health"
        description="Monitor application services, infrastructure dependencies, resource utilization, and workflow engine queues."
        badge={
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] text-slate-600">
            Last check: {formatDateTime(health.checkedAt)}
          </span>
        }
        actions={
          <SecondaryButton
            size="sm"
            onClick={() => void loadHealth(true)}
            disabled={refreshing}
            leftIcon={
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            }
          >
            {refreshing ? 'Refreshing...' : 'Refresh Telemetry'}
          </SecondaryButton>
        }
      />

      {!health.isLiveTelemetry && (
        <AlertBanner variant="warning" title="Monitoring Endpoint Not Configured">
          {health.notice}
        </AlertBanner>
      )}

      {/* Application Health */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
          <HeartPulse className="h-4 w-4 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Application Health
          </h2>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {health.application.map((svc) => (
            <div
              key={svc.id}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{svc.name}</h3>
                <StatusBadge status={svc.status} />
              </div>
              <p className="mt-1.5 text-xs text-slate-600">{svc.summary}</p>
              <p className="mt-2 font-mono text-[11px] text-slate-500">
                API Response Time:{' '}
                {svc.responseTimeMs !== undefined
                  ? `${svc.responseTimeMs} ms`
                  : 'Unavailable'}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Infrastructure & Resource Usage */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-7">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
            <Server className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Infrastructure
            </h2>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {health.infrastructure.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    {item.name}
                  </span>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-1.5 text-xs text-slate-500">{item.summary}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
            <Cpu className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Resource Usage
            </h2>
          </div>
          <div className="mt-4 space-y-3.5">
            {health.resources.map((res) => (
              <div
                key={res.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <HardDrive className="h-3.5 w-3.5 text-slate-400" />
                    {res.label}
                  </span>
                  <StatusBadge status={res.status} />
                </div>
                {res.valuePercent !== undefined ? (
                  <div className="mt-2.5">
                    <ProgressBar value={res.valuePercent} showLabel />
                    {(res.usedLabel || res.totalLabel) && (
                      <p className="mt-1 font-mono text-[11px] text-slate-500">
                        {res.usedLabel} / {res.totalLabel}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">{res.note}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Workflow Engine & Error Summaries */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Workflow Engine
              </h2>
            </div>
            <StatusBadge status={health.workflowEngine.queueStatus} />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 p-3 text-center">
              <p className="text-[11px] text-slate-500">Running</p>
              <p className="mt-1 font-mono text-xl font-bold text-blue-700">
                {health.workflowEngine.runningExecutions}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 text-center">
              <p className="text-[11px] text-slate-500">Failed Jobs</p>
              <p className="mt-1 font-mono text-xl font-bold text-rose-700">
                {health.workflowEngine.failedJobs}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 text-center">
              <p className="text-[11px] text-slate-500">Pending Jobs</p>
              <p className="mt-1 font-mono text-xl font-bold text-amber-700">
                {health.workflowEngine.pendingJobs}
              </p>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            {health.workflowEngine.queueNote}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle lg:col-span-6">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Recent Error Summaries
            </h2>
          </div>

          {health.recentErrors.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No execution or integration errors recorded.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {health.recentErrors.map((err) => (
                <li key={err.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {err.source}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {formatDateTime(err.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-rose-700">{err.message}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
