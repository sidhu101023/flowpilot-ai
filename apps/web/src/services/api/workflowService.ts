import type {
  AiWorkflowPlanRequest,
  AiWorkflowPlanResponse,
  CreateWorkflowPayload,
  MarketplaceTemplate,
  UserWorkflow,
  WorkflowPermission,
  WorkflowStepConfig,
} from '@/types/workflow';
import { MARKETPLACE_TEMPLATES } from '@/services/mock/portalMockData';
import { getActiveUserContext, readPortalStore, updatePortalStore } from '@/services/mock/mockStore';
import { API_CONFIG, ApiClientError, apiRequest } from './client';

function delay(ms = 220): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function buildDemoAiPlan(req: AiWorkflowPlanRequest): AiWorkflowPlanResponse {
  const promptLower = req.prompt.toLowerCase();
  const isAssignment = /\b(assignment|rubric|submission|deadline|syllabus|mini[\s_-]*project|coursework|word[\s_-]*count|lms)\b/.test(
    `${promptLower} ${req.selectedResourcePaths.join(' ').toLowerCase()}`
  );
  if (isAssignment) {
    const folder = req.selectedResourcePaths[0] || '/workspace/Assignments/DBMS_Mini_Project';
    return {
      isDemoFallback: true,
      providerLabel: 'Demo Mode (Assignment Workflow Planner)',
      proposedName: 'Assignment Submission & Readiness Organizer',
      proposedDescription: req.prompt.trim(),
      proposedCategory: req.category || 'Education & Coursework',
      steps: [
        {
          id: 'assign-step-1',
          order: 1,
          title: 'Collect Assignment Folder & Inputs',
          description: `Collect PDFs, DOCX files, and reference materials from ${folder}.`,
          actionType: 'discover',
          requiresApproval: false,
          estimatedDurationSec: 3,
          adaptationHint: 'Adapts automatically to nested reference subfolders.',
        },
        {
          id: 'assign-step-2',
          order: 2,
          title: 'AI File Discovery (Instructions vs References)',
          description: 'Identify assignment instructions, grading rubrics, reference documents, and submission requirements.',
          actionType: 'discover',
          requiresApproval: false,
          estimatedDurationSec: 4,
        },
        {
          id: 'assign-step-3',
          order: 3,
          title: 'Extract Deadlines, Format & Word Count',
          description: 'Extract deadline, format, word count, questions, and submission instructions.',
          actionType: 'read',
          requiresApproval: false,
          estimatedDurationSec: 5,
        },
        {
          id: 'assign-step-4',
          order: 4,
          title: 'Plan 8-Subtask Checklist & Deadlines',
          description: 'Generate an 8-subtask checklist with target milestones.',
          actionType: 'plan',
          requiresApproval: false,
          estimatedDurationSec: 4,
        },
        {
          id: 'assign-step-5',
          order: 5,
          title: 'Prepare Draft Submission Package',
          description: 'Organize reference documents and prepare a draft submission package.',
          actionType: 'transform',
          requiresApproval: false,
          estimatedDurationSec: 5,
        },
        {
          id: 'assign-step-6',
          order: 6,
          title: 'Verify Files, Naming & Missing Components',
          description: 'Check required files, naming conventions, formats, and missing components.',
          actionType: 'verify',
          requiresApproval: false,
          estimatedDurationSec: 3,
        },
        {
          id: 'assign-step-7',
          order: 7,
          title: 'Student Review & Approve Final Package',
          description: 'Student reviews and approves the final submission package before finalizing.',
          actionType: 'write',
          requiresApproval: true,
          isDestructive: false,
          estimatedDurationSec: 3,
        },
      ],
      permissions: [
        {
          id: 'assign-perm-1',
          scope: 'fs:read',
          label: 'Read Assignment Folder & Documents',
          description: `Read PDFs, DOCX files, and references inside ${folder}.`,
          riskLevel: 'low',
          requiresApproval: false,
          targetPath: folder,
        },
        {
          id: 'assign-perm-2',
          scope: 'fs:write',
          label: 'Save Final Submission Package',
          description: 'Write organized submission package and checklist after student approval.',
          riskLevel: 'medium',
          requiresApproval: true,
          targetPath: '/workspace/Assignments',
        },
      ],
      inputSchema: [
        {
          name: 'assignmentFolder',
          label: 'Assignment Folder',
          type: 'path',
          required: true,
          defaultValue: folder,
        },
        {
          name: 'submissionFormat',
          label: 'Submission Format',
          type: 'select',
          required: true,
          defaultValue: 'PDF',
          options: ['PDF', 'DOCX', 'ZIP Package'],
        },
      ],
      defaultInputs: {
        assignmentFolder: folder,
        submissionFormat: 'PDF',
      },
      adaptationNotes: [
        'Automatically separates assignment instructions and rubrics from reference documents.',
        'Pauses at Step 7 for explicit student approval before finalizing the submission package.',
      ],
    };
  }

  const hasDelete = /\b(delete|remove|clean|purge|wipe)\b/.test(promptLower);
  const hasReport = /\b(report|summary|digest|pdf|markdown|document)\b/.test(promptLower);
  const hasOrganize = /\b(organize|sort|move|folder|group|collect)\b/.test(promptLower);
  const scheduleMatch = req.prompt.match(/\b(every\s+\w+|daily|weekly|monthly)\b/i);

  const primaryResource = req.selectedResourcePaths[0] || '/workspace/Inbox';
  const targetFolder = hasReport ? '/workspace/Reports' : '/workspace/Projects';

  const steps: WorkflowStepConfig[] = [
    {
      id: 'ai-step-1',
      order: 1,
      title: 'Discover & Index Selected Resources',
      description: `Scan ${req.selectedResourcePaths.length > 0 ? req.selectedResourcePaths.join(', ') : primaryResource} and inspect file metadata.`,
      actionType: 'discover',
      requiresApproval: false,
      estimatedDurationSec: 4,
      adaptationHint: 'Adapts automatically if folder nesting differs from expected layout.',
    },
  ];

  if (hasOrganize) {
    steps.push({
      id: 'ai-step-2',
      order: steps.length + 1,
      title: 'Group & Organize Workspace Files',
      description: 'Classify matching files into structured destination folders.',
      actionType: 'write',
      requiresApproval: true,
      estimatedDurationSec: 5,
    });
  }

  if (hasReport || !hasDelete) {
    steps.push({
      id: `ai-step-${steps.length + 1}`,
      order: steps.length + 1,
      title: 'Synthesize Structured Output',
      description: hasReport
        ? 'Compile collected items into a formatted summary report.'
        : 'Process workspace context and prepare requested workflow output.',
      actionType: 'transform',
      requiresApproval: false,
      estimatedDurationSec: 6,
    });
    steps.push({
      id: `ai-step-${steps.length + 1}`,
      order: steps.length + 1,
      title: 'Write Output Artifact',
      description: `Save generated output inside ${targetFolder}.`,
      actionType: 'write',
      requiresApproval: true,
      estimatedDurationSec: 3,
    });
  }

  if (hasDelete) {
    steps.push({
      id: `ai-step-${steps.length + 1}`,
      order: steps.length + 1,
      title: 'Delete Flagged Files (Safeguarded)',
      description: 'Remove flagged files only after explicit human approval.',
      actionType: 'delete',
      requiresApproval: true,
      isDestructive: true,
      estimatedDurationSec: 3,
    });
  }

  steps.push({
    id: `ai-step-${steps.length + 1}`,
    order: steps.length + 1,
    title: 'Verify Output & Record Audit Log',
    description: 'Confirm output integrity and write execution summary to audit history.',
    actionType: 'verify',
    requiresApproval: false,
    estimatedDurationSec: 2,
  });

  const permissions: WorkflowPermission[] = [
    {
      id: 'ai-perm-read',
      scope: 'fs:read',
      label: 'Read selected workspace files',
      description: `Inspect files inside ${primaryResource}.`,
      riskLevel: 'low',
      requiresApproval: false,
      targetPath: primaryResource,
    },
    {
      id: 'ai-perm-write',
      scope: 'fs:write',
      label: 'Write & organize output files',
      description: `Create folders or write generated documents to ${targetFolder}.`,
      riskLevel: 'medium',
      requiresApproval: true,
      targetPath: targetFolder,
    },
  ];

  if (hasDelete) {
    permissions.push({
      id: 'ai-perm-delete',
      scope: 'fs:delete',
      label: 'Delete flagged workspace files',
      description: 'Requires explicit destructive confirmation before any deletion runs.',
      riskLevel: 'high',
      requiresApproval: true,
      targetPath: primaryResource,
    });
  }

  const trimmedPrompt = req.prompt.trim();
  const titleWords = trimmedPrompt
    .replace(/[^\w\s-]/g, '')
    .split(/\s+/)
    .slice(0, 5)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');

  return {
    isDemoFallback: true,
    providerLabel: 'Demo Mode (FastAPI AI Planner Not Connected)',
    proposedName: titleWords ? `${titleWords} Workflow` : 'Custom AI Workflow',
    proposedDescription: trimmedPrompt,
    proposedCategory: req.category,
    scheduleLabel: scheduleMatch ? scheduleMatch[0] : undefined,
    steps,
    permissions,
    inputSchema: [
      {
        name: 'sourcePath',
        label: 'Source Workspace Path',
        type: 'path',
        required: true,
        defaultValue: primaryResource,
      },
      {
        name: 'outputPath',
        label: 'Destination Path',
        type: 'path',
        required: true,
        defaultValue: targetFolder,
      },
    ],
    defaultInputs: {
      sourcePath: primaryResource,
      outputPath: targetFolder,
    },
    adaptationNotes: [
      'Automatically adapts to nested subfolders if source directory layout varies.',
      'Pauses and asks for confirmation if expected input files are missing.',
      'Enforces human approval before writing or deleting files.',
    ],
  };
}

export interface WorkflowService {
  listTemplates(): Promise<MarketplaceTemplate[]>;
  getTemplateById(templateId: string): Promise<MarketplaceTemplate | null>;
  listMyWorkflows(): Promise<UserWorkflow[]>;
  getWorkflowById(workflowId: string): Promise<UserWorkflow>;
  createWorkflow(payload: CreateWorkflowPayload): Promise<UserWorkflow>;
  updateWorkflow(
    workflowId: string,
    patch: Partial<Omit<UserWorkflow, 'id' | 'userId' | 'createdAt'>>
  ): Promise<UserWorkflow>;
  duplicateWorkflow(workflowId: string): Promise<UserWorkflow>;
  deleteWorkflow(workflowId: string): Promise<void>;
  exportWorkflowJson(workflowId: string): Promise<{ filename: string; content: string }>;
  generateAiPlan(request: AiWorkflowPlanRequest): Promise<AiWorkflowPlanResponse>;
}

const mockWorkflowService: WorkflowService = {
  async listTemplates() {
    await delay(140);
    return MARKETPLACE_TEMPLATES;
  },

  async getTemplateById(templateId) {
    await delay(100);
    return (
      MARKETPLACE_TEMPLATES.find((t) => t.id === templateId || t.slug === templateId) ??
      null
    );
  },

  async listMyWorkflows() {
    await delay(160);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    return store.workflows.filter((w) => w.userId === userId);
  },

  async getWorkflowById(workflowId) {
    await delay(120);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    const found = store.workflows.find(
      (w) => w.id === workflowId && w.userId === userId
    );
    if (!found) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Workflow not found or you do not have permission to view it.',
        status: 404,
      });
    }
    return found;
  },

  async createWorkflow(payload) {
    await delay(250);
    const { userId, fullName } = getActiveUserContext();
    const now = new Date().toISOString();

    const created: UserWorkflow = {
      id: `uwf-${Date.now().toString(36)}`,
      userId,
      name: payload.name.trim(),
      description: payload.description.trim(),
      category: payload.category,
      version: '1.0.0',
      status: 'active',
      sourceType: payload.sourceType,
      templateId: payload.templateId,
      naturalLanguagePrompt: payload.naturalLanguagePrompt,
      scheduleLabel: payload.scheduleLabel,
      isDemoPlan: payload.isDemoPlan,
      createdAt: now,
      updatedAt: now,
      executionCount: 0,
      steps: payload.steps,
      permissions: payload.permissions,
      inputSchema: payload.inputSchema,
      defaultInputs: payload.defaultInputs,
      adaptationPolicy: payload.adaptationPolicy ?? {
        handleMissingFiles: 'ask_user',
        adaptFolderStructure: true,
        adaptInputFormats: true,
        autoRecoveryAttempts: 2,
      },
    };

    updatePortalStore((store) => ({
      ...store,
      workflows: [created, ...store.workflows],
      auditLogs: [
        {
          id: `aud-${Date.now().toString(36)}`,
          userId,
          timestamp: now,
          workflowId: created.id,
          workflowName: created.name,
          action: 'workflow_created',
          actionLabel: 'Workflow Created',
          description: `Created "${created.name}" (${created.sourceType.replace('_', ' ')}).`,
          status: 'success',
          actor: fullName,
          immutable: true,
        },
        ...store.auditLogs,
      ],
    }));

    return created;
  },

  async updateWorkflow(workflowId, patch) {
    await delay(180);
    const { userId, fullName } = getActiveUserContext();
    const now = new Date().toISOString();
    let updatedWorkflow: UserWorkflow | null = null;

    updatePortalStore((store) => {
      const nextWorkflows = store.workflows.map((w) => {
        if (w.id !== workflowId || w.userId !== userId) return w;
        updatedWorkflow = {
          ...w,
          ...patch,
          updatedAt: now,
        };
        return updatedWorkflow;
      });

      if (!updatedWorkflow) return store;

      return {
        ...store,
        workflows: nextWorkflows,
        auditLogs: [
          {
            id: `aud-${Date.now().toString(36)}`,
            userId,
            timestamp: now,
            workflowId,
            workflowName: updatedWorkflow.name,
            action: 'workflow_updated',
            actionLabel: 'Workflow Updated',
            description: `Updated configuration or status for "${updatedWorkflow.name}".`,
            status: 'success',
            actor: fullName,
            immutable: true,
          },
          ...store.auditLogs,
        ],
      };
    });

    if (!updatedWorkflow) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Workflow not found.',
        status: 404,
      });
    }

    return updatedWorkflow;
  },

  async duplicateWorkflow(workflowId) {
    await delay(180);
    const source = await this.getWorkflowById(workflowId);
    return this.createWorkflow({
      name: `${source.name} (Copy)`,
      description: source.description,
      category: source.category,
      sourceType: source.sourceType,
      templateId: source.templateId,
      naturalLanguagePrompt: source.naturalLanguagePrompt,
      scheduleLabel: source.scheduleLabel,
      isDemoPlan: source.isDemoPlan,
      steps: source.steps,
      permissions: source.permissions,
      inputSchema: source.inputSchema,
      defaultInputs: { ...source.defaultInputs },
      adaptationPolicy: { ...source.adaptationPolicy },
    });
  },

  async deleteWorkflow(workflowId) {
    await delay(180);
    const { userId, fullName } = getActiveUserContext();
    const now = new Date().toISOString();
    let deletedName = '';

    updatePortalStore((store) => {
      const target = store.workflows.find(
        (w) => w.id === workflowId && w.userId === userId
      );
      if (!target) return store;
      deletedName = target.name;
      return {
        ...store,
        workflows: store.workflows.filter((w) => w.id !== workflowId),
        auditLogs: [
          {
            id: `aud-${Date.now().toString(36)}`,
            userId,
            timestamp: now,
            workflowId,
            workflowName: deletedName,
            action: 'workflow_deleted',
            actionLabel: 'Workflow Deleted',
            description: `Removed workflow "${deletedName}" from My Workflows.`,
            status: 'warning',
            actor: fullName,
            immutable: true,
          },
          ...store.auditLogs,
        ],
      };
    });

    if (!deletedName) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Workflow not found.',
        status: 404,
      });
    }
  },

  async exportWorkflowJson(workflowId) {
    const workflow = await this.getWorkflowById(workflowId);
    const { userId, fullName } = getActiveUserContext();
    const now = new Date().toISOString();

    updatePortalStore((store) => ({
      ...store,
      auditLogs: [
        {
          id: `aud-${Date.now().toString(36)}`,
          userId,
          timestamp: now,
          workflowId: workflow.id,
          workflowName: workflow.name,
          action: 'workflow_exported',
          actionLabel: 'Workflow Exported',
          description: `Exported portable workflow JSON definition for "${workflow.name}".`,
          status: 'success',
          actor: fullName,
          immutable: true,
        },
        ...store.auditLogs,
      ],
    }));

    const safeSlug = workflow.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    return {
      filename: `${safeSlug || 'workflow'}.flowpilot.json`,
      content: JSON.stringify(
        {
          schemaVersion: '1.0',
          exportedAt: now,
          name: workflow.name,
          description: workflow.description,
          category: workflow.category,
          version: workflow.version,
          steps: workflow.steps,
          permissions: workflow.permissions,
          inputSchema: workflow.inputSchema,
          defaultInputs: workflow.defaultInputs,
          adaptationPolicy: workflow.adaptationPolicy,
        },
        null,
        2
      ),
    };
  },

  async generateAiPlan(request) {
    await delay(550);
    return buildDemoAiPlan(request);
  },
};

const fastApiWorkflowService: WorkflowService = {
  async listTemplates() {
    const res = await apiRequest<MarketplaceTemplate[]>('/workflows/templates');
    return res.data;
  },
  async getTemplateById(templateId) {
    const res = await apiRequest<MarketplaceTemplate>(`/workflows/templates/${templateId}`);
    return res.data;
  },
  async listMyWorkflows() {
    const res = await apiRequest<UserWorkflow[]>('/workflows');
    return res.data;
  },
  async getWorkflowById(workflowId) {
    const res = await apiRequest<UserWorkflow>(`/workflows/${workflowId}`);
    return res.data;
  },
  async createWorkflow(payload) {
    const res = await apiRequest<UserWorkflow>('/workflows', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  async updateWorkflow(workflowId, patch) {
    const res = await apiRequest<UserWorkflow>(`/workflows/${workflowId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  },
  async duplicateWorkflow(workflowId) {
    const res = await apiRequest<UserWorkflow>(`/workflows/${workflowId}/duplicate`, {
      method: 'POST',
    });
    return res.data;
  },
  async deleteWorkflow(workflowId) {
    await apiRequest(`/workflows/${workflowId}`, { method: 'DELETE' });
  },
  async exportWorkflowJson(workflowId) {
    const res = await apiRequest<{ filename: string; content: string }>(
      `/workflows/${workflowId}/export`
    );
    return res.data;
  },
  async generateAiPlan(request) {
    try {
      const res = await apiRequest<AiWorkflowPlanResponse>('/workflows/plan', {
        method: 'POST',
        body: JSON.stringify(request),
      });
      return res.data;
    } catch {
      return buildDemoAiPlan(request);
    }
  },
};

export const workflowService: WorkflowService =
  API_CONFIG.authMode === 'fastapi' ? fastApiWorkflowService : mockWorkflowService;
