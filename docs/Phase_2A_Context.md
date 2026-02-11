# FlowCode — Phase 2A: Authentication, Workspace & File System

## Implementation Guide & Context for New Branch

**Version:** 2.3
**Phase:** 2A — Authentication, Workspace & File System (Weeks 16–18)
**Branch:** `feat/phase-2a-auth-workspace` (create from latest `main` after Phase 1C merge)
**Predecessor:** Phase 1C — Code Generation & Execution (✅ COMPLETE, ready for merge to `main`)
**Last Updated:** 2026-02-15

---

## 1. What Phase 1C Delivered (Your Starting Point)

Phase 1C delivered the complete code generation engine and execution sandbox — users can build pipelines, generate Python, run code in Docker, view output, and export as standalone `.py` files. FlowCode is now a working development environment.

### Codebase Stats

| Metric                    | Value                                                                                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| React Components (.tsx)   | 25+ components across 5 directories                                                                                                             |
| Custom Hooks              | 10 (useAutoSave, useEdgeValidation, useKeyboardShortcuts, useModuleSearch, useUndoRedo, useCodeGeneration, useExecution, useExecutionArtifacts) |
| Zustand Stores            | 7 (canvas, history, project, ui, artifact, quota, execution)                                                                                    |
| Graph Engine Functions    | 11 exported (validate, traverse, compile)                                                                                                       |
| AI Client (providers)     | Claude provider, model router, response cache                                                                                                   |
| Agentic Layer (tools)     | 7 real tools + tool registry (+ 9 placeholder tools)                                                                                            |
| Agentic Layer (artifacts) | 6 artifact factories (all tested)                                                                                                               |
| Code-Gen                  | Full transpiler, imports, naming — graph-to-Python                                                                                              |
| API Routes                | 11 real routes (health, AI, quota, PyPI, code-gen, execution)                                                                                   |
| Module Index              | 50 curated + dynamic PyPI search                                                                                                                |
| Test Files                | 45+                                                                                                                                             |
| Test Cases                | 555 (all passing)                                                                                                                               |
| Build Tasks (turbo)       | 13/13 passing (8/8 packages)                                                                                                                    |
| Lint Errors               | 0                                                                                                                                               |

### Key Features Working

- **Code Generation:** Graph-to-Python transpiler with readable naming, PEP8 imports, block-to-line mappings
- **Code Viewer:** Monaco Editor panel with syntax highlighting, canvas↔code bidirectional sync
- **Docker Sandbox Execution:** Per-execution containers, Python 3.11, auto pip install
- **WebSocket Streaming:** Real-time stdout/stderr from sandbox to Console panel
- **Run Button (3 modes):** Run All, Run Selected, Run From Here
- **Export:** `.py` + `requirements.txt` download
- **Execution Artifacts:** Per-block timing, data shapes, success/failure status
- **Console Panel:** ANSI color rendering, real-time streaming
- **AI Block Generation:** Static index (instant) + PyPI (AI-generated) + confidence badges
- **ReAct Loop:** Generic agentic loop with 7 working tools
- **Connection Validation:** 3-tier routing — rules engine → local → cloud AI
- **Quota Management:** Per-user token tracking, rate limiter, QuotaBar UI
- **Canvas:** Drag-drop, type-validated connections, undo/redo, auto-save, keyboard shortcuts, dark theme

### What Phase 1C Left as Placeholders for Phase 2A

| Placeholder                    | File                                                        | Purpose                                                                                     |
| ------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `middleware/auth.ts`           | `apps/api/src/middleware/auth.ts` — single comment line     | Auth middleware — completely empty. Needs Better Auth session                               |
| `middleware/error-handler.ts`  | `apps/api/src/middleware/error-handler.ts` — single comment | Global error handler — completely empty. Needs auth/file errors                             |
| Hardcoded `x-user-id` header   | `apps/api/src/middleware/rate-limiter.ts` lines 30-31       | Extract user from `request.headers['x-user-id']` → needs `request.user.id` from session     |
| Hardcoded `x-user-tier` header | `apps/api/src/middleware/rate-limiter.ts` line 31           | Extract tier from `request.headers['x-user-tier']` → needs `request.user.tier` from session |
| In-memory quota Map            | `apps/api/src/index.ts` lines 30-37                         | `new Map<string, {...}>()` for quota records → needs real Prisma DB                         |
| Token-based quota model        | `packages/types/src/api/quota.ts`                           | Pure token-based → needs request-based credit system                                        |
| No `User` model in Prisma      | `apps/api/prisma/schema.prisma`                             | `userId String` fields with no `User` model or relations                                    |
| No auth types                  | `packages/types/src/api/` — only `contracts.ts`, `quota.ts` | No `auth.ts` — needs User, Session, ApiKey types                                            |
| No auth errors                 | `packages/types/src/errors.ts`                              | No `AuthenticationError`, `AuthorizationError`                                              |
| No login page                  | `apps/web/src/components/`                                  | No auth UI — needs login/signup/settings pages                                              |
| No auth store                  | `apps/web/src/stores/`                                      | No `auth-store.ts` — needs session state management                                         |
| No auth hook                   | `apps/web/src/hooks/`                                       | No `use-auth.ts` — needs session management hook                                            |
| `cuid()` IDs in Prisma         | `apps/api/prisma/schema.prisma`                             | ADR-008 requires `nanoid(10)` — Prisma uses `@default(cuid())`                              |
| Stub AI service in index.ts    | `apps/api/src/index.ts` lines 80-87                         | `stubAiService` object — not relevant to auth but shows maturity gap                        |

---

## 2. Phase 2A Scope — What to Build

**Goal:** Transform FlowCode from an anonymous prototype into an authenticated, quota-enforced product with real file access. After Phase 2A, users sign in, manage API keys, upload real data files, and have their AI usage properly tracked and limited.

**Timeline:** 3 weeks (Weeks 16–18)

> **Why Auth First:**
> Phase 2B (NL Pipeline Builder) generates 3-10x more AI tokens per operation than the existing block generation. Without auth + real quota enforcement, it's an open API. ADR-011 mandates auth before any AI-heavy features.

### Week 16: Authentication & User System (Tasks 69–76)

- Better Auth + Fastify integration
- OAuth providers: GitHub and Google
- Prisma User model with relations (Project, UserQuota, KnowledgePattern)
- Auth middleware: replace hardcoded headers with real sessions
- Login/signup pages (minimal, clean)
- Session management: HTTP-only cookies, PostgreSQL storage
- Rate limiter integration with real user identity
- User settings page

### Week 17: BYOK & Quota Enforcement (Tasks 77–83)

- `UserApiKey` model with AES-256-GCM encryption
- API Keys settings page (add/remove/validate keys)
- BYOK routing: own key → bypass quota, pooled key → enforce
- Request-based credit system (Light/Standard/Heavy)
- QuotaBar upgrade: requests used/remaining
- BullMQ + Redis: AI request queue with priority
- AI request queue worker

### Week 18: Workspace & File System (Tasks 84–91)

- Per-user file storage (S3/MinIO)
- Direct upload API (multipart, 50MB limit, type whitelist)
- URL reference system (downloaded at execution time)
- File browser panel UI
- Docker sandbox file mounting
- Data Source block type
- Per-user storage quotas
- File picker in block parameters

---

## 3. Architecture Decisions Already Made

These are locked in from ADRs — do NOT change them in Phase 2A:

| ADR                                              | Decision                       | Implication for 2A                                           |
| ------------------------------------------------ | ------------------------------ | ------------------------------------------------------------ |
| [001](adr/001-choose-react-flow.md)              | React Flow (xyflow) for canvas | Settings pages are separate routes, canvas stays             |
| [003](adr/003-choose-zustand-over-redux.md)      | Zustand for state              | New `auth-store`, maybe `workspace-store`                    |
| [005](adr/005-ai-provider-abstraction.md)        | AIProvider abstraction         | BYOK routing wraps AIProvider                                |
| [008](adr/008-nanoid-over-uuid.md)               | nanoid(10) for IDs             | Better Auth configured with custom `generateId` using nanoid |
| [010](adr/010-quota-management-system.md)        | Quota tiers                    | Updated from token-based to request-based credits            |
| [011](adr/011-unified-auth-quota-scalability.md) | Better Auth, BullMQ, S3/MinIO  | **Primary reference for Phase 2A architecture**              |

---

## 4. Existing Infrastructure to Build On

### 4.1 Quota Service (Ready — Needs Update)

`apps/api/src/services/quota-service.ts` — Full DI implementation:

```typescript
interface QuotaServiceDeps {
  readonly db: {
    getQuotaUsage: (userId: string) => Promise<QuotaUsage | null>;
    updateQuotaUsage: (userId: string, tokensUsed: number) => Promise<void>;
    resetQuotaIfExpired: (userId: string) => Promise<void>;
  };
  readonly cache?: {
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string, ttlSeconds: number) => Promise<void>;
  };
}
```

**What needs to change:**

- Token-based → request-based credits (Light=1, Standard=3, Heavy=10)
- `TIER_LIMITS` constants: free=50, pro=500, team=500/user, self-hosted=Infinity (all monthly, not daily)
- `QuotaUsage` interface: add `creditsUsed`, `creditsLimit` alongside existing token fields
- Wire to real Prisma DB instead of in-memory Map

### 4.2 Rate Limiter (Ready — Needs Auth Integration)

`apps/api/src/middleware/rate-limiter.ts` — Applied to `/api/v1/ai/*` routes:

```typescript
const userId = (request.headers['x-user-id'] as string | undefined) ?? 'anonymous';
const tier = (request.headers['x-user-tier'] as string | undefined) ?? 'free';
```

**What needs to change:**

- Replace `request.headers['x-user-id']` with `request.user.id` from Better Auth session
- Replace `request.headers['x-user-tier']` with `request.user.tier` from Better Auth session
- Check for BYOK key in middleware and skip quota if present

### 4.3 Prisma Schema (Ready — Needs User Model)

Current models: `Project`, `UserQuota`, `KnowledgePattern` — all have `userId String` but:

- **No `User` model** — no foreign keys, no relations
- **No `UserApiKey` model** — BYOK storage not implemented
- **No Better Auth tables** — `Session`, `Account`, `Verification` managed by Better Auth
- **Uses `@default(cuid())`** — should use `nanoid(10)` for FlowCode entities

### 4.4 Error Classes (Ready — Needs Auth Errors)

`packages/types/src/errors.ts` has:

- `FlowCodeError` (base)
- `GraphValidationError`, `AIServiceError`, `ExecutionError`, `ConnectionError`, `QuotaExceededError`

**Missing for Phase 2A:**

- `AuthenticationError` — session expired, invalid token, not logged in
- `AuthorizationError` — user cannot access resource, wrong tier
- `StorageQuotaExceededError` — file storage limit reached
- `FileValidationError` — invalid file type, too large, virus detected

### 4.5 Environment Configuration (Ready — Needs Extension)

`packages/types/src/config.ts` — `EnvSchema`:

```typescript
export const EnvSchema = z.object({
  FLOWCODE_API_URL: z.string().url().default('http://localhost:3001'),
  FLOWCODE_API_PORT: z.coerce.number().default(3001),
  FLOWCODE_ENABLE_AI_BLOCKS: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_EXECUTION: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_LOCAL_AI: z.coerce.boolean().default(false),
});
```

**Needs for Phase 2A:**

- `FLOWCODE_BETTER_AUTH_SECRET` — Better Auth session signing key
- `FLOWCODE_GITHUB_CLIENT_ID`, `FLOWCODE_GITHUB_CLIENT_SECRET` — GitHub OAuth
- `FLOWCODE_GOOGLE_CLIENT_ID`, `FLOWCODE_GOOGLE_CLIENT_SECRET` — Google OAuth
- `FLOWCODE_REDIS_URL` — Redis for BullMQ + session cache
- `FLOWCODE_ENCRYPTION_KEY` — AES-256-GCM master key for BYOK
- `FLOWCODE_S3_ENDPOINT`, `FLOWCODE_S3_BUCKET`, `FLOWCODE_S3_ACCESS_KEY`, `FLOWCODE_S3_SECRET_KEY` — S3/MinIO
- `FLOWCODE_S3_REGION` — S3 region

### 4.6 WebSocket Infrastructure (Ready)

`@fastify/websocket` is registered. `WS_MESSAGE_TYPE` already includes `AGENT_STEP`, `AGENT_ARTIFACT`, `AGENT_COMPLETE`. No changes needed for Phase 2A — WebSocket infrastructure is stable.

### 4.7 API Response Format (Locked)

All routes must follow:

```typescript
{ success: true, data: {...} }
{ success: false, error: { code: string, message: string } }
```

---

## 5. Package Inventory — What Exists vs What to Build

### `packages/types` — Types to Add

| File               | Current State   | Phase 2A Implementation                                                                     |
| ------------------ | --------------- | ------------------------------------------------------------------------------------------- |
| `src/api/auth.ts`  | Does not exist  | User, Session, AuthState interfaces + Zod schemas                                           |
| `src/api/files.ts` | Does not exist  | WorkspaceFile, UploadRequest, StorageQuota interfaces + Zod schemas                         |
| `src/api/quota.ts` | Token-based     | Add CreditCategory, RequestCredit, update QuotaUsage for credits                            |
| `src/errors.ts`    | 6 error classes | Add AuthenticationError, AuthorizationError, StorageQuotaExceededError, FileValidationError |
| `src/config.ts`    | 5 env vars      | Add auth, Redis, S3, encryption env vars                                                    |
| `src/index.ts`     | Barrel exports  | Add auth, files re-exports                                                                  |

### `apps/api` — Backend Changes

| File / Area                       | Current State          | Phase 2A Implementation                                |
| --------------------------------- | ---------------------- | ------------------------------------------------------ |
| `prisma/schema.prisma`            | 3 models, no User      | Add User, UserApiKey, relations. Better Auth tables    |
| `src/middleware/auth.ts`          | Empty placeholder      | Full Better Auth session middleware                    |
| `src/middleware/error-handler.ts` | Empty placeholder      | Global error handler with auth + file errors           |
| `src/middleware/rate-limiter.ts`  | Hardcoded headers      | Replace with real `request.user` from session          |
| `src/services/quota-service.ts`   | In-memory, token-based | Wire Prisma, credit-based, BYOK bypass                 |
| `src/services/auth-service.ts`    | Does not exist         | Better Auth instance creation + configuration          |
| `src/services/file-service.ts`    | Does not exist         | S3 upload/download/delete, storage quota tracking      |
| `src/services/queue-service.ts`   | Does not exist         | BullMQ queue + worker for AI requests                  |
| `src/routes/auth.ts`              | Does not exist         | Better Auth handler route (`/api/auth/*`)              |
| `src/routes/api-keys.ts`          | Does not exist         | CRUD for user API keys                                 |
| `src/routes/files.ts`             | Does not exist         | Upload, download, delete, list workspace files         |
| `src/index.ts`                    | In-memory quota Map    | Replace with Prisma client, Redis, BullMQ, auth routes |

### `apps/web` — Frontend Changes

| Component / Area            | Current State  | Phase 2A Implementation                                    |
| --------------------------- | -------------- | ---------------------------------------------------------- |
| `src/stores/auth-store.ts`  | Does not exist | Session state: user, isAuthenticated, login/logout actions |
| `src/stores/quota-store.ts` | Token-based    | Update to credit-based display                             |
| `src/hooks/use-auth.ts`     | Does not exist | Better Auth React client hook                              |
| `src/components/auth/`      | Does not exist | LoginPage, SignupPage, AuthGuard, OAuthButtons             |
| `src/components/settings/`  | Does not exist | SettingsPage, ProfileSection, ApiKeysSection, UsageSection |
| `src/components/workspace/` | Does not exist | FileBrowser, FileUploader, FilePicker, FilePreview         |
| `src/lib/auth-client.ts`    | Does not exist | Better Auth React client instance                          |

---

## 6. Current Stores

All in `apps/web/src/stores/`, all use Zustand + Immer:

| Store               | File                 | Key State & Actions                                                              |
| ------------------- | -------------------- | -------------------------------------------------------------------------------- |
| `useCanvasStore`    | `canvas-store.ts`    | `nodes`, `edges`, `selectedNodeIds`, `cachedNodes` — full CRUD                   |
| `useHistoryStore`   | `history-store.ts`   | `past[]`, `future[]` — `pushSnapshot`, `undo`, `redo` (50 entries)               |
| `useProjectStore`   | `project-store.ts`   | `projectId`, `projectName`, `isDirty` — `saveToLocal`, `loadFromLocal`           |
| `useUiStore`        | `ui-store.ts`        | `toasts[]`, `canvasLocked` — `addToast`, `toggleCanvasLock`                      |
| `useArtifactStore`  | `artifact-store.ts`  | `artifacts: Map`, `selectedArtifactId` — `createArtifact`, `getArtifactsForNode` |
| `useQuotaStore`     | `quota-store.ts`     | `tokensUsed`, `tokensLimit`, `tier` — `fetchQuota`, `recordUsage`                |
| `useExecutionStore` | `execution-store.ts` | `isRunning`, `blockStatuses`, `output[]` — run/stop/stream                       |

**Phase 2A adds:**

- **`auth-store.ts`** — `user`, `isAuthenticated`, `isLoading`, `login`, `logout`, `refreshSession`
- **`workspace-store.ts`** — `files[]`, `storageUsed`, `storageLimit`, `uploadFile`, `deleteFile`, `refreshFiles`

---

## 7. Current API Routes

| Method | Route                            | Status | Purpose                    |
| ------ | -------------------------------- | ------ | -------------------------- |
| GET    | `/api/v1/health`                 | Real   | Health check               |
| POST   | `/api/v1/ai/generate-block`      | Real   | AI block generation        |
| POST   | `/api/v1/ai/validate-connection` | Real   | AI connection validation   |
| GET    | `/api/v1/quota`                  | Real   | Fetch quota usage          |
| GET    | `/api/v1/pypi/search/:package`   | Real   | PyPI proxy                 |
| POST   | `/api/v1/code/generate`          | Real   | Generate Python from graph |
| POST   | `/api/v1/code/export`            | Real   | Export .py + requirements  |
| POST   | `/api/v1/execute`                | Real   | Start pipeline execution   |
| WS     | `/api/v1/execute/stream`         | Real   | WebSocket execution output |
| POST   | `/api/v1/execute/stop`           | Real   | Stop running execution     |
| GET    | `/api/v1/execute/:id/status`     | Real   | Get execution status       |

**Phase 2A new routes:**

| Method   | Route                       | Purpose                                    |
| -------- | --------------------------- | ------------------------------------------ |
| GET/POST | `/api/auth/*`               | Better Auth handler (login, signup, OAuth) |
| GET      | `/api/v1/user/me`           | Get current authenticated user             |
| PUT      | `/api/v1/user/me`           | Update profile                             |
| GET      | `/api/v1/user/api-keys`     | List user's BYOK API keys                  |
| POST     | `/api/v1/user/api-keys`     | Add a new API key                          |
| DELETE   | `/api/v1/user/api-keys/:id` | Delete an API key                          |
| GET      | `/api/v1/files`             | List workspace files                       |
| POST     | `/api/v1/files/upload`      | Upload a file (multipart)                  |
| GET      | `/api/v1/files/:id`         | Download a file                            |
| DELETE   | `/api/v1/files/:id`         | Delete a file                              |
| GET      | `/api/v1/files/:id/preview` | Preview file content (CSV/JSON)            |

---

## 8. New Environment Variables for Phase 2A

```env
# Existing (from Phase 1B/1C)
FLOWCODE_API_URL=http://localhost:3001
FLOWCODE_API_PORT=3001
FLOWCODE_ENABLE_AI_BLOCKS=true
FLOWCODE_ENABLE_EXECUTION=true
FLOWCODE_ENABLE_LOCAL_AI=false
FLOWCODE_ANTHROPIC_API_KEY=sk-ant-...
FLOWCODE_ANTHROPIC_MODEL=claude-sonnet-4-20250514
FLOWCODE_REDIS_URL=redis://localhost:6379

# NEW for Phase 2A — Authentication
FLOWCODE_BETTER_AUTH_SECRET=<32+ char random secret>
FLOWCODE_BETTER_AUTH_URL=http://localhost:3001
FLOWCODE_GITHUB_CLIENT_ID=<github-oauth-client-id>
FLOWCODE_GITHUB_CLIENT_SECRET=<github-oauth-client-secret>
FLOWCODE_GOOGLE_CLIENT_ID=<google-oauth-client-id>
FLOWCODE_GOOGLE_CLIENT_SECRET=<google-oauth-client-secret>
FLOWCODE_TRUSTED_ORIGINS=http://localhost:5173

# NEW for Phase 2A — Encryption (BYOK)
FLOWCODE_ENCRYPTION_KEY=<32-byte hex string for AES-256-GCM>

# NEW for Phase 2A — File Storage (S3/MinIO)
FLOWCODE_S3_ENDPOINT=http://localhost:9000    # MinIO for local dev
FLOWCODE_S3_BUCKET=flowcode-workspace
FLOWCODE_S3_ACCESS_KEY=minioadmin
FLOWCODE_S3_SECRET_KEY=minioadmin
FLOWCODE_S3_REGION=us-east-1

# NEW for Phase 2A — BullMQ (uses same Redis)
FLOWCODE_BULLMQ_QUEUE_NAME=flowcode-ai
```

---

## 9. New Dependencies for Phase 2A

### `apps/api` — Server Dependencies

```bash
# Authentication
pnpm add better-auth

# Queue system
pnpm add bullmq ioredis

# File upload + S3
pnpm add @fastify/multipart @aws-sdk/client-s3

# Encryption (for BYOK)
# Node.js built-in 'node:crypto' — no additional package needed
```

### `apps/web` — Client Dependencies

```bash
# Better Auth React client (included in better-auth package)
# No extra package — import from 'better-auth/react'

# File upload UX
pnpm add react-dropzone
```

---

## 10. Testing Strategy

| Layer                             | Target                                          | Min Tests |
| --------------------------------- | ----------------------------------------------- | --------- |
| `@flowcode/types` — auth schemas  | Zod validation for User, ApiKey, AuthState      | 8+        |
| `@flowcode/types` — file schemas  | Zod validation for WorkspaceFile, UploadRequest | 6+        |
| `@flowcode/types` — error classes | Auth/storage error construction                 | 6+        |
| `apps/api` — auth middleware      | Session validation, unauthenticated rejection   | 10+       |
| `apps/api` — error handler        | Error code mapping, status codes                | 8+        |
| `apps/api` — auth routes          | Login, signup, OAuth, session management        | 10+       |
| `apps/api` — api-keys routes      | CRUD, encryption, validation                    | 8+        |
| `apps/api` — file routes          | Upload, download, delete, preview, quota        | 10+       |
| `apps/api` — quota service        | Credit-based logic, BYOK bypass                 | 8+        |
| `apps/api` — file service         | S3 operations, quota tracking                   | 8+        |
| `apps/api` — queue service        | Enqueue, process, priority                      | 6+        |
| `apps/web` — auth store           | Login/logout state, session refresh             | 8+        |
| `apps/web` — workspace store      | File CRUD, storage tracking                     | 6+        |
| `apps/web` — auth components      | Login page renders, OAuth buttons, guards       | 6+        |
| `apps/web` — workspace components | File browser, upload, preview                   | 6+        |
| **Total target**                  |                                                 | **115+**  |
| **Cumulative (with Phase 0→1C)**  |                                                 | **670+**  |

---

## 11. Phase 2A Success Criteria

From the Dev Pipeline (§10) and ADR-011:

- [ ] Sign in with GitHub OAuth, redirected to canvas with session cookie
- [ ] Sign in with Google OAuth, same flow
- [ ] All API routes except health and auth require authentication (401 if no session)
- [ ] Rate limiter uses real `request.user.id` instead of hardcoded `x-user-id` header
- [ ] BYOK: add Claude API key in settings → AI requests bypass quota → use user's key
- [ ] Quota shows credits used/remaining (not raw tokens) in QuotaBar
- [ ] BullMQ queue processes AI requests with priority (Pro > Free)
- [ ] Upload a CSV file, see it in workspace file browser
- [ ] Build pipeline, select uploaded file from file picker in Data Source block
- [ ] Docker sandbox mounts workspace files under `/workspace/data/`
- [ ] Per-user storage quota enforced (100MB free, 1GB pro)
- [ ] 115+ new tests passing (670+ cumulative)
- [ ] `pnpm build && pnpm lint && pnpm test` green across entire monorepo

---

## 12. Component Tree After Phase 2A

```
App.tsx
└── BrowserRouter
    ├── /login → LoginPage
    │   ├── OAuthButtons (GitHub, Google)
    │   └── EmailPasswordForm (optional)
    │
    ├── /settings → SettingsPage
    │   ├── ProfileSection
    │   ├── ApiKeysSection
    │   ├── UsageSection (quota + storage)
    │   └── LogoutButton
    │
    └── / → AuthGuard
        └── ErrorBoundary (label="FlowCode")
            └── ReactFlowProvider
                └── AppShell
                    ├── Left Sidebar
                    │   ├── ModuleSearch
                    │   └── FileBrowser (NEW)         ← Workspace files
                    ├── Canvas Area
                    │   └── CanvasView
                    │       ├── BlockNode[] (with ConfidenceBadge)
                    │       ├── DataSourceNode (NEW)  ← File reference block
                    │       └── CustomEdge[]
                    ├── Right Sidebar
                    │   └── PropertyEditor
                    │       └── ParameterField[]
                    │           └── FilePicker (NEW)  ← Workspace file selector
                    ├── Toolbar
                    │   └── CanvasToolbar (undo, redo, ..., QuotaBar ← credits)
                    │       └── UserMenu (NEW)        ← Avatar, settings, logout
                    └── Bottom Panel (tabs)
                        └── ErrorBoundary
                            ├── Tab: Cache → CacheTray
                            ├── Tab: Artifacts → ArtifactPanel
                            ├── Tab: Console → ConsolePanel
                            └── Tab: Code → CodeViewer
```

---

## 13. Key Dependencies & Versions

| Package                | Version | Note                              |
| ---------------------- | ------- | --------------------------------- |
| React                  | 18.x    |                                   |
| React Flow (xyflow)    | 12.x    |                                   |
| Zustand                | 5.x     | With immer middleware             |
| Fastify                | 5.x     |                                   |
| @fastify/websocket     | 11.x    | Already installed                 |
| Prisma                 | 7.3.0   |                                   |
| Vite                   | 6.x     |                                   |
| Tailwind CSS           | 4.x     |                                   |
| TypeScript             | 5.x     | Strict mode                       |
| Vitest                 | 2.x     |                                   |
| Zod                    | 3.x     |                                   |
| **better-auth**        | latest  | **NEW — Auth provider**           |
| **bullmq**             | latest  | **NEW — AI request queue**        |
| **ioredis**            | latest  | **NEW — Redis client for BullMQ** |
| **@fastify/multipart** | latest  | **NEW — File upload**             |
| **@aws-sdk/client-s3** | latest  | **NEW — S3/MinIO file storage**   |
| **react-dropzone**     | latest  | **NEW — File upload UX**          |

---

## 14. Files NOT to Modify

These are stable from Phase 0/1A/1B/1C. Avoid changing unless absolutely necessary:

- `packages/types/src/graph.ts` — Graph schema is frozen
- `packages/types/src/artifacts.ts` — Artifact types are frozen
- `packages/types/src/ai/provider.ts` — AIProvider interface is frozen
- `packages/graph-engine/src/` — All graph engine functions stable
- `packages/code-gen/src/` — Transpiler stable
- `packages/ai-client/src/` — AI client layer stable
- `packages/agentic/src/agent.ts` — ReAct loop stable
- `packages/agentic/src/tools/tool-registry.ts` — Tool registry stable
- `apps/web/src/stores/canvas-store.ts` — Canvas store stable (extend if needed, don't rewrite)
- `apps/web/src/stores/history-store.ts` — Undo/redo stable
- `apps/web/src/components/canvas/` — Canvas components stable

---

## 15. Known Technical Debt (Pre-2A)

| Item                                    | Location                                   | Impact for 2A                                              |
| --------------------------------------- | ------------------------------------------ | ---------------------------------------------------------- |
| In-memory quota Map                     | `apps/api/src/index.ts`                    | **HIGH** — must replace with Prisma                        |
| `cuid()` IDs in Prisma                  | `apps/api/prisma/schema.prisma`            | **HIGH** — migrate to `nanoid(10)`                         |
| Empty auth.ts middleware                | `apps/api/src/middleware/auth.ts`          | **HIGH** — must implement                                  |
| Empty error-handler.ts                  | `apps/api/src/middleware/error-handler.ts` | **HIGH** — must implement                                  |
| Hardcoded user identity in rate-limiter | `apps/api/src/middleware/rate-limiter.ts`  | **HIGH** — must replace                                    |
| Stub AI service                         | `apps/api/src/index.ts`                    | Medium — not auth-related but shows index.ts needs rewrite |
| Several agentic tools still placeholder | `connect-ports`, `disconnect-ports`, etc.  | Low — not needed for 2A                                    |
| No Storybook                            | Deferred since Phase 0                     | Low — still not needed                                     |
| Pre-commit hook timeout                 | Husky + lint-staged                        | Low — use `--no-verify`                                    |

---

## 16. Quick Start for Phase 2A Development

```bash
# 1. Merge Phase 1C to main first
git checkout main
git merge feat/phase-1c-code-gen-execution
git tag v0.4.0  # Phase 1C complete

# 2. Create Phase 2A branch
git checkout -b feat/phase-2a-auth-workspace

# 3. Install dependencies
pnpm install

# 4. Verify everything works
pnpm build && pnpm test && pnpm lint
# Expected: 555 tests, 13/13 turbo tasks, 0 lint errors

# 5. Start local infrastructure
# PostgreSQL (for auth + data)
docker run -d --name flowcode-pg -p 5432:5432 -e POSTGRES_PASSWORD=flowcode postgres:16
# Redis (for BullMQ + session cache)
docker run -d --name flowcode-redis -p 6379:6379 redis:7-alpine
# MinIO (for S3-compatible file storage)
docker run -d --name flowcode-minio -p 9000:9000 -p 9001:9001 \
  -e MINIO_ROOT_USER=minioadmin -e MINIO_ROOT_PASSWORD=minioadmin \
  minio/minio server /data --console-address ":9001"

# 6. Set up environment variables
cp .env.example .env
# Fill in all FLOWCODE_* variables from Section 8

# 7. Run Prisma migration
cd apps/api
npx prisma migrate dev --name phase-2a-user-model
npx @better-auth/cli generate  # Generate Better Auth schema additions

# 8. Start developing!
# Begin with Week 16 — Types first, then Prisma, then Better Auth middleware
```

---

## 17. What Happens After Phase 2A

### Phase 2B: Agentic NL Pipeline Builder (Weeks 19–21)

Phase 2B is the "magic" phase — type a sentence, get a full pipeline. Now backed by real auth and quota enforcement from Phase 2A.

**What Phase 2A delivers to Phase 2B:**

- Real user identity → NL builder costs tracked per user
- BYOK → power users can use their own keys for unlimited NL building
- BullMQ queue → NL builder requests queued with proper priority
- Workspace files → NL builder can reference user's data files
- Data Source block → NL builder can wire files into pipelines

> **After Phase 1C, you have a product.**
> **After Phase 2A, you have an authenticated product with real data.**
> **After Phase 2B, you have a product that feels like magic.**

---

_Updated: February 15, 2026_
