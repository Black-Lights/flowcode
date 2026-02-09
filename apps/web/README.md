# apps/web

React + Vite frontend for FlowCode — the visual pipeline builder canvas.

## Features (Phase 0)

- React Flow canvas with grid, minimap, controls
- Module search sidebar with 50 data science modules (6 categories)
- Drag-from-sidebar-to-canvas block creation
- Custom `BlockNode` component with typed port handles
- Block cache tray (delete → cache → restore)
- Collapsible layout: left sidebar, center canvas, right panel, bottom tray

## Development

```bash
pnpm dev    # starts Vite dev server on http://localhost:5173
pnpm build  # production build (tsc + vite build)
pnpm lint   # ESLint check
```

## Key Files

- `src/App.tsx` — Root component with ReactFlowProvider
- `src/components/layout/AppShell.tsx` — Main app layout
- `src/components/canvas/BlockNode.tsx` — Custom React Flow node
- `src/components/canvas/CanvasView.tsx` — Canvas with drop handlers
- `src/components/panels/ModuleSearch.tsx` — Module search sidebar
- `src/components/panels/CacheTray.tsx` — Cached blocks tray
- `src/stores/canvas-store.ts` — Zustand store for canvas state
- `src/data/module-index.ts` — 50 module definitions
