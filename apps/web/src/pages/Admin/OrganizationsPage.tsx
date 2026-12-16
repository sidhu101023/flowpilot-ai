import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Edit3,
  Eye,
  Plus,
  Power,
  Users,
  Workflow,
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
  AdminUserRecord,
  OrganizationDetails,
  OrganizationRecord,
  OrganizationType,
} from '@/types/admin';
import { formatDateTime } from '@/utils/formatters';

type OrgDetailTab = 'overview' | 'members' | 'workflows' | 'activity';

export function OrganizationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = useAdminContext();

  const canCreate = hasPermission('organizations', 'create');
  const canEdit = hasPermission('organizations', 'edit');
  const canManage = hasPermission('organizations', 'manage');

  const [orgs, setOrgs] = useState<OrganizationRecord[]>([]);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Detail Panel / Modal
  const [selectedOrg, setSelectedOrg] = useState<OrganizationDetails | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<OrgDetailTab>('overview');

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingOrg, setEditingOrg] = useState<OrganizationRecord | null>(null);
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationType>('College');
  const [orgDesc, setOrgDesc] = useState('');
  const [orgAdminId, setOrgAdminId] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  // Status Confirmation
  const [statusTarget, setStatusTarget] = useState<OrganizationRecord | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const openDetailsById = useCallback(async (orgId: string) => {
    setDetailTab('overview');
    setDetailLoading(true);
    try {
      const details = await adminService.getOrganizationDetails(orgId);
      setSelectedOrg(details);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to load organization details.'
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orgList, userList] = await Promise.all([
        adminService.listOrganizations(),
        adminService.listUsers(),
      ]);
      setOrgs(orgList);
      setUsers(userList);

      const paramOrgId = searchParams.get('orgId');
      if (paramOrgId) {
        void openDetailsById(paramOrgId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organizations.');
    } finally {
      setLoading(false);
    }
  }, [openDetailsById, searchParams]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredOrgs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orgs.filter((o) => {
      if (typeFilter !== 'all' && o.type !== typeFilter) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q) {
        return (
          o.name.toLowerCase().includes(q) ||
          o.description.toLowerCase().includes(q) ||
          o.adminName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orgs, search, typeFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingOrg(null);
    setOrgName('');
    setOrgType('College');
    setOrgDesc('');
    setOrgAdminId(users[0]?.id ?? '');
    setActionError(null);
    setFormOpen(true);
  };

  const openEditModal = (org: OrganizationRecord) => {
    setEditingOrg(org);
    setOrgName(org.name);
    setOrgType(org.type);
    setOrgDesc(org.description);
    setOrgAdminId(org.adminUserId);
    setActionError(null);
    setFormOpen(true);
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    if (orgName.trim().length < 2) {
      setActionError('Organization name must be at least 2 characters.');
      return;
    }
    if (!orgAdminId) {
      setActionError('Please select an organization administrator.');
      return;
    }

    setSavingForm(true);
    setActionError(null);
    try {
      if (editingOrg) {
        const updated = await adminService.updateOrganization(editingOrg.id, {
          name: orgName.trim(),
          type: orgType,
          description: orgDesc.trim(),
          adminUserId: orgAdminId,
        });
        setOrgs((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        if (selectedOrg?.id === updated.id) {
          void openDetailsById(updated.id);
        }
        setNotice(`Updated organization "${updated.name}".`);
      } else {
        const created = await adminService.createOrganization({
          name: orgName.trim(),
          type: orgType,
          description: orgDesc.trim(),
          adminUserId: orgAdminId,
        });
        setOrgs((prev) => [created, ...prev]);
        setNotice(`Created organization "${created.name}".`);
      }
      setFormOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to save organization.'
      );
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusTarget) return;
    const nextStatus = statusTarget.status === 'active' ? 'inactive' : 'active';
    setUpdatingStatus(true);
    try {
      const updated = await adminService.setOrganizationStatus(
        statusTarget.id,
        nextStatus
      );
      setOrgs((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      if (selectedOrg?.id === updated.id) {
        setSelectedOrg((prev) => (prev ? { ...prev, status: nextStatus } : null));
      }
      setNotice(
        `Organization "${updated.name}" is now ${nextStatus === 'active' ? 'active' : 'inactive'}.`
      );
      setStatusTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update organization status.'
      );
      setStatusTarget(null);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const columns: DataTableColumn<OrganizationRecord>[] = [
    {
      key: 'name',
      header: 'Organization Name',
      sortable: true,
      sortValue: (o) => o.name,
      render: (o) => (
        <div>
          <button
            type="button"
            onClick={() => void openDetailsById(o.id)}
            className="text-left font-semibold text-slate-900 hover:text-indigo-600"
          >
            {o.name}
          </button>
          <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-slate-500">
            {o.description}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      sortable: true,
      sortValue: (o) => o.type,
      render: (o) => (
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
          {o.type}
        </span>
      ),
    },
    {
      key: 'admin',
      header: 'Admin',
      sortable: true,
      sortValue: (o) => o.adminName,
      render: (o) => (
        <div>
          <p className="text-xs font-medium text-slate-900">{o.adminName}</p>
          <p className="text-[11px] text-slate-500">{o.adminEmail}</p>
        </div>
      ),
    },
    {
      key: 'members',
      header: 'Members',
      sortable: true,
      sortValue: (o) => o.totalMembers,
      render: (o) => (
        <span className="font-mono text-xs text-slate-700">{o.totalMembers}</span>
      ),
    },
    {
      key: 'workflows',
      header: 'Active Workflows',
      sortable: true,
      sortValue: (o) => o.activeWorkflows,
      render: (o) => (
        <span className="font-mono text-xs text-slate-700">{o.activeWorkflows}</span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Created Date',
      sortable: true,
      sortValue: (o) => new Date(o.createdAt).getTime(),
      render: (o) => (
        <span className="whitespace-nowrap text-xs text-slate-500">
          {formatDateTime(o.createdAt)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (o) => o.status,
      render: (o) => <StatusBadge status={o.status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (o) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => void openDetailsById(o.id)}
            title="Inspect Organization"
            aria-label={`Inspect ${o.name}`}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Eye className="h-4 w-4" />
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => openEditModal(o)}
              title="Edit Organization"
              aria-label={`Edit ${o.name}`}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Edit3 className="h-4 w-4" />
            </button>
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => setStatusTarget(o)}
              title={o.status === 'active' ? 'Deactivate' : 'Activate'}
              aria-label={
                o.status === 'active' ? `Deactivate ${o.name}` : `Activate ${o.name}`
              }
              className={`rounded-lg p-1.5 ${
                o.status === 'active'
                  ? 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                  : 'text-emerald-600 hover:bg-emerald-50'
              }`}
            >
              <Power className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  if (loading) return <LoadingState label="Loading organizations..." />;
  if (error) return <ErrorState message={error} onRetry={() => void loadData()} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organizations Management"
        description="Manage colleges, companies, and engineering teams using FlowPilot AI workspaces."
        badge={
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
            {orgs.length} organizations
          </span>
        }
        actions={
          canCreate && (
            <PrimaryButton
              size="sm"
              onClick={openCreateModal}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              Create Organization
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

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle sm:flex-row sm:items-center sm:justify-between">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search organizations or admins..."
          className="w-full sm:max-w-sm"
        />
        <div className="flex flex-wrap items-center gap-3">
          <FilterDropdown
            label="Type"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'all', label: 'All Types' },
              { value: 'College', label: 'College' },
              { value: 'Company', label: 'Company' },
              { value: 'Team', label: 'Team' },
            ]}
          />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
          />
        </div>
      </div>

      <DataTable
        data={filteredOrgs}
        columns={columns}
        rowKey={(o) => o.id}
        initialSortKey="createdAt"
        initialSortDir="desc"
        emptyState={
          <EmptyState
            icon={<Building2 className="h-5 w-5" />}
            title="No organizations found"
            description="No colleges, companies, or teams match your current filters."
          />
        }
      />

      {/* Organization Details View Modal with Overview, Members, Workflows, Activity */}
      <Modal
        isOpen={Boolean(selectedOrg) || detailLoading}
        onClose={() => {
          setSelectedOrg(null);
          if (searchParams.get('orgId')) {
            setSearchParams({}, { replace: true });
          }
        }}
        title={selectedOrg?.name ?? 'Organization Details'}
        subtitle={
          selectedOrg
            ? `${selectedOrg.type} • Admin: ${selectedOrg.adminName}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {detailLoading && !selectedOrg ? (
          <LoadingState compact label="Loading organization details..." />
        ) : (
          selectedOrg && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'overview', label: 'Overview' },
                      { id: 'members', label: `Members (${selectedOrg.members.length})` },
                      {
                        id: 'workflows',
                        label: `Workflows (${selectedOrg.workflows.length})`,
                      },
                      {
                        id: 'activity',
                        label: `Activity (${selectedOrg.activity.length})`,
                      },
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
                <StatusBadge status={selectedOrg.status} />
              </div>

              {detailTab === 'overview' && (
                <div className="space-y-4">
                  <p className="text-sm leading-relaxed text-slate-600">
                    {selectedOrg.description}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] text-slate-500">Type</p>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {selectedOrg.type}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] text-slate-500">Total Members</p>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                        {selectedOrg.totalMembers}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] text-slate-500">Active Workflows</p>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                        {selectedOrg.activeWorkflows}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-[11px] text-slate-500">Total Executions</p>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                        {selectedOrg.totalExecutions}
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                    <span className="font-semibold text-slate-700">
                      Organization Administrator:{' '}
                    </span>
                    <span className="text-slate-900">{selectedOrg.adminName}</span> (
                    <span className="font-mono text-slate-600">
                      {selectedOrg.adminEmail}
                    </span>
                    ) • Created {formatDateTime(selectedOrg.createdAt)}
                  </div>
                </div>
              )}

              {detailTab === 'members' &&
                (selectedOrg.members.length === 0 ? (
                  <EmptyState
                    icon={<Users className="h-5 w-5" />}
                    title="No members assigned"
                    description="Assign users to this organization from User Management."
                  />
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedOrg.members.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {m.fullName}
                            {m.id === selectedOrg.adminUserId && (
                              <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                Org Admin
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">
                            {m.email} • {m.roleName}
                          </p>
                        </div>
                        <StatusBadge status={m.status} />
                      </li>
                    ))}
                  </ul>
                ))}

              {detailTab === 'workflows' &&
                (selectedOrg.workflows.length === 0 ? (
                  <EmptyState
                    icon={<Workflow className="h-5 w-5" />}
                    title="No organization workflows"
                    description="No platform workflow templates are currently associated with this organization."
                  />
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedOrg.workflows.map((wf) => (
                      <li
                        key={wf.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {wf.name}{' '}
                            <span className="font-mono text-xs text-slate-400">
                              v{wf.version}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {wf.category} • {wf.installations} installs • {wf.totalExecutions}{' '}
                            runs
                          </p>
                        </div>
                        <StatusBadge status={wf.publicationStatus} />
                      </li>
                    ))}
                  </ul>
                ))}

              {detailTab === 'activity' &&
                (selectedOrg.activity.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    No recent activity recorded for this organization.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {selectedOrg.activity.map((act) => (
                      <li
                        key={act.id}
                        className="flex items-start justify-between gap-3 px-4 py-3"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {act.actionLabel} — {act.resourceName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">{act.details}</p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {act.actorName} • {formatDateTime(act.timestamp)}
                          </p>
                        </div>
                        <StatusBadge status={act.result} />
                      </li>
                    ))}
                  </ul>
                ))}
            </div>
          )
        )}
      </Modal>

      {/* Create / Edit Organization Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingOrg ? 'Edit Organization' : 'Create Organization'}
        subtitle="Configure organization workspace metadata and administrator"
      >
        <form onSubmit={handleSubmitForm} className="space-y-4">
          <FormInput
            label="Organization Name"
            placeholder="e.g., Berkeley Robotics Lab"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            required
          />

          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">
              Organization Type
            </span>
            <select
              value={orgType}
              onChange={(e) => setOrgType(e.target.value as OrganizationType)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="College">College</option>
              <option value="Company">Company</option>
              <option value="Team">Team</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">
              Description
            </span>
            <textarea
              rows={3}
              value={orgDesc}
              onChange={(e) => setOrgDesc(e.target.value)}
              placeholder="Describe the purpose and workspace scope..."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              required
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">
              Organization Administrator
            </span>
            <select
              value={orgAdminId}
              onChange={(e) => setOrgAdminId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email})
                </option>
              ))}
            </select>
          </label>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <SecondaryButton size="sm" onClick={() => setFormOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={savingForm}>
              {editingOrg ? 'Save Changes' : 'Create Organization'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={() => void handleConfirmToggleStatus()}
        variant={statusTarget?.status === 'active' ? 'danger' : 'primary'}
        isLoading={updatingStatus}
        title={
          statusTarget?.status === 'active'
            ? 'Deactivate Organization'
            : 'Activate Organization'
        }
        description={
          statusTarget?.status === 'active'
            ? `Deactivate "${statusTarget.name}"? Organization workflows and team sharing will pause until reactivated.`
            : `Reactivate "${statusTarget?.name}" and restore workspace access?`
        }
        confirmLabel={
          statusTarget?.status === 'active' ? 'Deactivate' : 'Activate'
        }
      />
    </div>
  );
}
