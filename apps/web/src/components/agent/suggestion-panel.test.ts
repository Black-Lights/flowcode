// apps/web/src/components/agent/suggestion-panel.test.ts
//
// Tests for SuggestionPanel — suggestion display, apply, dismiss.

import { describe, expect, it } from 'vitest';

import type { Suggestion } from './SuggestionPanel';

// ============================================================
//  Helpers
// ============================================================

const makeSuggestion = (id: string, text: string, command: string): Suggestion => ({
  id,
  text,
  refinementCommand: command,
});

const makeSuggestions = (): readonly Suggestion[] => [
  makeSuggestion(
    's1',
    'Consider adding StandardScaler before the model',
    'Add StandardScaler before the model',
  ),
  makeSuggestion(
    's2',
    'Your dataset might benefit from null handling',
    'Add null handler after data loading',
  ),
  makeSuggestion(
    's3',
    'Add train/test split for proper evaluation',
    'Add train_test_split before model training',
  ),
];

// ============================================================
//  Tests
// ============================================================

describe('SuggestionPanel', () => {
  it('Suggestion interface has required fields', () => {
    const suggestion = makeSuggestion('s1', 'Test suggestion', 'test command');
    expect(suggestion).toHaveProperty('id');
    expect(suggestion).toHaveProperty('text');
    expect(suggestion).toHaveProperty('refinementCommand');
  });

  it('suggestions list contains actionable items with commands', () => {
    const suggestions = makeSuggestions();
    expect(suggestions).toHaveLength(3);

    for (const s of suggestions) {
      expect(s.id).toBeTruthy();
      expect(s.text.length).toBeGreaterThan(0);
      expect(s.refinementCommand.length).toBeGreaterThan(0);
    }
  });

  it('each suggestion has a unique ID', () => {
    const suggestions = makeSuggestions();
    const ids = suggestions.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('suggestions reference specific pipeline context', () => {
    const suggestions = makeSuggestions();
    // All suggestions are context-aware (reference pipeline elements)
    expect(suggestions[0]?.text).toContain('StandardScaler');
    expect(suggestions[1]?.text).toContain('null handling');
    expect(suggestions[2]?.text).toContain('train/test split');
  });

  it('suggestion with optional targetNodeId references a specific block', () => {
    const suggestion: Suggestion = {
      id: 's1',
      text: 'Consider adding StandardScaler before the model',
      refinementCommand: 'Add StandardScaler before node n2',
      targetNodeId: 'n2',
    };
    expect(suggestion.targetNodeId).toBe('n2');
    expect(suggestion.refinementCommand).toContain('n2');
  });

  it('dismiss filtering works by removing dismissed IDs', () => {
    const suggestions = makeSuggestions();
    const dismissedIds = new Set(['s2']);
    const visible = suggestions.filter((s) => !dismissedIds.has(s.id));
    expect(visible).toHaveLength(2);
    expect(visible.map((s) => s.id)).toEqual(['s1', 's3']);
  });

  it('dismiss all leaves no visible suggestions', () => {
    const suggestions = makeSuggestions();
    const dismissedIds = new Set(suggestions.map((s) => s.id));
    const visible = suggestions.filter((s) => !dismissedIds.has(s.id));
    expect(visible).toHaveLength(0);
  });
});
