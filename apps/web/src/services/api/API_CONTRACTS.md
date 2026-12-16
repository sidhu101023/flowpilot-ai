# FlowPilot AI — Frontend API Contracts

All User Portal services in `apps/web/src/services/api/` switch cleanly between `mock` and `fastapi` modes via `VITE_AUTH_MODE`.

Base URL: `VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`)
All responses follow `{ data: T, meta?: { requestId, timestamp } }` and require authenticated user context (`Authorization: Bearer <token>` or HttpOnly session cookie).

## 1. Workflows (`workflowService.ts`)
- `GET /workflows/templates` -> `MarketplaceTemplate[]`
- `GET /workflows/templates/{templateId}` -> `MarketplaceTemplate`
- `GET /workflows` -> `UserWorkflow[]` (scoped to authenticated user)
- `GET /workflows/{workflowId}` -> `UserWorkflow`
- `POST /workflows` -> `UserWorkflow` (body: `CreateWorkflowPayload`)
- `PATCH /workflows/{workflowId}` -> `UserWorkflow`
- `POST /workflows/{workflowId}/duplicate` -> `UserWorkflow`
- `DELETE /workflows/{workflowId}` -> `204 No Content`
- `GET /workflows/{workflowId}/export` -> `{ filename: string, content: string }`
- `POST /workflows/plan` -> `AiWorkflowPlanResponse` (body: `AiWorkflowPlanRequest`)

## 2. Executions (`executionService.ts`)
- `GET /executions` -> `WorkflowExecution[]`
- `GET /executions/{executionId}` -> `WorkflowExecution`
- `POST /executions` -> `WorkflowExecution` (body: `StartExecutionPayload`)
- `POST /executions/{executionId}/cancel` -> `WorkflowExecution`

## 3. Approvals (`approvalService.ts`)
- `GET /approvals?status=pending|approved|rejected` -> `ApprovalRequest[]`
- `GET /approvals/{approvalId}` -> `ApprovalRequest`
- `POST /approvals/{approvalId}/decision` -> `{ approval: ApprovalRequest, execution: WorkflowExecution | null }`

## 4. Workspace & Files (`workspaceService.ts`)
- `GET /files/workspace` -> `WorkspaceConnection` (exposes actual backend/Rings runtime capabilities)
- `GET /files?parent_id=...` -> `WorkspaceItem[]`
- `GET /files/all` -> `WorkspaceItem[]`
- `POST /files/folders` -> `WorkspaceItem`
- `POST /files/upload` -> `WorkspaceItem` (`multipart/form-data`)
- `GET /files/{itemId}/download` -> `{ filename, content, mimeType }`

## 5. Audit & History (`auditService.ts`)
- `GET /audit` -> `AuditLogEntry[]` (immutable, append-only)

## 6. Notifications (`notificationService.ts`)
- `GET /notifications` -> `PortalNotification[]`
- `POST /notifications/{id}/read` -> `204`
- `POST /notifications/read-all` -> `204`

## 7. User Settings (`settingsService.ts`)
- `GET /users/me/settings` -> `UserSettings`
- `PATCH /users/me/profile` -> `UserSettings`
- `PATCH /users/me/preferences` -> `UserSettings`
- `PATCH /users/me/notifications` -> `UserSettings`
- `PATCH /users/me/ai-settings` -> `UserSettings`
- `POST /users/me/ai-providers/{providerId}/key` -> `{ settings, notice }` (write-only key submission; keys are never returned)
- `POST /users/me/password` -> `{ message }`
- `POST /users/me/sessions/revoke-others` -> `UserSettings`
- `POST /users/me/integrations/{integrationId}/toggle` -> `UserSettings`

## 8. Admin Portal (`adminService.ts`)
All `/admin/*` endpoints require authenticated administrator context and server-side RBAC verification (`Super Admin`, `Organization Admin`, `Manager`, or custom admin role).

- `GET /admin/me/permissions` -> `{ role: PlatformRole, userId: string }`
- `GET /admin/notifications` -> `AdminNotification[]`
- `POST /admin/notifications/{id}/read` -> `204`
- `POST /admin/notifications/read-all` -> `204`
- `GET /admin/search?q=...` -> `AdminGlobalSearchResult[]`
- `GET /admin/overview` -> `AdminOverviewData`
- `GET /admin/users` -> `AdminUserRecord[]`
- `GET /admin/users/{userId}` -> `AdminUserDetails`
- `PATCH /admin/users/{userId}` -> `AdminUserRecord`
- `POST /admin/users/{userId}/status` -> `AdminUserRecord` (`{ status: 'active' | 'suspended' }`)
- `POST /admin/users/{userId}/role` -> `AdminUserRecord` (`{ roleId }`, enforces last Super Admin safeguard)
- `GET /admin/organizations` -> `OrganizationRecord[]`
- `GET /admin/organizations/{orgId}` -> `OrganizationDetails`
- `POST /admin/organizations` -> `OrganizationRecord`
- `PATCH /admin/organizations/{orgId}` -> `OrganizationRecord`
- `POST /admin/organizations/{orgId}/status` -> `OrganizationRecord`
- `GET /admin/workflows` -> `AdminWorkflowRecord[]`
- `POST /admin/workflows` -> `AdminWorkflowRecord`
- `PATCH /admin/workflows/{workflowId}` -> `AdminWorkflowRecord`
- `POST /admin/workflows/{workflowId}/status` -> `AdminWorkflowRecord`
- `GET /admin/executions` -> `AdminExecutionRecord[]`
- `GET /admin/executions/{executionId}` -> `AdminExecutionRecord`
- `POST /admin/executions/{executionId}/cancel` -> `AdminExecutionRecord` (never exposes approval bypass)
- `GET /admin/integrations` -> `AdminIntegration[]` (masked credential hints only; never returns secrets)
- `POST /admin/integrations/{integrationId}/toggle` -> `AdminIntegration`
- `PATCH /admin/integrations/{integrationId}` -> `AdminIntegration` (write-only secret rotation)
- `GET /admin/roles` -> `PlatformRole[]`
- `POST /admin/roles` -> `PlatformRole`
- `PATCH /admin/roles/{roleId}` -> `PlatformRole`
- `GET /admin/audit-logs` -> `AdminAuditLog[]` (immutable, append-only)
- `GET /admin/system-health` -> `SystemHealthSnapshot`
- `GET /admin/settings` -> `PlatformSettings`
- `PUT /admin/settings` -> `PlatformSettings`
- `POST /admin/settings/reset` -> `PlatformSettings`
