# FlowCode Coding Standards & Conventions
### The Single Source of Truth for How We Write Code
**Version 1.0 - February 2026**

## MANDATORY READING
* Every developer (human or AI) must read and follow this document before writing a single line of code.
* When this document and a developer's personal preference conflict, this document wins. No exceptions.

---

## Table of Contents
1.  The Core Rule: Phase 0 Must Be Complete Before Parallel Work
2.  Repository Structure & Monorepo Layout
3.  TypeScript Conventions
4.  React & Component Conventions
5.  State Management (Zustand)
6.  React Flow / Canvas Conventions
7.  Styling (Tailwind CSS)
8.  Backend / API Conventions
9.  AI Service Layer Conventions
10. Graph Schema: The Shared Contract
11. File & Folder Naming
12. Git Workflow & Branching
13. Testing Standards
14. Error Handling
15. Environment Variables & Configuration
16. Code Review Checklist
17. Merge Protocol: How Phases Come Together
18. Documentation Standards

---

## 1. The Core Rule: Phase 0 Must Be Complete Before Parallel Work
**NON-NEGOTIABLE**

Phase 0 (Weeks 1-3) is the foundation. It establishes the monorepo structure, the graph schema, the design system, the shared TypeScript types, the CI/CD pipeline, and the coding standards (this document).

**NO parallel development happens until Phase 0 is done, reviewed, and merged to main.**

### Why This Matters
Parallel development only works when every developer is building on the same foundation. If Developer A starts the canvas while Developer B starts the AI service, but they are using different graph schemas, different TypeScript configurations, different folder structures, or different naming conventions, merging their work later becomes a nightmare. Phase 0 prevents this.

### What Phase 0 Locks Down
1.  **The monorepo structure:** where every file goes, what every package is called, how packages import each other
2.  **The graph schema:** the exact TypeScript interfaces for `FlowGraph`, `FlowNode`, `Port`, `FlowEdge`, and `NodeCache`. These are the shared contract between all layers.
3.  **The design system:** colors, typography, spacing, and base UI components. Every developer uses these, no one invents their own.
4.  **The TypeScript config:** strict mode, path aliases, import rules. Every package uses the same `tsconfig` base.
5.  **The linting and formatting config:** ESLint rules, Prettier config. Code looks identical regardless of who wrote it.
6.  **The CI/CD pipeline:** every PR runs the same lint, type-check, test, and build pipeline. Nothing merges if CI fails.
7.  **This coding standards document:** reviewed and agreed upon by everyone.

### The Handoff Sequence
**Phase 0 (Weeks 1-3) → ALL developers work together on the same branch**
Everyone contributes to the foundation. The lead developer sets up the monorepo. Others build the design system, graph schema, module index. Everything is reviewed together. At the end, `main` branch has: working repo, empty canvas, graph schema with tests, design system in Storybook, CI/CD running, and this coding standards document committed.

**Phase 1A/1B/1C (Weeks 4-12) → Parallel branches begin**
Only after Phase 0 is merged and tagged (`v0.1.0`), developers split into streams. Each stream works on a feature branch (`feature/canvas-blocks`, `feature/ai-service`, `feature/execution-sandbox`). They all import from the same shared packages (`@flowcode/types`, `@flowcode/ui`, `@flowcode/graph`).

### What Happens If You Skip Phase 0
* Developer A names the graph node type "BlockNode", Developer B calls it "FlowNode". You waste a day renaming everything.
* Developer A uses named exports, Developer B uses default exports. Import statements are inconsistent everywhere.
* Developer A puts components in `src/components/Canvas/`, Developer B puts them in `src/views/canvas/`. Neither is wrong, but merging is chaos.
* Developer A uses `px` in Tailwind, Developer B uses `rem`. The UI is subtly inconsistent. These small differences compound.
* **By Phase 2, merging becomes a full rewrite.**

---

## 2. Repository Structure & Monorepo Layout
We use a Turborepo monorepo. Every package lives under `apps/` or `packages/`. No exceptions.

```text
flowcode/
├── apps/
│   ├── web/            # Main web app (React + Vite)
│   ├── api/            # Backend API (Fastify)
│   ├── desktop/        # Tauri desktop app (Phase 3)
│   └── vscode-ext/     # VS Code extension (Phase 3)
├── packages/
│   ├── types/          # Shared TypeScript types (graph schema, API contracts)
│   ├── ui/             # Shared UI component library (design system)
│   ├── graph-engine/   # Graph operations: validate, traverse, compile
│   ├── code-gen/       # Graph-to-Python code transpiler
│   ├── ai-client/      # AI API wrapper (Claude + local model routing)
│   ├── eslint-config/  # Shared ESLint configuration
│   └── turbo.json
├── package.json
├── tsconfig.base.json  # Base TypeScript config (all packages extend this)
└── .prettierrc
```

### Rules
* Every package has its own `package.json`, `tsconfig.json` (extending `tsconfig.base.json`), and `index.ts` barrel export.
* Cross-package imports always use the package name: `import { FlowNode } from '@flowcode/types'`. Never use relative paths across packages.
* The `packages/` directory contains **ONLY** shared code. App-specific code stays in `apps/`.
* When you are unsure whether code belongs in a package or an app, ask: "Will more than one app use this?" If yes, it is a package. If no, it stays in the app.
* New packages require team review. Do not create a new package without discussion.

---

## 3. TypeScript Conventions

### Strict Mode
**Always**
The base `tsconfig.json` enables strict mode. This is non-negotiable. Every package inherits it.

```json
// tsconfig.base.json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "esModuleInterop": true,
    "moduleResolution": "bundler",
    "target": "ES2022",
    "jsx": "react-jsx"
  }
}
```

### Type Rules
**Use interfaces for object shapes, types for unions and computed types**

**DO**
```typescript
interface FlowNode { id: string; type: string; position: Position; }
```
**DON'T**
```typescript
type FlowNode = { id: string; type: string; position: Position; }
```

**DO**
```typescript
type PortDirection = 'input' | 'output';
type NodeMap = Record<string, FlowNode>;
```
**DON'T**
```typescript
interface PortDirection {
} // wrong
```

**Never use "any". Use "unknown" and narrow.**

**DO**
```typescript
function parse(data: unknown): FlowGraph {
  if (isFlowGraph(data)) return data;
  throw new Error('Invalid graph');
}
```
**DON'T**
```typescript
function parse(data: any): FlowGraph {
  return data as FlowGraph;
}
```

### Export rules
Use named exports everywhere. No default exports. This ensures consistent import syntax across the entire codebase.
The only exception: React page/route components if required by the framework.

**DO**
```typescript
export function createNode() { ... }
export interface FlowNode { ... }
```
**DON'T**
```typescript
export default function createNode() { ... }
```

**Enums: never use TypeScript enums. Use const objects + type.**

**DO**
```typescript
const PortType = {
  STRING: 'string',
  DATAFRAME: 'dataframe',
  NUMBER: 'number',
} as const;

type PortType = typeof PortType[keyof typeof PortType];
```
**DON'T**
```typescript
enum PortType {
  DATAFRAME = 'dataframe',
  STRING = 'string',
  NUMBER = 'number',
}
```
Reason: TypeScript enums generate unnecessary runtime code, break tree-shaking, and behave unexpectedly with reverse mappings. Const objects are just as type-safe and simpler.

---

## 4. React & Component Conventions

### Component Structure
Every React component file follows this exact structure, in this order:

```typescript
// 1. External imports (libraries)
import { useState, useCallback } from 'react';
import { Handle, Position } from '@xyflow/react';

// 2. Internal imports (our packages)
import { FlowNode } from '@flowcode/types';
import { Button } from '@flowcode/ui';

// 3. Relative imports (same app/package)
import { useCanvasStore } from '../stores/canvas-store';

// 4. Types/interfaces for this component
interface BlockNodeProps {
  node: FlowNode;
  isSelected: boolean;
}

// 5. Component definition (named export, arrow function)
export const BlockNode = ({ node, isSelected }: BlockNodeProps) => {
  // hooks first
  const [expanded, setExpanded] = useState(false);
  const updateNode = useCanvasStore((s) => s.updateNode);

  // derived state
  const visiblePorts = expanded ? node.data.ports : node.data.ports.filter(p => p.required);

  // callbacks
  const handleExpand = useCallback(() => setExpanded(prev => !prev), []);

  // render
  return (
    <div className={...}>
      {/* ... */}
    </div>
  );
};
```

### Component Rules
* One component per file. The filename matches the component name: `BlockNode.tsx` contains `export const BlockNode`.
* All components are functional (arrow functions). No class components.
* All components use named exports. No default exports (see TypeScript section).
* Props are defined as an interface named `[ComponentName]Props`, directly above the component.
* Hooks always come first in the component body, before any logic or derived state.
* `useCallback` for every function passed as a prop to a child component (prevents unnecessary re-renders).
* `useMemo` for expensive computations that depend on props/state. Do not wrap trivial operations in `useMemo`.
* Never define components inside other components. Extract them to separate files.
* Event handlers are named `handle[Event]`: `handleClick`, `handleExpand`, `handleConnect`. Not `onClick`, `onExpand` (those are prop names, not handler names).

### Folder Structure Inside `apps/web/`
```text
apps/web/src/
├── components/
│   ├── canvas/         # Canvas-specific components
│   │   ├── BlockNode.tsx
│   │   ├── PortHandle.tsx
│   │   ├── ConnectionEdge.tsx
│   │   └── CanvasToolbar.tsx
│   ├── panels/         # Side panels and drawers
│   │   ├── ModuleSearch.tsx
│   │   ├── PropertyEditor.tsx
│   │   └── CodeViewer.tsx
│   ├── common/         # Shared app components
│   │   ├── ConsoleOutput.tsx
│   │   ├── CommandBar.tsx
│   │   └── HealthIndicator.tsx
│   └── layout/         # App layout
│       ├── AppShell.tsx
│       └── Sidebar.tsx
├── hooks/              # Custom hooks
│   ├── use-canvas.ts
│   ├── use-ai.ts
│   └── use-execution.ts
├── stores/             # Zustand stores
│   ├── canvas-store.ts
│   ├── project-store.ts
│   └── ui-store.ts
├── lib/                # Utility functions
│   ├── api-client.ts
│   └── formatters.ts
└── App.tsx
```

---

## 5. State Management (Zustand)
We use Zustand for all state management. No Redux, no Context API for state (Context is fine for dependency injection, like themes).
Every store follows a strict pattern.

### Store Pattern
```typescript
// stores/canvas-store.ts
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { devtools } from 'zustand/middleware';
import type { FlowGraph, FlowNode, FlowEdge } from '@flowcode/types';

interface CanvasState {
  // State
  graph: FlowGraph;
  selectedNodeIds: Set<string>;
  isRunning: boolean;

  // Actions (always prefixed with verb)
  addNode: (node: FlowNode) => void;
  removeNode: (nodeId: string) => void;
  updateNode: (nodeId: string, data: Partial<FlowNode>) => void;
  addEdge: (edge: FlowEdge) => void;
  removeEdge: (edgeId: string) => void;
  selectNodes: (nodeIds: string[]) => void;
  clearSelection: () => void;
  resetGraph: () => void;
}

export const useCanvasStore = create<CanvasState>()()
```

### Store Rules
* One store per domain: `canvas-store` for graph state, `project-store` for project metadata, `ui-store` for UI state (sidebar open, active panel, etc.).
* Stores are flat. Do not nest stores or create store hierarchies.
* Actions are named as verb + noun: `addNode`, `removeEdge`, `updateNode`. Never just `add`, `remove`, `update`.
* Use `immer` middleware for all stores. This allows direct mutation syntax while keeping state immutable under the hood.
* Use `devtools` middleware in development for Redux DevTools integration.
* Select only the state you need in components: `useCanvasStore((s) => s.selectedNodeIds)` - not `useCanvasStore()` which re-renders on every state change.
* Never call store actions directly in render. Always in event handlers or effects.

---

## 6. React Flow / Canvas Conventions
The canvas is built with React Flow (xyflow). These conventions ensure consistent behavior across all canvas-related code.

### Custom Node Types
Every block on the canvas is a custom React Flow node. All custom nodes are registered in a single `nodeTypes` object.

```typescript
// components/canvas/node-types.ts
import type { NodeTypes } from '@xyflow/react';
import { BlockNode } from './BlockNode';
import { GroupNode } from './GroupNode';
import { NoteNode } from './NoteNode';

export const nodeTypes: NodeTypes = {
  block: BlockNode,
  group: GroupNode,
  note: NoteNode,
} as const;
// Never register node types inline in <ReactFlow nodeTypes={...} />
// Always import from this file.
```

### Port Handles
* Input ports are always on the **LEFT** side of the block. Output ports are always on the **RIGHT** side. No exceptions.
* Port IDs follow the pattern: `{nodeId}-{direction}-{portName}`. Example: `node_1-input-file_path`, `node_1-output-dataframe`.
* Port colors are determined by data type and defined in the design system (Section 7). They are never hardcoded in components.
* Every port has a tooltip showing: port name, data type, required/optional, and description.

### Edge Conventions
* Edges use the "smoothstep" type for clean curved lines.
* Edge IDs follow the pattern: `{sourceNodeId}:{sourcePortId}->{targetNodeId}:{targetPortId}`.
* Edge colors inherit from the source port's data type color.
* Selected edges show with increased stroke width (3px vs 1.5px default) and a subtle glow.
* Animated edges (dashed moving line) indicate data is flowing during execution.

---

## 7. Styling (Tailwind CSS)

### Color Palette
All colors are defined as CSS custom properties in the Tailwind config and referenced by semantic name. Never use raw hex values in components.

| Token | Usage | Light Mode |
| :--- | :--- | :--- |
| `--color-bg-primary` | Main background (canvas) | `#FAFBFC` |
| `--color-bg-surface` | Block/panel backgrounds | `#FFFFFF` |
| `--color-bg-elevated` | Dropdowns, tooltips, modals | `#FFFFFF` |
| `--color-text-primary` | Main body text | `#1A202C` |
| `--color-text-secondary` | Labels, descriptions | `#718096` |
| `--color-text-muted` | Placeholders, hints | `#A0AEC0` |
| `--color-border-default` | Default borders | `#E2E8F0` |
| `--color-border-focus` | Focused element borders | `#3182CE` |
| `--color-accent-blue` | Primary actions, links | `#3182CE` |
| `--color-accent-green` | Success, valid connections | `#38A169` |
| `--color-accent-orange` | Warnings | `#DD6B20` |
| `--color-accent-red` | Errors, invalid connections | `#E53E3E` |

### Data Type Colors (Ports & Edges)

| Data Type | Color Name | Hex | Usage |
| :--- | :--- | :--- | :--- |
| DataFrame / Table | `port-dataframe` | `#3182CE` | Pandas DataFrames, tabular data |
| String / Text | `port-string` | `#38A169` | String values, text data |
| Number / Numeric | `port-number` | `#DD6B20` | int, float, numeric |
| Boolean | `port-boolean` | `#805AD5` | True/False values |
| Image | `port-image` | `#D53F8C` | Image arrays, PIL images |
| Model | `port-model` | `#E53E3E` | ML model objects |
| Array / List | `port-array` | `#319795` | Lists, numpy arrays |
| File / Path | `port-file` | `#718096` | File paths, file objects |
| Any / Generic | `port-any` | `#A0AEC0` | Untyped or polymorphic |

### Tailwind Rules
* Never use arbitrary values like `w-[347px]`. Use the design system tokens or extend the Tailwind config.
* Never use inline styles (`style={{...}}`). The only exception is dynamic positioning required by React Flow.
* Use semantic class names from the design system: `bg-surface`, `text-primary`, `border-default`. Not `bg-white`, `text-gray-800`, `border-gray-200`.
* Responsive design is mobile-last for this app (it is primarily a desktop tool). Use `min-width` breakpoints only where needed.
* Spacing uses a 4px base. Use Tailwind spacing scale: `p-1` (4px), `p-2` (8px), `p-3` (12px), `p-4` (16px).
* Animations use the design system's duration tokens: `duration-fast` (100ms), `duration-normal` (200ms), `duration-slow` (300ms). Never use custom durations.

---

## 8. Backend / API Conventions

### API Design
* All API routes follow REST conventions: GET for reading, POST for creating, PATCH for updating, DELETE for deleting.
* URL pattern: `/api/v1/{resource}/{id}`. Examples: `GET /api/v1/projects`, `POST /api/v1/projects`, `GET /api/v1/projects/:id/graph`.
* All request and response bodies are JSON. All responses include a consistent wrapper structure.

**Success response**
```json
{ "success": true, "data": { ... } }
```

**Error response**
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "..." } }
```

### API Route File Structure
```text
apps/api/src/
├── routes/
│   ├── projects.ts     # /api/v1/projects
│   ├── graphs.ts       # /api/v1/projects/:id/graph
│   ├── execution.ts    # /api/v1/execute
│   └── ai.ts           # /api/v1/ai/generate-block
├── services/           # Business logic (called by routes)
│   ├── project-service.ts
│   ├── graph-service.ts
│   ├── execution-service.ts
│   └── ai-service.ts
├── middleware/
│   ├── auth.ts
│   ├── error-handler.ts
│   └── rate-limiter.ts
└── index.ts
```

### Backend Rules
* Routes are thin: they validate input, call a service, and return the result. No business logic in route handlers.
* Services contain all business logic. They are framework-agnostic (no Fastify-specific code). This means they can be reused in the Tauri desktop app.
* Every route has input validation using Zod schemas. The Zod schema is the single source of truth for the API contract.
* Zod schemas are defined in `@flowcode/types` so both frontend and backend share them.
* WebSocket connections use a consistent message format: `{ type: string, payload: unknown }`.
* All message types are defined as a union type in `@flowcode/types`.

---

## 9. AI Service Layer Conventions
The AI service layer is a critical shared component. It wraps all AI interactions (Claude API, local models) behind a consistent interface so that callers never know or care which model is being used.

### The AI Client Interface
```typescript
// packages/ai-client/src/types.ts
interface AIBlockGenerationRequest {
  moduleName: string; // e.g., 'pandas.read_csv'
  context: FlowGraph; // current pipeline state
  language: 'python' | 'javascript';
}

interface AIBlockGenerationResponse {
  ports: Port[];
  description: string;
  suggestedConnections: SuggestedConnection[];
  confidence: number; // 0-1, how confident AI is
}

interface AIValidationRequest {
  sourcePort: Port;
  targetPort: Port;
  context: FlowGraph;
}

interface AIValidationResponse {
  valid: boolean;
  level: 'error' | 'warning' | 'ok';
  message: string;
  suggestedFix?: SuggestedFix;
}
// Every AI function follows this interface pattern.
// Callers never interact with Claude API or Ollama directly.
```

### Prompt Management
* All AI prompts are stored as template files in `packages/ai-client/src/prompts/`. Never write prompts inline in service code.
* Prompts use a templating format with `{{variable}}` placeholders. A `buildPrompt()` function fills in the variables.
* Every prompt has a version number in its filename: `block-generation.v3.txt`. When you change a prompt, create a new version. Keep old versions for rollback.
* Prompt outputs are validated against Zod schemas before being returned to callers. If the AI returns malformed data, retry once, then fail gracefully.

### Model Routing

| Task | Primary Model | Fallback | Latency Target |
| :--- | :--- | :--- | :--- |
| Block generation | Claude API | None (fail gracefully) | 3 seconds |
| Connection validation | Local model (Phi-3) | Claude API | < 500ms |
| Port type checking | Rule-based engine | Local model | < 50ms |
| NL-to-pipeline | Claude API | None | < 5 seconds |
| Pipeline analysis | Claude API | None | < 5 seconds |
| Code generation glue | Claude API | Local model | < 2 seconds |

### Caching Strategy
* All AI responses are cached aggressively.
* Block generation for a given module is cached indefinitely (the ports of `pandas.read_csv` do not change).
* Connection validation is cached per source-target port type pair.
* NL-to-pipeline is never cached (every request is unique).
* Cache is stored in Redis (cloud) or SQLite (desktop).

## 10. Graph Schema: The Shared Contract
This is the most important section of this document. The graph schema is the contract between all layers: frontend, backend, AI, and code generator.
If two developers disagree on anything, they should agree on this schema.

### LOCKED after Phase 0
The graph schema is finalized in Phase 0 and tagged as v1.
Any changes after Phase 0 require a migration script and team review.
Breaking changes require a schema version bump (v2) and backward compatibility layer.

```typescript
// packages/types/src/graph.ts
interface FlowGraph {
  id: string;
  version: '1.0';
  name: string;
  language: 'python' | 'javascript';
  nodes: FlowNode[];
  edges: FlowEdge[];
  metadata: GraphMetadata;
}

interface FlowNode {
  id: string; // unique, format: 'node_{uuid_short}'
  type: 'block' | 'group' | 'note';
  position: { x: number; y: number };
  data: {
    moduleName: string; // e.g., 'pandas.read_csv'
    label: string; // display name
    description: string;
    category: NodeCategory;
    ports: Port[];
    parameters: Parameter[]; // configured values
    aiGenerated: boolean; // was this block created by AI?
    cached: boolean; // was this restored from cache?
  };
}

interface Port {
  id: string; // unique within node
  label: string;
  direction: 'input' | 'output';
  dataType: PortDataType;
  required: boolean;
  description: string;
  defaultValue?: unknown;
}

interface FlowEdge {
  id: string;
  source: string; // source node ID
  sourceHandle: string; // source port ID
  target: string; // target node ID
  targetHandle: string; // target port ID
  validated: boolean;
  validationLevel: 'ok' | 'warning' | 'error';
}

type PortDataType = 
  | 'dataframe' | 'series' | 'string' | 'number'
  | 'boolean' | 'image' | 'model' | 'array'
  | 'file' | 'dict' | 'any';

type NodeCategory =
  | 'data-io' | 'data-transform' | 'data-clean'
  | 'ml-model' | 'ml-evaluate' | 'visualization'
  | 'utility' | 'custom';
```

### Schema Rules
* All IDs are generated using `nanoid(10)` - short, URL-safe, collision-resistant. Not UUIDs (too long for display).
* Node IDs are prefixed: `node_abc123def4`. Edge IDs are derived: `{sourceNodeId}:{sourcePortId}->{targetNodeId}:{targetPortId}`.
* The graph is serialized as JSON. It must be valid JSON - no functions, no undefined, no circular references.
* Every graph has a version field. The code engine checks the version before compiling. Unknown versions are rejected.
* Zod schemas for every interface are defined alongside the TypeScript interfaces. Both are exported from `@flowcode/types`.

---

## 11. File & Folder Naming

| Item | Convention | Example |
| :--- | :--- | :--- |
| React components | `PascalCase.tsx` | `BlockNode.tsx`, `ModuleSearch.tsx` |
| Hooks | `use-kebab-case.ts` | `use-canvas.ts`, `use-ai.ts` |
| Zustand stores | `kebab-case-store.ts` | `canvas-store.ts`, `project-store.ts` |
| Utility functions | `kebab-case.ts` | `graph-utils.ts`, `formatters.ts` |
| Type files | `kebab-case.ts` | `graph.ts`, `api-contracts.ts` |
| Test files | `[name].test.ts(x)` | `BlockNode.test.tsx`, `graph-utils.test.ts` |
| Folders | `kebab-case` | `components/`, `canvas/`, `data-io/` |
| Constants | `SCREAMING_SNAKE_CASE` | `MAX_NODES`, `DEFAULT_ZOOM`, `PORT_COLORS` |
| Environment vars | `FLOWCODE_[NAME]` | `FLOWCODE_API_URL`, `FLOWCODE_AI_KEY` |
| CSS variables | `--color-[semantic]` | `--color-bg-surface`, `--color-port-dataframe` |
| API routes | `/kebab-case` | `/api/v1/generate-block`, `/api/v1/run-pipeline` |
| Git branches | `type/description` | `feature/canvas-blocks`, `fix/port-validation` |

### Naming Anti-Patterns
**DO**
`canvas-store.ts`
`BlockNode.tsx`
`use-canvas.ts`
`graph-utils.ts`

**DON'T**
`canvasStore.ts` (camelCase file)
`blockNode.tsx` (lowercase component)
`useCanvas.ts` (no dash in hooks)
`GraphUtils.ts` (PascalCase util)

---

## 12. Git Workflow & Branching

### Branch Strategy
* `main`: Production-ready code. Always deployable.
* `develop`: Integration branch. All features merge here first.
* `feature/canvas-blocks`: Phase 1A work
* `feature/ai-service`: Phase 1B work
* `feature/execution`: Phase 1C work
* `fix/port-validation`: Bug fixes
* `release/v1.0`: Release preparation

### Rules
* Phase 0 work happens directly on `develop`. After Phase 0 is complete, `develop` is merged to `main` and tagged `v0.1.0`.
* After Phase 0, ALL work happens on feature branches. No direct commits to `develop` or `main`.
* Feature branches are named: `feature/[phase]-[description]`. Examples: `feature/1a-block-rendering`, `feature/1b-ai-generation`, `feature/2a-nl-builder`.
* Fix branches are named: `fix/[description]`. Examples: `fix/port-validation-crash`, `fix/edge-rendering`.
* Every feature branch is merged via Pull Request. PRs require: CI passing (lint + type-check + tests + build), at least 1 code review, no merge conflicts with `develop`.
* Merge strategy: squash merge for features (clean history), regular merge for releases.
* Merge to `develop` at least weekly for active branches. Long-lived branches that diverge too far from `develop` become merge nightmares. Rebase on `develop` frequently.

### Commit Messages
We use Conventional Commits format strictly:
```text
feat(canvas): add block expand/collapse animation
fix(ai): handle timeout on block generation request
refactor(graph): simplify edge validation logic
docs(readme): update setup instructions
test(code-gen): add tests for DataFrame port compilation
chore(deps): update react-flow to v12.1.0
```
* Format: `type(scope): description`
* Types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `style`, `perf`
* Scope: `canvas`, `ai`, `graph`, `code-gen`, `execution`, `ui`, `api`

---

## 13. Testing Standards

### What to Test

| Layer | Test Type | Tool | Minimum Coverage |
| :--- | :--- | :--- | :--- |
| Graph schema | Unit tests | Vitest | 100% of validation functions |
| Graph engine | Unit tests | Vitest | 90% line coverage |
| Code generator | Snapshot tests | Vitest | Every node type has a snapshot |
| AI client | Integration tests | Vitest + MSW (mocked API) | Every AI endpoint mocked |
| React components | Component tests | Vitest + Testing Library | All interactive components |
| API routes | Integration tests | Vitest + Supertest | Every route, happy + error path |
| Canvas interactions | E2E tests | Playwright | Core user flows (add, connect, run) |

### Test File Location
* Test files live next to the code they test: `BlockNode.tsx` and `BlockNode.test.tsx` are in the same folder.
* E2E tests live in a top-level `tests/e2e/` folder.
* Test fixtures and helpers live in `tests/helpers/` and `tests/fixtures/`.

### Test Writing Rules
* Test names describe behavior, not implementation: "should show error when connecting incompatible ports" not "should call validateConnection with correct params".
* Each test tests one thing. No test should have more than 3 assertions (`expect` statements).
* Use factories for test data. Never hardcode test objects inline. Create a `test/factories/` folder with functions like `createTestNode()`, `createTestEdge()`, `createTestGraph()`.
* Mock external dependencies (AI API, file system, Docker). Never make real API calls in tests.
* Tests run in under 30 seconds total. If they take longer, something is wrong.

---

## 14. Error Handling

### Error Classes
We define custom error classes for each domain. All errors extend a base `FlowCodeError` class.
This allows consistent error handling and reporting across the entire application.

```typescript
// packages/types/src/errors.ts
class FlowCodeError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly context?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'FlowCodeError';
  }
}

class GraphValidationError extends FlowCodeError { ... }
class AIServiceError extends FlowCodeError { ... }
class ExecutionError extends FlowCodeError { ... }
class ConnectionError extends FlowCodeError { ... }
```

### Error Handling Rules
* Never catch errors silently. Every catch block either rethrows, logs, or displays to the user.
* Use error boundaries in React for unexpected rendering errors. Each major panel (canvas, sidebar, console) has its own error boundary so one panel crashing does not take down the whole app.
* AI failures are graceful: if the AI fails to generate a block, show the user a manual port editor.
* If validation fails, let the connection proceed with a warning. The app must never become unusable because of an AI service outage.
* Network errors show a clear message with a retry button. Not a generic "Something went wrong."
* All errors include a code (machine-readable) and a message (human-readable). The code is used for programmatic handling, the message is shown to users.

---

## 15. Environment Variables & Configuration

### Variable Naming
All environment variables are prefixed with `FLOWCODE_` to avoid conflicts. The prefix is mandatory.

```text
# .env.example (committed to repo, .env is gitignored)

# API
FLOWCODE_API_URL=http://localhost:3001
FLOWCODE_API_PORT=3001

# AI
FLOWCODE_CLAUDE_API_KEY=sk-ant-...
FLOWCODE_CLAUDE_MODEL=claude-sonnet-4-5-20250929
FLOWCODE_LOCAL_MODEL_URL=http://localhost:11434

# Execution
FLOWCODE_SANDBOX_IMAGE=flowcode-sandbox:latest
FLOWCODE_SANDBOX_TIMEOUT_MS=30000

# Database
FLOWCODE_DATABASE_URL=postgresql://...

# Feature Flags
FLOWCODE_ENABLE_LOCAL_AI=false
FLOWCODE_ENABLE_EXECUTION=true
```

### Configuration Rules
* Never hardcode configuration values. Always use environment variables.
* Every environment variable has a Zod validation schema loaded at startup.
* Missing or invalid variables crash the app immediately with a clear error message listing what is missing.
* A `.env.example` file is committed to the repo with all required variables and their descriptions. The actual env file is gitignored.
* Feature flags control incomplete features during parallel development. For example, `FLOWCODE_ENABLE_EXECUTION=false` hides the Run button until the execution sandbox is ready.

---

## 16. Code Review Checklist
Every Pull Request is reviewed against this checklist. Both human reviewers and AI reviewers (if used) apply the same criteria.

### Before Submitting a PR
1.  CI is green (lint, type-check, tests, build all pass)
2.  No `console.log` statements left in production code (use the logger utility)
3.  No "any" types (unless there is a documented, unavoidable reason in a comment)
4.  New components have at least one test
5.  New API routes have validation schemas
6.  New AI prompts are versioned files, not inline strings
7.  File and folder names follow the naming conventions (Section 11)
8.  No hardcoded colors, magic numbers, or raw strings. Use the design system and constants.
9.  PR description includes: what changed, why, how to test, and screenshots if visual

### Reviewer Checks
1.  Does this change respect the graph schema contract? If it modifies the schema, is there a migration?
2.  Is new state managed in Zustand (not local state) if it is shared across components?
3.  Are error cases handled? What happens when the AI fails? The network drops? The user provides bad input?
4.  Does the code import from `@flowcode/types` and `@flowcode/ui` for shared types and components? (Not duplicating them locally.)
5.  Is the code testable? Could you write a test for this function without mocking 10 dependencies?
6.  Performance: are there unnecessary re-renders? Unoptimized loops over large datasets? Missing useCallback/useMemo?

---

## 17. Merge Protocol: How Phases Come Together
This is the process for integrating parallel work streams. It prevents merge chaos and ensures the product stays stable.

### Weekly Integration Ritual
1.  Every Friday, all active feature branches rebase on the latest `develop`. This is mandatory.
2.  If rebase conflicts exist, the developer resolves them immediately, not "next week."
3.  After rebase, run the full test suite locally. Fix any failures before pushing.

### Phase Merge Sequence
When a phase sub-stream is complete (e.g., Phase 1A is done), it merges into `develop` in a specific order to minimize conflicts:
1.  **Shared packages merge first:** any changes to `@flowcode/types`, `@flowcode/ui`, `@flowcode/graph-engine` merge before app-level changes. This ensures everyone's imports work.
2.  **Backend changes merge second:** API routes, services, database migrations.
3.  **Frontend changes merge last:** React components, canvas code, UI integrations.
4.  After merge, the full E2E test suite runs on `develop`. If any test fails, the merge is reverted until fixed.

### Integration Branches for Major Merges
When two large feature branches need to merge (e.g., Phase 1A canvas + Phase 1B AI), create an integration branch:
```bash
git checkout develop
git checkout -b integration/1a-1b-merge
git merge feature/1a-canvas-blocks
git merge feature/1b-ai-service
# Resolve conflicts, run tests, fix issues
# When stable, merge integration branch into develop
git checkout develop
git merge integration/1a-1b-merge
```

### The Feature Flag Approach
Incomplete features that are merged to `develop` must be hidden behind feature flags.
For example, the AI service can be merged even if the UI is not ready by using `FLOWCODE_ENABLE_AI_BLOCKS=false`. The canvas shows hardcoded blocks while the flag is off, and AI-generated blocks when it is on.
This allows continuous integration without exposing unfinished work.

---

## 18. Documentation Standards

### Code Comments
* Comment **WHY**, not WHAT. The code shows what it does. Comments explain why a particular approach was chosen.
* Every complex function has a JSDoc comment explaining: what it does (one sentence), parameters and return value, and any side effects.
* TODO comments include a ticket/issue reference: `// TODO (FC-123): handle edge case for empty graphs`. Bare TODOs are not allowed.

**DO**
```typescript
// Topological sort ensures blocks execute in dependency order.
// BFS would visit nodes breadth-first which doesn't respect data flow dependencies.
function topoSort(graph) { ... }
```
**DON'T**
```typescript
// Sort the graph nodes
function topoSort(graph) { }
```

### README Files
* Every package and app has a `README.md` with: what this package does (one paragraph), how to install/set up, how to run/build, key architecture decisions, and links to relevant sections of this standards document.
* The root `README.md` is the entry point for new developers. It includes: project overview, prerequisites, setup instructions (should be one command: `npm install && npm run dev`), and links to each package README.

### Architecture Decision Records (ADRs)
* Major technical decisions are recorded in a `docs/adr/` folder. Each ADR is a markdown file that explains: the context (what problem we faced), the decision (what we chose), the alternatives considered, and the consequences.
* Examples of decisions that need an ADR: choosing React Flow over alternatives, choosing Zustand over Redux, choosing nanoid over UUID, choosing Fastify over Express, choosing the graph schema structure.
* ADRs are numbered sequentially: `001-choose-react-flow.md`, `002-graph-schema-design.md`.

---
This is a living document.
It is committed to the repo at `docs/CODING_STANDARDS.md` and updated via Pull Request.
If you think a rule should change, propose it. If it's approved, update this document first, then the code.