import type { WorkspaceConnection, WorkspaceItem } from '@/types/workspace';
import { getActiveUserContext, readPortalStore, updatePortalStore } from '@/services/mock/mockStore';
import { API_CONFIG, ApiClientError, apiRequest } from './client';

function delay(ms = 180): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface WorkspaceService {
  getConnection(): Promise<WorkspaceConnection>;
  listItems(parentId?: string | null): Promise<WorkspaceItem[]>;
  listAllItems(): Promise<WorkspaceItem[]>;
  createFolder(name: string, parentId: string | null): Promise<WorkspaceItem>;
  uploadFile(file: File, parentId: string | null): Promise<WorkspaceItem>;
  getDownloadPayload(itemId: string): Promise<{
    filename: string;
    content: string;
    mimeType: string;
    encoding?: 'utf-8' | 'base64';
  }>;
}

const PREVIEWABLE_EXTENSIONS = new Set(['md', 'txt', 'json', 'ts', 'tsx', 'py', 'yml', 'yaml', 'csv']);

const mockWorkspaceService: WorkspaceService = {
  async getConnection() {
    await delay(100);
    const store = readPortalStore();
    return store.workspaceConnection;
  },

  async listItems(parentId = null) {
    await delay(130);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    return store.workspaceItems.filter(
      (item) => item.userId === userId && item.parentId === parentId
    );
  },

  async listAllItems() {
    await delay(120);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    return store.workspaceItems.filter((item) => item.userId === userId);
  },

  async createFolder(name, parentId) {
    await delay(180);
    const trimmed = name.trim();
    if (!trimmed) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Folder name cannot be empty.',
        status: 400,
      });
    }

    const { userId, fullName } = getActiveUserContext();
    const store = readPortalStore();
    const parent = parentId
      ? store.workspaceItems.find((i) => i.id === parentId && i.type === 'folder')
      : null;

    const basePath = parent ? parent.path : '/workspace';
    const fullPath = `${basePath}/${trimmed}`;

    const duplicate = store.workspaceItems.some(
      (i) => i.userId === userId && i.parentId === parentId && i.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      throw new ApiClientError({
        code: 'DUPLICATE_FOLDER',
        message: `A resource named "${trimmed}" already exists in this folder.`,
        status: 409,
      });
    }

    const now = new Date().toISOString();
    const folder: WorkspaceItem = {
      id: `ws-folder-${Date.now().toString(36)}`,
      userId,
      parentId,
      name: trimmed,
      path: fullPath,
      type: 'folder',
      modifiedAt: now,
      previewSupported: false,
    };

    updatePortalStore((curr) => ({
      ...curr,
      workspaceItems: [folder, ...curr.workspaceItems],
      auditLogs: [
        {
          id: `aud-${Date.now().toString(36)}`,
          userId,
          timestamp: now,
          workflowName: 'Workspace Manager',
          action: 'folder_created',
          actionLabel: 'Folder Created',
          description: `Created workspace folder ${fullPath}.`,
          status: 'success',
          actor: fullName,
          immutable: true,
        },
        ...curr.auditLogs,
      ],
    }));

    return folder;
  },

  async uploadFile(file, parentId) {
    await delay(240);
    const { userId, fullName } = getActiveUserContext();
    const store = readPortalStore();
    const parent = parentId
      ? store.workspaceItems.find((i) => i.id === parentId && i.type === 'folder')
      : null;

    const basePath = parent ? parent.path : '/workspace';
    const ext = file.name.includes('.')
      ? file.name.split('.').pop()?.toLowerCase()
      : undefined;
    const previewSupported = Boolean(ext && PREVIEWABLE_EXTENSIONS.has(ext));

    let previewContent: string | undefined;
    if (previewSupported && file.size <= 150_000) {
      try {
        previewContent = await file.text();
      } catch {
        previewContent = undefined;
      }
    }

    const now = new Date().toISOString();
    const item: WorkspaceItem = {
      id: `ws-file-${Date.now().toString(36)}`,
      userId,
      parentId,
      name: file.name,
      path: `${basePath}/${file.name}`,
      type: 'file',
      sizeBytes: file.size,
      mimeType: file.type || 'application/octet-stream',
      extension: ext,
      modifiedAt: now,
      previewSupported: Boolean(previewContent),
      previewContent,
    };

    updatePortalStore((curr) => ({
      ...curr,
      workspaceItems: [item, ...curr.workspaceItems],
      auditLogs: [
        {
          id: `aud-${Date.now().toString(36)}`,
          userId,
          timestamp: now,
          workflowName: 'Workspace Manager',
          action: 'file_uploaded',
          actionLabel: 'File Uploaded',
          description: `Uploaded ${item.path} (${item.sizeBytes ?? 0} bytes) to sandbox workspace.`,
          status: 'success',
          actor: fullName,
          immutable: true,
        },
        ...curr.auditLogs,
      ],
    }));

    return item;
  },

  async getDownloadPayload(itemId) {
    await delay(100);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    const item = store.workspaceItems.find(
      (i) => i.id === itemId && i.userId === userId && i.type === 'file'
    );
    if (!item) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'File not found.',
        status: 404,
      });
    }
    return {
      filename: item.name,
      content:
        item.previewContent ??
        `FlowPilot Sandbox Resource Placeholder\nPath: ${item.path}\nSize: ${item.sizeBytes ?? 0} bytes\nNote: Binary contents are stored on the Rings/FastAPI backend in production.`,
      mimeType: item.mimeType || 'text/plain',
    };
  },
};

const fastApiWorkspaceService: WorkspaceService = {
  async getConnection() {
    const res = await apiRequest<WorkspaceConnection>('/files/workspace');
    return res.data;
  },
  async listItems(parentId = null) {
    const query = parentId ? `?parent_id=${encodeURIComponent(parentId)}` : '';
    const res = await apiRequest<WorkspaceItem[]>(`/files${query}`);
    return res.data;
  },
  async listAllItems() {
    const res = await apiRequest<WorkspaceItem[]>('/files/all');
    return res.data;
  },
  async createFolder(name, parentId) {
    const res = await apiRequest<WorkspaceItem>('/files/folders', {
      method: 'POST',
      body: JSON.stringify({ name, parent_id: parentId }),
    });
    return res.data;
  },
  async uploadFile(file, parentId) {
    const formData = new FormData();
    formData.append('file', file);
    if (parentId) formData.append('parent_id', parentId);
    const res = await apiRequest<WorkspaceItem>('/files/upload', {
      method: 'POST',
      body: formData,
    });
    return res.data;
  },
  async getDownloadPayload(itemId) {
    const res = await apiRequest<{
      filename: string;
      content: string;
      mimeType: string;
      encoding?: 'utf-8' | 'base64';
    }>(`/files/${itemId}/download`);
    return res.data;
  },
};

export const workspaceService: WorkspaceService =
  API_CONFIG.authMode === 'fastapi' ? fastApiWorkspaceService : mockWorkspaceService;
