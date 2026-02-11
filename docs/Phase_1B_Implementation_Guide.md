# FlowCode — Phase 1B: AI Integration with Agentic Loop — Implementation Guide

### The Complete Step-by-Step Blueprint for Weeks 8–11

**Version 2.1 — February 2026**

---

## WHY THIS DOCUMENT EXISTS

Phase 1B transforms FlowCode from a static visual canvas into an **AI-powered intelligent pipeline builder**. After Phase 1B, the AI generates block definitions from any Python module, validates connections semantically, produces verification artifacts (confidence scores, validation reports), supports dynamic PyPI module discovery, and enforces per-user API quotas.

This is the phase where the **Agentic Layer activates**. The AI operates through a ReAct (Reason + Act) loop: it reasons about a module, acts by generating port definitions, observes by checking against known patterns, and iterates if the result seems wrong. Every significant AI operation produces a **verification artifact** that the user can inspect.

This document turns the high-level Phase 1B description (Dev Pipeline §8) and the Phase 1B Context document into **exact, actionable tasks** with file paths, code patterns, acceptance criteria, and the order they must be done in.

**Companion documents:**

- `Phase_1B_Context.md` — scope overview, skeleton file inventory, architecture decisions
- `FlowCode_Dev_Pipeline_V2.1_Agentic_v2.md` — master pipeline doc (§8 for Phase 1B, §2 for AI architecture)

---

## TABLE OF CONTENTS

1. [Prerequisites & Starting State](#1-prerequisites--starting-state)
2. [Week 8: AI Foundation — Claude Provider, Router, Cache, Prompts](#2-week-8-ai-foundation)
3. [Week 9: ReAct Loop & Block Generation](#3-week-9-react-loop--block-generation)
4. [Week 10: Connection Validation, Artifacts & PyPI Discovery](#4-week-10-connection-validation-artifacts--pypi-discovery)
5. [Week 11: Quota System & Integration Polish](#5-week-11-quota-system--integration-polish)
6. [Phase 1B Deliverables Checklist](#6-phase-1b-deliverables-checklist)
7. [Phase 1B Success Metrics](#7-phase-1b-success-metrics)
8. [What Happens After Phase 1B](#8-what-happens-after-phase-1b)

---

## 1. Prerequisites & Starting State

### 1.1 Where Phase 1A Left Off

**Branch:** `feat/phase-1b-ai-integration` (branched from `main` after Phase 1A merge)
**Build status:** Green — `pnpm build`, `pnpm lint`, `pnpm test` all pass (158 tests, 8 builds)

**What exists and works (from Phase 1A):**

| Component           | Location                                        | Status                                                                  |
| ------------------- | ----------------------------------------------- | ----------------------------------------------------------------------- |
| **Canvas + Blocks** | `apps/web/src/components/canvas/BlockNode.tsx`  | 11 components, drag-drop, selection, expand/collapse                    |
| **Connections**     | `apps/web/src/components/canvas/CustomEdge.tsx` | Type-validated bezier edges, 11-type compat matrix, delete on hover     |
| **Stores**          | `apps/web/src/stores/`                          | 4 stores: canvas, history, project, ui                                  |
| **Graph Engine**    | `packages/graph-engine/src/`                    | validate, traverse, compile — 11 exported functions                     |
| **Module Index**    | `apps/web/src/data/module-index.ts`             | 50 hardcoded data-science modules                                       |
| **Undo/Redo**       | History store + keyboard shortcuts              | 50-entry history for all mutations                                      |
| **Auto-Save**       | `useAutoSave` hook                              | localStorage persistence, 5s debounce                                   |
| **Bottom Panel**    | `AppShell.tsx`                                  | Tabs: Cache / Artifacts (empty) / Console (empty)                       |
| **Types**           | `packages/types/src/`                           | Graph schema, artifacts, AI provider, tools, errors, quota — all frozen |

**What exists as placeholders (Phase 1B implements these):**

| Placeholder                            | Location                                               | Phase 1B Action                   |
| -------------------------------------- | ------------------------------------------------------ | --------------------------------- |
| Confidence badge slot on BlockNode     | `BlockNode.tsx` (`data-slot="confidence-badge"`)       | Populate with AI confidence score |
| Empty Artifacts tab                    | `AppShell.tsx`                                         | Wire artifact display components  |
| Quota placeholder in toolbar           | `CanvasToolbar.tsx` ("Quota: --")                      | Wire real `QuotaBar` component    |
| `artifacts/` component directory       | `apps/web/src/components/artifacts/.gitkeep`           | Build artifact display components |
| `@flowcode/agentic` — all 4 core files | `agent.ts`, `planner.ts`, `executor.ts`, `observer.ts` | Implement ReAct loop              |
| `@flowcode/agentic` — 12 tool files    | `packages/agentic/src/tools/*.ts`                      | Implement tool logic              |
| `@flowcode/ai-client` — provider       | `providers/claude-provider.ts`                         | Implement Claude `AIProvider`     |
| `@flowcode/ai-client` — router         | `router.ts`                                            | Implement 3-tier model router     |
| `@flowcode/ai-client` — cache          | `cache/response-cache.ts`                              | Implement LRU response cache      |
| `@flowcode/ai-client` — prompts        | `prompts/.gitkeep`                                     | Create versioned prompt templates |

### 1.2 Phase 1B Scope (from Dev Pipeline §8)

**Pipeline Doc Tasks 31–52**, reorganized into 4 weekly sprints:

| Week | Focus                                   | Pipeline Tasks     |
| ---- | --------------------------------------- | ------------------ |
| 8    | AI Foundation (provider, router, cache) | 34, 35, 36, 37, 39 |
| 9    | ReAct Loop & Block Generation           | 31, 32, 33, 38     |
| 10   | Connection Validation, Artifacts & PyPI | 38–43, 44–47       |
| 11   | Quota System & Integration Polish       | 48–52              |

### 1.3 Dependencies Graph

```
Week 8 (foundation):
  Claude Provider ──→ Model Router ──→ Response Cache
  Prompt Templates ──→ Claude Provider

Week 9 (agentic core):
  ToolRegistry ──→ All tools
  Claude Provider ──→ create_block tool
  agent.ts ──→ planner.ts + executor.ts + observer.ts
  create_block ──→ "Replace hardcoded ports"

Week 10 (validation + artifacts):
  Model Router ──→ validate_connection (3-tier)
  validate_connection ──→ Validation Report Artifact
  suggest_fix ──→ mini ReAct loop
  Artifact components ──→ Artifact store ──→ Artifacts tab
  PyPI search ──→ create_block ──→ Dynamic badge

Week 11 (quota + polish):
  Rate limiter ──→ Quota service ──→ Quota store ──→ QuotaBar UI
  All AI routes ──→ Rate limiter middleware
  Integration tests ──→ Everything above
```

### 1.4 Environment Setup

```bash
# 1. Ensure you're on the Phase 1B branch
git checkout feat/phase-1b-ai-integration

# 2. Install new dependencies
cd packages/ai-client
pnpm add @anthropic-ai/sdk zod
pnpm add -D @types/node vitest

cd ../../apps/api
pnpm add ioredis
pnpm add -D @types/node vitest

# 3. Set up environment variables
# Copy .env.example to .env and fill in:
FLOWCODE_ANTHROPIC_API_KEY=sk-ant-...
FLOWCODE_ANTHROPIC_MODEL=claude-sonnet-4-20250514
FLOWCODE_REDIS_URL=redis://localhost:6379
FLOWCODE_QUOTA_FREE_DAILY=5000
FLOWCODE_QUOTA_PRO_DAILY=50000
FLOWCODE_QUOTA_TEAM_DAILY=200000

# 4. Verify everything still works
pnpm build && pnpm test && pnpm lint
```

### 1.5 Architecture Locked Decisions (Do NOT Change)

From Phase 0 ADRs — these constrain Phase 1B implementation:

| ADR     | Decision               | Phase 1B Constraint                                                                           |
| ------- | ---------------------- | --------------------------------------------------------------------------------------------- |
| ADR-005 | AIProvider abstraction | NEVER call Anthropic SDK directly from services/tools — always through `AIProvider` interface |
| ADR-006 | ReAct loop pattern     | Agent uses reason→plan→act→observe cycle, max 10 iterations, 5s timeout/step                  |
| ADR-007 | Artifact verification  | Every significant AI operation produces a typed `Artifact`                                    |
| ADR-008 | nanoid(10) for IDs     | All new entities (artifacts, tool results) use `nanoid(10)`                                   |
| ADR-010 | Quota tiers            | Free/Pro/Team/Self-Hosted with per-user token tracking                                        |

---

## 2. Week 8: AI Foundation

**Goal:** Build the complete AI service layer — Claude provider, model router, response cache, and prompt templates. After this week, we can call the Claude API through the `AIProvider` abstraction and route tasks to the correct tier.

---

### Task 8.1: Versioned Prompt Templates

**Why first:** The Claude provider needs prompts to send. Build the prompt system before the provider so it's available immediately.

**Directory:** `packages/ai-client/src/prompts/`

**Files to create:**

```
packages/ai-client/src/prompts/
├── block-generation.txt          # System prompt for create_block
├── connection-validation.txt     # System prompt for validate_connection
├── suggest-fix.txt               # System prompt for suggest_fix
├── prompt-loader.ts              # Utility to load and interpolate prompts
└── prompt-loader.test.ts         # Tests
```

**What to implement — `prompt-loader.ts`:**

```typescript
// packages/ai-client/src/prompts/prompt-loader.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AIServiceError } from '@flowcode/types';

const PROMPT_DIR = join(__dirname, '.');

/**
 * Loads a prompt template file and interpolates variables.
 * Variables use {{variableName}} syntax.
 *
 * @param templateName - filename without extension (e.g., 'block-generation')
 * @param variables - key-value pairs to interpolate
 * @returns The interpolated prompt string
 * @throws AIServiceError if template not found or variable missing
 */
export const loadPrompt = (
  templateName: string,
  variables: Record<string, string> = {},
): string => {
  const filePath = join(PROMPT_DIR, `${templateName}.txt`);

  let template: string;
  try {
    template = readFileSync(filePath, 'utf-8');
  } catch {
    throw new AIServiceError(`Prompt template not found: ${templateName}`, 'PROMPT_NOT_FOUND');
  }

  // Interpolate {{variables}}
  const result = template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    if (!(key in variables)) {
      throw new AIServiceError(
        `Missing prompt variable: ${key} in template ${templateName}`,
        'PROMPT_VARIABLE_MISSING',
      );
    }
    return variables[key];
  });

  return result;
};

/**
 * Lists all available prompt template names.
 */
export const listPrompts = (): string[] => {
  const { readdirSync } = require('node:fs') as typeof import('node:fs');
  return readdirSync(PROMPT_DIR)
    .filter((f: string) => f.endsWith('.txt'))
    .map((f: string) => f.replace('.txt', ''));
};
```

**What to implement — `block-generation.txt`:**

```text
You are FlowCode's block generation AI. Your job is to generate a complete ModuleDefinition for a Python module.

## Context
- Current pipeline has {{nodeCount}} blocks and {{edgeCount}} connections.
- The user's graph schema uses typed ports with these data types: dataframe, series, array, number, string, boolean, model, tensor, image, any, custom.

## Module to Generate
Package: {{moduleName}}
{{#if moduleVersion}}Version: {{moduleVersion}}{{/if}}

## Instructions
1. Analyze the module's public API surface.
2. Generate input ports for the function/class parameters.
3. Generate output ports for the return values.
4. Assign correct PortDataType to each port.
5. Mark required vs optional ports.
6. Set sensible default values for parameters.
7. Provide a clear, concise description.

## Output Format
Return a JSON object matching this schema:
{
  "name": "module.function_name",
  "displayName": "Human Readable Name",
  "description": "What this block does",
  "category": "data-loading|preprocessing|feature-engineering|modeling|evaluation|visualization|utility",
  "packageName": "pip-package-name",
  "defaultPorts": {
    "inputs": [{ "id": "in_0", "name": "param_name", "dataType": "dataframe", "required": true, "description": "..." }],
    "outputs": [{ "id": "out_0", "name": "result", "dataType": "dataframe", "required": true, "description": "..." }]
  },
  "defaultParameters": [{ "name": "param", "type": "string|number|boolean|select", "default": "value", "description": "..." }],
  "tags": ["tag1", "tag2"]
}

Return ONLY valid JSON. No markdown fences. No explanation text.
```

**What to implement — `connection-validation.txt`:**

```text
You are FlowCode's connection validation AI. Analyze whether connecting two ports is semantically valid.

## Source Port
- Block: {{sourceBlockName}} ({{sourceModuleName}})
- Port: {{sourcePortName}} (type: {{sourcePortType}})
- Description: {{sourcePortDescription}}

## Target Port
- Block: {{targetBlockName}} ({{targetModuleName}})
- Port: {{targetPortName}} (type: {{targetPortType}})
- Description: {{targetPortDescription}}

## Pipeline Context
{{pipelineContext}}

## Instructions
Determine if data flowing from the source port to the target port is:
1. **OK** — types are compatible, data flows naturally
2. **WARNING** — types are compatible but may need conversion or have edge cases
3. **ERROR** — types are fundamentally incompatible

## Output Format
Return a JSON object:
{
  "level": "ok" | "warning" | "error",
  "message": "Human-readable explanation of the validation result",
  "suggestedFix": "Optional: what the user could do to fix an error or warning" | null,
  "confidence": 0.0-1.0
}

Return ONLY valid JSON.
```

**What to implement — `suggest-fix.txt`:**

```text
You are FlowCode's fix suggestion AI. Given an invalid connection, suggest a concrete fix.

## Invalid Connection
- Source: {{sourceBlockName}}.{{sourcePortName}} ({{sourcePortType}})
- Target: {{targetBlockName}}.{{targetPortName}} ({{targetPortType}})
- Error: {{validationMessage}}

## Current Pipeline
{{pipelineContext}}

## Instructions
Suggest the simplest fix. Common patterns:
1. Add an intermediate block (e.g., LabelEncoder between string output and numeric input)
2. Change a parameter on one of the blocks
3. Use a different output port from the source block

## Output Format
Return a JSON object:
{
  "fixType": "add-intermediate-block" | "change-parameter" | "use-different-port",
  "description": "Human-readable description of the fix",
  "intermediateModule": "module.name if fixType is add-intermediate-block" | null,
  "parameterChange": { "blockId": "...", "paramName": "...", "newValue": "..." } | null,
  "alternativePort": { "blockId": "...", "portId": "..." } | null
}

Return ONLY valid JSON.
```

**Acceptance criteria:**

- [ ] `loadPrompt('block-generation', { moduleName: 'pandas.read_csv', ... })` returns interpolated string
- [ ] Missing variable throws `AIServiceError` with code `PROMPT_VARIABLE_MISSING`
- [ ] Missing template throws `AIServiceError` with code `PROMPT_NOT_FOUND`
- [ ] `listPrompts()` returns `['block-generation', 'connection-validation', 'suggest-fix']`
- [ ] All 3 prompt templates exist with proper `{{variable}}` placeholders
- [ ] Tests: 8+ cases (load, interpolate, missing var, missing file, list)

**Commit:** `feat(ai): add versioned prompt template system with block-generation and validation prompts`

---

### Task 8.2: Claude Provider — `AIProvider` Implementation

**Why now:** This is the core of Phase 1B. Every AI operation flows through this provider. All other tasks depend on it.

**File:** `packages/ai-client/src/providers/claude-provider.ts`

**What to implement:**

```typescript
// packages/ai-client/src/providers/claude-provider.ts
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type {
  AIProvider,
  AIBlockGenRequest,
  AIBlockGenResponse,
  AIValidationRequest,
  AIValidationResponse,
  AINLRequest,
  AIAnalysisRequest,
  AIAnalysisResponse,
  AICodeGenRequest,
  FlowGraph,
} from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';
import { loadPrompt } from '../prompts/prompt-loader';

/** Configuration for the Claude provider */
interface ClaudeProviderConfig {
  readonly apiKey: string;
  readonly model: string; // e.g., 'claude-sonnet-4-20250514'
  readonly maxTokens: number; // default 4096
  readonly timeoutMs: number; // default 30000
  readonly maxRetries: number; // default 2
}

const DEFAULT_CONFIG: Omit<ClaudeProviderConfig, 'apiKey'> = {
  model: 'claude-sonnet-4-20250514',
  maxTokens: 4096,
  timeoutMs: 30_000,
  maxRetries: 2,
} as const;

/**
 * Creates a Claude AIProvider implementation.
 *
 * Uses the Anthropic TypeScript SDK with:
 * - Tool definitions via Zod schemas for structured output
 * - Prompt caching via cache_control for repeated system prompts
 * - Token usage tracking from response metadata (input_tokens, output_tokens,
 *   cache_read_input_tokens, cache_creation_input_tokens)
 * - Streaming support for long operations
 *
 * @see https://docs.anthropic.com/en/docs/build-with-claude/tool-use
 */
export const createClaudeProvider = (
  config: Partial<ClaudeProviderConfig> & Pick<ClaudeProviderConfig, 'apiKey'>,
): AIProvider => {
  const fullConfig: ClaudeProviderConfig = { ...DEFAULT_CONFIG, ...config };

  const client = new Anthropic({
    apiKey: fullConfig.apiKey,
    maxRetries: fullConfig.maxRetries,
    timeout: fullConfig.timeoutMs,
  });

  // Track cumulative token usage for quota reporting
  let lastUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };

  /**
   * Core message creation helper.
   * Wraps Anthropic SDK call with:
   * - System prompt with cache_control for caching (min 1024 tokens for Sonnet)
   * - Zod-based response validation
   * - Token usage extraction
   * - Error mapping to AIServiceError
   */
  const callClaude = async <T>(params: {
    systemPrompt: string;
    userMessage: string;
    responseSchema: z.ZodType<T>;
    maxTokens?: number;
  }): Promise<{ data: T; usage: typeof lastUsage }> => {
    try {
      const message = await client.messages.create({
        model: fullConfig.model,
        max_tokens: params.maxTokens ?? fullConfig.maxTokens,
        system: [
          {
            type: 'text' as const,
            text: params.systemPrompt,
            // Enable prompt caching for system prompts ≥1024 tokens
            // Cache reads cost 0.1× input price, 5-min TTL
            ...(params.systemPrompt.length > 3000
              ? { cache_control: { type: 'ephemeral' as const } }
              : {}),
          },
        ],
        messages: [{ role: 'user', content: params.userMessage }],
      });

      // Extract token usage for quota tracking
      const usage = {
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
        cacheReadTokens: (message.usage as Record<string, number>).cache_read_input_tokens ?? 0,
      };
      lastUsage = usage;

      // Extract text content from response
      const textBlock = message.content.find((block) => block.type === 'text');
      if (!textBlock || textBlock.type !== 'text') {
        throw new AIServiceError('Claude returned no text content', 'AI_EMPTY_RESPONSE');
      }

      // Parse and validate against schema
      let parsed: unknown;
      try {
        parsed = JSON.parse(textBlock.text);
      } catch {
        throw new AIServiceError(
          `Claude returned invalid JSON: ${textBlock.text.slice(0, 200)}`,
          'AI_INVALID_JSON',
        );
      }

      const validated = params.responseSchema.safeParse(parsed);
      if (!validated.success) {
        throw new AIServiceError(
          `Claude response failed schema validation: ${validated.error.message}`,
          'AI_SCHEMA_VALIDATION_FAILED',
        );
      }

      return { data: validated.data, usage };
    } catch (error) {
      if (error instanceof AIServiceError) throw error;

      if (error instanceof Anthropic.RateLimitError) {
        throw new AIServiceError(
          'Claude API rate limit exceeded. Try again in a few seconds.',
          'AI_RATE_LIMITED',
        );
      }
      if (error instanceof Anthropic.AuthenticationError) {
        throw new AIServiceError(
          'Invalid Anthropic API key. Check FLOWCODE_ANTHROPIC_API_KEY.',
          'AI_AUTH_FAILED',
        );
      }

      throw new AIServiceError(
        `Claude API error: ${error instanceof Error ? error.message : String(error)}`,
        'AI_PROVIDER_ERROR',
      );
    }
  };

  // ------ AIProvider interface implementation ------

  const provider: AIProvider = {
    id: 'claude',
    name: 'claude',
    tier: 'cloud',
    costPerToken: 0.000003, // Claude Sonnet ~$3/MTok input

    async generateBlock(req: AIBlockGenRequest): Promise<AIBlockGenResponse> {
      const systemPrompt = loadPrompt('block-generation', {
        moduleName: req.moduleName,
        moduleVersion: req.moduleVersion ?? '',
        nodeCount: String(req.context?.nodeCount ?? 0),
        edgeCount: String(req.context?.edgeCount ?? 0),
      });

      const { data, usage } = await callClaude({
        systemPrompt,
        userMessage: `Generate a complete ModuleDefinition for: ${req.moduleName}`,
        responseSchema: AIBlockGenResponseSchema,
      });

      return {
        ...data,
        tokensUsed: usage.inputTokens + usage.outputTokens,
      };
    },

    async validateConnection(req: AIValidationRequest): Promise<AIValidationResponse> {
      const systemPrompt = loadPrompt('connection-validation', {
        sourceBlockName: req.sourceBlock.displayName,
        sourceModuleName: req.sourceBlock.moduleName,
        sourcePortName: req.sourcePort.name,
        sourcePortType: req.sourcePort.dataType,
        sourcePortDescription: req.sourcePort.description ?? '',
        targetBlockName: req.targetBlock.displayName,
        targetModuleName: req.targetBlock.moduleName,
        targetPortName: req.targetPort.name,
        targetPortType: req.targetPort.dataType,
        targetPortDescription: req.targetPort.description ?? '',
        pipelineContext: req.pipelineContext ?? 'No additional context.',
      });

      const { data, usage } = await callClaude({
        systemPrompt,
        userMessage: 'Validate this connection.',
        responseSchema: AIValidationResponseSchema,
      });

      return {
        ...data,
        tokensUsed: usage.inputTokens + usage.outputTokens,
      };
    },

    async generatePipeline(_req: AINLRequest): Promise<FlowGraph> {
      // Phase 2A — NL pipeline generation
      throw new AIServiceError('generatePipeline not implemented — Phase 2A', 'NOT_IMPLEMENTED');
    },

    async analyzePipeline(_req: AIAnalysisRequest): Promise<AIAnalysisResponse> {
      // Phase 2C — Pipeline analysis
      throw new AIServiceError('analyzePipeline not implemented — Phase 2C', 'NOT_IMPLEMENTED');
    },

    async generateCode(_req: AICodeGenRequest): Promise<string> {
      // Phase 1C — Code generation glue
      throw new AIServiceError('generateCode not implemented — Phase 1C', 'NOT_IMPLEMENTED');
    },
  };

  return provider;
};

// ---- Response Schemas (Zod) for validating Claude output ----

const PortSchema = z.object({
  id: z.string(),
  name: z.string(),
  dataType: z.string(),
  required: z.boolean(),
  description: z.string().optional(),
});

const ParameterSchema = z.object({
  name: z.string(),
  type: z.enum(['string', 'number', 'boolean', 'select']),
  default: z.union([z.string(), z.number(), z.boolean()]).optional(),
  description: z.string().optional(),
  options: z.array(z.string()).optional(),
});

const AIBlockGenResponseSchema = z.object({
  name: z.string(),
  displayName: z.string(),
  description: z.string(),
  category: z.string(),
  packageName: z.string(),
  defaultPorts: z.object({
    inputs: z.array(PortSchema),
    outputs: z.array(PortSchema),
  }),
  defaultParameters: z.array(ParameterSchema).optional(),
  tags: z.array(z.string()).optional(),
});

const AIValidationResponseSchema = z.object({
  level: z.enum(['ok', 'warning', 'error']),
  message: z.string(),
  suggestedFix: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1),
});
```

**Key SDK patterns used:**

1. **`client.messages.create()`** — single-shot request (not streaming) for structured JSON output
2. **`cache_control: { type: 'ephemeral' }`** — on system prompts ≥1024 tokens; cache reads cost 0.1× input price, 5-min TTL
3. **`message.usage`** — returns `{ input_tokens, output_tokens }`; extended fields include `cache_read_input_tokens`, `cache_creation_input_tokens`
4. **Zod validation** — every Claude response is parsed as JSON and validated against a Zod schema before returning
5. **Error mapping** — Anthropic SDK errors (`RateLimitError`, `AuthenticationError`) mapped to `AIServiceError`

**Acceptance criteria:**

- [ ] `createClaudeProvider({ apiKey })` returns a valid `AIProvider`
- [ ] `provider.generateBlock()` calls Claude with block-generation prompt and returns validated response
- [ ] `provider.validateConnection()` calls Claude with connection-validation prompt and returns validated response
- [ ] Invalid JSON from Claude throws `AIServiceError('AI_INVALID_JSON')`
- [ ] Schema validation failure throws `AIServiceError('AI_SCHEMA_VALIDATION_FAILED')`
- [ ] Rate limit error maps to `AIServiceError('AI_RATE_LIMITED')`
- [ ] Auth error maps to `AIServiceError('AI_AUTH_FAILED')`
- [ ] Token usage is tracked in response (`tokensUsed` field)
- [ ] System prompts >3000 chars get `cache_control` for prompt caching
- [ ] `generatePipeline`, `analyzePipeline`, `generateCode` throw `NOT_IMPLEMENTED`
- [ ] Tests: 12+ cases (mock Anthropic SDK, test each method, error paths, schema validation)

**Commit:** `feat(ai): implement Claude AIProvider with prompt caching and Zod validation`

---

### Task 8.3: Model Router — 3-Tier Task Routing

**Why now:** The router decides which AI tier handles each task. Tools call the router, not the provider directly.

**File:** `packages/ai-client/src/router.ts`

**What to implement:**

```typescript
// packages/ai-client/src/router.ts
import type { AIProvider } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

/**
 * AI task tiers — matches Dev Pipeline §2.4
 * - RULES: Instant, $0, ~40% of tasks. Deterministic logic.
 * - LOCAL: <200ms, $0, ~30% of tasks. Local model (Phase 3A).
 * - CLOUD: <3s, costs tokens, ~30% of tasks. Claude API.
 */
export const AI_TIER = {
  RULES: 'rules',
  LOCAL: 'local',
  CLOUD: 'cloud',
} as const;

export type AiTier = (typeof AI_TIER)[keyof typeof AI_TIER];

/** Task types the router can handle */
export const AI_TASK = {
  VALIDATE_CONNECTION_SIMPLE: 'validate-connection-simple',
  VALIDATE_CONNECTION_COMPLEX: 'validate-connection-complex',
  GENERATE_BLOCK_KNOWN: 'generate-block-known',
  GENERATE_BLOCK_UNKNOWN: 'generate-block-unknown',
  SUGGEST_FIX: 'suggest-fix',
  GENERATE_CODE: 'generate-code',
  ANALYZE_PIPELINE: 'analyze-pipeline',
  NL_TO_PIPELINE: 'nl-to-pipeline',
} as const;

export type AiTask = (typeof AI_TASK)[keyof typeof AI_TASK];

/** Routing table — maps task to tier */
const ROUTING_TABLE: Record<AiTask, AiTier> = {
  [AI_TASK.VALIDATE_CONNECTION_SIMPLE]: AI_TIER.RULES,
  [AI_TASK.VALIDATE_CONNECTION_COMPLEX]: AI_TIER.CLOUD,
  [AI_TASK.GENERATE_BLOCK_KNOWN]: AI_TIER.RULES,
  [AI_TASK.GENERATE_BLOCK_UNKNOWN]: AI_TIER.CLOUD,
  [AI_TASK.SUGGEST_FIX]: AI_TIER.CLOUD,
  [AI_TASK.GENERATE_CODE]: AI_TIER.CLOUD,
  [AI_TASK.ANALYZE_PIPELINE]: AI_TIER.CLOUD,
  [AI_TASK.NL_TO_PIPELINE]: AI_TIER.CLOUD,
} as const;

/**
 * Determines the complexity tier for a task.
 *
 * Routing heuristics (from Dev Pipeline §2.4):
 * - Port type checking: same type = RULES, ambiguous = LOCAL, complex = CLOUD
 * - Block generation: top-50 static modules = RULES (cache), unknown = CLOUD
 * - Connection validation: type match = RULES, semantic = CLOUD
 * - NL to pipeline: ALWAYS CLOUD (complex reasoning)
 */
export const selectTier = (task: AiTask): AiTier => {
  const tier = ROUTING_TABLE[task];
  if (!tier) {
    throw new AIServiceError(`Unknown AI task: ${task}`, 'UNKNOWN_TASK');
  }
  return tier;
};

/**
 * Determines the specific task type for connection validation.
 * Simple = both ports have concrete types and rules can decide.
 * Complex = ambiguous types or semantic analysis needed.
 */
export const classifyConnectionTask = (sourceType: string, targetType: string): AiTask => {
  // Same type or 'any' on either side → rules can handle
  if (sourceType === targetType || sourceType === 'any' || targetType === 'any') {
    return AI_TASK.VALIDATE_CONNECTION_SIMPLE;
  }

  // Known safe conversions the rules engine handles
  const RULES_CONVERSIONS = new Set(['number→string', 'array→series', 'series→dataframe']);

  const conversionKey = `${sourceType}→${targetType}`;
  if (RULES_CONVERSIONS.has(conversionKey)) {
    return AI_TASK.VALIDATE_CONNECTION_SIMPLE;
  }

  // Everything else needs the cloud AI for semantic analysis
  return AI_TASK.VALIDATE_CONNECTION_COMPLEX;
};

/**
 * Determines the specific task type for block generation.
 * Known = module is in the static 50-module index (rules/cache).
 * Unknown = module not in index, needs AI generation.
 */
export const classifyBlockGenTask = (moduleName: string, knownModules: Set<string>): AiTask => {
  return knownModules.has(moduleName)
    ? AI_TASK.GENERATE_BLOCK_KNOWN
    : AI_TASK.GENERATE_BLOCK_UNKNOWN;
};

/** Router interface for routing AI requests */
export interface ModelRouter {
  readonly cloudProvider: AIProvider | null;
  readonly localProvider: AIProvider | null;
  selectTier: (task: AiTask) => AiTier;
  getProvider: (tier: AiTier) => AIProvider | null;
}

/**
 * Creates the model router instance.
 * Phase 1B: only cloud provider (Claude). Local provider added in Phase 3A.
 */
export const createModelRouter = (params: {
  cloudProvider: AIProvider;
  localProvider?: AIProvider;
}): ModelRouter => {
  return {
    cloudProvider: params.cloudProvider,
    localProvider: params.localProvider ?? null,
    selectTier,
    getProvider: (tier: AiTier): AIProvider | null => {
      if (tier === AI_TIER.CLOUD) return params.cloudProvider;
      if (tier === AI_TIER.LOCAL) return params.localProvider ?? null;
      return null; // RULES tier doesn't need a provider
    },
  };
};
```

**Acceptance criteria:**

- [ ] `selectTier(AI_TASK.VALIDATE_CONNECTION_SIMPLE)` returns `'rules'`
- [ ] `selectTier(AI_TASK.NL_TO_PIPELINE)` returns `'cloud'`
- [ ] `classifyConnectionTask('string', 'string')` returns simple task
- [ ] `classifyConnectionTask('dataframe', 'model')` returns complex task
- [ ] `classifyBlockGenTask('pandas.read_csv', knownSet)` returns known task
- [ ] `classifyBlockGenTask('obscure_package.func', knownSet)` returns unknown task
- [ ] `createModelRouter` returns router with provider access
- [ ] Unknown task throws `AIServiceError('UNKNOWN_TASK')`
- [ ] Tests: 12+ cases covering routing table, classification heuristics, edge cases

**Commit:** `feat(ai): implement 3-tier model router with task classification`

---

### Task 8.4: Response Cache — LRU with TTL

**Why now:** Prevents duplicate Claude API calls for the same module. Critical for cost control.

**File:** `packages/ai-client/src/cache/response-cache.ts`

**What to implement:**

```typescript
// packages/ai-client/src/cache/response-cache.ts
import { AIServiceError } from '@flowcode/types';

interface CacheEntry<T> {
  readonly data: T;
  readonly createdAt: number;
  readonly accessedAt: number;
  readonly key: string;
}

interface CacheConfig {
  /** Maximum number of entries. Default: 500 */
  readonly maxSize: number;
  /** Time-to-live in milliseconds. Default: 30 minutes */
  readonly ttlMs: number;
}

const DEFAULT_CACHE_CONFIG: CacheConfig = {
  maxSize: 500,
  ttlMs: 30 * 60 * 1000, // 30 minutes
} as const;

/**
 * LRU cache with TTL for AI responses.
 *
 * Caching rules (from ai-service.instructions.md):
 * - Block generation: cached by moduleName+version — YES
 * - Connection validation: cached by port type pair — YES
 * - NL pipeline generation: NEVER cached (context-dependent)
 *
 * Key format examples:
 * - Block gen: "block:pandas.read_csv:1.5.3"
 * - Validation: "validate:dataframe→number"
 */
export const createResponseCache = <T>(config: Partial<CacheConfig> = {}) => {
  const fullConfig: CacheConfig = { ...DEFAULT_CACHE_CONFIG, ...config };
  const cache = new Map<string, CacheEntry<T>>();

  const isExpired = (entry: CacheEntry<T>): boolean => {
    return Date.now() - entry.createdAt > fullConfig.ttlMs;
  };

  /** Evict least-recently-accessed entry when at capacity */
  const evictLRU = (): void => {
    if (cache.size < fullConfig.maxSize) return;

    let oldestKey: string | null = null;
    let oldestAccess = Infinity;

    for (const [key, entry] of cache) {
      if (entry.accessedAt < oldestAccess) {
        oldestAccess = entry.accessedAt;
        oldestKey = key;
      }
    }

    if (oldestKey) cache.delete(oldestKey);
  };

  return {
    get(key: string): T | null {
      const entry = cache.get(key);
      if (!entry) return null;

      if (isExpired(entry)) {
        cache.delete(key);
        return null;
      }

      // Update access time for LRU
      cache.set(key, { ...entry, accessedAt: Date.now() });
      return entry.data;
    },

    set(key: string, data: T): void {
      evictLRU();
      cache.set(key, {
        data,
        createdAt: Date.now(),
        accessedAt: Date.now(),
        key,
      });
    },

    has(key: string): boolean {
      const entry = cache.get(key);
      if (!entry) return false;
      if (isExpired(entry)) {
        cache.delete(key);
        return false;
      }
      return true;
    },

    invalidate(key: string): boolean {
      return cache.delete(key);
    },

    clear(): void {
      cache.clear();
    },

    get size(): number {
      // Clean expired entries on size check
      for (const [key, entry] of cache) {
        if (isExpired(entry)) cache.delete(key);
      }
      return cache.size;
    },

    /** Generate cache key for block generation */
    blockKey(moduleName: string, version?: string): string {
      return `block:${moduleName}:${version ?? 'latest'}`;
    },

    /** Generate cache key for connection validation */
    validationKey(sourceType: string, targetType: string): string {
      return `validate:${sourceType}→${targetType}`;
    },
  };
};
```

**Acceptance criteria:**

- [ ] `cache.set(key, data)` stores data; `cache.get(key)` retrieves it
- [ ] Expired entries return `null` from `get()` and are removed
- [ ] LRU eviction removes least-recently-accessed when at capacity
- [ ] `blockKey('pandas.read_csv', '1.5.3')` returns `'block:pandas.read_csv:1.5.3'`
- [ ] `validationKey('dataframe', 'number')` returns `'validate:dataframe→number'`
- [ ] `invalidate(key)` removes a specific entry
- [ ] `clear()` removes all entries
- [ ] `size` getter cleans expired entries before counting
- [ ] Tests: 12+ cases (set/get, TTL expiry, LRU eviction, key builders, clear, invalidate)

**Commit:** `feat(ai): implement LRU response cache with TTL for block generation and validation`

---

### Task 8.5: AI Client Barrel Export & Integration

**File:** `packages/ai-client/src/index.ts`

**What to implement:**

```typescript
// packages/ai-client/src/index.ts
export { createClaudeProvider } from './providers/claude-provider';
export { loadPrompt, listPrompts } from './prompts/prompt-loader';
export {
  createModelRouter,
  selectTier,
  classifyConnectionTask,
  classifyBlockGenTask,
  AI_TIER,
  AI_TASK,
} from './router';
export type { AiTier, AiTask, ModelRouter } from './router';
export { createResponseCache } from './cache/response-cache';
```

**Acceptance criteria:**

- [ ] `import { createClaudeProvider, createModelRouter, createResponseCache } from '@flowcode/ai-client'` works
- [ ] All named exports resolve correctly
- [ ] Package builds without errors

**Commit:** `feat(ai): update ai-client barrel exports`

---

### Task 8.6: API Route — Block Generation Endpoint

**Why now:** The frontend needs an HTTP endpoint to call for AI block generation. This thin route validates input → calls service → returns response.

**File:** `apps/api/src/routes/ai-routes.ts` (NEW)

**What to implement:**

```typescript
// apps/api/src/routes/ai-routes.ts
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AIServiceError } from '@flowcode/types';

const GenerateBlockBodySchema = z.object({
  moduleName: z.string().min(1),
  moduleVersion: z.string().optional(),
  context: z
    .object({
      nodeCount: z.number().int().min(0),
      edgeCount: z.number().int().min(0),
    })
    .optional(),
});

const ValidateConnectionBodySchema = z.object({
  sourceBlock: z.object({
    displayName: z.string(),
    moduleName: z.string(),
  }),
  sourcePort: z.object({
    name: z.string(),
    dataType: z.string(),
    description: z.string().optional(),
  }),
  targetBlock: z.object({
    displayName: z.string(),
    moduleName: z.string(),
  }),
  targetPort: z.object({
    name: z.string(),
    dataType: z.string(),
    description: z.string().optional(),
  }),
  pipelineContext: z.string().optional(),
});

/**
 * Registers AI-related routes.
 * Routes follow backend-api.instructions.md:
 * - Thin handlers: validate → service → respond
 * - Response format: { success: true, data } or { success: false, error }
 * - Zod validation on all inputs
 */
export const registerAiRoutes = async (app: FastifyInstance): Promise<void> => {
  // POST /api/ai/generate-block
  app.post('/api/ai/generate-block', async (request, reply) => {
    const parsed = GenerateBlockBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.message },
      });
    }

    try {
      // Service call — injected via app.diContainer or app.decorate
      const aiService = request.server.aiService;
      const result = await aiService.generateBlock(parsed.data);
      return reply.send({ success: true, data: result });
    } catch (error) {
      if (error instanceof AIServiceError) {
        return reply.status(502).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });

  // POST /api/ai/validate-connection
  app.post('/api/ai/validate-connection', async (request, reply) => {
    const parsed = ValidateConnectionBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.message },
      });
    }

    try {
      const aiService = request.server.aiService;
      const result = await aiService.validateConnection(parsed.data);
      return reply.send({ success: true, data: result });
    } catch (error) {
      if (error instanceof AIServiceError) {
        return reply.status(502).send({
          success: false,
          error: { code: error.code, message: error.message },
        });
      }
      throw error;
    }
  });
};
```

**File:** `apps/api/src/services/ai-service.ts` (NEW)

**What to implement:**

```typescript
// apps/api/src/services/ai-service.ts
// Framework-agnostic service — no Fastify objects here
import type { AIProvider } from '@flowcode/types';
import type { ModelRouter } from '@flowcode/ai-client';
import { createResponseCache, AI_TASK, classifyBlockGenTask } from '@flowcode/ai-client';

interface AIServiceDeps {
  readonly router: ModelRouter;
  readonly knownModules: Set<string>;
}

export const createAIService = (deps: AIServiceDeps) => {
  const blockCache = createResponseCache({ maxSize: 500, ttlMs: 30 * 60 * 1000 });

  return {
    async generateBlock(params: {
      moduleName: string;
      moduleVersion?: string;
      context?: { nodeCount: number; edgeCount: number };
    }) {
      // Check cache first
      const cacheKey = blockCache.blockKey(params.moduleName, params.moduleVersion);
      const cached = blockCache.get(cacheKey);
      if (cached) return cached;

      // Route to appropriate tier
      const task = classifyBlockGenTask(params.moduleName, deps.knownModules);
      const provider = deps.router.getProvider(deps.router.selectTier(task));

      if (!provider) {
        // RULES tier — return from static module index
        // This path is handled by the frontend's module-index.ts
        throw new Error('Static module — should be handled client-side');
      }

      const result = await provider.generateBlock({
        moduleName: params.moduleName,
        moduleVersion: params.moduleVersion,
        context: params.context,
      });

      // Cache the result
      blockCache.set(cacheKey, result);

      return result;
    },

    async validateConnection(params: {
      sourceBlock: { displayName: string; moduleName: string };
      sourcePort: { name: string; dataType: string; description?: string };
      targetBlock: { displayName: string; moduleName: string };
      targetPort: { name: string; dataType: string; description?: string };
      pipelineContext?: string;
    }) {
      const provider = deps.router.getProvider('cloud');
      if (!provider) {
        throw new Error('No cloud provider available for connection validation');
      }

      // Connection validation uses cache for same port type pairs
      const cacheKey = blockCache.validationKey(
        params.sourcePort.dataType,
        params.targetPort.dataType,
      );
      const cached = blockCache.get(cacheKey);
      if (cached) return cached;

      const result = await provider.validateConnection(
        params as Parameters<AIProvider['validateConnection']>[0],
      );
      blockCache.set(cacheKey, result);

      return result;
    },
  };
};
```

**Acceptance criteria:**

- [ ] `POST /api/ai/generate-block` validates body with Zod, calls service, returns `{ success, data }`
- [ ] `POST /api/ai/validate-connection` validates body, calls service, returns result
- [ ] Invalid body returns `400` with `VALIDATION_ERROR`
- [ ] `AIServiceError` returns `502` with error code/message
- [ ] AI service caches block generation results (same module → cache hit)
- [ ] Service is framework-agnostic (no Fastify objects)
- [ ] Tests: 10+ cases (valid request, invalid body, cache hit, provider error)

**Commit:** `feat(api): add AI routes and service for block generation and connection validation`

---

### Task 8.7: Week 8 Tests & Gate Check

**Files:**

```
packages/ai-client/src/prompts/prompt-loader.test.ts    # 8+ tests
packages/ai-client/src/providers/claude-provider.test.ts # 12+ tests
packages/ai-client/src/router.test.ts                    # 12+ tests
packages/ai-client/src/cache/response-cache.test.ts      # 12+ tests
apps/api/src/routes/ai-routes.test.ts                    # 10+ tests
```

**Testing approach:**

- **Claude provider tests:** Mock the Anthropic SDK's `client.messages.create()`. Return canned JSON responses. Test schema validation, error mapping, token tracking.
- **Router tests:** Pure logic — no mocks needed. Test every task→tier mapping.
- **Cache tests:** Pure logic. Test LRU eviction, TTL, key builders.
- **API route tests:** Use Fastify's `inject()` method. Mock the AI service.

**Gate check — all must pass before Week 9:**

- [ ] `pnpm build` — all 8+ workspaces build successfully
- [ ] `pnpm test` — 158 (Phase 1A) + 54+ (Week 8) = 212+ tests passing
- [ ] `pnpm lint` — 0 errors
- [ ] Claude provider generates valid block definitions (with mocked API)
- [ ] Router correctly classifies all task types to tiers
- [ ] Cache prevents duplicate lookups

**Commit:** `test(ai): add comprehensive tests for Claude provider, router, and cache`

---

## 3. Week 9: ReAct Loop & Block Generation

**Goal:** Build the agentic core — the ReAct loop, tool system, `create_block` tool, confidence score artifacts. After this week, users can search for any module and get AI-generated block definitions with confidence scores.

---

### Task 9.1: Tool Registry Enhancement

**Why first:** All tools register here. The executor iterates tools by name. Must be solid before building tools.

**File:** `packages/agentic/src/tools/tool-registry.ts`

**Current state:** Already implemented with `registerTool()`, `getTool()`, `getAllTools()`, `removeTool()`, `clearRegistry()`.

**Enhancement needed:** Add input/output validation wrappers and execution timing.

```typescript
// Add to existing tool-registry.ts

import type { Tool, ToolResult } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';
import { nanoid } from 'nanoid';

/**
 * Wraps a tool's execute function with:
 * 1. Input validation against the tool's inputSchema (Zod)
 * 2. Output validation against the tool's outputSchema (Zod)
 * 3. Execution timing
 * 4. Error handling → ToolResult format
 */
export const executeToolSafe = async (
  tool: Tool,
  input: unknown,
  context: unknown,
): Promise<ToolResult> => {
  const startTime = performance.now();

  // Validate input
  const inputParsed = tool.inputSchema.safeParse(input);
  if (!inputParsed.success) {
    return {
      toolName: tool.name,
      success: false,
      output: null,
      error: `Invalid input: ${inputParsed.error.message}`,
      durationMs: performance.now() - startTime,
    };
  }

  try {
    const output = await tool.execute(inputParsed.data, context);

    // Validate output
    const outputParsed = tool.outputSchema.safeParse(output);
    if (!outputParsed.success) {
      return {
        toolName: tool.name,
        success: false,
        output,
        error: `Output schema mismatch: ${outputParsed.error.message}`,
        durationMs: performance.now() - startTime,
      };
    }

    return {
      toolName: tool.name,
      success: true,
      output: outputParsed.data,
      error: null,
      durationMs: performance.now() - startTime,
    };
  } catch (error) {
    return {
      toolName: tool.name,
      success: false,
      output: null,
      error: error instanceof Error ? error.message : String(error),
      durationMs: performance.now() - startTime,
    };
  }
};
```

**Acceptance criteria:**

- [ ] `executeToolSafe()` validates input/output against Zod schemas
- [ ] Invalid input returns `{ success: false, error: 'Invalid input: ...' }`
- [ ] Execution timing tracked in `durationMs`
- [ ] Errors caught and returned as `ToolResult` (never thrown)
- [ ] Tests: 8+ cases (valid input/output, invalid input, tool throws, output mismatch)

**Commit:** `feat(agentic): add safe tool execution with validation and timing`

---

### Task 9.2: Implement `create_block` Tool

**Why now:** This is the first real tool. It takes a module name and returns a full `ModuleDefinition`.

**File:** `packages/agentic/src/tools/create-block.ts`

**What to implement:**

Replace the placeholder with a working tool that:

1. Checks the static module index first (Tier 1 — rules engine, instant)
2. Checks the response cache (Tier 2 — block cache, instant)
3. Falls through to Claude API (Tier 3 — cloud, <3s)
4. Produces a confidence score artifact

```typescript
// packages/agentic/src/tools/create-block.ts
import { z } from 'zod';
import type { Tool, AgentContext, ModuleDefinition } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';
import { nanoid } from 'nanoid';

export const createBlockInputSchema = z.object({
  moduleName: z.string().min(1).describe('Fully qualified module name, e.g., pandas.read_csv'),
  moduleVersion: z.string().optional().describe('Package version, e.g., 2.1.0'),
  pipelineContext: z
    .object({
      nodeCount: z.number().int().min(0),
      edgeCount: z.number().int().min(0),
    })
    .optional(),
});

export const createBlockOutputSchema = z.object({
  moduleDefinition: z.object({
    id: z.string(),
    name: z.string(),
    displayName: z.string(),
    description: z.string(),
    category: z.string(),
    packageName: z.string(),
    defaultPorts: z.object({
      inputs: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          dataType: z.string(),
          required: z.boolean(),
          description: z.string().optional(),
        }),
      ),
      outputs: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          dataType: z.string(),
          required: z.boolean(),
          description: z.string().optional(),
        }),
      ),
    }),
    defaultParameters: z.array(z.any()).optional(),
    tags: z.array(z.string()).optional(),
  }),
  confidence: z.number().min(0).max(100),
  source: z.enum(['static', 'cache', 'ai-generated']),
});

type CreateBlockInput = z.infer<typeof createBlockInputSchema>;
type CreateBlockOutput = z.infer<typeof createBlockOutputSchema>;

/**
 * Creates this tool instance.
 * Dependencies are injected so the tool is testable with mocks.
 */
export const createCreateBlockTool = (deps: {
  staticModules: Map<string, ModuleDefinition>;
  aiService: {
    generateBlock: (params: {
      moduleName: string;
      moduleVersion?: string;
      context?: { nodeCount: number; edgeCount: number };
    }) => Promise<unknown>;
  };
  cache: {
    get: (key: string) => unknown | null;
    set: (key: string, data: unknown) => void;
    blockKey: (name: string, version?: string) => string;
  };
}): Tool => ({
  name: 'create_block',
  description:
    'Creates a new block on the canvas with AI-generated ports. ' +
    'Checks static module index first (instant), then cache, then AI. ' +
    'Returns a ModuleDefinition with ports, parameters, and confidence score.',
  inputSchema: createBlockInputSchema,
  outputSchema: createBlockOutputSchema,

  execute: async (input: CreateBlockInput, _context: AgentContext): Promise<CreateBlockOutput> => {
    const { moduleName, moduleVersion, pipelineContext } = input;

    // Tier 1: Static module index (instant, 100% confidence)
    const staticDef = deps.staticModules.get(moduleName);
    if (staticDef) {
      return {
        moduleDefinition: { ...staticDef },
        confidence: 100,
        source: 'static',
      };
    }

    // Tier 2: Response cache (instant, same confidence as when generated)
    const cacheKey = deps.cache.blockKey(moduleName, moduleVersion);
    const cached = deps.cache.get(cacheKey);
    if (cached) {
      return cached as CreateBlockOutput;
    }

    // Tier 3: AI generation (Claude API, <3s)
    const aiResult = await deps.aiService.generateBlock({
      moduleName,
      moduleVersion,
      context: pipelineContext,
    });

    // Calculate confidence score
    // Factors: has type stubs (high), port count reasonable (medium), in PyPI (base)
    const aiDef = aiResult as Record<string, unknown>;
    const ports = aiDef.defaultPorts as { inputs: unknown[]; outputs: unknown[] };
    const portCount = (ports?.inputs?.length ?? 0) + (ports?.outputs?.length ?? 0);

    let confidence = 60; // Base for AI-generated
    if (portCount > 0 && portCount <= 20) confidence += 15; // Reasonable port count
    if (aiDef.description && String(aiDef.description).length > 20) confidence += 10; // Good description
    if (aiDef.tags && Array.isArray(aiDef.tags) && aiDef.tags.length > 0) confidence += 5; // Has tags
    confidence = Math.min(confidence, 95); // AI never gets 100%

    const result: CreateBlockOutput = {
      moduleDefinition: {
        id: nanoid(10),
        ...(aiDef as Omit<CreateBlockOutput['moduleDefinition'], 'id'>),
      },
      confidence,
      source: 'ai-generated',
    };

    // Cache for next time
    deps.cache.set(cacheKey, result);

    return result;
  },
});
```

**Acceptance criteria:**

- [ ] Static modules return immediately with 100% confidence and source `'static'`
- [ ] Cached results return without API call
- [ ] Unknown modules call AI service and return AI-generated result
- [ ] Confidence score calculated: 60 base + 15 (ports) + 10 (description) + 5 (tags), max 95
- [ ] Result cached after AI generation
- [ ] IDs use `nanoid(10)`
- [ ] Input/output validated by Zod schemas
- [ ] Tests: 10+ cases (static hit, cache hit, AI fallback, confidence calc, schema validation)

**Commit:** `feat(agentic): implement create_block tool with 3-tier routing and confidence scoring`

---

### Task 9.3: ReAct Loop Core — `agent.ts`, `planner.ts`, `executor.ts`, `observer.ts`

**Why now:** The agentic core. This implements the reason→plan→act→observe loop from Dev Pipeline §2.1.

**File:** `packages/agentic/src/agent.ts`

**What to implement:**

```typescript
// packages/agentic/src/agent.ts
import type { Tool, AgentContext, ToolResult, Artifact } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';
import { nanoid } from 'nanoid';
import { createPlan, type AgentPlan } from './planner';
import { executeStep } from './executor';
import { observe, type Observation } from './observer';

/** Hard limits from copilot-instructions.md and agentic-layer.instructions.md */
const MAX_ITERATIONS = 10;
const STEP_TIMEOUT_MS = 5_000;

/** Result of a complete agent loop run */
export interface AgentLoopResult {
  readonly success: boolean;
  readonly iterations: number;
  readonly artifacts: Artifact[];
  readonly toolResults: ToolResult[];
  readonly finalOutput: unknown;
  readonly error?: string;
}

/**
 * Core ReAct loop implementation.
 *
 * Flow (from Dev Pipeline §2.1):
 * 1. REASON: Analyze the goal and context
 * 2. PLAN: Create a step-by-step execution plan
 * 3. ACT: Execute each step by calling tools
 * 4. OBSERVE: Evaluate the result — does it satisfy the goal?
 * 5. ITERATE: If observation says retry, revise plan and continue
 * 6. COMPLETE: Return final result with artifacts
 *
 * Constraints:
 * - Max 10 iterations (prevents infinite loops)
 * - 5s timeout per step (prevents hanging)
 * - On failure after max iterations, falls back gracefully
 */
export const runReActLoop = async (params: {
  goal: string;
  tools: Tool[];
  context: AgentContext;
  aiProvider: {
    generateBlock: (...args: unknown[]) => Promise<unknown>;
    validateConnection: (...args: unknown[]) => Promise<unknown>;
  };
}): Promise<AgentLoopResult> => {
  const { goal, tools, context } = params;
  const allToolResults: ToolResult[] = [];
  const allArtifacts: Artifact[] = [];

  let iterations = 0;
  let currentPlan: AgentPlan | null = null;

  try {
    // REASON + PLAN: Create initial execution plan
    currentPlan = await createPlan(goal, context, tools);

    // Execute plan steps with observation loop
    for (const step of currentPlan.steps) {
      if (iterations >= MAX_ITERATIONS) {
        return {
          success: false,
          iterations,
          artifacts: allArtifacts,
          toolResults: allToolResults,
          finalOutput: null,
          error: `Max iterations (${MAX_ITERATIONS}) reached`,
        };
      }

      iterations++;

      // ACT: Execute the step with timeout
      const toolResult = await Promise.race([
        executeStep(step, tools, context),
        new Promise<ToolResult>((_, reject) =>
          setTimeout(
            () => reject(new AIServiceError('Step timeout', 'STEP_TIMEOUT')),
            STEP_TIMEOUT_MS,
          ),
        ),
      ]);

      allToolResults.push(toolResult);

      // OBSERVE: Evaluate the result
      const observation = await observe(toolResult, step, context);

      if (!observation.success && observation.shouldRetry) {
        // Re-plan if the observation says we need to adjust
        if (iterations < MAX_ITERATIONS) {
          currentPlan = await createPlan(
            `${goal} (retry: ${observation.reason})`,
            { ...context, previousResults: allToolResults },
            tools,
          );
          // Continue with the new plan's remaining steps
          continue;
        }
      }

      if (!observation.success && !observation.shouldRetry) {
        // Non-recoverable failure
        return {
          success: false,
          iterations,
          artifacts: allArtifacts,
          toolResults: allToolResults,
          finalOutput: toolResult.output,
          error: observation.reason,
        };
      }
    }

    // COMPLETE: All steps executed successfully
    const finalOutput =
      allToolResults.length > 0 ? allToolResults[allToolResults.length - 1].output : null;

    return {
      success: true,
      iterations,
      artifacts: allArtifacts,
      toolResults: allToolResults,
      finalOutput,
    };
  } catch (error) {
    // Graceful degradation: if loop fails entirely, return what we have
    return {
      success: false,
      iterations,
      artifacts: allArtifacts,
      toolResults: allToolResults,
      finalOutput: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};
```

**File:** `packages/agentic/src/planner.ts`

```typescript
// packages/agentic/src/planner.ts
import type { Tool, AgentContext } from '@flowcode/types';
import { nanoid } from 'nanoid';

/** A single step in an agent's execution plan */
export interface PlanStep {
  readonly id: string;
  readonly toolName: string;
  readonly input: Record<string, unknown>;
  readonly description: string;
  readonly order: number;
}

/** The full plan produced by the planner */
export interface AgentPlan {
  readonly id: string;
  readonly goal: string;
  readonly steps: PlanStep[];
  readonly reasoning: string;
  readonly createdAt: string;
}

/**
 * Creates an execution plan for a given goal.
 *
 * For Phase 1B, planning is deterministic (rule-based):
 * - "generate block for X" → [create_block(X)]
 * - "validate connection X→Y" → [validate_connection(X, Y)]
 * - "fix connection X→Y" → [suggest_fix(X, Y), create_block(?), connect_ports(?)]
 *
 * Phase 2A upgrades this to use the AI for NL→plan conversion.
 */
export const createPlan = async (
  goal: string,
  context: AgentContext,
  availableTools: Tool[],
): Promise<AgentPlan> => {
  const toolNames = new Set(availableTools.map((t) => t.name));
  const steps: PlanStep[] = [];

  // Rule-based planning for Phase 1B tasks
  const goalLower = goal.toLowerCase();

  if (goalLower.includes('generate block') || goalLower.includes('create block')) {
    // Extract module name from goal
    const moduleMatch =
      goal.match(/for\s+["']?([^"']+?)["']?\s*$/i) ?? goal.match(/block\s+["']?([^"']+?)["']?/i);
    const moduleName = moduleMatch?.[1]?.trim() ?? '';

    if (toolNames.has('create_block')) {
      steps.push({
        id: nanoid(10),
        toolName: 'create_block',
        input: { moduleName },
        description: `Generate block definition for ${moduleName}`,
        order: 0,
      });
    }
  }

  if (goalLower.includes('validate connection') || goalLower.includes('check connection')) {
    if (toolNames.has('validate_connection')) {
      steps.push({
        id: nanoid(10),
        toolName: 'validate_connection',
        input: (context as Record<string, unknown>).connectionData ?? {},
        description: 'Validate the connection between ports',
        order: 0,
      });
    }
  }

  if (goalLower.includes('fix') || goalLower.includes('suggest fix')) {
    if (toolNames.has('suggest_fix')) {
      steps.push({
        id: nanoid(10),
        toolName: 'suggest_fix',
        input: (context as Record<string, unknown>).connectionData ?? {},
        description: 'Suggest a fix for the invalid connection',
        order: 0,
      });
    }
  }

  return {
    id: nanoid(10),
    goal,
    steps,
    reasoning:
      steps.length > 0
        ? `Identified ${steps.length} step(s) to achieve: ${goal}`
        : `No applicable tools found for goal: ${goal}`,
    createdAt: new Date().toISOString(),
  };
};
```

**File:** `packages/agentic/src/executor.ts`

```typescript
// packages/agentic/src/executor.ts
import type { Tool, AgentContext, ToolResult } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';
import { executeToolSafe } from './tools/tool-registry';
import type { PlanStep } from './planner';

/**
 * Executes a single plan step by finding and invoking the correct tool.
 */
export const executeStep = async (
  step: PlanStep,
  tools: Tool[],
  context: AgentContext,
): Promise<ToolResult> => {
  const tool = tools.find((t) => t.name === step.toolName);

  if (!tool) {
    return {
      toolName: step.toolName,
      success: false,
      output: null,
      error: `Tool not found: ${step.toolName}`,
      durationMs: 0,
    };
  }

  return executeToolSafe(tool, step.input, context);
};
```

**File:** `packages/agentic/src/observer.ts`

```typescript
// packages/agentic/src/observer.ts
import type { ToolResult } from '@flowcode/types';
import type { PlanStep } from './planner';
import type { AgentContext } from '@flowcode/types';

/** Observation from evaluating a tool result */
export interface Observation {
  readonly success: boolean;
  readonly shouldRetry: boolean;
  readonly reason: string;
}

/**
 * Evaluates a tool result and decides whether to continue, retry, or fail.
 *
 * Phase 1B observation is simple (rule-based):
 * - Tool succeeded → success, no retry
 * - Tool failed with transient error → shouldRetry = true
 * - Tool failed with permanent error → shouldRetry = false
 *
 * Phase 2A upgrades this to use AI for semantic observation.
 */
export const observe = async (
  result: ToolResult,
  _step: PlanStep,
  _context: AgentContext,
): Promise<Observation> => {
  if (result.success) {
    return {
      success: true,
      shouldRetry: false,
      reason: `Tool ${result.toolName} completed successfully in ${result.durationMs}ms`,
    };
  }

  // Classify error as transient (retryable) or permanent
  const errorMsg = result.error ?? '';
  const isTransient =
    errorMsg.includes('timeout') ||
    errorMsg.includes('rate limit') ||
    errorMsg.includes('STEP_TIMEOUT') ||
    errorMsg.includes('AI_RATE_LIMITED');

  return {
    success: false,
    shouldRetry: isTransient,
    reason: result.error ?? `Tool ${result.toolName} failed with unknown error`,
  };
};
```

**Acceptance criteria:**

- [ ] `runReActLoop({ goal: 'generate block for pandas.read_csv', tools, context })` creates plan → executes → returns result
- [ ] Max 10 iterations enforced — returns error after limit
- [ ] 5s timeout per step — times out slow tools
- [ ] Transient errors (timeout, rate limit) trigger retry with re-plan
- [ ] Permanent errors return immediately with `shouldRetry: false`
- [ ] Graceful degradation: catches all exceptions, returns partial results
- [ ] `createPlan` produces correct steps for block gen, validation, and fix goals
- [ ] `executeStep` finds tool by name, calls `executeToolSafe`
- [ ] `observe` classifies errors as transient or permanent
- [ ] Tests: 20+ cases across all 4 files (happy path, max iterations, timeout, retry, plan parsing, observation logic)

**Commit:** `feat(agentic): implement ReAct loop with planner, executor, and observer`

---

### Task 9.4: Confidence Score Artifact Creator

**File:** `packages/agentic/src/artifacts/confidence-score.ts`

**What to implement:**

```typescript
// packages/agentic/src/artifacts/confidence-score.ts
import type { Artifact } from '@flowcode/types';
import { nanoid } from 'nanoid';

interface ConfidenceScoreData {
  readonly score: number; // 0-100
  readonly factors: {
    readonly hasTypeStubs: boolean;
    readonly inKnowledgeBase: boolean;
    readonly portCountReasonable: boolean;
    readonly hasDescription: boolean;
  };
  readonly source: 'static' | 'cache' | 'ai-generated';
}

/**
 * Creates a confidence score artifact for an AI-generated block.
 *
 * Display rules (from Dev Pipeline §8, task 35):
 * - ≥80%: Green badge — high confidence
 * - ≥50%: Yellow badge — medium confidence
 * - <50%: Red badge — low confidence, prompt user to verify
 */
export const createConfidenceScoreArtifact = (params: {
  nodeId: string;
  score: number;
  source: 'static' | 'cache' | 'ai-generated';
  factors: ConfidenceScoreData['factors'];
}): Artifact => ({
  id: nanoid(10),
  type: 'confidence-score',
  createdAt: new Date().toISOString(),
  relatedNodeIds: [params.nodeId],
  relatedEdgeIds: [],
  data: {
    score: params.score,
    factors: params.factors,
    source: params.source,
  },
  status: 'completed',
});

/**
 * Returns the badge color for a confidence score.
 */
export const getConfidenceBadgeColor = (score: number): 'green' | 'yellow' | 'red' => {
  if (score >= 80) return 'green';
  if (score >= 50) return 'yellow';
  return 'red';
};
```

**Acceptance criteria:**

- [ ] `createConfidenceScoreArtifact()` returns properly shaped `Artifact` with type `'confidence-score'`
- [ ] ID uses `nanoid(10)`
- [ ] `getConfidenceBadgeColor(85)` returns `'green'`, `(60)` → `'yellow'`, `(30)` → `'red'`
- [ ] Tests: 6+ cases

**Commit:** `feat(agentic): implement confidence score artifact creator`

---

### Task 9.5: Validation Report Artifact Creator

**File:** `packages/agentic/src/artifacts/validation-report.ts`

**What to implement:**

```typescript
// packages/agentic/src/artifacts/validation-report.ts
import type { Artifact } from '@flowcode/types';
import { nanoid } from 'nanoid';

interface ValidationReportData {
  readonly level: 'ok' | 'warning' | 'error';
  readonly message: string;
  readonly suggestedFix: string | null;
  readonly sourcePort: { name: string; dataType: string };
  readonly targetPort: { name: string; dataType: string };
  readonly confidence: number;
  readonly tier: 'rules' | 'local' | 'cloud';
}

/**
 * Creates a validation report artifact for a connection.
 *
 * Display (from Dev Pipeline §8, task 40):
 * - Shown as tooltip on the edge
 * - Shown in the artifact panel at bottom
 */
export const createValidationReportArtifact = (params: {
  edgeId: string;
  sourceNodeId: string;
  targetNodeId: string;
  report: ValidationReportData;
}): Artifact => ({
  id: nanoid(10),
  type: 'validation-report',
  createdAt: new Date().toISOString(),
  relatedNodeIds: [params.sourceNodeId, params.targetNodeId],
  relatedEdgeIds: [params.edgeId],
  data: params.report,
  status: 'completed',
});
```

**Acceptance criteria:**

- [ ] Returns properly shaped `Artifact` with type `'validation-report'`
- [ ] Related to both source and target nodes via `relatedNodeIds`
- [ ] Related to the edge via `relatedEdgeIds`
- [ ] Tests: 4+ cases

**Commit:** `feat(agentic): implement validation report artifact creator`

---

### Task 9.6: Artifact Store (Zustand)

**File:** `apps/web/src/stores/artifact-store.ts` (NEW)

**What to implement:**

```typescript
// apps/web/src/stores/artifact-store.ts
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { Artifact } from '@flowcode/types';

interface ArtifactState {
  artifacts: Map<string, Artifact>;
  selectedArtifactId: string | null;
}

interface ArtifactActions {
  createArtifact: (artifact: Artifact) => void;
  removeArtifact: (id: string) => void;
  clearArtifacts: () => void;
  selectArtifact: (id: string | null) => void;
  getArtifactsForNode: (nodeId: string) => Artifact[];
  getArtifactsForEdge: (edgeId: string) => Artifact[];
  getArtifactsByType: (type: Artifact['type']) => Artifact[];
}

export const useArtifactStore = create<ArtifactState & ArtifactActions>()(
  immer((set, get) => ({
    artifacts: new Map(),
    selectedArtifactId: null,

    createArtifact: (artifact) =>
      set((state) => {
        state.artifacts.set(artifact.id, artifact);
      }),

    removeArtifact: (id) =>
      set((state) => {
        state.artifacts.delete(id);
        if (state.selectedArtifactId === id) {
          state.selectedArtifactId = null;
        }
      }),

    clearArtifacts: () =>
      set((state) => {
        state.artifacts.clear();
        state.selectedArtifactId = null;
      }),

    selectArtifact: (id) =>
      set((state) => {
        state.selectedArtifactId = id;
      }),

    getArtifactsForNode: (nodeId) => {
      const { artifacts } = get();
      return Array.from(artifacts.values()).filter((a) => a.relatedNodeIds.includes(nodeId));
    },

    getArtifactsForEdge: (edgeId) => {
      const { artifacts } = get();
      return Array.from(artifacts.values()).filter((a) => a.relatedEdgeIds.includes(edgeId));
    },

    getArtifactsByType: (type) => {
      const { artifacts } = get();
      return Array.from(artifacts.values()).filter((a) => a.type === type);
    },
  })),
);
```

**Acceptance criteria:**

- [ ] One store per domain rule — artifacts get their own store (not canvas-store)
- [ ] Uses `immer` middleware
- [ ] `createArtifact` adds to map; `removeArtifact` removes and clears selection if needed
- [ ] `getArtifactsForNode(nodeId)` filters by `relatedNodeIds`
- [ ] `getArtifactsForEdge(edgeId)` filters by `relatedEdgeIds`
- [ ] `getArtifactsByType('confidence-score')` returns only that type
- [ ] Tests: 10+ cases (CRUD, selectors, node/edge queries, type queries)

**Commit:** `feat(canvas): create artifact-store with Zustand + immer`

---

### Task 9.7: Confidence Badge on BlockNode

**File:** `apps/web/src/components/canvas/BlockNode.tsx`

**What to implement:** Wire the confidence badge slot (created in Phase 1A) to display real confidence scores from the artifact store.

```typescript
// Inside BlockNode.tsx — add to the component body

// Hook into artifact store
const getArtifactsForNode = useArtifactStore((s) => s.getArtifactsForNode);
const confidenceArtifacts = getArtifactsForNode(id).filter(
  (a) => a.type === 'confidence-score',
);
const latestConfidence = confidenceArtifacts[confidenceArtifacts.length - 1];

// In the render, replace the confidence badge slot:
{latestConfidence && (
  <div data-slot="confidence-badge" className="absolute -top-2 -right-2">
    <ConfidenceBadge
      score={(latestConfidence.data as { score: number }).score}
      source={(latestConfidence.data as { source: string }).source}
    />
  </div>
)}
```

**File:** `apps/web/src/components/canvas/ConfidenceBadge.tsx` (NEW)

```typescript
// apps/web/src/components/canvas/ConfidenceBadge.tsx
import { getConfidenceBadgeColor } from '@flowcode/agentic';

interface ConfidenceBadgeProps {
  readonly score: number;
  readonly source: 'static' | 'cache' | 'ai-generated';
}

const BADGE_COLORS = {
  green: 'bg-emerald-500 text-white',
  yellow: 'bg-amber-400 text-gray-900',
  red: 'bg-red-500 text-white',
} as const;

export const ConfidenceBadge = ({ score, source }: ConfidenceBadgeProps) => {
  const color = getConfidenceBadgeColor(score);

  return (
    <div
      className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${BADGE_COLORS[color]}`}
      title={`AI Confidence: ${score}% (${source})`}
    >
      <span>{score}%</span>
    </div>
  );
};
```

**Acceptance criteria:**

- [ ] BlockNode shows confidence badge when artifact exists
- [ ] Badge color: green ≥80%, yellow ≥50%, red <50%
- [ ] Tooltip shows score and source
- [ ] No badge when no confidence artifact exists
- [ ] Tests: 4+ cases

**Commit:** `feat(canvas): wire confidence badge to BlockNode with artifact store`

---

### Task 9.8: Week 9 Tests & Gate Check

**Gate check — all must pass before Week 10:**

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 212+ (Week 8) + 48+ (Week 9) = 260+ tests passing
- [ ] `pnpm lint` — 0 errors
- [ ] ReAct loop completes a `create_block` goal with mocked AI
- [ ] Confidence badges show on blocks with AI-generated definitions
- [ ] Artifact store works with React components
- [ ] `create_block` tool handles all 3 tiers (static, cache, AI)

**Commit:** `test(agentic): add comprehensive tests for ReAct loop, tools, and artifact store`

---

## 4. Week 10: Connection Validation, Artifacts & PyPI Discovery

**Goal:** Build the agentic connection validation system, artifact display components, PyPI dynamic module discovery, and the "Dynamic" badge. After this week, connections get semantic AI validation with visual reports, and users can search for any Python package via PyPI.

---

### Task 10.1: Implement `validate_connection` Tool

**File:** `packages/agentic/src/tools/validate-connection.ts`

**What to implement:**

```typescript
// packages/agentic/src/tools/validate-connection.ts
import { z } from 'zod';
import type { Tool, AgentContext } from '@flowcode/types';
import { classifyConnectionTask, AI_TASK } from '@flowcode/ai-client';

// Zod schemas already exist in the placeholder — enhance the execute function

/**
 * Connection validation with 3-tier routing:
 * 1. RULES (instant): exact type match, 'any' match, known safe conversions
 * 2. LOCAL (<200ms): Phase 3A — ambiguous type analysis
 * 3. CLOUD (<3s): semantic analysis via Claude API
 */
export const createValidateConnectionTool = (deps: {
  aiService: { validateConnection: (params: unknown) => Promise<unknown> };
  typeCompatMatrix: Map<string, { level: string; message: string }>;
}): Tool => ({
  name: 'validate_connection',
  description:
    'Validates whether a connection between two ports is semantically valid. ' +
    'Uses rules engine for simple type checks, Claude API for semantic analysis.',
  inputSchema: validateConnectionInputSchema,
  outputSchema: validateConnectionOutputSchema,

  execute: async (input: unknown, _context: AgentContext) => {
    const parsed = input as {
      sourcePortType: string;
      targetPortType: string;
      sourceBlock: { displayName: string; moduleName: string };
      targetBlock: { displayName: string; moduleName: string };
      sourcePort: { name: string; dataType: string; description?: string };
      targetPort: { name: string; dataType: string; description?: string };
    };

    // Tier 1: Rules engine — check type compatibility matrix
    const task = classifyConnectionTask(parsed.sourcePortType, parsed.targetPortType);

    if (task === AI_TASK.VALIDATE_CONNECTION_SIMPLE) {
      const key = `${parsed.sourcePortType}→${parsed.targetPortType}`;
      const rule = deps.typeCompatMatrix.get(key);

      if (rule) {
        return {
          level: rule.level,
          message: rule.message,
          suggestedFix: null,
          confidence: 1.0,
          tier: 'rules',
        };
      }

      // Same type or 'any' — always OK
      if (
        parsed.sourcePortType === parsed.targetPortType ||
        parsed.sourcePortType === 'any' ||
        parsed.targetPortType === 'any'
      ) {
        return {
          level: 'ok',
          message: 'Port types are compatible.',
          suggestedFix: null,
          confidence: 1.0,
          tier: 'rules',
        };
      }
    }

    // Tier 3: Cloud AI — semantic analysis
    const aiResult = await deps.aiService.validateConnection({
      sourceBlock: parsed.sourceBlock,
      sourcePort: parsed.sourcePort,
      targetBlock: parsed.targetBlock,
      targetPort: parsed.targetPort,
    });

    return {
      ...(aiResult as Record<string, unknown>),
      tier: 'cloud',
    };
  },
});
```

**Acceptance criteria:**

- [ ] Same-type connections return `'ok'` from rules engine instantly
- [ ] `'any'` on either side returns `'ok'` from rules engine
- [ ] Known safe conversions (number→string, etc.) handled by rules
- [ ] Complex mismatches route to cloud AI for semantic analysis
- [ ] Result includes `tier` field indicating which tier handled it
- [ ] Tests: 12+ cases (rules hits, cloud fallthrough, edge cases)

**Commit:** `feat(agentic): implement validate_connection tool with 3-tier routing`

---

### Task 10.2: Implement `suggest_fix` Tool

**File:** `packages/agentic/src/tools/suggest-fix.ts`

**What to implement:** When validation returns an error, this tool suggests a fix. Clicking the fix triggers a **mini ReAct loop** (Dev Pipeline §8, task 41).

```typescript
// packages/agentic/src/tools/suggest-fix.ts
import { z } from 'zod';
import type { Tool, AgentContext } from '@flowcode/types';

export const createSuggestFixTool = (deps: {
  aiService: { suggestFix: (params: unknown) => Promise<unknown> };
}): Tool => ({
  name: 'suggest_fix',
  description:
    'Suggests a fix for an invalid connection. Can propose adding an intermediate block, ' +
    'changing a parameter, or using a different port.',
  inputSchema: suggestFixInputSchema,
  outputSchema: suggestFixOutputSchema,

  execute: async (input: unknown, _context: AgentContext) => {
    const parsed = input as {
      sourceBlock: string;
      sourcePort: string;
      sourcePortType: string;
      targetBlock: string;
      targetPort: string;
      targetPortType: string;
      validationMessage: string;
    };

    const result = await deps.aiService.suggestFix(parsed);
    return result;
  },
});
```

**Acceptance criteria:**

- [ ] Returns fix suggestion with `fixType` (add-intermediate-block, change-parameter, use-different-port)
- [ ] Includes `intermediateModule` when fix is add-block
- [ ] Tests: 6+ cases

**Commit:** `feat(agentic): implement suggest_fix tool`

---

### Task 10.3: Artifact Display Components

**Directory:** `apps/web/src/components/artifacts/`

**Files to create:**

```
apps/web/src/components/artifacts/
├── ArtifactPanel.tsx           # Container for artifact list in bottom panel
├── ValidationReportCard.tsx    # Card showing validation result
├── ConfidenceScoreCard.tsx     # Card showing confidence details
└── ArtifactList.tsx            # Scrollable list of artifacts
```

**What to implement — `ArtifactPanel.tsx`:**

```typescript
// apps/web/src/components/artifacts/ArtifactPanel.tsx
import { useArtifactStore } from '../../stores/artifact-store';
import { ArtifactList } from './ArtifactList';

export const ArtifactPanel = () => {
  const artifacts = useArtifactStore((s) => Array.from(s.artifacts.values()));
  const selectedId = useArtifactStore((s) => s.selectedArtifactId);
  const selectArtifact = useArtifactStore((s) => s.selectArtifact);

  if (artifacts.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-tertiary text-sm">
        No artifacts yet. AI-generated blocks and validated connections will appear here.
      </div>
    );
  }

  return (
    <ArtifactList
      artifacts={artifacts}
      selectedId={selectedId}
      onSelect={selectArtifact}
    />
  );
};
```

**What to implement — `ValidationReportCard.tsx`:**

```typescript
// apps/web/src/components/artifacts/ValidationReportCard.tsx
import type { Artifact } from '@flowcode/types';

interface ValidationReportCardProps {
  readonly artifact: Artifact;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}

const LEVEL_STYLES = {
  ok: 'border-emerald-500 bg-emerald-50',
  warning: 'border-amber-500 bg-amber-50',
  error: 'border-red-500 bg-red-50',
} as const;

const LEVEL_ICONS = {
  ok: '✓',
  warning: '⚠',
  error: '✕',
} as const;

export const ValidationReportCard = ({
  artifact,
  selected,
  onSelect,
}: ValidationReportCardProps) => {
  const data = artifact.data as {
    level: 'ok' | 'warning' | 'error';
    message: string;
    suggestedFix: string | null;
  };

  return (
    <button
      className={`w-full rounded-lg border-l-4 p-3 text-left text-sm transition-colors
        ${LEVEL_STYLES[data.level]}
        ${selected ? 'ring-2 ring-accent-primary' : ''}`}
      onClick={() => onSelect(artifact.id)}
    >
      <div className="flex items-center gap-2 font-medium">
        <span>{LEVEL_ICONS[data.level]}</span>
        <span>Connection Validation</span>
      </div>
      <p className="mt-1 text-secondary">{data.message}</p>
      {data.suggestedFix && (
        <p className="mt-2 text-xs text-accent-primary">
          Suggested fix: {data.suggestedFix}
        </p>
      )}
    </button>
  );
};
```

**Acceptance criteria:**

- [ ] `ArtifactPanel` shows empty state when no artifacts exist
- [ ] `ArtifactPanel` renders list of artifacts when available
- [ ] `ValidationReportCard` shows colored border by validation level (green/amber/red)
- [ ] `ConfidenceScoreCard` shows score with badge color
- [ ] Clicking an artifact selects it (ring highlight)
- [ ] Components wired into AppShell's "Artifacts" tab
- [ ] Tests: 6+ rendering tests

**Commit:** `feat(canvas): build artifact display components for bottom panel`

---

### Task 10.4: PyPI Dynamic Module Discovery

**File:** `apps/web/src/hooks/use-module-search.ts` (MODIFY)
**File:** `apps/web/src/components/panels/ModuleSearch.tsx` (MODIFY)

**What to implement:** When the static module index has no match, fall back to querying the PyPI JSON API (Dev Pipeline §8, task 38).

```typescript
// Add to use-module-search.ts

/**
 * Searches PyPI for a package when not in the static index.
 * Uses the PyPI JSON API: https://pypi.org/pypi/{package}/json
 */
const searchPyPI = async (query: string): Promise<PyPIResult | null> => {
  try {
    const response = await fetch(`/api/pypi/search/${encodeURIComponent(query)}`);
    if (!response.ok) return null;

    const data = await response.json();
    return {
      name: data.info.name,
      version: data.info.version,
      description: data.info.summary,
      found: true,
    };
  } catch {
    return null;
  }
};

interface PyPIResult {
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly found: boolean;
}

// Enhance the existing search hook:
// 1. Search static index first (instant)
// 2. If no match and query.length >= 3, search PyPI (with debounce)
// 3. Show "Searching PyPI..." loading indicator
// 4. When PyPI result selected, call create_block tool to generate ModuleDefinition
```

**What to implement — PyPI API proxy route:**

```typescript
// apps/api/src/routes/pypi-routes.ts (NEW)
import type { FastifyInstance } from 'fastify';

export const registerPypiRoutes = async (app: FastifyInstance): Promise<void> => {
  // GET /api/pypi/search/:package
  app.get('/api/pypi/search/:package', async (request, reply) => {
    const { package: packageName } = request.params as { package: string };

    try {
      const response = await fetch(`https://pypi.org/pypi/${encodeURIComponent(packageName)}/json`);

      if (!response.ok) {
        return reply.status(404).send({
          success: false,
          error: {
            code: 'PACKAGE_NOT_FOUND',
            message: `Package '${packageName}' not found on PyPI`,
          },
        });
      }

      const data = await response.json();
      return reply.send({ success: true, data: { info: data.info } });
    } catch {
      return reply.status(502).send({
        success: false,
        error: { code: 'PYPI_ERROR', message: 'Failed to query PyPI' },
      });
    }
  });
};
```

**Acceptance criteria:**

- [ ] Static module search returns results instantly (no change)
- [ ] When no static match, PyPI search triggers after debounce
- [ ] "Searching PyPI..." indicator shown during PyPI query
- [ ] PyPI results show package name, version, description
- [ ] Selecting a PyPI result calls `create_block` → AI generates `ModuleDefinition`
- [ ] Generated `ModuleDefinition` cached so AI only called once per package+version
- [ ] API proxy route handles 404 (package not found) and errors gracefully
- [ ] Tests: 10+ cases (static hit, PyPI fallback, PyPI not found, network error)

**Commit:** `feat(canvas): add PyPI dynamic module discovery with AI block generation`

---

### Task 10.5: "Dynamic" Badge on PyPI-Generated Blocks

**File:** `apps/web/src/components/canvas/BlockNode.tsx`

**What to implement:** Show a "Dynamic" label badge on blocks generated from PyPI (distinct from curated static modules per Dev Pipeline §8, task 38).

```typescript
// Inside BlockNode — alongside the confidence badge
{source === 'ai-generated' && (
  <div className="absolute -top-2 left-2">
    <span className="rounded-full bg-indigo-500 px-2 py-0.5 text-xs font-medium text-white">
      Dynamic
    </span>
  </div>
)}
```

**Acceptance criteria:**

- [ ] PyPI-generated blocks show "Dynamic" badge
- [ ] Static curated blocks do NOT show "Dynamic" badge
- [ ] Badge visible alongside confidence badge without overlap

**Commit:** `feat(canvas): add Dynamic badge for PyPI-generated blocks`

---

### Task 10.6: Wire Artifacts Tab in AppShell

**File:** `apps/web/src/components/layout/AppShell.tsx`

**What to implement:** The Artifacts tab in the bottom panel was created as empty in Phase 1A. Wire it to the `ArtifactPanel` component.

```typescript
// In AppShell.tsx, replace the empty artifact panel content with:
import { ArtifactPanel } from '../artifacts/ArtifactPanel';

// In the bottom panel tabs, for the "Artifacts" tab:
{activeTab === 'artifacts' && <ArtifactPanel />}
```

**Acceptance criteria:**

- [ ] "Artifacts" tab shows `ArtifactPanel` component
- [ ] AI operations populate the panel with real artifacts
- [ ] Selecting an artifact highlights related nodes/edges on canvas

**Commit:** `feat(canvas): wire artifact panel into AppShell bottom tabs`

---

### Task 10.7: Week 10 Tests & Gate Check

**Gate check — all must pass before Week 11:**

- [ ] `pnpm build` — all workspaces build
- [ ] `pnpm test` — 260+ (Week 9) + 40+ (Week 10) = 300+ tests passing
- [ ] `pnpm lint` — 0 errors
- [ ] `validate_connection` handles rules tier (instant) and cloud tier (mocked)
- [ ] Artifact panel shows validation reports and confidence scores
- [ ] PyPI search returns results for packages not in static index
- [ ] "Dynamic" badge shows on AI-generated blocks

**Commit:** `test(canvas): add tests for validation tools, artifact components, and PyPI discovery`

---

## 5. Week 11: Quota System & Integration Polish

**Goal:** Implement per-user API quota management (rate-limiter middleware, quota service, quota UI), wire the complete end-to-end flow, and polish the integration. After this week, Phase 1B is complete.

---

### Task 11.1: Quota Service

**File:** `apps/api/src/services/quota-service.ts`

**What to implement:**

```typescript
// apps/api/src/services/quota-service.ts
// Framework-agnostic — no Fastify objects

import type { QuotaTier, QuotaUsage } from '@flowcode/types';
import { QuotaExceededError } from '@flowcode/types';

/** Daily token limits per tier (from Dev Pipeline §8) */
const TIER_LIMITS: Record<string, number> = {
  free: 5_000,
  pro: 50_000,
  team: 200_000,
  'self-hosted': Infinity, // BYOK — unlimited
} as const;

interface QuotaServiceDeps {
  /** Database access for persistent quota tracking */
  readonly db: {
    getQuotaUsage: (userId: string) => Promise<QuotaUsage | null>;
    updateQuotaUsage: (userId: string, tokensUsed: number) => Promise<void>;
    resetQuotaIfExpired: (userId: string) => Promise<void>;
  };
  /** Optional Redis for caching (falls back to DB) */
  readonly cache?: {
    get: (key: string) => Promise<string | null>;
    set: (key: string, value: string, ttlSeconds: number) => Promise<void>;
  };
}

export const createQuotaService = (deps: QuotaServiceDeps) => {
  const CACHE_TTL_SECONDS = 60; // Cache quota for 1 minute

  return {
    /**
     * Checks if a user has remaining quota for an AI operation.
     * @throws QuotaExceededError if quota is exhausted
     */
    async checkQuota(userId: string, tier: string): Promise<QuotaUsage> {
      // Reset expired periods
      await deps.db.resetQuotaIfExpired(userId);

      // Check cache first
      if (deps.cache) {
        const cached = await deps.cache.get(`quota:${userId}`);
        if (cached) {
          const usage = JSON.parse(cached) as QuotaUsage;
          if (usage.tokensUsed >= usage.tokensLimit) {
            throw new QuotaExceededError(usage.tokensUsed, usage.tokensLimit, usage.periodEnd);
          }
          return usage;
        }
      }

      // Fetch from database
      const usage = await deps.db.getQuotaUsage(userId);
      const limit = TIER_LIMITS[tier] ?? TIER_LIMITS.free;

      const currentUsage: QuotaUsage = usage ?? {
        tokensUsed: 0,
        tokensLimit: limit,
        tier: tier as QuotaTier,
        periodStart: new Date().toISOString(),
        periodEnd: new Date(Date.now() + 86_400_000).toISOString(), // +24h
      };

      // Cache the result
      if (deps.cache) {
        await deps.cache.set(`quota:${userId}`, JSON.stringify(currentUsage), CACHE_TTL_SECONDS);
      }

      if (currentUsage.tokensUsed >= currentUsage.tokensLimit) {
        throw new QuotaExceededError(
          currentUsage.tokensUsed,
          currentUsage.tokensLimit,
          currentUsage.periodEnd,
        );
      }

      return currentUsage;
    },

    /**
     * Records token usage after an AI operation completes.
     * Called with actual tokens from Claude API response metadata.
     */
    async recordUsage(userId: string, tokensConsumed: number): Promise<void> {
      await deps.db.updateQuotaUsage(userId, tokensConsumed);

      // Invalidate cache so next check gets fresh data
      if (deps.cache) {
        await deps.cache.set(`quota:${userId}`, '', 0);
      }
    },

    /**
     * Gets current quota usage for display in the UI.
     */
    async getUsage(userId: string): Promise<QuotaUsage> {
      await deps.db.resetQuotaIfExpired(userId);
      const usage = await deps.db.getQuotaUsage(userId);
      return (
        usage ?? {
          tokensUsed: 0,
          tokensLimit: TIER_LIMITS.free,
          tier: 'free' as QuotaTier,
          periodStart: new Date().toISOString(),
          periodEnd: new Date(Date.now() + 86_400_000).toISOString(),
        }
      );
    },
  };
};
```

**Acceptance criteria:**

- [ ] `checkQuota` returns usage if within limits
- [ ] `checkQuota` throws `QuotaExceededError` when tokens exhausted
- [ ] `recordUsage` updates DB and invalidates cache
- [ ] Free tier limit is 5,000 tokens, Pro is 50,000, Team is 200,000
- [ ] Self-hosted tier has no limit (Infinity)
- [ ] Redis cache used when available, falls back to DB
- [ ] Tests: 10+ cases (within limit, exceeded, cache hit, cache miss, tier limits, reset)

**Commit:** `feat(api): implement quota service with per-user token tracking and tier limits`

---

### Task 11.2: Rate Limiter Middleware

**File:** `apps/api/src/middleware/rate-limiter.ts`

**What to implement:**

```typescript
// apps/api/src/middleware/rate-limiter.ts
import type { FastifyRequest, FastifyReply } from 'fastify';
import { QuotaExceededError } from '@flowcode/types';

/**
 * Fastify preHandler middleware that checks user quota before AI operations.
 *
 * From Dev Pipeline §8, tasks 43-46:
 * 1. Every AI API call passes through this middleware BEFORE the AI service
 * 2. Checks remaining quota in PostgreSQL (Redis-cached)
 * 3. If quota remains: allow the call
 * 4. If exceeded: return 429 with clear message + upgrade link
 *
 * Applied ONLY to /api/ai/* routes.
 */
export const createRateLimiter = (deps: {
  quotaService: {
    checkQuota: (userId: string, tier: string) => Promise<unknown>;
    recordUsage: (userId: string, tokens: number) => Promise<void>;
  };
}) => {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    // Extract user from auth (placeholder — auth is Phase 3B)
    const userId = (request.headers['x-user-id'] as string) ?? 'anonymous';
    const tier = (request.headers['x-user-tier'] as string) ?? 'free';

    try {
      await deps.quotaService.checkQuota(userId, tier);
    } catch (error) {
      if (error instanceof QuotaExceededError) {
        return reply.status(429).send({
          success: false,
          error: {
            code: 'QUOTA_EXCEEDED',
            message: `You've used ${error.tokensUsed} of ${error.tokensLimit} AI tokens this period. Resets on ${error.resetTimestamp}.`,
            tokensUsed: error.tokensUsed,
            tokensLimit: error.tokensLimit,
            resetTimestamp: error.resetTimestamp,
          },
        });
      }
      throw error;
    }
  };
};

/**
 * After-handler to record actual tokens consumed.
 * Reads token count from the response body (set by the AI service).
 */
export const createUsageRecorder = (deps: {
  quotaService: {
    recordUsage: (userId: string, tokens: number) => Promise<void>;
  };
}) => {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const userId = (request.headers['x-user-id'] as string) ?? 'anonymous';

    // The AI route handler stores tokensUsed in request context
    const tokensUsed = (request as Record<string, unknown>).tokensUsed as number | undefined;
    if (tokensUsed && tokensUsed > 0) {
      await deps.quotaService.recordUsage(userId, tokensUsed);
    }
  };
};
```

**Acceptance criteria:**

- [ ] Middleware runs before all `/api/ai/*` routes
- [ ] Within-quota requests pass through to handler
- [ ] Over-quota requests return `429` with `QUOTA_EXCEEDED` code and clear message
- [ ] Response includes `tokensUsed`, `tokensLimit`, `resetTimestamp`
- [ ] After-handler records actual token usage from Claude response metadata
- [ ] Tests: 8+ cases (within quota, exceeded, anonymous user, recording)

**Commit:** `feat(api): implement rate-limiter middleware with quota enforcement`

---

### Task 11.3: Quota Store (Frontend)

**File:** `apps/web/src/stores/quota-store.ts` (NEW)

**What to implement:**

```typescript
// apps/web/src/stores/quota-store.ts
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { QuotaTier } from '@flowcode/types';

interface QuotaState {
  tokensUsed: number;
  tokensLimit: number;
  tier: QuotaTier;
  periodEnd: string;
  loading: boolean;
  error: string | null;
}

interface QuotaActions {
  fetchQuota: () => Promise<void>;
  recordUsage: (tokens: number) => void;
  setError: (error: string | null) => void;
}

export const useQuotaStore = create<QuotaState & QuotaActions>()(
  immer((set) => ({
    tokensUsed: 0,
    tokensLimit: 5000, // Free tier default
    tier: 'free' as QuotaTier,
    periodEnd: '',
    loading: false,
    error: null,

    fetchQuota: async () => {
      set((state) => {
        state.loading = true;
        state.error = null;
      });
      try {
        const response = await fetch('/api/quota');
        if (!response.ok) throw new Error('Failed to fetch quota');
        const { data } = await response.json();
        set((state) => {
          state.tokensUsed = data.tokensUsed;
          state.tokensLimit = data.tokensLimit;
          state.tier = data.tier;
          state.periodEnd = data.periodEnd;
          state.loading = false;
        });
      } catch (error) {
        set((state) => {
          state.error = error instanceof Error ? error.message : 'Unknown error';
          state.loading = false;
        });
      }
    },

    recordUsage: (tokens) =>
      set((state) => {
        state.tokensUsed += tokens;
      }),

    setError: (error) =>
      set((state) => {
        state.error = error;
      }),
  })),
);
```

**Acceptance criteria:**

- [ ] Uses Zustand + immer (project convention)
- [ ] `fetchQuota()` calls `GET /api/quota`, updates state
- [ ] `recordUsage(tokens)` adds to `tokensUsed` (optimistic update)
- [ ] Error handling with `error` state
- [ ] Tests: 6+ cases

**Commit:** `feat(canvas): create quota-store with Zustand + immer`

---

### Task 11.4: Quota UI — QuotaBar Component

**File:** `apps/web/src/components/layout/QuotaBar.tsx` (NEW)

**What to implement:**

```typescript
// apps/web/src/components/layout/QuotaBar.tsx
import { useCallback, useEffect } from 'react';
import { useQuotaStore } from '../../stores/quota-store';

export const QuotaBar = () => {
  const tokensUsed = useQuotaStore((s) => s.tokensUsed);
  const tokensLimit = useQuotaStore((s) => s.tokensLimit);
  const tier = useQuotaStore((s) => s.tier);
  const fetchQuota = useQuotaStore((s) => s.fetchQuota);

  useEffect(() => {
    fetchQuota();
    // Refresh quota every 60 seconds
    const interval = setInterval(fetchQuota, 60_000);
    return () => clearInterval(interval);
  }, [fetchQuota]);

  const percentage = Math.min((tokensUsed / tokensLimit) * 100, 100);
  const isNearLimit = percentage >= 80;
  const isOverLimit = percentage >= 100;

  const barColor = isOverLimit
    ? 'bg-red-500'
    : isNearLimit
      ? 'bg-amber-400'
      : 'bg-emerald-500';

  return (
    <div className="flex items-center gap-2 text-xs" title={`${tier} tier`}>
      <span className="text-secondary">
        {tokensUsed.toLocaleString()}/{tokensLimit.toLocaleString()}
      </span>
      <div className="h-1.5 w-20 rounded-full bg-surface-secondary">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
};
```

**Wire into `CanvasToolbar.tsx`:** Replace the "Quota: --" placeholder with `<QuotaBar />`.

**Acceptance criteria:**

- [ ] Shows "X/Y" token count with progress bar
- [ ] Bar color: green (normal), amber (≥80%), red (≥100%)
- [ ] Refreshes every 60 seconds
- [ ] Wired into CanvasToolbar replacing placeholder
- [ ] Tests: 4+ cases

**Commit:** `feat(canvas): implement QuotaBar component and wire into toolbar`

---

### Task 11.5: Quota API Route

**File:** `apps/api/src/routes/quota-routes.ts` (NEW)

```typescript
// apps/api/src/routes/quota-routes.ts
import type { FastifyInstance } from 'fastify';

export const registerQuotaRoutes = async (app: FastifyInstance): Promise<void> => {
  // GET /api/quota — fetch current user's quota usage
  app.get('/api/quota', async (request, reply) => {
    const userId = (request.headers['x-user-id'] as string) ?? 'anonymous';

    try {
      const usage = await request.server.quotaService.getUsage(userId);
      return reply.send({ success: true, data: usage });
    } catch (error) {
      return reply.status(500).send({
        success: false,
        error: { code: 'QUOTA_FETCH_ERROR', message: 'Failed to fetch quota' },
      });
    }
  });
};
```

**Acceptance criteria:**

- [ ] `GET /api/quota` returns `{ success: true, data: QuotaUsage }`
- [ ] Anonymous user gets free tier defaults
- [ ] Tests: 4+ cases

**Commit:** `feat(api): add quota API route`

---

### Task 11.6: End-to-End Integration Wiring

**Goal:** Wire everything together so the full flow works:

1. User searches for module → static index or PyPI → AI generates block
2. AI block shows confidence badge
3. User connects blocks → rules engine or AI validates
4. Validation artifacts appear in artifact panel
5. All AI calls pass through rate limiter
6. Quota bar updates after each AI call

**Files to modify:**

- `apps/api/src/index.ts` — register all new routes, apply rate-limiter to `/api/ai/*`
- `apps/web/src/App.tsx` or `AppShell.tsx` — initialize stores, wire components
- `packages/agentic/src/index.ts` — verify all exports aligned

**Integration checklist:**

- [ ] Rate limiter applied to `POST /api/ai/generate-block` and `POST /api/ai/validate-connection`
- [ ] AI service initialized with Claude provider + model router
- [ ] Block generation: ModuleSearch → static check → PyPI fallback → AI generation → cache
- [ ] Connection validation: edge drawn → rules check → optional AI check → artifact created
- [ ] Artifact store populated → artifact panel shows results
- [ ] Quota tracked → QuotaBar updates

**Commit:** `feat(api): wire end-to-end AI integration with rate limiter and quota tracking`

---

### Task 11.7: Phase 1B Cleanup & Technical Debt

**Address Phase 1A tech debt identified in `Phase_1B_Context.md` §11:**

| Item                           | Action                                                             |
| ------------------------------ | ------------------------------------------------------------------ |
| `PORT_COLOR` map duplicated 3× | Extract to `apps/web/src/lib/port-colors.ts`                       |
| No React component tests       | Add smoke tests for `ConfidenceBadge`, `ArtifactPanel`, `QuotaBar` |
| `apps/web/src/lib/` empty      | Populate with `port-colors.ts`, `api-client.ts` (fetch wrapper)    |

**Commit:** `refactor(canvas): extract shared constants and add component smoke tests`

---

### Task 11.8: Week 11 Tests & Final Gate Check

**Final gate check — all must pass before Phase 1B merge:**

- [ ] `pnpm build` — all workspaces build (8+ packages)
- [ ] `pnpm test` — 300+ (Week 10) + 28+ (Week 11) = **328+ tests passing** (target: 70+ new for Phase 1B)
- [ ] `pnpm lint` — 0 errors
- [ ] End-to-end: Search module → AI generates block → confidence badge shows
- [ ] End-to-end: Draw connection → validation report in artifact panel
- [ ] End-to-end: AI call → quota deducted → QuotaBar updates
- [ ] End-to-end: Quota exceeded → 429 response → graceful UI handling
- [ ] PyPI search returns results for non-static modules
- [ ] ReAct loop completes within 10 iterations for block generation

**Commit:** `test: final Phase 1B integration tests and gate check`

---

## 6. Phase 1B Deliverables Checklist

### Packages Modified

| Package               | Files Created/Modified                                                                                                                                                                                                                                                            | Purpose          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `@flowcode/ai-client` | `providers/claude-provider.ts`, `router.ts`, `cache/response-cache.ts`, `prompts/*.txt`, `prompts/prompt-loader.ts`, `index.ts`                                                                                                                                                   | AI service layer |
| `@flowcode/agentic`   | `agent.ts`, `planner.ts`, `executor.ts`, `observer.ts`, `tools/tool-registry.ts`, `tools/create-block.ts`, `tools/validate-connection.ts`, `tools/suggest-fix.ts`, `artifacts/confidence-score.ts`, `artifacts/validation-report.ts`                                              | Agentic layer    |
| `apps/api`            | `routes/ai-routes.ts`, `routes/pypi-routes.ts`, `routes/quota-routes.ts`, `services/ai-service.ts`, `services/quota-service.ts`, `middleware/rate-limiter.ts`                                                                                                                     | Backend          |
| `apps/web`            | `stores/artifact-store.ts`, `stores/quota-store.ts`, `components/artifacts/*.tsx`, `components/canvas/ConfidenceBadge.tsx`, `components/layout/QuotaBar.tsx`, + modifications to `BlockNode.tsx`, `AppShell.tsx`, `CanvasToolbar.tsx`, `ModuleSearch.tsx`, `use-module-search.ts` | Frontend         |

### New Stores

| Store              | File                                    | Domain                  |
| ------------------ | --------------------------------------- | ----------------------- |
| `useArtifactStore` | `apps/web/src/stores/artifact-store.ts` | Artifact CRUD + queries |
| `useQuotaStore`    | `apps/web/src/stores/quota-store.ts`    | Quota tracking + fetch  |

### New API Routes

| Route                         | Method | Purpose                  |
| ----------------------------- | ------ | ------------------------ |
| `/api/ai/generate-block`      | POST   | AI block generation      |
| `/api/ai/validate-connection` | POST   | AI connection validation |
| `/api/ai/suggest-fix`         | POST   | AI fix suggestions       |
| `/api/quota`                  | GET    | Current quota usage      |
| `/api/pypi/search/:package`   | GET    | PyPI proxy               |

### Test Count Target

| Layer                                                    | Tests    |
| -------------------------------------------------------- | -------- |
| `@flowcode/ai-client` (provider, router, cache, prompts) | 44+      |
| `@flowcode/agentic` (ReAct loop, tools, artifacts)       | 44+      |
| `apps/api` (routes, services, middleware)                | 32+      |
| `apps/web` (stores, components)                          | 30+      |
| **Phase 1B Total New Tests**                             | **150+** |
| **Cumulative (with Phase 0+1A)**                         | **308+** |

---

## 7. Phase 1B Success Metrics

From Dev Pipeline §19 — **ALL must pass:**

- [ ] Search any top-100 PyPI package, get correct block within 3 seconds
- [ ] Every AI-generated block shows a confidence score badge
- [ ] Connecting incompatible ports shows meaningful error message from AI
- [ ] Validation report artifact appears in the artifact panel
- [ ] "Fix it" button on errors triggers the agentic loop and resolves the issue
- [ ] Rate limiter blocks requests when quota exceeded with clear message and upgrade prompt
- [ ] Quota indicator visible in UI showing tokens used vs. limit
- [ ] PyPI dynamic search works for modules not in the static 50-module index
- [ ] "Dynamic" badge on PyPI-generated blocks distinguishes them from curated modules
- [ ] ReAct loop completes within 10 iterations / 50s total
- [ ] Block generation cache eliminates repeat API calls for the same module+version
- [ ] 150+ new tests passing (328+ cumulative)
- [ ] `pnpm build && pnpm lint && pnpm test` green across entire monorepo

---

## 8. What Happens After Phase 1B

### Phase 1C: Code Generation & Execution (Weeks 12–15)

Phase 1C turns FlowCode from a visual AI tool into a **working development environment**. The graph-to-Python transpiler generates executable code, the Docker sandbox runs it, and execution summary artifacts show per-block timing and data shapes.

**What Phase 1B delivers to Phase 1C:**

- The `generate_code` tool exists as a placeholder → Phase 1C implements it
- The agentic loop can call `generate_code` for custom glue code (Phase 1C, task 58)
- Artifact infrastructure is ready → Phase 1C adds `code-preview` and `execution-summary` artifacts
- The `@flowcode/code-gen` transpiler already has skeletons → Phase 1C fills in the Python generation

**What stays unchanged:**

- Graph schema (frozen from Phase 0)
- AIProvider interface (frozen from Phase 0)
- Canvas interaction (Phase 1A — stable)
- Artifact types (frozen from Phase 0 — Phase 1C uses `code-preview` and `execution-summary` which already have Zod schemas)

### The Golden Rule (from Dev Pipeline)

> After Phase 1C (week 12+), you have a **COMPLETE working product**.
> Everything after that is enhancement. You could launch at Phase 1C.
> The agentic features make it better, but the core product works without them.
