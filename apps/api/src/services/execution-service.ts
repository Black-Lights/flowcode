// Execution service — manages Docker container lifecycle for pipeline execution.
//
// Responsibilities:
// 1. Create temp directory with generated Python code
// 2. Auto-install missing pip packages not in the base sandbox image
// 3. Run the Python script inside a Docker container
// 4. Stream stdout/stderr via EventEmitter
// 5. Enforce timeout + resource limits (memory, CPU)
// 6. Clean up container + temp files after completion
//
// Framework-agnostic: no Fastify objects.

import type { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import Docker from 'dockerode';
import { nanoid } from 'nanoid';

import { ExecutionError } from '@flowcode/types';

// ============================================================
//  Pre-installed packages in the sandbox image
// ============================================================

/** Packages baked into Dockerfile.sandbox — no pip install needed. */
const PREINSTALLED_PACKAGES = new Set([
  'pandas',
  'numpy',
  'scikit-learn',
  'sklearn',
  'matplotlib',
  'seaborn',
  'xgboost',
  'scipy',
  'plotly',
]);

// ============================================================
//  Configuration
// ============================================================

export interface ExecutionConfig {
  /** Docker image to use. */
  readonly image: string;
  /** Max execution time in ms. */
  readonly timeoutMs: number;
  /** Memory limit in MB. */
  readonly memoryMb: number;
  /** CPU quota as percentage (0–100). */
  readonly cpuQuota: number;
}

const DEFAULT_CONFIG: ExecutionConfig = {
  image: 'flowcode-sandbox:python3.11',
  timeoutMs: 120_000,
  memoryMb: 512,
  cpuQuota: 50,
};

// ============================================================
//  Result types
// ============================================================

export type ExecutionStatus = 'success' | 'error' | 'timeout';

export interface ExecutionResult {
  readonly executionId: string;
  readonly status: ExecutionStatus;
  readonly exitCode: number | null;
  readonly durationMs: number;
}

// ============================================================
//  Event payloads (emitted on the EventEmitter)
// ============================================================

export interface ExecutionStartEvent {
  readonly executionId: string;
}

export interface ExecutionOutputEvent {
  readonly executionId: string;
  readonly text: string;
  readonly stream: 'stdout' | 'stderr';
}

export interface ExecutionErrorEvent {
  readonly executionId: string;
  readonly message: string;
}

export interface ExecutionCompleteEvent {
  readonly executionId: string;
  readonly exitCode: number;
  readonly durationMs: number;
}

// ============================================================
//  Docker client — lazy singleton (overridable for tests)
// ============================================================

let dockerClient: Docker | null = null;

const getDocker = (): Docker => {
  if (!dockerClient) {
    dockerClient = new Docker();
  }
  return dockerClient;
};

/** Override the Docker client (for testing with mocks). */
export const setDockerClient = (client: Docker): void => {
  dockerClient = client;
};

// ============================================================
//  Active executions registry
// ============================================================

const activeContainers = new Map<string, Docker.Container>();

/** Stop a running execution by ID. Returns true if found and stopped. */
export const stopExecution = async (executionId: string): Promise<boolean> => {
  const container = activeContainers.get(executionId);
  if (!container) return false;

  try {
    await container.stop({ t: 2 });
  } catch {
    /* may already be stopped */
  }
  activeContainers.delete(executionId);
  return true;
};

// ============================================================
//  Core function
// ============================================================

/**
 * A file to mount into the sandbox's /workspace/data/ directory.
 */
export interface DataFile {
  readonly filename: string;
  readonly data: Buffer;
}

/**
 * Executes a Python pipeline inside a Docker container.
 *
 * @param code         The Python source code to execute.
 * @param requirements Array of pip package names the pipeline needs.
 * @param emitter      EventEmitter for streaming output events.
 * @param config       Optional execution configuration overrides.
 * @param dataFiles    Optional workspace data files to mount at /workspace/data/
 * @returns            ExecutionResult with status and timing.
 */
export const executePipeline = async (
  code: string,
  requirements: readonly string[],
  emitter: EventEmitter,
  config: Partial<ExecutionConfig> = {},
  dataFiles: readonly DataFile[] = [],
): Promise<ExecutionResult> => {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };
  const executionId = nanoid(10);
  const startTime = Date.now();

  // 1. Create temp directory and write the pipeline script
  const tempDir = await mkdtemp(join(tmpdir(), 'flowcode-'));
  const scriptPath = join(tempDir, 'pipeline.py');
  await writeFile(scriptPath, code, 'utf-8');

  // 1b. Write data files to a data/ subdirectory for mounting
  const dataDir = join(tempDir, 'data');
  if (dataFiles.length > 0) {
    await mkdir(dataDir, { recursive: true });
    for (const df of dataFiles) {
      await writeFile(join(dataDir, df.filename), df.data);
    }
  }

  // 2. Determine missing packages (not pre-installed in sandbox image)
  const missingPackages = requirements.filter(
    (pkg) => !PREINSTALLED_PACKAGES.has(pkg.toLowerCase()),
  );
  if (missingPackages.length > 0) {
    const reqPath = join(tempDir, 'requirements.txt');
    await writeFile(reqPath, missingPackages.join('\n'), 'utf-8');
  }

  const docker = getDocker();
  let container: Docker.Container | undefined;

  // Track timeout for cleanup — assigned inside Promise constructor
  const timeoutTracker = { handle: null as ReturnType<typeof setTimeout> | null };

  try {
    // 3. Build the command — install missing deps then run the script
    const cmd =
      missingPackages.length > 0
        ? [
            'sh',
            '-c',
            'pip install --no-cache-dir -r /workspace/requirements.txt && python /workspace/pipeline.py',
          ]
        : ['python', '/workspace/pipeline.py'];

    // 4. Create Docker container with resource limits
    // Bind mounts: workspace code (ro) + data files (ro) + output dir (rw)
    const outputDir = join(tempDir, 'output');
    await mkdir(outputDir, { recursive: true });

    const binds = [`${tempDir}:/workspace:ro`];
    if (dataFiles.length > 0) {
      binds.push(`${dataDir}:/workspace/data:ro`);
    }
    // Output directory mounted read-write so pipelines can write results
    binds.push(`${outputDir}:/workspace/output:rw`);

    container = await docker.createContainer({
      Image: fullConfig.image,
      Cmd: cmd,
      HostConfig: {
        Binds: binds,
        Memory: fullConfig.memoryMb * 1024 * 1024,
        NanoCpus: Math.floor((fullConfig.cpuQuota / 100) * 1e9),
        NetworkMode: 'none', // No network access for security
        ReadonlyRootfs: false,
        AutoRemove: false,
      },
      WorkingDir: '/workspace',
    });

    // 5. Attach to stdout/stderr before starting
    const stream = await container.attach({ stream: true, stdout: true, stderr: true });

    stream.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf-8');
      emitter.emit('output', {
        executionId,
        text,
        stream: 'stdout',
      } satisfies ExecutionOutputEvent);
    });

    // 6. Start the container and register in active map
    await container.start();
    activeContainers.set(executionId, container);
    emitter.emit('start', { executionId } satisfies ExecutionStartEvent);

    // 7. Wait for completion with timeout
    const waitResult = await Promise.race([
      container.wait() as Promise<{ StatusCode: number }>,
      new Promise<never>((_resolve, reject) => {
        timeoutTracker.handle = setTimeout(() => {
          reject(
            new ExecutionError('Execution timed out', {
              executionId,
              timeoutMs: fullConfig.timeoutMs,
            }),
          );
        }, fullConfig.timeoutMs);
      }),
    ]);

    if (timeoutTracker.handle !== null) clearTimeout(timeoutTracker.handle);

    const durationMs = Date.now() - startTime;
    const exitCode = waitResult.StatusCode;

    emitter.emit('complete', {
      executionId,
      exitCode,
      durationMs,
    } satisfies ExecutionCompleteEvent);

    return {
      executionId,
      status: exitCode === 0 ? 'success' : 'error',
      exitCode,
      durationMs,
    };
  } catch (error: unknown) {
    if (timeoutTracker.handle !== null) clearTimeout(timeoutTracker.handle);
    const durationMs = Date.now() - startTime;

    if (error instanceof ExecutionError) {
      // Timeout — try to kill the container
      emitter.emit('error', {
        executionId,
        message: error.message,
      } satisfies ExecutionErrorEvent);
      return { executionId, status: 'timeout', exitCode: null, durationMs };
    }

    const message = error instanceof Error ? error.message : 'Unknown execution error';
    emitter.emit('error', { executionId, message } satisfies ExecutionErrorEvent);
    return { executionId, status: 'error', exitCode: null, durationMs };
  } finally {
    // 8. Cleanup: unregister, stop + remove container, delete temp files
    activeContainers.delete(executionId);

    if (container) {
      try {
        await container.stop({ t: 2 }).catch(() => {
          /* may already be stopped */
        });
        await container.remove({ force: true }).catch(() => {
          /* best effort */
        });
      } catch {
        /* best effort cleanup */
      }
    }
    await rm(tempDir, { recursive: true, force: true }).catch(() => {
      /* best effort */
    });
  }
};
