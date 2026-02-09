# New Zustand Store Scaffold

Generate a new FlowCode Zustand store following all project conventions.

## Inputs
- Store name: `{{name}}` (e.g., `artifact`)
- Domain: `{{domain}}` (what state it manages)

## Generate These Files

### 1. `{{name}}-store.ts`
```typescript
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { ... } from '@flowcode/types';

interface {{Name}}State { ... }
interface {{Name}}Actions { ... }

export const use{{Name}}Store = create<{{Name}}State & {{Name}}Actions>()(
  immer((set) => ({ ... }))
);
```
- State interface + Actions interface, separated.
- Actions: `verbNoun` — `addItem`, `removeItem`, `updateItem`.
- Always `immer` middleware. Mutate draft directly.
- No async logic inside stores. No cross-store imports.

### 2. `{{name}}-store.test.ts`
- Test each action independently.
- Use `act()` for state changes.
- Reset store in `beforeEach`.

## Checklist
- [ ] `immer` middleware used
- [ ] State and Actions interfaces separated
- [ ] Actions named verb + noun
- [ ] No derived state stored (compute with selectors)
- [ ] No async logic inside store
- [ ] Test file covers all actions
