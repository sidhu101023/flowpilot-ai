"""Idempotent database seed script for roles, permissions, settings, and integrations."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.identity import Permission, Role, RolePermission
from app.models.system import Integration, PlatformSettings
from app.models.workflow import WorkflowTemplate

PERMISSION_MODULES = (
    "users",
    "organizations",
    "workflows",
    "executions",
    "integrations",
    "audit_logs",
    "system_settings",
)
PERMISSION_ACTIONS = ("view", "create", "edit", "delete", "manage")

SYSTEM_ROLES: list[dict[str, Any]] = [
    {
        "slug": "super_admin",
        "name": "Super Admin",
        "description": "Full platform administrator access across all organizations and settings.",
        "is_system": True,
        "grants_admin_portal": True,
        "grants": "*",
    },
    {
        "slug": "org_admin",
        "name": "Organization Admin",
        "description": "Manage users, workflows, executions, and integrations within assigned organizations.",
        "is_system": True,
        "grants_admin_portal": True,
        "grants": {
            "users": ("view", "create", "edit", "manage"),
            "organizations": ("view", "edit"),
            "workflows": ("view", "create", "edit", "delete", "manage"),
            "executions": ("view", "create", "manage"),
            "integrations": ("view", "edit"),
            "audit_logs": ("view",),
        },
    },
    {
        "slug": "manager",
        "name": "Manager",
        "description": "Review workflows, executions, and audit activity for teams.",
        "is_system": True,
        "grants_admin_portal": True,
        "grants": {
            "users": ("view",),
            "organizations": ("view",),
            "workflows": ("view", "create", "edit"),
            "executions": ("view", "create"),
            "audit_logs": ("view",),
        },
    },
    {
        "slug": "member",
        "name": "Member",
        "description": "Standard authenticated user access to the FlowPilot AI workspace.",
        "is_system": True,
        "grants_admin_portal": False,
        "grants": {
            "workflows": ("view", "create", "edit"),
            "executions": ("view", "create"),
        },
    },
]

DEFAULT_PLATFORM_SETTINGS: dict[str, Any] = {
    "general": {
        "platformName": "FlowPilot AI",
        "platformDescription": "Universal AI-powered workflow automation platform.",
        "logoPreset": "default",
        "customLogoUrl": "",
        "defaultLanguage": "en",
        "timezone": "UTC",
    },
    "users": {
        "registrationEnabled": True,
        "defaultRoleId": "member",
        "requireEmailVerification": False,
        "minPasswordLength": 8,
        "autoSuspendInactiveDays": 0,
    },
    "workflows": {
        "maxConcurrentExecutions": 5,
        "maxDailyExecutionsPerUser": 100,
        "executionTimeoutSec": 300,
        "allowedCategories": [
            "File & Folder Management",
            "Documentation & Reports",
            "Code Documentation",
            "Project Setup",
            "Education & Coursework",
            "Research & Productivity",
            "AI & ML Workflows",
        ],
    },
    "security": {
        "sessionTimeoutMinutes": 60,
        "maxConcurrentSessions": 5,
        "requireMfaForAdmins": False,
        "allowOAuthLogin": False,
        "requireApprovalForDestructive": True,
        "requireApprovalForExternalApi": True,
        "defaultPermissionTier": "approval-gated",
    },
    "system": {
        "maintenanceMode": False,
        "maintenanceMessage": "",
        "platformBannerEnabled": False,
        "platformBannerText": "",
        "maxUploadSizeMb": 25,
        "maxWorkflowSteps": 20,
    },
}

DEFAULT_INTEGRATIONS: list[dict[str, Any]] = [
    {
        "slug": "google_gemini",
        "name": "Google Gemini",
        "category": "AI Providers",
        "description": "Primary LLM provider for workflow planning, reasoning, and verification.",
        "enabled": True,
        "status": "not_configured",
        "model_name": "gemini-2.5-flash",
        "supported_tools": ["workflow_planning", "structured_output", "verification"],
        "requires_secret": True,
        "config": {"provider": "gemini", "temperature": 0.2},
    },
    {
        "slug": "aws_textract",
        "name": "AWS Textract",
        "category": "File System Tools",
        "description": "Document text, form key-value, and table extraction for PDFs and images.",
        "enabled": True,
        "status": "configured",
        "supported_tools": ["detect_document_text", "analyze_document"],
        "requires_secret": True,
        "config": {"mode": "mock", "region": "us-east-1"},
    },
]

DEFAULT_TEMPLATES: list[dict[str, Any]] = [
    {
        "slug": "invoice-pdf-summary",
        "title": "Invoice PDF Extractor & Monthly Summary",
        "summary": "Scan uploaded PDF invoices with Textract, extract vendor totals, and compile a summary report.",
        "description": "Automatically discovers PDF invoices in your workspace, runs AWS Textract extraction for form key-values and line-item tables, and builds an organized monthly summary.",
        "audience": "all",
        "category": "Documentation & Reports",
        "permission_tier": "approval-gated",
        "publication_status": "published",
        "current_version": "1.0.0",
        "estimated_time_saved": "~2 hrs / week",
        "sample_instruction": "Scan my /workspace/Invoices folder, extract totals from each PDF, and generate a monthly report.",
        "tags": ["invoices", "textract", "pdf", "reports"],
        "steps": [
            {
                "id": "tpl-step-1",
                "order": 1,
                "title": "Discover Invoice PDFs",
                "description": "List PDF invoices inside the selected workspace folder.",
                "actionType": "discover",
                "requiresApproval": False,
                "estimatedDurationSec": 3,
            },
            {
                "id": "tpl-step-2",
                "order": 2,
                "title": "Extract Key-Values & Tables",
                "description": "Run Textract document analysis on discovered PDFs.",
                "actionType": "read",
                "requiresApproval": False,
                "estimatedDurationSec": 6,
            },
            {
                "id": "tpl-step-3",
                "order": 3,
                "title": "Write Summary Report",
                "description": "Save formatted monthly summary report to /workspace/Reports.",
                "actionType": "write",
                "requiresApproval": True,
                "estimatedDurationSec": 4,
            },
        ],
        "permissions": [
            {
                "id": "tpl-perm-1",
                "scope": "fs:read",
                "label": "Read Workspace Invoices",
                "description": "Read PDF files inside /workspace/Invoices.",
                "riskLevel": "low",
                "requiresApproval": False,
                "targetPath": "/workspace/Invoices",
            },
            {
                "id": "tpl-perm-2",
                "scope": "fs:write",
                "label": "Write Summary Report",
                "description": "Create report file inside /workspace/Reports.",
                "riskLevel": "medium",
                "requiresApproval": True,
                "targetPath": "/workspace/Reports",
            },
        ],
        "input_schema": [
            {
                "name": "sourceFolder",
                "label": "Invoices Folder",
                "type": "path",
                "required": True,
                "defaultValue": "/workspace/Invoices",
            }
        ],
        "default_inputs": {"sourceFolder": "/workspace/Invoices"},
    },
    {
        "slug": "study-notes-digest",
        "title": "Lecture Notes & Study Guide Builder",
        "summary": "Collect lecture notes from your workspace and synthesize a clean topic-by-topic study guide.",
        "description": "Reads markdown, text, or scanned PDF notes inside your workspace and structures key concepts, definitions, and review questions.",
        "audience": "student",
        "category": "Education & Coursework",
        "permission_tier": "read-only",
        "publication_status": "published",
        "current_version": "1.0.0",
        "estimated_time_saved": "~90 mins / week",
        "sample_instruction": "Summarize my lecture notes into a structured exam study guide.",
        "tags": ["students", "notes", "study-guide", "gemini"],
        "steps": [
            {
                "id": "tpl-study-1",
                "order": 1,
                "title": "Discover Course Materials",
                "description": "Locate lecture notes in the selected folder.",
                "actionType": "discover",
                "requiresApproval": False,
                "estimatedDurationSec": 3,
            },
            {
                "id": "tpl-study-2",
                "order": 2,
                "title": "Synthesize Study Guide",
                "description": "Organize key topics and review questions using Gemini.",
                "actionType": "transform",
                "requiresApproval": False,
                "estimatedDurationSec": 6,
            },
            {
                "id": "tpl-study-3",
                "order": 3,
                "title": "Verify Output Completeness",
                "description": "Verify generated study guide structure.",
                "actionType": "verify",
                "requiresApproval": False,
                "estimatedDurationSec": 2,
            },
        ],
        "permissions": [
            {
                "id": "tpl-study-perm-1",
                "scope": "fs:read",
                "label": "Read Course Notes",
                "description": "Read files inside /workspace/Notes.",
                "riskLevel": "low",
                "requiresApproval": False,
                "targetPath": "/workspace/Notes",
            },
            {
                "id": "tpl-study-perm-2",
                "scope": "ai:reason",
                "label": "AI Summarization",
                "description": "Synthesize notes using Google Gemini.",
                "riskLevel": "low",
                "requiresApproval": False,
            },
        ],
        "input_schema": [
            {
                "name": "notesPath",
                "label": "Notes Folder",
                "type": "path",
                "required": True,
                "defaultValue": "/workspace/Notes",
            }
        ],
        "default_inputs": {"notesPath": "/workspace/Notes"},
    },
    {
        "slug": "safeguarded-workspace-cleanup",
        "title": "Safeguarded Workspace Cleanup",
        "summary": "Detect stale or duplicate draft files and require human approval before deleting anything.",
        "description": "Audits draft folders for duplicates or outdated temporary files, then pauses at a mandatory human approval gate before any file deletion.",
        "audience": "developer",
        "category": "File & Folder Management",
        "permission_tier": "approval-gated",
        "publication_status": "published",
        "current_version": "1.0.0",
        "estimated_time_saved": "~45 mins / week",
        "sample_instruction": "Find duplicate or stale draft files and ask for my approval before deleting them.",
        "tags": ["cleanup", "approval-gate", "safety"],
        "steps": [
            {
                "id": "tpl-clean-1",
                "order": 1,
                "title": "Scan Drafts Folder",
                "description": "Inspect file timestamps and duplicates.",
                "actionType": "discover",
                "requiresApproval": False,
                "estimatedDurationSec": 3,
            },
            {
                "id": "tpl-clean-2",
                "order": 2,
                "title": "Delete Flagged Files",
                "description": "Remove approved stale files safely.",
                "actionType": "delete",
                "requiresApproval": True,
                "isDestructive": True,
                "estimatedDurationSec": 3,
            },
            {
                "id": "tpl-clean-3",
                "order": 3,
                "title": "Verify & Audit Cleanup",
                "description": "Confirm cleanup results and write audit entry.",
                "actionType": "verify",
                "requiresApproval": False,
                "estimatedDurationSec": 2,
            },
        ],
        "permissions": [
            {
                "id": "tpl-clean-perm-1",
                "scope": "fs:read",
                "label": "Scan Workspace Folder",
                "description": "Inspect file metadata in /workspace/Drafts.",
                "riskLevel": "low",
                "requiresApproval": False,
                "targetPath": "/workspace/Drafts",
            },
            {
                "id": "tpl-clean-perm-2",
                "scope": "fs:delete",
                "label": "Delete Approved Files",
                "description": "Requires explicit human approval before file removal.",
                "riskLevel": "high",
                "requiresApproval": True,
                "targetPath": "/workspace/Drafts",
            },
        ],
        "input_schema": [
            {
                "name": "targetFolder",
                "label": "Target Folder",
                "type": "path",
                "required": True,
                "defaultValue": "/workspace/Drafts",
            }
        ],
        "default_inputs": {"targetFolder": "/workspace/Drafts"},
    },
    {
        "slug": "assignment-submission-organizer",
        "title": "Assignment Submission & Readiness Organizer",
        "summary": "Discover assignment instructions, extract deadlines and rubrics, generate an 8-subtask checklist, verify readiness, and pause for student approval.",
        "description": "Collects assignment PDFs, DOCX rubrics, and reference materials, separates instructions from references, extracts deadlines/format/word count/questions, creates an 8-subtask plan, prepares a draft submission package, verifies naming & missing items, and requires explicit student approval before finalizing.",
        "audience": "student",
        "category": "Education & Coursework",
        "permission_tier": "approval-gated",
        "publication_status": "published",
        "current_version": "1.0.0",
        "estimated_time_saved": "~2 hrs / assignment",
        "sample_instruction": "Organize /workspace/Assignments/DBMS_Mini_Project, extract deadlines and rubric requirements, generate 8 subtasks, verify readiness, and pause for my approval before finalizing.",
        "tags": ["students", "assignments", "dbms", "checklist", "submission", "approval-gate"],
        "steps": [
            {
                "id": "tpl-assign-1",
                "order": 1,
                "title": "Collect Assignment Folder & Inputs",
                "description": "Collect PDFs, DOCX files, and reference materials from the selected assignment folder.",
                "actionType": "discover",
                "requiresApproval": False,
                "estimatedDurationSec": 3,
            },
            {
                "id": "tpl-assign-2",
                "order": 2,
                "title": "AI File Discovery (Instructions vs References)",
                "description": "Identify assignment instructions, grading rubrics, reference documents, and submission requirements.",
                "actionType": "discover",
                "requiresApproval": False,
                "estimatedDurationSec": 4,
            },
            {
                "id": "tpl-assign-3",
                "order": 3,
                "title": "Extract Deadlines, Format & Word Count",
                "description": "Extract submission deadline, required format, word count, questions, and LMS submission instructions.",
                "actionType": "read",
                "requiresApproval": False,
                "estimatedDurationSec": 5,
            },
            {
                "id": "tpl-assign-4",
                "order": 4,
                "title": "Plan 8-Subtask Checklist & Deadlines",
                "description": "Create an actionable checklist with 8 subtasks and target deadlines.",
                "actionType": "plan",
                "requiresApproval": False,
                "estimatedDurationSec": 4,
            },
            {
                "id": "tpl-assign-5",
                "order": 5,
                "title": "Prepare Draft Submission Package",
                "description": "Organize reference materials and assemble a draft submission package.",
                "actionType": "transform",
                "requiresApproval": False,
                "estimatedDurationSec": 5,
            },
            {
                "id": "tpl-assign-6",
                "order": 6,
                "title": "Verify Files, Naming & Missing Components",
                "description": "Check required files, naming conventions, file formats, and missing components.",
                "actionType": "verify",
                "requiresApproval": False,
                "estimatedDurationSec": 3,
            },
            {
                "id": "tpl-assign-7",
                "order": 7,
                "title": "Student Review & Approve Final Package",
                "description": "Student reviews the readiness checklist and approves the final submission package.",
                "actionType": "write",
                "requiresApproval": True,
                "estimatedDurationSec": 3,
            },
        ],
        "permissions": [
            {
                "id": "tpl-assign-perm-1",
                "scope": "fs:read",
                "label": "Read Assignment Folder",
                "description": "Read PDFs, DOCX files, and reference materials inside /workspace/Assignments.",
                "riskLevel": "low",
                "requiresApproval": False,
                "targetPath": "/workspace/Assignments",
            },
            {
                "id": "tpl-assign-perm-2",
                "scope": "ai:reason",
                "label": "Requirement Extraction & Subtask Planning",
                "description": "Extract deadlines, format, word count, and generate an 8-subtask checklist.",
                "riskLevel": "low",
                "requiresApproval": False,
            },
            {
                "id": "tpl-assign-perm-3",
                "scope": "fs:write",
                "label": "Finalize Submission Package",
                "description": "Save submission checklist and package after explicit student approval.",
                "riskLevel": "medium",
                "requiresApproval": True,
                "targetPath": "/workspace/Assignments",
            },
        ],
        "input_schema": [
            {
                "name": "assignmentFolder",
                "label": "Assignment Folder",
                "type": "path",
                "required": True,
                "defaultValue": "/workspace/Assignments/DBMS_Mini_Project",
            },
            {
                "name": "submissionFormat",
                "label": "Submission Format",
                "type": "select",
                "required": True,
                "defaultValue": "PDF",
                "options": ["PDF", "DOCX", "ZIP Package"],
            },
        ],
        "default_inputs": {
            "assignmentFolder": "/workspace/Assignments/DBMS_Mini_Project",
            "submissionFormat": "PDF",
        },
    },
]


def seed_permissions(db: Session) -> dict[str, Permission]:
    """Ensure all canonical module:action permission rows exist."""
    existing = {p.code: p for p in db.scalars(select(Permission)).all()}
    for module in PERMISSION_MODULES:
        for action in PERMISSION_ACTIONS:
            code = f"{module}:{action}"
            if code not in existing:
                perm = Permission(
                    module=module,
                    action=action,
                    code=code,
                    description=f"Allow {action} access on {module.replace('_', ' ')}",
                )
                db.add(perm)
                existing[code] = perm
    db.flush()
    return existing


def seed_roles(db: Session, perms_by_code: dict[str, Permission]) -> None:
    """Ensure system roles and their default permissions exist."""
    existing_roles = {r.slug: r for r in db.scalars(select(Role)).all()}
    for spec in SYSTEM_ROLES:
        role = existing_roles.get(spec["slug"])
        if role is None:
            role = Role(
                slug=spec["slug"],
                name=spec["name"],
                description=spec["description"],
                is_system=spec["is_system"],
                grants_admin_portal=spec["grants_admin_portal"],
            )
            db.add(role)
            db.flush()

        existing_perm_ids = {
            rp.permission_id
            for rp in db.scalars(
                select(RolePermission).where(RolePermission.role_id == role.id)
            ).all()
        }

        grants = spec["grants"]
        target_codes = (
            list(perms_by_code.keys())
            if grants == "*"
            else [
                f"{module}:{action}"
                for module, actions in grants.items()
                for action in actions
            ]
        )

        for code in target_codes:
            perm = perms_by_code[code]
            if perm.id not in existing_perm_ids:
                db.add(RolePermission(role_id=role.id, permission_id=perm.id))


def seed_platform_settings(db: Session) -> None:
    """Ensure the global platform_settings singleton exists."""
    if db.get(PlatformSettings, "global") is None:
        db.add(PlatformSettings(key="global", settings=DEFAULT_PLATFORM_SETTINGS))


def seed_integrations(db: Session) -> None:
    """Ensure baseline Gemini and AWS Textract integration rows exist."""
    existing = {i.slug for i in db.scalars(select(Integration)).all()}
    for item in DEFAULT_INTEGRATIONS:
        if item["slug"] not in existing:
            db.add(Integration(**item))


def seed_templates(db: Session) -> None:
    """Ensure starter published workflow templates exist in Workflow Library."""
    existing = {t.slug for t in db.scalars(select(WorkflowTemplate)).all()}
    for tpl in DEFAULT_TEMPLATES:
        if tpl["slug"] not in existing:
            db.add(WorkflowTemplate(**tpl))


def init_db() -> None:
    """Run all idempotent seeders inside a single transaction."""
    with SessionLocal() as db:
        perms = seed_permissions(db)
        seed_roles(db, perms)
        seed_platform_settings(db)
        seed_integrations(db)
        seed_templates(db)
        db.commit()


if __name__ == "__main__":
    init_db()
    print("FlowPilot AI database seeded successfully.")
