import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTempProject } from '../test-utils/temp-project';
import type { TempProject } from '../test-utils/temp-project';

import { createProjectWatcher } from './project-watcher';
import type { ProjectWatcher } from './project-watcher';

describe('createProjectWatcher', () => {
  let project: TempProject;
  let watcher: ProjectWatcher;
  let batches: string[][];
  let waiting: (() => void) | null;

  /** Resolves when the watcher next reports, or fails the test after three seconds. */
  const nextBatch = (): Promise<string[]> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('The watcher reported nothing'));
      }, 3000);
      waiting = () => {
        clearTimeout(timer);
        resolve(batches.at(-1) ?? []);
      };
    });

  beforeEach(async () => {
    project = createTempProject();
    batches = [];
    waiting = null;
    watcher = createProjectWatcher({
      root: project.root,
      debounceMs: 60,
      onChange: (paths) => {
        batches.push(paths);
        waiting?.();
        waiting = null;
      },
    });
    await watcher.ready;
  });

  afterEach(async () => {
    await watcher.close();
    project.remove();
  });

  it('should report a changed file once, by its path in the project', async () => {
    const reported = nextBatch();
    project.write('shop/cart.py', 'def changed():\n    pass\n');

    expect(await reported).toEqual(['shop/cart.py']);
    expect(batches).toHaveLength(1);
  });

  it('should report files written close together as one batch', async () => {
    const reported = nextBatch();
    project.write('a.py', 'A = 1\n');
    project.write('web/b.ts', 'export const b = 1;\n');
    project.write('a.py', 'A = 2\n');

    expect(await reported).toEqual(['a.py', 'web/b.ts']);
  });

  it('should report a deleted file and both names of a renamed one', async () => {
    const reported = nextBatch();
    rmSync(join(project.root, 'main.py'));
    expect(await reported).toEqual(['main.py']);

    // The two events of a rename can arrive far enough apart to be two batches.
    renameSync(join(project.root, 'shop', 'cart.py'), join(project.root, 'shop', 'basket.py'));
    await vi.waitFor(() => {
      expect(batches.slice(1).flat().sort()).toEqual(['shop/basket.py', 'shop/cart.py']);
    });
  });

  it('should stay out of dependency and cache folders', async () => {
    mkdirSync(join(project.root, 'node_modules', 'pkg'), { recursive: true });
    const reported = nextBatch();
    project.write('node_modules/pkg/index.js', 'module.exports = 1;\n');
    project.write('.flowcode/layout.json', '{}\n');
    project.write('real.py', 'X = 1\n');

    expect(await reported).toEqual(['real.py']);
  });
});
