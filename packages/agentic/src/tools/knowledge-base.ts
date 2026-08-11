import { z } from 'zod';

import type { AgentContext, Tool } from '@flowcode/types';

import type { KnowledgeStore } from '../knowledge/knowledge-store';
import { createKnowledgeStore } from '../knowledge/knowledge-store';

// ============================================================
//  Schemas
// ============================================================

const inputSchema = z.object({
  action: z.enum(['get', 'store', 'delete', 'list']),
  patternType: z.string().optional(),
  patternId: z.string().optional(),
  patternData: z.unknown().optional(),
});

const outputSchema = z.object({
  success: z.boolean(),
  patterns: z.array(z.unknown()),
  message: z.string().optional(),
});

// ============================================================
//  Tool Factory + Default Instance
// ============================================================

/** Creates a knowledge_base tool backed by the given store. */
export const createKnowledgeBaseTool = (store: KnowledgeStore): Tool => ({
  name: 'knowledge_base',
  description: 'CRUD operations on the user knowledge base for pattern storage and retrieval.',
  inputSchema,
  outputSchema,
  async execute(rawInput: unknown, _context: AgentContext): Promise<unknown> {
    const input = inputSchema.parse(rawInput);

    switch (input.action) {
      case 'get': {
        if (!input.patternId) {
          return { success: false, patterns: [], message: 'patternId is required for get' };
        }
        const entry = await store.get(input.patternId);
        return {
          success: true,
          patterns: entry ? [entry] : [],
        };
      }

      case 'list': {
        const entries = await store.list(input.patternType);
        return {
          success: true,
          patterns: [...entries],
        };
      }

      case 'store': {
        if (!input.patternType || input.patternData === undefined) {
          return {
            success: false,
            patterns: [],
            message: 'patternType and patternData are required for store',
          };
        }
        const { nanoid } = await import('nanoid');
        const entry = {
          id: input.patternId ?? `kb_${nanoid(10)}`,
          patternType: input.patternType,
          data: input.patternData,
          createdAt: new Date().toISOString(),
        };
        await store.upsert(entry);
        return { success: true, patterns: [entry] };
      }

      case 'delete': {
        if (!input.patternId) {
          return { success: false, patterns: [], message: 'patternId is required for delete' };
        }
        await store.remove(input.patternId);
        return { success: true, patterns: [] };
      }

      default:
        return { success: false, patterns: [], message: `Unknown action: ${String(input.action)}` };
    }
  },
});

/**
 * Default knowledge_base tool instance using an in-memory store.
 * In production, replace with `createKnowledgeBaseTool(prismaStore)`.
 */
export const knowledgeBaseTool: Tool = createKnowledgeBaseTool(createKnowledgeStore());
