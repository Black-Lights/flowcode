import { useCallback, useEffect, useRef, useState } from 'react';

import { AGENT_ERROR_MESSAGES, validateAgentInput } from '../../hooks/use-agent-errors';
import { useAgentStore } from '../../stores/agent-store';
import { useUiStore } from '../../stores/ui-store';

// ============================================================
//  Props
// ============================================================

interface CommandBarProps {
  readonly onSubmit: (input: string) => void;
}

// ============================================================
//  CommandBar Component
// ============================================================

export const CommandBar = ({ onSubmit }: CommandBarProps) => {
  // ─── Hooks ──────────────────────────────────────────────
  const isOpen = useUiStore((s) => s.commandBarOpen);
  const closeCommandBar = useUiStore((s) => s.closeCommandBar);
  const isActive = useAgentStore((s) => s.isActive);
  const commandHistory = useAgentStore((s) => s.commandHistory);
  const addToast = useUiStore((s) => s.addToast);
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // ─── Focus input on open ────────────────────────────────
  useEffect(() => {
    if (isOpen) {
      // Small delay to ensure the element is visible before focusing
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => {
        clearTimeout(timer);
      };
    }
    return undefined;
  }, [isOpen]);

  // ─── Callbacks ──────────────────────────────────────────
  const handleSubmit = useCallback(() => {
    const trimmed = input.trim();
    const validation = validateAgentInput(trimmed);
    if (!validation.valid) {
      addToast({
        type: 'warning',
        message: validation.errorKey
          ? AGENT_ERROR_MESSAGES[validation.errorKey]
          : AGENT_ERROR_MESSAGES.EMPTY_INPUT,
        durationMs: 4_000,
      });
      return;
    }
    onSubmit(trimmed);
    setInput('');
    closeCommandBar();
  }, [input, onSubmit, closeCommandBar, addToast]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCommandBar();
      }
    },
    [handleSubmit, closeCommandBar],
  );

  const handleBackdropClick = useCallback(() => {
    closeCommandBar();
  }, [closeCommandBar]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
  }, []);

  // ─── Render ──────────────────────────────────────────────
  if (!isOpen) return null;

  const recentCommands = commandHistory.slice(-5).reverse();

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-32"
      role="dialog"
      aria-label="Command bar"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40"
        onClick={handleBackdropClick}
        aria-hidden="true"
      />

      {/* Command bar panel */}
      <div className="relative z-10 w-full max-w-xl rounded-lg border border-default bg-surface shadow-xl">
        {/* Input */}
        <div className="flex items-center gap-2 border-b border-default p-3">
          <span className="text-xs text-muted" aria-hidden="true">
            AI
          </span>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={
              isActive
                ? 'Describe how to modify the pipeline...'
                : 'Describe a pipeline to build...'
            }
            className="flex-1 bg-transparent text-sm text-primary outline-none placeholder:text-muted"
            aria-label="Pipeline description"
          />
          <kbd className="rounded border border-default px-1.5 py-0.5 text-xs text-muted">
            Enter
          </kbd>
        </div>

        {/* Recent commands */}
        {recentCommands.length > 0 && (
          <div className="p-2">
            <p className="px-2 pb-1 text-xs text-muted">Recent</p>
            <ul>
              {recentCommands.map((entry, idx) => (
                <li key={`${entry.timestamp}-${String(idx)}`}>
                  <button
                    type="button"
                    className="w-full rounded px-2 py-1 text-left text-sm text-secondary hover:bg-surface-hover"
                    onClick={() => {
                      setInput(entry.goal);
                    }}
                  >
                    {entry.goal}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Keyboard hint */}
        <div className="flex items-center justify-between border-t border-default px-3 py-1.5 text-xs text-muted">
          <span>
            <kbd className="rounded border border-default px-1 py-0.5">Esc</kbd> to close
          </span>
          <span>
            <kbd className="rounded border border-default px-1 py-0.5">Ctrl+K</kbd> to toggle
          </span>
        </div>
      </div>
    </div>
  );
};
