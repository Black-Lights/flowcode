// apps/web/src/components/settings/AutonomySection.tsx
import { useCallback } from 'react';

import type { AutonomyLevel } from '../../stores/agent-store';
import { AUTONOMY_LEVEL, useAgentStore } from '../../stores/agent-store';

// ============================================================
//  Level metadata
// ============================================================

interface LevelOption {
  readonly value: AutonomyLevel;
  readonly label: string;
  readonly description: string;
}

const LEVEL_OPTIONS: readonly LevelOption[] = [
  {
    value: AUTONOMY_LEVEL.FULL_AUTO,
    label: 'Full Auto',
    description: 'Agent builds the entire pipeline without approval. Shows final result only.',
  },
  {
    value: AUTONOMY_LEVEL.REVIEW_PLAN,
    label: 'Review Plan First',
    description: 'Shows the plan, waits for your approval, then builds.',
  },
  {
    value: AUTONOMY_LEVEL.STEP_BY_STEP,
    label: 'Step-by-Step',
    description: 'Shows the plan, then each step requires your individual approval.',
  },
  {
    value: AUTONOMY_LEVEL.MANUAL_WITH_SUGGESTIONS,
    label: 'Manual with Suggestions',
    description: 'AI only suggests — you build manually.',
  },
] as const;

// ============================================================
//  Component
// ============================================================

export const AutonomySection = () => {
  const autonomyLevel = useAgentStore((s) => s.autonomyLevel);
  const setAutonomyLevel = useAgentStore((s) => s.setAutonomyLevel);

  const handleSelect = useCallback(
    (level: AutonomyLevel) => {
      setAutonomyLevel(level);
    },
    [setAutonomyLevel],
  );

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-primary">Autonomy</h2>
      <div className="space-y-2 rounded-lg bg-surface-elevated p-4">
        {LEVEL_OPTIONS.map((option) => {
          const isSelected = autonomyLevel === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                handleSelect(option.value);
              }}
              className={`w-full rounded-lg border p-3 text-left transition-colors ${
                isSelected
                  ? 'border-accent bg-accent/10 text-primary'
                  : 'border-default bg-surface text-secondary hover:bg-surface-hover'
              }`}
            >
              <span className="block text-sm font-medium">{option.label}</span>
              <span className="mt-0.5 block text-xs opacity-70">{option.description}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
