import { type ReactNode, useState, useCallback } from 'react';

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

const POSITION_CLASSES = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
} as const;

export const Tooltip = ({ content, children, position = 'top', className = '' }: TooltipProps) => {
  const [visible, setVisible] = useState(false);

  const handleMouseEnter = useCallback(() => {
    setVisible(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setVisible(false);
  }, []);

  return (
    <div
      className={`relative inline-block ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {children}
      {visible ? (
        <div
          className={`absolute z-50 whitespace-nowrap rounded-md bg-[var(--color-bg-elevated)] px-2 py-1 text-xs text-[var(--color-text-primary)] shadow-lg border border-[var(--color-border-default)] ${POSITION_CLASSES[position]}`}
          role="tooltip"
        >
          {content}
        </div>
      ) : null}
    </div>
  );
};
