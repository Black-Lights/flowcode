import { beforeEach, describe, expect, it } from 'vitest';

import { BLOCK_STATUS, RUN_MODE, useExecutionStore } from '../../stores/execution-store';

/**
 * ConsolePanel unit tests exercising the execution store state
 * that drives the panel's rendering. Component rendering is tested
 * via store state since we can't import React Testing Library for
 * DOM assertions in a .ts file — these validate the data layer.
 */
describe('ConsolePanel (store-driven)', () => {
  beforeEach(() => {
    useExecutionStore.getState().clearOutput();
    useExecutionStore.getState().stopExecution();
  });

  it('output is empty when no execution has run', () => {
    const { output, error } = useExecutionStore.getState();
    expect(output).toHaveLength(0);
    expect(error).toBeNull();
  });

  it('stdout and stderr lines accumulate in order', () => {
    useExecutionStore.getState().appendOutput('line1', 'stdout');
    useExecutionStore.getState().appendOutput('err1', 'stderr');
    useExecutionStore.getState().appendOutput('line2', 'stdout');

    const { output } = useExecutionStore.getState();
    expect(output).toHaveLength(3);
    expect(output[0]?.stream).toBe('stdout');
    expect(output[1]?.stream).toBe('stderr');
    expect(output[2]?.text).toBe('line2');
  });

  it('clearOutput resets all panel-relevant state', () => {
    useExecutionStore.getState().startExecution('e1', RUN_MODE.ALL, ['n1']);
    useExecutionStore.getState().appendOutput('data', 'stdout');
    useExecutionStore.getState().failExecution('boom');

    useExecutionStore.getState().clearOutput();

    const s = useExecutionStore.getState();
    expect(s.output).toHaveLength(0);
    expect(s.error).toBeNull();
    expect(s.durationMs).toBeNull();
  });

  it('shows running state during execution', () => {
    useExecutionStore.getState().startExecution('e2', RUN_MODE.ALL, ['n1']);
    expect(useExecutionStore.getState().isRunning).toBe(true);

    useExecutionStore.getState().completeExecution(1234);
    const s = useExecutionStore.getState();
    expect(s.isRunning).toBe(false);
    expect(s.durationMs).toBe(1234);
  });

  it('error state is available after failExecution', () => {
    useExecutionStore.getState().startExecution('e3', RUN_MODE.ALL, ['n1']);
    useExecutionStore.getState().failExecution('Container OOM');

    const s = useExecutionStore.getState();
    expect(s.isRunning).toBe(false);
    expect(s.error).toBe('Container OOM');
  });

  it('block statuses transition through lifecycle', () => {
    useExecutionStore.getState().startExecution('e4', RUN_MODE.ALL, ['n1', 'n2']);
    expect(useExecutionStore.getState().blockStatuses['n1']).toBe(BLOCK_STATUS.PENDING);

    useExecutionStore.getState().setBlockStatus('n1', BLOCK_STATUS.RUNNING);
    expect(useExecutionStore.getState().blockStatuses['n1']).toBe(BLOCK_STATUS.RUNNING);

    useExecutionStore.getState().setBlockStatus('n1', BLOCK_STATUS.DONE);
    expect(useExecutionStore.getState().blockStatuses['n1']).toBe(BLOCK_STATUS.DONE);
  });
});
