# FlowCode — Phase 2A: Authentication, Workspace & File System — Implementation Guide

### The Complete Step-by-Step Blueprint for Weeks 16–18

**Version 2.3 — February 2026**

---

## WHY THIS DOCUMENT EXISTS

Phase 2A transforms FlowCode from an anonymous prototype into an **authenticated, quota-enforced product with real file access**. After Phase 1C, FlowCode can generate code and run it — but it has no user identity (hardcoded `'anonymous'`), no real quota enforcement (in-memory Map), no file access (pipelines can only use inline data), and no way to persist user state across devices. This phase fixes all of that.

This document turns the high-level Phase 2A description (Dev Pipeline §10), ADR-011 (unified auth/quota/scalability), and research into Better Auth, BullMQ, and S3 file storage into **exact, actionable tasks** with file paths, code patterns, acceptance criteria, and the order they must be done in.

**Companion documents:**

- `Phase_2A_Context.md` — scope overview, placeholder inventory, architecture decisions
- `FlowCode_Dev_Pipeline_V2.1_Agentic_v2.md` — master pipeline doc (§10 for Phase 2A)
- `adr/011-unified-auth-quota-scalability.md` — full architecture rationale
- `FlowCode_Coding_Standards.md` — coding conventions that apply to all code

---

## TABLE OF CONTENTS

1. [Prerequisites & Starting State](#1-prerequisites--starting-state)
2. [Week 16: Authentication & User System](#2-week-16-authentication--user-system)
3. [Week 17: BYOK & Quota Enforcement](#3-week-17-byok--quota-enforcement)
4. [Week 18: Workspace & File System](#4-week-18-workspace--file-system)
5. [Phase 2A Deliverables Checklist](#5-phase-2a-deliverables-checklist)
6. [Phase 2A Success Metrics](#6-phase-2a-success-metrics)
7. [What Happens After Phase 2A](#7-what-happens-after-phase-2a)

---

## 1. Prerequisites & Starting State

### 1.1 Where Phase 1C Left Off

**Branch:** `feat/phase-2a-auth-workspace` (branched from `main` after Phase 1C merge + `v0.4.0` tag)
**Build status:** Green — `pnpm build`, `pnpm lint`, `pnpm test` all pass (555 tests, 13/13 turbo tasks)

**What exists and works (from Phases 0 → 1C):**

| Component           | Location                          | Status                                                                                              |
| ------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Canvas + Blocks** | `apps/web/src/components/canvas/` | 25+ components, drag-drop, expand/collapse, confidence badges, execution status                     |
| **Graph Engine**    | `packages/graph-engine/src/`      | 11 functions: validate, traverse, compile, topological sort, cycle detection                        |
| **AI Client**       | `packages/ai-client/src/`         | Claude provider, model router, response cache, 3 prompt templates                                   |
| **Agentic Layer**   | `packages/agentic/src/`           | ReAct loop, planner/executor/observer, tool registry, 7 real tools                                  |
| **Code-Gen**        | `packages/code-gen/src/`          | Full transpiler, imports resolver, naming strategy — graph-to-Python                                |
| **Artifact System** | `artifact-store.ts` + UI          | Full CRUD, validation reports, confidence scores, code preview, execution summary                   |
| **Quota System**    | `quota-store.ts` + rate limiter   | Per-user token tracking (in-memory), QuotaBar UI, tier system                                       |
| **Execution**       | `execution-service.ts` + routes   | Docker sandbox, WebSocket streaming, console panel, 3 run modes                                     |
| **Stores (7)**      | `apps/web/src/stores/`            | canvas, history, project, ui, artifact, quota, execution                                            |
| **API Routes (11)** | `apps/api/src/routes/`            | health, AI gen/validate, quota, PyPI, code-gen/export, execution start/stop/stream/status           |
| **Types**           | `packages/types/src/`             | Graph schema, artifacts, AI provider, tools, errors (6 classes), quota, WebSocket types, env config |

**What exists as Phase 2A placeholders (to implement now):**

| Stub / Gap                            | Location                                   | Phase 2A Action                           |
| ------------------------------------- | ------------------------------------------ | ----------------------------------------- |
| `middleware/auth.ts` — empty          | `apps/api/src/middleware/auth.ts`          | Implement Better Auth session validation  |
| `middleware/error-handler.ts`         | `apps/api/src/middleware/error-handler.ts` | Implement global error handler            |
| Hardcoded `x-user-id` / `x-user-tier` | `rate-limiter.ts` lines 30-31              | Replace with `request.user` from session  |
| In-memory quota Map                   | `index.ts` lines 30-37                     | Replace with real Prisma + Redis          |
| No `User` Prisma model                | `schema.prisma`                            | Add User, UserApiKey, Better Auth tables  |
| No auth types                         | `types/src/api/`                           | Create `auth.ts` + `files.ts`             |
| No auth error classes                 | `types/src/errors.ts`                      | Add 4 new error classes                   |
| No auth UI                            | `apps/web`                                 | Login, settings, file browser, auth store |
| `cuid()` IDs in Prisma                | `schema.prisma`                            | Migrate to `nanoid(10)`                   |
| Token-based quota                     | `quota.ts`, `quota-service.ts`             | Update to credit-based model              |

### 1.2 Phase 2A Scope (from Dev Pipeline §10)

**Pipeline Doc Tasks 69–91**, organized into 3 weekly sprints:

| Week | Focus                        | Pipeline Tasks                 |
| ---- | ---------------------------- | ------------------------------ |
| 16   | Authentication & User System | 69, 70, 71, 72, 73, 74, 75, 76 |
| 17   | BYOK & Quota Enforcement     | 77, 78, 79, 80, 81, 82, 83     |
| 18   | Workspace & File System      | 84, 85, 86, 87, 88, 89, 90, 91 |

### 1.3 Dependencies Graph

```
Week 16 (auth):
  @flowcode/types (auth types + errors) ──→ everything
  schema.prisma (User model) ──→ Better Auth config
  Better Auth instance ──→ auth middleware
  auth middleware ──→ rate-limiter update
  auth middleware ──→ all route protection
  Better Auth React client ──→ auth-store
  auth-store ──→ LoginPage, AuthGuard, UserMenu

Week 17 (BYOK + quota):
  User model ──→ UserApiKey model (Prisma relation)
  UserApiKey + encryption ──→ api-keys routes
  api-keys routes ──→ ApiKeysSection (settings UI)
  Credit categories ──→ quota-service update
  quota-service ──→ QuotaBar upgrade
  ioredis ──→ BullMQ queue setup
  BullMQ ──→ queue-service ──→ AI route refactor

Week 18 (workspace + files):
  S3 client ──→ file-service
  file-service ──→ file routes
  file routes ──→ FileBrowser, FileUploader, FilePicker
  file-service ──→ Docker sandbox mounting update
  Data Source block type ──→ canvas integration
  Storage quota ──→ settings usage display
```

### 1.4 Environment Setup

```bash
# 1. Ensure you're on the Phase 2A branch
git checkout feat/phase-2a-auth-workspace

# 2. Start local infrastructure
# PostgreSQL
docker run -d --name flowcode-pg -p 5432:5432 \
  -e POSTGRES_PASSWORD=flowcode -e POSTGRES_DB=flowcode \
  postgres:16

# Redis
docker run -d --name flowcode-redis -p 6379:6379 redis:7-alpine

# MinIO (S3-compatible local dev storage)
docker run -d --name flowcode-minio -p 9000:9000 -p 9001:9001 \
  -e MINIO_ROOT_USER=minioadmin -e MINIO_ROOT_PASSWORD=minioadmin \
  minio/minio server /data --console-address ":9001"

# 3. Install NEW dependencies for Phase 2A
cd apps/api
pnpm add better-auth bullmq ioredis @fastify/multipart @aws-sdk/client-s3
cd ../../apps/web
pnpm add react-dropzone

# 4. Set up environment variables
# Create .env at project root (or apps/api/.env):
FLOWCODE_API_URL=http://localhost:3001
FLOWCODE_API_PORT=3001
FLOWCODE_ENABLE_AI_BLOCKS=true
FLOWCODE_ENABLE_EXECUTION=true
DATABASE_URL=postgresql://postgres:flowcode@localhost:5432/flowcode
FLOWCODE_BETTER_AUTH_SECRET=your-secret-key-at-least-32-chars-long
FLOWCODE_BETTER_AUTH_URL=http://localhost:3001
FLOWCODE_GITHUB_CLIENT_ID=your-github-client-id
FLOWCODE_GITHUB_CLIENT_SECRET=your-github-client-secret
FLOWCODE_GOOGLE_CLIENT_ID=your-google-client-id
FLOWCODE_GOOGLE_CLIENT_SECRET=your-google-client-secret
FLOWCODE_TRUSTED_ORIGINS=http://localhost:5173
FLOWCODE_REDIS_URL=redis://localhost:6379
FLOWCODE_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
FLOWCODE_S3_ENDPOINT=http://localhost:9000
FLOWCODE_S3_BUCKET=flowcode-workspace
FLOWCODE_S3_ACCESS_KEY=minioadmin
FLOWCODE_S3_SECRET_KEY=minioadmin
FLOWCODE_S3_REGION=us-east-1

# 5. Verify existing codebase works
pnpm build && pnpm test && pnpm lint
# Expected: 555 tests, 13/13 turbo tasks, 0 lint errors
```

### 1.5 Architecture Locked Decisions (Do NOT Change)

From Phase 0 ADRs + ADR-011 — these constrain Phase 2A implementation:

| ADR     | Decision               | Phase 2A Constraint                                                    |
| ------- | ---------------------- | ---------------------------------------------------------------------- |
| ADR-001 | React Flow for canvas  | Auth pages are separate routes, canvas behind AuthGuard                |
| ADR-003 | Zustand for state      | New stores use Zustand + immer middleware, one store per domain        |
| ADR-005 | AIProvider abstraction | BYOK routing wraps AIProvider, never calls Claude directly             |
| ADR-008 | nanoid(10) for IDs     | Better Auth configured with custom `generateId` returning `nanoid(10)` |
| ADR-010 | Quota tiers            | Updated to request-based credits (ADR-011 §4)                          |
| ADR-011 | Better Auth            | Self-hosted, Prisma adapter, GitHub + Google OAuth                     |
| ADR-011 | BullMQ                 | Redis-backed AI request queue, priority queues                         |
| ADR-011 | S3/MinIO               | File storage, per-user quota, type whitelist                           |
| ADR-011 | AES-256-GCM            | BYOK key encryption with server-side master key                        |

### 1.6 Browser-Safe Import Rules (Critical — Learned in Phase 1B)

**Vite dev mode does NOT tree-shake barrel imports.** The rules from Phase 1B still apply:

- `better-auth` server-side code (Prisma adapter, provider config) — NEVER import in `apps/web` browser code
- `better-auth/react` — this IS browser-safe, specifically designed for React client
- `bullmq`, `ioredis`, `@aws-sdk/client-s3` — server-only, NEVER in browser code
- `@fastify/multipart` — server-only
- `react-dropzone` — browser-safe (React component library)
- `node:crypto` — server-only (for BYOK encryption)

If browser code needs auth state, it goes through the Better Auth React client (`better-auth/react`), which makes HTTP requests to the auth endpoints. The browser never imports the server-side auth configuration.

---

## 2. Week 16: Authentication & User System

**Goal:** Replace the hardcoded anonymous identity with real authentication. After this week, users sign in with GitHub or Google, get sessions stored in PostgreSQL, and all API routes are protected. The rate limiter reads from real sessions instead of headers.

**Pipeline Tasks:** 69 (Better Auth setup), 70 (OAuth providers), 71 (User model), 72 (auth middleware), 73 (login/signup pages), 74 (session management), 75 (rate limiter update), 76 (settings page)

---

### Task 16.1: Auth Types & Error Classes (Types First)

**Why first:** Every other task depends on shared types. Types package builds first, all consumers depend on it.

**Files to create/modify:**

1. `packages/types/src/api/auth.ts` — NEW
2. `packages/types/src/api/files.ts` — NEW
3. `packages/types/src/errors.ts` — ADD 4 error classes
4. `packages/types/src/config.ts` — ADD auth + S3 env vars
5. `packages/types/src/index.ts` — ADD re-exports

#### 16.1a: Auth Types — `packages/types/src/api/auth.ts`

```typescript
// packages/types/src/api/auth.ts
import { z } from 'zod';

// ============================================================
//  Auth Const Objects
// ============================================================

export const AUTH_PROVIDER = {
  GITHUB: 'github',
  GOOGLE: 'google',
  EMAIL: 'email',
} as const;

export type AuthProvider = (typeof AUTH_PROVIDER)[keyof typeof AUTH_PROVIDER];

export const USER_ROLE = {
  USER: 'user',
  ADMIN: 'admin',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

// ============================================================
//  User Interface
// ============================================================

export interface FlowCodeUser {
  readonly id: string;
  readonly email: string;
  readonly name: string | null;
  readonly avatarUrl: string | null;
  readonly tier: string; // QuotaTier — free | pro | team | self-hosted
  readonly role: string; // UserRole — user | admin
  readonly createdAt: string;
  readonly updatedAt: string;
}

export const FlowCodeUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string().nullable(),
  avatarUrl: z.string().url().nullable(),
  tier: z.enum(['free', 'pro', 'team', 'self-hosted']),
  role: z.enum(['user', 'admin']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// ============================================================
//  Session Interface
// ============================================================

export interface AuthSession {
  readonly user: FlowCodeUser;
  readonly sessionId: string;
  readonly expiresAt: string;
}

export const AuthSessionSchema = z.object({
  user: FlowCodeUserSchema,
  sessionId: z.string().min(1),
  expiresAt: z.string().datetime(),
});

// ============================================================
//  Client Auth State (for frontend store)
// ============================================================

export interface AuthState {
  readonly user: FlowCodeUser | null;
  readonly isAuthenticated: boolean;
  readonly isLoading: boolean;
}

export const AuthStateSchema = z.object({
  user: FlowCodeUserSchema.nullable(),
  isAuthenticated: z.boolean(),
  isLoading: z.boolean(),
});

// ============================================================
//  API Key Types (for BYOK)
// ============================================================

export const API_KEY_PROVIDER = {
  CLAUDE: 'claude',
  OPENAI: 'openai',
  GEMINI: 'gemini',
} as const;

export type ApiKeyProvider = (typeof API_KEY_PROVIDER)[keyof typeof API_KEY_PROVIDER];

export interface UserApiKeyDisplay {
  readonly id: string;
  readonly provider: ApiKeyProvider;
  readonly keyHint: string; // last 4 chars: "...xK7q"
  readonly createdAt: string;
}

export const UserApiKeyDisplaySchema = z.object({
  id: z.string().min(1),
  provider: z.enum(['claude', 'openai', 'gemini']),
  keyHint: z.string().min(1),
  createdAt: z.string().datetime(),
});

export interface CreateApiKeyRequest {
  readonly provider: ApiKeyProvider;
  readonly apiKey: string;
}

export const CreateApiKeyRequestSchema = z.object({
  provider: z.enum(['claude', 'openai', 'gemini']),
  apiKey: z.string().min(10, 'API key must be at least 10 characters'),
});
```

#### 16.1b: File Types — `packages/types/src/api/files.ts`

```typescript
// packages/types/src/api/files.ts
import { z } from 'zod';

// ============================================================
//  File Type Whitelist
// ============================================================

export const ALLOWED_FILE_TYPES = {
  CSV: 'text/csv',
  JSON: 'application/json',
  PARQUET: 'application/octet-stream',
  XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  TXT: 'text/plain',
  PYTHON: 'text/x-python',
  PICKLE: 'application/octet-stream',
  HDF5: 'application/x-hdf5',
} as const;

export const ALLOWED_EXTENSIONS = [
  '.csv',
  '.json',
  '.parquet',
  '.xlsx',
  '.txt',
  '.py',
  '.pkl',
  '.h5',
] as const;

export type AllowedExtension = (typeof ALLOWED_EXTENSIONS)[number];

// ============================================================
//  Max Upload Size
// ============================================================

/** Maximum single file upload size in bytes (50 MB). */
export const MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024;

// ============================================================
//  Storage Quotas (per tier, in bytes)
// ============================================================

export const STORAGE_QUOTA = {
  free: 100 * 1024 * 1024, // 100 MB
  pro: 1024 * 1024 * 1024, // 1 GB
  team: 10 * 1024 * 1024 * 1024, // 10 GB
  'self-hosted': Infinity,
} as const;

// ============================================================
//  Workspace File Interface
// ============================================================

export interface WorkspaceFile {
  readonly id: string;
  readonly userId: string;
  readonly filename: string;
  readonly originalName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly s3Key: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export const WorkspaceFileSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  filename: z.string().min(1),
  originalName: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().nonneg(),
  s3Key: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// ============================================================
//  Upload Request
// ============================================================

export interface UploadRequest {
  readonly filename: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
}

export const UploadRequestSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_SIZE_BYTES),
});

// ============================================================
//  URL Reference
// ============================================================

export interface UrlReference {
  readonly url: string;
  readonly filename: string;
  readonly downloadTimeoutMs: number;
  readonly maxSizeBytes: number;
}

export const UrlReferenceSchema = z.object({
  url: z.string().url(),
  filename: z.string().min(1).max(255),
  downloadTimeoutMs: z.number().int().positive().default(30_000),
  maxSizeBytes: z
    .number()
    .int()
    .positive()
    .default(500 * 1024 * 1024),
});

// ============================================================
//  Storage Usage
// ============================================================

export interface StorageUsage {
  readonly userId: string;
  readonly bytesUsed: number;
  readonly bytesLimit: number;
  readonly fileCount: number;
}

export const StorageUsageSchema = z.object({
  userId: z.string().min(1),
  bytesUsed: z.number().int().nonneg(),
  bytesLimit: z.number().int().positive(),
  fileCount: z.number().int().nonneg(),
});

// ============================================================
//  File Preview (for CSV/JSON)
// ============================================================

export interface FilePreview {
  readonly fileId: string;
  readonly previewType: 'csv' | 'json' | 'text';
  readonly content: string;
  readonly totalRows: number | null;
  readonly columns: readonly string[] | null;
  readonly truncated: boolean;
}

export const FilePreviewSchema = z.object({
  fileId: z.string().min(1),
  previewType: z.enum(['csv', 'json', 'text']),
  content: z.string(),
  totalRows: z.number().int().nonneg().nullable(),
  columns: z.array(z.string()).nullable(),
  truncated: z.boolean(),
});
```

#### 16.1c: Error Classes — Add to `packages/types/src/errors.ts`

Add these 4 classes AFTER the existing `QuotaExceededError`:

```typescript
/** Thrown when a request lacks valid authentication. */
export class AuthenticationError extends FlowCodeError {
  constructor(message: string = 'Authentication required', context?: Record<string, unknown>) {
    super(message, 'AUTHENTICATION_ERROR', context);
    this.name = 'AuthenticationError';
  }
}

/** Thrown when an authenticated user lacks permission. */
export class AuthorizationError extends FlowCodeError {
  constructor(message: string = 'Insufficient permissions', context?: Record<string, unknown>) {
    super(message, 'AUTHORIZATION_ERROR', context);
    this.name = 'AuthorizationError';
  }
}

/** Thrown when a user exceeds their file storage quota. */
export class StorageQuotaExceededError extends FlowCodeError {
  constructor(
    public readonly bytesUsed: number,
    public readonly bytesLimit: number,
  ) {
    super(
      `Storage quota exceeded: ${String(Math.round(bytesUsed / 1024 / 1024))}MB / ${String(Math.round(bytesLimit / 1024 / 1024))}MB used.`,
      'STORAGE_QUOTA_EXCEEDED',
      { bytesUsed, bytesLimit },
    );
    this.name = 'StorageQuotaExceededError';
  }
}

/** Thrown when an uploaded file fails validation. */
export class FileValidationError extends FlowCodeError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'FILE_VALIDATION_ERROR', context);
    this.name = 'FileValidationError';
  }
}
```

#### 16.1d: Config Extension — Add to `packages/types/src/config.ts`

Extend the existing `EnvSchema`:

```typescript
export const EnvSchema = z.object({
  // Existing
  FLOWCODE_API_URL: z.string().url().default('http://localhost:3001'),
  FLOWCODE_API_PORT: z.coerce.number().default(3001),
  FLOWCODE_ENABLE_AI_BLOCKS: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_EXECUTION: z.coerce.boolean().default(false),
  FLOWCODE_ENABLE_LOCAL_AI: z.coerce.boolean().default(false),

  // NEW — Auth
  FLOWCODE_BETTER_AUTH_SECRET: z.string().min(32).optional(),
  FLOWCODE_BETTER_AUTH_URL: z.string().url().default('http://localhost:3001'),
  FLOWCODE_GITHUB_CLIENT_ID: z.string().optional(),
  FLOWCODE_GITHUB_CLIENT_SECRET: z.string().optional(),
  FLOWCODE_GOOGLE_CLIENT_ID: z.string().optional(),
  FLOWCODE_GOOGLE_CLIENT_SECRET: z.string().optional(),
  FLOWCODE_TRUSTED_ORIGINS: z.string().optional(), // comma-separated

  // NEW — Redis
  FLOWCODE_REDIS_URL: z.string().url().default('redis://localhost:6379'),

  // NEW — Encryption (BYOK)
  FLOWCODE_ENCRYPTION_KEY: z.string().min(64).optional(), // 32 bytes hex

  // NEW — S3/MinIO
  FLOWCODE_S3_ENDPOINT: z.string().url().optional(),
  FLOWCODE_S3_BUCKET: z.string().default('flowcode-workspace'),
  FLOWCODE_S3_ACCESS_KEY: z.string().optional(),
  FLOWCODE_S3_SECRET_KEY: z.string().optional(),
  FLOWCODE_S3_REGION: z.string().default('us-east-1'),
});
```

#### 16.1e: Barrel Exports — Update `packages/types/src/index.ts`

Add new re-exports:

```typescript
// Existing exports
export * from './graph';
export * from './modules';
export * from './artifacts';
export * from './ai/provider';
export * from './api/contracts';
export * from './api/quota';
export * from './tools';
export * from './config';
export * from './errors';

// NEW — Phase 2A
export * from './api/auth';
export * from './api/files';
```

**Tests for Task 16.1:**

File: `packages/types/src/api/auth.test.ts`

```typescript
import { describe, expect, it } from 'vitest';

import {
  AuthSessionSchema,
  AuthStateSchema,
  CreateApiKeyRequestSchema,
  FlowCodeUserSchema,
  UserApiKeyDisplaySchema,
} from './auth';

describe('auth schemas', () => {
  it('validates a valid FlowCodeUser', () => {
    const user = {
      id: 'abc1234567',
      email: 'test@example.com',
      name: 'Test User',
      avatarUrl: null,
      tier: 'free',
      role: 'user',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(FlowCodeUserSchema.parse(user)).toEqual(user);
  });

  it('rejects invalid tier', () => {
    const user = {
      id: 'abc1234567',
      email: 'test@example.com',
      name: null,
      avatarUrl: null,
      tier: 'ultra',
      role: 'user',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(() => FlowCodeUserSchema.parse(user)).toThrow();
  });

  it('validates AuthSession', () => {
    const session = {
      user: {
        id: 'abc1234567',
        email: 'test@example.com',
        name: 'Test',
        avatarUrl: null,
        tier: 'pro',
        role: 'user',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      sessionId: 'sess_12345',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    };
    expect(AuthSessionSchema.parse(session)).toEqual(session);
  });

  it('validates CreateApiKeyRequest', () => {
    const req = { provider: 'claude', apiKey: 'sk-ant-api03-xxxxx' };
    expect(CreateApiKeyRequestSchema.parse(req)).toEqual(req);
  });

  it('rejects short API key', () => {
    const req = { provider: 'claude', apiKey: 'short' };
    expect(() => CreateApiKeyRequestSchema.parse(req)).toThrow();
  });

  it('validates UserApiKeyDisplay', () => {
    const key = {
      id: 'key1234567',
      provider: 'openai',
      keyHint: '...xK7q',
      createdAt: new Date().toISOString(),
    };
    expect(UserApiKeyDisplaySchema.parse(key)).toEqual(key);
  });

  it('validates AuthState', () => {
    const state = { user: null, isAuthenticated: false, isLoading: true };
    expect(AuthStateSchema.parse(state)).toEqual(state);
  });

  it('rejects invalid email in FlowCodeUser', () => {
    const user = {
      id: 'abc1234567',
      email: 'not-an-email',
      name: null,
      avatarUrl: null,
      tier: 'free',
      role: 'user',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(() => FlowCodeUserSchema.parse(user)).toThrow();
  });
});
```

**Acceptance Criteria (Task 16.1):**

- [ ] `packages/types/src/api/auth.ts` exports User, Session, AuthState, ApiKey types + Zod schemas
- [ ] `packages/types/src/api/files.ts` exports WorkspaceFile, UploadRequest, StorageUsage types + Zod schemas
- [ ] `packages/types/src/errors.ts` has 10 error classes (6 old + 4 new)
- [ ] `packages/types/src/config.ts` EnvSchema includes all 2A env vars
- [ ] `packages/types/src/index.ts` re-exports auth and files modules
- [ ] 8+ tests for auth schemas passing
- [ ] 6+ tests for file schemas passing
- [ ] 6+ tests for new error classes passing
- [ ] `pnpm build` green for types package

---

### Task 16.2: Prisma Schema — User Model & Better Auth Tables

**Why second:** Better Auth needs the User model. All routes need the user. Everything depends on the database schema being correct.

**File:** `apps/api/prisma/schema.prisma`

**What to implement:**

Replace the entire Prisma schema with the updated version. Key changes:

1. Add `User` model with relations
2. Add `UserApiKey` model for BYOK
3. Add Better Auth managed tables (`Session`, `Account`, `Verification`)
4. Update existing models to use `nanoid(10)` and proper relations
5. Add `WorkspaceFile` model for file storage tracking
6. Add `AiRequestCredit` enum fields to `UserQuota`

```prisma
// FlowCode — Prisma Schema (Phase 2A)
// PostgreSQL database

generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

// ============================================================
//  User — FlowCode user account
// ============================================================

model User {
  id            String          @id
  email         String          @unique
  emailVerified Boolean         @default(false)
  name          String?
  image         String?         // Better Auth uses 'image' for avatar
  tier          String          @default("free")
  role          String          @default("user")
  createdAt     DateTime        @default(now())
  updatedAt     DateTime        @updatedAt

  // Relations
  projects      Project[]
  quota         UserQuota?
  apiKeys       UserApiKey[]
  knowledge     KnowledgePattern[]
  files         WorkspaceFile[]

  // Better Auth managed
  sessions      Session[]
  accounts      Account[]
}

// ============================================================
//  Better Auth — Session (managed by Better Auth)
// ============================================================

model Session {
  id          String   @id
  userId      String
  token       String   @unique
  expiresAt   DateTime
  ipAddress   String?
  userAgent   String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

// ============================================================
//  Better Auth — Account (OAuth accounts, managed by Better Auth)
// ============================================================

model Account {
  id                    String   @id
  userId                String
  accountId             String
  providerId            String
  accessToken           String?
  refreshToken          String?
  accessTokenExpiresAt  DateTime?
  refreshTokenExpiresAt DateTime?
  scope                 String?
  idToken               String?
  password              String?
  createdAt             DateTime @default(now())
  updatedAt             DateTime @updatedAt

  user                  User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

// ============================================================
//  Better Auth — Verification (email/token verification)
// ============================================================

model Verification {
  id          String   @id
  identifier  String
  value       String
  expiresAt   DateTime
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

// ============================================================
//  Project — user pipeline graphs
// ============================================================

model Project {
  id          String   @id
  name        String
  description String   @default("")
  language    String   @default("python")
  graphJson   Json?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  userId      String

  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

// ============================================================
//  UserQuota — per-user AI credit tracking
// ============================================================

model UserQuota {
  id            String   @id
  userId        String   @unique
  creditsUsed   Int      @default(0)
  creditsLimit  Int      @default(50)
  tokensUsed    Int      @default(0)
  tokensLimit   Int      @default(5000)
  periodStart   DateTime @default(now())
  periodEnd     DateTime
  tier          String   @default("free")

  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

// ============================================================
//  UserApiKey — BYOK encrypted API keys
// ============================================================

model UserApiKey {
  id            String   @id
  userId        String
  provider      String   // claude | openai | gemini
  encryptedKey  String   // AES-256-GCM encrypted
  keyHint       String   // last 4 chars: "...xK7q"
  iv            String   // Initialization vector (hex)
  authTag       String   // Auth tag (hex)
  createdAt     DateTime @default(now())

  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, provider])
}

// ============================================================
//  WorkspaceFile — user uploaded files
// ============================================================

model WorkspaceFile {
  id            String   @id
  userId        String
  filename      String
  originalName  String
  mimeType      String
  sizeBytes     Int
  s3Key         String   @unique
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
}

// ============================================================
//  KnowledgePattern — user behavior patterns
// ============================================================

model KnowledgePattern {
  id          String   @id
  userId      String
  patternType String
  patternData Json
  frequency   Int      @default(1)
  lastUsedAt  DateTime @default(now())
  createdAt   DateTime @default(now())

  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, patternType])
  @@index([userId, lastUsedAt])
}
```

**After writing the schema, run:**

```bash
cd apps/api
npx prisma migrate dev --name phase-2a-auth-workspace
```

**Acceptance Criteria (Task 16.2):**

- [ ] Prisma schema has `User`, `Session`, `Account`, `Verification`, `UserApiKey`, `WorkspaceFile` models
- [ ] All existing models (`Project`, `UserQuota`, `KnowledgePattern`) have proper `User` relations
- [ ] All `@id` fields do NOT use `@default(cuid())` — IDs generated in application code via `nanoid(10)`
- [ ] `npx prisma migrate dev` succeeds against local PostgreSQL
- [ ] `npx prisma generate` creates client without errors
- [ ] `pnpm build` green for api package

---

### Task 16.3: Better Auth Server-Side Configuration

**Why third:** The auth instance must exist before we build the middleware, routes, or frontend client.

**File:** `apps/api/src/services/auth-service.ts` — NEW

**What to implement:**

```typescript
// apps/api/src/services/auth-service.ts
// Better Auth server instance — configured once, used everywhere

import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { nanoid } from 'nanoid';

import type { PrismaClient } from '../generated/prisma';

/**
 * Creates the Better Auth server instance.
 *
 * @param prisma - Prisma client instance
 * @returns Configured Better Auth instance
 */
export const createAuthInstance = (prisma: PrismaClient) => {
  const trustedOrigins = (process.env.FLOWCODE_TRUSTED_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim());

  return betterAuth({
    database: prismaAdapter(prisma, { provider: 'postgresql' }),

    // Custom ID generation — nanoid(10) per ADR-008
    advanced: {
      database: {
        generateId: () => nanoid(10),
      },
    },

    // Session config
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // Refresh every 1 day
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60, // 5 minute cookie cache
      },
    },

    // OAuth providers
    socialProviders: {
      github: {
        clientId: process.env.FLOWCODE_GITHUB_CLIENT_ID ?? '',
        clientSecret: process.env.FLOWCODE_GITHUB_CLIENT_SECRET ?? '',
        mapProfileToUser: (profile) => ({
          name: profile.name ?? profile.login,
          image: profile.avatar_url,
        }),
      },
      google: {
        clientId: process.env.FLOWCODE_GOOGLE_CLIENT_ID ?? '',
        clientSecret: process.env.FLOWCODE_GOOGLE_CLIENT_SECRET ?? '',
        mapProfileToUser: (profile) => ({
          name: profile.name ?? profile.given_name,
          image: profile.picture,
        }),
      },
    },

    // Custom user fields
    user: {
      additionalFields: {
        tier: {
          type: 'string',
          required: false,
          defaultValue: 'free',
          input: false, // Cannot be set by user during signup
        },
        role: {
          type: 'string',
          required: false,
          defaultValue: 'user',
          input: false,
        },
      },
    },

    // Base URL for auth endpoints
    baseURL: process.env.FLOWCODE_BETTER_AUTH_URL ?? 'http://localhost:3001',
    basePath: '/api/auth',
    secret: process.env.FLOWCODE_BETTER_AUTH_SECRET,
    trustedOrigins,

    // Secondary storage (Redis) for session caching
    // Configured later if FLOWCODE_REDIS_URL is available
  });
};

export type AuthInstance = ReturnType<typeof createAuthInstance>;
```

**Acceptance Criteria (Task 16.3):**

- [ ] `createAuthInstance(prisma)` returns a configured Better Auth instance
- [ ] Uses `nanoid(10)` for ID generation (ADR-008)
- [ ] GitHub and Google OAuth configured from env vars
- [ ] Session duration: 7 days with 1-day refresh cycle
- [ ] Cookie cache: 5 minutes
- [ ] Custom `tier` and `role` fields on User
- [ ] Base path is `/api/auth`

---

### Task 16.4: Auth Middleware — Replace Empty Placeholder

**Why fourth:** With the auth instance ready, build the middleware that validates sessions on every request.

**File:** `apps/api/src/middleware/auth.ts` — REPLACE placeholder

**What to implement:**

```typescript
// apps/api/src/middleware/auth.ts
// Validates Better Auth session and attaches user to request

import type { FastifyReply, FastifyRequest } from 'fastify';

import { AuthenticationError } from '@flowcode/types';

import type { AuthInstance } from '../services/auth-service';

// ============================================================
//  Augment Fastify Request with User
// ============================================================

declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      id: string;
      email: string;
      name: string | null;
      tier: string;
      role: string;
    };
  }
}

// ============================================================
//  Auth Middleware — pre-handler hook
// ============================================================

/**
 * Creates a Fastify preHandler that validates the Better Auth session
 * and attaches user info to the request.
 *
 * @param auth - Better Auth instance
 * @returns Fastify preHandler hook
 */
export const createAuthMiddleware = (auth: AuthInstance) => {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    try {
      // Construct a standard Headers object from Fastify headers
      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (value) {
          headers.append(key, Array.isArray(value) ? value.join(', ') : String(value));
        }
      }

      // Use Better Auth's getSession API
      const session = await auth.api.getSession({ headers });

      if (!session?.user) {
        throw new AuthenticationError('No valid session found');
      }

      // Attach user to request for downstream handlers
      request.user = {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name ?? null,
        tier: ((session.user as Record<string, unknown>).tier as string) ?? 'free',
        role: ((session.user as Record<string, unknown>).role as string) ?? 'user',
      };
    } catch (error: unknown) {
      if (error instanceof AuthenticationError) {
        await reply.status(401).send({
          success: false,
          error: {
            code: 'AUTHENTICATION_ERROR',
            message: error.message,
          },
        });
        return;
      }

      // Better Auth may throw its own errors
      await reply.status(401).send({
        success: false,
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'Authentication required',
        },
      });
    }
  };
};

// ============================================================
//  Optional Auth — same as above but doesn't reject
// ============================================================

/**
 * Creates a middleware that extracts user info if available
 * but does NOT reject unauthenticated requests. Useful for
 * routes like health check that work for everyone.
 */
export const createOptionalAuthMiddleware = (auth: AuthInstance) => {
  return async (request: FastifyRequest): Promise<void> => {
    try {
      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (value) {
          headers.append(key, Array.isArray(value) ? value.join(', ') : String(value));
        }
      }

      const session = await auth.api.getSession({ headers });

      if (session?.user) {
        request.user = {
          id: session.user.id,
          email: session.user.email,
          name: session.user.name ?? null,
          tier: ((session.user as Record<string, unknown>).tier as string) ?? 'free',
          role: ((session.user as Record<string, unknown>).role as string) ?? 'user',
        };
      }
    } catch {
      // Silent — unauthenticated is allowed
    }
  };
};
```

**Tests:** `apps/api/src/middleware/auth.test.ts`

Write at least 10 tests covering:

1. Valid session → user attached to request
2. Missing session → 401 response with error code
3. Expired session → 401 response
4. Invalid token → 401 response
5. Optional auth with valid session → user attached
6. Optional auth without session → no user, request proceeds
7. User tier attached correctly
8. User role attached correctly
9. Headers correctly forwarded to Better Auth
10. Error handler catches Better Auth errors gracefully

**Acceptance Criteria (Task 16.4):**

- [ ] `createAuthMiddleware(auth)` returns a preHandler that validates sessions
- [ ] Unauthenticated requests get `401` with proper error format
- [ ] Authenticated requests have `request.user` with `id`, `email`, `name`, `tier`, `role`
- [ ] `createOptionalAuthMiddleware(auth)` allows unauthenticated requests through
- [ ] Fastify type augmentation adds `user?` to `FastifyRequest`
- [ ] 10+ auth middleware tests passing

---

### Task 16.5: Global Error Handler — Replace Empty Placeholder

**File:** `apps/api/src/middleware/error-handler.ts` — REPLACE placeholder

**What to implement:**

```typescript
// apps/api/src/middleware/error-handler.ts
// Maps FlowCode errors to HTTP responses

import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

import {
  AIServiceError,
  AuthenticationError,
  AuthorizationError,
  ConnectionError,
  ExecutionError,
  FileValidationError,
  FlowCodeError,
  GraphValidationError,
  QuotaExceededError,
  StorageQuotaExceededError,
} from '@flowcode/types';

// ============================================================
//  Error → Status Code Mapping
// ============================================================

const ERROR_STATUS_MAP: ReadonlyMap<string, number> = new Map([
  ['AUTHENTICATION_ERROR', 401],
  ['AUTHORIZATION_ERROR', 403],
  ['GRAPH_VALIDATION_ERROR', 400],
  ['CONNECTION_ERROR', 400],
  ['FILE_VALIDATION_ERROR', 400],
  ['AI_SERVICE_ERROR', 502],
  ['EXECUTION_ERROR', 500],
  ['QUOTA_EXCEEDED', 429],
  ['STORAGE_QUOTA_EXCEEDED', 413],
]);

// ============================================================
//  Error Handler
// ============================================================

/**
 * Global Fastify error handler. Maps FlowCode errors to proper HTTP responses.
 * Registers via `app.setErrorHandler(createErrorHandler())`.
 */
export const createErrorHandler = () => {
  return (
    error: FastifyError | FlowCodeError | Error,
    request: FastifyRequest,
    reply: FastifyReply,
  ): void => {
    // FlowCode domain errors
    if (error instanceof FlowCodeError) {
      const status = ERROR_STATUS_MAP.get(error.code) ?? 500;

      void reply.status(status).send({
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.context ? { details: error.context } : {}),
        },
      });
      return;
    }

    // Fastify validation errors (body/query/params)
    if ('validation' in error && Array.isArray((error as Record<string, unknown>).validation)) {
      void reply.status(400).send({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message,
        },
      });
      return;
    }

    // Fastify 404 — route not found
    if ('statusCode' in error && (error as Record<string, unknown>).statusCode === 404) {
      void reply.status(404).send({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Route not found',
        },
      });
      return;
    }

    // Unknown errors — log and return 500
    request.log.error({ err: error }, 'Unhandled error');

    void reply.status(500).send({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  };
};
```

**Tests:** `apps/api/src/middleware/error-handler.test.ts` — 8+ tests

**Acceptance Criteria (Task 16.5):**

- [ ] `AuthenticationError` → 401
- [ ] `AuthorizationError` → 403
- [ ] `GraphValidationError` → 400
- [ ] `QuotaExceededError` → 429
- [ ] `StorageQuotaExceededError` → 413
- [ ] `AIServiceError` → 502
- [ ] Unknown errors → 500 with no details leaked
- [ ] Response format: `{ success: false, error: { code, message } }`
- [ ] 8+ tests passing

---

### Task 16.6: Auth Route Handler — Better Auth Catch-All

**File:** `apps/api/src/routes/auth.ts` — NEW

**What to implement:**

```typescript
// apps/api/src/routes/auth.ts
// Better Auth catch-all handler — delegates all auth requests to Better Auth

import type { FastifyInstance } from 'fastify';

import type { AuthInstance } from '../services/auth-service';

/**
 * Registers Better Auth handler under /api/auth/*.
 * This single route handles ALL auth operations (login, signup, OAuth, session).
 */
export const registerAuthRoutes = (app: FastifyInstance, auth: AuthInstance): void => {
  app.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    async handler(request, reply) {
      try {
        // Construct request URL for Better Auth
        const url = new URL(request.url, `http://${String(request.headers.host)}`);

        // Convert Fastify headers to standard Headers
        const headers = new Headers();
        for (const [key, value] of Object.entries(request.headers)) {
          if (value) {
            headers.append(key, Array.isArray(value) ? value.join(', ') : String(value));
          }
        }

        // Create Fetch API-compatible request
        const req = new Request(url.toString(), {
          method: request.method,
          headers,
          ...(request.body ? { body: JSON.stringify(request.body) } : {}),
        });

        // Process through Better Auth
        const response = await auth.handler(req);

        // Forward response to Fastify
        await reply.status(response.status);
        response.headers.forEach((value, key) => {
          void reply.header(key, value);
        });
        await reply.send(response.body ? await response.text() : null);
      } catch (error: unknown) {
        request.log.error(error, 'Auth handler error');
        await reply.status(500).send({
          success: false,
          error: {
            code: 'AUTH_FAILURE',
            message: 'Internal authentication error',
          },
        });
      }
    },
  });
};
```

**Acceptance Criteria (Task 16.6):**

- [ ] `/api/auth/*` catch-all route registered
- [ ] Supports GET and POST methods
- [ ] Fastify headers converted to standard Headers for Better Auth
- [ ] Better Auth response forwarded correctly (status, headers, body)
- [ ] Auth errors return proper JSON error response
- [ ] 6+ integration tests

---

### Task 16.7: Update Rate Limiter — Real User Identity

**File:** `apps/api/src/middleware/rate-limiter.ts` — MODIFY

**What to change:**

Replace the hardcoded header extraction with real user identity from the auth middleware:

```typescript
// BEFORE (Phase 1B — placeholders):
const userId = (request.headers['x-user-id'] as string | undefined) ?? 'anonymous';
const tier = (request.headers['x-user-tier'] as string | undefined) ?? 'free';

// AFTER (Phase 2A — real auth):
const userId = request.user?.id ?? 'anonymous';
const tier = request.user?.tier ?? 'free';
```

Do this in BOTH `createRateLimiter` and `createUsageRecorder`.

Additionally, add BYOK check in the rate limiter:

- If the user has a BYOK key for the requested provider → skip quota check
- This is wired in Week 17 but the hook point should be added now

**Acceptance Criteria (Task 16.7):**

- [ ] `createRateLimiter` reads `request.user.id` instead of `x-user-id` header
- [ ] `createUsageRecorder` reads `request.user.id` instead of `x-user-id` header
- [ ] Falls back to `'anonymous'` / `'free'` when no auth (for health route)
- [ ] Existing rate limiter tests updated to use `request.user` mock
- [ ] All existing rate limiter tests still pass

---

### Task 16.8: Update Server Entry Point — Wire Auth

**File:** `apps/api/src/index.ts` — MAJOR rewrite

**What to change:**

Replace the in-memory Map with real Prisma, register auth routes, apply auth middleware globally:

```typescript
// apps/api/src/index.ts
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import Fastify from 'fastify';

import { createAuthMiddleware } from './middleware/auth';
import { createErrorHandler } from './middleware/error-handler';
import { createRateLimiter, createUsageRecorder } from './middleware/rate-limiter';
import { registerAiRoutes } from './routes/ai';
import { registerAuthRoutes } from './routes/auth';
import { registerCodeGenRoutes } from './routes/code-gen';
import { registerExecutionRoutes } from './routes/execution';
import { registerPypiRoutes } from './routes/pypi-routes';
import { registerQuotaRoutes } from './routes/quota-routes';
import { createAuthInstance } from './services/auth-service';
import { createQuotaService } from './services/quota-service';
import { PrismaClient } from './generated/prisma';

const PORT = Number(process.env.FLOWCODE_API_PORT) || 3001;

async function start(): Promise<void> {
  const app = Fastify({ logger: true });

  // ── Error Handler (must be first) ──
  app.setErrorHandler(createErrorHandler());

  // ── CORS ──
  const trustedOrigins = (process.env.FLOWCODE_TRUSTED_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim());

  await app.register(cors, {
    origin: trustedOrigins,
    credentials: true, // Required for auth cookies
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });

  await app.register(websocket);

  // ── Database ──
  const prisma = new PrismaClient();

  // ── Auth ──
  const auth = createAuthInstance(prisma);
  const authMiddleware = createAuthMiddleware(auth);

  // ── Health (no auth required) ──
  app.get('/api/v1/health', () => ({ success: true, data: { status: 'ok' } }));

  // ── Auth routes (no auth required — handles login/signup) ──
  registerAuthRoutes(app, auth);

  // ── Quota Service (real Prisma DB) ──
  const quotaService = createQuotaService({
    db: {
      async getQuotaUsage(userId) {
        const record = await prisma.userQuota.findUnique({ where: { userId } });
        if (!record) return null;
        return {
          userId: record.userId,
          tokensUsed: record.tokensUsed,
          tokensLimit: record.tokensLimit,
          tier: record.tier as 'free' | 'pro' | 'team' | 'self-hosted',
          periodStart: record.periodStart.toISOString(),
          periodEnd: record.periodEnd.toISOString(),
        };
      },
      async updateQuotaUsage(userId, tokensUsed) {
        await prisma.userQuota.update({
          where: { userId },
          data: { tokensUsed: { increment: tokensUsed } },
        });
      },
      async resetQuotaIfExpired(userId) {
        const record = await prisma.userQuota.findUnique({ where: { userId } });
        if (record && record.periodEnd < new Date()) {
          await prisma.userQuota.update({
            where: { userId },
            data: {
              tokensUsed: 0,
              creditsUsed: 0,
              periodStart: new Date(),
              periodEnd: new Date(Date.now() + 30 * 86_400_000), // +30 days (monthly)
            },
          });
        }
      },
    },
  });

  // ── Protected Routes (auth required) ──
  app.addHook('preHandler', async (request, reply) => {
    // Skip auth for health, auth routes, and PyPI proxy
    const publicPaths = ['/api/v1/health', '/api/auth/'];
    const isPublic = publicPaths.some((p) => request.url.startsWith(p));

    if (!isPublic) {
      await authMiddleware(request, reply);
    }
  });

  // ── Rate limiter (AI routes only) ──
  const rateLimiter = createRateLimiter({ quotaService });
  const usageRecorder = createUsageRecorder({ quotaService });

  app.addHook('preHandler', async (request, reply) => {
    if (request.url.startsWith('/api/v1/ai/')) {
      await rateLimiter(request, reply);
    }
  });

  app.addHook('onResponse', async (request) => {
    if (request.url.startsWith('/api/v1/ai/')) {
      await usageRecorder(request);
    }
  });

  // ── Register routes ──
  registerPypiRoutes(app);
  registerCodeGenRoutes(app);
  registerQuotaRoutes(app, quotaService);
  registerExecutionRoutes(app);

  // TODO: registerApiKeyRoutes(app, prisma) — Week 17
  // TODO: registerFileRoutes(app, fileService) — Week 18

  // Stub AI service (Phase 1B — replaced when real AI is wired)
  const stubAiService = {
    generateBlock(params: unknown) {
      return Promise.resolve({ stub: true, params });
    },
    validateConnection(params: unknown) {
      return Promise.resolve({ stub: true, params });
    },
  };
  registerAiRoutes(app, { aiService: stubAiService });

  await app.listen({ port: PORT, host: '0.0.0.0' });
}

start().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
```

**Acceptance Criteria (Task 16.8):**

- [ ] In-memory quota Map REMOVED — Prisma client wired
- [ ] Better Auth instance created and auth routes registered
- [ ] Auth middleware applied to all routes except health and `/api/auth/*`
- [ ] CORS configured with `credentials: true` for cookie-based auth
- [ ] Global error handler registered
- [ ] Server starts and responds to health check
- [ ] `pnpm build` green for api package

---

### Task 16.9: Frontend — Better Auth React Client

**File:** `apps/web/src/lib/auth-client.ts` — NEW

```typescript
// apps/web/src/lib/auth-client.ts
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3001',
});
```

**Acceptance Criteria:**

- [ ] `authClient` exported with correct baseURL
- [ ] Browser-safe import from `better-auth/react`

---

### Task 16.10: Frontend — Auth Store

**File:** `apps/web/src/stores/auth-store.ts` — NEW

```typescript
// apps/web/src/stores/auth-store.ts
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { FlowCodeUser } from '@flowcode/types';

// ============================================================
//  State Interface
// ============================================================

interface AuthStoreState {
  readonly user: FlowCodeUser | null;
  readonly isAuthenticated: boolean;
  readonly isLoading: boolean;
}

interface AuthStoreActions {
  readonly setUser: (user: FlowCodeUser | null) => void;
  readonly setLoading: (loading: boolean) => void;
  readonly logout: () => void;
}

type AuthStore = AuthStoreState & AuthStoreActions;

// ============================================================
//  Store
// ============================================================

export const useAuthStore = create<AuthStore>()(
  immer((set) => ({
    // State
    user: null,
    isAuthenticated: false,
    isLoading: true,

    // Actions
    setUser: (user) =>
      set((state) => {
        state.user = user;
        state.isAuthenticated = user !== null;
        state.isLoading = false;
      }),

    setLoading: (loading) =>
      set((state) => {
        state.isLoading = loading;
      }),

    logout: () =>
      set((state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.isLoading = false;
      }),
  })),
);
```

**Tests:** `apps/web/src/stores/auth-store.test.ts` — 8+ tests

**Acceptance Criteria (Task 16.10):**

- [ ] `useAuthStore` exported with `user`, `isAuthenticated`, `isLoading`
- [ ] `setUser` updates auth state and `isAuthenticated` flag
- [ ] `logout` clears user and sets `isAuthenticated` to false
- [ ] Uses Zustand + immer middleware
- [ ] 8+ tests passing

---

### Task 16.11: Frontend — Login Page

**File:** `apps/web/src/components/auth/LoginPage.tsx` — NEW

```typescript
// apps/web/src/components/auth/LoginPage.tsx
import { useCallback, useState } from 'react';

import { authClient } from '../../lib/auth-client';

// ============================================================
//  Props
// ============================================================

interface LoginPageProps {
  readonly onLoginSuccess?: () => void;
}

// ============================================================
//  Component
// ============================================================

export const LoginPage = ({ onLoginSuccess }: LoginPageProps) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGitHubLogin = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await authClient.signIn.social({ provider: 'github' });
      onLoginSuccess?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'GitHub login failed');
    } finally {
      setIsLoading(false);
    }
  }, [onLoginSuccess]);

  const handleGoogleLogin = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await authClient.signIn.social({ provider: 'google' });
      onLoginSuccess?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google login failed');
    } finally {
      setIsLoading(false);
    }
  }, [onLoginSuccess]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="w-full max-w-md space-y-8 rounded-xl bg-surface p-8 shadow-lg">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-primary">FlowCode</h1>
          <p className="mt-2 text-sm text-secondary">
            AI-Powered Visual Pipeline Builder
          </p>
        </div>

        {error && (
          <div className="rounded-md bg-error/10 p-3 text-sm text-error">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <button
            type="button"
            onClick={handleGitHubLogin}
            disabled={isLoading}
            className="flex w-full items-center justify-center gap-3 rounded-lg bg-surface-elevated px-4 py-3 text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
          >
            {/* GitHub icon */}
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
            </svg>
            Continue with GitHub
          </button>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isLoading}
            className="flex w-full items-center justify-center gap-3 rounded-lg bg-surface-elevated px-4 py-3 text-primary transition-colors hover:bg-surface-hover disabled:opacity-50"
          >
            {/* Google icon */}
            <svg className="h-5 w-5" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            Continue with Google
          </button>
        </div>

        <p className="text-center text-xs text-muted">
          By signing in, you agree to the Terms of Service and Privacy Policy.
        </p>
      </div>
    </div>
  );
};
```

**Acceptance Criteria (Task 16.11):**

- [ ] Login page renders with GitHub and Google OAuth buttons
- [ ] Loading state disables buttons during auth flow
- [ ] Error messages displayed on authentication failure
- [ ] Semantic Tailwind tokens used (no raw colors)
- [ ] Clean, minimal design matching dark theme
- [ ] 6+ component tests (renders, button clicks, error display, loading state)

---

### Task 16.12: Frontend — Auth Guard & Routing

**File:** `apps/web/src/components/auth/AuthGuard.tsx` — NEW

```typescript
// apps/web/src/components/auth/AuthGuard.tsx
import { useEffect } from 'react';

import { authClient } from '../../lib/auth-client';
import { useAuthStore } from '../../stores/auth-store';

interface AuthGuardProps {
  readonly children: React.ReactNode;
  readonly fallback: React.ReactNode;
}

export const AuthGuard = ({ children, fallback }: AuthGuardProps) => {
  const { isAuthenticated, isLoading, setUser, setLoading } = useAuthStore();

  useEffect(() => {
    const checkSession = async () => {
      setLoading(true);
      try {
        const { data: session } = await authClient.getSession();
        if (session?.user) {
          setUser({
            id: session.user.id,
            email: session.user.email,
            name: session.user.name ?? null,
            avatarUrl: session.user.image ?? null,
            tier: (session.user as Record<string, unknown>).tier as string ?? 'free',
            role: (session.user as Record<string, unknown>).role as string ?? 'user',
            createdAt: session.user.createdAt?.toString() ?? new Date().toISOString(),
            updatedAt: session.user.updatedAt?.toString() ?? new Date().toISOString(),
          });
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      }
    };

    void checkSession();
  }, [setUser, setLoading]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-secondary">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};
```

**File:** Update `apps/web/src/App.tsx` to use `AuthGuard`:

```typescript
// In App.tsx, wrap the main canvas with AuthGuard
// <AuthGuard fallback={<LoginPage />}>
//   <ReactFlowProvider> ... </ReactFlowProvider>
// </AuthGuard>
```

**Acceptance Criteria (Task 16.12):**

- [ ] `AuthGuard` checks session on mount
- [ ] Unauthenticated users see the login page (fallback)
- [ ] Authenticated users see the canvas (children)
- [ ] Loading state shown during session check
- [ ] `App.tsx` updated to wrap canvas with `AuthGuard`

---

### Task 16.13: Frontend — User Settings Page

**File:** `apps/web/src/components/settings/SettingsPage.tsx` — NEW

Build a settings page with sections:

1. **Profile** — avatar, name, email (read-only from OAuth), current tier
2. **Usage** — credits used/remaining, storage used/limit, tier upgrade prompt
3. **Logout** button

The API Keys section and file storage section are added in Weeks 17 and 18.

**Acceptance Criteria (Task 16.13):**

- [ ] Settings page shows user profile info from `useAuthStore`
- [ ] Displays current tier and usage stats from `useQuotaStore`
- [ ] Logout button calls `authClient.signOut()` and redirects to login
- [ ] Clean layout with semantic design tokens
- [ ] 4+ component tests

---

### Task 16.14: Week 16 Gate Check

```bash
pnpm build && pnpm lint && pnpm test
```

**Week 16 Gate Check Criteria:**

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 610+ tests passing (555 Phase 1C + 55+ Week 16)
- [ ] `pnpm lint` — 0 errors
- [ ] Better Auth instance configured with GitHub + Google OAuth
- [ ] Auth middleware validates sessions and attaches user to request
- [ ] Global error handler maps all FlowCode errors to HTTP status codes
- [ ] Rate limiter reads from `request.user` instead of headers
- [ ] Login page with OAuth buttons
- [ ] Auth guard protects canvas
- [ ] Settings page with profile and logout
- [ ] `middleware/auth.ts` is no longer an empty file
- [ ] `middleware/error-handler.ts` is no longer an empty file

---

## 3. Week 17: BYOK & Quota Enforcement

**Goal:** Implement Bring Your Own Key (BYOK), upgrade the quota model to request-based credits, and set up BullMQ for AI request queuing. After this week, power users can use their own API keys (bypassing quotas), and AI requests are properly queued with priority.

**Pipeline Tasks:** 77 (UserApiKey model), 78 (API Keys page), 79 (BYOK routing), 80 (credit-based quota), 81 (QuotaBar upgrade), 82 (BullMQ setup), 83 (queue worker)

---

### Task 17.1: Encryption Utility — BYOK Key Storage

**File:** `apps/api/src/services/encryption-service.ts` — NEW

**What to implement:**

```typescript
// apps/api/src/services/encryption-service.ts
// AES-256-GCM encryption for BYOK API keys

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16; // 128-bit IV
const AUTH_TAG_LENGTH = 16; // 128-bit auth tag

/**
 * Returns the encryption key from environment.
 * Must be a 32-byte hex string (64 hex chars).
 */
const getEncryptionKey = (): Buffer => {
  const keyHex = process.env.FLOWCODE_ENCRYPTION_KEY;
  if (!keyHex || keyHex.length !== 64) {
    throw new Error('FLOWCODE_ENCRYPTION_KEY must be a 64-char hex string (32 bytes)');
  }
  return Buffer.from(keyHex, 'hex');
};

/**
 * Encrypts a plaintext API key using AES-256-GCM.
 *
 * @param plaintext - The API key to encrypt
 * @returns Object with encrypted data, IV, and auth tag (all hex)
 */
export const encryptApiKey = (
  plaintext: string,
): {
  encrypted: string;
  iv: string;
  authTag: string;
} => {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return {
    encrypted,
    iv: iv.toString('hex'),
    authTag,
  };
};

/**
 * Decrypts an AES-256-GCM encrypted API key.
 *
 * @param encrypted - Hex-encoded ciphertext
 * @param iv - Hex-encoded initialization vector
 * @param authTag - Hex-encoded authentication tag
 * @returns The original plaintext API key
 */
export const decryptApiKey = (encrypted: string, iv: string, authTag: string): string => {
  const key = getEncryptionKey();
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'hex'), {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(Buffer.from(authTag, 'hex'));

  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
};

/**
 * Extracts the last 4 characters of an API key for display.
 * @param apiKey - The full API key
 * @returns Hint string like "...xK7q"
 */
export const getKeyHint = (apiKey: string): string => {
  if (apiKey.length < 4) return '...';
  return `...${apiKey.slice(-4)}`;
};
```

**Tests:** `apps/api/src/services/encryption-service.test.ts` — 8+ tests

Test: encrypt → decrypt round-trip, different keys produce different ciphertext, wrong key fails decryption, wrong auth tag fails, key hint extraction, missing env var throws.

**Acceptance Criteria (Task 17.1):**

- [ ] `encryptApiKey(plaintext)` returns `{ encrypted, iv, authTag }` in hex
- [ ] `decryptApiKey(encrypted, iv, authTag)` returns original plaintext
- [ ] Round-trip: `decrypt(encrypt(key)) === key`
- [ ] Wrong auth tag → throws error
- [ ] Missing encryption key env var → throws descriptive error
- [ ] `getKeyHint('sk-abc123xK7q')` → `'...xK7q'`
- [ ] 8+ tests passing

---

### Task 17.2: API Key Routes — CRUD for BYOK

**File:** `apps/api/src/routes/api-keys.ts` — NEW

**What to implement:**

Three routes for managing user API keys:

```typescript
// POST   /api/v1/user/api-keys     — Add a new API key
// GET    /api/v1/user/api-keys     — List user's API keys (hints only)
// DELETE /api/v1/user/api-keys/:id — Delete an API key
```

For each route:

- `POST`: Validate key with Zod schema, encrypt with AES-256-GCM, store in `UserApiKey` table
- `GET`: Return list with `id`, `provider`, `keyHint`, `createdAt` — NEVER return the actual key
- `DELETE`: Find by ID, verify ownership (userId matches session user), delete

Key validation on save: make a minimal API call to the provider to verify the key works. For Claude: call the `/v1/messages` endpoint with a tiny prompt. If it returns a valid response or a non-401 error, the key is valid. On 401, reject with "Invalid API key."

**Tests:** `apps/api/src/routes/api-keys.test.ts` — 8+ tests

**Acceptance Criteria (Task 17.2):**

- [ ] Add new key: validates, encrypts, stores, returns hint
- [ ] List keys: returns only `id`, `provider`, `keyHint`, `createdAt`
- [ ] Delete key: verifies ownership, deletes
- [ ] One key per provider per user (`@@unique([userId, provider])`)
- [ ] Adding duplicate provider replaces existing key
- [ ] Key validation: invalid key → error response
- [ ] 8+ tests passing

---

### Task 17.3: BYOK Routing in AI Middleware

**File:** `apps/api/src/middleware/rate-limiter.ts` — MODIFY

**What to add:**

Before checking quota in `createRateLimiter`, check if the user has a BYOK key:

```typescript
// In createRateLimiter, add this before quota check:
const byokKey = await checkByokKey(request.user?.id, getRequestedProvider(request));
if (byokKey) {
  // Attach decrypted key to request for AI service to use
  (request as Record<string, unknown>).byokApiKey = byokKey;
  return; // Skip quota check — user pays their own provider
}
```

Create a helper that queries `UserApiKey` for the matching provider and decrypts:

```typescript
const checkByokKey = async (
  userId: string | undefined,
  provider: string | undefined,
): Promise<string | null> => {
  if (!userId || !provider) return null;
  // Look up UserApiKey and decrypt
  // Return decrypted key or null
};
```

**Acceptance Criteria (Task 17.3):**

- [ ] BYOK key found → quota check skipped, decrypted key attached to request
- [ ] BYOK key not found → normal quota check proceeds
- [ ] Provider determined from request body or route
- [ ] Decrypted key available to downstream AI service handler

---

### Task 17.4: Credit-Based Quota Model

**File:** `packages/types/src/api/quota.ts` — MODIFY

**What to add:**

```typescript
// ============================================================
//  Credit Categories (NEW — Phase 2A)
// ============================================================

export const CREDIT_CATEGORY = {
  LIGHT: 'light', // 1 credit: block generation, validation, simple suggestions
  STANDARD: 'standard', // 3 credits: NL pipeline, code generation, health analysis
  HEAVY: 'heavy', // 10 credits: full multi-step agent operations
} as const;

export type CreditCategory = (typeof CREDIT_CATEGORY)[keyof typeof CREDIT_CATEGORY];

export const CREDIT_WEIGHTS: Readonly<Record<CreditCategory, number>> = {
  light: 1,
  standard: 3,
  heavy: 10,
} as const;

// ============================================================
//  Monthly Credit Limits Per Tier
// ============================================================

export const MONTHLY_CREDIT_LIMITS: Readonly<Record<string, number>> = {
  free: 50,
  pro: 500,
  team: 500, // per user
  'self-hosted': Infinity,
} as const;
```

**File:** `apps/api/src/services/quota-service.ts` — MODIFY

Update `TIER_LIMITS` to use monthly credits instead of daily tokens. Add `checkCredits` and `recordCredits` methods alongside existing token methods (backward-compatible).

**Acceptance Criteria (Task 17.4):**

- [ ] `CREDIT_CATEGORY` const with Light/Standard/Heavy
- [ ] `CREDIT_WEIGHTS`: light=1, standard=3, heavy=10
- [ ] `MONTHLY_CREDIT_LIMITS`: free=50, pro=500, team=500, self-hosted=Infinity
- [ ] Quota service has `checkCredits(userId, category)` method
- [ ] Quota service has `recordCredits(userId, category)` method
- [ ] Existing token-based methods still work (backward compatible)

---

### Task 17.5: QuotaBar Upgrade — Credit Display

**File:** `apps/web/src/components/layout/QuotaBar.tsx` — MODIFY

Update the QuotaBar to show credits instead of tokens:

```
37 / 50 credits used (Free) [===---] Upgrade →
```

Also update `apps/web/src/stores/quota-store.ts` to track `creditsUsed` and `creditsLimit` alongside tokens.

**Acceptance Criteria (Task 17.5):**

- [ ] QuotaBar displays `creditsUsed / creditsLimit credits used (Tier)`
- [ ] Progress bar reflects credit usage
- [ ] Upgrade link shown when >80% used
- [ ] Quota store updated with credit fields
- [ ] Existing quota bar tests updated

---

### Task 17.6: BullMQ Queue Setup

**File:** `apps/api/src/services/queue-service.ts` — NEW

**What to implement:**

```typescript
// apps/api/src/services/queue-service.ts
// BullMQ AI request queue + worker

import { Queue, Worker } from 'bullmq';
import type { Redis } from 'ioredis';

// ============================================================
//  Queue Configuration
// ============================================================

const QUEUE_NAME = process.env.FLOWCODE_BULLMQ_QUEUE_NAME ?? 'flowcode-ai';

// ============================================================
//  Job Priorities (lower number = higher priority)
// ============================================================

export const JOB_PRIORITY = {
  TEAM: 1,
  PRO: 2,
  FREE: 3,
} as const;

export const getTierPriority = (tier: string): number => {
  if (tier === 'team') return JOB_PRIORITY.TEAM;
  if (tier === 'pro') return JOB_PRIORITY.PRO;
  return JOB_PRIORITY.FREE;
};

// ============================================================
//  Queue Factory
// ============================================================

export interface QueueServiceDeps {
  readonly redis: Redis;
}

export interface AiJobData {
  readonly userId: string;
  readonly tier: string;
  readonly operation: string; // 'generate-block' | 'validate-connection' | etc.
  readonly params: Record<string, unknown>;
  readonly byokApiKey?: string; // Decrypted BYOK key (never persisted to queue storage)
}

export interface AiJobResult {
  readonly success: boolean;
  readonly data?: unknown;
  readonly error?: string;
}

export const createQueueService = (deps: QueueServiceDeps) => {
  const queue = new Queue<AiJobData, AiJobResult>(QUEUE_NAME, {
    connection: deps.redis,
    defaultJobOptions: {
      removeOnComplete: { age: 3600, count: 1000 }, // Keep completed jobs for 1 hour
      removeOnFail: { age: 86400, count: 5000 }, // Keep failed jobs for 1 day
      attempts: 2,
      backoff: { type: 'exponential', delay: 1000 },
    },
  });

  return {
    /**
     * Enqueue an AI request with tier-based priority.
     */
    async enqueue(job: AiJobData): Promise<string> {
      const added = await queue.add(job.operation, job, {
        priority: getTierPriority(job.tier),
      });
      return added.id ?? '';
    },

    /** Get the underlying queue for monitoring. */
    getQueue: () => queue,

    /** Graceful shutdown. */
    async close(): Promise<void> {
      await queue.close();
    },
  };
};

// ============================================================
//  Worker Factory
// ============================================================

export const createQueueWorker = (
  deps: QueueServiceDeps,
  processor: (job: AiJobData) => Promise<AiJobResult>,
) => {
  return new Worker<AiJobData, AiJobResult>(QUEUE_NAME, async (job) => processor(job.data), {
    connection: deps.redis,
    concurrency: 5, // Process up to 5 AI requests concurrently
    limiter: {
      max: 10, // Max 10 jobs per 10 seconds (AI rate limit protection)
      duration: 10_000,
    },
  });
};

export type QueueService = ReturnType<typeof createQueueService>;
```

**Tests:** `apps/api/src/services/queue-service.test.ts` — 6+ tests

Test: enqueue returns job ID, priority ordering (team < pro < free), job data preserved, error handling, concurrent processing.

**Acceptance Criteria (Task 17.6):**

- [ ] `createQueueService` creates a BullMQ queue connected to Redis
- [ ] `enqueue` adds jobs with tier-based priority
- [ ] `createQueueWorker` processes jobs with concurrency limits
- [ ] Rate limiting: max 10 jobs per 10 seconds
- [ ] Graceful shutdown support
- [ ] 6+ tests passing

---

### Task 17.7: API Keys Settings Page (Frontend)

**File:** `apps/web/src/components/settings/ApiKeysSection.tsx` — NEW

Build a UI component for the settings page:

- List existing API keys (provider name, hint, created date)
- "Add Key" form with provider dropdown (Claude, OpenAI, Gemini) and key input
- Delete button per key with confirmation
- "Validating..." loading state on save
- Success/error messages

**Acceptance Criteria (Task 17.7):**

- [ ] Lists user's API keys with provider, hint, and date
- [ ] Add key form with provider selection and key input
- [ ] Key validated on save (loading state shown)
- [ ] Delete with confirmation dialog
- [ ] 4+ component tests

---

### Task 17.8: Week 17 Gate Check

```bash
pnpm build && pnpm lint && pnpm test
```

**Week 17 Gate Check Criteria:**

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 650+ tests passing (610+ Week 16 + 40+ Week 17)
- [ ] `pnpm lint` — 0 errors
- [ ] BYOK: add API key → encrypted → stored → AI uses user's key → quota bypassed
- [ ] Credit-based quota: Light=1, Standard=3, Heavy=10
- [ ] QuotaBar shows credits used/remaining
- [ ] BullMQ queue: AI requests enqueued with priority
- [ ] API Keys settings page: add, view, delete keys

---

## 4. Week 18: Workspace & File System

**Goal:** Give users real file access — upload datasets, browse workspace files, reference files in pipelines, and mount them into the Docker sandbox. After this week, pipelines can work with real data.

**Pipeline Tasks:** 84 (file service), 85 (upload API), 86 (URL references), 87 (file browser), 88 (Docker mounting), 89 (Data Source block), 90 (storage quotas), 91 (file picker)

---

### Task 18.1: S3 File Service

**File:** `apps/api/src/services/file-service.ts` — NEW

**What to implement:**

```typescript
// apps/api/src/services/file-service.ts
// S3-compatible file storage for user workspaces

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { nanoid } from 'nanoid';

import type { StorageUsage, WorkspaceFile } from '@flowcode/types';
import { FileValidationError, StorageQuotaExceededError } from '@flowcode/types';
import { ALLOWED_EXTENSIONS, MAX_UPLOAD_SIZE_BYTES, STORAGE_QUOTA } from '@flowcode/types';

import type { PrismaClient } from '../generated/prisma';

// ============================================================
//  Types
// ============================================================

export interface FileServiceDeps {
  readonly prisma: PrismaClient;
  readonly s3: S3Client;
  readonly bucket: string;
}

export interface FileService {
  readonly upload: (
    userId: string,
    tier: string,
    filename: string,
    mimeType: string,
    data: Buffer,
  ) => Promise<WorkspaceFile>;
  readonly download: (
    userId: string,
    fileId: string,
  ) => Promise<{ data: Buffer; file: WorkspaceFile }>;
  readonly remove: (userId: string, fileId: string) => Promise<void>;
  readonly list: (userId: string) => Promise<readonly WorkspaceFile[]>;
  readonly getStorageUsage: (userId: string, tier: string) => Promise<StorageUsage>;
  readonly getPreview: (
    userId: string,
    fileId: string,
  ) => Promise<{
    content: string;
    totalRows: number | null;
    columns: readonly string[] | null;
    truncated: boolean;
  }>;
}

// ============================================================
//  Factory
// ============================================================

export const createFileService = (deps: FileServiceDeps): FileService => {
  const validateUpload = (filename: string, sizeBytes: number): void => {
    const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext as (typeof ALLOWED_EXTENSIONS)[number])) {
      throw new FileValidationError(
        `File type '${ext}' not allowed. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`,
        { extension: ext },
      );
    }
    if (sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
      throw new FileValidationError(
        `File size ${String(Math.round(sizeBytes / 1024 / 1024))}MB exceeds ${String(MAX_UPLOAD_SIZE_BYTES / 1024 / 1024)}MB limit`,
        { sizeBytes, maxBytes: MAX_UPLOAD_SIZE_BYTES },
      );
    }
  };

  return {
    async upload(userId, tier, filename, mimeType, data) {
      // Validate file
      validateUpload(filename, data.length);

      // Check storage quota
      const usage = await this.getStorageUsage(userId, tier);
      if (usage.bytesUsed + data.length > usage.bytesLimit) {
        throw new StorageQuotaExceededError(usage.bytesUsed + data.length, usage.bytesLimit);
      }

      // Upload to S3
      const fileId = nanoid(10);
      const s3Key = `${userId}/${fileId}/${filename}`;

      await deps.s3.send(
        new PutObjectCommand({
          Bucket: deps.bucket,
          Key: s3Key,
          Body: data,
          ContentType: mimeType,
        }),
      );

      // Record in database
      const record = await deps.prisma.workspaceFile.create({
        data: {
          id: fileId,
          userId,
          filename,
          originalName: filename,
          mimeType,
          sizeBytes: data.length,
          s3Key,
        },
      });

      return {
        id: record.id,
        userId: record.userId,
        filename: record.filename,
        originalName: record.originalName,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes,
        s3Key: record.s3Key,
        createdAt: record.createdAt.toISOString(),
        updatedAt: record.updatedAt.toISOString(),
      };
    },

    async download(userId, fileId) {
      const file = await deps.prisma.workspaceFile.findFirst({
        where: { id: fileId, userId },
      });

      if (!file) {
        throw new FileValidationError('File not found', { fileId });
      }

      const response = await deps.s3.send(
        new GetObjectCommand({
          Bucket: deps.bucket,
          Key: file.s3Key,
        }),
      );

      const chunks: Uint8Array[] = [];
      if (response.Body) {
        for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
          chunks.push(chunk);
        }
      }
      const data = Buffer.concat(chunks);

      return {
        data,
        file: {
          id: file.id,
          userId: file.userId,
          filename: file.filename,
          originalName: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          s3Key: file.s3Key,
          createdAt: file.createdAt.toISOString(),
          updatedAt: file.updatedAt.toISOString(),
        },
      };
    },

    async remove(userId, fileId) {
      const file = await deps.prisma.workspaceFile.findFirst({
        where: { id: fileId, userId },
      });

      if (!file) {
        throw new FileValidationError('File not found', { fileId });
      }

      // Delete from S3
      await deps.s3.send(
        new DeleteObjectCommand({
          Bucket: deps.bucket,
          Key: file.s3Key,
        }),
      );

      // Delete from database
      await deps.prisma.workspaceFile.delete({ where: { id: fileId } });
    },

    async list(userId) {
      const files = await deps.prisma.workspaceFile.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });

      return files.map((f) => ({
        id: f.id,
        userId: f.userId,
        filename: f.filename,
        originalName: f.originalName,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        s3Key: f.s3Key,
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
      }));
    },

    async getStorageUsage(userId, tier) {
      const agg = await deps.prisma.workspaceFile.aggregate({
        where: { userId },
        _sum: { sizeBytes: true },
        _count: true,
      });

      const bytesLimit = STORAGE_QUOTA[tier as keyof typeof STORAGE_QUOTA] ?? STORAGE_QUOTA.free;

      return {
        userId,
        bytesUsed: agg._sum.sizeBytes ?? 0,
        bytesLimit: typeof bytesLimit === 'number' ? bytesLimit : Number(bytesLimit),
        fileCount: agg._count,
      };
    },

    async getPreview(userId, fileId) {
      const { data, file } = await this.download(userId, fileId);
      const text = data.toString('utf8');

      // CSV preview: first 100 rows + column names
      if (file.mimeType === 'text/csv' || file.filename.endsWith('.csv')) {
        const lines = text.split('\n');
        const columns = lines[0]?.split(',').map((c) => c.trim().replace(/^"|"$/g, '')) ?? null;
        const previewLines = lines.slice(0, 101).join('\n');
        return {
          content: previewLines,
          totalRows: lines.length - 1, // minus header
          columns,
          truncated: lines.length > 101,
        };
      }

      // JSON preview: pretty-print first 10KB
      if (file.mimeType === 'application/json' || file.filename.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text) as unknown;
          const pretty = JSON.stringify(parsed, null, 2);
          return {
            content: pretty.slice(0, 10_240),
            totalRows: Array.isArray(parsed) ? parsed.length : null,
            columns: null,
            truncated: pretty.length > 10_240,
          };
        } catch {
          return {
            content: text.slice(0, 10_240),
            totalRows: null,
            columns: null,
            truncated: true,
          };
        }
      }

      // Text fallback
      return {
        content: text.slice(0, 10_240),
        totalRows: null,
        columns: null,
        truncated: text.length > 10_240,
      };
    },
  };
};
```

**Tests:** `apps/api/src/services/file-service.test.ts` — 10+ tests

**Acceptance Criteria (Task 18.1):**

- [ ] Upload: validates extension + size, checks storage quota, uploads to S3, records in DB
- [ ] Download: validates ownership, fetches from S3
- [ ] Delete: validates ownership, removes from S3 + DB
- [ ] List: returns user's files sorted by creation date
- [ ] Storage usage: aggregates bytes from DB
- [ ] CSV preview: parses headers, first 100 rows
- [ ] JSON preview: pretty-prints first 10KB
- [ ] Extension whitelist enforced
- [ ] 50MB size limit enforced
- [ ] Storage quota enforced per tier
- [ ] 10+ tests passing

---

### Task 18.2: File Upload Routes

**File:** `apps/api/src/routes/files.ts` — NEW

**What to implement:**

```typescript
// Routes:
// GET    /api/v1/files            — List workspace files
// POST   /api/v1/files/upload     — Upload (multipart)
// GET    /api/v1/files/:id        — Download
// DELETE /api/v1/files/:id        — Delete
// GET    /api/v1/files/:id/preview — Preview CSV/JSON

// Uses @fastify/multipart for file upload handling
```

For the upload route, register `@fastify/multipart` on the app, then:

```typescript
app.post('/api/v1/files/upload', async (request, reply) => {
  const data = await request.file();
  if (!data) {
    return reply
      .status(400)
      .send({ success: false, error: { code: 'NO_FILE', message: 'No file provided' } });
  }

  const buffer = await data.toBuffer();
  const file = await fileService.upload(
    request.user!.id,
    request.user!.tier,
    data.filename,
    data.mimetype,
    buffer,
  );

  return reply.status(201).send({ success: true, data: file });
});
```

**Tests:** `apps/api/src/routes/files.test.ts` — 10+ tests

**Acceptance Criteria (Task 18.2):**

- [ ] Upload: multipart file accepted, stored, returns file metadata
- [ ] Download: returns file content with correct content-type
- [ ] Delete: removes file, returns 200
- [ ] List: returns array of user's files
- [ ] Preview: returns CSV/JSON preview
- [ ] All routes require authentication (401 without session)
- [ ] File not found → 404
- [ ] Storage quota exceeded → 413
- [ ] Invalid file type → 400
- [ ] 10+ tests passing

---

### Task 18.3: Docker Sandbox File Mounting

**File:** `apps/api/src/services/execution-service.ts` — MODIFY

**What to change:**

When creating a Docker container for execution, mount the user's workspace files:

1. Before execution, download all files referenced in the pipeline from S3 to a temp directory
2. Mount that temp dir into the container at `/workspace/data/` (read-only)
3. The generated `pipeline.py` can access files via `/workspace/data/filename.csv`
4. After execution completes, clean up the temp directory

```typescript
// In execution service, before container creation:
// 1. Scan pipeline for Data Source blocks
// 2. Download referenced files from S3 to temp dir
// 3. Add bind mount to Docker config:
//    Binds: [`${tempDataDir}:/workspace/data:ro`]
```

**Acceptance Criteria (Task 18.3):**

- [ ] Pipeline files downloaded from S3 to temp dir before execution
- [ ] Container mounts `/workspace/data/` with user files (read-only)
- [ ] Pipeline code can `pd.read_csv('/workspace/data/myfile.csv')`
- [ ] Temp dir cleaned up after execution completes
- [ ] No file access beyond the user's own workspace files

---

### Task 18.4: Data Source Block Type

**File:** `apps/web/src/data/module-index.ts` — MODIFY (add entry)
**File:** `apps/web/src/components/canvas/DataSourceNode.tsx` — NEW (optional)

Add a special "Data Source" module to the static module index:

```typescript
{
  moduleName: 'flowcode.data_source',
  displayName: 'Data Source',
  category: 'data',
  description: 'Load a file from your workspace or URL reference',
  ports: [
    { name: 'file_path', direction: 'input', dataType: 'string', description: 'Path to workspace file' },
    { name: 'data', direction: 'output', dataType: 'dataframe', description: 'Loaded data' },
  ],
  parameters: [
    { name: 'source_type', type: 'select', options: ['workspace', 'url'], default: 'workspace' },
    { name: 'file', type: 'file_picker', description: 'Select workspace file' },
    { name: 'url', type: 'string', description: 'URL to download from' },
    { name: 'format', type: 'select', options: ['csv', 'json', 'parquet', 'xlsx'], default: 'csv' },
  ],
}
```

The transpiler generates code like:

```python
import pandas as pd
df_data_source_1 = pd.read_csv('/workspace/data/sales_data.csv')
```

**Acceptance Criteria (Task 18.4):**

- [ ] Data Source appears in module search
- [ ] Can be placed on canvas with file_path input and data output
- [ ] Parameters include source type, file picker, URL, format
- [ ] Transpiler generates correct Python for file loading

---

### Task 18.5: File Browser Panel (Frontend)

**File:** `apps/web/src/components/workspace/FileBrowser.tsx` — NEW

Build a file browser panel for the left sidebar:

- Tree view of user's workspace files
- Upload button (triggers react-dropzone)
- File info on hover (size, type, date)
- Delete button per file with confirmation
- Click file → preview (CSV/JSON shows first 100 rows)
- Drag file → canvas creates Data Source block wired to the file

**Acceptance Criteria (Task 18.5):**

- [ ] File browser shows user's files in a list/tree
- [ ] Upload via drag-and-drop (react-dropzone) or button
- [ ] Upload progress indicator
- [ ] File preview on click
- [ ] Delete with confirmation
- [ ] Storage usage indicator
- [ ] 6+ component tests

---

### Task 18.6: File Picker in Block Parameters

**File:** `apps/web/src/components/canvas/FilePicker.tsx` — NEW

When a block parameter has `type: 'file_picker'`, render a dropdown that lists the user's workspace files instead of a plain text input.

```typescript
// FilePicker: dropdown showing workspace files
// Fetches files from /api/v1/files
// On select: sets parameter value to the workspace path
```

**Acceptance Criteria (Task 18.6):**

- [ ] File picker renders as dropdown in parameter editor
- [ ] Lists workspace files with name and size
- [ ] Selection sets parameter value
- [ ] Refreshes when files change

---

### Task 18.7: Workspace Store (Frontend)

**File:** `apps/web/src/stores/workspace-store.ts` — NEW

```typescript
// apps/web/src/stores/workspace-store.ts
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

import type { StorageUsage, WorkspaceFile } from '@flowcode/types';

interface WorkspaceStoreState {
  readonly files: readonly WorkspaceFile[];
  readonly storageUsage: StorageUsage | null;
  readonly isLoading: boolean;
  readonly uploadProgress: number | null;
}

interface WorkspaceStoreActions {
  readonly setFiles: (files: readonly WorkspaceFile[]) => void;
  readonly addFile: (file: WorkspaceFile) => void;
  readonly removeFile: (fileId: string) => void;
  readonly setStorageUsage: (usage: StorageUsage) => void;
  readonly setLoading: (loading: boolean) => void;
  readonly setUploadProgress: (progress: number | null) => void;
}

type WorkspaceStore = WorkspaceStoreState & WorkspaceStoreActions;

export const useWorkspaceStore = create<WorkspaceStore>()(
  immer((set) => ({
    files: [],
    storageUsage: null,
    isLoading: false,
    uploadProgress: null,

    setFiles: (files) =>
      set((state) => {
        state.files = files;
      }),

    addFile: (file) =>
      set((state) => {
        state.files = [file, ...state.files];
      }),

    removeFile: (fileId) =>
      set((state) => {
        state.files = state.files.filter((f) => f.id !== fileId);
      }),

    setStorageUsage: (usage) =>
      set((state) => {
        state.storageUsage = usage;
      }),

    setLoading: (loading) =>
      set((state) => {
        state.isLoading = loading;
      }),

    setUploadProgress: (progress) =>
      set((state) => {
        state.uploadProgress = progress;
      }),
  })),
);
```

**Tests:** `apps/web/src/stores/workspace-store.test.ts` — 6+ tests

**Acceptance Criteria (Task 18.7):**

- [ ] `useWorkspaceStore` tracks files, storage usage, loading, upload progress
- [ ] `addFile` prepends to list
- [ ] `removeFile` filters by ID
- [ ] Uses Zustand + immer middleware
- [ ] 6+ tests passing

---

### Task 18.8: Week 18 Gate Check & Final Polish

```bash
pnpm build && pnpm lint && pnpm test
```

**Week 18 Gate Check Criteria:**

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 670+ tests passing (650+ Week 17 + 20+ Week 18)
- [ ] `pnpm lint` — 0 errors
- [ ] Upload CSV → see in file browser → select in Data Source block → run pipeline → works
- [ ] Storage quota enforced per tier
- [ ] File preview shows CSV headers and first rows
- [ ] Docker sandbox mounts workspace files
- [ ] Data Source block generates correct Python code

---

## 5. Phase 2A Deliverables Checklist

| #   | Deliverable                                                        | Status |
| --- | ------------------------------------------------------------------ | ------ |
| D1  | `@flowcode/types` — auth types + Zod schemas                       | [ ]    |
| D2  | `@flowcode/types` — file/workspace types + Zod schemas             | [ ]    |
| D3  | `@flowcode/types` — 4 new error classes                            | [ ]    |
| D4  | `@flowcode/types` — config extension (env vars)                    | [ ]    |
| D5  | Prisma User model with relations + Better Auth tables              | [ ]    |
| D6  | Better Auth Fastify integration (auth routes + session management) | [ ]    |
| D7  | Auth middleware (replaces empty placeholder)                       | [ ]    |
| D8  | Global error handler (replaces empty placeholder)                  | [ ]    |
| D9  | Rate limiter uses real user identity from session                  | [ ]    |
| D10 | Server entry point rewritten with Prisma + auth + error handler    | [ ]    |
| D11 | Login page with GitHub + Google OAuth                              | [ ]    |
| D12 | Auth guard + routing (canvas protected, login public)              | [ ]    |
| D13 | Auth store (Zustand, user/session state)                           | [ ]    |
| D14 | User settings page (profile, usage, logout)                        | [ ]    |
| D15 | Encryption service (AES-256-GCM for BYOK)                          | [ ]    |
| D16 | API key routes (CRUD for BYOK keys)                                | [ ]    |
| D17 | BYOK routing (own key → bypass quota)                              | [ ]    |
| D18 | Credit-based quota model (Light/Standard/Heavy)                    | [ ]    |
| D19 | QuotaBar upgrade (credits display)                                 | [ ]    |
| D20 | BullMQ queue setup + worker                                        | [ ]    |
| D21 | API Keys settings page                                             | [ ]    |
| D22 | S3 file service (upload/download/delete/preview)                   | [ ]    |
| D23 | File upload routes (@fastify/multipart)                            | [ ]    |
| D24 | Docker sandbox file mounting                                       | [ ]    |
| D25 | Data Source block type                                             | [ ]    |
| D26 | File browser panel                                                 | [ ]    |
| D27 | File picker in block parameters                                    | [ ]    |
| D28 | Workspace store (Zustand)                                          | [ ]    |
| D29 | Per-user storage quotas enforced                                   | [ ]    |
| D30 | 115+ new tests (670+ cumulative)                                   | [ ]    |

---

## 6. Phase 2A Success Metrics

| #   | Criterion                                                        | Met? |
| --- | ---------------------------------------------------------------- | ---- |
| S1  | Sign in with GitHub OAuth, redirected to canvas                  | [ ]  |
| S2  | Sign in with Google OAuth, same flow                             | [ ]  |
| S3  | Unauthenticated API requests to protected routes → 401           | [ ]  |
| S4  | Rate limiter uses `request.user.id` (not `x-user-id` header)     | [ ]  |
| S5  | BYOK: add Claude key → AI calls bypass quota → use own key       | [ ]  |
| S6  | Quota displays credits (not tokens) in QuotaBar                  | [ ]  |
| S7  | BullMQ queue processes AI requests with priority                 | [ ]  |
| S8  | Upload CSV → visible in file browser                             | [ ]  |
| S9  | Data Source block → file picker → select file → Run → loads data | [ ]  |
| S10 | Docker sandbox mounts `/workspace/data/` with user files         | [ ]  |
| S11 | Storage quota enforced: 100MB free, 1GB pro, 10GB team           | [ ]  |
| S12 | Sign out → sign in on different device → same files and projects | [ ]  |
| S13 | 115+ new tests passing (670+ cumulative)                         | [ ]  |
| S14 | `pnpm build && pnpm lint && pnpm test` green                     | [ ]  |

---

## 7. What Happens After Phase 2A

### Phase 2B: Agentic NL Pipeline Builder (Weeks 19–21)

Phase 2B is the "magic" phase — type a sentence, get a full pipeline. Now backed by real auth and quota enforcement from Phase 2A.

**What Phase 2A delivers to Phase 2B:**

- **Real user identity** → NL builder costs tracked per user, no more `'anonymous'`
- **BYOK** → power users can use their own keys for unlimited NL building
- **BullMQ queue** → NL builder requests queued with proper priority
- **Workspace files** → NL builder can reference user's data ("load my sales data")
- **Data Source block** → NL builder wires uploaded files into pipelines
- **Credit categories** → NL operations mapped to Standard (3 credits) or Heavy (10 credits)
- **Auth guard** → rate-limited by real user, preventing abuse

> **After Phase 1C, you have a product.**
> **After Phase 2A, you have an authenticated product with real data.**
> **After Phase 2B, you have a product that feels like magic.**
> **After Phase 3, you have a platform.**
