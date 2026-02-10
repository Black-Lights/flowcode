// apps/web/src/lib/port-colors.test.ts

import { describe, expect, it } from 'vitest';

import { PORT_COLOR, PORT_COLOR_FALLBACK } from './port-colors';

describe('PORT_COLOR', () => {
  it('should have a colour for dataframe', () => {
    expect(PORT_COLOR.dataframe).toBe('#3b82f6');
  });

  it('should have a colour for string', () => {
    expect(PORT_COLOR.string).toBe('#10b981');
  });

  it('should have a colour for any', () => {
    expect(PORT_COLOR.any).toBe('#9ca3af');
  });

  it('should return undefined for unknown types', () => {
    expect(PORT_COLOR['nonexistent']).toBeUndefined();
  });

  it('should have PORT_COLOR_FALLBACK equal to the "any" colour', () => {
    expect(PORT_COLOR_FALLBACK).toBe('#9ca3af');
  });

  it('should have all expected data types', () => {
    const expectedTypes = [
      'dataframe',
      'series',
      'string',
      'number',
      'boolean',
      'image',
      'model',
      'array',
      'file',
      'dict',
      'any',
    ];
    for (const t of expectedTypes) {
      expect(PORT_COLOR[t]).toBeDefined();
    }
  });
});
