import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

import type {
    AIAnalysisRequest,
    AIAnalysisResponse,
    AIBlockGenRequest,
    AIBlockGenResponse,
    AICodeGenRequest,
    AINLRequest,
    AIProvider,
    AIValidationRequest,
    AIValidationResponse,
    FlowGraph,
} from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

import { loadPrompt } from '../prompts/prompt-loader';

// ────────────────────────────────────────────────────────────
//  Configuration
// ────────────────────────────────────────────────────────────

interface ClaudeProviderConfig {
  readonly apiKey: string;
  readonly model: string;
  readonly maxTokens: number;
  readonly timeoutMs: number;
  readonly maxRetries: number;
}

const DEFAULT_CONFIG: Omit<ClaudeProviderConfig, 'apiKey'> = {
  model: 'claude-sonnet-4-20250514',
  maxTokens: 4_096,
  timeoutMs: 30_000,
  maxRetries: 2,
} as const;

// ────────────────────────────────────────────────────────────
//  Response Zod schemas (validate Claude output)
// ────────────────────────────────────────────────────────────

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
  default: z.union([z.string(), z.number(), z.boolean()]).nullable().optional(),
  description: z.string().optional(),
  options: z.array(z.string()).optional(),
});

export const BlockGenClaudeResponseSchema = z.object({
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

export const ValidationClaudeResponseSchema = z.object({
  level: z.enum(['ok', 'warning', 'error']),
  message: z.string(),
  suggestedFix: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1),
});

// ────────────────────────────────────────────────────────────
//  Token-usage bookkeeping
// ────────────────────────────────────────────────────────────

export interface TokenUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
}

// ────────────────────────────────────────────────────────────
//  Branded provider type (extends AIProvider with usage info)
// ────────────────────────────────────────────────────────────

export interface ClaudeProvider extends AIProvider {
  readonly lastUsage: TokenUsage;

  /**
   * Sends a raw text prompt to Claude and returns the text response.
   * Used for tasks that don't need structured JSON output (e.g. code validation).
   */
  readonly completeText: (prompt: string, maxTokens?: number) => Promise<string>;
}

// ────────────────────────────────────────────────────────────
//  Factory
// ────────────────────────────────────────────────────────────

/**
 * Creates a Claude `AIProvider` implementation.
 *
 * Uses the Anthropic TS SDK with:
 * – Prompt caching (`cache_control`) on system prompts ≥ 1 024 tokens
 * – Zod validation on every response
 * – Error mapping: RateLimitError → AIServiceError, AuthError → AIServiceError
 * – Token-usage tracking via `message.usage`
 */
export const createClaudeProvider = (
  config: Pick<ClaudeProviderConfig, 'apiKey'> & Partial<ClaudeProviderConfig>,
): ClaudeProvider => {
  const cfg: ClaudeProviderConfig = { ...DEFAULT_CONFIG, ...config };

  const client = new Anthropic({
    apiKey: cfg.apiKey,
    maxRetries: cfg.maxRetries,
    timeout: cfg.timeoutMs,
  });

  let _lastUsage: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };

  // ── generic helper ──────────────────────────────────────

  const callClaude = async <T>(params: {
    systemPrompt: string;
    userMessage: string;
    responseSchema: z.ZodType<T>;
    maxTokens?: number;
  }): Promise<{ data: T; usage: TokenUsage }> => {
    try {
      const message = await client.messages.create({
        model: cfg.model,
        max_tokens: params.maxTokens ?? cfg.maxTokens,
        system: [
          {
            type: 'text' as const,
            text: params.systemPrompt,
            // Prompt caching: Sonnet needs ≥ 1 024 tokens (≈ 3 000 chars).
            // Cache reads cost 0.1× input price, 5-min TTL.
            ...(params.systemPrompt.length >= 3_000
              ? { cache_control: { type: 'ephemeral' as const } }
              : {}),
          },
        ],
        messages: [{ role: 'user' as const, content: params.userMessage }],
      });

      const usage: TokenUsage = {
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
        cacheReadTokens:
          (message.usage as unknown as Record<string, number>)['cache_read_input_tokens'] ?? 0,
      };
      _lastUsage = usage;

      // Extract text block
      const textBlock = message.content.find((b) => b.type === 'text');
      if (!textBlock || !('text' in textBlock)) {
        throw new AIServiceError('Claude returned no text content', {
          stopReason: message.stop_reason,
        });
      }

      // Parse JSON
      let parsed: unknown;
      try {
        parsed = JSON.parse(textBlock.text);
      } catch {
        throw new AIServiceError(`Claude returned invalid JSON: ${textBlock.text.slice(0, 200)}`, {
          raw: textBlock.text.slice(0, 500),
        });
      }

      // Validate against Zod schema
      const validated = params.responseSchema.safeParse(parsed);
      if (!validated.success) {
        throw new AIServiceError(
          `Claude response failed schema validation: ${validated.error.message}`,
          { zodIssues: validated.error.issues },
        );
      }

      return { data: validated.data, usage };
    } catch (error: unknown) {
      if (error instanceof AIServiceError) throw error;

      if (error instanceof Anthropic.RateLimitError) {
        throw new AIServiceError('Claude API rate limit exceeded. Try again in a few seconds.', {
          status: 429,
        });
      }
      if (error instanceof Anthropic.AuthenticationError) {
        throw new AIServiceError('Invalid Anthropic API key. Check FLOWCODE_CLAUDE_API_KEY.', {
          status: 401,
        });
      }

      throw new AIServiceError(
        `Claude API error: ${error instanceof Error ? error.message : String(error)}`,
        { originalError: String(error) },
      );
    }
  };

  // ── build graph summary ─────────────────────────────────

  const graphSummary = (graph: unknown): { nodeCount: string; edgeCount: string } => {
    const g = graph as { nodes?: unknown[]; edges?: unknown[] } | null | undefined;
    return {
      nodeCount: String(g?.nodes?.length ?? 0),
      edgeCount: String(g?.edges?.length ?? 0),
    };
  };

  // ── AIProvider methods ──────────────────────────────────

  const provider: ClaudeProvider = {
    id: 'claude',
    name: 'Claude Sonnet',
    tier: 'cloud' as const,
    costPerToken: 0.000_003,

    get lastUsage() {
      return _lastUsage;
    },

    async generateBlock(req: AIBlockGenRequest): Promise<AIBlockGenResponse> {
      const { nodeCount, edgeCount } = graphSummary(req.context);

      const systemPrompt = loadPrompt('block-generation', {
        moduleName: req.moduleName,
        nodeCount,
        edgeCount,
      });

      const { data, usage } = await callClaude({
        systemPrompt,
        userMessage: `Generate a complete ModuleDefinition for: ${req.moduleName}`,
        responseSchema: BlockGenClaudeResponseSchema,
      });

      // Map Claude response → AIBlockGenResponse
      const ports = [
        ...data.defaultPorts.inputs.map((p) => ({
          id: p.id,
          label: p.name,
          direction: 'input' as const,
          dataType: p.dataType as AIBlockGenResponse['ports'][number]['dataType'],
          required: p.required,
          description: p.description ?? '',
        })),
        ...data.defaultPorts.outputs.map((p) => ({
          id: p.id,
          label: p.name,
          direction: 'output' as const,
          dataType: p.dataType as AIBlockGenResponse['ports'][number]['dataType'],
          required: p.required,
          description: p.description ?? '',
        })),
      ];

      const confidence = Math.min(
        0.95,
        0.6 +
          (ports.length > 0 ? 0.15 : 0) +
          (data.description.length > 20 ? 0.1 : 0) +
          (data.tags && data.tags.length > 0 ? 0.05 : 0),
      );

      return {
        ports,
        description: data.description,
        suggestedConnections: [],
        confidence,
        _tokensUsed: usage.inputTokens + usage.outputTokens,
        _raw: data,
      } as AIBlockGenResponse & { _tokensUsed: number; _raw: unknown };
    },

    async validateConnection(req: AIValidationRequest): Promise<AIValidationResponse> {
      const systemPrompt = loadPrompt('connection-validation', {
        sourceBlockName: req.sourcePort.label,
        sourceModuleName: 'source-module',
        sourcePortName: req.sourcePort.label,
        sourcePortType: req.sourcePort.dataType,
        sourcePortDescription: req.sourcePort.description,
        targetBlockName: req.targetPort.label,
        targetModuleName: 'target-module',
        targetPortName: req.targetPort.label,
        targetPortType: req.targetPort.dataType,
        targetPortDescription: req.targetPort.description,
        pipelineContext: 'No additional context.',
      });

      const { data, usage } = await callClaude({
        systemPrompt,
        userMessage: 'Validate this connection.',
        responseSchema: ValidationClaudeResponseSchema,
      });

      return {
        valid: data.level === 'ok',
        level: data.level,
        message: data.message,
        reasoning: data.message,
        suggestedFix: data.suggestedFix
          ? { description: data.suggestedFix, autoApplicable: false }
          : undefined,
        _tokensUsed: usage.inputTokens + usage.outputTokens,
      } as AIValidationResponse & { _tokensUsed: number };
    },

    generatePipeline(_req: AINLRequest): Promise<FlowGraph> {
      return Promise.reject(new AIServiceError('generatePipeline not implemented — Phase 2A'));
    },

    analyzePipeline(_req: AIAnalysisRequest): Promise<AIAnalysisResponse> {
      return Promise.reject(new AIServiceError('analyzePipeline not implemented — Phase 2C'));
    },

    generateCode(_req: AICodeGenRequest): Promise<string> {
      return Promise.reject(new AIServiceError('generateCode not implemented — Phase 1C'));
    },

    async completeText(prompt: string, maxTokens?: number): Promise<string> {
      const message = await client.messages.create({
        model: cfg.model,
        max_tokens: maxTokens ?? cfg.maxTokens,
        messages: [{ role: 'user' as const, content: prompt }],
      });

      const usage: TokenUsage = {
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
        cacheReadTokens:
          (message.usage as unknown as Record<string, number>)['cache_read_input_tokens'] ?? 0,
      };
      _lastUsage = usage;

      const textBlock = message.content.find((b) => b.type === 'text');
      if (!textBlock || !('text' in textBlock)) {
        throw new AIServiceError('Claude returned no text content', {
          stopReason: message.stop_reason,
        });
      }

      return textBlock.text;
    },
  };

  return provider;
};
// CRITICAL: Never call the Claude API directly outside this provider.
// Always go through the AIProvider interface from @flowcode/types.
