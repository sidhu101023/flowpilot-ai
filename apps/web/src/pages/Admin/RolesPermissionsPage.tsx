import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { useAdminContext } from '@/app/providers/AdminContext';
import { PageHeader } from '@/components/admin/PageHeader';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { FormInput } from '@/components/forms/FormInput';
import { ErrorState } from '@/components/portal/ErrorState';
import { LoadingState } from '@/components/portal/LoadingState';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { adminService } from '@/services/api/adminService';
import {
  createEmptyPermissionMatrix,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
} from '@/services/mock/adminMockData';
import type {
  AdminUserRecord,
  PermissionAction,
  PermissionModule,
  PlatformRole,
  RolePermissionMatrix,
} from '@/types/admin';

export function RolesPermissionsPage() {
  const { hasPermission, refreshAdminMeta } = useAdminContext();
  const canManage = hasPermission('users', 'manage');

  const [roles, setRoles] = useState<PlatformRole[]>([]);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [selectedRoleId, setSelectedRoleId] = useState<string>('super_admin');
  const [draftMatrix, setDraftMatrix] = useState<RolePermissionMatrix>(
    createEmptyPermissionMatrix()
  );
  const [draftGrantsAdmin, setDraftGrantsAdmin] = useState(false);
  const [draftDesc, setDraftDesc] = useState('');
  const [savingMatrix, setSavingMatrix] = useState(false);

  // Create custom role modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRoleAdmin, setNewRoleAdmin] = useState(true);
  const [creatingRole, setCreatingRole] = useState(false);

  // Assign role controls
  const [assignUserId, setAssignUserId] = useState('');
  const [assignRoleId, setAssignRoleId] = useState('');
  const [assigning, setAssigning] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [roleList, userList] = await Promise.all([
        adminService.listRoles(),
        adminService.listUsers(),
      ]);
      setRoles(roleList);
      setUsers(userList);
      if (userList.length > 0 && !assignUserId) {
        setAssignUserId(userList[0].id);
        setAssignRoleId(userList[0].roleId);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load roles and permissions.'
      );
    } finally {
      setLoading(false);
    }
  }, [assignUserId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId]
  );

  useEffect(() => {
    if (!selectedRole) return;
    setDraftMatrix(
      JSON.parse(JSON.stringify(selectedRole.permissions)) as RolePermissionMatrix
    );
    setDraftGrantsAdmin(selectedRole.grantsAdminPortal);
    setDraftDesc(selectedRole.description);
  }, [selectedRole]);

  const roleMemberCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const u of users) {
      map[u.roleId] = (map[u.roleId] ?? 0) + 1;
    }
    return map;
  }, [users]);

  const togglePermission = (module: PermissionModule, action: PermissionAction) => {
    if (!canManage || selectedRole?.id === 'super_admin') return;
    setDraftMatrix((prev) => ({
      ...prev,
      [module]: {
        ...prev[module],
        [action]: !prev[module][action],
      },
    }));
  };

  const handleSaveMatrix = async () => {
    if (!selectedRole) return;
    setSavingMatrix(true);
    setActionError(null);
    setNotice(null);
    try {
      const updated = await adminService.updateRolePermissions(selectedRole.id, {
        description: draftDesc,
        grantsAdminPortal: draftGrantsAdmin,
        permissions: draftMatrix,
      });
      setRoles((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      await refreshAdminMeta();
      setNotice(`Saved permissions for role "${updated.name}".`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to save role permissions.'
      );
    } finally {
      setSavingMatrix(false);
    }
  };

  const handleCreateRole = async (e: FormEvent) => {
    e.preventDefault();
    if (newRoleName.trim().length < 2) {
      setActionError('Role name must be at least 2 characters.');
      return;
    }
    setCreatingRole(true);
    setActionError(null);
    try {
      const matrix = createEmptyPermissionMatrix();
      matrix.workflows.view = true;
      matrix.executions.view = true;

      const created = await adminService.createRole({
        name: newRoleName.trim(),
        description:
          newRoleDesc.trim() || 'Custom platform governance role.',
        grantsAdminPortal: newRoleAdmin,
        permissions: matrix,
      });
      setRoles((prev) => [...prev, created]);
      setSelectedRoleId(created.id);
      setCreateOpen(false);
      setNewRoleName('');
      setNewRoleDesc('');
      setNotice(`Created custom role "${created.name}". Configure its matrix below.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create role.');
    } finally {
      setCreatingRole(false);
    }
  };

  const handleAssignRole = async (e: FormEvent) => {
    e.preventDefault();
    if (!assignUserId || !assignRoleId) return;
    setAssigning(true);
    setActionError(null);
    setNotice(null);
    try {
      const updatedUser = await adminService.assignRoleToUser(
        assignUserId,
        assignRoleId
      );
      setUsers((prev) =>
        prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
      );
      await refreshAdminMeta();
      setNotice(
        `Assigned role "${updatedUser.roleName}" to ${updatedUser.fullName}.`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to assign role.'
      );
    } finally {
      setAssigning(false);
    }
  };

  if (loading) return <LoadingState label="Loading roles and access matrix..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadData()} />;

  const isSuperAdmin = selectedRole?.id === 'super_admin';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & Permissions"
        description="Control module-level View, Create, Edit, Delete, and Manage capabilities and assign roles to platform users."
        actions={
          canManage && (
            <PrimaryButton
              size="sm"
              onClick={() => {
                setActionError(null);
                setCreateOpen(true);
              }}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Create Custom Role
            </PrimaryButton>
          )
        }
      />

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

      {/* Role Cards Selector */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {roles.map((role) => {
          const isSelected = role.id === selectedRole?.id;
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedRoleId(role.id)}
              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/15'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {role.name}
                  </span>
                  {role.isSystem ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      System
                    </span>
                  ) : (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                      Custom
                    </span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">
                  {role.description}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                <span>{roleMemberCounts[role.id] ?? 0} assigned users</span>
                <span className="font-medium text-indigo-700">
                  {role.grantsAdminPortal ? 'Admin Portal' : 'User Portal'}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Permission Matrix */}
      {selectedRole && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-subtle">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-semibold text-slate-900">
                  Permission Matrix — {selectedRole.name}
                </h2>
                {isSuperAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    <Lock className="h-3 w-3" /> Protected Core Role
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">{selectedRole.description}</p>
            </div>

            {canManage && !isSuperAdmin && (
              <PrimaryButton
                size="sm"
                onClick={() => void handleSaveMatrix()}
                isLoading={savingMatrix}
                leftIcon={<Save className="h-3.5 w-3.5" />}
              >
                Save Permissions
              </PrimaryButton>
            )}
          </div>

          {!isSuperAdmin && canManage && (
            <div className="border-b border-slate-100 bg-white px-5 py-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={draftGrantsAdmin}
                  onChange={(e) => setDraftGrantsAdmin(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <span>Grant Admin Portal access to users assigned this role</span>
              </label>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Permission Category</th>
                  {PERMISSION_ACTIONS.map((act) => (
                    <th key={act.id} className="px-4 py-3 text-center">
                      {act.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PERMISSION_MODULES.map((mod) => (
                  <tr key={mod.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">
                      {mod.label}
                    </td>
                    {PERMISSION_ACTIONS.map((act) => {
                      const checked = draftMatrix[mod.id]?.[act.id] ?? false;
                      const disabled = !canManage || isSuperAdmin;
                      return (
                        <td key={act.id} className="px-4 py-3.5 text-center">
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => togglePermission(mod.id, act.id)}
                            aria-label={`${mod.label} ${act.label}`}
                            aria-pressed={checked}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                              checked
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-slate-300 bg-white text-transparent hover:border-slate-400'
                            } ${disabled ? 'cursor-not-allowed opacity-70' : ''}`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Assign Roles to Users */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
          <UserCog className="h-4 w-4 text-indigo-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Assign Role to User
            </h2>
            <p className="text-xs text-slate-500">
              Platform safeguards prevent demoting the last active Super Admin.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAssignRole}
          className="mt-4 grid gap-3 sm:grid-cols-12 sm:items-end"
        >
          <label className="block space-y-1.5 sm:col-span-5">
            <span className="block text-xs font-medium text-slate-600">User</span>
            <select
              value={assignUserId}
              onChange={(e) => {
                const uid = e.target.value;
                setAssignUserId(uid);
                const found = users.find((u) => u.id === uid);
                if (found) setAssignRoleId(found.roleId);
              }}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email}) — {u.roleName}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5 sm:col-span-4">
            <span className="block text-xs font-medium text-slate-600">
              Target Role
            </span>
            <select
              value={assignRoleId}
              onChange={(e) => setAssignRoleId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>

          <div className="sm:col-span-3">
            <PrimaryButton
              type="submit"
              fullWidth
              disabled={!canManage}
              isLoading={assigning}
            >
              Assign Role
            </PrimaryButton>
          </div>
        </form>

        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
            <thead className="bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-2.5">User</th>
                <th className="px-3 py-2.5">Email</th>
                <th className="px-3 py-2.5">Assigned Role</th>
                <th className="px-3 py-2.5">Portal Access</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.slice(0, 8).map((u) => (
                <tr key={u.id}>
                  <td className="px-3 py-2.5 font-medium text-slate-900">
                    {u.fullName}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-500">{u.email}</td>
                  <td className="px-3 py-2.5 font-semibold text-slate-700">
                    {u.roleName}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {u.accountRole === 'admin' ? 'Admin + User Portal' : 'User Portal'}
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={u.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create Custom Role Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Custom Role"
        subtitle="Define a reusable role and customize its permission matrix"
      >
        <form onSubmit={handleCreateRole} className="space-y-4">
          <FormInput
            label="Role Name"
            placeholder="e.g., Security Auditor"
            value={newRoleName}
            onChange={(e) => setNewRoleName(e.target.value)}
            required
          />
          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">
              Description
            </span>
            <textarea
              rows={3}
              value={newRoleDesc}
              onChange={(e) => setNewRoleDesc(e.target.value)}
              placeholder="Describe the responsibilities and access scope..."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={newRoleAdmin}
              onChange={(e) => setNewRoleAdmin(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            <span>Allow Admin Portal access for this role</span>
          </label>
          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <SecondaryButton size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={creatingRole}>
              Create Role
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
