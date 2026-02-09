---
applyTo: "packages/ai-client/**/*.ts"
---

# AI Service Layer Conventions for FlowCode (V2.1)

## The AIProvider Abstraction (Critical)
ALL code calls the `AIProvider` interface. NEVER call Claude/OpenAI/Gemini directly.

```typescript
// Defined in @flowcode/types
interface AIProvider {
  readonly id: string;            // 'claude', 'openai', 'gemini', 'local'
  readonly name: string;          // 'Claude Opus 4.6', 'Gemini 3 Pro'
  readonly tier: 'cloud' | 'local';
  readonly costPerToken: number;  // for quota tracking

  generateBlock(req: AIBlockGenRequest): Promise<AIBlockGenResponse>;
  validateConnection(req: AIValidationRequest): Promise<AIValidationResponse>;
  generatePipeline(req: AINLRequest): Promise<FlowGraph>;
  analyzePipeline(req: AIAnalysisRequest): Promise<AIAnalysisResponse>;
  generateCode(req: AICodeGenRequest): Promise<string>;
}
```

## Provider Implementations
```
packages/ai-client/src/providers/
├── claude-provider.ts      ← Phase 1B (first, primary)
├── local-provider.ts       ← Phase 3A (Ollama: Phi-3 / CodeLlama)
├── openai-provider.ts      ← Post-launch (when needed)
└── gemini-provider.ts      ← Post-launch (when needed)
```
- Each provider implements the full `AIProvider` interface.
- Each handles its own API key management, request formatting, and response parsing.
- Each reports `costPerToken` so the quota service can track usage accurately.

## Model Router (`router.ts`)
Routes tasks to the optimal provider based on 3 tiers:

| Tier | Engine | Latency | Cost | Used For |
|------|--------|---------|------|----------|
| Tier 1 | Rules engine | 0ms | $0 | Type matching, required port checks, known patterns |
| Tier 2 | Local model (Ollama) | <200ms | $0 | Simple block gen (top 50 modules), semantic checks |
| Tier 3 | Cloud API (Claude) | <3s | $$  | Complex block gen, NL-to-pipeline, full analysis |

Router decision logic:
1. Can the rules engine handle it? → Tier 1 (instant, free).
2. Is a local model available AND is the task simple? → Tier 2 (fast, free).
3. Otherwise → Tier 3 (cloud, costs tokens).
4. User preference override: "Prefer local" forces Tier 2 for all capable tasks.
5. Fallback: if cloud is down, degrade to local. If local unavailable, degrade to rules.

## Quota Integration
- Before every Tier 3 call, the router checks quota via `quotaService.checkQuota(userId)`.
- After every Tier 3 call, records tokens: `quotaService.consumeTokens(userId, response.usage.total_tokens)`.
- If quota exceeded, throw `QuotaExceededError` — never silently skip the AI call.
- Tier 1 and Tier 2 calls do NOT consume quota (they're free).

## Prompt Management
- All prompts as **versioned template files**: `packages/ai-client/src/prompts/`.
- Naming: `block-generation.v3.txt`, `connection-validation.v2.txt`.
- New version on change. Keep old for rollback. Never inline prompts in code.
- `{{variable}}` placeholders. `buildPrompt()` fills them.

## Response Validation
- Every AI response validated against a Zod schema BEFORE returning.
- Malformed response: retry once with the same provider, then fail gracefully.
- Never trust raw AI output. Always parse and validate.

## Caching
- Block generation: cached indefinitely per module name + version (ports don't change).
- Connection validation: cached per source-target port type pair.
- NL-to-pipeline: NEVER cached (unique per request).
- Cache storage: Redis (cloud) or SQLite (desktop).
- Cache hit = 0 tokens consumed, 0 latency. Always check cache before calling any provider.

## BYOK (Bring Your Own Key) Mode
- Users can enter their own API key in Settings.
- When BYOK active: all Tier 3 calls route through user's key.
- User's own quota is unlimited (their key, their bill).
- The provider is selected based on which key they provide (Claude key → claude-provider, OpenAI key → openai-provider).
