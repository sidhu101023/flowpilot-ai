"""Execution node that invokes Google Gemini over authorized workspace resources."""

from __future__ import annotations

import re
from pathlib import Path

from app.core.config import get_agent_settings
from app.llm.base import BaseLLMProvider, LLMConfigurationError
from app.llm.factory import get_llm_provider
from app.schemas.execution import (
    AgentExecuteRequest,
    AgentExecuteResponse,
    LlmExecutionArtifactOutput,
)

EXECUTOR_SYSTEM_PROMPT = """You are the FlowPilot AI Execution Engine.
Your job is to process the user's workflow goal, inputs, and authorized workspace file contents,
and produce a complete, useful final result plus a ready-to-save output file.

Rules you MUST follow:
1. targetFolderPath MUST start with '/workspace' (for example '/workspace/Reports' or '/workspace/Output') and MUST NEVER contain '..'.
2. outputFilename MUST be a clean filename ending in '.md', '.txt', or '.json' (for example 'invoice-summary.md').
3. Base your outputContent strictly on the provided workspace files, extracted Textract content, and inputs. If no files were provided, generate a clear, actionable template/report explaining what inputs were received and any gaps.
4. outputSummary must concisely explain what was processed and the exact output created.
5. Never include executable shell commands or system secrets in outputContent.
"""


def _sanitize_target_folder(raw_folder: str) -> str:
    cleaned = raw_folder.strip().replace("\\", "/")
    if not cleaned.startswith("/workspace"):
        cleaned = "/workspace/Reports"
    parts = [p for p in cleaned.split("/") if p and p not in (".", "..")]
    if not parts or parts[0] != "workspace":
        return "/workspace/Reports"
    if len(parts) == 1:
        return "/workspace/Reports"
    return "/" + "/".join(re.sub(r"[^a-zA-Z0-9._ -]", "_", p) for p in parts[:5])


def _sanitize_filename(raw_name: str) -> str:
    base = Path(raw_name.strip()).name
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "-", base).strip("-.")
    if not cleaned:
        return "workflow-result.md"
    ext = cleaned.rsplit(".", 1)[-1].lower() if "." in cleaned else ""
    if ext not in ("md", "txt", "json"):
        cleaned = f"{cleaned}.md"
    return cleaned[:100]


def _build_fallback_execution(
    request: AgentExecuteRequest, *, reason: str
) -> AgentExecuteResponse:
    slug = re.sub(r"[^a-z0-9]+", "-", request.workflowName.lower()).strip("-") or "workflow"
    lines = [
        f"# {request.workflowName} — Execution Result",
        "",
        f"**Goal / Description:** {request.naturalLanguagePrompt or request.workflowDescription or 'Automated workflow run'}",
        "",
        "## Inputs",
    ]
    if request.inputs:
        for k, v in request.inputs.items():
            lines.append(f"- **{k}**: `{v}`")
    else:
        lines.append("- No custom inputs provided.")

    lines.extend(["", "## Processed Workspace Resources"])
    if request.resources:
        for res in request.resources:
            lines.append(f"### {res.name} (`{res.path}`)")
            snippet = res.extractionSummary or res.textContent or "(Folder or binary resource)"
            lines.append(snippet[:1500])
            lines.append("")
    else:
        lines.append("- No workspace files were selected for this run.")

    return AgentExecuteResponse(
        outputSummary=(
            f'Completed "{request.workflowName}" across {len(request.resources)} resource(s) '
            f"and saved /workspace/Reports/{slug}-output.md."
        ),
        targetFolderPath="/workspace/Reports",
        outputFilename=f"{slug}-output.md",
        mimeType="text/markdown",
        outputContent="\n".join(lines),
        stepNotes=[f"Fallback execution used ({reason})."],
        providerLabel=f"Demo Fallback ({reason})",
        isDemoFallback=True,
    )


def execute_workflow_with_llm(
    request: AgentExecuteRequest,
    *,
    llm_provider: BaseLLMProvider | None = None,
) -> AgentExecuteResponse:
    """Use Gemini (or fallback) to synthesize the final workflow output file and summary."""
    settings = get_agent_settings()
    provider = llm_provider or get_llm_provider(settings)

    if not provider.is_configured():
        if settings.allow_demo_fallback:
            return _build_fallback_execution(request, reason="GEMINI_API_KEY not configured")
        raise LLMConfigurationError("GEMINI_API_KEY is not configured.")

    resource_blocks: list[str] = []
    for res in request.resources[:10]:
        body = res.extractionSummary or res.textContent or "(no inline text)"
        resource_blocks.append(
            f"- Name: {res.name} | Path: {res.path} | Type: {res.resourceType}\n"
            f"  Content:\n{body[:3500]}"
        )
    resources_text = "\n".join(resource_blocks) if resource_blocks else "None selected."

    step_titles = ", ".join(
        str(s.get("title", "Step")) for s in request.steps
    ) or "Execute workflow"

    user_prompt = (
        f"Workflow Name: {request.workflowName}\n"
        f"Description: {request.workflowDescription}\n"
        f"User Prompt: {request.naturalLanguagePrompt or request.workflowDescription}\n"
        f"Configured Steps: {step_titles}\n"
        f"Runtime Inputs: {request.inputs}\n\n"
        f"Authorized Workspace Resources:\n{resources_text}"
    )

    raw_output = provider.generate_structured(
        system_prompt=EXECUTOR_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        schema=LlmExecutionArtifactOutput,
    )

    safe_folder = _sanitize_target_folder(raw_output.targetFolderPath)
    safe_file = _sanitize_filename(raw_output.outputFilename)

    return AgentExecuteResponse(
        outputSummary=raw_output.outputSummary,
        targetFolderPath=safe_folder,
        outputFilename=safe_file,
        mimeType=raw_output.mimeType,
        outputContent=raw_output.outputContent,
        stepNotes=raw_output.stepNotes,
        providerLabel=provider.provider_label,
        isDemoFallback=False,
    )
