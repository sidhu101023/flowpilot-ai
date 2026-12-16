import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Bell,
  Cpu,
  KeyRound,
  Link2,
  Monitor,
  Shield,
  Sliders,
  Upload,
  User,
} from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { ErrorState } from '@/components/portal/ErrorState';
import { LoadingState } from '@/components/portal/LoadingState';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { LANGUAGE_OPTIONS } from '@/constants/onboardingOptions';
import { useAuth } from '@/hooks/useAuth';
import { settingsService } from '@/services/api/settingsService';
import type { AiProviderKey, UserSettings } from '@/types/settings';
import { formatRelativeTime } from '@/utils/formatters';
import { validateFullName, validateRegistrationPassword } from '@/utils/validation';

type SettingsTab =
  | 'profile'
  | 'preferences'
  | 'ai'
  | 'security'
  | 'integrations'
  | 'notifications';

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof User }> = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'preferences', label: 'Preferences', icon: Sliders },
  { id: 'ai', label: 'AI Providers', icon: Cpu },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'integrations', label: 'Integrations', icon: Link2 },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { updateUserProfile } = useAuth();

  const initialTab = (searchParams.get('tab') as SettingsTab) || 'profile';
  const [activeTab, setActiveTab] = useState<SettingsTab>(
    TABS.some((t) => t.id === initialTab) ? initialTab : 'profile'
  );

  useEffect(() => {
    const paramTab = searchParams.get('tab') as SettingsTab | null;
    if (paramTab && TABS.some((t) => t.id === paramTab)) {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Profile form state
  const [fullName, setFullName] = useState('');
  const [roleLabel, setRoleLabel] = useState('');
  const [bio, setBio] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | undefined>(undefined);

  // AI provider key write-only input (never persisted or echoed)
  const [apiKeyDraft, setApiKeyDraft] = useState('');

  // Security password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const hydrate = useCallback((data: UserSettings) => {
    setSettings(data);
    setFullName(data.profile.fullName);
    setRoleLabel(data.profile.roleLabel);
    setBio(data.profile.bio ?? '');
    setAvatarDataUrl(data.profile.avatarDataUrl);
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await settingsService.getSettings();
      hydrate(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, [hydrate]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const switchTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    setError(null);
    setNotice(null);
    setSearchParams({ tab }, { replace: true });
  };

  const handleAvatarChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      setError('Profile image must be 1 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const nameErr = validateFullName(fullName);
    if (nameErr) {
      setError(nameErr);
      return;
    }

    setSaving(true);
    try {
      const updated = await settingsService.updateProfile({
        fullName: fullName.trim(),
        roleLabel: roleLabel.trim(),
        bio: bio.trim(),
        avatarDataUrl,
      });
      hydrate(updated);
      updateUserProfile({
        fullName: updated.profile.fullName,
        avatarDataUrl: updated.profile.avatarDataUrl,
      });
      setNotice('Profile settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePreferencePatch = async (
    patch: Partial<UserSettings['preferences']>
  ) => {
    setError(null);
    try {
      const updated = await settingsService.updatePreferences(patch);
      setSettings(updated);
      setNotice('Preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update preferences.');
    }
  };

  const handleNotificationPatch = async (
    patch: Partial<UserSettings['notifications']>
  ) => {
    setError(null);
    try {
      const updated = await settingsService.updateNotifications(patch);
      setSettings(updated);
      setNotice('Notification preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update notifications.');
    }
  };

  const handleSelectAiProvider = async (
    providerId: AiProviderKey,
    model: string,
    executionLocation: UserSettings['aiSettings']['executionLocation']
  ) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await settingsService.selectAiProvider(
        providerId,
        model,
        executionLocation
      );
      setSettings(updated);
      setNotice('Active AI provider configuration updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update AI provider.');
    }
  };

  const handleSubmitProviderKey = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setError(null);
    setNotice(null);

    if (!apiKeyDraft.trim()) {
      setError('Enter a provider API key before submitting.');
      return;
    }

    setSaving(true);
    try {
      const res = await settingsService.configureProviderKey(
        settings.aiSettings.selectedProvider,
        apiKeyDraft
      );
      setApiKeyDraft('');
      setSettings(res.settings);
      setNotice(res.notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to configure key.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const pwErr = validateRegistrationPassword(newPassword);
    if (pwErr) {
      setError(pwErr);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await settingsService.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setError(null);
    setNotice(null);
    try {
      const updated = await settingsService.revokeOtherSessions();
      setSettings(updated);
      setNotice('Logged out from all other sessions.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke sessions.');
    }
  };

  const handleToggleIntegration = async (integrationId: string) => {
    setError(null);
    try {
      const updated = await settingsService.toggleIntegration(integrationId);
      setSettings(updated);
      setNotice('Integration status updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update integration.');
    }
  };

  if (loading) return <LoadingState label="Loading account settings..." />;
  if (error && !settings) {
    return <ErrorState message={error} onRetry={() => void loadSettings()} />;
  }
  if (!settings) return null;

  const activeProvider =
    settings.aiSettings.providers.find(
      (p) => p.id === settings.aiSettings.selectedProvider
    ) ?? settings.aiSettings.providers[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your profile, AI model providers, security sessions, integrations, and
          alerts.
        </p>
      </div>

      {/* Horizontal / scrollable section tabs */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-subtle"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                active
                  ? 'bg-navy-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {notice && <AlertBanner variant="info">{notice}</AlertBanner>}

      {/* A. PROFILE SETTINGS */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-6"
        >
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">Profile Settings</h2>
            <p className="text-xs text-slate-500">
              Update your display name, role, and profile picture across FlowPilot AI.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {avatarDataUrl ? (
              <img
                src={avatarDataUrl}
                alt={fullName}
                className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-navy-900 text-lg font-semibold text-white">
                {(fullName || 'FP').slice(0, 2).toUpperCase()}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5" />
                Upload Picture
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarChange}
                />
              </label>
              <p className="text-[11px] text-slate-500">PNG or JPG up to 1 MB.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Email Address
              </label>
              <input
                type="email"
                value={settings.profile.email}
                disabled
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                User Role
              </label>
              <input
                type="text"
                value={roleLabel}
                onChange={(e) => setRoleLabel(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Workspace Goals / Bio
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <PrimaryButton type="submit" isLoading={saving} loadingText="Saving...">
              Save Profile
            </PrimaryButton>
          </div>
        </form>
      )}

      {/* B. PREFERENCES */}
      {activeTab === 'preferences' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Workspace Preferences
            </h2>
            <p className="text-xs text-slate-500">
              Customize language, dashboard defaults, and safety gates.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Theme</label>
              <input
                type="text"
                disabled
                value="Light (FlowPilot Standard)"
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Language
              </label>
              <select
                value={settings.preferences.language}
                onChange={(e) =>
                  void handlePreferencePatch({ language: e.target.value })
                }
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Default My Workflows View
              </label>
              <select
                value={settings.preferences.defaultWorkflowView}
                onChange={(e) =>
                  void handlePreferencePatch({
                    defaultWorkflowView: e.target.value as 'grid' | 'list',
                  })
                }
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm"
              >
                <option value="grid">Grid View</option>
                <option value="list">Table / List View</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Preview execution plan before run
                </p>
                <p className="text-xs text-slate-500">
                  Show step breakdown and permissions summary prior to starting runs.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.preferences.previewPlanBeforeRun}
                onChange={(e) =>
                  void handlePreferencePatch({
                    previewPlanBeforeRun: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Require explicit approval for sensitive actions
                </p>
                <p className="text-xs text-slate-500">
                  Pause before file writes, overwrites, deletions, or commands.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.preferences.requireApprovalForSensitiveActions}
                onChange={(e) =>
                  void handlePreferencePatch({
                    requireApprovalForSensitiveActions: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
            </label>
          </div>
        </div>
      )}

      {/* C. AI PROVIDER SETTINGS */}
      {activeTab === 'ai' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  AI Provider &amp; Model Routing
                </h2>
                <p className="text-xs text-slate-500">
                  Select your preferred provider and model. Supported architecture includes
                  Gemini, Groq, OpenRouter, OpenAI, Anthropic, and local Ollama/Rings models.
                </p>
              </div>
              <StatusBadge
                status={
                  activeProvider.status === 'connected' ||
                  activeProvider.status === 'configured'
                    ? 'connected'
                    : 'warning'
                }
                label={activeProvider.status.replace('_', ' ')}
              />
            </div>

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {settings.aiSettings.providers.map((provider) => {
                const selected =
                  settings.aiSettings.selectedProvider === provider.id;
                return (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() =>
                      void handleSelectAiProvider(
                        provider.id,
                        provider.selectedModel,
                        settings.aiSettings.executionLocation
                      )
                    }
                    className={`rounded-2xl border p-4 text-left transition-all ${
                      selected
                        ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {provider.name}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                        {provider.executionMode}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600">
                      {provider.description}
                    </p>
                    <p className="mt-2 font-mono text-[11px] text-slate-500">
                      Status: {provider.status.replace('_', ' ')}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Selected Model ({activeProvider.name})
                </label>
                <select
                  value={settings.aiSettings.selectedModel}
                  onChange={(e) =>
                    void handleSelectAiProvider(
                      activeProvider.id,
                      e.target.value,
                      settings.aiSettings.executionLocation
                    )
                  }
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm"
                >
                  {activeProvider.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Execution Location
                </label>
                <select
                  value={settings.aiSettings.executionLocation}
                  onChange={(e) =>
                    void handleSelectAiProvider(
                      activeProvider.id,
                      settings.aiSettings.selectedModel,
                      e.target.value as UserSettings['aiSettings']['executionLocation']
                    )
                  }
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm"
                >
                  <option value="hybrid">Hybrid (Recommended)</option>
                  <option value="local">Local Only</option>
                  <option value="cloud">Cloud API</option>
                </select>
              </div>
            </div>
          </section>

          {activeProvider.requiresApiKey && (
            <form
              onSubmit={handleSubmitProviderKey}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-4"
            >
              <div className="flex items-start gap-3">
                <KeyRound className="mt-0.5 h-5 w-5 text-blue-600" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Connect {activeProvider.name} Credential (Write-Only)
                  </h3>
                  <p className="text-xs text-slate-500">
                    API keys are transmitted only to the FastAPI backend vault and are
                    never stored in browser storage or returned in frontend responses.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <input
                  type="password"
                  autoComplete="off"
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder={`Enter ${activeProvider.name} API key`}
                  className="h-10 min-w-[240px] flex-1 rounded-xl border border-slate-200 px-3.5 text-sm"
                />
                <PrimaryButton type="submit" isLoading={saving}>
                  Save Key Securely
                </PrimaryButton>
              </div>
            </form>
          )}
        </div>
      )}

      {/* D. SECURITY */}
      {activeTab === 'security' && (
        <div className="space-y-6">
          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900">
              Change Password
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Current Password
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <PrimaryButton type="submit" isLoading={saving}>
                Update Password
              </PrimaryButton>
            </div>
          </form>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Active Sessions
                </h2>
                <p className="text-xs text-slate-500">
                  Devices currently authenticated with your FlowPilot AI account.
                </p>
              </div>
              {settings.security.activeSessions.length > 1 && (
                <SecondaryButton size="sm" onClick={() => void handleRevokeOtherSessions()}>
                  Logout Other Sessions
                </SecondaryButton>
              )}
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {settings.security.activeSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <Monitor className="h-4 w-4 text-slate-500" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {sess.device}
                      </p>
                      <p className="text-xs text-slate-500">
                        {sess.location} • Active {formatRelativeTime(sess.lastActiveAt)}
                      </p>
                    </div>
                  </div>
                  {sess.isCurrent ? (
                    <StatusBadge status="active" label="Current Session" />
                  ) : (
                    <StatusBadge status="paused" label="Secondary" />
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* E. CONNECTED INTEGRATIONS */}
      {activeTab === 'integrations' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-4">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Connected Integrations
            </h2>
            <p className="text-xs text-slate-500">
              Manage runtime connectors. Integrations marked Coming Soon are scheduled
              for future backend releases.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {settings.integrations.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-blue-700">
                      {item.category}
                    </span>
                    <StatusBadge
                      status={
                        item.status === 'connected'
                          ? 'connected'
                          : item.status === 'available'
                            ? 'queued'
                            : 'draft'
                      }
                      label={
                        item.status === 'connected'
                          ? 'Connected'
                          : item.status === 'available'
                            ? 'Available'
                            : 'Coming Soon'
                      }
                    />
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-slate-900">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">{item.description}</p>
                </div>

                <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                  {item.status === 'coming_soon' ? (
                    <span className="text-xs font-medium text-slate-400">
                      Coming Soon
                    </span>
                  ) : (
                    <SecondaryButton
                      size="sm"
                      onClick={() => void handleToggleIntegration(item.id)}
                    >
                      {item.status === 'connected' ? 'Disconnect' : 'Connect'}
                    </SecondaryButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* F. NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle space-y-4">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Notification Preferences
            </h2>
            <p className="text-xs text-slate-500">
              Choose which workflow lifecycle and security events generate alerts.
            </p>
          </div>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {(
              [
                {
                  key: 'workflowCompletion',
                  title: 'Workflow Completion',
                  desc: 'Notify when an execution finishes all steps.',
                },
                {
                  key: 'executionFailure',
                  title: 'Execution Failure',
                  desc: 'Alert immediately when a workflow halts due to an error.',
                },
                {
                  key: 'approvalRequired',
                  title: 'Approval Required',
                  desc: 'Alert when an execution pauses at a safety approval checkpoint.',
                },
                {
                  key: 'securityAlerts',
                  title: 'Security Alerts',
                  desc: 'Notify on destructive safeguards, rejections, or session revocations.',
                },
                {
                  key: 'desktopNotifications',
                  title: 'Desktop Notifications',
                  desc: 'Show OS desktop alerts when the Rings desktop client is active.',
                },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-500">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.notifications[item.key]}
                  onChange={(e) =>
                    void handleNotificationPatch({ [item.key]: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
              </label>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
