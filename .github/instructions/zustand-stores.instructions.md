---
applyTo: "**/stores/**/*.ts"
---

# Zustand Store Conventions for FlowCode (V2.1)

## Store Domains (One Store Per Domain)
- `canvas-store.ts` — Nodes, edges, selection, viewport. The visual graph state.
- `project-store.ts` — Project metadata, save/load, undo/redo history.
- `ui-store.ts` — Panels, modals, sidebar, command palette, toasts.
- `artifact-store.ts` — Verification artifacts from AI operations. (V2.1)
- `quota-store.ts` — Current user's token usage and tier info. (V2.1)

## Store File Structure
```typescript
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { FlowNode, FlowEdge, Artifact } from '@flowcode/types';

// 1. State interface
interface CanvasState {
  nodes: FlowNode[];
  edges: FlowEdge[];
  selectedNodeIds: Set<string>;
}

// 2. Actions interface
interface CanvasActions {
  addNode: (node: FlowNode) => void;
  removeNode: (nodeId: string) => void;
  updateNode: (nodeId: string, patch: Partial<FlowNode>) => void;
}

// 3. Store creation (immer middleware always)
export const useCanvasStore = create<CanvasState & CanvasActions>()(
  immer((set) => ({
    // initial state
    nodes: [],
    edges: [],
    selectedNodeIds: new Set(),

    // actions (mutate draft directly thanks to immer)
    addNode: (node) => set((draft) => { draft.nodes.push(node); }),
    removeNode: (nodeId) => set((draft) => {
      draft.nodes = draft.nodes.filter((n) => n.id !== nodeId);
    }),
    updateNode: (nodeId, patch) => set((draft) => {
      const node = draft.nodes.find((n) => n.id === nodeId);
      if (node) Object.assign(node, patch);
    }),
  }))
);
```

## Rules
- Action names: `verb` + `Noun` — `addNode`, `removeEdge`, `createArtifact`, `consumeTokens`.
- Always use `immer` middleware. Mutate draft directly.
- Select only what you need: `useCanvasStore((s) => s.nodes)` — never bare `useCanvasStore()`.
- Never store derived state. Compute it with selectors or `useMemo`.
- No async logic inside stores. Async goes in services; stores only hold the result.
- No cross-store imports. If stores need to communicate, do it in the component or a service.

## Artifact Store (V2.1)
- Stores all verification artifacts produced by the agentic layer.
- Actions: `createArtifact`, `updateArtifactStatus`, `getArtifactsForNode`, `getArtifactsForEdge`, `clearArtifacts`.
- Artifacts are immutable once status is `completed`. New operation = new artifact.
- Canvas components read from artifact-store to display badges, tooltips, reports.

## Quota Store (V2.1)
- Mirrors backend quota state on the frontend for UI display.
- Actions: `setQuota`, `refreshQuota`.
- The status bar component reads from quota-store to show usage indicator.
- Refreshed on app load and after every AI operation.
