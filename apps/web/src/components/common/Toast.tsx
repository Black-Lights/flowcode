import { useCallback, useEffect, useRef, useState } from 'react';

import type { ToastType } from '../../stores/ui-store';
import { useUiStore } from '../../stores/ui-store';

// ============================================================
//  Colour palette per toast type (dark-friendly)
// ============================================================

const TOAST_COLORS: Record<ToastType, { border: string; bg: string; icon: string; iconColor: string }> = {
  info: { border: 'border-l-blue-400', bg: 'bg-surface-tertiary', icon: 'ℹ', iconColor: 'text-blue-400' },
  success: { border: 'border-l-green-400', bg: 'bg-surface-tertiary', icon: '✓', iconColor: 'text-green-400' },
  warning: { border: 'border-l-amber-400', bg: 'bg-surface-tertiary', icon: '⚠', iconColor: 'text-amber-400' },
  error: { border: 'border-l-red-400', bg: 'bg-surface-tertiary', icon: '✕', iconColor: 'text-red-400' },
};

// ============================================================
//  Props
// ============================================================

interface ToastProps {
  id: string;
  type: ToastType;
  message: string;
  durationMs: number;
}

// ============================================================
//  Toast — single notification item
// ============================================================

export const Toast = ({ id, type, message, durationMs }: ToastProps) => {
  const removeToast = useUiStore((s) => s.removeToast);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [visible, setVisible] = useState(false);

  // Slide-in on mount
  useEffect(() => {
    const raf = requestAnimationFrame(() => { setVisible(true); });
    return () => { cancelAnimationFrame(raf); };
  }, []);

  // Auto-dismiss after durationMs
  useEffect(() => {
    timerRef.current = setTimeout(() => {
      setVisible(false);
      setTimeout(() => { removeToast(id); }, 200);
    }, durationMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [id, durationMs, removeToast]);

  const handleDismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setVisible(false);
    setTimeout(() => { removeToast(id); }, 200);
  }, [id, removeToast]);

  const colors = TOAST_COLORS[type];

  return (
    <div
      className={`flex items-start gap-3 rounded-lg border-l-4 ${colors.border} ${colors.bg} px-4 py-3 shadow-lg ring-1 ring-border/50 backdrop-blur-sm transition-all duration-200 ${visible ? 'translate-x-0 opacity-100' : 'translate-x-8 opacity-0'}`}
      role="alert"
    >
      <span className={`shrink-0 text-base font-bold ${colors.iconColor}`}>{colors.icon}</span>
      <p className="flex-1 text-sm font-medium text-primary">{message}</p>
      <button
        type="button"
        onClick={handleDismiss}
        className="shrink-0 rounded p-0.5 text-sm text-tertiary transition-colors hover:bg-surface-secondary hover:text-primary"
      >
        ✕
      </button>
    </div>
  );
};
