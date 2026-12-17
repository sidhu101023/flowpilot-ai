import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  Download,
  Eye,
  File,
  FileCode,
  FileJson,
  FileText,
  Folder,
  FolderKanban,
  FolderPlus,
  HardDrive,
  Upload,
} from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { AlertBanner } from '@/components/feedback/AlertBanner';
import { EmptyState } from '@/components/portal/EmptyState';
import { ErrorState } from '@/components/portal/ErrorState';
import { FilterDropdown } from '@/components/portal/FilterDropdown';
import { LoadingState } from '@/components/portal/LoadingState';
import { SearchBar } from '@/components/portal/SearchBar';
import { StatusBadge } from '@/components/portal/StatusBadge';
import { workspaceService } from '@/services/api/workspaceService';
import type { WorkspaceConnection, WorkspaceItem } from '@/types/workspace';
import {
  formatDateTime,
  formatFileSize,
  triggerFileDownload,
} from '@/utils/formatters';

function getFileIcon(item: WorkspaceItem) {
  if (item.type === 'folder') {
    return <Folder className="h-4 w-4 text-blue-600" aria-hidden="true" />;
  }
  if (item.extension === 'json') {
    return <FileJson className="h-4 w-4 text-amber-600" aria-hidden="true" />;
  }
  if (item.extension === 'ts' || item.extension === 'tsx' || item.extension === 'py') {
    return <FileCode className="h-4 w-4 text-indigo-600" aria-hidden="true" />;
  }
  if (item.extension === 'md' || item.extension === 'txt') {
    return <FileText className="h-4 w-4 text-slate-600" aria-hidden="true" />;
  }
  return <File className="h-4 w-4 text-slate-500" aria-hidden="true" />;
}

export function WorkspacePage() {
  const [searchParams] = useSearchParams();
  const [connection, setConnection] = useState<WorkspaceConnection | null>(null);
  const [allItems, setAllItems] = useState<WorkspaceItem[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('current');

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);

  const [previewItem, setPreviewItem] = useState<WorkspaceItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [conn, items] = await Promise.all([
        workspaceService.getConnection(),
        workspaceService.listAllItems(),
      ]);
      setConnection(conn);
      setAllItems(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const targetPath = searchParams.get('path');
    if (!targetPath || allItems.length === 0) return;
    const matched = allItems.find((i) => i.path === targetPath);
    if (!matched) return;
    if (matched.type === 'folder') {
      setCurrentFolderId(matched.id);
      setFolderFilter('current');
      setSearch('');
    } else {
      setCurrentFolderId(matched.parentId);
      setFolderFilter('current');
      setSearch(matched.name);
    }
  }, [searchParams, allItems]);

  const folders = useMemo(
    () => allItems.filter((item) => item.type === 'folder'),
    [allItems]
  );

  const breadcrumbChain = useMemo(() => {
    const chain: WorkspaceItem[] = [];
    let pointer = currentFolderId;
    while (pointer) {
      const found = allItems.find((i) => i.id === pointer);
      if (!found) break;
      chain.unshift(found);
      pointer = found.parentId;
    }
    return chain;
  }, [allItems, currentFolderId]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allItems.filter((item) => {
      if (folderFilter === 'all') {
        // Show across entire workspace when explicitly chosen or searching globally
      } else if (folderFilter === 'current') {
        if (!q && item.parentId !== currentFolderId) return false;
      } else {
        if (item.parentId !== folderFilter) return false;
      }

      if (q) {
        return (
          item.name.toLowerCase().includes(q) || item.path.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return list.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [allItems, currentFolderId, folderFilter, search]);

  const canWrite = connection?.capabilities.includes('write') ?? false;
  const canUpload = connection?.capabilities.includes('upload') ?? false;

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    setFolderError(null);
    if (!newFolderName.trim()) {
      setFolderError('Folder name is required.');
      return;
    }

    setCreatingFolder(true);
    try {
      const created = await workspaceService.createFolder(newFolderName, currentFolderId);
      setAllItems((prev) => [created, ...prev]);
      setNewFolderName('');
      setFolderModalOpen(false);
      setNotice(`Created folder "${created.path}".`);
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : 'Unable to create folder.');
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    try {
      const uploaded: WorkspaceItem[] = [];
      for (const file of Array.from(files)) {
        const item = await workspaceService.uploadFile(file, currentFolderId);
        uploaded.push(item);
      }
      setAllItems((prev) => [...uploaded, ...prev]);
      setNotice(`Uploaded ${uploaded.length} file${uploaded.length > 1 ? 's' : ''} to workspace.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = async (item: WorkspaceItem) => {
    try {
      const payload = await workspaceService.getDownloadPayload(item.id);
      triggerFileDownload(
        payload.filename,
        payload.content,
        payload.mimeType,
        payload.encoding
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download file.');
    }
  };

  if (loading) return <LoadingState label="Loading workspace resources..." />;
  if (error && !connection) {
    return <ErrorState message={error} onRetry={() => void loadWorkspace()} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Files &amp; Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage workflow folders, input documents, and generated workspace artifacts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SecondaryButton
            size="sm"
            disabled={!canWrite}
            onClick={() => {
              setFolderError(null);
              setNewFolderName('');
              setFolderModalOpen(true);
            }}
            leftIcon={<FolderPlus className="h-4 w-4" />}
          >
            New Folder
          </SecondaryButton>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => void handleFileUpload(e.target.files)}
          />
          <PrimaryButton
            size="sm"
            disabled={!canUpload}
            onClick={() => fileInputRef.current?.click()}
            leftIcon={<Upload className="h-4 w-4" />}
          >
            Upload Files
          </PrimaryButton>
        </div>
      </div>

      {/* Connected Workspace Info & Runtime Permissions */}
      {connection && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="flex items-start gap-3.5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <HardDrive className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {connection.name}
                  </h2>
                  <StatusBadge
                    status={connection.status === 'connected' ? 'connected' : 'warning'}
                    label={
                      connection.status === 'connected'
                        ? 'Runtime Connected'
                        : 'Sandbox Preview'
                    }
                  />
                </div>
                <p className="mt-1 text-xs text-slate-600">{connection.note}</p>
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  Root: {connection.rootPath} • Capabilities:{' '}
                  {connection.capabilities.join(', ')}
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-500">
              Last synced: {formatDateTime(connection.lastSyncedAt)}
            </div>
          </div>
        </section>
      )}

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {notice && <AlertBanner variant="success">{notice}</AlertBanner>}

      {/* Folder Breadcrumbs + Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-subtle">
        <nav
          aria-label="Workspace folder navigation"
          className="flex flex-wrap items-center gap-1 text-xs sm:text-sm"
        >
          <button
            type="button"
            onClick={() => {
              setCurrentFolderId(null);
              setFolderFilter('current');
            }}
            className={`rounded-lg px-2 py-1 font-semibold transition-colors ${
              currentFolderId === null
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            /workspace
          </button>
          {breadcrumbChain.map((folder) => (
            <span key={folder.id} className="inline-flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => {
                  setCurrentFolderId(folder.id);
                  setFolderFilter('current');
                }}
                className={`rounded-lg px-2 py-1 font-semibold transition-colors ${
                  currentFolderId === folder.id
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {folder.name}
              </button>
            </span>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search files & folders..."
            className="w-56 sm:w-64"
            ariaLabel="Search workspace files"
          />
          <FilterDropdown
            label="Scope"
            value={folderFilter}
            onChange={setFolderFilter}
            options={[
              { value: 'current', label: 'Current Folder' },
              { value: 'all', label: 'All Folders' },
              ...folders.map((f) => ({ value: f.id, label: f.path })),
            ]}
          />
        </div>
      </div>

      {/* File Listing */}
      {allItems.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title="No workspace files yet"
          description="Connect a local Rings workspace or upload workflow resources to get started."
          action={
            <PrimaryButton
              size="sm"
              disabled={!canUpload}
              onClick={() => fileInputRef.current?.click()}
            >
              Upload Files
            </PrimaryButton>
          }
        />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={<Folder className="h-5 w-5" />}
          title="This folder is empty"
          description="Create a subfolder, upload files, or clear your search filter."
          action={
            <SecondaryButton
              size="sm"
              onClick={() => {
                setSearch('');
                setFolderFilter('current');
              }}
            >
              Reset View
            </SecondaryButton>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-subtle">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Path</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Last Modified</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleItems.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      {item.type === 'folder' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentFolderId(item.id);
                            setFolderFilter('current');
                            setSearch('');
                          }}
                          className="inline-flex items-center gap-2.5 font-semibold text-slate-900 hover:text-blue-600"
                        >
                          {getFileIcon(item)}
                          <span>{item.name}</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-2.5 font-medium text-slate-900">
                          {getFileIcon(item)}
                          <span>{item.name}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {item.path}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                      {item.type === 'folder' ? 'Folder' : formatFileSize(item.sizeBytes)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(item.modifiedAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {item.type === 'file' ? (
                        <div className="inline-flex items-center gap-1.5">
                          {item.previewSupported && (
                            <button
                              type="button"
                              onClick={() => setPreviewItem(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Preview
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDownload(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentFolderId(item.id);
                            setFolderFilter('current');
                          }}
                          className="text-xs font-semibold text-blue-600 hover:underline"
                        >
                          Open
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      <Modal
        isOpen={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title="Create Workspace Folder"
        subtitle="Create a folder inside the current workspace directory"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateFolder} className="space-y-4">
          {folderError && <AlertBanner variant="error">{folderError}</AlertBanner>}
          <div>
            <label
              htmlFor="new-folder-name"
              className="block text-xs font-medium text-slate-700"
            >
              Folder Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="new-folder-name"
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g., Semester-Fall-2026"
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            />
          </div>
          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <SecondaryButton
              size="sm"
              onClick={() => setFolderModalOpen(false)}
              disabled={creatingFolder}
            >
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" size="sm" isLoading={creatingFolder}>
              Create Folder
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* File Preview Modal */}
      <Modal
        isOpen={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem?.name ?? ''}
        subtitle={previewItem?.path}
        maxWidthClass="max-w-2xl"
      >
        {previewItem && (
          <div className="space-y-4">
            <pre className="max-h-96 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {previewItem.previewContent}
            </pre>
            <div className="flex justify-end gap-2.5">
              <SecondaryButton size="sm" onClick={() => setPreviewItem(null)}>
                Close
              </SecondaryButton>
              <PrimaryButton
                size="sm"
                onClick={() => void handleDownload(previewItem)}
                leftIcon={<Download className="h-3.5 w-3.5" />}
              >
                Download
              </PrimaryButton>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
