# New API Route Scaffold

Generate a new FlowCode Fastify API route following all project conventions.

## Inputs
- Resource: `{{resource}}` (e.g., `projects`, `ai/generate-block`)
- Methods: `{{methods}}` (e.g., GET, POST, PATCH, DELETE)
- Is AI route: `{{isAI}}` (yes/no — determines if quota middleware applies)

## Generate These Files

### 1. `apps/api/src/routes/{{resource}}.ts`
- Route is THIN: validate → (quota check if AI route) → service call → respond.
- Zero business logic in route handler.
- Import Zod schema from `@flowcode/types` for request validation.
- If `isAI`: register the `rate-limiter` middleware on this route.

```typescript
import type { FastifyInstance } from 'fastify';
import { {{Resource}}Schema } from '@flowcode/types';
import { {{resource}}Service } from '../services/{{resource}}-service';

export const {{resource}}Routes = async (app: FastifyInstance) => {
  app.post('/api/v1/{{resource}}', {
    preHandler: [app.authenticate, app.rateLimiter], // rateLimiter only for AI routes
  }, async (request, reply) => {
    const body = {{Resource}}Schema.parse(request.body);
    const result = await {{resource}}Service.create(body, request.user.id);
    return reply.send({ success: true, data: result });
  });
};
```

### 2. `apps/api/src/services/{{resource}}-service.ts`
- Framework-agnostic: no Fastify objects. Plain typed inputs/outputs.
- If AI route: call AIProvider through the router, never directly.
- If AI route: report token consumption via `quotaService.consumeTokens()`.

### 3. `apps/api/src/routes/{{resource}}.test.ts`
- Mock services. Use `msw` for integration tests.
- Test success path, validation failure, and (if AI route) quota exceeded.

## Response Format
```typescript
// Success
{ success: true, data: { ... } }

// Error
{ success: false, error: { code: "VALIDATION_ERROR", message: "..." } }
```

## Checklist
- [ ] Route is thin — no logic
- [ ] Zod validation on all inputs
- [ ] Quota middleware on AI routes
- [ ] Service is framework-agnostic
- [ ] Standard response format
- [ ] Tests cover success, validation error, and (if AI) quota exceeded
