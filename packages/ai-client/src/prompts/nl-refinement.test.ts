import { describe, expect, it } from 'vitest';

import {
  NL_REFINEMENT_PROMPT,
  PatchOperationSchema,
  RefinementResponseSchema,
} from './nl-refinement';

// ============================================================
//  NL Refinement Prompt Template Tests
// ============================================================

describe('NL_REFINEMENT_PROMPT', () => {
  it('has required metadata fields', () => {
    expect(NL_REFINEMENT_PROMPT.version).toBe('1.0.0');
    expect(NL_REFINEMENT_PROMPT.name).toBe('nl-refinement');
    expect(NL_REFINEMENT_PROMPT.systemMessage).toBeTruthy();
    expect(NL_REFINEMENT_PROMPT.userTemplate).toBe('{userInput}');
  });

  it('systemMessage contains required placeholders', () => {
    expect(NL_REFINEMENT_PROMPT.systemMessage).toContain('{toolList}');
    expect(NL_REFINEMENT_PROMPT.systemMessage).toContain('{currentPipeline}');
    expect(NL_REFINEMENT_PROMPT.systemMessage).toContain('{originalGoal}');
    expect(NL_REFINEMENT_PROMPT.systemMessage).toContain('{knowledgePatterns}');
  });
});

describe('PatchOperationSchema', () => {
  it('validates an add-block patch', () => {
    const patch = {
      action: 'add-block' as const,
      toolName: 'create_block',
      input: { moduleName: 'xgboost.XGBClassifier' },
      description: 'Add XGBoost classifier block',
    };
    expect(PatchOperationSchema.parse(patch)).toEqual(patch);
  });

  it('validates a remove-block patch', () => {
    const patch = {
      action: 'remove-block' as const,
      toolName: 'remove_block',
      input: { nodeId: 'abc123' },
      description: 'Remove the random forest block',
    };
    expect(PatchOperationSchema.parse(patch)).toEqual(patch);
  });

  it('validates a replace-block patch', () => {
    const patch = {
      action: 'replace-block' as const,
      toolName: 'create_block',
      input: { moduleName: 'xgboost.XGBClassifier' },
      description: 'Create replacement XGBoost block',
    };
    expect(PatchOperationSchema.parse(patch)).toEqual(patch);
  });

  it('validates connection patches', () => {
    const addConn = {
      action: 'add-connection' as const,
      toolName: 'connect_ports',
      input: { sourceNodeId: 'n1', targetNodeId: 'n2' },
      description: 'Connect data output to model input',
    };
    expect(PatchOperationSchema.parse(addConn).action).toBe('add-connection');

    const removeConn = {
      action: 'remove-connection' as const,
      toolName: 'disconnect_ports',
      input: { edgeId: 'e1' },
      description: 'Remove old connection',
    };
    expect(PatchOperationSchema.parse(removeConn).action).toBe('remove-connection');
  });

  it('validates update-parameters patch', () => {
    const patch = {
      action: 'update-parameters' as const,
      toolName: 'update_parameters',
      input: { nodeId: 'n1', parameters: { n_estimators: 200 } },
      description: 'Increase number of estimators',
    };
    expect(PatchOperationSchema.parse(patch)).toEqual(patch);
  });

  it('rejects invalid action', () => {
    expect(() =>
      PatchOperationSchema.parse({
        action: 'destroy-everything',
        toolName: 'nuke',
        input: {},
        description: 'bad',
      }),
    ).toThrow();
  });
});

describe('RefinementResponseSchema', () => {
  const validResponse = {
    originalGoal: 'Load CSV and train random forest',
    refinementGoal: 'Replace random forest with XGBoost',
    reasoning: 'Swapping the model block while preserving data flow',
    patches: [
      {
        action: 'remove-connection' as const,
        toolName: 'disconnect_ports',
        input: { edgeId: 'e_data_to_rf' },
        description: 'Disconnect data from random forest',
      },
      {
        action: 'remove-block' as const,
        toolName: 'remove_block',
        input: { nodeId: 'n_rf' },
        description: 'Remove random forest block',
      },
      {
        action: 'add-block' as const,
        toolName: 'create_block',
        input: { moduleName: 'xgboost.XGBClassifier' },
        description: 'Create XGBoost block',
      },
      {
        action: 'add-connection' as const,
        toolName: 'connect_ports',
        input: { sourceNodeId: 'n_data', targetNodeId: 'n_xgb' },
        description: 'Connect data to XGBoost',
      },
    ],
    estimatedCredits: 2,
  };

  it('validates a correct refinement response', () => {
    const result = RefinementResponseSchema.parse(validResponse);
    expect(result.patches).toHaveLength(4);
    expect(result.refinementGoal).toBe('Replace random forest with XGBoost');
  });

  it('rejects response with empty patches', () => {
    expect(() => RefinementResponseSchema.parse({ ...validResponse, patches: [] })).toThrow();
  });

  it('rejects response with missing originalGoal', () => {
    expect(() =>
      RefinementResponseSchema.parse({ ...validResponse, originalGoal: undefined }),
    ).toThrow();
  });

  it('rejects negative estimatedCredits', () => {
    expect(() =>
      RefinementResponseSchema.parse({ ...validResponse, estimatedCredits: -1 }),
    ).toThrow();
  });
});
