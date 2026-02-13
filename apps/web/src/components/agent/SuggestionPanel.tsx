// apps/web/src/components/agent/SuggestionPanel.tsx
//
// After a pipeline is generated, this panel shows AI-powered
// improvement suggestions as dismissible cards with Apply buttons.

import { useCallback, useState } from 'react';

// ============================================================
//  Types
// ============================================================

/** A single context-aware suggestion from the AI. */
export interface Suggestion {
  readonly id: string;
  readonly text: string;
  readonly refinementCommand: string;
  readonly targetNodeId?: string;
}

interface SuggestionPanelProps {
  /** Suggestions to display. */
  readonly suggestions: readonly Suggestion[];
  /** Called when user clicks Apply on a suggestion. */
  readonly onApply: (command: string) => void;
  /** Called when user dismisses the entire panel. */
  readonly onDismissAll?: () => void;
}

// ============================================================
//  Component
// ============================================================

export const SuggestionPanel = ({ suggestions, onApply, onDismissAll }: SuggestionPanelProps) => {
  // Track which individual suggestions the user has dismissed
  const [dismissedIds, setDismissedIds] = useState<ReadonlySet<string>>(new Set());

  const visibleSuggestions = suggestions.filter((s) => !dismissedIds.has(s.id));

  // ─── Callbacks ────────────────────────────────────────────

  const handleDismiss = useCallback((id: string) => {
    setDismissedIds((prev) => new Set([...prev, id]));
  }, []);

  const handleApply = useCallback(
    (command: string) => {
      onApply(command);
    },
    [onApply],
  );

  const handleDismissAll = useCallback(() => {
    onDismissAll?.();
  }, [onDismissAll]);

  // ─── Early return ─────────────────────────────────────────

  if (visibleSuggestions.length === 0) return null;

  // ─── Render ───────────────────────────────────────────────

  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-border-default bg-surface p-3"
      role="region"
      aria-label="Pipeline improvement suggestions"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-primary">
          Suggestions ({String(visibleSuggestions.length)})
        </h3>
        <button
          type="button"
          className="text-xs text-secondary hover:text-primary"
          onClick={handleDismissAll}
        >
          Dismiss all
        </button>
      </div>

      <ul className="flex flex-col gap-2">
        {visibleSuggestions.map((suggestion) => (
          <li
            key={suggestion.id}
            className="flex items-start justify-between gap-2 rounded-md border border-border-default bg-surface-secondary p-2"
            data-testid={`suggestion-${suggestion.id}`}
          >
            <p className="flex-1 text-sm text-secondary">{suggestion.text}</p>
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                className="rounded bg-accent-primary px-2 py-1 text-xs font-medium text-on-accent hover:bg-accent-primary-hover"
                onClick={() => {
                  handleApply(suggestion.refinementCommand);
                }}
              >
                Apply
              </button>
              <button
                type="button"
                className="rounded px-2 py-1 text-xs text-secondary hover:text-primary"
                onClick={() => {
                  handleDismiss(suggestion.id);
                }}
                aria-label={`Dismiss suggestion: ${suggestion.text}`}
              >
                ✕
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
