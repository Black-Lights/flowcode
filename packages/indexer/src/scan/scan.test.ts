import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { CodeLanguage } from '@flowcode/types';

import { scanProject } from './scan';

const options = { languageByExtension: new Map<string, CodeLanguage>([['.py', 'python']]) };

let root: string;

function write(path: string, content = ''): void {
  const absolute = join(root, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, content);
}

function scan(): string[] {
  return scanProject(root, options).map((file) => file.path);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'flowcode-scan-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('scanProject', () => {
  it('should list files of known languages with POSIX paths, sorted', () => {
    write('b.py');
    write('a.py');
    write('pkg/sub/deep.py');
    write('pkg/mod.PY');
    write('README.md');
    write('data.json');

    expect(scan()).toEqual(['a.py', 'b.py', 'pkg/mod.PY', 'pkg/sub/deep.py']);
  });

  it('should report the language and absolute path of each file', () => {
    write('pkg/mod.py');

    expect(scanProject(root, options)).toEqual([
      { path: 'pkg/mod.py', absolutePath: join(root, 'pkg', 'mod.py'), language: 'python' },
    ]);
  });

  it('should skip dependency and cache folders with no gitignore', () => {
    write('app.py');
    write('node_modules/pkg/x.py');
    write('.venv/lib/x.py');
    write('venv/lib/x.py');
    write('pkg/__pycache__/x.py');
    write('.git/hooks/x.py');
    write('lib/python3/site-packages/x.py');
    write('mypkg.egg-info/x.py');
    write('graphify-out/x.py');
    write('.flowcode/x.py');

    expect(scan()).toEqual(['app.py']);
  });

  it('should respect the root gitignore for files and folders', () => {
    write('.gitignore', 'build/\n*.gen.py\n/only_root.py\n');
    write('app.py');
    write('build/out.py');
    write('pkg/build/out.py');
    write('pkg/model.gen.py');
    write('only_root.py');
    write('pkg/only_root.py');

    expect(scan()).toEqual(['app.py', 'pkg/only_root.py']);
  });

  it('should apply a nested gitignore only below its own folder', () => {
    write('pkg/.gitignore', 'secret.py\n');
    write('pkg/secret.py');
    write('pkg/sub/secret.py');
    write('pkg/keep.py');
    write('secret.py');

    expect(scan()).toEqual(['pkg/keep.py', 'secret.py']);
  });

  it('should return nothing for a folder with no source files', () => {
    write('notes.txt');

    expect(scan()).toEqual([]);
  });
});
