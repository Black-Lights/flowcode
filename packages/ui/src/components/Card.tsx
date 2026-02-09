import type { ReactNode } from 'react';

interface CardProps {
  header?: ReactNode;
  children: ReactNode;
  className?: string;
}

export const Card = ({ header, children, className = '' }: CardProps) => {
  return (
    <div
      className={`rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] shadow-sm ${className}`}
    >
      {header ? (
        <div className="border-b border-[var(--color-border-default)] px-4 py-3 text-sm font-medium text-[var(--color-text-primary)]">
          {header}
        </div>
      ) : null}
      <div className="px-4 py-3">{children}</div>
    </div>
  );
};
