import AnsiToHtml from 'ansi-to-html';
import { useCallback, useEffect, useRef } from 'react';

import { useExecutionStore } from '../../stores/execution-store';

// ============================================================
//  ANSI converter singleton
// ============================================================

const ansiConverter = new AnsiToHtml({ fg: '#cdd6f4', bg: '#1e1e2e' });

// ============================================================
//  Props
// ============================================================

interface ConsolePanelProps {
  className?: string;
}

// ============================================================
//  ConsolePanel Component
// ============================================================

export const ConsolePanel = ({ className = '' }: ConsolePanelProps) => {
  const output = useExecutionStore((s) => s.output);
  const isRunning = useExecutionStore((s) => s.isRunning);
  const error = useExecutionStore((s) => s.error);
  const durationMs = useExecutionStore((s) => s.durationMs);
  const exitCode = useExecutionStore((s) => s.exitCode);
  const clearOutput = useExecutionStore((s) => s.clearOutput);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isAutoScroll = useRef(true);

  // Auto-scroll to bottom when new output arrives
  useEffect(() => {
    if (isAutoScroll.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [output]);

  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    isAutoScroll.current = scrollHeight - scrollTop - clientHeight < 50;
  }, []);

  const handleClear = useCallback(() => {
    clearOutput();
  }, [clearOutput]);

  return (
    <div className={`flex h-64 flex-col bg-surface ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-default px-3 py-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-primary">Console</span>
          {isRunning && <span className="text-xs text-green-400 animate-pulse">● Running</span>}
          {durationMs !== null && !isRunning && (exitCode === null || exitCode === 0) && (
            <span className="text-xs text-secondary">
              Completed in {(durationMs / 1000).toFixed(2)}s
            </span>
          )}
          {durationMs !== null && !isRunning && exitCode !== null && exitCode !== 0 && (
            <span className="text-xs text-red-400">
              Failed after {(durationMs / 1000).toFixed(2)}s, exit code {exitCode}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleClear}
          className="rounded px-2 py-0.5 text-xs text-secondary hover:bg-surface-secondary hover:text-primary"
          aria-label="Clear console"
        >
          Clear
        </button>
      </div>

      {/* Output Area */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-3 font-mono text-sm"
      >
        {output.length === 0 && !error && (
          <span className="text-tertiary">Run a pipeline to see output here...</span>
        )}

        {output.map((line, i) => (
          <div
            key={`${String(line.timestamp)}-${String(i)}`}
            className={line.stream === 'stderr' ? 'text-red-400' : 'text-primary'}
            dangerouslySetInnerHTML={{ __html: ansiConverter.toHtml(line.text) }}
          />
        ))}

        {error && <div className="mt-2 font-bold text-red-400">Error: {error}</div>}
      </div>
    </div>
  );
};
