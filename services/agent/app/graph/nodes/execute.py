"""Execution node that invokes Google Gemini over authorized workspace resources."""

from __future__ import annotations

import re
from pathlib import Path

from app.core.config import get_agent_settings
from app.graph.state import ExecutionGraphState
from app.llm.base import BaseLLMProvider, LLMConfigurationError
from app.llm.factory import get_llm_provider
from app.schemas.execution import (
    AgentExecuteRequest,
    AgentExecuteResponse,
    LlmExecutionArtifactOutput,
)
from app.tools.assignments import analyze_assignment_resources, is_assignment_workflow

EXECUTOR_SYSTEM_PROMPT = """You are the FlowPilot AI Execution Engine.
Your job is to process the user's workflow goal, inputs, and authorized workspace file contents,
and produce a complete, useful final result plus a ready-to-save output file.

Rules you MUST follow:
1. targetFolderPath MUST start with '/workspace' (for example '/workspace/Reports' or '/workspace/Output') and MUST NEVER contain '..'.
2. outputFilename MUST be a clean filename ending in '.md', '.txt', or '.json' (for example 'invoice-summary.md').
3. Base your outputContent strictly on the provided workspace files, extracted Textract content, and inputs. If no files were provided, generate a clear, actionable template/report explaining what inputs were received and any gaps.
4. outputSummary must concisely explain what was processed and the exact output created.
5. Never include executable shell commands or system secrets in outputContent.
6. For assignment/submission workflows, extract assignment title, instructions document, reference count, deadline, format/naming convention, word count, questions, an 8-subtask checklist, verification status, and state that final submission/PDF requires student approval.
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


def _build_assignment_fallback_execution(
    request: AgentExecuteRequest, *, reason: str
) -> AgentExecuteResponse:
    """Build a structured assignment submission package & 8-subtask checklist."""
    analysis = analyze_assignment_resources(
        workflow_name=request.workflowName,
        prompt=request.naturalLanguagePrompt or request.workflowDescription,
        resources=request.resources,
    )
    title = analysis["title"]
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-") or "assignment"
    inst_files = analysis["instruction_files"]
    rubric_files = analysis["rubric_files"]
    ref_files = analysis["reference_files"]
    draft_files = analysis["draft_files"]
    subtasks = analysis["subtasks"]
    questions = analysis["questions"]
    missing = analysis["missing_components"]

    lines = [
        f"# Assignment: {title}",
        "",
        "**Status:** Ready for review",
        f"- {'Assignment instructions identified (' + inst_files[0].name + ')' if inst_files else 'Assignment instructions: check folder contents'}",
        f"- {len(ref_files)} reference document(s) organized",
        f"- {len(subtasks)} subtasks generated",
        "- Submission checklist prepared",
        "- Final PDF requires student approval",
        "",
        "## 1. Discovered Assignment Files",
        f"- **Instructions:** {', '.join(f'`{r.path}`' for r in inst_files) or 'None identified'}",
        f"- **Rubric / Grading:** {', '.join(f'`{r.path}`' for r in rubric_files) or 'None attached'}",
        f"- **Reference Materials ({len(ref_files)}):** {', '.join(f'`{r.name}`' for r in ref_files) or 'None attached'}",
        f"- **Drafts / Submissions:** {', '.join(f'`{r.name}`' for r in draft_files) or 'Draft submission package generated below'}",
        "",
        "## 2. Extracted Requirements",
        f"- **Deadline:** {analysis['deadline']}",
        f"- **Required Format:** {analysis['required_format']}",
        f"- **Naming Convention:** `{analysis['naming_convention']}`",
        f"- **Word Count / Length:** {analysis['word_count']}",
        f"- **Submission Instructions:** {analysis['submission_instructions']}",
        "",
        "### Key Questions & Deliverables",
    ]
    if questions:
        lines.extend(f"- {q}" for q in questions)
    else:
        lines.append("- Address all deliverables specified in the assignment prompt.")

    lines.extend(["", "## 3. Task Plan (8 Subtasks)"])
    for task in subtasks:
        lines.append(f"- [ ] {task}")

    lines.extend(["", "## 4. Organized Reference Material"])
    if ref_files:
        for idx, res in enumerate(ref_files, start=1):
            snippet = (res.extractionSummary or res.textContent or "Reference material indexed.").strip()
            preview = snippet.splitlines()[0][:180] if snippet else "Indexed"
            lines.append(f"{idx}. **{res.name}** (`{res.path}`) — {preview}")
    else:
        lines.append("- No reference files supplied.")

    lines.extend(
        [
            "",
            "## 5. Submission Readiness Verification",
            f"- [{'x' if inst_files else ' '}] Assignment instructions identified",
            f"- [{'x' if len(ref_files) > 0 else ' '}] Reference materials organized ({len(ref_files)} document(s))",
            f"- [x] Required format checked ({analysis['required_format']})",
            f"- [x] Naming convention prepared (`{analysis['naming_convention']}`)",
            f"- [ ] Student final review & approval granted before submission",
        ]
    )
    if missing:
        lines.extend(["", "### Missing / Pending Items"])
        lines.extend(f"- {item}" for item in missing)

    summary = (
        f"Assignment: {title} — Ready for review. "
        f"{'Assignment instructions identified' if inst_files else 'Instructions scanned'}, "
        f"{len(ref_files)} reference documents organized, {len(subtasks)} subtasks generated, "
        f"submission checklist prepared, final PDF requires student approval."
    )

    return AgentExecuteResponse(
        outputSummary=summary,
        targetFolderPath="/workspace/Assignments",
        outputFilename=f"{slug}-submission-package.md",
        mimeType="text/markdown",
        outputContent="\n".join(lines),
        stepNotes=[
            f"Discovered {len(inst_files)} instruction doc(s), {len(rubric_files)} rubric(s), and {len(ref_files)} reference doc(s).",
            f"Generated {len(subtasks)} subtasks and submission readiness checklist (Reason: {reason}).",
            "Final PDF/package paused for student approval before submission.",
        ],
        providerLabel=f"Demo Fallback ({reason})",
        isDemoFallback=True,
    )


def _build_fallback_execution(
    request: AgentExecuteRequest, *, reason: str
) -> AgentExecuteResponse:
    workflow_text = f"{request.workflowName} {request.workflowDescription} {request.naturalLanguagePrompt or ''}"
    if is_assignment_workflow(workflow_text, [r.path for r in request.resources]):
        return _build_assignment_fallback_execution(request, reason=reason)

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
    feedback: str | None = None,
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

    feedback_block = f"\nRecovery Feedback (must resolve): {feedback}\n" if feedback else ""
    user_prompt = (
        f"Workflow Name: {request.workflowName}\n"
        f"Description: {request.workflowDescription}\n"
        f"User Prompt: {request.naturalLanguagePrompt or request.workflowDescription}\n"
        f"Configured Steps: {step_titles}\n"
        f"Runtime Inputs: {request.inputs}\n"
        f"{feedback_block}\n"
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


def execute_workflow_node(
    state: ExecutionGraphState,
    *,
    llm_provider: BaseLLMProvider | None = None,
) -> ExecutionGraphState:
    """LangGraph node wrapper around execute_workflow_with_llm with error capture for recovery."""
    request = state["request"]
    discovered = state.get("discovered_resources")
    scoped_request = (
        request.model_copy(update={"resources": discovered})
        if discovered is not None
        else request
    )
    try:
        response = execute_workflow_with_llm(
            scoped_request,
            llm_provider=llm_provider,
            feedback=state.get("recovery_feedback"),
        )
        return {
            "execution_response": response,
            "execution_error": None,
            "execution_error_is_config": False,
        }
    except LLMConfigurationError as exc:
        return {
            "execution_response": None,  # type: ignore[typeddict-item]
            "execution_error": str(exc),
            "execution_error_is_config": True,
        }
    except Exception as exc:
        return {
            "execution_response": None,  # type: ignore[typeddict-item]
            "execution_error": str(exc) or "Workflow execution failed.",
            "execution_error_is_config": False,
        }
