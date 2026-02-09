# @flowcode/ai-client

AIProvider implementations and model routing for FlowCode.

## Contents

- **router** — Task-to-provider routing logic
- **providers/** — AIProvider implementations (Claude, local, etc.)
- **prompts/** — Versioned prompt template files
- **cache/** — AI response caching

## Critical Rules

1. **Never call AI APIs directly.** Always through the `AIProvider` interface.
2. **All prompts as versioned template files.** Never inline prompts.
3. **Validate all AI responses** against Zod schemas before returning.
