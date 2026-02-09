# FlowCode — Phase 1A: Core Canvas & Block System Implementation Guide

### The Complete Step-by-Step Blueprint for Weeks 4–7

**Version 2.1 — February 2026**

---

## WHY THIS DOCUMENT EXISTS

Phase 1A transforms the Phase 0 scaffold into a **fully interactive visual pipeline builder**. After Phase 1A, a user can drag modules onto the canvas, connect them with type-validated edges, configure parameters, undo/redo any action, and have their work auto-saved. No AI yet — pure canvas mechanics.

This document turns the high-level Phase 1A description (Dev Pipeline §7) into **exact, actionable tasks** with file paths, code patterns, acceptance criteria, and the order they must be done in.

---

## TABLE OF CONTENTS

1. [Prerequisites & Starting State](#1-prerequisites--starting-state)
2. [Week 4: Block Rendering Upgrade & Port System](#2-week-4-block-rendering-upgrade--port-system)
3. [Week 5: Parameter Configuration Panel](#3-week-5-parameter-configuration-panel)
4. [Week 6: Connection System & Type Validation](#4-week-6-connection-system--type-validation)
5. [Week 7: Canvas Polish, Undo/Redo, Auto-Save & Keyboard Shortcuts](#5-week-7-canvas-polish-undoredo-auto-save--keyboard-shortcuts)
6. [Phase 1A Deliverables Checklist](#6-phase-1a-deliverables-checklist)
7. [Phase 1A Success Metrics](#7-phase-1a-success-metrics)
8. [What Happens After Phase 1A](#8-what-happens-after-phase-1a)

---

## 1. Prerequisites & Starting State

### 1.1 Where Phase 0 Left Off

**Branch:** `feat/phase-1a-core-canvas` (branched from `main` at `9a50c3c`)
**Build status:** Green — `pnpm build`, `pnpm lint`, `pnpm test` all pass (47 tests)

**What exists and works:**

| Component                | Location                                           | Status                                                                                       |
| ------------------------ | -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **Block node rendering** | `apps/web/src/components/canvas/BlockNode.tsx`     | Working — category-colored header, port handles with tooltips, collapse/expand, cache button |
| **Canvas view**          | `apps/web/src/components/canvas/CanvasView.tsx`    | Working — React Flow integration, drag-drop from sidebar, connection drawing, selection sync |
| **Canvas store**         | `apps/web/src/stores/canvas-store.ts`              | Working — 10 actions (add/remove/update node, add/remove edge, select, cache/restore, reset) |
| **Module search**        | `apps/web/src/components/panels/ModuleSearch.tsx`  | Working — 50-module index, text search, category filters, drag-to-canvas                     |
| **Cache tray**           | `apps/web/src/components/panels/CacheTray.tsx`     | Working — shows cached nodes, click/drag to restore                                          |
| **App shell**            | `apps/web/src/components/layout/AppShell.tsx`      | Working — 3-panel layout (left sidebar, canvas, right sidebar), bottom cache tray            |
| **Toolbar**              | `apps/web/src/components/layout/CanvasToolbar.tsx` | Working — New button, disabled Undo/Redo, quota placeholder                                  |
| **Graph schema**         | `packages/types/src/graph.ts`                      | Complete — All types, Zod schemas, ID generators, type guards                                |
| **Artifact types**       | `packages/types/src/artifacts.ts`                  | Complete — 6 artifact types with Zod schemas                                                 |
| **UI components**        | `packages/ui/src/`                                 | Complete — Button, Card, Badge, Input, Tooltip, IconButton + 6 artifact display components   |
| **Design tokens**        | `packages/ui/src/tokens/`                          | Complete — semantic colors, port-type colors                                                 |

**What is a stub / placeholder:**

| Component             | Location                                       | What's Missing                                                                            |
| --------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Graph validation**  | `packages/graph-engine/src/validate.ts`        | Placeholder type only — needs `validateGraph()`, `validateConnection()`, `validatePort()` |
| **Graph traversal**   | `packages/graph-engine/src/traverse.ts`        | Placeholder type only — needs `topologicalSort()`, `findCycles()`, `getExecutionOrder()`  |
| **Graph compilation** | `packages/graph-engine/src/compile.ts`         | Placeholder type only — needs `compileGraph()`, `resolveNodeDependencies()`               |
| **Property editor**   | Right sidebar in `AppShell.tsx`                | Static placeholder text — needs full parameter editing UI                                 |
| **Undo/Redo**         | `CanvasToolbar.tsx` buttons                    | Disabled buttons — needs history tracking in store                                        |
| **Node types**        | `apps/web/src/components/canvas/node-types.ts` | Only `block` registered — `group` and `note` deferred                                     |
| **Common components** | `apps/web/src/components/common/`              | Empty (`.gitkeep`)                                                                        |
| **Lib utilities**     | `apps/web/src/lib/`                            | Empty (`.gitkeep`)                                                                        |

### 1.2 Phase 1A Scope (from Dev Pipeline §7)

**Dev Pipeline Tasks 19–30:**

| #   | Task                                                                                          | Week |
| --- | --------------------------------------------------------------------------------------------- | ---- |
| 19  | Design and implement the block component with header, body, and ports                         | 4–5  |
| 20  | Implement the port system with colored circles (type-based colors)                            | 4–5  |
| 21  | Implement expand/collapse for blocks (show all vs common ports)                               | 4–5  |
| 22  | Build the parameter configuration panel (right-side panel)                                    | 4–5  |
| 23  | Port definitions are hardcoded for top 20 modules (AI replaces in Phase 1B)                   | 4–5  |
| 24  | Add empty artifact overlay area on each block (invisible until Phase 1B)                      | 4–5  |
| 25  | Implement edge drawing with snap-to-valid-ports                                               | 6–7  |
| 26  | Implement basic type checking on connections (no AI yet)                                      | 6–7  |
| 27  | Implement edge styling (bezier curves, colored by type, animated during execution)            | 6–7  |
| 28  | Add canvas controls: minimap, zoom, fit-to-view, grid snapping                                | 6–7  |
| 29  | Add undo/redo, keyboard shortcuts, auto-save                                                  | 6–7  |
| 30  | Add artifact panel slot at bottom of canvas (empty, will show validation reports in Phase 1B) | 6–7  |

**Note:** Tasks 19, 20, 21, 23, 24, 28 are partially or fully done from Phase 0. This guide focuses on what's remaining and what needs enhancement.

### 1.3 What Phase 0 Already Covered (No Rework Needed)

- ✅ Task 19: Block component exists (`BlockNode.tsx`) — header, body, ports. **Enhancement needed:** port expand/collapse modes (all vs common).
- ✅ Task 20: Port system exists — colored circles by type. **Already done.**
- ✅ Task 21: Expand/collapse toggles between full ports and summary view. **Already done.**
- ✅ Task 23: All 50 modules have hardcoded port definitions. **Already done.**
- ✅ Task 24: Confidence badge slot exists (`data-slot="confidence-badge"`). **Already done.**
- ✅ Task 28: Minimap, Controls, grid snapping exist. **Enhancement needed:** fit-to-view button, zoom level display.
- ✅ Task 30: Bottom panel exists (cache tray). **Enhancement needed:** add artifact panel tab alongside cache tray.

---

## 2. Week 4: Block Rendering Upgrade & Port System

**Goal:** Enhance the existing block node with advanced port features, proper edge-target restrictions, and visual polish.

---

### Task 4.1: Graph Engine — `validateConnection()` (Foundation for Everything)

**Why first:** Connection validation is used by the canvas (snap-to-valid), the property editor (port compatibility), and the graph compilation. Build it now, use it everywhere.

**File:** `packages/graph-engine/src/validate.ts`

**What to implement:**

```typescript
// packages/graph-engine/src/validate.ts
import type {
  FlowEdge,
  FlowNode,
  FlowGraph,
  Port,
  PortDataType,
  ValidationLevel,
} from '@flowcode/types';

/** Result of validating a single connection */
interface ConnectionValidationResult {
  valid: boolean;
  level: ValidationLevel;
  message: string;
  sourcePort: Port;
  targetPort: Port;
}

/** Result of validating the entire graph */
interface GraphValidationResult {
  valid: boolean;
  errors: GraphValidationIssue[];
  warnings: GraphValidationIssue[];
}

interface GraphValidationIssue {
  type: 'error' | 'warning';
  message: string;
  nodeId?: string;
  edgeId?: string;
}
```

**Type compatibility rules (no AI — pure rules engine):**

```
Same type → OK (green)
'any' on either side → OK (green)
number → string OK with warning ("implicit conversion")
series → dataframe OK with warning ("auto-wrap")
array → series OK (green)
dataframe → series WARNING ("column selection needed")
model → any-non-model ERROR ("incompatible")
All other mismatches → ERROR
```

**Port validation rules:**

```
1. Output port → Input port only (never input→input or output→output)
2. One input port can have at most one incoming edge
3. Output ports can have multiple outgoing edges
4. Self-connections not allowed (sourceNode === targetNode)
5. Duplicate edges not allowed (same source port → same target port)
```

**`validateGraph()` checks:**

```
1. All edge source/target node IDs exist in the graph
2. All edge source/target handles match actual port IDs
3. No duplicate edges
4. No cycles (uses findCycles() from traverse.ts)
5. Required input ports without incoming edges → warning
6. Disconnected nodes (no edges) → info (not error)
```

**Acceptance criteria:**

- [ ] `validateConnection(sourcePort, targetPort, existingEdges)` returns `ConnectionValidationResult`
- [ ] `validatePort(port)` validates port schema
- [ ] `validateGraph(graph)` returns `GraphValidationResult`
- [ ] Type compatibility matrix covers all 11 × 11 combinations
- [ ] Tests: 25+ test cases covering each rule

**Commit:** `feat(graph): implement connection and graph validation`

---

### Task 4.2: Graph Engine — `topologicalSort()`, `findCycles()`, `getExecutionOrder()`

**File:** `packages/graph-engine/src/traverse.ts`

**What to implement:**

```typescript
// packages/graph-engine/src/traverse.ts
import type { FlowGraph, FlowNode, FlowEdge } from '@flowcode/types';

/**
 * Returns nodes in topological execution order.
 * @throws GraphValidationError if the graph contains cycles.
 */
export function topologicalSort(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[];

/**
 * Detects cycles in the graph. Returns arrays of node IDs forming each cycle.
 * Empty array means the graph is a valid DAG.
 */
export function findCycles(nodes: FlowNode[], edges: FlowEdge[]): string[][];

/**
 * Returns the execution order with dependency metadata.
 * Each entry includes the node and its direct predecessors.
 */
export function getExecutionOrder(
  nodes: FlowNode[],
  edges: FlowEdge[],
): Array<{ node: FlowNode; dependencies: string[] }>;
```

**Algorithm:** Kahn's algorithm for topological sort (BFS-based, naturally detects cycles).

**Acceptance criteria:**

- [ ] `topologicalSort` returns correct order for linear, branching, and merging DAGs
- [ ] `findCycles` returns cycle paths for invalid graphs
- [ ] `getExecutionOrder` includes dependency list per node
- [ ] Throws `GraphValidationError` for cyclic graphs
- [ ] Tests: 15+ cases including empty graph, single node, diamond DAG, cycle detection

**Commit:** `feat(graph): implement topological sort and cycle detection`

---

### Task 4.3: Graph Engine — `resolveNodeDependencies()` and barrel export

**File:** `packages/graph-engine/src/compile.ts`

**What to implement:**

```typescript
// packages/graph-engine/src/compile.ts
import type { FlowGraph, FlowNode, FlowEdge } from '@flowcode/types';

/**
 * For a given node, returns all upstream nodes it depends on (transitively).
 */
export function resolveNodeDependencies(
  nodeId: string,
  nodes: FlowNode[],
  edges: FlowEdge[],
): FlowNode[];

/**
 * Returns the set of Python packages required by a graph.
 */
export function resolvePackageDependencies(nodes: FlowNode[]): string[];
```

**File:** `packages/graph-engine/src/index.ts` — update barrel to export all real functions.

**Acceptance criteria:**

- [ ] `resolveNodeDependencies` returns correct transitive closure
- [ ] `resolvePackageDependencies` extracts unique package names from `moduleName`
- [ ] Index re-exports everything
- [ ] Tests: 8+ cases

**Commit:** `feat(graph): implement dependency resolution and package extraction`

---

### Task 4.4: Enhanced Block Node — Port Grouping (All vs Common)

**File:** `apps/web/src/components/canvas/BlockNode.tsx`

**Enhancement:** Currently collapse hides ALL ports. Add a mode that shows only **required/primary** ports (collapsed = summary, expanded = all ports with optional ones).

**Behavior:**

- **Collapsed:** Shows port count only (`3 in / 2 out`) — this exists already.
- **Default (normal):** Shows required ports + first optional port per direction.
- **Expanded:** Shows ALL ports including optional ones.

**Implementation:**

- Add a new state: `viewMode: 'collapsed' | 'normal' | 'expanded'`
- Click collapse toggles: `expanded → normal → collapsed → expanded` (3-way)
- Port filtering logic:
  ```typescript
  const visibleInputs =
    viewMode === 'expanded'
      ? inputPorts
      : viewMode === 'normal'
        ? inputPorts.filter((p) => p.required || inputPorts.indexOf(p) < 3)
        : [];
  ```

**Acceptance criteria:**

- [ ] Three view modes cycle correctly
- [ ] Default view shows up to 3 ports per side (required first)
- [ ] Expanded view shows all ports
- [ ] Collapsed view shows count summary (already done)
- [ ] Port handles remain functional in all modes

**Commit:** `feat(canvas): add three-mode port visibility to block nodes`

---

### Task 4.5: Edge Styling — Type-Colored, Animated, Validation-Aware

**File:** `apps/web/src/components/canvas/CustomEdge.tsx` (NEW)
**File:** `apps/web/src/components/canvas/edge-types.ts` (NEW)

**What to implement:**

Custom edge component that:

1. Uses `smoothstep` path (React Flow built-in)
2. Colors by the **source port data type** (same `PORT_COLOR` palette as port handles)
3. Shows validation state: solid green for OK, dashed orange for warning, dashed red for error
4. Animated dash pattern during execution (Phase 1C will toggle this)
5. Shows a delete button on hover (small × at the midpoint)
6. Has a hover tooltip showing: source port name → target port name, data type, validation status

**Edge data shape (extends `FlowEdge`):**

```typescript
interface CustomEdgeData {
  sourcePortType: PortDataType;
  validationLevel: ValidationLevel;
  validationMessage: string;
  animated: boolean; // for execution phase — false by default
}
```

**Registration:** Register custom edge type in `edge-types.ts`, pass to `<ReactFlow>`.

**Acceptance criteria:**

- [ ] Edges colored by source port data type
- [ ] Validation-aware styling (green/orange/red)
- [ ] Delete button appears on hover
- [ ] Tooltip shows connection info on hover
- [ ] Edge type registered and used in `CanvasView`

**Commit:** `feat(canvas): implement custom edge with type coloring and validation styling`

---

### Task 4.6: Canvas — Snap-to-Valid-Ports

**File:** `apps/web/src/components/canvas/CanvasView.tsx`

**Enhancement:** When user starts dragging a new connection from a source port, only valid target ports should be highlighted/enabled. Invalid ports should be dimmed.

**Implementation:**

```typescript
// Track connection-in-progress state
const [connectingFrom, setConnectingFrom] = useState<{
  nodeId: string;
  portId: string;
  portType: PortDataType;
  direction: PortDirection;
} | null>(null);

// When connection starts: set connectingFrom
// When connection ends: clear connectingFrom
// Pass connectingFrom to BlockNode as prop → BlockNode dims invalid ports
```

**React Flow hooks:**

- `onConnectStart`: fires when drag begins from a port handle
- `onConnectEnd`: fires when drag ends (connection made or cancelled)

**Port dimming logic in BlockNode:**

- If `connectingFrom` is null → all ports normal
- If source is an output → only show input ports as valid targets
- Apply type compatibility from `validateConnection` to determine which target ports are compatible
- Incompatible ports: `opacity-30 pointer-events-none`
- Compatible ports: `ring-2 ring-accent-primary animate-pulse`

**Acceptance criteria:**

- [ ] Starting a connection dims incompatible ports on all other nodes
- [ ] Compatible ports highlight with a ring
- [ ] Cannot connect to incompatible ports (connection rejected)
- [ ] Visual feedback clears on connection end

**Commit:** `feat(canvas): snap-to-valid-ports with type checking`

---

### Task 4.7: Connection Validation on Edge Creation

**File:** `apps/web/src/components/canvas/CanvasView.tsx` — `handleConnect`

**Enhancement:** Currently `handleConnect` creates an edge with no validation. Add validation:

```typescript
const handleConnect = useCallback(
  (connection: Connection) => {
    // 1. Find source and target ports from node data
    // 2. Run validateConnection() from @flowcode/graph-engine
    // 3. If ERROR: reject connection, show toast
    // 4. If WARNING: create edge with warning level, show toast
    // 5. If OK: create edge with ok level
  },
  [nodes, edges, addEdge],
);
```

**Acceptance criteria:**

- [ ] Incompatible connections are blocked with a toast message
- [ ] Warning connections are allowed but edge shows warning styling
- [ ] Valid connections show green edge
- [ ] Duplicate edge creation prevented
- [ ] Self-connections prevented

**Commit:** `feat(canvas): validate connections on edge creation`

---

## 3. Week 5: Parameter Configuration Panel

**Goal:** Build the property editor right panel that lets users configure block parameters.

---

### Task 5.1: Property Editor — Panel Component

**File:** `apps/web/src/components/panels/PropertyEditor.tsx` (NEW)

**What to implement:**

A detail panel that appears in the right sidebar when a block is selected. Shows:

1. **Block header:** Module name, category badge, description
2. **Port summary:** List of input/output ports with data types
3. **Parameters section:** Editable form fields for each parameter
4. **Connections section:** List of connected edges (source → target)

**Parameter form fields by type:**

| `Parameter.type` | UI Control                                                | Notes |
| ---------------- | --------------------------------------------------------- | ----- |
| `string`         | `<Input>` text field                                      |       |
| `number`         | `<Input type="number">` with step                         |       |
| `boolean`        | Toggle switch / checkbox                                  |       |
| `select`         | Dropdown from `parameter.options[]`                       |       |
| `code`           | Textarea with monospace font (Monaco placeholder for now) |       |

**State flow:**

- Reads `selectedNodeIds[0]` from `useCanvasStore`
- If no node selected → show "Select a block to edit" message
- If multi-select → show "Multiple nodes selected (N)" with bulk actions placeholder
- If single node → show full property editor

**Parameter editing:**

- On change: call `updateNodeData(nodeId, { parameters: updatedParams })` on the canvas store
- **New store action needed:** `updateNodeData(nodeId: string, dataPatch: Partial<FlowNodeData>)`
  (more granular than `updateNode` which patches the entire `FlowNode`)

**Acceptance criteria:**

- [ ] Panel shows when a single node is selected
- [ ] All parameter types render correct form controls
- [ ] Editing a parameter updates the store
- [ ] Panel updates when selecting a different node
- [ ] Empty state shown when no node selected
- [ ] Label shows when multiple nodes selected

**Commit:** `feat(canvas): build parameter configuration panel`

---

### Task 5.2: Store Enhancement — `updateNodeData`, `clearCache`

**File:** `apps/web/src/stores/canvas-store.ts`

**New actions:**

```typescript
interface CanvasActions {
  // ... existing actions ...

  /** Update only the data portion of a node (parameters, ports, etc.) */
  updateNodeData: (nodeId: string, dataPatch: Partial<FlowNodeData>) => void;

  /** Clear all cached nodes without resetting the graph */
  clearCache: () => void;

  /** Update edge validation state */
  updateEdge: (edgeId: string, patch: Partial<FlowEdge>) => void;
}
```

**Implementation:**

```typescript
updateNodeData: (nodeId, dataPatch) => {
  set((draft) => {
    const node = draft.nodes.find((n) => n.id === nodeId);
    if (node) Object.assign(node.data, dataPatch);
  });
},

clearCache: () => {
  set((draft) => {
    draft.cachedNodes = [];
  });
},

updateEdge: (edgeId, patch) => {
  set((draft) => {
    const edge = draft.edges.find((e) => e.id === edgeId);
    if (edge) Object.assign(edge, patch);
  });
},
```

**Also:** Update `CacheTray.tsx` "Clear All" to use `clearCache()` instead of `resetGraph()`.

**Acceptance criteria:**

- [ ] `updateNodeData` updates only the data portion
- [ ] `clearCache` removes cached nodes without touching the graph
- [ ] `updateEdge` updates edge properties
- [ ] CacheTray uses `clearCache` for "Clear All"
- [ ] All existing tests still pass
- [ ] New tests for each action

**Commit:** `feat(canvas): add updateNodeData, clearCache, updateEdge store actions`

---

### Task 5.3: Wire Property Editor into AppShell

**File:** `apps/web/src/components/layout/AppShell.tsx`

**Enhancement:** Replace the placeholder right sidebar content with the `PropertyEditor` component. Auto-open the right panel when a node is selected.

```typescript
// Auto-open right panel on node selection
const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
useEffect(() => {
  if (selectedNodeIds.length > 0 && !rightOpen) {
    setRightOpen(true);
  }
}, [selectedNodeIds]); // intentionally omit rightOpen to avoid re-triggers
```

**Acceptance criteria:**

- [ ] Right panel opens when a node is selected
- [ ] Right panel shows PropertyEditor content
- [ ] Can manually close and it stays closed
- [ ] Selecting a new node keeps the panel open

**Commit:** `feat(canvas): wire property editor into app shell`

---

### Task 5.4: Parameter Form Components

**File:** `apps/web/src/components/panels/ParameterField.tsx` (NEW)

**What to implement:**

A generic parameter form field component that renders the appropriate control based on `Parameter.type`:

```typescript
interface ParameterFieldProps {
  parameter: Parameter;
  onChange: (value: unknown) => void;
}

export const ParameterField = ({ parameter, onChange }: ParameterFieldProps) => {
  // Switch on parameter.type → render Input, Select, Toggle, or Textarea
};
```

**Sub-components (all in same file or split if complex):**

- `StringField` — `<Input>` with value state
- `NumberField` — `<Input type="number">` with step/min/max
- `BooleanField` — Toggle switch
- `SelectField` — Dropdown with `parameter.options`
- `CodeField` — `<textarea>` with monospace font, 6 rows minimum

**Acceptance criteria:**

- [ ] Each parameter type renders correctly
- [ ] onChange fires with the correct value type
- [ ] Required parameters show asterisk
- [ ] Description shows as help text
- [ ] Default values populate on mount

**Commit:** `feat(canvas): build parameter form field components`

---

## 4. Week 6: Connection System & Type Validation

**Goal:** Make connections type-safe, visually informative, and interactive.

---

### Task 6.1: Toast Notification System

**File:** `apps/web/src/stores/ui-store.ts` (NEW)
**File:** `apps/web/src/components/common/ToastContainer.tsx` (NEW)
**File:** `apps/web/src/components/common/Toast.tsx` (NEW)

**Why now:** Connection validation needs to show feedback (error/warning toasts). Build the toast system first.

**Store:**

```typescript
interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  message: string;
  durationMs: number;
}

interface UiState {
  toasts: ToastItem[];
}

interface UiActions {
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  removeToast: (id: string) => void;
}
```

**Toast component:** Slides in from top-right, auto-dismisses after `durationMs`, type-colored left border.

**Acceptance criteria:**

- [ ] `addToast` creates a toast with auto-generated ID
- [ ] Toast auto-dismisses after duration
- [ ] Manual dismiss with × button
- [ ] Types: info (blue), success (green), warning (amber), error (red)
- [ ] Multiple toasts stack vertically
- [ ] Integrated in AppShell layout

**Commit:** `feat(ui): build toast notification system with ui-store`

---

### Task 6.2: Full Connection Flow with Validation

**Enhancement to:** `apps/web/src/components/canvas/CanvasView.tsx`

**The complete connection flow:**

1. User drags from output port → `onConnectStart` fires → set `connectingFrom` state
2. Valid target ports pulse, invalid ports dim (Task 4.6)
3. User drops on target port → `onConnect` fires
4. `handleConnect` runs `validateConnection()` from `@flowcode/graph-engine`
5. Result:
   - **ERROR:** Connection rejected. Toast: "Cannot connect: [reason]". Edge not created.
   - **WARNING:** Edge created with `validationLevel: 'warning'`. Toast: "[warning message]".
   - **OK:** Edge created with `validationLevel: 'ok'`.
6. `onConnectEnd` fires → clear `connectingFrom` state

**Acceptance criteria:**

- [ ] Full flow works end-to-end
- [ ] Error connections show toast and get rejected
- [ ] Warning connections show toast but are created
- [ ] OK connections create without toast
- [ ] Edge validation state persists in store

**Commit:** `feat(canvas): full connection validation flow`

---

### Task 6.3: Edge Hover — Delete and Info Tooltip

**Enhancement to:** `apps/web/src/components/canvas/CustomEdge.tsx`

**When hovering over an edge:**

- Show a small overlay at the edge midpoint with:
  - Source port label → Target port label
  - Data type badge
  - Validation level badge (OK/Warning/Error)
  - Delete button (trash icon)

**Delete flow:**

- Click delete → call `removeEdge(edgeId)` on store
- Edge disappears immediately

**Acceptance criteria:**

- [ ] Hover shows edge info overlay
- [ ] Delete button removes edge
- [ ] Overlay disappears on mouse leave
- [ ] Non-intrusive positioning (doesn't overlap too much with the edge path)

**Commit:** `feat(canvas): edge hover tooltip and delete`

---

### Task 6.4: Re-validate Edges on Node Change

**File:** `apps/web/src/hooks/use-edge-validation.ts` (NEW)

**What to implement:**

A custom hook that watches for node data changes and re-validates affected edges. This is needed because:

- If user edits a parameter that changes port types → edges might become invalid
- If a node is removed → connected edges need cleanup (already handled by `removeNode`)

**Logic:**

```typescript
export function useEdgeValidation(): void {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const updateEdge = useCanvasStore((s) => s.updateEdge);

  useEffect(() => {
    // Re-validate all edges when nodes change
    for (const edge of edges) {
      const result = validateConnectionFromEdge(edge, nodes);
      if (result.level !== edge.validationLevel) {
        updateEdge(edge.id, {
          validationLevel: result.level,
          validated: true,
        });
      }
    }
  }, [nodes, edges, updateEdge]);
}
```

**Important:** Debounce this to avoid excessive re-validation on rapid changes.

**Acceptance criteria:**

- [ ] Edges re-validate when node data changes
- [ ] Debounced to avoid performance issues
- [ ] Edge styling updates reactively

**Commit:** `feat(canvas): auto-revalidate edges on node data change`

---

## 5. Week 7: Canvas Polish, Undo/Redo, Auto-Save & Keyboard Shortcuts

**Goal:** Production-quality canvas interactions.

---

### Task 7.1: Undo/Redo History System

**File:** `apps/web/src/stores/history-store.ts` (NEW)

**Architecture decision:** Separate store from `canvas-store` to keep concerns clean. The history store tracks snapshots of canvas state.

**Implementation — Command Pattern:**

```typescript
interface HistoryEntry {
  nodes: FlowNode[];
  edges: FlowEdge[];
  cachedNodes: FlowNode[];
  timestamp: number;
}

interface HistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  maxHistory: number; // 50 entries
}

interface HistoryActions {
  /** Call before any mutation — saves current state to past[] */
  pushSnapshot: (current: HistoryEntry) => void;

  /** Undo: pop from past, push current to future */
  undo: () => HistoryEntry | undefined;

  /** Redo: pop from future, push current to past */
  redo: () => HistoryEntry | undefined;

  /** Check if undo/redo are available */
  canUndo: () => boolean;
  canRedo: () => boolean;

  /** Clear history (on project load/new) */
  clearHistory: () => void;
}
```

**Integration with canvas-store:**

Create a wrapper hook `useUndoableAction` that automatically pushes a snapshot before mutations:

```typescript
// apps/web/src/hooks/use-undoable-action.ts
export function useUndoableAction() {
  const snapshot = useCanvasStore((s) => ({
    nodes: s.nodes,
    edges: s.edges,
    cachedNodes: s.cachedNodes,
  }));
  const pushSnapshot = useHistoryStore((s) => s.pushSnapshot);

  return useCallback(
    (action: () => void) => {
      pushSnapshot({ ...snapshot, timestamp: Date.now() });
      action();
    },
    [snapshot, pushSnapshot],
  );
}
```

**Accepted undo/redo actions (all canvas mutations):**

- Add/remove node
- Add/remove edge
- Update node position (drag)
- Update node data (parameter edit)
- Cache/restore node

**Acceptance criteria:**

- [ ] Undo reverses the last canvas action
- [ ] Redo re-applies the last undone action
- [ ] Undo stack limited to 50 entries
- [ ] New action after undo clears the redo stack
- [ ] Toolbar Undo/Redo buttons enable/disable based on availability
- [ ] Tests: 10+ test cases

**Commit:** `feat(canvas): implement undo/redo history system`

---

### Task 7.2: Keyboard Shortcuts

**File:** `apps/web/src/hooks/use-keyboard-shortcuts.ts` (NEW)

**Shortcuts to implement:**

| Shortcut                  | Action                                   | Notes                                         |
| ------------------------- | ---------------------------------------- | --------------------------------------------- |
| `Ctrl+Z`                  | Undo                                     |                                               |
| `Ctrl+Shift+Z` / `Ctrl+Y` | Redo                                     |                                               |
| `Delete` / `Backspace`    | Delete selected node(s)                  | Only when canvas focused, not in input fields |
| `Ctrl+A`                  | Select all nodes                         |                                               |
| `Escape`                  | Clear selection                          |                                               |
| `Ctrl+D`                  | Duplicate selected node                  | Creates copy with offset position             |
| `Ctrl+S`                  | Save (triggers auto-save now)            | Prevents browser default                      |
| `Ctrl+K`                  | Focus command bar (Phase 2A placeholder) | Prevent default                               |
| `F`                       | Fit view (zoom to fit all nodes)         | Only when canvas focused                      |
| `Space` (hold)            | Pan mode (hand cursor)                   | React Flow built-in                           |

**Implementation:**

```typescript
export function useKeyboardShortcuts(): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't capture when user is typing in an input/textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

      // Match shortcuts...
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
```

**Acceptance criteria:**

- [ ] All shortcuts work when canvas is focused
- [ ] Shortcuts are disabled when typing in form fields
- [ ] Ctrl+Z/Ctrl+Shift+Z work for undo/redo
- [ ] Delete removes selected nodes (with undo support)
- [ ] Ctrl+D duplicates with offset position
- [ ] Ctrl+S prevents browser save dialog

**Commit:** `feat(canvas): keyboard shortcuts for undo, delete, duplicate, select all`

---

### Task 7.3: Auto-Save with Debouncing

**File:** `apps/web/src/hooks/use-auto-save.ts` (NEW)
**File:** `apps/web/src/stores/project-store.ts` (NEW)

**Architecture:**

Auto-save saves the current FlowGraph to `localStorage` (Phase 2 will sync to backend). The project-store tracks save state.

**Project Store:**

```typescript
interface ProjectState {
  projectId: string;
  projectName: string;
  lastSavedAt: string | undefined;
  isDirty: boolean;
  autoSaveEnabled: boolean;
}

interface ProjectActions {
  setProjectName: (name: string) => void;
  markDirty: () => void;
  markSaved: () => void;
  toggleAutoSave: () => void;
  saveToLocal: () => void;
  loadFromLocal: () => boolean;
}
```

**Auto-save hook:**

```typescript
export function useAutoSave(intervalMs: number = 5000): void {
  const isDirty = useProjectStore((s) => s.isDirty);
  const autoSaveEnabled = useProjectStore((s) => s.autoSaveEnabled);
  const saveToLocal = useProjectStore((s) => s.saveToLocal);

  useEffect(() => {
    if (!isDirty || !autoSaveEnabled) return;
    const timer = setTimeout(() => saveToLocal(), intervalMs);
    return () => clearTimeout(timer);
  }, [isDirty, autoSaveEnabled, saveToLocal, intervalMs]);
}
```

**localStorage key:** `flowcode_project_{projectId}`

**What gets saved:** Serialized `FlowGraph` (nodes, edges, metadata).

**Acceptance criteria:**

- [ ] Changes auto-save after 5 seconds of inactivity
- [ ] Save indicator shows in toolbar: "Saved ✓" / "Unsaved •"
- [ ] Load from localStorage on app start
- [ ] Ctrl+S forces immediate save
- [ ] Auto-save can be toggled off
- [ ] Tests for save/load round-trip

**Commit:** `feat(canvas): auto-save with project store and localStorage`

---

### Task 7.4: Canvas Controls Enhancement

**File:** `apps/web/src/components/canvas/CanvasView.tsx`

**Add:**

- **Fit View button** in toolbar (uses React Flow's `fitView()`)
- **Zoom level indicator** (e.g., "100%", "75%") — read from `useReactFlow().getZoom()`
- **Lock/unlock mode** toggle: when locked, nodes cannot be dragged (view-only mode)
- React Flow `<Controls>` already exists — enhance or replace with custom controls

**Acceptance criteria:**

- [ ] Fit View button zooms to show all nodes
- [ ] Zoom level displays in toolbar
- [ ] Lock mode prevents node dragging
- [ ] All controls are keyboard accessible

**Commit:** `feat(canvas): fit-view, zoom display, and lock mode`

---

### Task 7.5: Artifact Panel Slot (Bottom)

**File:** `apps/web/src/components/layout/AppShell.tsx`

**Enhancement:** The bottom panel currently only shows the Cache Tray. Add a tab system: **Cache | Artifacts | Console**

- **Cache tab:** Current CacheTray content
- **Artifacts tab:** Empty placeholder saying "Artifacts will appear here after AI operations (Phase 1B)"
- **Console tab:** Empty placeholder saying "Execution output will appear here (Phase 1C)"

**Implementation:**

```typescript
const [activeBottomTab, setActiveBottomTab] = useState<'cache' | 'artifacts' | 'console'>('cache');
```

Tab bar above the content with three clickable tabs.

**Acceptance criteria:**

- [ ] Three tabs render in the bottom panel
- [ ] Switching tabs shows the correct content
- [ ] Artifacts and Console show placeholder text
- [ ] Cache tab shows existing CacheTray
- [ ] Active tab is visually highlighted

**Commit:** `feat(canvas): tabbed bottom panel with artifact and console slots`

---

### Task 7.6: Node Duplication

**File:** `apps/web/src/stores/canvas-store.ts` — new action `duplicateNode`

**Implementation:**

```typescript
duplicateNode: (nodeId: string) => {
  set((draft) => {
    const source = draft.nodes.find((n) => n.id === nodeId);
    if (!source) return;

    const newNode: FlowNode = {
      id: createNodeId(),
      type: source.type,
      position: { x: source.position.x + 50, y: source.position.y + 50 },
      data: { ...structuredClone(source.data), cached: false },
    };

    draft.nodes.push(newNode);
    draft.selectedNodeIds = [newNode.id];
  });
},
```

**Acceptance criteria:**

- [ ] Duplicate creates a new node offset by (50, 50)
- [ ] New node gets a new ID
- [ ] Duplicate copies all data (ports, parameters) but not edges
- [ ] Selection moves to the new node
- [ ] Works with Ctrl+D shortcut

**Commit:** `feat(canvas): node duplication action`

---

### Task 7.7: Multi-Select & Bulk Actions

**Enhancement to:** `apps/web/src/components/canvas/CanvasView.tsx`

**What to implement:**

- **Box select:** React Flow supports this natively with `selectionOnDrag`. Enable it when holding Shift.
- **Multi-select:** Shift+click on nodes to add to selection (React Flow supports `multiSelectionKeyCode`)
- **Bulk delete:** Delete key removes all selected nodes (not just one)
- **Bulk move:** Dragging a multi-selection moves all selected nodes together (RF built-in)

**Configuration in `<ReactFlow>`:**

```tsx
<ReactFlow
  multiSelectionKeyCode="Shift"
  selectionOnDrag={false} // Only box-select when holding shift
  selectionMode={SelectionMode.Partial}
  // ... existing props
/>
```

**Acceptance criteria:**

- [ ] Shift+click adds nodes to selection
- [ ] Box select works by dragging on empty canvas area while holding Shift
- [ ] Delete removes all selected nodes
- [ ] Multi-selection moves together

**Commit:** `feat(canvas): multi-select and bulk actions`

---

### Task 7.8: Canvas Store Tests Update

**File:** `apps/web/src/stores/canvas-store.test.ts`

**Add tests for all new actions:**

- `updateNodeData` — parameter change persists
- `clearCache` — clears cache without affecting graph
- `updateEdge` — validation level updates
- `duplicateNode` — creates new node with new ID, offset position
- Integration with history store (undo/redo)

**Acceptance criteria:**

- [ ] 15+ new test cases
- [ ] All existing tests still pass
- [ ] Edge cases: duplicate non-existent node, update non-existent edge

**Commit:** `test(canvas): comprehensive store tests for Phase 1A actions`

---

### Task 7.9: Graph Engine Tests

**File:** `packages/graph-engine/src/validate.test.ts` (NEW)
**File:** `packages/graph-engine/src/traverse.test.ts` (NEW)
**File:** `packages/graph-engine/src/compile.test.ts` (NEW)

**Test categories:**

**Validation tests:**

- Type compatibility matrix (all 11 × 11 combinations that matter)
- Port direction rules (output→input only)
- Single-input-port rule
- Self-connection prevention
- Duplicate edge prevention
- Full graph validation (missing nodes, dangling handles)
- Required ports without connections

**Traversal tests:**

- Linear chain: A → B → C
- Diamond DAG: A → B, A → C, B → D, C → D
- Multiple roots: A → C, B → C
- Single node (no edges)
- Empty graph
- Cycle detection: A → B → C → A
- Complex cycle: nested cycles

**Compilation tests:**

- Transitive dependency resolution
- Package dependency extraction
- Edge cases: isolated nodes, disconnected subgraphs

**Acceptance criteria:**

- [ ] 50+ total test cases across all three files
- [ ] 100% branch coverage on graph-engine functions
- [ ] Tests use `createTestNode`, `createTestEdge` factories from `@flowcode/types`

**Commit:** `test(graph): comprehensive graph engine tests`

---

## 6. Phase 1A Deliverables Checklist

| #   | Deliverable                    | Description                                                                                     |
| --- | ------------------------------ | ----------------------------------------------------------------------------------------------- |
| D1  | **Graph validation engine**    | `validateConnection()`, `validatePort()`, `validateGraph()` with full type compatibility matrix |
| D2  | **Graph traversal engine**     | `topologicalSort()`, `findCycles()`, `getExecutionOrder()`                                      |
| D3  | **Dependency resolution**      | `resolveNodeDependencies()`, `resolvePackageDependencies()`                                     |
| D4  | **Enhanced block nodes**       | Three-mode port visibility (collapsed/normal/expanded)                                          |
| D5  | **Custom edge component**      | Type-colored, validation-aware, hover delete, tooltip                                           |
| D6  | **Snap-to-valid-ports**        | Visual feedback during connection drag                                                          |
| D7  | **Connection validation flow** | Type checking on edge creation with toast feedback                                              |
| D8  | **Property editor panel**      | Full parameter editing UI with form controls                                                    |
| D9  | **Toast system**               | UI notification system with ui-store                                                            |
| D10 | **Undo/Redo**                  | History store with 50-entry stack, toolbar integration                                          |
| D11 | **Keyboard shortcuts**         | Ctrl+Z, Delete, Ctrl+D, Ctrl+A, Escape, F, Ctrl+S                                               |
| D12 | **Auto-save**                  | localStorage persistence with project-store                                                     |
| D13 | **Canvas controls**            | Fit-view, zoom display, lock mode                                                               |
| D14 | **Bottom panel tabs**          | Cache / Artifacts / Console tab system                                                          |
| D15 | **Node duplication**           | Ctrl+D creates copy with offset                                                                 |
| D16 | **Multi-select**               | Shift+click, box select, bulk delete                                                            |
| D17 | **Edge re-validation**         | Edges re-validate on node data change                                                           |
| D18 | **Comprehensive tests**        | 80+ new test cases (graph engine + store + hooks)                                               |

---

## 7. Phase 1A Success Metrics

| Metric                    | Target                                                           |
| ------------------------- | ---------------------------------------------------------------- |
| **Tests**                 | 120+ total (47 from Phase 0 + 80+ new)                           |
| **Build**                 | `pnpm build` passes with 0 errors                                |
| **Lint**                  | `pnpm lint` passes with 0 warnings                               |
| **Type-check**            | `pnpm type-check` passes with 0 errors                           |
| **Graph engine coverage** | >95% line coverage on `validate.ts`, `traverse.ts`, `compile.ts` |
| **Store test count**      | 20+ tests for canvas-store (5 existing + 15 new)                 |
| **Interactive demo**      | Can build a 5-block pipeline with validated connections in <60s  |
| **Undo depth**            | 50 undoable actions                                              |
| **Auto-save latency**     | <100ms to serialize graph to localStorage                        |
| **Edge validation**       | <10ms per connection (rules engine, no AI)                       |

---

## 8. What Happens After Phase 1A

**Phase 1A Result:** A fully interactive canvas where users can:

1. Drag modules from the sidebar onto the canvas
2. Connect ports with type-validated edges
3. See visual feedback for valid/invalid connections
4. Configure block parameters in the property editor
5. Undo/redo any action
6. Have their work auto-saved
7. Use keyboard shortcuts for common actions
8. Delete edges by hovering and clicking ×
9. Duplicate nodes with Ctrl+D
10. Multi-select and bulk delete

**What's NOT in Phase 1A:**

- No AI (Phase 1B)
- No code generation (Phase 1C)
- No execution (Phase 1C)
- No NL pipeline builder (Phase 2A)
- No artifacts populated (Phase 1B)

**Next:** Phase 1B (Weeks 6–9) introduces the agentic AI layer — ReAct loop, AI-generated blocks, confidence scores, and validation artifacts light up.

---

## Commit Sequence (Recommended Order)

```
Week 4:
  1. feat(graph): implement connection and graph validation
  2. feat(graph): implement topological sort and cycle detection
  3. feat(graph): implement dependency resolution and package extraction
  4. feat(canvas): add three-mode port visibility to block nodes
  5. feat(canvas): implement custom edge with type coloring and validation styling

Week 5:
  6. feat(canvas): add updateNodeData, clearCache, updateEdge store actions
  7. feat(canvas): build parameter form field components
  8. feat(canvas): build parameter configuration panel
  9. feat(canvas): wire property editor into app shell

Week 6:
  10. feat(ui): build toast notification system with ui-store
  11. feat(canvas): snap-to-valid-ports with type checking
  12. feat(canvas): full connection validation flow
  13. feat(canvas): edge hover tooltip and delete
  14. feat(canvas): auto-revalidate edges on node data change

Week 7:
  15. feat(canvas): implement undo/redo history system
  16. feat(canvas): keyboard shortcuts for undo, delete, duplicate, select all
  17. feat(canvas): auto-save with project store and localStorage
  18. feat(canvas): fit-view, zoom display, and lock mode
  19. feat(canvas): tabbed bottom panel with artifact and console slots
  20. feat(canvas): node duplication action
  21. feat(canvas): multi-select and bulk actions
  22. test(graph): comprehensive graph engine tests
  23. test(canvas): comprehensive store tests for Phase 1A actions
```

**Total:** 23 commits across 4 weeks.
