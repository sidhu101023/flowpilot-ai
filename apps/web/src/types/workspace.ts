export type WorkspaceResourceType = 'folder' | 'file';

export type WorkspaceCapability = 'read' | 'write' | 'upload' | 'preview';

export interface WorkspaceConnection {
  id: string;
  name: string;
  rootPath: string;
  runtimeType: 'sandbox_demo' | 'rings_local' | 'cloud_workspace';
  status: 'connected' | 'disconnected' | 'limited';
  capabilities: WorkspaceCapability[];
  lastSyncedAt: string;
  note: string;
}

export interface WorkspaceItem {
  id: string;
  userId: string;
  parentId: string | null;
  name: string;
  path: string;
  type: WorkspaceResourceType;
  sizeBytes?: number;
  mimeType?: string;
  extension?: string;
  modifiedAt: string;
  previewContent?: string;
  previewSupported: boolean;
}
