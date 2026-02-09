---
applyTo: "packages/types/**/*.ts"
---

# Graph Schema & Shared Types for FlowCode (V2.1)

The `@flowcode/types` package is the **shared contract** between all layers. Changes here affect EVERYTHING.

## Schema Modification Rules
- Graph schema and artifact types are **LOCKED after Phase 0.**
- Changes require: migration script, version bump if breaking, team review.
- Every interface has a Zod schema. Export both.

## Core Graph Types (Do Not Modify Without Team Review)
- `FlowGraph`: id, version, name, language, nodes[], edges[], metadata
- `FlowNode`: id (`node_{nanoid}`), type, position, data (moduleName, ports, parameters, aiGenerated, cached)
- `Port`: id, label, direction (input|output), dataType, required, description, defaultValue
- `FlowEdge`: id (`source:port->target:port`), source, sourceHandle, target, targetHandle, validated, validationLevel
- `PortDataType`: 'dataframe' | 'series' | 'string' | 'number' | 'boolean' | 'image' | 'model' | 'array' | 'file' | 'dict' | 'any'
- `NodeCategory`: 'data-io' | 'data-transform' | 'data-clean' | 'ml-model' | 'ml-evaluate' | 'visualization' | 'utility' | 'custom'

## Artifact Types (V2.1 Addition)
```typescript
interface Artifact {
  id: string;                           // art_{nanoid(10)}
  type: ArtifactType;
  createdAt: string;                    // ISO 8601
  relatedNodeIds: string[];
  relatedEdgeIds: string[];
  data: ArtifactData;                   // type-specific payload
  status: 'pending' | 'completed' | 'failed';
}

type ArtifactType = 'plan' | 'validation-report' | 'data-shape'
                  | 'code-preview' | 'execution-summary' | 'confidence-score';
```

- Each artifact type has its own extended interface: `PlanArtifact`, `DataShapeArtifact`, etc.
- Artifact types are additive: new types don't break old ones.
- Zod schemas: `ArtifactSchema`, `PlanArtifactSchema`, etc.

## AIProvider Interface (V2.1 Addition)
```typescript
interface AIProvider {
  readonly id: string;
  readonly name: string;
  readonly tier: 'cloud' | 'local';
  readonly costPerToken: number;

  generateBlock(req: AIBlockGenRequest): Promise<AIBlockGenResponse>;
  validateConnection(req: AIValidationRequest): Promise<AIValidationResponse>;
  generatePipeline(req: AINLRequest): Promise<FlowGraph>;
  analyzePipeline(req: AIAnalysisRequest): Promise<AIAnalysisResponse>;
  generateCode(req: AICodeGenRequest): Promise<string>;
}
```
- Defined here so it's shared between ai-client providers and backend services.
- Request/response types have Zod schemas alongside interfaces.

## Quota Types (V2.1 Addition)
- `QuotaUsage`: userId, tokensUsed, tokensLimit, periodStart, periodEnd, tier
- `QuotaExceededError extends FlowCodeError`: includes tokensUsed, tokensLimit, resetTimestamp

## Error Types
- All extend `FlowCodeError` with `code` (machine-readable) + `message` (human-readable).
- `GraphValidationError`, `AIServiceError`, `ExecutionError`, `QuotaExceededError`, `ConnectionError`.

## Rules
- IDs: `nanoid(10)` — short, URL-safe, collision-resistant.
- Serialized as JSON only. No functions, undefined, circular refs.
- Version field checked before compilation. Unknown versions rejected.
- Adding new values to unions (PortDataType, NodeCategory, ArtifactType) is allowed.
- Removing or renaming values is a breaking change requiring version bump.
