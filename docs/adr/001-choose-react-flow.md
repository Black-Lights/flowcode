# ADR-001: Choose React Flow for Canvas Editor

## Status

Accepted

## Context

FlowCode needs a node-based visual editor where users drag, connect, and configure blocks to build data pipelines. We evaluated several React-compatible canvas libraries: React Flow (xyflow), Rete.js, react-diagrams, and building a custom canvas with `<canvas>` or SVG.

## Decision

We chose **React Flow (@xyflow/react v12)** as the canvas foundation.

## Alternatives Considered

- **Rete.js** — Powerful but heavier API surface, smaller community, limited TypeScript support.
- **react-diagrams** — Good for simple diagrams but lacks the node-type extensibility we need.
- **Custom canvas (HTML5 Canvas / SVG)** — Maximum flexibility but enormous development cost for hit-testing, zoom/pan, connection routing, and accessibility.

## Consequences

- **Positive:** MIT license. Active maintenance with 18k+ GitHub stars. Handles 1000+ nodes with virtualization. Built-in minimap, controls, background grid. First-class React integration with hooks. Custom node types allow full control over block rendering.
- **Positive:** Excellent TypeScript support out of the box.
- **Negative:** Vendor lock-in to React Flow's edge/node model — migrating away later would be costly.
- **Negative:** React Flow's default CSS must be loaded, adding ~15 KB to the bundle.
