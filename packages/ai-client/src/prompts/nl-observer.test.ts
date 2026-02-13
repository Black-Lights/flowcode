import { describe, expect, it } from 'vitest';

import { NL_OBSERVER_PROMPT, ObserverResponseSchema } from './nl-observer';

// ============================================================
//  NL Observer Prompt Template Tests
// ============================================================

describe('NL_OBSERVER_PROMPT', () => {
  it('has required metadata fields', () => {
    expect(NL_OBSERVER_PROMPT.version).toBe('1.0.0');
    expect(NL_OBSERVER_PROMPT.name).toBe('nl-observer');
    expect(NL_OBSERVER_PROMPT.systemMessage).toBeTruthy();
    expect(NL_OBSERVER_PROMPT.userTemplate).toBe('{toolResult}');
  });

  it('systemMessage contains required placeholders', () => {
    expect(NL_OBSERVER_PROMPT.systemMessage).toContain('{planGoal}');
    expect(NL_OBSERVER_PROMPT.systemMessage).toContain('{currentStep}');
    expect(NL_OBSERVER_PROMPT.systemMessage).toContain('{remainingSteps}');
  });
});

describe('ObserverResponseSchema', () => {
  it('validates a successful continue response', () => {
    const response = {
      success: true,
      reasoning: 'Block was created with correct ports and parameters',
      confidence: 0.95,
      suggestedAction: 'continue' as const,
    };
    expect(ObserverResponseSchema.parse(response)).toEqual(response);
  });

  it('validates a retry response', () => {
    const response = {
      success: false,
      reasoning: 'API timed out, transient error',
      confidence: 0.8,
      suggestedAction: 'retry' as const,
    };
    expect(ObserverResponseSchema.parse(response)).toEqual(response);
  });

  it('validates a modify-plan response with recovery hint', () => {
    const response = {
      success: false,
      reasoning: 'The module does not exist in the index',
      confidence: 0.9,
      suggestedAction: 'modify-plan' as const,
      recoveryHint: 'Search for an alternative module name using search_modules',
    };
    const result = ObserverResponseSchema.parse(response);
    expect(result.suggestedAction).toBe('modify-plan');
    expect(result.recoveryHint).toBe('Search for an alternative module name using search_modules');
  });

  it('validates an abort response', () => {
    const response = {
      success: false,
      reasoning: 'The requested operation is impossible with available tools',
      confidence: 0.99,
      suggestedAction: 'abort' as const,
    };
    expect(ObserverResponseSchema.parse(response)).toEqual(response);
  });

  it('rejects confidence below 0', () => {
    expect(() =>
      ObserverResponseSchema.parse({
        success: true,
        reasoning: 'ok',
        confidence: -0.1,
        suggestedAction: 'continue',
      }),
    ).toThrow();
  });

  it('rejects confidence above 1', () => {
    expect(() =>
      ObserverResponseSchema.parse({
        success: true,
        reasoning: 'ok',
        confidence: 1.5,
        suggestedAction: 'continue',
      }),
    ).toThrow();
  });

  it('rejects invalid suggestedAction', () => {
    expect(() =>
      ObserverResponseSchema.parse({
        success: true,
        reasoning: 'ok',
        confidence: 0.9,
        suggestedAction: 'invalid-action',
      }),
    ).toThrow();
  });

  it('rejects empty reasoning', () => {
    expect(() =>
      ObserverResponseSchema.parse({
        success: true,
        reasoning: '',
        confidence: 0.9,
        suggestedAction: 'continue',
      }),
    ).toThrow();
  });
});
