# FlowCode — Copilot Setup Guide (V2.1)

## What's in the Box

This package contains a 3-layer instruction system that teaches GitHub Copilot your project's architecture, coding standards, and agentic AI patterns.

### Layer 1: Always-On Project Rules
| File | What It Does |
|------|-------------|
| `.github/copilot-instructions.md` | Loaded on every Copilot interaction. Contains the 5-layer architecture, coding rules, naming conventions, AI abstractions, and "Do NOT" list. |

### Layer 2: Path-Specific Instructions (Auto-Applied)
| File | Activates On |
|------|-------------|
| `instructions/typescript.instructions.md` | Any `.ts` or `.tsx` file |
| `instructions/react-components.instructions.md` | Any `.tsx` file |
| `instructions/backend-api.instructions.md` | Files in `apps/api/` |
| `instructions/ai-service.instructions.md` | Files in `packages/ai-client/` |
| `instructions/agentic-layer.instructions.md` | Files in `packages/agentic/` |
| `instructions/graph-schema.instructions.md` | Files in `packages/types/` |
| `instructions/zustand-stores.instructions.md` | Files in `**/stores/` |
| `instructions/testing.instructions.md` | Any `.test.ts` or `.test.tsx` file |

### Layer 3: On-Demand Prompts & Agents
| File | How to Invoke |
|------|--------------|
| `prompts/new-component.prompt.md` | Type `/new-component` in Copilot Chat |
| `prompts/new-store.prompt.md` | Type `/new-store` in Copilot Chat |
| `prompts/new-api-route.prompt.md` | Type `/new-api-route` in Copilot Chat |
| `prompts/new-tool.prompt.md` | Type `/new-tool` in Copilot Chat |
| `agents/Reviewer.agent.md` | Type `@Reviewer` in Copilot Chat |

### VS Code Config
| File | Purpose |
|------|---------|
| `.vscode/settings.json` | Copilot integration, format-on-save, ESLint auto-fix |

---

## Installation

### Step 1: Copy Files
```bash
# From the project root, unzip and copy:
cp -r .github/ your-flowcode-repo/.github/
cp -r .vscode/ your-flowcode-repo/.vscode/
```

### Step 2: Verify in VS Code
1. Open your repo in VS Code.
2. Open any `.tsx` file.
3. Open Copilot Chat (Ctrl+Shift+I / Cmd+Shift+I).
4. Ask: "How should I create a new component?"
5. Check the **References** section at the bottom of Copilot's response — you should see `copilot-instructions.md`, `typescript.instructions.md`, and `react-components.instructions.md` listed.

### Step 3: Test the Scaffolds
```
# In Copilot Chat:
/new-component
# → Copilot will ask for name, path, purpose and generate standards-compliant code.

/new-tool
# → Copilot scaffolds a new agentic tool with Tool interface, Zod schemas, and test.

@Reviewer
# → Select code, then ask @Reviewer to review it against all project standards.
```

### Step 4: Commit to Repo
```bash
git add .github/ .vscode/
git commit -m "chore(ai): add Copilot V2.1 instruction system"
```
Once committed, every team member gets the same AI behavior automatically.

---

## What Changed in V2.1

Compared to the original V1 setup, V2.1 adds:

1. **Agentic layer instructions** — ReAct loop, tool system, artifacts, knowledge base patterns.
2. **AIProvider abstraction rules** — Copilot will never suggest direct Claude/OpenAI calls.
3. **Quota management awareness** — rate-limiter middleware, token tracking, BYOK patterns.
4. **Artifact component patterns** — ConfidenceBadge, PlanViewer, DataShapeTooltip conventions.
5. **New `/new-tool` scaffold** — generates agentic tools with Tool interface and Zod schemas.
6. **Updated Reviewer agent** — checks for direct API calls, missing quota checks, tool violations.

---

## What Copilot Can't Enforce

Copilot suggests right → ESLint enforces → Husky pre-commit blocks → CI catches the rest.

| Concern | Enforced By |
|---------|------------|
| No `any` types | ESLint (`@typescript-eslint/no-explicit-any`) |
| Import order | ESLint (`import/order`) + Prettier |
| No `console.log` | ESLint (`no-console`) |
| Conventional commits | `commitlint` in Husky pre-commit hook |
| Tests pass | CI pipeline (GitHub Actions) |
| No direct API calls | Code review + `@Reviewer` agent |

---

## Troubleshooting

**Copilot doesn't reference instruction files:**
- Ensure files are in `.github/` at repo root (not nested).
- Check VS Code settings: `github.copilot.chat.codeGeneration.instructions` should point to `.github/copilot-instructions.md`.
- Restart VS Code after adding files.

**Path-specific instructions not activating:**
- Check the `applyTo` glob in the frontmatter matches your file path.
- Instructions require VS Code 1.99+ and Copilot extension 0.27+.

**Prompt files not appearing:**
- Type `/` in Copilot Chat — prompt files should appear in the autocomplete menu.
- Requires Copilot Chat extension (not just inline suggestions).

**@Reviewer not available:**
- Agent files require VS Code Insiders or Copilot Chat preview.
- Fallback: paste the Reviewer checklist into Copilot Chat manually.
