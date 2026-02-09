---
applyTo: "apps/api/**/*.ts"
---

# Backend API Conventions for FlowCode (V2.1)

## Route Structure
Routes in `apps/api/src/routes/`. Each file = one resource.
- Routes are THIN: validate input → check quota (if AI route) → call service → return result.
- Zero business logic in route handlers. All logic in services.
- Every route uses Zod validation on request body/params/query.

## Service Structure
Services in `apps/api/src/services/`. All business logic lives here.
- Framework-agnostic: no Fastify objects (`request`, `reply`). Plain typed objects in/out.
- Reusable in Tauri desktop app without modification.

## Middleware Stack (Order Matters)
```
Request → auth.ts → rate-limiter.ts → route handler → service → response
```
- `auth.ts`: validates JWT/session, attaches user to context.
- `rate-limiter.ts`: checks per-user AI token quota before AI routes.
- Only AI-related routes (`/api/v1/ai/*`, `/api/v1/generate-block`, etc.) go through quota middleware.

## Quota Service (`apps/api/src/services/quota-service.ts`)
- Tracks tokens consumed per user per billing period in PostgreSQL.
- Cached in Redis for fast reads (cache invalidated on write).
- Methods: `checkQuota(userId)`, `consumeTokens(userId, count)`, `getUsage(userId)`.
- On quota exceeded: throw `QuotaExceededError` with remaining time until reset.
- The response includes: tokens used, tokens remaining, reset timestamp, upgrade URL.

## API Response Format
```typescript
// Success
{ success: true, data: { ... } }

// Error
{ success: false, error: { code: "QUOTA_EXCEEDED", message: "...", details: { ... } } }

// Error codes: VALIDATION_ERROR, QUOTA_EXCEEDED, AI_SERVICE_ERROR,
//              EXECUTION_ERROR, NOT_FOUND, UNAUTHORIZED
```

## URL Patterns
- `GET /api/v1/{resource}` — list
- `GET /api/v1/{resource}/:id` — get one
- `POST /api/v1/{resource}` — create
- `PATCH /api/v1/{resource}/:id` — update
- `DELETE /api/v1/{resource}/:id` — delete
- `POST /api/v1/ai/generate-block` — AI block generation (quota-checked)
- `POST /api/v1/ai/validate` — AI validation (quota-checked)
- `POST /api/v1/ai/pipeline` — NL to pipeline (quota-checked)
- `GET /api/v1/quota` — user's current quota usage

## Validation
- Zod schemas in `@flowcode/types` (shared frontend/backend).
- Import: `import { CreateProjectSchema } from '@flowcode/types';`

## WebSocket Messages
- Format: `{ type: string, payload: unknown }`
- Types include: `execution:start`, `execution:output`, `execution:error`, `execution:complete`, `agent:step`, `agent:artifact`, `agent:complete`.
- All message types as a union in `@flowcode/types`.

## Error Handling
- Custom errors from `@flowcode/types`: `GraphValidationError`, `AIServiceError`, `ExecutionError`, `QuotaExceededError`.
- Never catch silently. Rethrow, log, or return.
- AI routes: if provider fails, return graceful error with fallback suggestion.
