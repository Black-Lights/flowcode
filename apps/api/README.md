# apps/api

Fastify backend for FlowCode.

## Endpoints

- `GET /api/v1/health` — Health check
- `GET/POST /api/v1/projects` — Project management (Phase 1A)
- `GET/PUT /api/v1/projects/:id/graph` — Graph CRUD (Phase 1A)
- `POST /api/v1/execute` — Pipeline execution (Phase 1C)
- `POST /api/v1/ai/*` — AI operations (Phase 1B)
- `GET /api/v1/quota` — Quota status (Phase 1B)

## Development

```bash
pnpm dev    # starts with tsx watch
```
