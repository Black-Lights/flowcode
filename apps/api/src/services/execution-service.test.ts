// apps/api/src/services/execution-service.test.ts

import { EventEmitter } from 'node:events';

import type Docker from 'dockerode';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { setDockerClient, executePipeline } from './execution-service';

// ============================================================
//  Docker mock factory
// ============================================================

interface MockContainer {
  attach: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  wait: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
}

const createMockContainer = (overrides: Partial<MockContainer> = {}): MockContainer => {
  const mockStream = new EventEmitter();

  return {
    attach: vi.fn().mockResolvedValue(mockStream),
    start: vi.fn().mockResolvedValue(undefined),
    wait: vi.fn().mockResolvedValue({ StatusCode: 0 }),
    stop: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
};

const createMockDocker = (container: MockContainer) => ({
  createContainer: vi.fn().mockResolvedValue(container),
});

// ============================================================
//  Helpers
// ============================================================

const SIMPLE_CODE = 'print("hello world")';

const collectEvents = (emitter: EventEmitter) => {
  const events: Array<{ type: string; data: unknown }> = [];
  emitter.on('start', (data: unknown) => events.push({ type: 'start', data }));
  emitter.on('output', (data: unknown) => events.push({ type: 'output', data }));
  emitter.on('error', (data: unknown) => events.push({ type: 'error', data }));
  emitter.on('complete', (data: unknown) => events.push({ type: 'complete', data }));
  return events;
};

// ============================================================
//  Tests
// ============================================================

describe('executePipeline', () => {
  let mockContainer: MockContainer;

  beforeEach(() => {
    mockContainer = createMockContainer();
    const mockDocker = createMockDocker(mockContainer);
    setDockerClient(mockDocker as unknown as Docker);
  });

  it('should create a container and return success on exit code 0', async () => {
    const emitter = new EventEmitter();
    const events = collectEvents(emitter);

    const result = await executePipeline(SIMPLE_CODE, [], emitter);

    expect(result.status).toBe('success');
    expect(result.exitCode).toBe(0);
    expect(result.executionId).toHaveLength(10);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(events.some((e) => e.type === 'start')).toBe(true);
    expect(events.some((e) => e.type === 'complete')).toBe(true);
  });

  it('should return error status when container exits with non-zero code', async () => {
    mockContainer.wait = vi.fn().mockResolvedValue({ StatusCode: 1 });
    const emitter = new EventEmitter();

    const result = await executePipeline(SIMPLE_CODE, [], emitter);

    expect(result.status).toBe('error');
    expect(result.exitCode).toBe(1);
  });

  it('should emit start event with executionId', async () => {
    const emitter = new EventEmitter();
    const events = collectEvents(emitter);

    const result = await executePipeline(SIMPLE_CODE, [], emitter);

    const startEvent = events.find((e) => e.type === 'start');
    expect(startEvent).toBeDefined();
    expect((startEvent?.data as { executionId: string }).executionId).toBe(result.executionId);
  });

  it('should emit complete event with exit code and duration', async () => {
    const emitter = new EventEmitter();
    const events = collectEvents(emitter);

    const result = await executePipeline(SIMPLE_CODE, [], emitter);

    const completeEvent = events.find((e) => e.type === 'complete');
    expect(completeEvent).toBeDefined();
    const data = completeEvent?.data as { exitCode: number; durationMs: number };
    expect(data.exitCode).toBe(0);
    expect(data.durationMs).toBeGreaterThanOrEqual(0);
    expect(result.durationMs).toBe(data.durationMs);
  });

  it('should mount temp directory read-only into container', async () => {
    const emitter = new EventEmitter();
    const mockDocker = { createContainer: vi.fn().mockResolvedValue(mockContainer) };
    setDockerClient(mockDocker as unknown as Docker);

    await executePipeline(SIMPLE_CODE, [], emitter);

    expect(mockDocker.createContainer).toHaveBeenCalledTimes(1);
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- test mock
    const containerOpts = mockDocker.createContainer.mock.calls[0]![0] as {
      HostConfig: { Binds: string[] };
    };
    expect(containerOpts.HostConfig.Binds[0]).toMatch(/:\/workspace:ro$/);
  });

  it('should use pip install command when requirements contain non-preinstalled packages', async () => {
    const emitter = new EventEmitter();
    const mockDocker = { createContainer: vi.fn().mockResolvedValue(mockContainer) };
    setDockerClient(mockDocker as unknown as Docker);

    await executePipeline(SIMPLE_CODE, ['requests', 'flask'], emitter);

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- test mock
    const containerOpts = mockDocker.createContainer.mock.calls[0]![0] as { Cmd: string[] };
    expect(containerOpts.Cmd).toContain('sh');
    expect(containerOpts.Cmd[2]).toContain('pip install');
  });

  it('should skip pip install for preinstalled packages', async () => {
    const emitter = new EventEmitter();
    const mockDocker = { createContainer: vi.fn().mockResolvedValue(mockContainer) };
    setDockerClient(mockDocker as unknown as Docker);

    await executePipeline(SIMPLE_CODE, ['pandas', 'numpy'], emitter);

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- test mock
    const containerOpts = mockDocker.createContainer.mock.calls[0]![0] as { Cmd: string[] };
    expect(containerOpts.Cmd).toEqual(['python', '/workspace/pipeline.py']);
  });

  it('should disable network access for security', async () => {
    const emitter = new EventEmitter();
    const mockDocker = { createContainer: vi.fn().mockResolvedValue(mockContainer) };
    setDockerClient(mockDocker as unknown as Docker);

    await executePipeline(SIMPLE_CODE, [], emitter);

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- test mock
    const containerOpts = mockDocker.createContainer.mock.calls[0]![0] as {
      HostConfig: { NetworkMode: string };
    };
    expect(containerOpts.HostConfig.NetworkMode).toBe('none');
  });

  it('should apply custom config overrides', async () => {
    const emitter = new EventEmitter();
    const mockDocker = { createContainer: vi.fn().mockResolvedValue(mockContainer) };
    setDockerClient(mockDocker as unknown as Docker);

    await executePipeline(SIMPLE_CODE, [], emitter, {
      image: 'custom-image:latest',
      memoryMb: 1024,
      cpuQuota: 80,
    });

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- test mock
    const containerOpts = mockDocker.createContainer.mock.calls[0]![0] as {
      Image: string;
      HostConfig: { Memory: number; NanoCpus: number };
    };
    expect(containerOpts.Image).toBe('custom-image:latest');
    expect(containerOpts.HostConfig.Memory).toBe(1024 * 1024 * 1024);
    expect(containerOpts.HostConfig.NanoCpus).toBe(Math.floor(0.8 * 1e9));
  });

  it('should emit error event and return error status when container.start fails', async () => {
    mockContainer.start = vi.fn().mockRejectedValue(new Error('Docker daemon not running'));
    const emitter = new EventEmitter();
    const events = collectEvents(emitter);

    const result = await executePipeline(SIMPLE_CODE, [], emitter);

    expect(result.status).toBe('error');
    expect(result.exitCode).toBeNull();
    expect(events.some((e) => e.type === 'error')).toBe(true);
    const errorEvent = events.find((e) => e.type === 'error');
    expect((errorEvent?.data as { message: string }).message).toBe('Docker daemon not running');
  });

  it('should cleanup container on success', async () => {
    const emitter = new EventEmitter();

    await executePipeline(SIMPLE_CODE, [], emitter);

    expect(mockContainer.stop).toHaveBeenCalled();
    expect(mockContainer.remove).toHaveBeenCalledWith({ force: true });
  });

  it('should cleanup container on error', async () => {
    mockContainer.start = vi.fn().mockRejectedValue(new Error('fail'));
    const emitter = new EventEmitter();
    // Prevent EventEmitter from throwing on unhandled 'error' event
    emitter.on('error', () => {
      /* swallow for test */
    });

    await executePipeline(SIMPLE_CODE, [], emitter);

    // Container was created before start failed, so cleanup runs
    expect(mockContainer.remove).toHaveBeenCalledWith({ force: true });
  });
});
