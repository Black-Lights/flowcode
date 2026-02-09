# New React Component Scaffold

Generate a new FlowCode React component following all project conventions.

## Inputs
- Component name: `{{name}}`
- Location: `{{path}}` (e.g., `apps/web/src/components/canvas/`)
- Purpose: `{{purpose}}`

## Generate These Files

### 1. `{{name}}.tsx`
- Named export, arrow function, `{{name}}Props` interface above component.
- Import order: external → `@flowcode/*` → relative.
- Hooks first, derived state, callbacks (`useCallback`), then render.
- Tailwind only with semantic tokens (`bg-surface`, `text-primary`).
- If this component displays AI data, read from `useArtifactStore` — never raw AI responses.
- If this is a canvas node component, register it in `node-types.ts`.

### 2. `{{name}}.test.tsx`
- Use `createTestNode`, `createTestArtifact`, etc. from `@flowcode/test-utils`.
- Test rendering, user interactions, artifact display if applicable.
- Mock stores and services. No real API calls.

### 3. Export from barrel
- Add `export { {{name}} } from './{{name}}';` to the nearest `index.ts`.

## Checklist
- [ ] Named export, no `export default`
- [ ] Props interface named `{{name}}Props`
- [ ] No inline styles
- [ ] `useCallback` on all functions passed as props
- [ ] No components defined inside the component
- [ ] Test file covers behavior, not implementation
