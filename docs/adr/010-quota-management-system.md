# ADR-010: Quota Management System

## Status

Accepted

## Context

FlowCode uses cloud AI APIs (Claude, OpenAI, etc.) that cost money per token. Without controls, a single user could exhaust the entire monthly budget in minutes. We needed a system to track usage, enforce limits, and support multiple pricing tiers including self-hosted BYOK (Bring Your Own Key).

## Decision

We implemented a **4-tier quota management system**:

- **Free** — 5,000 tokens/month. Basic operations only.
- **Pro** — 100,000 tokens/month. Full AI features.
- **Team** — 500,000 tokens/month shared pool. Admin dashboard.
- **Self-Hosted (BYOK)** — Unlimited. User provides their own API key.

Architecture: Rate-limiter middleware → Per-user token tracking in PostgreSQL (cached in Redis) → `QuotaExceededError` on limit.

## Alternatives Considered

- **No quota (unlimited free)** — Rejected: Unsustainable. A single viral user could cost thousands in API calls.
- **Request-based limits (N requests/day)** — Rejected: Penalizes large pipelines unfairly. A 50-block pipeline is one "request" but uses 10x more tokens than a single-block operation. Token-based is fairer.
- **Pay-per-use only** — Rejected: Barrier to adoption for new users. Free tier is essential for growth.
- **Hard rate limiting (IP-based)** — Rejected: Shared IPs (offices, VPNs) would throttle teams. User-level tracking is more precise.

## Consequences

- **Positive:** Prevents budget drain. Cost is predictable and bounded per tier.
- **Positive:** BYOK support means enterprise users have no artificial limits — they bring their own API key and pay their provider directly.
- **Positive:** Redis caching makes quota checks sub-millisecond — no performance impact on the happy path.
- **Positive:** Frontend shows real-time quota indicator — users know their remaining budget.
- **Negative:** Complexity: middleware on every AI route, Redis dependency, periodic cleanup jobs.
- **Negative:** Token counting is approximate (different providers count tokens differently). We use a conservative estimate.
