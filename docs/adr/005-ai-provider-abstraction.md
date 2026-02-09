# ADR-005: AI Provider Abstraction

## Status

Accepted

## Context

FlowCode's AI features (block generation, validation, NL-to-pipeline, data shape prediction) need to call large language models. Different users and deployment scenarios require different providers: Claude for cloud, local models for desktop/BYOK, potentially OpenAI or Gemini. We needed an abstraction layer to decouple business logic from specific LLM APIs.

## Decision

We defined an **`AIProvider` interface** in `@flowcode/types` with five methods: `generateBlock`, `validateConnection`, `processNaturalLanguage`, `analyzeContext`, and `generateCode`. Concrete implementations live in `@flowcode/ai-client/src/providers/`. A **router** selects the best provider per task based on rules.

## Alternatives Considered

- **Direct API calls** — Rejected: Would tightly couple every AI feature to one vendor. Impossible to swap or add providers.
- **LangChain.js** — Rejected: Heavy dependency (200+ KB), opinionated chain/agent patterns that conflict with our custom ReAct loop, and adds complexity for simple request-response flows.
- **Vercel AI SDK** — Considered: Good streaming support but too focused on chat UIs. Our use case is structured input/output, not conversational.

## Consequences

- **Positive:** Multi-LLM support from Day 1. Adding a new provider is one file implementing the interface.
- **Positive:** BYOK (Bring Your Own Key) support — users supply their API key, we route to their chosen provider.
- **Positive:** The router can implement a tier system: local model for simple tasks, cloud API for complex ones.
- **Positive:** All AI responses are validated against Zod schemas before returning — provider bugs caught early.
- **Negative:** Small overhead of maintaining the abstraction layer.
- **Negative:** Provider-specific features (e.g., Claude's artifact blocks) can't be directly leveraged without extension points.
