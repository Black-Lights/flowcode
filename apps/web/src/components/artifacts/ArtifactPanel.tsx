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
  const artifacts: AnyArtifact[] = useArtifactStore((s) => Array.from(s.artifacts.values()));
  const selectedId = useArtifactStore((s) => s.selectedArtifactId);
  const selectArtifact = useArtifactStore((s) => s.selectArtifact);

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
