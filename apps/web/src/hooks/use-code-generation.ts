import { useCallback, useState } from 'react';

import type { FlowGraph } from '@flowcode/types';

import { localFetch } from '../lib/local-mode';

// ============================================================
//  Types
// ============================================================

interface BlockMappingEntry {
  readonly nodeId: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly variableName: string;
}

interface CodeGenState {
  readonly code: string;
  readonly blockMappings: readonly BlockMappingEntry[];
  readonly requirements: readonly string[];
  readonly isLoading: boolean;
  readonly error: string | null;
}

// ============================================================
//  Hook
// ============================================================

/**
 * Fetches generated Python code from the code-gen API route.
 *
 * Returns current code/mappings/requirements plus a `generateCode`
 * callback that accepts a `FlowGraph` and triggers the API call.
 */
export const useCodeGeneration = () => {
  const [state, setState] = useState<CodeGenState>({
    code: '',
    blockMappings: [],
    requirements: [],
    isLoading: false,
    error: null,
  });

  const generateCode = useCallback(async (graph: FlowGraph) => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      const response = await localFetch('/api/v1/code/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ graph }),
      });

      const result = (await response.json()) as {
        success: boolean;
        data?: {
          code: string;
          blockMappings: BlockMappingEntry[];
          requirements: string[];
        };
        error?: { code: string; message: string };
      };

      if (!result.success) {
        setState((prev) => ({
          ...prev,
          isLoading: false,
          error: result.error?.message ?? 'Code generation failed',
        }));
        return;
      }

      setState({
        code: result.data?.code ?? '',
        blockMappings: result.data?.blockMappings ?? [],
        requirements: result.data?.requirements ?? [],
        isLoading: false,
        error: null,
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to generate code',
      }));
    }
  }, []);

  const clearCode = useCallback(() => {
    setState({
      code: '',
      blockMappings: [],
      requirements: [],
      isLoading: false,
      error: null,
    });
  }, []);

  return { ...state, generateCode, clearCode } as const;
};
