import { useUiStore } from '../../stores/ui-store';

import { Toast } from './Toast';

// ============================================================
//  Props
// ============================================================

interface ToastContainerProps {
  className?: string;
}

// ============================================================
//  ToastContainer — renders stacked toasts in top-right
// ============================================================

export const ToastContainer = ({ className = '' }: ToastContainerProps) => {
  const toasts = useUiStore((s) => s.toasts);

  if (toasts.length === 0) return null;

  return (
    <div
      className={`pointer-events-none fixed right-4 top-14 z-50 flex w-72 flex-col gap-2 ${className}`}
    >
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <Toast
            id={toast.id}
            type={toast.type}
            message={toast.message}
            durationMs={toast.durationMs}
          />
        </div>
      ))}
    </div>
  );
};
