# @flowcode/types

Shared TypeScript types, Zod schemas, and error classes for the FlowCode monorepo.

## Contents

- **Graph schema** — `FlowGraph`, `FlowNode`, `FlowEdge`, `FlowPort`, `BlockConfig`
- **Artifact types** — Plan, Validation, DataShape, Confidence, Execution, Knowledge
- **AIProvider interface** — `AIProvider`, `AIRequest`, `AIResponse`, `PromptTemplate`
- **API contracts** — Request/response types for all endpoints
- **Quota types** — `QuotaTier`, `UserQuota`, `QuotaUsage`
- **Error classes** — `FlowCodeError` and domain-specific subclasses
- **Config** — Environment variable validation with Zod

## Usage

```typescript
import type { FlowGraph, FlowNode } from '@flowcode/types';
import { FlowGraphSchema } from '@flowcode/types';
```
