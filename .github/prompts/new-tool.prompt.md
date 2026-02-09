# New Agentic Tool Scaffold

Generate a new tool for the FlowCode agentic layer's ToolRegistry.

## Inputs
- Tool name: `{{name}}` (kebab-case, e.g., `predict-data-shape`)
- Purpose: `{{purpose}}`
- Reads graph: `{{readsGraph}}` (yes/no)
- Mutates graph: `{{mutatesGraph}}` (yes/no)
- Calls AI: `{{callsAI}}` (yes/no — if yes, goes through AIProvider)
- Produces artifact: `{{producesArtifact}}` (yes/no — if yes, which type?)

## Generate These Files

### 1. `packages/agentic/src/tools/{{name}}.ts`
```typescript
import type { Tool, AgentContext } from '../types';
import { z } from 'zod';

const InputSchema = z.object({ ... });
const OutputSchema = z.object({ ... });

type Input = z.infer<typeof InputSchema>;
type Output = z.infer<typeof OutputSchema>;

export const {{camelName}}Tool: Tool = {
  name: '{{name}}',
  description: '{{purpose}}',
  inputSchema: InputSchema,
  outputSchema: OutputSchema,

  execute: async (rawInput: unknown, context: AgentContext): Promise<Output> => {
    const input = InputSchema.parse(rawInput);

    // If callsAI: use context.aiRouter, NEVER import a provider directly
    // If readsGraph: use context.graph (read-only)
    // If mutatesGraph: return mutations in output, don't mutate directly
    // If producesArtifact: create and return artifact in output

    const output: Output = { ... };
    return OutputSchema.parse(output);
  },
};
```

### 2. `packages/agentic/src/tools/{{name}}.test.ts`
- Test with typed input, mock `AgentContext`.
- If callsAI: mock `context.aiRouter` with scripted responses.
- Test success path, invalid input, and error handling.
- If producesArtifact: assert artifact has correct type and shape.

### 3. Register in `tool-registry.ts`
```typescript
import { {{camelName}}Tool } from './{{name}}';
registry.register({{camelName}}Tool);
```

## Rules
- Tools are PURE: they receive context, return output. No side effects.
- Tools do NOT import AI providers — they use `context.aiRouter`.
- Tools do NOT mutate the graph directly — they return mutation instructions.
- Input and output are validated with Zod schemas.
- Tool name matches filename: `predict-data-shape.ts` → `name: 'predict-data-shape'`.

## Checklist
- [ ] Implements `Tool` interface
- [ ] Zod schemas for input and output
- [ ] Uses `context.aiRouter` if calling AI (never direct provider import)
- [ ] Returns mutations, not side effects
- [ ] Registered in tool-registry.ts
- [ ] Test covers success, invalid input, error path
- [ ] If produces artifact: artifact matches type schema
