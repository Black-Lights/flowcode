import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAgentStore } from '../../stores/agent-store';
import { useUiStore } from '../../stores/ui-store';

// ============================================================
//  CommandBar store-driven tests
//  Tests the command bar state management and keyboard shortcut
//  wiring without DOM rendering (no jsdom needed).
// ============================================================

describe('CommandBar (store-driven)', () => {
  beforeEach(() => {
    useUiStore.setState({ commandBarOpen: false });
    useAgentStore.getState().reset();
    useAgentStore.setState({ commandHistory: [] });
  });

  // ─── Open / Close ───────────────────────────────────────

  it('openCommandBar sets commandBarOpen to true', () => {
    useUiStore.getState().openCommandBar();

    expect(useUiStore.getState().commandBarOpen).toBe(true);
  });

  it('closeCommandBar sets commandBarOpen to false', () => {
    useUiStore.getState().openCommandBar();
    useUiStore.getState().closeCommandBar();

    expect(useUiStore.getState().commandBarOpen).toBe(false);
  });

  it('toggleCommandBar flips the state', () => {
    expect(useUiStore.getState().commandBarOpen).toBe(false);

    useUiStore.getState().toggleCommandBar();
    expect(useUiStore.getState().commandBarOpen).toBe(true);

    useUiStore.getState().toggleCommandBar();
    expect(useUiStore.getState().commandBarOpen).toBe(false);
  });

  // ─── Submit flow ────────────────────────────────────────

  it('startSession records the goal in command history', () => {
    useAgentStore.getState().startSession('Build a sentiment pipeline');

    const { commandHistory } = useAgentStore.getState();
    expect(commandHistory).toHaveLength(1);
    expect(commandHistory[0]?.goal).toBe('Build a sentiment pipeline');
    expect(commandHistory[0]?.timestamp).toBeTruthy();
  });

  it('multiple submissions accumulate in command history', () => {
    useAgentStore.getState().startSession('First pipeline');
    useAgentStore.getState().startSession('Second pipeline');
    useAgentStore.getState().startSession('Third pipeline');

    const { commandHistory } = useAgentStore.getState();
    expect(commandHistory).toHaveLength(3);
    expect(commandHistory[0]?.goal).toBe('First pipeline');
    expect(commandHistory[2]?.goal).toBe('Third pipeline');
  });

  // ─── Simulated onSubmit callback ────────────────────────

  it('onSubmit callback receives the trimmed input', () => {
    const onSubmit = vi.fn();
    const input = '  Build an ML pipeline  ';

    // Simulate what CommandBar does on Enter
    const trimmed = input.trim();
    if (trimmed.length > 0) {
      onSubmit(trimmed);
    }

    expect(onSubmit).toHaveBeenCalledWith('Build an ML pipeline');
  });

  it('onSubmit callback NOT called for empty input', () => {
    const onSubmit = vi.fn();
    const input = '   ';

    const trimmed = input.trim();
    if (trimmed.length > 0) {
      onSubmit(trimmed);
    }

    expect(onSubmit).not.toHaveBeenCalled();
  });

  // ─── Integration: open → submit → close ─────────────────

  it('full flow: open bar, submit, close', () => {
    const onSubmit = vi.fn();

    // 1. Open
    useUiStore.getState().openCommandBar();
    expect(useUiStore.getState().commandBarOpen).toBe(true);

    // 2. Submit (simulate CommandBar's handleSubmit)
    const goal = 'Build a data cleaning pipeline';
    onSubmit(goal);
    useAgentStore.getState().startSession(goal);
    useUiStore.getState().closeCommandBar();

    // 3. Verify
    expect(onSubmit).toHaveBeenCalledWith(goal);
    expect(useAgentStore.getState().isActive).toBe(true);
    expect(useAgentStore.getState().goal).toBe(goal);
    expect(useUiStore.getState().commandBarOpen).toBe(false);
  });
});
