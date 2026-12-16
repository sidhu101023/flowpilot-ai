import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Globe,
  RotateCcw,
  Save,
  ServerCog,
  Shield,
  Users,
  Workflow,
} from 'lucide-react';
import { useAdminContext } from '@/app/providers/AdminContext';
import { PageHeader } from '@/components/admin/PageHeader';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { FormInput } from '@/components/forms/FormInput';
import { ConfirmationDialog } from '@/components/portal/ConfirmationDialog';
import { ErrorState } from '@/components/portal/ErrorState';
import { LoadingState } from '@/components/portal/LoadingState';
import { LANGUAGE_OPTIONS } from '@/constants/onboardingOptions';
import { adminService } from '@/services/api/adminService';
import { WORKFLOW_CATEGORIES } from '@/services/mock/portalMockData';
import type { PlatformRole, PlatformSettings } from '@/types/admin';
import type { PermissionTier } from '@/types/workflow';
import { formatDateTime } from '@/utils/formatters';

type SettingsSection = 'general' | 'users' | 'workflows' | 'security' | 'system';

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  icon: typeof Globe;
}> = [
  { id: 'general', label: 'General', icon: Globe },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'workflows', label: 'Workflows', icon: Workflow },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'system', label: 'System', icon: ServerCog },
];

export function PlatformSettingsPage() {
  const { hasPermission } = useAdminContext();
  const canManage = hasPermission('system_settings', 'manage');

  const [savedSettings, setSavedSettings] = useState<PlatformSettings | null>(null);
  const [draft, setDraft] = useState<PlatformSettings | null>(null);
  const [roles, setRoles] = useState<PlatformRole[]>([]);
  const [activeSection, setActiveSection] = useState<SettingsSection>('general');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settings, roleList] = await Promise.all([
        adminService.getPlatformSettings(),
        adminService.listRoles(),
      ]);
      setSavedSettings(settings);
      setDraft(JSON.parse(JSON.stringify(settings)) as PlatformSettings);
      setRoles(roleList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load platform settings.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const hasUnsavedChanges = Boolean(
    savedSettings && draft && JSON.stringify(savedSettings) !== JSON.stringify(draft)
  );

  const validateDraft = (d: PlatformSettings): string | null => {
    if (d.general.platformName.trim().length < 2) {
      return 'Platform name must be at least 2 characters.';
    }
    if (d.users.minPasswordLength < 8 || d.users.minPasswordLength > 64) {
      return 'Minimum password length must be between 8 and 64 characters.';
    }
    if (d.workflows.maxConcurrentExecutions < 1) {
      return 'Max concurrent executions must be at least 1.';
    }
    if (d.workflows.executionTimeoutSec < 10) {
      return 'Execution timeout must be at least 10 seconds.';
    }
    if (d.workflows.allowedCategories.length === 0) {
      return 'Select at least one allowed workflow category.';
    }
    if (d.security.sessionTimeoutMinutes < 5) {
      return 'Session timeout must be at least 5 minutes.';
    }
    if (d.system.maxUploadSizeMb < 1) {
      return 'Max upload size must be at least 1 MB.';
    }
    return null;
  };

  const requestSave = () => {
    if (!draft) return;
    const err = validateDraft(draft);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);

    const sensitiveChanged =
      savedSettings &&
      (savedSettings.system.maintenanceMode !== draft.system.maintenanceMode ||
        JSON.stringify(savedSettings.security) !== JSON.stringify(draft.security) ||
        savedSettings.users.registrationEnabled !== draft.users.registrationEnabled);

    if (sensitiveChanged) {
      setConfirmSaveOpen(true);
    } else {
      void executeSave();
    }
  };

  const executeSave = async () => {
    if (!draft) return;
    setSaving(true);
    setValidationError(null);
    setNotice(null);
    try {
      const updated = await adminService.updatePlatformSettings(draft);
      setSavedSettings(updated);
      setDraft(JSON.parse(JSON.stringify(updated)) as PlatformSettings);
      setConfirmSaveOpen(false);
      setNotice('Platform settings saved and recorded in the audit log.');
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to save platform settings.'
      );
      setConfirmSaveOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCancelChanges = () => {
    if (!savedSettings) return;
    setDraft(JSON.parse(JSON.stringify(savedSettings)) as PlatformSettings);
    setValidationError(null);
    setNotice('Reverted unsaved settings changes.');
  };

  const handleConfirmReset = async () => {
    setSaving(true);
    setValidationError(null);
    try {
      const reset = await adminService.resetPlatformSettings();
      setSavedSettings(reset);
      setDraft(JSON.parse(JSON.stringify(reset)) as PlatformSettings);
      setConfirmResetOpen(false);
      setNotice('Platform settings have been reset to defaults.');
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to reset settings.'
      );
      setConfirmResetOpen(false);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading platform settings..." />;
  if (error || !draft) {
    return (
      <ErrorState
        message={error ?? 'Failed to load settings.'}
        onRetry={() => void loadSettings()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings"
        description="Configure global identity, registration rules, workflow execution limits, security policies, and system controls."
        badge={
          <span className="text-xs text-slate-500">
            Last updated {formatDateTime(draft.updatedAt)} by {draft.updatedBy}
          </span>
        }
        actions={
          canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton
                size="sm"
                onClick={() => setConfirmResetOpen(true)}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              >
                Reset Defaults
              </SecondaryButton>
              <SecondaryButton
                size="sm"
                disabled={!hasUnsavedChanges}
                onClick={handleCancelChanges}
              >
                Cancel
              </SecondaryButton>
              <PrimaryButton
                size="sm"
                disabled={!hasUnsavedChanges}
                isLoading={saving}
                onClick={requestSave}
                leftIcon={<Save className="h-3.5 w-3.5" />}
              >
                Save Settings
              </PrimaryButton>
            </div>
          )
        }
      />

      {notice && (
        <AlertBanner variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </AlertBanner>
      )}
      {validationError && (
        <AlertBanner variant="error" onDismiss={() => setValidationError(null)}>
          {validationError}
        </AlertBanner>
      )}
      {draft.system.maintenanceMode && (
        <AlertBanner variant="warning" title="Maintenance Mode Active">
          New workflow launches and standard user portal sessions are currently
          restricted by maintenance mode.
        </AlertBanner>
      )}

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-subtle">
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => setActiveSection(sec.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {sec.label}
            </button>
          );
        })}
      </div>

      {/* Section Content */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle">
        {activeSection === 'general' && (
          <div className="grid gap-5 max-w-2xl">
            <FormInput
              label="Platform Name"
              value={draft.general.platformName}
              disabled={!canManage}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  general: { ...draft.general, platformName: e.target.value },
                })
              }
            />
            <label className="block space-y-1.5">
              <span className="block text-sm font-medium text-slate-700">
                Platform Description
              </span>
              <textarea
                rows={3}
                disabled={!canManage}
                value={draft.general.platformDescription}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    general: {
                      ...draft.general,
                      platformDescription: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="block text-sm font-medium text-slate-700">
                  Logo Configuration
                </span>
                <select
                  disabled={!canManage}
                  value={draft.general.logoPreset}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      general: {
                        ...draft.general,
                        logoPreset: e.target.value as 'default' | 'minimal' | 'monogram',
                      },
                    })
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="default">FlowPilot Brand Mark</option>
                  <option value="minimal">Minimal Wordmark</option>
                  <option value="monogram">FP Monogram</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="block text-sm font-medium text-slate-700">
                  Default Language
                </span>
                <select
                  disabled={!canManage}
                  value={draft.general.defaultLanguage}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      general: { ...draft.general, defaultLanguage: e.target.value },
                    })
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <FormInput
              label="Default Timezone"
              value={draft.general.timezone}
              disabled={!canManage}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  general: { ...draft.general, timezone: e.target.value },
                })
              }
            />
          </div>
        )}

        {activeSection === 'users' && (
          <div className="grid gap-5 max-w-2xl">
            <label className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Allow Public Registration
                </p>
                <p className="text-xs text-slate-500">
                  Allow new students and developers to create accounts on /register.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!canManage}
                checked={draft.users.registrationEnabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    users: { ...draft.users, registrationEnabled: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-sm font-medium text-slate-700">
                Default New User Role
              </span>
              <select
                disabled={!canManage}
                value={draft.users.defaultRoleId}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    users: { ...draft.users, defaultRoleId: e.target.value },
                  })
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput
                label="Minimum Password Length"
                type="number"
                min={8}
                max={64}
                disabled={!canManage}
                value={String(draft.users.minPasswordLength)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    users: {
                      ...draft.users,
                      minPasswordLength: Number(e.target.value) || 8,
                    },
                  })
                }
              />
              <FormInput
                label="Auto-Suspend Inactive Days"
                type="number"
                min={30}
                max={730}
                disabled={!canManage}
                value={String(draft.users.autoSuspendInactiveDays)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    users: {
                      ...draft.users,
                      autoSuspendInactiveDays: Number(e.target.value) || 180,
                    },
                  })
                }
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                disabled={!canManage}
                checked={draft.users.requireEmailVerification}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    users: {
                      ...draft.users,
                      requireEmailVerification: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <span>Require email verification before running cloud workflows</span>
            </label>
          </div>
        )}

        {activeSection === 'workflows' && (
          <div className="grid gap-5 max-w-2xl">
            <div className="grid gap-4 sm:grid-cols-3">
              <FormInput
                label="Max Concurrent Runs"
                type="number"
                min={1}
                disabled={!canManage}
                value={String(draft.workflows.maxConcurrentExecutions)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    workflows: {
                      ...draft.workflows,
                      maxConcurrentExecutions: Number(e.target.value) || 1,
                    },
                  })
                }
              />
              <FormInput
                label="Daily Runs / User"
                type="number"
                min={1}
                disabled={!canManage}
                value={String(draft.workflows.maxDailyExecutionsPerUser)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    workflows: {
                      ...draft.workflows,
                      maxDailyExecutionsPerUser: Number(e.target.value) || 1,
                    },
                  })
                }
              />
              <FormInput
                label="Execution Timeout (sec)"
                type="number"
                min={10}
                disabled={!canManage}
                value={String(draft.workflows.executionTimeoutSec)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    workflows: {
                      ...draft.workflows,
                      executionTimeoutSec: Number(e.target.value) || 60,
                    },
                  })
                }
              />
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">
                Allowed Workflow Categories
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {WORKFLOW_CATEGORIES.map((category) => {
                  const checked =
                    draft.workflows.allowedCategories.includes(category);
                  return (
                    <label
                      key={category}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? draft.workflows.allowedCategories.filter(
                                (c) => c !== category
                              )
                            : [...draft.workflows.allowedCategories, category];
                          setDraft({
                            ...draft,
                            workflows: {
                              ...draft.workflows,
                              allowedCategories: next,
                            },
                          });
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                      <span>{category}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeSection === 'security' && (
          <div className="grid gap-5 max-w-2xl">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput
                label="Session Timeout (minutes)"
                type="number"
                min={5}
                disabled={!canManage}
                value={String(draft.security.sessionTimeoutMinutes)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    security: {
                      ...draft.security,
                      sessionTimeoutMinutes: Number(e.target.value) || 60,
                    },
                  })
                }
              />
              <FormInput
                label="Max Concurrent Sessions"
                type="number"
                min={1}
                disabled={!canManage}
                value={String(draft.security.maxConcurrentSessions)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    security: {
                      ...draft.security,
                      maxConcurrentSessions: Number(e.target.value) || 5,
                    },
                  })
                }
              />
            </div>

            <label className="block space-y-1.5">
              <span className="block text-sm font-medium text-slate-700">
                Default Workflow Permission Tier
              </span>
              <select
                disabled={!canManage}
                value={draft.security.defaultPermissionTier}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    security: {
                      ...draft.security,
                      defaultPermissionTier: e.target.value as PermissionTier,
                    },
                  })
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="read-only">Read-Only</option>
                <option value="approval-gated">Approval-Gated</option>
                <option value="sandboxed">Sandboxed</option>
              </select>
            </label>

            <div className="space-y-3">
              {[
                {
                  key: 'requireMfaForAdmins' as const,
                  title: 'Require MFA for Administrators',
                  desc: 'Enforce multi-factor verification for Super Admin and Org Admin accounts.',
                },
                {
                  key: 'requireApprovalForDestructive' as const,
                  title: 'Require Explicit Approval for Destructive Actions',
                  desc: 'Block automatic file deletion or overwrite steps without user confirmation.',
                },
                {
                  key: 'requireApprovalForExternalApi' as const,
                  title: 'Require Approval for External API Calls',
                  desc: 'Gate outbound webhook and external network requests.',
                },
                {
                  key: 'allowOAuthLogin' as const,
                  title: 'Allow External OAuth Sign-In',
                  desc: 'Enable Google OAuth login when backend identity provider is configured.',
                },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {toggle.title}
                    </p>
                    <p className="text-xs text-slate-500">{toggle.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!canManage}
                    checked={draft.security[toggle.key]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        security: {
                          ...draft.security,
                          [toggle.key]: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {activeSection === 'system' && (
          <div className="grid gap-5 max-w-2xl">
            <label className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/40 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Maintenance Mode
                </p>
                <p className="text-xs text-slate-600">
                  Temporarily pause new workflow executions while keeping Admin Portal
                  accessible.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!canManage}
                checked={draft.system.maintenanceMode}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    system: { ...draft.system, maintenanceMode: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-amber-600"
              />
            </label>

            <FormInput
              label="Maintenance Notice Message"
              disabled={!canManage}
              value={draft.system.maintenanceMessage}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  system: { ...draft.system, maintenanceMessage: e.target.value },
                })
              }
            />

            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <label className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Bell className="h-4 w-4 text-slate-500" />
                  Platform Notification Banner
                </span>
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={draft.system.platformBannerEnabled}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      system: {
                        ...draft.system,
                        platformBannerEnabled: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
              </label>
              <FormInput
                label="Banner Text"
                disabled={!canManage}
                value={draft.system.platformBannerText}
                placeholder="e.g., Scheduled Rings runtime maintenance this Sunday 02:00 UTC."
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    system: { ...draft.system, platformBannerText: e.target.value },
                  })
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput
                label="Max File Upload Size (MB)"
                type="number"
                min={1}
                disabled={!canManage}
                value={String(draft.system.maxUploadSizeMb)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    system: {
                      ...draft.system,
                      maxUploadSizeMb: Number(e.target.value) || 25,
                    },
                  })
                }
              />
              <FormInput
                label="Max Steps per Workflow"
                type="number"
                min={1}
                disabled={!canManage}
                value={String(draft.system.maxWorkflowSteps)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    system: {
                      ...draft.system,
                      maxWorkflowSteps: Number(e.target.value) || 20,
                    },
                  })
                }
              />
            </div>
          </div>
        )}
      </div>

      <ConfirmationDialog
        isOpen={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        onConfirm={() => void executeSave()}
        variant="primary"
        isLoading={saving}
        title="Confirm Sensitive Platform Changes"
        description="You modified security, registration, or maintenance mode policies. These changes affect all organizations and users immediately."
        confirmLabel="Apply Settings"
      />

      <ConfirmationDialog
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => void handleConfirmReset()}
        variant="danger"
        isLoading={saving}
        title="Reset Platform Settings"
        description="Restore all General, User, Workflow, Security, and System settings back to FlowPilot AI factory defaults?"
        confirmLabel="Reset to Defaults"
      />
    </div>
  );
}
