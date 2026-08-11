import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AIBlockGenResponse, FlowGraph } from '@flowcode/types';

import { createClaudeProvider } from './claude-provider';

// ── mock Anthropic SDK ────────────────────────────────────

const mockCreate = vi.fn();

vi.mock('@anthropic-ai/sdk', () => {
  class RateLimitError extends Error {
    constructor() {
      super('rate limited');
      this.name = 'RateLimitError';
    }
  }

  class AuthenticationError extends Error {
    constructor() {
      super('auth error');
      this.name = 'AuthenticationError';
    }
  }

  class MockAnthropic {
    static RateLimitError = RateLimitError;
    static AuthenticationError = AuthenticationError;
    messages = { create: mockCreate };
  }

  return {
    default: MockAnthropic,
    RateLimitError,
    AuthenticationError,
  };
});

// ── helpers ───────────────────────────────────────────────

const makeTextResponse = (json: unknown) => ({
  content: [{ type: 'text', text: JSON.stringify(json) }],
  usage: { input_tokens: 100, output_tokens: 50 },
  stop_reason: 'end_turn',
});

const validBlockGenResponse = {
  name: 'read_csv',
  displayName: 'Read CSV',
  description: 'Reads a CSV file into a DataFrame.',
  category: 'IO',
  packageName: 'pandas',
  defaultPorts: {
    inputs: [
      { id: 'in-1', name: 'filepath', dataType: 'string', required: true, description: 'Path' },
    ],
    outputs: [
      {
        id: 'out-1',
        name: 'dataframe',
        dataType: 'dataframe',
        required: true,
        description: 'Output DF',
      },
    ],
  },
  defaultParameters: [],
  tags: ['io', 'csv'],
};

const validValidationResponse = {
  level: 'ok' as const,
  message: 'Types are compatible.',
  suggestedFix: null,
  confidence: 0.9,
};

// ── tests ─────────────────────────────────────────────────

describe('createClaudeProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns a provider with correct metadata', () => {
    const provider = createClaudeProvider({ apiKey: 'test-key' });
    expect(provider.id).toBe('claude');
    expect(provider.tier).toBe('cloud');
    expect(provider.costPerToken).toBeGreaterThan(0);
  });

  // ── generateBlock ─────────────────────────────────────

  describe('generateBlock', () => {
    it('calls Claude and returns mapped AIBlockGenResponse', async () => {
      mockCreate.mockResolvedValueOnce(makeTextResponse(validBlockGenResponse));

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      const result = await provider.generateBlock({
        moduleName: 'pandas.read_csv',
        context: { nodes: [], edges: [] } as never,
        language: 'python',
      });

      expect(result.ports).toHaveLength(2);
      expect(result.ports[0]?.label).toBe('filepath');
      expect(result.ports[0]?.direction).toBe('input');
      expect(result.ports[1]?.direction).toBe('output');
      expect(result.confidence).toBeGreaterThan(0);
      expect(result.description).toBe('Reads a CSV file into a DataFrame.');
      expect(mockCreate).toHaveBeenCalledOnce();
    });

    it('tracks token usage', async () => {
      mockCreate.mockResolvedValueOnce(makeTextResponse(validBlockGenResponse));

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      await provider.generateBlock({
        moduleName: 'pandas.read_csv',
        context: { nodes: [], edges: [] } as never,
        language: 'python',
      });

      expect(provider.lastUsage.inputTokens).toBe(100);
      expect(provider.lastUsage.outputTokens).toBe(50);
    });

    it('throws AIServiceError on invalid JSON from Claude', async () => {
      mockCreate.mockResolvedValueOnce({
        content: [{ type: 'text', text: 'not json at all' }],
        usage: { input_tokens: 10, output_tokens: 5 },
        stop_reason: 'end_turn',
      });

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      await expect(
        provider.generateBlock({
          moduleName: 'test',
          context: { nodes: [], edges: [] } as never,
          language: 'python',
        }),
      ).rejects.toThrow('Claude returned invalid JSON');
    });

    it('throws AIServiceError on schema validation failure', async () => {
      mockCreate.mockResolvedValueOnce(
        makeTextResponse({ foo: 'bar' }), // missing required fields
      );

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      await expect(
        provider.generateBlock({
          moduleName: 'test',
          context: { nodes: [], edges: [] } as never,
          language: 'python',
        }),
      ).rejects.toThrow('Claude response failed schema validation');
    });

    it('throws AIServiceError when Claude returns no text content', async () => {
      mockCreate.mockResolvedValueOnce({
        content: [{ type: 'tool_use', id: 't1', name: 'test', input: {} }],
        usage: { input_tokens: 10, output_tokens: 5 },
        stop_reason: 'end_turn',
      });

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      await expect(
        provider.generateBlock({
          moduleName: 'test',
          context: { nodes: [], edges: [] } as never,
          language: 'python',
        }),
      ).rejects.toThrow('Claude returned no text content');
    });
  });

  // ── validateConnection ────────────────────────────────

  describe('validateConnection', () => {
    it('calls Claude and returns mapped AIValidationResponse', async () => {
      mockCreate.mockResolvedValueOnce(makeTextResponse(validValidationResponse));

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      const result = await provider.validateConnection({
        sourcePort: {
          id: 'p1',
          label: 'output',
          direction: 'output',
          dataType: 'dataframe',
          required: true,
          description: 'Output DF',
        },
        targetPort: {
          id: 'p2',
          label: 'input',
          direction: 'input',
          dataType: 'dataframe',
          required: true,
          description: 'Input DF',
        },
        context: { nodes: [], edges: [] } as never,
      });

      expect(result.valid).toBe(true);
      expect(result.level).toBe('ok');
      expect(result.message).toBe('Types are compatible.');
    });

    it('maps suggestedFix correctly', async () => {
      mockCreate.mockResolvedValueOnce(
        makeTextResponse({
          level: 'warning',
          message: 'Implicit cast needed.',
          suggestedFix: 'Add a type-cast block.',
          confidence: 0.7,
        }),
      );

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      const result = await provider.validateConnection({
        sourcePort: {
          id: 'p1',
          label: 'out',
          direction: 'output',
          dataType: 'number',
          required: true,
          description: '',
        },
        targetPort: {
          id: 'p2',
          label: 'in',
          direction: 'input',
          dataType: 'string',
          required: true,
          description: '',
        },
        context: { nodes: [], edges: [] } as never,
      });

      expect(result.valid).toBe(false);
      expect(result.suggestedFix?.description).toBe('Add a type-cast block.');
    });
  });

  // ── error mapping ─────────────────────────────────────

  describe('error mapping', () => {
    it('maps RateLimitError to AIServiceError with 429 context', async () => {
      // Import the mocked module to get the mock error class
      const { RateLimitError } = await import('@anthropic-ai/sdk');
      mockCreate.mockRejectedValueOnce(new (RateLimitError as unknown as new () => Error)());

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      await expect(
        provider.generateBlock({
          moduleName: 'test',
          context: { nodes: [], edges: [] } as never,
          language: 'python',
        }),
      ).rejects.toThrow('rate limit');
    });

    it('maps AuthenticationError to AIServiceError', async () => {
      const { AuthenticationError } = await import('@anthropic-ai/sdk');
      mockCreate.mockRejectedValueOnce(new (AuthenticationError as unknown as new () => Error)());

      const provider = createClaudeProvider({ apiKey: 'bad-key' });
      await expect(
        provider.generateBlock({
          moduleName: 'test',
          context: { nodes: [], edges: [] } as never,
          language: 'python',
        }),
      ).rejects.toThrow('API key');
    });

    it('wraps unknown errors in AIServiceError', async () => {
      mockCreate.mockRejectedValueOnce(new Error('network failure'));

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      await expect(
        provider.generateBlock({
          moduleName: 'test',
          context: { nodes: [], edges: [] } as never,
          language: 'python',
        }),
      ).rejects.toThrow('Claude API error: network failure');
    });
  });

  // ── implemented methods ────────────────────────────────

  describe('generatePipeline', () => {
    it('calls Claude and returns parsed JSON plan', async () => {
      const planResponse = {
        goal: 'test pipeline',
        reasoning: 'Simple plan',
        steps: [
          {
            toolName: 'create_block',
            input: { moduleName: 'read_csv' },
            description: 'Create CSV reader',
          },
        ],
        estimatedCredits: 1,
        estimatedBlocks: 1,
        estimatedConnections: 0,
      };
      mockCreate.mockResolvedValueOnce(makeTextResponse(planResponse));

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      const result = await provider.generatePipeline({
        prompt: 'test prompt',
        context: { nodes: [], edges: [] } as never,
      });

      expect(result).toEqual(planResponse);
      expect(mockCreate).toHaveBeenCalledOnce();
    });

    it('handles JSON wrapped in code fences', async () => {
      const planResponse = { goal: 'test', reasoning: 'r', steps: [] };
      mockCreate.mockResolvedValueOnce({
        content: [{ type: 'text', text: '```json\n' + JSON.stringify(planResponse) + '\n```' }],
        usage: { input_tokens: 100, output_tokens: 50 },
        stop_reason: 'end_turn',
      });

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      const result = await provider.generatePipeline({
        prompt: 'test prompt',
        context: { nodes: [], edges: [] } as never,
      });

      expect(result).toEqual(planResponse);
    });

    it('throws on invalid JSON response', async () => {
      mockCreate.mockResolvedValueOnce({
        content: [{ type: 'text', text: 'not json' }],
        usage: { input_tokens: 10, output_tokens: 5 },
        stop_reason: 'end_turn',
      });

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      await expect(
        provider.generatePipeline({
          prompt: 'test',
          context: { nodes: [], edges: [] } as never,
        }),
      ).rejects.toThrow('invalid JSON');
    });
  });

  describe('generateCode', () => {
    it('calls Claude and returns Python code', async () => {
      mockCreate.mockResolvedValueOnce({
        content: [{ type: 'text', text: 'import pandas as pd\ndf = pd.read_csv("data.csv")' }],
        usage: { input_tokens: 100, output_tokens: 50 },
        stop_reason: 'end_turn',
      });

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      const code = await provider.generateCode({
        graph: {
          id: 'g1',
          version: '1.0',
          name: 'test',
          language: 'python',
          nodes: [],
          edges: [],
          metadata: { createdAt: '', updatedAt: '', description: '', tags: [] },
        },
      });

      expect(code).toContain('import pandas');
      expect(mockCreate).toHaveBeenCalledOnce();
    });

    it('strips markdown code fences from response', async () => {
      mockCreate.mockResolvedValueOnce({
        content: [{ type: 'text', text: '```python\nprint("hello")\n```' }],
        usage: { input_tokens: 10, output_tokens: 5 },
        stop_reason: 'end_turn',
      });

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      const code = await provider.generateCode({
        graph: {
          id: 'g1',
          version: '1.0',
          name: 'test',
          language: 'python',
          nodes: [],
          edges: [],
          metadata: { createdAt: '', updatedAt: '', description: '', tags: [] },
        },
      });

      expect(code).toBe('print("hello")');
    });

    it('strips markdown code fences from JSON responses', async () => {
      const mockFencedJSON =
        '```json\n{"name":"test-block","displayName":"Test Block","description":"A test block","category":"test","packageName":"test","defaultPorts":{"inputs":[],"outputs":[]}}\n```';

      mockCreate.mockResolvedValueOnce({
        content: [{ type: 'text', text: mockFencedJSON }],
        usage: { input_tokens: 10, output_tokens: 20 },
        stop_reason: 'end_turn',
      });

      const provider = createClaudeProvider({ apiKey: 'test-key' });
      const context: FlowGraph = {
        id: 'test',
        version: '1.0',
        name: 'test',
        language: 'python',
        nodes: [],
        edges: [],
        metadata: { createdAt: '', updatedAt: '', description: '', tags: [] },
      };

      const result = (await provider.generateBlock({
        moduleName: 'test',
        context,
        language: 'python',
      })) as AIBlockGenResponse & { _raw: unknown };

      expect(result.description).toBe('A test block');
      expect(result._raw).toEqual(JSON.parse(mockFencedJSON.replace(/```json\n|```/g, '')));
    });
  });

  // ── still-unimplemented methods ───────────────────────

  describe('unimplemented methods', () => {
    it('analyzePipeline throws AIServiceError', async () => {
      const provider = createClaudeProvider({ apiKey: 'test-key' });
      await expect(
        provider.analyzePipeline({
          graph: { nodes: [], edges: [] } as never,
          analysisType: 'health',
        }),
      ).rejects.toThrow('not implemented');
    });
  });
});
