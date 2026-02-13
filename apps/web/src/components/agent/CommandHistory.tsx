import { useAgentStore } from '../../stores/agent-store';
import type { CommandEntry } from '../../stores/agent-store';

// ============================================================
//  Props
// ============================================================

interface CommandHistoryProps {
  readonly maxItems?: number;
}

// ============================================================
//  CommandHistoryItem (extracted for clarity, not a separate file
//  because it's a private sub-element, not a standalone component)
// ============================================================

interface CommandHistoryItemProps {
  readonly entry: CommandEntry;
}

const CommandHistoryItem = ({ entry }: CommandHistoryItemProps) => {
  const date = new Date(entry.timestamp);
  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <li className="flex items-center justify-between rounded px-2 py-1.5 text-sm hover:bg-surface-hover">
      <span className="truncate text-secondary">{entry.goal}</span>
      <span className="ml-2 shrink-0 text-xs text-muted">{timeStr}</span>
    </li>
  );
};

// ============================================================
//  CommandHistory Component
// ============================================================

export const CommandHistory = ({ maxItems = 10 }: CommandHistoryProps) => {
  // ─── Hooks ──────────────────────────────────────────────
  const commandHistory = useAgentStore((s) => s.commandHistory);

  // ─── Derived state ──────────────────────────────────────
  const entries = commandHistory.slice(-maxItems).reverse();

  // ─── Render ──────────────────────────────────────────────
  if (entries.length === 0) {
    return (
      <div className="px-3 py-4 text-center text-sm text-muted">
        No commands yet. Press{' '}
        <kbd className="rounded border border-default px-1 py-0.5 text-xs">Ctrl+K</kbd> to start.
      </div>
    );
  }

  return (
    <div className="p-2">
      <p className="px-2 pb-1 text-xs font-medium text-muted">Command History</p>
      <ul>
        {entries.map((entry, idx) => (
          <CommandHistoryItem key={`${entry.timestamp}-${String(idx)}`} entry={entry} />
        ))}
      </ul>
    </div>
  );
};
