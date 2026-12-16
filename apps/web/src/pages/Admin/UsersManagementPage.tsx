import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  Edit3,
  Eye,
  Users as UsersIcon,
} from 'lucide-react';
import { useAdminContext } from '@/app/providers/AdminContext';
import { DataTable, type DataTableColumn } from '@/components/admin/DataTable';
import { PageHeader } from '@/components/admin/PageHeader';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { FormInput } from '@/components/forms/FormInput';
import { ConfirmationDialog } from '@/components/portal/ConfirmationDialog';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { SearchBar } from '@/components/portal/SearchBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { adminService } from '@/services/api/adminService';
import type {
  AdminUserDetails,
  AdminUserRecord,
  OrganizationRecord,
  PlatformRole,
} from '@/types/admin';
import { formatDateTime, formatDuration, formatRelativeTime } from '@/utils/formatters';

type RegDateFilter = 'all' | '7d' | '30d' | '90d';

export function UsersManagementPage() {
  const [searchParams] = useSearchParams();
  const { hasPermission } = useAdminContext();

  const canEdit = hasPermission('users', 'edit');
  const canManage = hasPermission('users', 'manage');

  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [roles, setRoles] = useState<PlatformRole[]>([]);
  const [orgs, setOrgs] = useState<OrganizationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'all');
  const [dateFilter, setDateFilter] = useState<RegDateFilter>('all');

  // Detail Modal
  const [detailUser, setDetailUser] = useState<AdminUserDetails | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<'overview' | 'workflows' | 'executions'>(
    'overview'
  );

  // Edit Modal
  const [editTarget, setEditTarget] = useState<AdminUserRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editRoleId, setEditRoleId] = useState('');
  const [editOrgId, setEditOrgId] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Confirm Suspend / Activate
  const [statusTarget, setStatusTarget] = useState<AdminUserRecord | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userList, roleList, orgList] = await Promise.all([
        adminService.listUsers(),
        adminService.listRoles(),
        adminService.listOrganizations(),
      ]);
      setUsers(userList);
      setRoles(roleList);
      setOrgs(orgList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();

    return users.filter((u) => {
      if (roleFilter !== 'all' && u.roleId !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (dateFilter !== 'all') {
        const ageDays = (now - new Date(u.registrationDate).getTime()) / 86400_000;
        if (dateFilter === '7d' && ageDays > 7) return false;
        if (dateFilter === '30d' && ageDays > 30) return false;
        if (dateFilter === '90d' && ageDays > 90) return false;
      }
      if (q) {
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.organizationName ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter, dateFilter]);

  const handleOpenDetails = async (user: AdminUserRecord) => {
    setDetailTab('overview');
    setDetailLoading(true);
    setDetailUser({
      ...user,
      recentWorkflows: [],
      recentExecutions: [],
      recentAuditEvents: [],
    });
    try {
      const full = await adminService.getUserDetails(user.id);
      setDetailUser(full);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load user details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenEdit = (user: AdminUserRecord) => {
    setActionError(null);
    setEditTarget(user);
    setEditName(user.fullName);
    setEditRoleId(user.roleId);
    setEditOrgId(user.organizationId ?? '');
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (editName.trim().length < 2) {
      setActionError('Full name must be at least 2 characters.');
      return;
    }

    setSavingEdit(true);
    setActionError(null);
    try {
      const updated = await adminService.updateUser(editTarget.id, {
        fullName: editName.trim(),
        roleId: editRoleId,
        organizationId: editOrgId,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(`Updated account settings for ${updated.fullName}.`);
      setEditTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update user.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget) return;
    const nextStatus = statusTarget.status === 'suspended' ? 'active' : 'suspended';
    setUpdatingStatus(true);
    setActionError(null);
    try {
      const updated = await adminService.setUserStatus(statusTarget.id, nextStatus);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(
        `${updated.fullName} has been ${nextStatus === 'suspended' ? 'suspended' : 'activated'}.`
      );
      setStatusTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update account status.'
      );
      setStatusTarget(null);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const columns: DataTableColumn<AdminUserRecord>[] = [
    {
      key: 'user',
      header: 'User',
      sortable: true,
      sortValue: (u) => u.fullName,
      render: (u) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
            {u.fullName.slice(0, 2).toUpperCase()}
          </div>
          <span className="font-semibold text-slate-900">{u.fullName}</span>
        </div>
      ),
    },
    {
      key: 'email',
      header: 'Email',
      sortable: true,
      sortValue: (u) => u.email,
      render: (u) => <span className="font-mono text-xs text-slate-600">{u.email}</span>,
    },
    {
      key: 'role',
      header: 'Role',
      sortable: true,
      sortValue: (u) => u.roleName,
      render: (u) => (
        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
          {u.roleName}
        </span>
      ),
    },
    {
      key: 'organization',
      header: 'Organization',
      sortable: true,
      sortValue: (u) => u.organizationName ?? '',
      render: (u) => (
        <span className="text-xs text-slate-600">
          {u.organizationName ?? 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'registrationDate',
      header: 'Registration Date',
      sortable: true,
      sortValue: (u) => new Date(u.registrationDate).getTime(),
      render: (u) => (
        <span className="whitespace-nowrap text-xs text-slate-500">
          {formatDateTime(u.registrationDate)}
        </span>
      ),
    },
    {
      key: 'lastActiveAt',
      header: 'Last Active',
      sortable: true,
      sortValue: (u) => (u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : 0),
      render: (u) => (
        <span className="whitespace-nowrap text-xs text-slate-500">
          {formatRelativeTime(u.lastActiveAt)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (u) => u.status,
      render: (u) => <StatusBadge status={u.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleOpenDetails(u)}
            title="View User Details"
            aria-label={`View details for ${u.fullName}`}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Eye className="h-4 w-4" />
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => handleOpenEdit(u)}
              title="Edit User"
              aria-label={`Edit ${u.fullName}`}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Edit3 className="h-4 w-4" />
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => setStatusTarget(u)}
              title={u.status === 'suspended' ? 'Activate Account' : 'Suspend Account'}
              aria-label={
                u.status === 'suspended'
                  ? `Activate ${u.fullName}`
                  : `Suspend ${u.fullName}`
              }
              className={`rounded-lg p-1.5 ${
                u.status === 'suspended'
                  ? 'text-emerald-600 hover:bg-emerald-50'
                  : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
              }`}
            >
              {u.status === 'suspended' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Ban className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      ),
    },
  ];

  if (loading) return <LoadingState label="Loading registered users..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadAll()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        description="Search, inspect, edit, and govern all registered FlowPilot AI accounts across organizations."
        badge={
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
            {users.length} users
          </span>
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

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle lg:flex-row lg:items-center lg:justify-between">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by name, email, or organization..."
          className="w-full lg:max-w-sm"
          ariaLabel="Search users"
        />

        <div className="flex flex-wrap items-center gap-3">
          <FilterDropdown
            label="Role"
            value={roleFilter}
            onChange={setRoleFilter}
            options={[
              { value: 'all', label: 'All Roles' },
              ...roles.map((r) => ({ value: r.id, label: r.name })),
            ]}
          />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
              { value: 'pending', label: 'Pending' },
            ]}
          />
          <FilterDropdown
            label="Registered"
            value={dateFilter}
            onChange={(v) => setDateFilter(v as RegDateFilter)}
            options={[
              { value: 'all', label: 'Any Time' },
              { value: '7d', label: 'Last 7 Days' },
              { value: '30d', label: 'Last 30 Days' },
              { value: '90d', label: 'Last 90 Days' },
            ]}
          />
        </div>
      </div>

      {/* Users Table */}
      <DataTable
        data={filteredUsers}
        columns={columns}
        rowKey={(u) => u.id}
        initialSortKey="registrationDate"
        initialSortDir="desc"
        emptyState={
          <EmptyState
            icon={<UsersIcon className="h-5 w-5" />}
            title="No matching users"
            description="Adjust your search query or filters to view matching accounts."
            action={
              <SecondaryButton
                size="sm"
                onClick={() => {
                  setSearch('');
                  setRoleFilter('all');
                  setStatusFilter('all');
                  setDateFilter('all');
                }}
              >
                Reset Filters
              </SecondaryButton>
            }
          />
        }
      />

      {/* User Details Modal */}
      <Modal
        isOpen={Boolean(detailUser)}
        onClose={() => setDetailUser(null)}
        title={detailUser?.fullName ?? 'User Details'}
        subtitle={detailUser?.email}
        maxWidthClass="max-w-2xl"
      >
        {detailUser && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'workflows', label: 'Workflow Activity' },
                  { id: 'executions', label: 'Execution History' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDetailTab(tab.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    detailTab === tab.id
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {detailLoading ? (
              <LoadingState compact label="Loading user activity..." />
            ) : detailTab === 'overview' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Account Status</p>
                  <div className="mt-1">
                    <StatusBadge status={detailUser.status} />
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Platform Role</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {detailUser.roleName}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Organization</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {detailUser.organizationName ?? 'Unassigned'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Registered</p>
                  <p className="mt-1 text-sm text-slate-700">
                    {formatDateTime(detailUser.registrationDate)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Workflows Owned</p>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                    {detailUser.workflowsCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Total Executions</p>
                  <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                    {detailUser.executionsCount}
                  </p>
                </div>
              </div>
            ) : detailTab === 'workflows' ? (
              detailUser.recentWorkflows.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No authored workflow templates recorded for this user.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {detailUser.recentWorkflows.map((wf) => (
                    <li
                      key={wf.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{wf.name}</p>
                        <p className="text-xs text-slate-500">
                          {wf.category} • {wf.executionCount} executions
                        </p>
                      </div>
                      <StatusBadge status={wf.status} />
                    </li>
                  ))}
                </ul>
              )
            ) : detailUser.recentExecutions.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No execution history recorded for this user.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {detailUser.recentExecutions.map((exec) => (
                  <li
                    key={exec.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {exec.workflowName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {exec.id} • {formatDateTime(exec.startedAt)} •{' '}
                        {formatDuration(exec.durationMs)}
                      </p>
                    </div>
                    <StatusBadge status={exec.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>

      {/* Edit User Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit User Account"
        subtitle={editTarget?.email}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <FormInput
            label="Full Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />

          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">Role</span>
            <select
              value={editRoleId}
              onChange={(e) => setEditRoleId(e.target.value)}
              disabled={!canManage}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            {!canManage && (
              <span className="block text-[11px] text-slate-500">
                Role changes require Manage permission on User Management.
              </span>
            )}
          </label>

          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">Organization</span>
            <select
              value={editOrgId}
              onChange={(e) => setEditOrgId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Unassigned</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.type})
                </option>
              ))}
            </select>
          </label>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <SecondaryButton size="sm" onClick={() => setEditTarget(null)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={savingEdit}>
              Save Changes
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Suspend / Activate Confirmation */}
      <ConfirmationDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={() => void handleConfirmStatusChange()}
        variant={statusTarget?.status === 'suspended' ? 'primary' : 'danger'}
        isLoading={updatingStatus}
        title={
          statusTarget?.status === 'suspended'
            ? 'Activate User Account'
            : 'Suspend User Account'
        }
        description={
          statusTarget?.status === 'suspended'
            ? `Re-activate ${statusTarget.fullName} (${statusTarget.email}) so they can sign in and run workflows again?`
            : `Suspend ${statusTarget?.fullName} (${statusTarget?.email})? They will be blocked from signing in until reactivated.`
        }
        confirmLabel={
          statusTarget?.status === 'suspended' ? 'Activate Account' : 'Suspend Account'
        }
      />
    </div>
  );
}
