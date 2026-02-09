interface DataShapeTooltipProps {
  predictedType: string;
  predictedColumns?: string[];
  predictedRowCount?: number;
  confidence: number;
  className?: string;
}

export const DataShapeTooltip = ({
  predictedType,
  predictedColumns,
  predictedRowCount,
  confidence,
  className = '',
}: DataShapeTooltipProps) => {
  return (
    <div
      className={`rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] p-2 text-xs shadow-lg ${className}`}
    >
      <div className="font-medium text-[var(--color-text-primary)]">{predictedType}</div>

      {predictedRowCount !== undefined ? (
        <div className="text-[var(--color-text-secondary)]">
          ~{predictedRowCount.toLocaleString()} rows
        </div>
      ) : null}

      {predictedColumns && predictedColumns.length > 0 ? (
        <div className="mt-1 text-[var(--color-text-muted)]">
          {predictedColumns.slice(0, 5).join(', ')}
          {predictedColumns.length > 5 ? ` +${String(predictedColumns.length - 5)} more` : ''}
        </div>
      ) : null}

      <div className="mt-1 text-[var(--color-text-muted)]">
        Confidence: {Math.round(confidence * 100)}%
      </div>
    </div>
  );
};
