import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LayoutSidecarSchema } from '@flowcode/types';

import { createTempProject } from '../test-utils/temp-project';
import type { TempProject } from '../test-utils/temp-project';

import { createLayoutService } from './layout-service';

describe('createLayoutService', () => {
  let project: TempProject;
  let sidecar: string;

  beforeEach(() => {
    project = createTempProject({});
    sidecar = join(project.root, '.flowcode', 'layout.json');
  });

  afterEach(() => {
    project.remove();
  });

  it('should return nothing and write nothing for a project with no sidecar', () => {
    const layout = createLayoutService({ root: project.root });

    expect(layout.path).toBe(sidecar);
    expect(layout.getPositions(['dir:src'])).toEqual({});
    expect(layout.clearPositions(['dir:src'])).toBe(0);
    expect(layout.setPositions({})).toBe(0);
    expect(existsSync(sidecar)).toBe(false);
  });

  it('should store positions in .flowcode/layout.json keyed by node ID', () => {
    const layout = createLayoutService({ root: project.root });

    expect(layout.setPositions({ 'py:b.py': { x: 10, y: 20 }, 'py:a.py': { x: -5, y: 0 } })).toBe(
      2,
    );

    expect(JSON.parse(readFileSync(sidecar, 'utf8'))).toEqual({
      version: '1.0',
      positions: { 'py:a.py': { x: -5, y: 0 }, 'py:b.py': { x: 10, y: 20 } },
    });
    expect(layout.getPositions(['py:a.py', 'py:missing.py'])).toEqual({
      'py:a.py': { x: -5, y: 0 },
    });
  });

  it('should write keys in sorted order so the file diffs cleanly', () => {
    const layout = createLayoutService({ root: project.root });
    layout.setPositions({ 'py:z.py': { x: 1, y: 1 } });
    layout.setPositions({ 'dir:a': { x: 2, y: 2 } });

    const text = readFileSync(sidecar, 'utf8');
    expect(text.indexOf('dir:a')).toBeLessThan(text.indexOf('py:z.py'));
    expect(text.endsWith('}\n')).toBe(true);
    expect(existsSync(`${sidecar}.tmp`)).toBe(false);
  });

  it('should replace the position of a node that is saved again and keep the others', () => {
    const layout = createLayoutService({ root: project.root });
    layout.setPositions({ 'py:a.py': { x: 1, y: 1 }, 'py:b.py': { x: 2, y: 2 } });
    layout.setPositions({ 'py:a.py': { x: 9, y: 9 } });

    expect(layout.getPositions(['py:a.py', 'py:b.py'])).toEqual({
      'py:a.py': { x: 9, y: 9 },
      'py:b.py': { x: 2, y: 2 },
    });
  });

  it('should round positions to a tenth of a unit', () => {
    const layout = createLayoutService({ root: project.root });
    layout.setPositions({ 'py:a.py': { x: 10.26, y: -3.333333 } });

    expect(layout.getPositions(['py:a.py'])).toEqual({ 'py:a.py': { x: 10.3, y: -3.3 } });
  });

  it('should forget only the positions asked for', () => {
    const layout = createLayoutService({ root: project.root });
    layout.setPositions({ 'py:a.py': { x: 1, y: 1 }, 'py:b.py': { x: 2, y: 2 } });

    expect(layout.clearPositions(['py:a.py', 'py:never.py'])).toBe(1);
    expect(layout.getPositions(['py:a.py', 'py:b.py'])).toEqual({ 'py:b.py': { x: 2, y: 2 } });
  });

  it('should give positions the new IDs of nodes that moved', () => {
    const layout = createLayoutService({ root: project.root });
    layout.setPositions({
      'py:old/a.py': { x: 1, y: 1 },
      'py:old/a.py::A': { x: 2, y: 2 },
      'py:old/a.py::A#prefix:on': { x: 3, y: 3 },
      'py:old/a.py::A#prefix:on|py:old/a.py::A.on_key': { x: 4, y: 4 },
      'py:keep.py': { x: 5, y: 5 },
    });

    const renamed = layout.rekey([
      { from: 'py:old/a.py', to: 'py:new/a.py' },
      { from: 'py:old/a.py::A', to: 'py:new/a.py::A' },
      { from: 'py:old/a.py::A.on_key', to: 'py:new/a.py::A.on_key' },
    ]);

    expect(renamed).toBe(4);
    expect(LayoutSidecarSchema.parse(JSON.parse(readFileSync(sidecar, 'utf8'))).positions).toEqual({
      'py:keep.py': { x: 5, y: 5 },
      'py:new/a.py': { x: 1, y: 1 },
      'py:new/a.py::A': { x: 2, y: 2 },
      'py:new/a.py::A#prefix:on': { x: 3, y: 3 },
      'py:new/a.py::A#prefix:on|py:new/a.py::A.on_key': { x: 4, y: 4 },
    });
    expect(layout.rekey([])).toBe(0);
    expect(layout.rekey([{ from: 'py:nowhere.py', to: 'py:else.py' }])).toBe(0);
  });

  it('should be read by a second service: the file is the store', () => {
    createLayoutService({ root: project.root }).setPositions({ 'py:a.py': { x: 4, y: 5 } });

    const other = createLayoutService({ root: project.root });
    expect(other.getPositions(['py:a.py'])).toEqual({ 'py:a.py': { x: 4, y: 5 } });
  });

  it('should pick up a sidecar that changed on disk', () => {
    const layout = createLayoutService({ root: project.root });
    layout.setPositions({ 'py:a.py': { x: 1, y: 1 } });

    writeFileSync(
      sidecar,
      JSON.stringify({ version: '1.0', positions: { 'py:a.py': { x: 700, y: 800 } } }),
      'utf8',
    );

    expect(layout.getPositions(['py:a.py'])).toEqual({ 'py:a.py': { x: 700, y: 800 } });
  });

  it('should ignore a sidecar it cannot read and keep it aside on the next save', () => {
    project.write('.flowcode/layout.json', '{ not json');
    const warn = vi.fn();
    const layout = createLayoutService({ root: project.root, warn });

    expect(layout.getPositions(['py:a.py'])).toEqual({});
    expect(warn).toHaveBeenCalledTimes(1);

    layout.setPositions({ 'py:a.py': { x: 1, y: 2 } });
    expect(readFileSync(`${sidecar}.invalid`, 'utf8')).toBe('{ not json');
    expect(layout.getPositions(['py:a.py'])).toEqual({ 'py:a.py': { x: 1, y: 2 } });
  });

  it('should ignore a sidecar of another version', () => {
    project.write('.flowcode/layout.json', JSON.stringify({ version: '9.0', positions: {} }));
    const warn = vi.fn();
    const layout = createLayoutService({ root: project.root, warn });

    expect(layout.getPositions(['py:a.py'])).toEqual({});
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
