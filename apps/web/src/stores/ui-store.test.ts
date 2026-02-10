import { beforeEach, describe, expect, it } from 'vitest';

import { useUiStore } from './ui-store';

describe('ui-store', () => {
  beforeEach(() => {
    // Clear all toasts between tests
    const { toasts } = useUiStore.getState();
    for (const t of toasts) {
      useUiStore.getState().removeToast(t.id);
    }
  });

  it('addToast creates a toast with auto-generated id', () => {
    useUiStore.getState().addToast({ type: 'info', message: 'Hello', durationMs: 3000 });

    const { toasts } = useUiStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0]?.id).toBeDefined();
    expect(toasts[0]?.type).toBe('info');
    expect(toasts[0]?.message).toBe('Hello');
    expect(toasts[0]?.durationMs).toBe(3000);
  });

  it('addToast generates unique ids', () => {
    useUiStore.getState().addToast({ type: 'info', message: 'A', durationMs: 1000 });
    useUiStore.getState().addToast({ type: 'info', message: 'B', durationMs: 1000 });

    const { toasts } = useUiStore.getState();
    expect(toasts).toHaveLength(2);
    expect(toasts[0]?.id).not.toBe(toasts[1]?.id);
  });

  it('removeToast removes by id', () => {
    useUiStore.getState().addToast({ type: 'error', message: 'Err', durationMs: 5000 });
    const toast = useUiStore.getState().toasts[0];
    expect(toast).toBeDefined();

    useUiStore.getState().removeToast(toast!.id); // eslint-disable-line @typescript-eslint/no-non-null-assertion
    expect(useUiStore.getState().toasts).toHaveLength(0);
  });

  it('removeToast with non-existent id is a no-op', () => {
    useUiStore.getState().addToast({ type: 'success', message: 'Ok', durationMs: 2000 });
    useUiStore.getState().removeToast('non-existent');

    expect(useUiStore.getState().toasts).toHaveLength(1);
  });

  it('multiple toasts stack in order', () => {
    useUiStore.getState().addToast({ type: 'info', message: 'First', durationMs: 1000 });
    useUiStore.getState().addToast({ type: 'warning', message: 'Second', durationMs: 2000 });
    useUiStore.getState().addToast({ type: 'error', message: 'Third', durationMs: 3000 });

    const { toasts } = useUiStore.getState();
    expect(toasts).toHaveLength(3);
    expect(toasts[0]?.message).toBe('First');
    expect(toasts[1]?.message).toBe('Second');
    expect(toasts[2]?.message).toBe('Third');
  });

  it('supports all four toast types', () => {
    const types = ['info', 'success', 'warning', 'error'] as const;
    for (const type of types) {
      useUiStore.getState().addToast({ type, message: type, durationMs: 1000 });
    }

    const { toasts } = useUiStore.getState();
    expect(toasts).toHaveLength(4);
    expect(toasts.map((t) => t.type)).toEqual(['info', 'success', 'warning', 'error']);
  });

  // ---- canvasLocked ----

  it('canvasLocked defaults to false', () => {
    expect(useUiStore.getState().canvasLocked).toBe(false);
  });

  it('toggleCanvasLock toggles between locked and unlocked', () => {
    useUiStore.getState().toggleCanvasLock();
    expect(useUiStore.getState().canvasLocked).toBe(true);

    useUiStore.getState().toggleCanvasLock();
    expect(useUiStore.getState().canvasLocked).toBe(false);
  });
});
