import { useMemo } from 'react';

import type { AnyArtifact } from '@flowcode/types';

import { useArtifactStore } from '../../stores/artifact-store';

import { ArtifactList } from './ArtifactList';

// ============================================================
//  Props
// ============================================================

interface ArtifactPanelProps {
  readonly className?: string;
}

// ============================================================
//  Component
// ============================================================

export const ArtifactPanel = ({ className = '' }: ArtifactPanelProps) => {
  // Select the raw Map — stable reference from Zustand/Immer
  const artifactMap = useArtifactStore((s) => s.artifacts);
  const selectedId = useArtifactStore((s) => s.selectedArtifactId);
  const selectArtifact = useArtifactStore((s) => s.selectArtifact);

  // Derive array only when the Map reference changes
  const artifacts: AnyArtifact[] = useMemo(() => Array.from(artifactMap.values()), [artifactMap]);

  if (artifacts.length === 0) {
    return (
      <div
        className={`flex items-center justify-center px-4 py-6 text-sm text-tertiary ${className}`}
      >
        No artifacts yet. AI-generated blocks and validated connections will appear here.
      </div>
    );
  }

  return <ArtifactList artifacts={artifacts} selectedId={selectedId} onSelect={selectArtifact} />;
};
