import type { ApprovalDecisionPayload, ApprovalRequest } from '@/types/approval';
import type { WorkflowExecution } from '@/types/execution';
import { getActiveUserContext, readPortalStore, updatePortalStore } from '@/services/mock/mockStore';
import { API_CONFIG, ApiClientError, apiRequest } from './client';

function delay(ms = 220): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export interface ApprovalService {
  listApprovals(statusFilter?: ApprovalRequest['status']): Promise<ApprovalRequest[]>;
  getApprovalById(approvalId: string): Promise<ApprovalRequest | null>;
  decideApproval(
    approvalId: string,
    payload: ApprovalDecisionPayload
  ): Promise<{ approval: ApprovalRequest; execution: WorkflowExecution | null }>;
}

const mockApprovalService: ApprovalService = {
  async listApprovals(statusFilter) {
    await delay(140);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    return store.approvals.filter(
      (a) => a.userId === userId && (!statusFilter || a.status === statusFilter)
    );
  },

  async getApprovalById(approvalId) {
    await delay(100);
    const { userId } = getActiveUserContext();
    const store = readPortalStore();
    return (
      store.approvals.find((a) => a.id === approvalId && a.userId === userId) ?? null
    );
  },

  async decideApproval(approvalId, payload) {
    await delay(260);
    const { userId, fullName } = getActiveUserContext();
    const store = readPortalStore();
    const target = store.approvals.find(
      (a) => a.id === approvalId && a.userId === userId
    );

    if (!target) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Approval request not found.',
        status: 404,
      });
    }

    if (target.status !== 'pending') {
      throw new ApiClientError({
        code: 'ALREADY_DECIDED',
        message: `This approval request was already ${target.status}.`,
        status: 409,
      });
    }

    if (
      target.isDestructive &&
      payload.decision === 'approved' &&
      !payload.destructiveConfirmed
    ) {
      throw new ApiClientError({
        code: 'DESTRUCTIVE_CONFIRMATION_REQUIRED',
        message:
          'Destructive actions require explicit confirmation of consequences before approval.',
        status: 400,
      });
    }

    const now = new Date().toISOString();
    let updatedApproval: ApprovalRequest = {
      ...target,
      status: payload.decision,
      decidedAt: now,
      decisionNote: payload.note?.trim() || undefined,
    };
    let updatedExecution: WorkflowExecution | null = null;
    let nextPendingApproval: ApprovalRequest | null = null;

    updatePortalStore((curr) => {
      const exec = curr.executions.find((e) => e.id === target.executionId);
      let nextExecutions = curr.executions;

      if (exec) {
        if (payload.decision === 'rejected') {
          updatedExecution = {
            ...exec,
            status: 'cancelled',
            endedAt: now,
            pendingApprovalId: undefined,
            errorMessage: `Action "${target.stepTitle}" was rejected by ${fullName}. Associated operation did not execute.`,
            steps: exec.steps.map((s) => {
              if (s.id === target.stepId) {
                return {
                  ...s,
                  status: 'failed',
                  completedAt: now,
                  errorMessage: 'Rejected by user at approval checkpoint.',
                };
              }
              if (s.status === 'pending') {
                return { ...s, status: 'skipped' };
              }
              return s;
            }),
            logs: [
              ...exec.logs,
              {
                id: `log-rej-${Date.now()}`,
                timestamp: now,
                level: 'error',
                stepId: target.stepId,
                message: `Approval rejected by ${fullName}. Action "${target.stepTitle}" prevented from executing.${payload.note ? ` Reason: ${payload.note}` : ''}`,
              },
            ],
          };
        } else {
          // Approved: mark current step completed, check if another approval step remains
          const approvedIdx = exec.steps.findIndex((s) => s.id === target.stepId);
          const nextApprovalIdx = exec.steps.findIndex(
            (s, i) => i > approvedIdx && s.requiresApproval && s.status === 'pending'
          );

          const nextSteps = exec.steps.map((s, i) => {
            if (i === approvedIdx) {
              return {
                ...s,
                status: 'completed' as const,
                completedAt: now,
                durationMs: 2500,
                outputSummary: `Approved by ${fullName} and recorded in demo execution log.`,
              };
            }
            if (nextApprovalIdx === -1 && i > approvedIdx && s.status === 'pending') {
              return {
                ...s,
                status: 'completed' as const,
                startedAt: now,
                completedAt: now,
                durationMs: 1800,
                outputSummary: `Completed "${s.title}".`,
              };
            }
            if (nextApprovalIdx !== -1 && i > approvedIdx && i < nextApprovalIdx) {
              return {
                ...s,
                status: 'completed' as const,
                startedAt: now,
                completedAt: now,
                durationMs: 1800,
              };
            }
            if (i === nextApprovalIdx) {
              return {
                ...s,
                status: 'waiting_approval' as const,
                startedAt: now,
              };
            }
            return s;
          });

          if (nextApprovalIdx !== -1) {
            const nextStep = exec.steps[nextApprovalIdx];
            nextPendingApproval = {
              id: `apr-${Date.now().toString(36)}`,
              executionId: exec.id,
              workflowId: exec.workflowId,
              workflowName: exec.workflowName,
              stepId: nextStep.id,
              stepTitle: nextStep.title,
              userId,
              actionSummary: `${nextStep.title}: ${nextStep.description}`,
              reason: `Step ${nextStep.order} requires explicit permission before continuing.`,
              affectedPaths: target.affectedPaths,
              permissionRequired: nextStep.isDestructive
                ? 'fs:delete / overwrite'
                : 'fs:write',
              riskLevel: nextStep.isDestructive ? 'high' : 'medium',
              isDestructive: Boolean(nextStep.isDestructive),
              consequences: [
                'Modifies workspace resources at the configured destination path',
              ],
              status: 'pending',
              requestedAt: now,
            };
          }

          const isNowDone = nextApprovalIdx === -1;
          const isAssignmentRun =
            isNowDone &&
            /assignment|dbms|submission|rubric/i.test(
              `${exec.workflowName} ${Object.values(exec.inputs).join(' ')}`
            );
          const assignmentTitle =
            Object.values(exec.inputs)
              .find((v) => v.includes('/Assignments/'))
              ?.split('/')
              .pop()
              ?.replace(/[_-]+/g, ' ') || 'DBMS Mini Project';

          const generatedArtifact = isAssignmentRun
            ? {
                id: `ws-gen-${Date.now().toString(36)}`,
                name: `${assignmentTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-submission-package.md`,
                path: `/workspace/Assignments/${assignmentTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-submission-package.md`,
                sizeBytes: 1240,
                mimeType: 'text/markdown',
                createdAt: now,
                previewContent: `# Assignment: ${assignmentTitle}\n\n**Status:** Ready for review (Approved by ${fullName})\n\n- Assignment instructions identified\n- 4 reference documents organized\n- 8 subtasks generated\n- Submission checklist prepared\n- Final PDF approved for LMS submission\n\n## 8 Subtasks\n1. [x] Review assignment instructions & scope\n2. [x] Confirm deadline and grading rubric\n3. [x] Organize 4 reference documents\n4. [x] Design ER diagram & relational schema\n5. [x] Normalize schema to BCNF & prepare SQL queries\n6. [x] Compile IEEE-formatted draft report\n7. [x] Verify naming convention & format requirements\n8. [x] Student review & final package approval granted\n`,
              }
            : null;

          updatedExecution = {
            ...exec,
            status: isNowDone ? 'completed' : 'waiting_approval',
            endedAt: isNowDone ? now : undefined,
            durationMs: isNowDone ? 12400 : undefined,
            progressPercent: isNowDone
              ? 100
              : Math.round((nextApprovalIdx / nextSteps.length) * 100),
            currentStepId: isNowDone ? undefined : nextSteps[nextApprovalIdx].id,
            pendingApprovalId: nextPendingApproval?.id,
            outputSummary: isAssignmentRun
              ? `Assignment: ${assignmentTitle} — Ready for review. Assignment instructions identified, 4 reference documents organized, 8 subtasks generated, submission checklist prepared, final PDF approved by ${fullName}.`
              : isNowDone
                ? `Approved and completed "${exec.workflowName}" in demo mode.`
                : undefined,
            generatedFiles: generatedArtifact
              ? [
                  {
                    id: generatedArtifact.id,
                    name: generatedArtifact.name,
                    path: generatedArtifact.path,
                    sizeBytes: generatedArtifact.sizeBytes,
                    mimeType: generatedArtifact.mimeType,
                    createdAt: generatedArtifact.createdAt,
                  },
                ]
              : exec.generatedFiles,
            steps: nextSteps,
            logs: [
              ...exec.logs,
              {
                id: `log-app-${Date.now()}`,
                timestamp: now,
                level: 'approval',
                stepId: target.stepId,
                message: `Approval granted by ${fullName} for "${target.stepTitle}".`,
              },
              ...(isNowDone
                ? [
                    {
                      id: `log-fin-${Date.now() + 1}`,
                      timestamp: now,
                      level: 'info' as const,
                      message: `Execution ${exec.id} completed successfully.`,
                    },
                  ]
                : [
                    {
                      id: `log-wait-${Date.now() + 1}`,
                      timestamp: now,
                      level: 'approval' as const,
                      stepId: nextPendingApproval?.stepId,
                      message: `Paused at next checkpoint "${nextPendingApproval?.stepTitle}".`,
                    },
                  ]),
            ],
          };
        }

        nextExecutions = curr.executions.map((e) =>
          e.id === exec.id && updatedExecution ? updatedExecution : e
        );
      }

      const nextApprovals = [
        ...(nextPendingApproval ? [nextPendingApproval] : []),
        ...curr.approvals.map((a) => (a.id === approvalId ? updatedApproval : a)),
      ];

      let nextWorkspaceItems = curr.workspaceItems;
      const newArtifact = updatedExecution?.generatedFiles?.[0];
      if (
        payload.decision === 'approved' &&
        newArtifact &&
        !curr.workspaceItems.some((item) => item.path === newArtifact.path)
      ) {
        const assignmentsFolder = curr.workspaceItems.find(
          (item) => item.path === '/workspace/Assignments' && item.type === 'folder'
        );
        nextWorkspaceItems = [
          {
            id: newArtifact.id,
            userId,
            parentId: assignmentsFolder?.id ?? null,
            name: newArtifact.name,
            path: newArtifact.path,
            type: 'file',
            sizeBytes: newArtifact.sizeBytes,
            mimeType: newArtifact.mimeType,
            extension: 'md',
            modifiedAt: now,
            previewSupported: true,
            previewContent: `# Assignment Submission Package\n\nApproved by ${fullName} for ${target.workflowName}.\n\n- Assignment instructions identified\n- 4 reference documents organized\n- 8 subtasks generated\n- Submission checklist prepared\n- Final PDF ready for submission`,
          },
          ...curr.workspaceItems,
        ];
      }

      return {
        ...curr,
        approvals: nextApprovals,
        executions: nextExecutions,
        workspaceItems: nextWorkspaceItems,
        notifications: [
          {
            id: `notif-${Date.now().toString(36)}`,
            userId,
            type:
              payload.decision === 'rejected'
                ? 'security_event'
                : nextPendingApproval
                  ? 'approval_required'
                  : 'workflow_completed',
            title:
              payload.decision === 'rejected'
                ? `Action rejected: ${target.workflowName}`
                : nextPendingApproval
                  ? `Next approval required: ${target.workflowName}`
                  : `${target.workflowName} completed`,
            message:
              payload.decision === 'rejected'
                ? `"${target.stepTitle}" was blocked from executing.`
                : nextPendingApproval
                  ? `Paused at "${nextPendingApproval.stepTitle}".`
                  : `Approved action "${target.stepTitle}" completed.`,
            createdAt: now,
            read: false,
            actionUrl: `/dashboard/executions/${target.executionId}`,
            executionId: target.executionId,
            workflowId: target.workflowId,
          },
          ...curr.notifications,
        ],
        auditLogs: [
          {
            id: `aud-${Date.now().toString(36)}`,
            userId,
            timestamp: now,
            workflowId: target.workflowId,
            workflowName: target.workflowName,
            executionId: target.executionId,
            action:
              payload.decision === 'approved' ? 'approval_granted' : 'approval_rejected',
            actionLabel:
              payload.decision === 'approved' ? 'Approval Granted' : 'Approval Rejected',
            description:
              payload.decision === 'approved'
                ? `Approved "${target.stepTitle}" (${target.permissionRequired}).`
                : `Rejected "${target.stepTitle}" — prevented execution.${payload.note ? ` Note: ${payload.note}` : ''}`,
            status: payload.decision === 'approved' ? 'success' : 'blocked',
            actor: fullName,
            metadata: {
              approvalId: target.id,
              isDestructive: target.isDestructive,
            },
            immutable: true,
          },
          ...curr.auditLogs,
        ],
      };
    });

    return { approval: updatedApproval, execution: updatedExecution };
  },
};

const fastApiApprovalService: ApprovalService = {
  async listApprovals(statusFilter) {
    const query = statusFilter ? `?status=${statusFilter}` : '';
    const res = await apiRequest<ApprovalRequest[]>(`/approvals${query}`);
    return res.data;
  },
  async getApprovalById(approvalId) {
    const res = await apiRequest<ApprovalRequest>(`/approvals/${approvalId}`);
    return res.data;
  },
  async decideApproval(approvalId, payload) {
    const res = await apiRequest<{
      approval: ApprovalRequest;
      execution: WorkflowExecution | null;
    }>(`/approvals/${approvalId}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};

export const approvalService: ApprovalService =
  API_CONFIG.authMode === 'fastapi' ? fastApiApprovalService : mockApprovalService;
