# FlowPilot AI — AI Agent & LLM Architecture Design

## 1. Role of the AI Agent (`services/agent`)

The AI Agent service is responsible for **controlled, transparent, and safe workflow intelligence**:
- **Workflow Planning (`POST /agent/plan`):** Converts a user's natural-language goal + selected workspace paths into a structured, validated workflow plan (`AiWorkflowPlanResponse`).
- **Context Understanding & Document Reasoning:** Interprets structured text/tables/key-value pairs extracted by AWS Textract (or the local Mock Textract provider).
- **Task Execution, Verification & Safe Recovery:** Runs authorized sandboxed tools step-by-step, verifies output integrity, and recovers safely from transient errors or layout mismatches.

> [!IMPORTANT]
> **Security Boundary:** The LLM **never** executes tools directly on the host machine and **never** overrides authorization rules. Every destructive or high-risk action must pass backend RBAC, workspace path validation, and human approval checks stored in PostgreSQL (`approvals` table).

---

## 2. LangGraph Execution Lifecycle

The full execution lifecycle follows a deterministic state graph:

```mermaid
flowchart LR
    A[User Request] --> B[Validate]
    B --> C[Discover]
    C --> D[Plan]
    D --> E[Classify Risk]
    E --> F[Check Permissions]
    F -->|Approval Required| G[Request Approval / Pause]
    G -->|Approved & Verified| H[Execute]
    F -->|Allowed| H
    H --> I[Verify]
    I -->|Failure / Mismatch| J[Recover]
    J --> I
    I -->|Success| K[Complete & Audit]
```

### Node Responsibilities
1. **`validate.py` (`Validate`):** Validates prompt length, category, resource path syntax (rejecting path traversal like `..`), and input schemas.
2. **`discover.py` (`Discover`):** Indexes authorized workspace resources and reads persisted AWS Textract extractions without accessing arbitrary host paths.
3. **`plan.py` (`Plan`):** Calls the configured LLM provider (default: **Google Gemini**) using strict **Pydantic structured output** to generate workflow steps, input fields, and proposed permission scopes.
4. **`classify_risk.py` (`Classify Risk`):** Deterministic rule engine assigning `low`, `medium`, or `high` risk and `is_destructive` flags (`fs:delete`, `exec:command` are never downgraded by the LLM).
5. **`check_permissions.py` (`Check Permissions`):** Verifies user/org RBAC and workspace scope boundaries.
6. **`request_approval.py` (`Request Approval`):** Pauses execution (`waiting_approval`) and emits an approval request persisted by `services/api` in PostgreSQL.
7. **`execute.py` (`Execute`):** Re-checks approval state from the backend before executing sandboxed tools.
8. **`verify.py` (`Verify`):** Validates produced artifacts/outputs against expected criteria.
9. **`recover.py` (`Recover`):** Applies `WorkflowAdaptationPolicy` (`ask_user`, `skip_with_warning`, `fail`, bounded `autoRecoveryAttempts`).

---

## 3. Configurable LLM Provider Abstraction (Google Gemini Default)

To avoid coupling FlowPilot AI to any single LLM SDK, `services/agent/app/llm/` defines:

- **`base.py` (`BaseLLMProvider`):** Abstract interface with:
  - `provider_name: str`
  - `model_name: str`
  - `is_configured() -> bool`
  - `generate_structured(system_prompt: str, user_prompt: str, schema: type[T]) -> T`
- **`gemini_provider.py` (`GeminiProvider`):** Implements `BaseLLMProvider` using `langchain-google-genai` (`ChatGoogleGenerativeAI`) with `.with_structured_output(schema)`.
  - Reads `GEMINI_API_KEY` and `GEMINI_MODEL` (default `gemini-2.5-flash`) exclusively from environment variables.
- **`factory.py` (`get_llm_provider()`):** Selects provider via `LLM_PROVIDER` (`gemini` by default), with clean error handling and optional deterministic fallback when running locally without an API key.

---

## 4. Integration Between `apps/web`, `services/api`, and `services/agent`

1. **Browser (`apps/web`)** calls `POST /api/v1/workflows/plan` on **`services/api`**.
2. **`services/api`** validates the request via Pydantic (`AiWorkflowPlanRequest`) and calls **`services/agent`** (`POST /agent/plan`) over internal HTTP (`AGENT_SERVICE_URL`).
3. **`services/agent`** runs the LangGraph planning graph (`validate` → `plan` with Gemini structured output) and returns `AiWorkflowPlanResponse`.
4. **`services/api`** wraps the response in `{ data: ..., meta: { requestId, timestamp } }` and returns it to the frontend.

---

## 5. Document Processing Module (Future Phase 3)

AWS Textract integration will live in `services/agent/app/tools/documents/` (`textract_client.py`, `extractor.py`, `parser.py`, `validators.py`, `schemas.py`) behind a provider abstraction supporting both `aws_textract` (via Boto3 + env credentials) and `mock_textract` for local testing.
