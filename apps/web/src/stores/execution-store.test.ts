import { beforeEach, describe, expect, it } from 'vitest';

import { BLOCK_STATUS, RUN_MODE, useExecutionStore } from './execution-store';

describe('execution-store', () => {
  beforeEach(() => {
    useExecutionStore.getState().clearOutput();
    useExecutionStore.getState().stopExecution();
  });

  it('startExecution sets running state and block statuses', () => {
    useExecutionStore.getState().startExecution('exec_1', RUN_MODE.ALL, ['n1', 'n2', 'n3']);

    const s = useExecutionStore.getState();
    expect(s.isRunning).toBe(true);
    expect(s.executionId).toBe('exec_1');
    expect(s.runMode).toBe('all');
    expect(s.blockStatuses['n1']).toBe(BLOCK_STATUS.PENDING);
    expect(s.blockStatuses['n2']).toBe(BLOCK_STATUS.PENDING);
    expect(s.blockStatuses['n3']).toBe(BLOCK_STATUS.PENDING);
  });

  it('startExecution clears previous output and error', () => {
    useExecutionStore.getState().appendOutput('old output', 'stdout');
    useExecutionStore.getState().failExecution('old error');

    useExecutionStore.getState().startExecution('exec_2', RUN_MODE.SELECTED, ['n1']);
    const s = useExecutionStore.getState();
    expect(s.output).toHaveLength(0);
    expect(s.error).toBeNull();
    expect(s.durationMs).toBeNull();
  });

  it('appendOutput adds lines with timestamps', () => {
    useExecutionStore.getState().appendOutput('Hello', 'stdout');
    useExecutionStore.getState().appendOutput('Error!', 'stderr');

    const { output } = useExecutionStore.getState();
    expect(output).toHaveLength(2);
    expect(output[0]?.text).toBe('Hello');
    expect(output[0]?.stream).toBe('stdout');
    expect(output[0]?.timestamp).toBeGreaterThan(0);
    expect(output[1]?.stream).toBe('stderr');
  });

  it('setBlockStatus updates a single block', () => {
    useExecutionStore.getState().startExecution('exec_3', RUN_MODE.ALL, ['n1', 'n2']);
    useExecutionStore.getState().setBlockStatus('n1', BLOCK_STATUS.RUNNING);

    const s = useExecutionStore.getState();
    expect(s.blockStatuses['n1']).toBe(BLOCK_STATUS.RUNNING);
    expect(s.blockStatuses['n2']).toBe(BLOCK_STATUS.PENDING);
  });

  it('completeExecution marks pending+running blocks as done', () => {
    useExecutionStore.getState().startExecution('exec_4', RUN_MODE.ALL, ['n1', 'n2', 'n3']);
    useExecutionStore.getState().setBlockStatus('n1', BLOCK_STATUS.DONE);
    useExecutionStore.getState().setBlockStatus('n2', BLOCK_STATUS.RUNNING);
    // n3 remains PENDING

    useExecutionStore.getState().completeExecution(1500);

    const s = useExecutionStore.getState();
    expect(s.isRunning).toBe(false);
    expect(s.durationMs).toBe(1500);
    expect(s.blockStatuses['n1']).toBe(BLOCK_STATUS.DONE);
    expect(s.blockStatuses['n2']).toBe(BLOCK_STATUS.DONE);
    expect(s.blockStatuses['n3']).toBe(BLOCK_STATUS.DONE);
  });

  it('completeExecution preserves error blocks', () => {
    useExecutionStore.getState().startExecution('exec_5', RUN_MODE.ALL, ['n1', 'n2']);
    useExecutionStore.getState().setBlockStatus('n1', BLOCK_STATUS.ERROR);
    useExecutionStore.getState().completeExecution(2000);

    expect(useExecutionStore.getState().blockStatuses['n1']).toBe(BLOCK_STATUS.ERROR);
    expect(useExecutionStore.getState().blockStatuses['n2']).toBe(BLOCK_STATUS.DONE);
  });

  it('completeExecution with an exit code other than 0 marks no block as done', () => {
    useExecutionStore.getState().startExecution('exec_f', RUN_MODE.ALL, ['n1', 'n2']);
    useExecutionStore.getState().setBlockStatus('n1', 'done');
    useExecutionStore.getState().completeExecution(800, 1);

    const s = useExecutionStore.getState();
    expect(s.isRunning).toBe(false);
    expect(s.durationMs).toBe(800);
    expect(s.exitCode).toBe(1);
    expect(s.blockStatuses).toEqual({ n1: 'done', n2: 'idle' });

    // The next run starts clean.
    useExecutionStore.getState().startExecution('exec_g', RUN_MODE.ALL, ['n1']);
    expect(useExecutionStore.getState().exitCode).toBeNull();
    useExecutionStore.getState().completeExecution(500);
    expect(useExecutionStore.getState().exitCode).toBe(0);
    expect(useExecutionStore.getState().blockStatuses).toEqual({ n1: 'done' });
  });

  it('failExecution sets error and stops running', () => {
    useExecutionStore.getState().startExecution('exec_6', RUN_MODE.ALL, ['n1']);
    useExecutionStore.getState().failExecution('Container timeout');

    const s = useExecutionStore.getState();
    expect(s.isRunning).toBe(false);
    expect(s.error).toBe('Container timeout');
  });

  it('stopExecution clears execution id', () => {
    useExecutionStore.getState().startExecution('exec_7', RUN_MODE.ALL, ['n1']);
    useExecutionStore.getState().stopExecution();

    const s = useExecutionStore.getState();
    expect(s.isRunning).toBe(false);
    expect(s.executionId).toBeNull();
  });

  it('clearOutput resets output, error, duration, and blockStatuses', () => {
    useExecutionStore.getState().startExecution('exec_8', RUN_MODE.ALL, ['n1', 'n2']);
    useExecutionStore.getState().appendOutput('some output', 'stdout');
    useExecutionStore.getState().completeExecution(500);

    useExecutionStore.getState().clearOutput();

    const s = useExecutionStore.getState();
    expect(s.output).toHaveLength(0);
    expect(s.error).toBeNull();
    expect(s.durationMs).toBeNull();
    expect(Object.keys(s.blockStatuses)).toHaveLength(0);
  });

  it('supports FROM_HERE run mode', () => {
    useExecutionStore.getState().startExecution('exec_9', RUN_MODE.FROM_HERE, ['n2', 'n3']);

    const s = useExecutionStore.getState();
    expect(s.runMode).toBe('from-here');
    expect(Object.keys(s.blockStatuses)).toHaveLength(2);
    expect(s.blockStatuses['n2']).toBeDefined();
    expect(s.blockStatuses['n3']).toBeDefined();
  });
});
