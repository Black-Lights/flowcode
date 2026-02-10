// AI service — framework-agnostic (no Fastify objects per backend-api.instructions.md)
import type { ModelRouter } from '@flowcode/ai-client';
import { classifyBlockGenTask, createResponseCache } from '@flowcode/ai-client';
import type { AIProvider } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

// ────────────────────────────────────────────────────────────
//  Types
// ────────────────────────────────────────────────────────────

interface AIServiceDeps {
  readonly router: ModelRouter;
  readonly knownModules: Set<string>;
}

interface GenerateBlockParams {
  readonly moduleName: string;
  readonly moduleVersion?: string;
  readonly context?: { nodeCount: number; edgeCount: number };
}

interface ValidateConnectionParams {
  readonly sourcePort: { label: string; dataType: string; description: string };
  readonly targetPort: { label: string; dataType: string; description: string };
  readonly pipelineContext?: string;
}

// ────────────────────────────────────────────────────────────
//  Factory
// ────────────────────────────────────────────────────────────

export const createAIService = (deps: AIServiceDeps) => {
  const blockCache = createResponseCache({ maxSize: 500, ttlMs: 30 * 60 * 1_000 });
  const validationCache = createResponseCache({ maxSize: 200, ttlMs: 15 * 60 * 1_000 });

  return {
    async generateBlock(params: GenerateBlockParams) {
      // Check cache first
      const cacheKey = blockCache.blockKey(params.moduleName, params.moduleVersion);
      const cached = blockCache.get(cacheKey);
      if (cached) return cached;

      // Route to appropriate tier
      const task = classifyBlockGenTask(params.moduleName, deps.knownModules);
      const tier = deps.router.selectTier(task);
      const provider = deps.router.getProvider(tier);

      if (!provider) {
        // RULES tier — should be handled client-side with static module index
        throw new AIServiceError('Static module should be resolved client-side', {
          task,
          tier,
          moduleName: params.moduleName,
        });
      }

      const result = await provider.generateBlock({
        moduleName: params.moduleName,
        context: { nodes: [], edges: [] } as unknown as Parameters<
          AIProvider['generateBlock']
        >[0]['context'],
        language: 'python',
      });

      blockCache.set(cacheKey, result);
      return result;
    },

    async validateConnection(params: ValidateConnectionParams) {
      // Cache by port type pair
      const cacheKey = validationCache.validationKey(
        params.sourcePort.dataType,
        params.targetPort.dataType,
      );
      const cached = validationCache.get(cacheKey);
      if (cached) return cached;

      const provider = deps.router.getProvider('cloud');
      if (!provider) {
        throw new AIServiceError('No cloud provider available for connection validation');
      }

      const result = await provider.validateConnection({
        sourcePort: {
          id: 'source-port',
          label: params.sourcePort.label,
          direction: 'output',
          dataType: params.sourcePort.dataType as Parameters<
            AIProvider['validateConnection']
          >[0]['sourcePort']['dataType'],
          required: true,
          description: params.sourcePort.description,
        },
        targetPort: {
          id: 'target-port',
          label: params.targetPort.label,
          direction: 'input',
          dataType: params.targetPort.dataType as Parameters<
            AIProvider['validateConnection']
          >[0]['targetPort']['dataType'],
          required: true,
          description: params.targetPort.description,
        },
        context: { nodes: [], edges: [] } as unknown as Parameters<
          AIProvider['validateConnection']
        >[0]['context'],
      });

      validationCache.set(cacheKey, result);
      return result;
    },
  };
};
