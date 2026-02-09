---
applyTo: "**/*.tsx"
---

# React Component Conventions for FlowCode (V2.1)

Apply the [TypeScript conventions](./typescript.instructions.md) to all React code.

## Component File Structure (Always This Order)
```tsx
// 1. External imports
import { useState, useCallback } from 'react';
import { Handle, Position } from '@xyflow/react';

// 2. Internal package imports
import type { FlowNode, Artifact } from '@flowcode/types';
import { Button, ConfidenceBadge } from '@flowcode/ui';

// 3. Relative imports
import { useCanvasStore } from '../stores/canvas-store';
import { useArtifactStore } from '../stores/artifact-store';

// 4. Props interface
interface BlockNodeProps {
  node: FlowNode;
  isSelected: boolean;
}

// 5. Component (named export, arrow function)
export const BlockNode = ({ node, isSelected }: BlockNodeProps) => {
  // a) Hooks first
  // b) Derived state
  // c) Callbacks (useCallback if passed to children)
  // d) Render
};
```

## Rules
- One component per file. Filename = component name.
- All functional arrow functions with named exports. Never `React.FC`.
- Props destructured in signature. Interface named `[Component]Props`.
- Event handlers: `handle[Event]` for function, `on[Event]` for prop name.
- `useCallback` for every function passed as a prop.
- `useMemo` only for expensive computations.
- Early returns for loading/error states at top.

## Canvas (React Flow)
- Custom node types registered in `components/canvas/node-types.ts`.
- Input ports on LEFT. Output ports on RIGHT. Always.
- Port handle IDs: `{nodeId}-{direction}-{portName}`.
- Edge type: `smoothstep`. Edge IDs: `{sourceNodeId}:{sourcePortId}->{targetNodeId}:{targetPortId}`.

## Artifact Components (V2.1)
- `ArtifactCard`: generic wrapper for any artifact display.
- `PlanViewer`: shows step-by-step plan with checkmarks during agent execution.
- `ConfidenceBadge`: small green/yellow/red badge on AI-generated blocks.
- `DataShapeTooltip`: hover tooltip on edges showing predicted data shape.
- `ValidationReport`: inline panel showing validation results with "Fix it" buttons.
- `ExecutionSummary`: post-run artifact with per-block timing and data shapes.
- All artifact components live in `components/artifacts/`.
- Artifact data comes from `useArtifactStore` — never pass raw AI responses to components.

## Styling
- Tailwind utility classes. Never inline styles (exception: React Flow positioning).
- Semantic tokens: `bg-surface`, `text-primary`, `border-default`.
- Never hardcode hex colors.
