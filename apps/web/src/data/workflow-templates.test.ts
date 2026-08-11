// apps/web/src/data/workflow-templates.test.ts
//
// Tests for workflow template data and helpers.

import { describe, expect, it } from 'vitest';

import {
  getTemplatesByCategory,
  searchTemplates,
  WORKFLOW_CATEGORY,
  WORKFLOW_TEMPLATES,
} from './workflow-templates';

describe('WORKFLOW_TEMPLATES', () => {
  it('contains at least 6 templates', () => {
    expect(WORKFLOW_TEMPLATES.length).toBeGreaterThanOrEqual(6);
  });

  it('each template has all required fields', () => {
    for (const template of WORKFLOW_TEMPLATES) {
      expect(template.id).toBeTruthy();
      expect(template.name).toBeTruthy();
      expect(template.description).toBeTruthy();
      expect(template.category).toBeTruthy();
      expect(template.command.length).toBeGreaterThan(0);
      expect(template.tags.length).toBeGreaterThan(0);
      expect(template.estimatedBlocks).toBeGreaterThanOrEqual(1);
    }
  });

  it('each template has a unique ID', () => {
    const ids = WORKFLOW_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('templates are categorized by type', () => {
    const categories = new Set(WORKFLOW_TEMPLATES.map((t) => t.category));
    const allCategories = new Set(Object.values(WORKFLOW_CATEGORY));
    // Every defined category has at least one template
    for (const cat of allCategories) {
      expect(categories.has(cat)).toBe(true);
    }
  });
});

describe('getTemplatesByCategory', () => {
  it('filters templates by category', () => {
    const mlTemplates = getTemplatesByCategory(WORKFLOW_CATEGORY.ML_CLASSIFICATION);
    expect(mlTemplates.length).toBeGreaterThanOrEqual(1);
    for (const t of mlTemplates) {
      expect(t.category).toBe(WORKFLOW_CATEGORY.ML_CLASSIFICATION);
    }
  });

  it('returns empty for non-existent category values', () => {
    // Cast to satisfy type but test boundary
    const result = getTemplatesByCategory('nonexistent' as never);
    expect(result).toHaveLength(0);
  });
});

describe('searchTemplates', () => {
  it('finds templates by name', () => {
    const results = searchTemplates('NLP');
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results[0]?.name).toContain('NLP');
  });

  it('finds templates by description', () => {
    const results = searchTemplates('exploratory');
    expect(results.length).toBeGreaterThanOrEqual(1);
  });

  it('finds templates by tag', () => {
    const results = searchTemplates('sklearn');
    expect(results.length).toBeGreaterThanOrEqual(1);
  });

  it('returns empty for no-match query', () => {
    const results = searchTemplates('quantum computing blockchain');
    expect(results).toHaveLength(0);
  });

  it('is case-insensitive', () => {
    const upper = searchTemplates('NLP');
    const lower = searchTemplates('nlp');
    expect(upper.length).toBe(lower.length);
  });
});
