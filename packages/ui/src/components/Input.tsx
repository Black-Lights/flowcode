import { type InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input = ({ label, error, className = '', id, ...props }: InputProps) => {
  return (
    <div className="flex flex-col gap-1">
      {label ? (
        <label htmlFor={id} className="text-sm font-medium text-[var(--color-text-primary)]">
          {label}
        </label>
      ) : null}
      <input
        id={id}
        className={`rounded-md border bg-[var(--color-bg-surface)] px-3 py-1.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-border-focus)] focus:outline-none focus:ring-1 focus:ring-[var(--color-border-focus)] ${
          error ? 'border-[var(--color-accent-red)]' : 'border-[var(--color-border-default)]'
        } ${className}`}
        {...props}
      />
      {error ? <span className="text-xs text-[var(--color-accent-red)]">{error}</span> : null}
    </div>
  );
};
