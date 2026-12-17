# FlowPilot AI — Database Design (PostgreSQL / Supabase)

## 1. Overview & Architecture Decisions

FlowPilot AI uses **PostgreSQL 15+** as its single primary relational database across all environments:
- **Development / Cloud Option:** Supabase hosted PostgreSQL (connected purely via standard PostgreSQL URI `DATABASE_URL`, using the **Session Pooler** or Direct Connection with SSL).
- **Local / Team Container Option:** PostgreSQL container via Docker Compose.
- **ORM & Migrations:** **SQLAlchemy 2.x** + **Alembic** inside `services/api/`.

> [!IMPORTANT]
> **Supabase Usage Boundary:** Supabase is used strictly as a managed PostgreSQL database host. All authentication (JWT + password hashing), RBAC authorization, organization isolation, approval policy checks, and audit logging live in **FastAPI (`services/api`)** — never bypassed via direct browser-to-database queries. Switching between Supabase and Docker PostgreSQL requires changing only `DATABASE_URL` in `services/api/.env`.

### Core Design Conventions
- **Primary Keys:** `UUID` (`gen_random_uuid()` / Python `uuid4`) for non-enumerable, distributed-safe IDs.
- **Timestamps:** `TIMESTAMPTZ` (UTC) for `created_at` and `updated_at`.
- **Semi-Structured Data:** `JSONB` for workflow step definitions, input schemas, extraction results, and settings payloads so schemas stay synchronized with [`apps/web/src/types/`](../../apps/web/src/types/workflow.ts).
- **Multi-Tenant Isolation:** Organization-scoped resources carry `organization_id` (nullable for personal individual workspaces) and `owner_user_id` / `user_id` with indexed foreign keys.
- **Security & Immutability:**
  - `users.password_hash` stores only strong salted hashes (Argon2/bcrypt).
  - Secret credentials (`integrations.encrypted_secret`, `user_provider_keys.encrypted_key`) are encrypted at rest and never returned in API responses (only `has_secret_configured` and `masked_hint`).
  - `audit_logs` is strictly **append-only** (no update or delete operations in repositories).

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ memberships : has
    organizations ||--o{ memberships : contains
    roles ||--o{ memberships : assigns
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : mapped_to

    users ||--o| user_settings : configures
    users ||--o{ user_sessions : holds

    users ||--o{ workflows : owns
    organizations ||--o{ workflows : scopes
    workflow_templates ||--o{ workflows : instantiates
    workflows ||--o{ workflow_versions : tracks

    workflows ||--o{ workflow_executions : runs
    workflow_versions ||--o{ workflow_executions : snapshots
    users ||--o{ workflow_executions : triggers
    workflow_executions ||--o{ execution_steps : contains
    workflow_executions ||--o{ execution_logs : emits
    workflow_executions ||--o{ approvals : requests
    execution_steps ||--o| approvals : gates

    users ||--o{ workspace_files : owns
    organizations ||--o{ workspace_files : scopes
    workspace_files ||--o{ workspace_files : parent_of
    workspace_files ||--o{ document_extractions : extracts

    users ||--o{ audit_logs : performs
    organizations ||--o{ audit_logs : records
    users ||--o{ notifications : receives
    organizations ||--o{ integrations : configures
```

---

## 3. Core Tables & Columns

### 3.1 Identity, Access Control & Organizations

#### `roles`
Defines platform and organization roles (`super_admin`, `org_admin`, `manager`, `member`, plus custom admin roles).
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `slug` | `VARCHAR(64)` | UNIQUE, NOT NULL | e.g. `super_admin`, `org_admin`, `manager`, `member` |
| `name` | `VARCHAR(100)` | UNIQUE, NOT NULL | Human-readable role name |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | |
| `is_system` | `BOOLEAN` | NOT NULL, DEFAULT `false` | Protects built-in roles from deletion |
| `grants_admin_portal` | `BOOLEAN` | NOT NULL, DEFAULT `false` | Gates `/admin/*` access |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | |

#### `permissions`
Canonical RBAC permission catalog matching `PermissionModule` (`users`, `organizations`, `workflows`, `executions`, `integrations`, `audit_logs`, `system_settings`) × `PermissionAction` (`view`, `create`, `edit`, `delete`, `manage`).
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `module` | `VARCHAR(64)` | NOT NULL | e.g. `workflows` |
| `action` | `VARCHAR(32)` | NOT NULL | e.g. `manage` |
| `code` | `VARCHAR(100)` | UNIQUE, NOT NULL | e.g. `workflows:manage` |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | |

- **Unique Index:** `(module, action)`

#### `role_permissions`
Join table mapping `roles` to `permissions`.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `role_id` | `UUID` | PK, FK → `roles.id` ON DELETE CASCADE | |
| `permission_id` | `UUID` | PK, FK → `permissions.id` ON DELETE CASCADE | |
| `granted_at` | `TIMESTAMPTZ` | NOT NULL | |

#### `users`
Authenticated platform accounts.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `email` | `VARCHAR(255)` | UNIQUE, NOT NULL | Stored lowercase |
| `full_name` | `VARCHAR(150)` | NOT NULL | |
| `password_hash` | `VARCHAR(255)` | NOT NULL | Salted hash; never exposed |
| `avatar_url` | `TEXT` | NULL | |
| `account_role` | `VARCHAR(16)` | NOT NULL, DEFAULT `'user'` | `'user'` \| `'admin'` |
| `platform_role_id` | `UUID` | FK → `roles.id` ON DELETE RESTRICT | Primary platform role |
| `status` | `VARCHAR(24)` | NOT NULL, DEFAULT `'active'` | `'active'` \| `'suspended'` \| `'pending'` |
| `email_verified` | `BOOLEAN` | NOT NULL, DEFAULT `false` | |
| `onboarding_completed` | `BOOLEAN` | NOT NULL, DEFAULT `false` | |
| `onboarding_profile` | `JSONB` | NOT NULL, DEFAULT `'{}'` | Role, interests, goals, timezone, country |
| `last_active_at` | `TIMESTAMPTZ` | NULL | |
| `password_changed_at` | `TIMESTAMPTZ` | NULL | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | |

- **Indexes:** `ix_users_email` (unique), `ix_users_status`, `ix_users_platform_role_id`.

#### `organizations`
Companies, colleges, and teams grouping users and shared workspaces.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `name` | `VARCHAR(150)` | NOT NULL | |
| `slug` | `VARCHAR(150)` | UNIQUE, NOT NULL | |
| `org_type` | `VARCHAR(32)` | NOT NULL | `'Company'` \| `'College'` \| `'Team'` |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | |
| `admin_user_id` | `UUID` | FK → `users.id` ON DELETE RESTRICT | Primary org admin |
| `status` | `VARCHAR(24)` | NOT NULL, DEFAULT `'active'` | `'active'` \| `'inactive'` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | |

#### `memberships`
Links `users` to `organizations` with an organization-scoped `role_id`.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE | |
| `organization_id` | `UUID` | NOT NULL, FK → `organizations.id` ON DELETE CASCADE | |
| `role_id` | `UUID` | NOT NULL, FK → `roles.id` ON DELETE RESTRICT | |
| `status` | `VARCHAR(24)` | NOT NULL, DEFAULT `'active'` | `'active'` \| `'invited'` \| `'suspended'` |
| `joined_at` | `TIMESTAMPTZ` | NOT NULL | |

- **Unique Index:** `(user_id, organization_id)`
- **Indexes:** `ix_memberships_org_id`, `ix_memberships_user_id`.

#### `user_sessions`
Tracks active refresh/session tokens for session revocation (`POST /users/me/sessions/revoke-others`).
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE | |
| `token_jti_hash` | `VARCHAR(128)` | UNIQUE, NOT NULL | Hashed JWT `jti` / refresh token |
| `device_label` | `VARCHAR(255)` | NOT NULL, DEFAULT `'Web Browser'` | |
| `ip_address` | `VARCHAR(64)` | NULL | |
| `last_active_at` | `TIMESTAMPTZ` | NOT NULL | |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL | |
| `revoked_at` | `TIMESTAMPTZ` | NULL | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |

---

### 3.2 Workflows, Templates & Versioning

#### `workflow_templates`
Admin-published reusable templates displayed in Workflow Library & Admin Workflow Management.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `slug` | `VARCHAR(150)` | UNIQUE, NOT NULL | |
| `title` | `VARCHAR(200)` | NOT NULL | |
| `summary` | `VARCHAR(400)` | NOT NULL | |
| `description` | `TEXT` | NOT NULL | |
| `audience` | `VARCHAR(32)` | NOT NULL, DEFAULT `'all'` | `'student'` \| `'developer'` \| `'all'` |
| `category` | `VARCHAR(100)` | NOT NULL | |
| `permission_tier` | `VARCHAR(32)` | NOT NULL | `'read-only'` \| `'approval-gated'` \| `'sandboxed'` |
| `publication_status` | `VARCHAR(32)` | NOT NULL, DEFAULT `'draft'` | `'published'` \| `'unpublished'` \| `'disabled'` \| `'draft'` |
| `disable_reason` | `TEXT` | NULL | |
| `current_version` | `VARCHAR(32)` | NOT NULL, DEFAULT `'1.0.0'` | |
| `estimated_time_saved` | `VARCHAR(64)` | NOT NULL, DEFAULT `''` | |
| `sample_instruction` | `TEXT` | NOT NULL, DEFAULT `''` | |
| `tags` | `JSONB` | NOT NULL, DEFAULT `'[]'` | `string[]` |
| `steps` | `JSONB` | NOT NULL, DEFAULT `'[]'` | `WorkflowStepConfig[]` |
| `permissions` | `JSONB` | NOT NULL, DEFAULT `'[]'` | `WorkflowPermission[]` |
| `input_schema` | `JSONB` | NOT NULL, DEFAULT `'[]'` | `WorkflowInputField[]` |
| `default_inputs` | `JSONB` | NOT NULL, DEFAULT `'{}'` | `Record<string, string>` |
| `created_by_user_id` | `UUID` | NULL, FK → `users.id` ON DELETE SET NULL | |
| `organization_id` | `UUID` | NULL, FK → `organizations.id` ON DELETE SET NULL | Null = global template |
| `installations_count` | `INTEGER` | NOT NULL, DEFAULT `0` | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | |

#### `workflows`
User-owned / organization-scoped workflows.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE | Creator / owner |
| `organization_id` | `UUID` | NULL, FK → `organizations.id` ON DELETE SET NULL | |
| `template_id` | `UUID` | NULL, FK → `workflow_templates.id` ON DELETE SET NULL | If created from template |
| `name` | `VARCHAR(200)` | NOT NULL | |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | |
| `category` | `VARCHAR(100)` | NOT NULL | |
| `current_version` | `VARCHAR(32)` | NOT NULL, DEFAULT `'1.0.0'` | |
| `status` | `VARCHAR(24)` | NOT NULL, DEFAULT `'active'` | `'active'` \| `'draft'` \| `'paused'` \| `'archived'` |
| `source_type` | `VARCHAR(24)` | NOT NULL, DEFAULT `'custom'` | `'template'` \| `'ai_generated'` \| `'custom'` |
| `natural_language_prompt` | `TEXT` | NULL | Prompt used for Gemini planning |
| `schedule_label` | `VARCHAR(120)` | NULL | |
| `is_pinned` | `BOOLEAN` | NOT NULL, DEFAULT `false` | |
| `execution_count` | `INTEGER` | NOT NULL, DEFAULT `0` | |
| `last_executed_at` | `TIMESTAMPTZ` | NULL | |
| `steps` | `JSONB` | NOT NULL, DEFAULT `'[]'` | Current `WorkflowStepConfig[]` |
| `permissions` | `JSONB` | NOT NULL, DEFAULT `'[]'` | Current `WorkflowPermission[]` |
| `input_schema` | `JSONB` | NOT NULL, DEFAULT `'[]'` | Current `WorkflowInputField[]` |
| `default_inputs` | `JSONB` | NOT NULL, DEFAULT `'{}'` | |
| `adaptation_policy` | `JSONB` | NOT NULL, DEFAULT `'{}'` | `WorkflowAdaptationPolicy` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | |

- **Indexes:** `ix_workflows_user_status (user_id, status)`, `ix_workflows_org_id (organization_id)`, `ix_workflows_category`.

#### `workflow_versions`
Immutable version snapshots for rollback, export/import, and execution reproducibility.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `workflow_id` | `UUID` | NOT NULL, FK → `workflows.id` ON DELETE CASCADE | |
| `version` | `VARCHAR(32)` | NOT NULL | SemVer e.g. `1.0.0` |
| `changelog` | `TEXT` | NOT NULL, DEFAULT `''` | |
| `definition_snapshot` | `JSONB` | NOT NULL | Full portable package (`steps`, `permissions`, `input_schema`, `adaptation_policy`) |
| `published_by_user_id` | `UUID` | NULL, FK → `users.id` ON DELETE SET NULL | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |

- **Unique Index:** `(workflow_id, version)`

---

### 3.3 Executions, Steps, Logs & Human Approvals

#### `workflow_executions`
Tracks each execution run of a workflow and links to LangGraph checkpoint/thread state.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `workflow_id` | `UUID` | NOT NULL, FK → `workflows.id` ON DELETE CASCADE | |
| `workflow_version_id` | `UUID` | NULL, FK → `workflow_versions.id` ON DELETE SET NULL | Exact version executed |
| `user_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE | Triggered by |
| `organization_id` | `UUID` | NULL, FK → `organizations.id` ON DELETE SET NULL | |
| `status` | `VARCHAR(32)` | NOT NULL, DEFAULT `'queued'` | `'queued'` \| `'running'` \| `'waiting_approval'` \| `'completed'` \| `'failed'` \| `'cancelled'` |
| `trigger_source` | `VARCHAR(24)` | NOT NULL, DEFAULT `'manual'` | `'manual'` \| `'scheduled'` |
| `progress_percent` | `INTEGER` | NOT NULL, DEFAULT `0` | `0..100` |
| `current_step_id` | `UUID` | NULL | Active step |
| `inputs` | `JSONB` | NOT NULL, DEFAULT `'{}'` | Runtime user inputs |
| `selected_resource_ids` | `JSONB` | NOT NULL, DEFAULT `'[]'` | `UUID[]` of selected workspace items |
| `agent_thread_id` | `VARCHAR(128)` | NULL | LangGraph checkpoint thread ID |
| `output_summary` | `TEXT` | NULL | |
| `error_message` | `TEXT` | NULL | |
| `generated_files` | `JSONB` | NOT NULL, DEFAULT `'[]'` | `GeneratedArtifact[]` |
| `adaptation_events` | `JSONB` | NOT NULL, DEFAULT `'[]'` | `string[]` |
| `started_at` | `TIMESTAMPTZ` | NOT NULL | |
| `ended_at` | `TIMESTAMPTZ` | NULL | |
| `duration_ms` | `INTEGER` | NULL | |

- **Indexes:** `ix_executions_user_started (user_id, started_at DESC)`, `ix_executions_status (status)`, `ix_executions_workflow_id`, `ix_executions_org_id`.

#### `execution_steps`
Step-level progress, errors, verification outcomes, and recovery notes.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `execution_id` | `UUID` | NOT NULL, FK → `workflow_executions.id` ON DELETE CASCADE | |
| `step_order` | `INTEGER` | NOT NULL | |
| `title` | `VARCHAR(200)` | NOT NULL | |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | |
| `action_type` | `VARCHAR(32)` | NOT NULL | `discover`, `plan`, `read`, `transform`, `write`, `delete`, `command`, `verify` |
| `status` | `VARCHAR(32)` | NOT NULL, DEFAULT `'pending'` | `'pending'` \| `'running'` \| `'waiting_approval'` \| `'completed'` \| `'failed'` \| `'skipped'` |
| `requires_approval` | `BOOLEAN` | NOT NULL, DEFAULT `false` | |
| `is_destructive` | `BOOLEAN` | NOT NULL, DEFAULT `false` | |
| `output_summary` | `TEXT` | NULL | |
| `error_message` | `TEXT` | NULL | |
| `recovery_note` | `TEXT` | NULL | |
| `adaptation_applied` | `TEXT` | NULL | |
| `started_at` | `TIMESTAMPTZ` | NULL | |
| `completed_at` | `TIMESTAMPTZ` | NULL | |
| `duration_ms` | `INTEGER` | NULL | |

- **Indexes:** `ix_execution_steps_exec_order (execution_id, step_order)`.

#### `execution_logs`
Structured timeline logs emitted during execution.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `execution_id` | `UUID` | NOT NULL, FK → `workflow_executions.id` ON DELETE CASCADE | |
| `step_id` | `UUID` | NULL, FK → `execution_steps.id` ON DELETE SET NULL | |
| `level` | `VARCHAR(24)` | NOT NULL | `'info'` \| `'warning'` \| `'error'` \| `'approval'` \| `'recovery'` |
| `message` | `TEXT` | NOT NULL | |
| `details` | `TEXT` | NULL | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |

- **Indexes:** `ix_execution_logs_exec_created (execution_id, created_at)`.

#### `approvals`
Human-in-the-loop approval gates. The backend re-verifies `status == 'approved'` immediately before any protected tool runs.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `execution_id` | `UUID` | NOT NULL, FK → `workflow_executions.id` ON DELETE CASCADE | |
| `workflow_id` | `UUID` | NOT NULL, FK → `workflows.id` ON DELETE CASCADE | |
| `step_id` | `UUID` | NOT NULL, FK → `execution_steps.id` ON DELETE CASCADE | |
| `requested_for_user_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE | Owner who can approve |
| `decided_by_user_id` | `UUID` | NULL, FK → `users.id` ON DELETE SET NULL | |
| `organization_id` | `UUID` | NULL, FK → `organizations.id` ON DELETE SET NULL | |
| `action_summary` | `TEXT` | NOT NULL | |
| `reason` | `TEXT` | NOT NULL | |
| `affected_paths` | `JSONB` | NOT NULL, DEFAULT `'[]'` | `string[]` |
| `permission_required` | `VARCHAR(64)` | NOT NULL | e.g. `fs:delete` |
| `risk_level` | `VARCHAR(16)` | NOT NULL | `'medium'` \| `'high'` |
| `is_destructive` | `BOOLEAN` | NOT NULL, DEFAULT `false` | |
| `consequences` | `JSONB` | NOT NULL, DEFAULT `'[]'` | `string[]` |
| `status` | `VARCHAR(24)` | NOT NULL, DEFAULT `'pending'` | `'pending'` \| `'approved'` \| `'rejected'` |
| `decision_note` | `TEXT` | NULL | |
| `requested_at` | `TIMESTAMPTZ` | NOT NULL | |
| `decided_at` | `TIMESTAMPTZ` | NULL | |

- **Indexes:** `ix_approvals_user_status (requested_for_user_id, status)`, `ix_approvals_execution_id (execution_id)`.

---

### 3.4 Workspace Files & AWS Textract Extractions

#### `workspace_files`
Virtual folder tree and uploaded files scoped to an authorized workspace.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE | |
| `organization_id` | `UUID` | NULL, FK → `organizations.id` ON DELETE SET NULL | |
| `parent_id` | `UUID` | NULL, FK → `workspace_files.id` ON DELETE CASCADE | Folder hierarchy |
| `name` | `VARCHAR(255)` | NOT NULL | Sanitized filename |
| `virtual_path` | `TEXT` | NOT NULL | Logical path inside sandboxed workspace |
| `storage_key` | `TEXT` | NULL | Disk/object key (null for folders) |
| `resource_type` | `VARCHAR(16)` | NOT NULL | `'folder'` \| `'file'` |
| `mime_type` | `VARCHAR(128)` | NULL | Validated MIME type |
| `extension` | `VARCHAR(32)` | NULL | |
| `size_bytes` | `BIGINT` | NULL | |
| `sha256_checksum` | `VARCHAR(64)` | NULL | Integrity check |
| `preview_supported` | `BOOLEAN` | NOT NULL, DEFAULT `false` | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | |

- **Unique Index:** `(user_id, virtual_path)`
- **Indexes:** `ix_workspace_files_user_parent (user_id, parent_id)`, `ix_workspace_files_org_id`.

#### `document_extractions`
Tracks AWS Textract (or local Mock Textract) document processing status and persisted extraction payloads.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `workspace_file_id` | `UUID` | NOT NULL, FK → `workspace_files.id` ON DELETE CASCADE | |
| `user_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE | |
| `organization_id` | `UUID` | NULL, FK → `organizations.id` ON DELETE SET NULL | |
| `provider` | `VARCHAR(32)` | NOT NULL | `'aws_textract'` \| `'mock_textract'` |
| `textract_job_id` | `VARCHAR(128)` | NULL | Async Textract job ID for large PDFs |
| `status` | `VARCHAR(32)` | NOT NULL, DEFAULT `'pending'` | `'pending'` \| `'processing'` \| `'completed'` \| `'failed'` |
| `extracted_text` | `TEXT` | NULL | Plain detected text |
| `key_value_pairs` | `JSONB` | NOT NULL, DEFAULT `'[]'` | Extracted form fields |
| `tables` | `JSONB` | NOT NULL, DEFAULT `'[]'` | Extracted table structures |
| `metadata` | `JSONB` | NOT NULL, DEFAULT `'{}'` | Page count, confidence summary |
| `error_message` | `TEXT` | NULL | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |
| `completed_at` | `TIMESTAMPTZ` | NULL | |

- **Indexes:** `ix_doc_extractions_file_id (workspace_file_id)`, `ix_doc_extractions_status`.

---

### 3.5 Audit Logs, Integrations, Notifications & Settings

#### `audit_logs`
Immutable, append-only audit trail shared by User History & Admin Audit Logs.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `actor_user_id` | `UUID` | NULL, FK → `users.id` ON DELETE SET NULL | |
| `actor_name` | `VARCHAR(150)` | NOT NULL | Snapshot so history survives user edits |
| `actor_email` | `VARCHAR(255)` | NOT NULL | |
| `organization_id` | `UUID` | NULL, FK → `organizations.id` ON DELETE SET NULL | |
| `workflow_id` | `UUID` | NULL, FK → `workflows.id` ON DELETE SET NULL | |
| `execution_id` | `UUID` | NULL, FK → `workflow_executions.id` ON DELETE SET NULL | |
| `action` | `VARCHAR(64)` | NOT NULL | e.g. `execution_started`, `approval_granted`, `user_login`, `security_event` |
| `action_label` | `VARCHAR(120)` | NOT NULL | |
| `resource_type` | `VARCHAR(32)` | NOT NULL | `user`, `organization`, `workflow`, `execution`, `integration`, `role`, `settings`, `session` |
| `resource_id` | `VARCHAR(64)` | NULL | |
| `resource_name` | `VARCHAR(200)` | NOT NULL, DEFAULT `''` | |
| `result` | `VARCHAR(24)` | NOT NULL | `'success'` \| `'failure'` \| `'blocked'` \| `'warning'` |
| `description` | `TEXT` | NOT NULL | |
| `ip_address` | `VARCHAR(64)` | NULL | |
| `metadata` | `JSONB` | NOT NULL, DEFAULT `'{}'` | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |

- **Indexes:** `ix_audit_logs_created_at (created_at DESC)`, `ix_audit_logs_actor_user_id`, `ix_audit_logs_org_id`, `ix_audit_logs_action`.

#### `integrations`
Platform/org-level connector configurations (Gemini LLM, AWS Textract, etc.).
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `slug` | `VARCHAR(64)` | UNIQUE, NOT NULL | e.g. `google_gemini`, `aws_textract` |
| `name` | `VARCHAR(120)` | NOT NULL | |
| `category` | `VARCHAR(64)` | NOT NULL | `'AI Providers'`, `'File System Tools'`, etc. |
| `description` | `TEXT` | NOT NULL, DEFAULT `''` | |
| `enabled` | `BOOLEAN` | NOT NULL, DEFAULT `false` | |
| `status` | `VARCHAR(32)` | NOT NULL, DEFAULT `'not_configured'` | `'connected'` \| `'configured'` \| `'not_configured'` \| `'disabled'` \| `'error'` |
| `endpoint_url` | `TEXT` | NULL | |
| `model_name` | `VARCHAR(120)` | NULL | e.g. `gemini-2.5-flash` |
| `supported_tools` | `JSONB` | NOT NULL, DEFAULT `'[]'` | |
| `requires_secret` | `BOOLEAN` | NOT NULL, DEFAULT `true` | |
| `encrypted_secret` | `TEXT` | NULL | Encrypted at rest; never returned to client |
| `masked_credential_hint` | `VARCHAR(32)` | NULL | e.g. `AIza••••9f2A` |
| `config` | `JSONB` | NOT NULL, DEFAULT `'{}'` | |
| `last_sync_at` | `TIMESTAMPTZ` | NULL | |
| `last_error` | `TEXT` | NULL | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | |

#### `notifications`
In-app notifications for both user and admin portals.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | NOT NULL, FK → `users.id` ON DELETE CASCADE | |
| `audience` | `VARCHAR(16)` | NOT NULL, DEFAULT `'user'` | `'user'` \| `'admin'` |
| `notification_type` | `VARCHAR(48)` | NOT NULL | `workflow_completed`, `approval_required`, etc. |
| `severity` | `VARCHAR(16)` | NOT NULL, DEFAULT `'info'` | `'info'` \| `'warning'` \| `'danger'` |
| `title` | `VARCHAR(200)` | NOT NULL | |
| `message` | `TEXT` | NOT NULL | |
| `is_read` | `BOOLEAN` | NOT NULL, DEFAULT `false` | |
| `action_url` | `TEXT` | NULL | |
| `workflow_id` | `UUID` | NULL, FK → `workflows.id` ON DELETE SET NULL | |
| `execution_id` | `UUID` | NULL, FK → `workflow_executions.id` ON DELETE SET NULL | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL | |

- **Indexes:** `ix_notifications_user_unread (user_id, is_read, created_at DESC)`.

#### `user_settings`
Stores user preferences, notification flags, and AI model preference (defaulting to `google_gemini`).
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `user_id` | `UUID` | PK, FK → `users.id` ON DELETE CASCADE | |
| `role_label` | `VARCHAR(120)` | NOT NULL, DEFAULT `'Member'` | |
| `bio` | `TEXT` | NULL | |
| `preferences` | `JSONB` | NOT NULL, DEFAULT `'{}'` | Language, compact mode, approval flags |
| `ai_settings` | `JSONB` | NOT NULL, DEFAULT `'{}'` | `selectedProvider: "google_gemini"`, `selectedModel`, etc. |
| `notification_preferences` | `JSONB` | NOT NULL, DEFAULT `'{}'` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | |

#### `platform_settings`
Singleton-style global platform settings controlled by Super Admins (`key = 'global'`).
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `key` | `VARCHAR(64)` | PK | `'global'` |
| `settings` | `JSONB` | NOT NULL | `general`, `users`, `workflows`, `security`, `system` |
| `updated_by_user_id` | `UUID` | NULL, FK → `users.id` ON DELETE SET NULL | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL | |

---

## 4. Supabase Connection & Migration Setup

1. **Connection String Format (`services/api/.env`):**
   - Use Supabase's **Session Pooler** URI (recommended for IPv4 compatibility on Windows + Alembic DDL):
     ```env
     DATABASE_URL=postgresql+psycopg://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
     ```
2. **Migration Workflow:**
   - All schema changes are authored in SQLAlchemy models under `services/api/app/models/` and applied via Alembic (`alembic upgrade head`).
   - Do not manually edit tables in the Supabase UI after migrations begin, so `alembic_version` stays synchronized across the team.
3. **Seed Data (`init_db.py`):**
   - Idempotently seeds the 4 system roles (`super_admin`, `org_admin`, `manager`, `member`), the canonical `permissions` matrix, default `platform_settings`, and the `google_gemini` + `aws_textract` integration entries.
