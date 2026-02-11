import { useCallback } from 'react';

import type { AnyArtifact } from '@flowcode/types';

import { ConfidenceScoreCard } from './ConfidenceScoreCard';
import { ValidationReportCard } from './ValidationReportCard';

// ============================================================
//  Props
// ============================================================

interface ArtifactListProps {
  readonly artifacts: AnyArtifact[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null) => void;
}

// ============================================================
//  Component
// ============================================================

export const ArtifactList = ({ artifacts, selectedId, onSelect }: ArtifactListProps) => {
  const handleSelect = useCallback(
    (id: string) => {
      onSelect(selectedId === id ? null : id);
    },
    [onSelect, selectedId],
  );

  // Reverse so newest artifacts appear first
  const sorted = [...artifacts].reverse();

  return (
    <div className="flex flex-col gap-2 overflow-y-auto p-3">
      {sorted.map((artifact) => {
        const isSelected = artifact.id === selectedId;

        if (artifact.type === 'validation-report') {
          return (
            <ValidationReportCard
              key={artifact.id}
              artifact={artifact}
              selected={isSelected}
              onSelect={handleSelect}
            />
          );
        }

        if (artifact.type === 'confidence-score') {
          return (
            <ConfidenceScoreCard
              key={artifact.id}
              artifact={artifact}
              selected={isSelected}
              onSelect={handleSelect}
            />
          );
        }

        // Fallback card for other artifact types
        return (
          <button
            key={artifact.id}
            type="button"
            className={`w-full rounded-lg border border-default p-3 text-left text-sm transition-colors ${
              isSelected ? 'ring-2 ring-accent-primary' : ''
            }`}
            onClick={() => {
              handleSelect(artifact.id);
            }}
          >
            <span className="font-medium text-primary">{artifact.type}</span>
            <p className="mt-1 text-xs text-tertiary">
              {new Date(artifact.createdAt).toLocaleString()}
            </p>
          </button>
        );
      })}
    </div>
  );
};
