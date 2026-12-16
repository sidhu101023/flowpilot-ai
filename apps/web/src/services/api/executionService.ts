import type { ApprovalRequest } from '@/types/approval';
import type {
  ExecutionStep,
  StartExecutionPayload,
  WorkflowExecution,
} from '@/types/execution';
import { getActiveUserContext, readPortalStore, updatePortalStore } from '@/services/mock/mockStore';
import { API_CONFIG, ApiClientError, apiRequest } from './client';

function delay(ms = 220): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface ExecutionService {
  listExecutions(): Promise<WorkflowExecution[]>;
  getExecutionById(executionId: string): Promise<WorkflowExecution>;
  startExecution(payload: StartExecutionPayload): Promise<WorkflowExecution>;
  cancelExecution(executionId: string): Promise<WorkflowExecution>;
}

const mockExecutionService: ExecutionService = {
  async listExecutions() {
    await delay(160);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    return store.executions.filter((e) => e.userId === userId);
  },

  async getExecutionById(executionId) {
    await delay(120);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    const found = store.executions.find(
      (e) => e.id === executionId && e.userId === userId
    );
    if (!found) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Execution record not found.',
        status: 404,
      });
    }
    return found;
  },

  async startExecution(payload) {
    await delay(300);
    if (!payload.confirmedPermissions) {
      throw new ApiClientError({
        code: 'PERMISSION_NOT_CONFIRMED',
        message: 'You must review and confirm workflow permissions before starting execution.',
        status: 400,
      });
    }

    const { userId, fullName } = getActiveUserContext();
    const store = readPortalStore();
    const workflow = store.workflows.find(
      (w) => w.id === payload.workflowId && w.userId === userId
    );

    if (!workflow) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Workflow not found.',
        status: 404,
      });
    }

    const now = new Date().toISOString();
    const executionId = `exec-${Date.now().toString(36)}`;
    const firstApprovalIdx = workflow.steps.findIndex((s) => s.requiresApproval);

    const steps: ExecutionStep[] = workflow.steps.map((step, idx) => {
      if (firstApprovalIdx === -1) {
        return {
          id: step.id,
          order: step.order,
          title: step.title,
          description: step.description,
          status: 'completed',
          startedAt: now,
          completedAt: now,
          durationMs: (step.estimatedDurationSec ?? 3) * 1000,
          requiresApproval: step.requiresApproval,
          isDestructive: step.isDestructive,
          outputSummary: `Step ${step.order} completed in demo execution mode.`,
        };
      }

      if (idx < firstApprovalIdx) {
        return {
          id: step.id,
          order: step.order,
          title: step.title,
          description: step.description,
          status: 'completed',
          startedAt: now,
          completedAt: now,
          durationMs: (step.estimatedDurationSec ?? 3) * 1000,
          requiresApproval: step.requiresApproval,
          isDestructive: step.isDestructive,
          outputSummary: `Prepared context for "${step.title}".`,
        };
      }

      if (idx === firstApprovalIdx) {
        return {
          id: step.id,
          order: step.order,
          title: step.title,
          description: step.description,
          status: 'waiting_approval',
          startedAt: now,
          requiresApproval: true,
          isDestructive: step.isDestructive,
        };
      }

      return {
        id: step.id,
        order: step.order,
        title: step.title,
        description: step.description,
        status: 'pending',
        requiresApproval: step.requiresApproval,
        isDestructive: step.isDestructive,
      };
    });

    const waitingApproval = firstApprovalIdx !== -1;
    const progressPercent = waitingApproval
      ? Math.max(15, Math.round((firstApprovalIdx / steps.length) * 100))
      : 100;

    let createdApproval: ApprovalRequest | null = null;
    if (waitingApproval) {
      const approvalStep = workflow.steps[firstApprovalIdx];
      const targetInput =
        Object.values(payload.inputs).find((v) => v.startsWith('/')) || '/workspace';

      createdApproval = {
        id: `apr-${Date.now().toString(36)}`,
        executionId,
        workflowId: workflow.id,
        workflowName: workflow.name,
        stepId: approvalStep.id,
        stepTitle: approvalStep.title,
        userId,
        actionSummary: `${approvalStep.title}: ${approvalStep.description}`,
        reason: `Step ${approvalStep.order} requires explicit permission before modifying workspace resources.`,
        affectedPaths: [targetInput],
        permissionRequired: approvalStep.isDestructive
          ? `fs:delete / overwrite (${targetInput})`
          : `fs:write (${targetInput})`,
        riskLevel: approvalStep.isDestructive ? 'high' : 'medium',
        isDestructive: Boolean(approvalStep.isDestructive),
        consequences: approvalStep.isDestructive
          ? [
              'May overwrite or permanently delete files inside the target path',
              'Cannot be automatically reverted after confirmation',
            ]
          : [
              'Creates or updates files inside the selected workspace path',
              'All changes are recorded in the immutable audit trail',
            ],
        status: 'pending',
        requestedAt: now,
      };
    }

    const newExecution: WorkflowExecution = {
      id: executionId,
      workflowId: workflow.id,
      workflowName: workflow.name,
      userId,
      status: waitingApproval ? 'waiting_approval' : 'completed',
      startedAt: now,
      endedAt: waitingApproval ? undefined : now,
      durationMs: waitingApproval ? undefined : steps.length * 3000,
      progressPercent,
      currentStepId: waitingApproval ? workflow.steps[firstApprovalIdx].id : undefined,
      triggerSource: 'manual',
      inputs: payload.inputs,
      selectedResourceIds: payload.selectedResourceIds,
      pendingApprovalId: createdApproval?.id,
      isMockExecution: true,
      steps,
      logs: [
        {
          id: `log-start-${Date.now()}`,
          timestamp: now,
          level: 'info',
          message: `Started workflow "${workflow.name}" in local demo mode.`,
        },
        ...(waitingApproval && createdApproval
          ? [
              {
                id: `log-apr-${Date.now()}`,
                timestamp: now,
                level: 'approval' as const,
                stepId: createdApproval.stepId,
                message: `Paused at "${createdApproval.stepTitle}". Waiting for user approval (${createdApproval.id}).`,
              },
            ]
          : [
              {
                id: `log-done-${Date.now()}`,
                timestamp: now,
                level: 'info' as const,
                message: 'All non-sensitive steps completed successfully.',
              },
            ]),
      ],
      outputSummary: waitingApproval
        ? undefined
        : `Completed "${workflow.name}" (read-only/non-destructive demo run).`,
      generatedFiles: [],
    };

    updatePortalStore((curr) => ({
      ...curr,
      workflows: curr.workflows.map((w) =>
        w.id === workflow.id
          ? {
              ...w,
              lastExecutedAt: now,
              executionCount: w.executionCount + 1,
              updatedAt: now,
            }
          : w
      ),
      executions: [newExecution, ...curr.executions],
      approvals: createdApproval ? [createdApproval, ...curr.approvals] : curr.approvals,
      notifications: [
        {
          id: `notif-${Date.now().toString(36)}`,
          userId,
          type: waitingApproval ? 'approval_required' : 'workflow_completed',
          title: waitingApproval
            ? `Approval required: ${workflow.name}`
            : `${workflow.name} completed`,
          message: waitingApproval
            ? `Paused at "${workflow.steps[firstApprovalIdx].title}" awaiting your decision.`
            : 'Execution finished cleanly.',
          createdAt: now,
          read: false,
          actionUrl: `/dashboard/executions/${executionId}`,
          executionId,
          workflowId: workflow.id,
        },
        ...curr.notifications,
      ],
      auditLogs: [
        {
          id: `aud-${Date.now().toString(36)}`,
          userId,
          timestamp: now,
          workflowId: workflow.id,
          workflowName: workflow.name,
          executionId,
          action: waitingApproval ? 'execution_started' : 'execution_completed',
          actionLabel: waitingApproval ? 'Execution Paused for Approval' : 'Execution Completed',
          description: waitingApproval
            ? `Started "${workflow.name}" and paused at "${workflow.steps[firstApprovalIdx].title}" for user approval.`
            : `Started and completed "${workflow.name}".`,
          status: waitingApproval ? 'warning' : 'success',
          actor: fullName,
          immutable: true,
        },
        ...curr.auditLogs,
      ],
    }));

    return newExecution;
  },

  async cancelExecution(executionId) {
    await delay(180);
    const { userId, fullName } = getActiveUserContext();
    const now = new Date().toISOString();
    let cancelled: WorkflowExecution | null = null;

    updatePortalStore((store) => {
      const nextExecs = store.executions.map((exec) => {
        if (exec.id !== executionId || exec.userId !== userId) return exec;
        cancelled = {
          ...exec,
          status: 'cancelled',
          endedAt: now,
          steps: exec.steps.map((s) =>
            s.status === 'running' || s.status === 'waiting_approval' || s.status === 'pending'
              ? { ...s, status: 'skipped' }
              : s
          ),
          logs: [
            ...exec.logs,
            {
              id: `log-cancel-${Date.now()}`,
              timestamp: now,
              level: 'warning',
              message: `Execution cancelled by ${fullName}.`,
            },
          ],
        };
        return cancelled;
      });

      if (!cancelled) return store;

      return {
        ...store,
        executions: nextExecs,
        approvals: store.approvals.map((a) =>
          a.executionId === executionId && a.status === 'pending'
            ? {
                ...a,
                status: 'rejected',
                decidedAt: now,
                decisionNote: 'Execution cancelled by user.',
              }
            : a
        ),
        auditLogs: [
          {
            id: `aud-${Date.now().toString(36)}`,
            userId,
            timestamp: now,
            workflowId: cancelled.workflowId,
            workflowName: cancelled.workflowName,
            executionId,
            action: 'execution_cancelled',
            actionLabel: 'Execution Cancelled',
            description: `Cancelled execution ${executionId}.`,
            status: 'warning',
            actor: fullName,
            immutable: true,
          },
          ...store.auditLogs,
        ],
      };
    });

    if (!cancelled) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Execution not found.',
        status: 404,
      });
    }
    return cancelled;
  },
};

const fastApiExecutionService: ExecutionService = {
  async listExecutions() {
    const res = await apiRequest<WorkflowExecution[]>('/executions');
    return res.data;
  },
  async getExecutionById(executionId) {
    const res = await apiRequest<WorkflowExecution>(`/executions/${executionId}`);
    return res.data;
  },
  async startExecution(payload) {
    const res = await apiRequest<WorkflowExecution>('/executions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  async cancelExecution(executionId) {
    const res = await apiRequest<WorkflowExecution>(`/executions/${executionId}/cancel`, {
      method: 'POST',
    });
    return res.data;
  },
};

export const executionService: ExecutionService =
  API_CONFIG.authMode === 'fastapi' ? fastApiExecutionService : mockExecutionService;
