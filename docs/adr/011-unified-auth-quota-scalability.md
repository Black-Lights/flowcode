# ADR-011: Unified Authentication, Quota Enforcement & Scalability Architecture

## Status

Accepted

## Context

After completing Phase 1C (555 tests, full code-gen + execution), an architecture audit revealed six critical gaps:

1. **No authentication** — The rate-limiter uses a hardcoded `x-user-id` header fallback to `'anonymous'`. No OAuth, JWT, sessions, or User model in Prisma. Auth was deferred to Phase 3B (Week 22-23), far too late.
2. **No file/workspace system** — Execution mounts only temp-generated code. Users cannot upload datasets, reference files, or manage project assets.
3. **Desktop quota undocumented** — Zero documentation on how desktop users authenticate or how quota is enforced when they call cloud AI from a Tauri app.
4. **BYOK not implemented** — The `self-hosted` tier is defined in Zod schemas with `Infinity` limit, but no key acceptance, storage, or routing code exists.
5. **Scalability unaddressed** — No horizontal scaling, job queues, connection pooling, or capacity planning.
6. **No User model** — Prisma has `userId String` on Project, UserQuota, and KnowledgePattern, but no `User` model and no foreign keys.

Auth must come before the NL pipeline builder (old Phase 2A) because the NL builder generates high AI costs per request — without auth + quota enforcement, it's an open API anyone can abuse.

### Competitive Research

**Pricing models (Feb 2026):**

- **GitHub Copilot:** Free (50 premium req/mo) → Pro $10 (300 req) → Pro+ $39 (1500 req) → Business $19/seat → Enterprise $39/seat. Extra requests at $0.04 each.
- **Cursor:** Hobby free → Pro $20 → Pro+ $60 → Ultra $200. Teams $40/user. Enterprise custom.
- Both use **request-based limits** (not raw token counts).

**Auth libraries:**

- **Better Auth:** Framework-agnostic TypeScript auth library. Successor to Auth.js. Self-hosted. Prisma adapter with automatic migration. Built-in rate limiter. Plugin ecosystem (2FA, organizations, MCP). Works with any Node.js framework including Fastify.
- **Clerk:** Official `@clerk/fastify` SDK. Managed cloud service. Excellent DX. But vendor lock-in, monthly cost, cannot self-host.
- **Auth.js:** Wide adapter support but no official Fastify adapter. Primarily designed for Next.js/Express.

**Job queues:**

- **BullMQ:** MIT licensed, Redis-based. 250K+ jobs/sec. Rate limiting per queue/group. Parent-child job flows. TypeScript native. Used by immich, cal.com, twenty, tooljet, medusa. Proven at scale.

## Decision

### 1. Auth Provider: Better Auth

**Choice: Better Auth** over Clerk and Auth.js.

Rationale:

- **Framework-agnostic** — works with Fastify natively (no Express compatibility layer needed)
- **Self-hosted** — no external service dependency, no monthly cost, no vendor lock-in
- **Prisma adapter** — integrates directly with our existing Prisma setup, auto-manages User table
- **Plugin ecosystem** — 2FA, organizations, API keys via plugins (not custom code)
- **MCP support** — has built-in MCP server integration (aligns with our Phase 3B MCP plans)
- **Successor to Auth.js** — Auth.js project merged into Better Auth, so it's the forward-looking choice

OAuth providers: GitHub and Google (covers 95%+ of developer accounts).

### 2. Session Management

| Platform            | Strategy                              | Storage                                       |
| :------------------ | :------------------------------------ | :-------------------------------------------- |
| **Web**             | HTTP-only secure cookies + session ID | PostgreSQL (via Better Auth's Prisma adapter) |
| **Desktop (cloud)** | OAuth device flow → access token      | Tauri secure storage (system keychain)        |
| **Desktop (local)** | No auth needed                        | N/A — everything runs locally                 |

Web sessions use Better Auth's built-in session management. Desktop uses the OAuth 2.0 Device Authorization Grant (RFC 8628) — same flow used by GitHub CLI, VS Code, and Docker Desktop. User sees a code, opens browser, authorizes, desktop app receives token.

### 3. User Model (Prisma)

Add a `User` model to the Prisma schema:

```prisma
model User {
  id            String          @id @default(nanoid(10))
  email         String          @unique
  name          String?
  avatarUrl     String?
  tier          String          @default("free")  // free | pro | team | self-hosted
  createdAt     DateTime        @default(now())
  updatedAt     DateTime        @updatedAt

  projects      Project[]
  quota         UserQuota?
  apiKeys       UserApiKey[]
  knowledge     KnowledgePattern[]
  sessions      Session[]
  accounts      Account[]       // OAuth accounts (Better Auth managed)
}

model UserApiKey {
  id            String   @id @default(nanoid(10))
  userId        String
  provider      String   // claude | openai | gemini
  encryptedKey  String   // AES-256-GCM encrypted
  keyHint       String   // last 4 chars for display: "...xK7q"
  createdAt     DateTime @default(now())
  user          User     @relation(fields: [userId], references: [id])

  @@unique([userId, provider])
}
```

### 4. Quota Model: Request-Based (Hybrid)

Update from pure token-based to **request-based with token weighting**, aligning with industry (Copilot, Cursor):

| Tier            | Monthly Requests       | Token Budget | Price       | BYOK     |
| :-------------- | :--------------------- | :----------- | :---------- | :------- |
| **Free**        | 50 AI requests         | 5K tokens    | $0          | No       |
| **Pro**         | 500 AI requests        | 100K tokens  | $10/mo      | No       |
| **Team**        | 500/user + shared pool | 500K tokens  | $20/user/mo | Optional |
| **Self-Hosted** | Unlimited              | Unlimited    | $0 (BYOK)   | Required |

Request categories with different weights:

- **Light** (1 credit): Block generation, validation, simple suggestions
- **Standard** (3 credits): NL pipeline building, code generation, pipeline health analysis
- **Heavy** (10 credits): Full pipeline from NL, complex multi-step agent operations

### 5. BYOK (Bring Your Own Key) Flow

1. User navigates to Settings → API Keys
2. Enters their provider key (Claude, OpenAI, Gemini)
3. Key encrypted with AES-256-GCM using server-side master key (`FLOWCODE_ENCRYPTION_KEY` env var)
4. Stored in `UserApiKey` table with `keyHint` for UI display
5. On AI request: middleware checks `UserApiKey` for matching provider
   - Key found → decrypt → route directly to provider API → **bypass quota** (user pays their provider)
   - No key → use FlowCode's pooled key → enforce quota limits
6. Key validation: on save, make a minimal API call to verify the key works

### 6. Desktop Auth & Quota Architecture

```
┌──────────────────┐       ┌──────────────────┐
│  Desktop (Tauri)  │       │  FlowCode Cloud   │
│                   │       │                   │
│  ┌─────────────┐  │       │  ┌─────────────┐  │
│  │ Local AI    │  │       │  │ Auth (Better │  │
│  │ (Ollama)    │──┼── No auth needed ──>    │  │
│  │ FREE, no    │  │       │  │  Auth)       │  │
│  │ quota       │  │       │  │             │  │
│  └─────────────┘  │       │  └──────┬──────┘  │
│                   │       │         │          │
│  ┌─────────────┐  │       │  ┌──────▼──────┐  │
│  │ Cloud AI    │  │  OAuth │  │ API Gateway │  │
│  │ (Claude,    │──┼───────┼──▶ + Rate      │  │
│  │  OpenAI)    │  │ Device │  │  Limiter    │  │
│  │ QUOTA       │  │ Flow   │  │             │  │
│  │ ENFORCED    │  │       │  └──────┬──────┘  │
│  └─────────────┘  │       │         │          │
│                   │       │  ┌──────▼──────┐  │
│                   │       │  │ BullMQ      │  │
│                   │       │  │ AI Queue    │  │
│                   │       │  └─────────────┘  │
└──────────────────┘       └──────────────────┘
```

**Rule:** Desktop local AI (Ollama) = free, no auth, no quota. Desktop cloud AI = ALL requests routed through FlowCode's API → auth required → quota enforced. Desktop app never calls Claude/OpenAI/Gemini directly.

### 7. File & Workspace Access

Four methods, phased rollout:

| Method                                  | Size Limit | Phase        | Security                                               |
| :-------------------------------------- | :--------- | :----------- | :----------------------------------------------------- |
| **Direct upload**                       | 50 MB      | 2A           | Virus scan, type whitelist, per-user storage quota     |
| **URL reference**                       | Unlimited  | 2A           | URL allowlist, download at runtime, timeout + size cap |
| **Cloud storage** (S3, GCS, Azure Blob) | Unlimited  | 3B           | OAuth2 token exchange, user's own cloud credentials    |
| **Local filesystem**                    | Unlimited  | 3A (Desktop) | Tauri native file picker, sandboxed read-only mount    |

Upload storage: S3-compatible (AWS S3 for cloud, MinIO for self-hosted). Per-user quota: Free 100MB, Pro 1GB, Team 10GB.

Docker sandbox mount strategy:

```
/workspace/           (read-only)
├── pipeline.py       # Generated code
├── requirements.txt  # Dependencies
└── data/            # User's uploaded files (mounted from S3 → temp dir)
```

### 8. Scalability Architecture

```
                    ┌─────────────┐
                    │  Cloudflare  │  CDN + DDoS protection
                    │  (Static)    │
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │  Load       │
                    │  Balancer   │
                    └──────┬──────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
        ┌─────▼────┐ ┌────▼─────┐ ┌───▼──────┐
        │ Fastify  │ │ Fastify  │ │ Fastify  │  Clustered
        │ Worker 1 │ │ Worker 2 │ │ Worker N │  (1 per CPU)
        └─────┬────┘ └────┬─────┘ └───┬──────┘
              │            │            │
              └────────────┼────────────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
        ┌─────▼────┐ ┌────▼─────┐ ┌───▼──────┐
        │  Redis   │ │PostgreSQL│ │ BullMQ   │
        │ Sessions │ │  + User  │ │ AI Queue │
        │ + Cache  │ │  + Quota │ │ (Redis)  │
        └──────────┘ └──────────┘ └──────────┘
```

**Key components:**

- **Fastify clustering:** Node.js cluster module, 1 worker per CPU core. Sticky sessions via Redis.
- **BullMQ AI queue:** All AI requests enqueued, not processed inline. Workers consume queue. Prevents API overload. Rate limiting per user at queue level. Priority queues: Pro > Free.
- **Redis:** Sessions (sub-ms lookups), API response cache, BullMQ backend, WebSocket pub/sub (for multi-instance WS).
- **PostgreSQL:** Users, projects, quota, knowledge base. Connection pooling via Prisma.
- **WebSocket scaling:** Redis pub/sub adapter so execution streams work across Fastify instances.

### 9. Timeline Impact

Auth + Workspace moves from Phase 3B (Week 22-23) to **Phase 2A (Week 16-18)**. NL Pipeline Builder shifts from Phase 2A to Phase 2B. All subsequent phases shift accordingly. See updated pipeline document V2.3.

## Alternatives Considered

### Auth Provider

- **Clerk** — Rejected: Managed cloud service = vendor lock-in + monthly cost. Cannot self-host for BYOK/enterprise users. Best DX but wrong tradeoff for a product that needs both web and desktop auth.
- **Auth.js** — Rejected: No native Fastify adapter. Primarily designed for Next.js. Has merged into Better Auth anyway.
- **Custom JWT auth** — Rejected: High effort, easy to get wrong (security bugs). Libraries exist for a reason.

### Quota Model

- **Pure token-based** (original ADR-010) — Revised: Token counting varies across providers and is confusing for users ("How many tokens is one pipeline?"). Request-based with token budget cap is more predictable.
- **Pay-per-use only** — Rejected: No free tier = no adoption. Industry standard is freemium.
- **Seat-based only** (like Copilot Business) — Rejected: Solo devs need usage-based pricing. Seat-based is for teams only.

### Job Queue

- **Custom queue (PostgreSQL polling)** — Rejected: Low throughput, polling latency, no rate limiting.
- **AWS SQS / Azure Service Bus** — Rejected: Cloud-vendor lock-in. BullMQ is self-hostable.
- **RabbitMQ** — Rejected: Heavier than needed, not TypeScript native, separate process.

### File Storage

- **Database blob storage** — Rejected: PostgreSQL is not designed for large file storage. Performance degrades.
- **Local filesystem only** — Rejected: Doesn't work for cloud deployment or multi-instance.

## Consequences

### Positive

- **Auth before features** — Every AI-powered feature built after Phase 2A has proper user identity and quota enforcement from day one.
- **Unified identity** — Web and desktop share the same user account, quota, projects, and knowledge base.
- **BYOK unlocks enterprise** — Self-hosted users bring their own keys, pay nothing to FlowCode, have no artificial limits.
- **BullMQ enables scaling** — AI requests queued, rate-limited, prioritized. No thundering herd on AI APIs.
- **Better Auth is future-proof** — Framework-agnostic, self-hosted, plugin ecosystem, Auth.js successor.
- **File access enables real pipelines** — Users can work with their actual data, not just toy examples.

### Negative

- **Phase shift** — NL Builder and Export phases move back by 3 weeks. MVP-to-wow-moment gap increases.
- **Redis dependency** — Sessions, caching, and BullMQ all need Redis. One more service to deploy and monitor.
- **Better Auth maturity** — Newer library than Clerk/Auth.js. Smaller community. May have edge cases.
- **File storage cost** — S3 storage adds cost per user. Need storage quota enforcement.
- **Complexity increase** — Auth, file management, and BullMQ add significant backend complexity. More surface area for bugs.
