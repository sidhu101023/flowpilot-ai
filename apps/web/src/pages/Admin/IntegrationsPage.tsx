import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  PlugZap,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { useAdminContext } from '@/app/providers/AdminContext';
import { PageHeader } from '@/components/admin/PageHeader';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { FormInput } from '@/components/forms/FormInput';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { SearchBar } from '@/components/portal/SearchBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { adminService } from '@/services/api/adminService';
import type { AdminIntegration, IntegrationCategory } from '@/types/admin';
import { formatRelativeTime } from '@/utils/formatters';

const CATEGORIES: IntegrationCategory[] = [
  'AI Providers',
  'Local AI Models',
  'File System Tools',
  'Desktop Applications',
  'External APIs',
  'Rings Integration',
];

export function IntegrationsPage() {
  const { hasPermission } = useAdminContext();
  const canEdit = hasPermission('integrations', 'edit');
  const canManage = hasPermission('integrations', 'manage');

  const [integrations, setIntegrations] = useState<AdminIntegration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Configure Modal
  const [configTarget, setConfigTarget] = useState<AdminIntegration | null>(null);
  const [endpointUrl, setEndpointUrl] = useState('');
  const [modelName, setModelName] = useState('');
  const [secretInput, setSecretInput] = useState('');
  const [clearSecret, setClearSecret] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  const loadIntegrations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminService.listIntegrations();
      setIntegrations(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load integrations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIntegrations();
  }, [loadIntegrations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return integrations.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.supportedTools.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [integrations, search, categoryFilter]);

  const handleToggle = async (item: AdminIntegration) => {
    setActionError(null);
    setNotice(null);
    try {
      const updated = await adminService.toggleIntegration(item.id, !item.enabled);
      setIntegrations((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      setNotice(
        `${updated.name} has been ${updated.enabled ? 'enabled' : 'disabled'}.`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to toggle integration.'
      );
    }
  };

  const openConfigModal = (item: AdminIntegration) => {
    setConfigTarget(item);
    setEndpointUrl(item.endpointUrl ?? '');
    setModelName(item.modelName ?? '');
    setSecretInput('');
    setClearSecret(false);
    setActionError(null);
  };

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    if (!configTarget) return;
    setSavingConfig(true);
    setActionError(null);
    try {
      const updated = await adminService.configureIntegration(configTarget.id, {
        endpointUrl,
        modelName,
        secretInput: secretInput || undefined,
        clearSecret,
      });
      setIntegrations((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      setNotice(`Saved configuration for ${updated.name}.`);
      setConfigTarget(null);
      setSecretInput('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update integration.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  if (loading) return <LoadingState label="Loading integrations and tool adapters..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadIntegrations()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations & Tools"
        description="Configure AI providers, local model runtimes, file system tools, desktop connectors, external APIs, and Rings integration readiness."
      />

      <AlertBanner variant="info" title="Zero-Exposure Credential Policy">
        API keys, passwords, and tokens are write-only and never returned or exposed in
        the browser. Integrations start unconfigured until credentials or endpoints are
        verified.
      </AlertBanner>

      {notice && (
        <AlertBanner variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </AlertBanner>
      )}
      {actionError && (
        <AlertBanner variant="error" onDismiss={() => setActionError(null)}>
          {actionError}
        </AlertBanner>
      )}

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle sm:flex-row sm:items-center sm:justify-between">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search providers, local models, or tools..."
          className="w-full sm:max-w-sm"
        />
        <FilterDropdown
          label="Category"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: 'all', label: 'All Categories' },
            ...CATEGORIES.map((c) => ({ value: c, label: c })),
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<PlugZap className="h-5 w-5" />}
          title="No matching integrations"
          description="Try another search query or category filter."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle transition-all hover:border-slate-300 hover:shadow-card"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                      {item.category}
                    </span>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                      {item.name}
                    </h3>
                  </div>
                  <StatusBadge status={item.status} />
                </div>

                <p className="text-xs leading-relaxed text-slate-600">
                  {item.description}
                </p>

                {item.lastError && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{item.lastError}</span>
                  </div>
                )}

                <div className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs">
                  {item.endpointUrl && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Endpoint</span>
                      <span className="truncate font-mono text-[11px] text-slate-700">
                        {item.endpointUrl}
                      </span>
                    </div>
                  )}
                  {item.modelName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Model</span>
                      <span className="truncate font-mono text-[11px] text-slate-700">
                        {item.modelName}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Credentials</span>
                    {item.requiresSecret ? (
                      item.hasSecretConfigured ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-emerald-700">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {item.maskedCredentialHint ?? '••••••••'}
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-amber-700">
                          Not Configured
                        </span>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                        <CheckCircle2 className="h-3 w-3 text-slate-400" />
                        No Secret Required
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Last Sync</span>
                    <span className="text-[11px] text-slate-600">
                      {formatRelativeTime(item.lastSyncAt)}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-medium text-slate-500">
                    Supported Tools
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {item.supportedTools.map((tool) => (
                      <span
                        key={tool}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600"
                      >
                        {tool}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                {canEdit ? (
                  <SecondaryButton
                    size="sm"
                    onClick={() => openConfigModal(item)}
                    leftIcon={<Settings2 className="h-3.5 w-3.5" />}
                  >
                    Configure
                  </SecondaryButton>
                ) : (
                  <span className="text-xs text-slate-400">Read-only</span>
                )}

                {canManage && (
                  <button
                    type="button"
                    onClick={() => void handleToggle(item)}
                    className={`inline-flex h-8 items-center rounded-lg px-3 text-xs font-semibold transition-colors ${
                      item.enabled
                        ? 'border border-slate-200 bg-white text-slate-700 hover:bg-rose-50 hover:text-rose-700'
                        : 'bg-navy-900 text-white hover:bg-indigo-950'
                    }`}
                  >
                    {item.enabled ? 'Disable' : 'Enable'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Configure Integration Modal */}
      <Modal
        isOpen={Boolean(configTarget)}
        onClose={() => {
          setConfigTarget(null);
          setSecretInput('');
        }}
        title={`Configure ${configTarget?.name ?? 'Integration'}`}
        subtitle={configTarget?.category}
      >
        {configTarget && (
          <form onSubmit={handleSaveConfig} className="space-y-4">
            <FormInput
              label="Endpoint / Base URL"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              placeholder="https://..."
            />

            {(configTarget.category === 'AI Providers' ||
              configTarget.category === 'Local AI Models') && (
              <FormInput
                label="Default Model"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                placeholder="e.g., gemini-2.5-flash or llama3.2:latest"
              />
            )}

            {configTarget.requiresSecret && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <FormInput
                  label="API Key / Secret Token (Write-Only)"
                  type="password"
                  autoComplete="new-password"
                  value={secretInput}
                  onChange={(e) => {
                    setSecretInput(e.target.value);
                    if (e.target.value) setClearSecret(false);
                  }}
                  leftIcon={<KeyRound className="h-4 w-4" />}
                  placeholder={
                    configTarget.hasSecretConfigured
                      ? `Current key masked (${configTarget.maskedCredentialHint ?? '••••'}) — enter to rotate`
                      : 'Paste provider key (never displayed back)'
                  }
                  hint="Credentials are sent securely and only a masked status indicator is retained."
                />
                {configTarget.hasSecretConfigured && (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-rose-700">
                    <input
                      type="checkbox"
                      checked={clearSecret}
                      onChange={(e) => {
                        setClearSecret(e.target.checked);
                        if (e.target.checked) setSecretInput('');
                      }}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600"
                    />
                    <span>Revoke stored credential</span>
                  </label>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <SecondaryButton size="sm" onClick={() => setConfigTarget(null)}>
                Cancel
              </SecondaryButton>
              <PrimaryButton type="submit" size="sm" isLoading={savingConfig}>
                Save Configuration
              </PrimaryButton>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
