"""FlowPilot AI Agent FastAPI service entrypoint."""

from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse

from app.core.config import get_agent_settings
from app.graph.builder import run_execution_graph, run_planning_graph
from app.llm.base import LLMConfigurationError
from app.llm.factory import get_llm_provider
from app.schemas.execution import AgentExecuteRequest, AgentExecuteResponse
from app.schemas.planning import AiWorkflowPlanRequest, AiWorkflowPlanResponse
from app.tools.documents.extractor import extract_document_content
from app.tools.documents.schemas import (
    DocumentExtractionRequest,
    DocumentExtractionResult,
)
from app.tools.documents.textract_client import TextractProcessingError
from app.tools.documents.validators import DocumentValidationError

settings = get_agent_settings()

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    debug=settings.debug,
)


@app.get("/health", tags=["health"])
def health_check() -> JSONResponse:
    """Report agent service status, LLM readiness, and Textract provider."""
    provider = get_llm_provider(settings)
    return JSONResponse(
        status_code=200,
        content={
            "status": "ok",
            "llm_provider": provider.provider_name,
            "model": provider.model_name,
            "gemini_configured": provider.is_configured(),
            "demo_fallback_enabled": settings.allow_demo_fallback,
            "textract_provider": settings.textract_provider,
        },
    )


@app.post("/agent/plan", response_model=AiWorkflowPlanResponse, tags=["planning"])
def plan_workflow(request: AiWorkflowPlanRequest) -> AiWorkflowPlanResponse:
    """Run the Validate -> Plan LangGraph pipeline using the configured LLM."""
    try:
        return run_planning_graph(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        detail = str(exc) if settings.debug else "Workflow planning failed."
        raise HTTPException(status_code=502, detail=detail) from exc


@app.post("/agent/execute", response_model=AgentExecuteResponse, tags=["execution"])
def execute_workflow(request: AgentExecuteRequest) -> AgentExecuteResponse:
    """Run the Discover -> Execute -> Verify -> Recover LangGraph pipeline."""
    try:
        return run_execution_graph(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        detail = str(exc) if settings.debug else "Workflow execution failed."
        raise HTTPException(status_code=502, detail=detail) from exc


@app.post(
    "/agent/documents/extract",
    response_model=DocumentExtractionResult,
    tags=["documents"],
)
def extract_document(request: DocumentExtractionRequest) -> DocumentExtractionResult:
    """Validate and extract text, form key-values, and tables via Textract."""
    try:
        return extract_document_content(request)
    except DocumentValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TextractProcessingError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
