import type { ReactNode } from 'react';

const VARIANT_CLASSES = {
  default: 'bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)]',
  success: 'bg-green-100 text-green-800',
  warning: 'bg-yellow-100 text-yellow-800',
  error: 'bg-red-100 text-red-800',
  info: 'bg-blue-100 text-blue-800',
} as const;

interface BadgeProps {
  variant?: keyof typeof VARIANT_CLASSES;
  children: ReactNode;
  className?: string;
}

export const Badge = ({ variant = 'default', children, className = '' }: BadgeProps) => {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
};
