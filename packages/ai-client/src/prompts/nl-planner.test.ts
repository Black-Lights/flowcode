import { describe, expect, it } from 'vitest';

import { NL_PLANNER_PROMPT, PlannerResponseSchema, PlannerStepResponseSchema } from './nl-planner';

// ============================================================
//  NL Planner Prompt Template Tests
// ============================================================

describe('NL_PLANNER_PROMPT', () => {
  it('has required metadata fields', () => {
    expect(NL_PLANNER_PROMPT.version).toBe('1.0.0');
    expect(NL_PLANNER_PROMPT.name).toBe('nl-planner');
    expect(NL_PLANNER_PROMPT.systemMessage).toBeTruthy();
    expect(NL_PLANNER_PROMPT.userTemplate).toBe('{userInput}');
  });

  it('systemMessage contains required placeholders', () => {
    expect(NL_PLANNER_PROMPT.systemMessage).toContain('{toolList}');
    expect(NL_PLANNER_PROMPT.systemMessage).toContain('{workspaceFiles}');
    expect(NL_PLANNER_PROMPT.systemMessage).toContain('{knowledgePatterns}');
  });
});

describe('PlannerStepResponseSchema', () => {
  it('validates a correct step', () => {
    const step = {
      toolName: 'create_block',
      input: { moduleName: 'pandas.read_csv' },
      description: 'Load the CSV dataset',
    };
    expect(PlannerStepResponseSchema.parse(step)).toEqual(step);
  });

  it('rejects step with empty toolName', () => {
    const step = { toolName: '', input: {}, description: 'A step' };
    expect(() => PlannerStepResponseSchema.parse(step)).toThrow();
  });

  it('rejects step with missing description', () => {
    const step = { toolName: 'create_block', input: {} };
    expect(() => PlannerStepResponseSchema.parse(step)).toThrow();
  });
});

describe('PlannerResponseSchema', () => {
  const validResponse = {
    goal: 'Load CSV and train a model',
    reasoning: 'CSV needs to be loaded first, then model trained',
    steps: [
      {
        toolName: 'create_block',
        input: { moduleName: 'pandas.read_csv' },
        description: 'Create CSV loader block',
      },
      {
        toolName: 'create_block',
        input: { moduleName: 'sklearn.ensemble.RandomForestClassifier' },
        description: 'Create random forest block',
      },
      {
        toolName: 'connect_ports',
        input: { sourceNodeId: 'n1', targetNodeId: 'n2', sourcePortId: 'out', targetPortId: 'in' },
        description: 'Connect CSV output to model input',
      },
    ],
    estimatedCredits: 3,
    estimatedBlocks: 2,
    estimatedConnections: 1,
  };

  it('validates a correct planner response', () => {
    const result = PlannerResponseSchema.parse(validResponse);
    expect(result.goal).toBe('Load CSV and train a model');
    expect(result.steps).toHaveLength(3);
    expect(result.estimatedCredits).toBe(3);
  });

  it('rejects response with empty steps', () => {
    expect(() => PlannerResponseSchema.parse({ ...validResponse, steps: [] })).toThrow();
  });

  it('rejects response with missing goal', () => {
    expect(() => PlannerResponseSchema.parse({ ...validResponse, goal: undefined })).toThrow();
  });

  it('rejects negative estimatedCredits', () => {
    expect(() => PlannerResponseSchema.parse({ ...validResponse, estimatedCredits: -1 })).toThrow();
  });

  it('rejects non-integer estimatedBlocks', () => {
    expect(() => PlannerResponseSchema.parse({ ...validResponse, estimatedBlocks: 2.5 })).toThrow();
  });
});
