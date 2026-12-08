import { describe, expect, it } from 'vitest';

import { nodePath } from './code-api';
import { formatCodeHash, parseCodeHash } from './code-hash';

describe('code hash', () => {
  it('should round-trip a node ID with slashes, colons, dots and a tilde', () => {
    for (const id of [
      'project:.',
      'dir:libs/code',
      'py:libs/code/app.py::DeepAgentsApp.compose',
      'py:a.py::f~2',
      'py:dir with space/ünï.py::x',
    ]) {
      expect(parseCodeHash(formatCodeHash(id))).toEqual({
        levelId: id,
        selectId: null,
        view: null,
      });
    }
  });

  it('should round-trip a level with a selected block', () => {
    const hash = formatCodeHash('py:src/app.py', 'py:src/app.py::main');

    expect(hash).toBe('#/code/py%3Asrc%2Fapp.py?select=py%3Asrc%2Fapp.py%3A%3Amain');
    expect(parseCodeHash(hash)).toEqual({
      levelId: 'py:src/app.py',
      selectId: 'py:src/app.py::main',
      view: null,
    });
  });

  it('should round-trip a view and the ID of a group', () => {
    const group = 'py:src/app.py::App#prefix:on_key';

    expect(formatCodeHash('py:src/app.py::App', null, 'groups')).toBe(
      '#/code/py%3Asrc%2Fapp.py%3A%3AApp?view=groups',
    );
    expect(parseCodeHash(formatCodeHash(group, `${group}x`, 'list'))).toEqual({
      levelId: group,
      selectId: `${group}x`,
      view: 'list',
    });
    // A view this version does not know is ignored, not an error.
    expect(parseCodeHash('#/code/project%3A.?view=tree')).toEqual({
      levelId: 'project:.',
      selectId: null,
      view: null,
    });
  });

  it('should keep the ID in one path segment', () => {
    expect(formatCodeHash('py:src/app.py::main')).toBe('#/code/py%3Asrc%2Fapp.py%3A%3Amain');
    expect(nodePath('graph', 'py:src/app.py::main')).toBe(
      '/api/v1/graph/py%3Asrc%2Fapp.py%3A%3Amain',
    );
  });

  it('should accept a hash without the leading # and an empty selection', () => {
    expect(parseCodeHash('/code/project%3A.')).toEqual({
      levelId: 'project:.',
      selectId: null,
      view: null,
    });
    expect(parseCodeHash('#/code/project%3A.?select=')).toEqual({
      levelId: 'project:.',
      selectId: null,
      view: null,
    });
  });

  it('should return null for a hash that names no level', () => {
    expect(parseCodeHash('')).toBeNull();
    expect(parseCodeHash('#')).toBeNull();
    expect(parseCodeHash('#/code/')).toBeNull();
    expect(parseCodeHash('#/settings')).toBeNull();
    expect(parseCodeHash('#/code/%E0%A4%A')).toBeNull();
    expect(parseCodeHash('#/code/project%3A.?select=%E0%A4%A')).toBeNull();
  });
});
