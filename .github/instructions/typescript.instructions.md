---
applyTo: "**/*.ts,**/*.tsx"
---

# TypeScript Conventions for FlowCode (V2.1)

Apply the [general project guidelines](../copilot-instructions.md) to all code.

## Type Definitions
- `interface` for object shapes. `type` for unions, intersections, mapped types.
- Never use TypeScript `enum`. Use `as const` objects:
  ```typescript
  const PortType = { STRING: 'string', DATAFRAME: 'dataframe' } as const;
  type PortType = typeof PortType[keyof typeof PortType];
  ```
- Never use `any`. Use `unknown` and narrow with type guards.
- Prefer discriminated unions for state with multiple modes.

## Exports
- Always named exports: `export const`, `export function`, `export interface`.
- Never `export default`.
- Every package has a barrel `index.ts` re-exporting its public API.

## Imports (Strict Order, Blank Lines Between Groups)
1. External libraries (`react`, `zustand`, `@xyflow/react`)
2. Internal packages (`@flowcode/types`, `@flowcode/ui`, `@flowcode/agentic`)
3. Relative imports (`../stores/canvas-store`, `./helpers`)

## Functions
- Arrow functions for inline callbacks and components.
- Regular `function` for standalone exported utility functions.
- Always add explicit return types on exported functions.
- JSDoc on all exported functions: one-line description, @param, @returns.

## Null Handling
- Prefer `undefined` over `null`.
- Use optional chaining (`?.`) and nullish coalescing (`??`).
- Never use `!` (non-null assertion) without a comment explaining why.

## ID Generation
- All IDs: `nanoid(10)` — not UUIDs.
- Node IDs: `node_${nanoid(10)}`
- Edge IDs: `${sourceNodeId}:${sourcePortId}->${targetNodeId}:${targetPortId}`
- Artifact IDs: `art_${nanoid(10)}`

## AIProvider Interface (Critical Pattern)
- Never call Claude/OpenAI/Gemini directly. Always through `AIProvider`.
- Import from types: `import type { AIProvider } from '@flowcode/types';`
- Provider implementations in `@flowcode/ai-client/src/providers/`.
- Router in `@flowcode/ai-client/src/router.ts` selects provider per task.

## Zod Schemas
- Every interface that crosses a boundary (API, storage, AI) has a Zod schema.
- Schema and interface are co-located and co-exported from `@flowcode/types`.
- Validate AI responses against Zod before returning to callers.
