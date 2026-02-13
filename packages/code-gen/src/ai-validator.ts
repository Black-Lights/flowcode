// AI-powered code validation for transpiled Python code.
//
// This module provides a validation layer that uses an AI provider to check
// generated Python code against actual Python API signatures. It catches
// issues like wrong parameter names, incorrect method calls, and invalid
// imports BEFORE execution.
//
// Usage:
//   const validator = createCodeValidator(aiProvider);
//   const result = await validator.validate(code, graph);
//   if (!result.valid) {
//     // result.fixedCode contains the corrected version
//   }

import type { FlowGraph } from '@flowcode/types';

// ============================================================
//  Types
// ============================================================

export interface CodeValidationIssue {
  readonly line: number;
  readonly severity: 'error' | 'warning' | 'info';
  readonly message: string;
  readonly fix?: string;
}

export interface CodeValidationResult {
  readonly valid: boolean;
  readonly issues: readonly CodeValidationIssue[];
  /** Corrected Python code (only set if issues were found and auto-fixed). */
  readonly fixedCode?: string;
}

/**
 * Minimal interface for the AI provider needed by the validator.
 * This avoids importing the full AIProvider to keep the package lightweight.
 */
export interface CodeValidatorAIProvider {
  readonly id: string;
  /**
   * Takes a prompt and returns a text response.
   * The validator constructs specific prompts for code validation.
   */
  readonly complete: (prompt: string) => Promise<string>;
}

// ============================================================
//  Prompt Template
// ============================================================

const VALIDATION_PROMPT = `You are a Python code reviewer. Analyze the following auto-generated Python pipeline code and check for:

1. **Wrong parameter names**: Check that all keyword arguments match the ACTUAL Python function signatures. For example, pandas.read_csv uses "skiprows" not "skip_rows", and "filepath_or_buffer" as first positional arg.
2. **Wrong imports**: Ensure imports are valid Python. "from pandas.DataFrame import merge" is WRONG — DataFrame is a class, not a module.
3. **Wrong method calls**: Instance methods like .to_csv() must be called ON a DataFrame variable, not as standalone functions.
4. **Missing arguments**: Check that required arguments are provided.
5. **Type mismatches**: Strings vs numbers, lists vs tuples where the API expects specific types.

Pipeline graph context (JSON):
\`\`\`json
{{GRAPH_JSON}}
\`\`\`

Generated Python code:
\`\`\`python
{{CODE}}
\`\`\`

Respond with ONLY a JSON object (no markdown fencing):
{
  "valid": true/false,
  "issues": [
    { "line": <number>, "severity": "error"|"warning"|"info", "message": "<description>", "fix": "<corrected line>" }
  ],
  "fixedCode": "<complete corrected Python code, or null if no issues>"
}`;

// ============================================================
//  Public API
// ============================================================

export interface CodeValidator {
  /**
   * Validates transpiled Python code using the AI provider.
   * Returns validation issues and optionally a fixed version of the code.
   *
   * @param code - The generated Python source code.
   * @param graph - The original FlowGraph for context.
   * @returns Validation result with issues and optional fixed code.
   */
  readonly validate: (code: string, graph: FlowGraph) => Promise<CodeValidationResult>;
}

/**
 * Creates an AI-powered code validator.
 *
 * @param provider - An AI provider with a `complete` method.
 * @param timeoutMs - Max time to wait for the AI response (default 10s).
 * @returns A CodeValidator instance.
 */
export const createCodeValidator = (
  provider: CodeValidatorAIProvider,
  timeoutMs = 10_000,
): CodeValidator => {
  const validate = async (code: string, graph: FlowGraph): Promise<CodeValidationResult> => {
    const graphJson = JSON.stringify(
      {
        nodes: graph.nodes.map((n) => ({
          id: n.id,
          moduleName: n.data.moduleName,
          label: n.data.label,
          parameters: n.data.parameters.map((p) => ({
            id: p.id,
            pythonName: (p as { pythonName?: string }).pythonName,
            value: p.value,
          })),
          ports: n.data.ports.map((port) => ({
            id: port.id,
            direction: port.direction,
            dataType: port.dataType,
          })),
        })),
        edges: graph.edges.map((e) => ({
          source: e.source,
          sourceHandle: e.sourceHandle,
          target: e.target,
          targetHandle: e.targetHandle,
        })),
      },
      null,
      2,
    );

    const prompt = VALIDATION_PROMPT
      .replace('{{GRAPH_JSON}}', graphJson)
      .replace('{{CODE}}', code);

    try {
      const responseText = await Promise.race([
        provider.complete(prompt),
        new Promise<never>((_resolve, reject) => {
          setTimeout(() => { reject(new Error('AI validation timed out')); }, timeoutMs);
        }),
      ]);

      // Parse JSON response from the AI
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return { valid: true, issues: [] }; // Can't parse → assume OK
      }

      const parsed = JSON.parse(jsonMatch[0]) as {
        valid?: boolean;
        issues?: Array<{ line: number; severity: string; message: string; fix?: string }>;
        fixedCode?: string | null;
      };

      const validSeverities = new Set(['error', 'warning', 'info']);
      const issues: CodeValidationIssue[] = (parsed.issues ?? []).map((i) => ({
        line: i.line,
        severity: validSeverities.has(i.severity)
          ? (i.severity as 'error' | 'warning' | 'info')
          : 'warning',
        message: i.message,
        fix: i.fix,
      }));

      return {
        valid: parsed.valid ?? issues.length === 0,
        issues,
        fixedCode: parsed.fixedCode ?? undefined,
      };
    } catch {
      // AI validation is best-effort — don't block execution on failure
      return { valid: true, issues: [] };
    }
  };

  return { validate };
};
