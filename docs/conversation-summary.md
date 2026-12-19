# Project Audit, Fixes, Enhancements & Architecture Summary

This document summarizes all analysis, bug fixes, new features, Groq AI integration, and architecture planning completed in this workspace (`Dynamic Route` / `WhatsApp Communication Engine`), so it travels with the project when copied to a new location.

---

## 1. Initial Audit: Drawbacks Identified

- **Security & Auth**:
  - `src/server/config/index.ts` had hardcoded fallback secrets (`ENCRYPTION_MASTER_KEY`, `JWT_SECRET`, `API_KEY_HASH_SECRET`, `API_KEY_PEPPER`, `WEBHOOK_SIGNING_SECRET`, `CRON_SECRET`, `WEBHOOK_VERIFY_TOKEN`).
  - `src/proxy.ts` only checked `sessionToken.length > 20` instead of verifying JWT signature/expiration, and skipped auth for any path containing `.`.
  - `src/server/security/guards.ts` granted `role: "admin"` to every API key and queried `ENGINE_API_KEYS` while `src/server/repositories/apiKeyRepository.ts` wrote to `api_keys`.
  - `src/server/security/webhookAllowlist.ts` shared a global `memoryHosts` `Set` across projects, and `src/server/services/webhookDispatcher.ts` lacked SSRF checks and silently marked network failures (`!err.response`) as `delivered` (`200`).
  - `src/server/security/permissions.ts` (`hasPermission()`) unconditionally returned `true` for all roles.
- **Reliability, Migrations & DevOps**:
  - `src/server/database/migrations/009_drop_all_constraints.sql` dynamically dropped all FK, unique constraints, and unique indexes on every migration run.
  - `src/app/api/health/route.ts` always returned `200 healthy` even when MSSQL/Redis were down and leaked internal `MSSQL_HOST` / `REDIS_HOST`.
  - `docker-compose.yml` had a mismatched `sqlcmd` healthcheck password (`1234` vs `YourStrong@Passw0rd!`) and omitted `app` and `worker` services; `Dockerfile` lacked a dedicated `worker` stage.
  - `package.json` had no `test` script.
- **Architecture & Duplication**:
  - Two parallel workflow engines (`src/server/engine/` vs. `src/server/workflows/`) and two parallel workflow UIs (`src/app/(dashboard)/workflow/` + `src/components/workflow/` vs. `src/app/(dashboard)/workflows/` + `src/components/workflows/`).

---

## 2. Security, Reliability & DevOps Fixes Applied

- **Config & Secrets** (`src/server/config/index.ts`):
  - Added `resolveSecret()` with `NEXT_PHASE === "phase-production-build"` awareness so `next build` succeeds cleanly while production warns on missing secrets (or fails closed when `STRICT_SECRETS=true`).
  - Added optional `GROQ_API_KEY`, `GROQ_MODEL`, and `GROQ_BASE_URL`.
- **Edge/Node Proxy JWT Verification** (`src/proxy.ts`):
  - Replaced length-only cookie check with Web Crypto HMAC-SHA256 JWT signature + `exp` verification, restricted static bypasses to asset extensions, and aligned secret resolution with `config/index.ts` so production login redirects smoothly.
- **API Key Guards** (`src/server/security/guards.ts`):
  - Updated Bearer API key authentication to validate against `ApiKeyRepository` (`api_keys`) with constant-time hash comparison, revocation/expiry checks, and scope-derived roles (`admin` only if `"admin"` or `"*"` scope is present), with fallback to `ENGINE_API_KEYS`.
- **SSRF Protection & Accurate Webhook Failure Tracking**:
  - `src/server/security/webhookAllowlist.ts`: Scoped `memoryHosts` by `projectId` and added `isPrivateOrReservedHost()` + `isSafeOutboundUrl()`.
  - `src/server/services/webhookDispatcher.ts`: Enforced `isSafeOutboundUrl()`, disabled redirects (`maxRedirects: 0`), used `config.WEBHOOK_SIGNING_SECRET`, and recorded network/timeout failures as `status = "failed"` (`502` / `504`).
- **Distributed Rate Limiter** (`src/server/security/rateLimiter.ts`):
  - Added Redis-backed `RateLimiter.checkAsync()` with automatic in-memory fallback and stale-key eviction.
- **Healthcheck & Worker Heartbeat**:
  - `worker/index.ts` publishes `engine:worker:heartbeat` to Redis every 10s (25s TTL).
  - `src/app/api/health/route.ts` checks MSSQL, Redis `PING`, and worker heartbeat, returning `503` when degraded without leaking hostnames.
- **Docker, Migrations & Test Runner**:
  - Fixed `docker-compose.yml` healthcheck and added `app` + `worker` services; updated `Dockerfile` with `runner` and `worker` targets.
  - Neutralized `src/server/database/migrations/009_drop_all_constraints.sql` and added `010_restore_constraints_and_campaigns.sql`.
  - Added `scripts/run-tests.ts` and `"test": "tsx scripts/run-tests.ts"` in `package.json`.
- **Parameterized Queries**:
  - Updated `src/app/api/workflows/[id]/runs/route.ts` to use parameterized `@rid0, @rid1...` placeholders instead of string-interpolated `IN (...)`.

---

## 3. New Features Implemented

- **Background Jobs & DLQ Monitor**:
  - Extended `src/server/queues/queueManager.ts` with `getQueueMetrics()`, `getAllBackgroundJobs()`, `retryBackgroundJob()`, and `retryAllFailedJobs()`.
  - Added `src/app/api/background-jobs/route.ts` and `src/app/(dashboard)/background-jobs/page.tsx` (linked in `Sidebar.tsx`).
- **Rich Media & Interactive Messages + Webhook Simulator**:
  - Added `sendMediaMessage()` in `src/server/integrations/meta/graphApiClient.ts` and wired `image`, `document`, `audio`, `video`, and `interactive` into `src/server/services/messagingService.ts`, `src/shared/types/index.ts`, and `src/app/api/v1/messages/route.ts`.
  - Added `src/app/api/demo/simulate-webhook/route.ts` to simulate inbound WhatsApp messages, open 24h windows, and trigger workflows without a live Meta number.
- **Workflow Execution Trace Page**:
  - Added `src/app/(dashboard)/workflows/[id]/runs/page.tsx` for inspecting per-run step timelines and context variables.
- **Live Inbox & Campaigns (Hidden from Sidebar)**:
  - Created `src/app/api/conversations/route.ts`, `src/app/(dashboard)/conversations/page.tsx`, `src/app/api/campaigns/route.ts`, and `src/app/(dashboard)/campaigns/page.tsx`, then hid **Live Inbox** and **Campaigns** from `src/components/layout/Sidebar.tsx` per user request (routes remain intact).
- **Insert Workflow In-Between (`workflows` Studio)**:
  - Registered `GotoFlowNode` in `src/components/workflows/nodes/index.ts`.
  - Added `handleInsertWorkflowBetween` in `src/components/workflows/WorkflowCanvas.tsx` to wire `goto_flow` nodes (`subflow` or `handoff`) in between steps.
  - Added **Insert Workflow** (`goto_flow`) to `PALETTE_ITEMS` in `src/components/workflows/NodePalette.tsx`, plus a `goto_flow` editor and **Insert Workflow After This Step** card in `src/components/workflows/InspectorPanel.tsx`.

---

## 4. Groq AI Workflow Generation

- **Replaced OpenAI & Gemini with Groq** in `src/server/workflows/generate.ts` and updated UI labels (`"Generate with Groq"` / `"Groq AI Prompt"`) in `src/app/(dashboard)/workflows/page.tsx` and `src/app/(dashboard)/workflow/page.tsx`.
- **Fixed Groq `400` Error**: Added `"JSON"` explicitly to `GRAPH_SPECIFICATION_PROMPT` and `userContent` (required by Groq when `response_format: { type: "json_object" }` is set) and added detailed Groq request/response logging.
- **Horizontal Minimal-Spacing Layout & Component Rules**:
  - Updated `GRAPH_SPECIFICATION_PROMPT` to require Date Picker (`ask` with `kind: "date"`), Time Picker (`ask` with `kind: "time"`), Quick Buttons (`buttons`), Menu List (`list`), Condition (`condition`), Calculation (`calculation`), and Server API (`api`).
  - Added `applyHorizontalLayout()` in `src/server/workflows/generate.ts` so all generated graphs render left-to-right (`x = 60 + col * 240`, `y` centered around `180` with `130px` branch spacing).
- **Model Discovery Script** (`scripts/list-groq-models.ts`):
  - Queried `api.groq.com/openai/v1/models` with the configured `GROQ_API_KEY`, returning **11 supported models** (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `openai/gpt-oss-safeguard-20b`, `qwen/qwen3.8-27b`, `allam-2-7b`, `canopylabs/orpheus-arabic-saudi`, `canopylabs/orpheus-v1-english`, `meta-llama/llama-prompt-guard-2-22m`, `meta-llama/llama-prompt-guard-2-86m`, `whisper-large-v3`, `whisper-large-v3-turbo`).
  - Updated default `GROQ_MODEL` to `openai/gpt-oss-120b`.

---

## 5. Studio vs. Runner Architecture Split Blueprint

Saved in [`docs/architecture-split.md`](./architecture-split.md), defining the split into:
1. **WhatsApp Studio (Control Plane)** — `apps/studio` connected to `whatsapp_studio_db` via `studio_app_login`.
2. **Runner / Viewer (Execution Plane)** — `apps/runner` + `apps/worker` connected to `whatsapp_runner_db` via `runner_app_login` + Runner-only Redis/BullMQ.
3. **Shared Contract Package** — `packages/flow-contract` for `WorkflowGraph`, `FlowPackage` canonical SHA-256 hashing, HMAC/Ed25519 signing, validation, RBAC permissions, and E.164 phone utilities.

---

## 6. Verification Summary

- `npx tsc --noEmit`: Passed with `0` errors after the latest TypeScript edits.
- `npm test`: Passed `11 / 11` unit test suites (`scripts/run-tests.ts`).
- `npx tsx tests/workflow-generate.test.ts`: Passed all 5 workflow generation test cases after the Groq and horizontal layout updates.
- Live Groq API checks (`scripts/list-groq-models.ts` and live `generateWorkflowFromPrompt` test): Verified against `https://api.groq.com/openai/v1` with `GROQ_API_KEY`.
