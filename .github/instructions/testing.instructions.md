---
applyTo: "**/*.test.ts,**/*.test.tsx,**/*.spec.ts,**/*.spec.tsx"
---

# Testing Conventions for FlowCode (V2.1)

## Framework
- Vitest for unit + integration tests. React Testing Library for components.
- Test files live next to source: `BlockNode.tsx` + `BlockNode.test.tsx`.

## Test Structure
```typescript
describe('BlockNode', () => {
  it('should render port handles for all input ports', () => { ... });
  it('should show confidence badge when block is AI-generated', () => { ... });
  it('should highlight when selected', () => { ... });
});
```
- Describe BEHAVIOR, not implementation: "should show error when connecting incompatible ports".
- One `describe` per unit. Nested `describe` for sub-features if needed.
- `it` blocks are independent — no shared mutable state between tests.

## Test Factories
Use factories for consistent test data. Never construct raw objects in tests.
```typescript
import { createTestNode, createTestEdge, createTestGraph, createTestArtifact } from '@flowcode/test-utils';

const node = createTestNode({ moduleName: 'pandas.read_csv' });
const edge = createTestEdge({ sourceNodeId: node.id });
const graph = createTestGraph({ nodes: [node], edges: [edge] });
const artifact = createTestArtifact({ type: 'confidence-score', relatedNodeIds: [node.id] });
```

## Mocking
- **Mock all external deps.** Never real API calls, file system, or database in unit tests.
- Mock `AIProvider` with typed responses: `vi.fn().mockResolvedValue(mockBlockGenResponse)`.
- Mock the `ToolRegistry` when testing the ReAct loop — provide scripted tool responses.
- Use `msw` (Mock Service Worker) for API integration tests.

## Agentic Layer Testing (V2.1)
- **Tools**: test each tool independently. Provide typed input, assert typed output and graph mutations.
- **ReAct loop**: mock the AIProvider to return scripted reason/act/observe sequences. Assert it terminates, produces correct artifacts, respects max iterations.
- **Artifacts**: assert correct shape, required fields, JSON serialization.
- **Knowledge base**: use in-memory SQLite. Test CRUD, pattern extraction, LRU pruning.
- **Router**: test tier selection with various task types and user preferences.

## Quota Testing (V2.1)
- Mock `quotaService.checkQuota()` to test both allowed and exceeded paths.
- Assert that `QuotaExceededError` is thrown with correct metadata.
- Assert UI shows quota indicator correctly at various usage levels.

## What to Test
- Every exported function, component, tool, and artifact generator.
- Edge cases: empty graph, max nodes, missing ports, malformed AI response.
- Error paths: AI failure, network timeout, quota exceeded, invalid input.
- ReAct loop edge cases: max iterations reached, timeout per step, all tools fail.

## What NOT to Test
- Implementation details (private functions, internal state shape).
- Third-party library behavior.
- Styles or CSS class names.
