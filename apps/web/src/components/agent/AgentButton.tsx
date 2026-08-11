import { useCallback } from 'react';

import { useAgentStore } from '../../stores/agent-store';
import { useUiStore } from '../../stores/ui-store';

// ============================================================
//  Props
// ============================================================

interface AgentButtonProps {
  readonly className?: string;
}

// ============================================================
//  AgentButton Component
// ============================================================

export const AgentButton = ({ className = '' }: AgentButtonProps) => {
  // ─── Hooks ──────────────────────────────────────────────
  const isActive = useAgentStore((s) => s.isActive);
  const openCommandBar = useUiStore((s) => s.openCommandBar);

  // ─── Callbacks ──────────────────────────────────────────
  const handleClick = useCallback(() => {
    openCommandBar();
  }, [openCommandBar]);

  // ─── Render ──────────────────────────────────────────────
  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
        isActive
          ? 'bg-accent-primary text-on-accent'
          : 'bg-surface-secondary text-primary hover:bg-surface-tertiary'
      } ${className}`}
      title="AI Build (Ctrl+K)"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 16 16"
        fill="currentColor"
        className="h-4 w-4"
        aria-hidden="true"
      >
        <path d="M8 1a.75.75 0 0 1 .75.75v2.5h2.5a.75.75 0 0 1 0 1.5h-2.5v2.5h2.5a.75.75 0 0 1 0 1.5h-2.5v2.5a.75.75 0 0 1-1.5 0v-2.5h-2.5a.75.75 0 0 1 0-1.5h2.5v-2.5h-2.5a.75.75 0 0 1 0-1.5h2.5v-2.5A.75.75 0 0 1 8 1Z" />
      </svg>
      <span>{isActive ? 'AI Running...' : 'AI Build'}</span>
      <kbd className="ml-1 hidden rounded border border-default px-1 py-0.5 text-xs text-muted sm:inline-block">
        Ctrl+K
      </kbd>
    </button>
  );
};
