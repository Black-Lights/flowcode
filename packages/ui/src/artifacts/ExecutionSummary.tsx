interface ExecutionBlockResult {
  nodeId: string;
  durationMs: number;
  memoryMb: number;
  status: 'success' | 'error';
  error?: string;
}

interface ExecutionSummaryProps {
  totalDurationMs: number;
  blocks: ExecutionBlockResult[];
  className?: string;
}

export const ExecutionSummary = ({
  totalDurationMs,
  blocks,
  className = '',
}: ExecutionSummaryProps) => {
  const successCount = blocks.filter((b) => b.status === 'success').length;

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between text-sm">
        <span className="text-[var(--color-text-primary)] font-medium">
          Total: {(totalDurationMs / 1000).toFixed(2)}s
        </span>
        <span className="text-xs text-[var(--color-text-muted)]">
          {successCount}/{blocks.length} blocks succeeded
        </span>
      </div>

      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[var(--color-text-muted)]">
            <th className="pb-1 pr-2">Block</th>
            <th className="pb-1 pr-2">Duration</th>
            <th className="pb-1 pr-2">Memory</th>
            <th className="pb-1">Status</th>
          </tr>
        </thead>
        <tbody>
          {blocks.map((block) => (
            <tr key={block.nodeId} className="text-[var(--color-text-secondary)]">
              <td className="pr-2 py-0.5 font-mono">{block.nodeId}</td>
              <td className="pr-2 py-0.5">{block.durationMs}ms</td>
              <td className="pr-2 py-0.5">{block.memoryMb}MB</td>
              <td className="py-0.5">
                {block.status === 'success' ? (
                  <span className="text-[var(--color-accent-green)]">✓</span>
                ) : (
                  <span className="text-[var(--color-accent-red)]" title={block.error}>
                    ✕
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
