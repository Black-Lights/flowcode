import { useCallback, useEffect, useRef } from 'react';

import type { ToastType } from '../../stores/ui-store';
import { useUiStore } from '../../stores/ui-store';

// ============================================================
//  Colour palette per toast type
// ============================================================

const TOAST_COLORS: Record<ToastType, { border: string; bg: string; icon: string }> = {
  info: { border: 'border-l-blue-500', bg: 'bg-blue-50', icon: 'ℹ' },
  success: { border: 'border-l-green-500', bg: 'bg-green-50', icon: '✓' },
  warning: { border: 'border-l-amber-500', bg: 'bg-amber-50', icon: '⚠' },
  error: { border: 'border-l-red-500', bg: 'bg-red-50', icon: '✕' },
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

  // Auto-dismiss after durationMs
  useEffect(() => {
    timerRef.current = setTimeout(() => {
      removeToast(id);
    }, durationMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [id, durationMs, removeToast]);

  const handleDismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    removeToast(id);
  }, [id, removeToast]);

  const colors = TOAST_COLORS[type];

  return (
    <div
      className={`flex items-start gap-2 rounded border-l-4 ${colors.border} ${colors.bg} px-3 py-2 shadow-md`}
      role="alert"
    >
      <span className="shrink-0 text-sm">{colors.icon}</span>
      <p className="flex-1 text-xs text-primary">{message}</p>
      <button
        type="button"
        onClick={handleDismiss}
        className="shrink-0 text-xs text-tertiary hover:text-primary"
      >
        ✕
      </button>
    </div>
  );
};
