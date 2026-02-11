# FlowCode — Phase 2A: Authentication, Workspace & File System — Progress

**Branch:** `feat/phase-2a-auth-workspace`
**Started:** _not started_
**Completed:** _in progress_

---

## Overall Status

| Metric             | Value  |
| ------------------ | ------ |
| Tasks Completed    | 0 / 23 |
| Tests Added        | 0      |
| Cumulative Tests   | 555    |
| Build Status       | —      |
| Lint Status        | —      |
| Gate Checks Passed | 0 / 3  |

---

## Week 16: Authentication & User System

| Task  | Description                    | Guide Section | Status      | Date |
| ----- | ------------------------------ | ------------- | ----------- | ---- |
| 16.1  | Auth types & error classes     | §2 Task 16.1  | not started |      |
| 16.2  | Prisma schema — User model     | §2 Task 16.2  | not started |      |
| 16.3  | Better Auth server-side config | §2 Task 16.3  | not started |      |
| 16.4  | Auth middleware                | §2 Task 16.4  | not started |      |
| 16.5  | Global error handler           | §2 Task 16.5  | not started |      |
| 16.6  | Auth route handler             | §2 Task 16.6  | not started |      |
| 16.7  | Update rate limiter            | §2 Task 16.7  | not started |      |
| 16.8  | Update server entry point      | §2 Task 16.8  | not started |      |
| 16.9  | Better Auth React client       | §2 Task 16.9  | not started |      |
| 16.10 | Auth store (Zustand)           | §2 Task 16.10 | not started |      |
| 16.11 | Login page                     | §2 Task 16.11 | not started |      |
| 16.12 | Auth guard & routing           | §2 Task 16.12 | not started |      |
| 16.13 | User settings page             | §2 Task 16.13 | not started |      |
| 16.14 | Week 16 gate check             | §2 Task 16.14 | not started |      |

### Week 16 Gate Check

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 610+ tests passing
- [ ] `pnpm lint` — 0 errors
- [ ] Better Auth instance configured with GitHub + Google OAuth
- [ ] Auth middleware validates sessions and attaches user to request
- [ ] Global error handler maps all FlowCode errors to HTTP status codes
- [ ] Rate limiter reads from `request.user` instead of headers
- [ ] Login page with OAuth buttons
- [ ] Auth guard protects canvas
- [ ] Settings page with profile and logout
- [ ] `middleware/auth.ts` is no longer empty
- [ ] `middleware/error-handler.ts` is no longer empty

---

## Week 17: BYOK & Quota Enforcement

| Task | Description                        | Guide Section | Status      | Date |
| ---- | ---------------------------------- | ------------- | ----------- | ---- |
| 17.1 | Encryption utility (AES-256-GCM)   | §3 Task 17.1  | not started |      |
| 17.2 | API key routes (CRUD)              | §3 Task 17.2  | not started |      |
| 17.3 | BYOK routing in AI middleware      | §3 Task 17.3  | not started |      |
| 17.4 | Credit-based quota model           | §3 Task 17.4  | not started |      |
| 17.5 | QuotaBar upgrade — credits display | §3 Task 17.5  | not started |      |
| 17.6 | BullMQ queue setup                 | §3 Task 17.6  | not started |      |
| 17.7 | API Keys settings page             | §3 Task 17.7  | not started |      |
| 17.8 | Week 17 gate check                 | §3 Task 17.8  | not started |      |

### Week 17 Gate Check

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 650+ tests passing
- [ ] `pnpm lint` — 0 errors
- [ ] BYOK: add API key → encrypted → stored → AI uses user's key → quota bypassed
- [ ] Credit-based quota: Light=1, Standard=3, Heavy=10
- [ ] QuotaBar shows credits used/remaining
- [ ] BullMQ queue: AI requests enqueued with priority
- [ ] API Keys settings page: add, view, delete keys

---

## Week 18: Workspace & File System

| Task | Description                     | Guide Section | Status      | Date |
| ---- | ------------------------------- | ------------- | ----------- | ---- |
| 18.1 | S3 file service                 | §4 Task 18.1  | not started |      |
| 18.2 | File upload routes              | §4 Task 18.2  | not started |      |
| 18.3 | Docker sandbox file mounting    | §4 Task 18.3  | not started |      |
| 18.4 | Data Source block type          | §4 Task 18.4  | not started |      |
| 18.5 | File browser panel              | §4 Task 18.5  | not started |      |
| 18.6 | File picker in block parameters | §4 Task 18.6  | not started |      |
| 18.7 | Workspace store (Zustand)       | §4 Task 18.7  | not started |      |
| 18.8 | Week 18 gate check              | §4 Task 18.8  | not started |      |

### Week 18 Gate Check

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 670+ tests passing
- [ ] `pnpm lint` — 0 errors
- [ ] Upload CSV → see in file browser → select in Data Source block → run pipeline → works
- [ ] Storage quota enforced per tier
- [ ] File preview shows CSV headers and first rows
- [ ] Docker sandbox mounts workspace files
- [ ] Data Source block generates correct Python code

---

## Success Criteria

| #   | Criterion                                                        | Met? |
| --- | ---------------------------------------------------------------- | ---- |
| S1  | Sign in with GitHub OAuth, redirected to canvas                  | [ ]  |
| S2  | Sign in with Google OAuth, same flow                             | [ ]  |
| S3  | Unauthenticated API requests to protected routes → 401           | [ ]  |
| S4  | Rate limiter uses `request.user.id` (not header)                 | [ ]  |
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

## Deliverables Checklist

- [ ] D1 — `@flowcode/types` auth types + Zod schemas
- [ ] D2 — `@flowcode/types` file/workspace types + Zod schemas
- [ ] D3 — `@flowcode/types` 4 new error classes
- [ ] D4 — `@flowcode/types` config extension (env vars)
- [ ] D5 — Prisma User model with relations + Better Auth tables
- [ ] D6 — Better Auth Fastify integration (routes + sessions)
- [ ] D7 — Auth middleware (replaces empty placeholder)
- [ ] D8 — Global error handler (replaces empty placeholder)
- [ ] D9 — Rate limiter uses real user identity
- [ ] D10 — Server entry point rewritten (Prisma + auth + error handler)
- [ ] D11 — Login page with GitHub + Google OAuth
- [ ] D12 — Auth guard + routing
- [ ] D13 — Auth store (Zustand)
- [ ] D14 — User settings page
- [ ] D15 — Encryption service (AES-256-GCM)
- [ ] D16 — API key routes (CRUD)
- [ ] D17 — BYOK routing
- [ ] D18 — Credit-based quota model
- [ ] D19 — QuotaBar upgrade (credits)
- [ ] D20 — BullMQ queue + worker
- [ ] D21 — API Keys settings page
- [ ] D22 — S3 file service
- [ ] D23 — File upload routes
- [ ] D24 — Docker sandbox file mounting
- [ ] D25 — Data Source block type
- [ ] D26 — File browser panel
- [ ] D27 — File picker in block parameters
- [ ] D28 — Workspace store (Zustand)
- [ ] D29 — Per-user storage quotas enforced
- [ ] D30 — 115+ new tests (670+ cumulative)

---

## Notes & Decisions Log

| Date | Decision / Note |
| ---- | --------------- |
|      |                 |
