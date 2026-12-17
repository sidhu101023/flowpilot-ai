"""Root API v1 router."""

from fastapi import APIRouter

from app.api.v1.endpoints import audit, auth, executions, files, users, workflows

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(workflows.router)
api_router.include_router(files.router)
api_router.include_router(executions.executions_router)
api_router.include_router(executions.approvals_router)
api_router.include_router(audit.audit_router)
api_router.include_router(audit.notifications_router)
