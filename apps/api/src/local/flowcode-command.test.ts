import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/** The `flowcode` command: only the paths that start no server and build nothing. */
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const COMMAND = join(REPO, 'bin', 'flowcode.mjs');

function flowcode(...args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [COMMAND, ...args], { encoding: 'utf8', cwd: REPO });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe('the flowcode command', () => {
  it('should print how it is used, and exit with a usage error when given nothing', () => {
    const help = flowcode('--help');
    expect(help.status).toBe(0);
    expect(help.stdout).toContain('flowcode <folder>');
    expect(help.stdout).toContain('flowcode query');

    const nothing = flowcode();
    expect(nothing.status).toBe(2);
    expect(nothing.stdout).toContain('Usage:');
  });

  it('should refuse a path that is not a folder before it builds or starts anything', () => {
    const missing = flowcode(join(REPO, 'no-such-folder-here'), '--no-build');
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('Not a folder');

    const file = flowcode(join(REPO, 'package.json'), '--no-build');
    expect(file.status).toBe(1);
    expect(file.stderr).toContain('Not a folder');
  });

  it('should refuse an unknown option, a second folder and a port that is not one', () => {
    expect(flowcode('.', '--fast').stderr).toContain('Unknown option --fast');
    expect(flowcode('.', 'apps').stderr).toContain('Only one folder');
    const port = flowcode('.', '--port', 'abc', '--no-build');
    expect(port.status).toBe(1);
    expect(port.stderr).toContain('--port takes a number');
  });
});
