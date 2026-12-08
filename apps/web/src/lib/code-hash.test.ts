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
      expect(parseCodeHash(formatCodeHash(id))).toBe(id);
    }
  });

  it('should keep the ID in one path segment', () => {
    expect(formatCodeHash('py:src/app.py::main')).toBe('#/code/py%3Asrc%2Fapp.py%3A%3Amain');
    expect(nodePath('graph', 'py:src/app.py::main')).toBe(
      '/api/v1/graph/py%3Asrc%2Fapp.py%3A%3Amain',
    );
  });

  it('should accept a hash without the leading #', () => {
    expect(parseCodeHash('/code/project%3A.')).toBe('project:.');
  });

  it('should return null for a hash that names no level', () => {
    expect(parseCodeHash('')).toBeNull();
    expect(parseCodeHash('#')).toBeNull();
    expect(parseCodeHash('#/code/')).toBeNull();
    expect(parseCodeHash('#/settings')).toBeNull();
    expect(parseCodeHash('#/code/%E0%A4%A')).toBeNull();
  });
});
