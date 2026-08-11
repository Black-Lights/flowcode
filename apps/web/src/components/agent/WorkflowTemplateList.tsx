// apps/web/src/components/agent/WorkflowTemplateList.tsx
//
// Displays workflow templates as selectable cards inside the
// CommandBar when the input is empty. Clicking a template fills
// the command input with the template's predefined command.

import { useCallback, useState } from 'react';

import type { WorkflowCategory, WorkflowTemplate } from '../../data/workflow-templates';
import { WORKFLOW_CATEGORY, WORKFLOW_TEMPLATES } from '../../data/workflow-templates';

// ============================================================
//  Props
// ============================================================

interface WorkflowTemplateListProps {
  /** Called when a template is selected — fills the command bar. */
  readonly onSelect: (command: string) => void;
}

// ============================================================
//  Category Labels
// ============================================================

const CATEGORY_LABELS: Record<WorkflowCategory, string> = {
  [WORKFLOW_CATEGORY.DATA_ANALYSIS]: 'Data Analysis',
  [WORKFLOW_CATEGORY.ML_CLASSIFICATION]: 'ML Classification',
  [WORKFLOW_CATEGORY.ML_REGRESSION]: 'ML Regression',
  [WORKFLOW_CATEGORY.NLP]: 'NLP',
  [WORKFLOW_CATEGORY.DATA_CLEANING]: 'Data Cleaning',
  [WORKFLOW_CATEGORY.TIME_SERIES]: 'Time Series',
};

// ============================================================
//  Component
// ============================================================

export const WorkflowTemplateList = ({ onSelect }: WorkflowTemplateListProps) => {
  const [selectedCategory, setSelectedCategory] = useState<WorkflowCategory | null>(null);

  // ── Derived state ─────────────────────────────────────────

  const displayedTemplates = selectedCategory
    ? WORKFLOW_TEMPLATES.filter((t) => t.category === selectedCategory)
    : WORKFLOW_TEMPLATES;

  const categories = Object.values(WORKFLOW_CATEGORY);

  // ── Callbacks ─────────────────────────────────────────────

  const handleCategoryToggle = useCallback((category: WorkflowCategory) => {
    setSelectedCategory((prev) => (prev === category ? null : category));
  }, []);

  const handleSelect = useCallback(
    (template: WorkflowTemplate) => {
      onSelect(template.command);
    },
    [onSelect],
  );

  // ── Render ────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-3" role="region" aria-label="Workflow templates">
      <h3 className="text-sm font-semibold text-primary">Quick Start Templates</h3>

      {/* Category filters */}
      <div className="flex flex-wrap gap-1">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`rounded-full px-2 py-0.5 text-xs transition-colors ${
              selectedCategory === cat
                ? 'bg-accent-primary text-on-accent'
                : 'bg-surface-secondary text-secondary hover:bg-surface-hover'
            }`}
            onClick={() => {
              handleCategoryToggle(cat);
            }}
            aria-pressed={selectedCategory === cat}
          >
            {CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Template cards */}
      <ul className="flex flex-col gap-2">
        {displayedTemplates.map((template) => (
          <li key={template.id}>
            <button
              type="button"
              className="w-full rounded-md border border-border-default bg-surface-secondary p-2 text-left transition-colors hover:border-accent-primary hover:bg-surface-hover"
              onClick={() => {
                handleSelect(template);
              }}
              data-testid={`template-${template.id}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-primary">{template.name}</span>
                <span className="text-xs text-tertiary">
                  ~{String(template.estimatedBlocks)} blocks
                </span>
              </div>
              <p className="mt-0.5 text-xs text-secondary">{template.description}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
