import { describe, expect, it, vi } from 'vitest';

import { createTerminalService, defaultShell } from './terminal-service';
import type { PtyOptions, PtyProcess, TerminalClient } from './terminal-service';

/** A pseudo-terminal the test drives: it records what it is sent and prints on demand. */
class FakePty implements PtyProcess {
  written: string[] = [];
  sizes: [number, number][] = [];
  killed = false;
  private data: ((data: string) => void)[] = [];
  private exit: ((event: { exitCode: number }) => void)[] = [];
  onData(listener: (data: string) => void): void {
    this.data.push(listener);
  }
  onExit(listener: (event: { exitCode: number }) => void): void {
    this.exit.push(listener);
  }
  write(data: string): void {
    this.written.push(data);
  }
  resize(cols: number, rows: number): void {
    this.sizes.push([cols, rows]);
  }
  kill(): void {
    this.killed = true;
  }
  print(data: string): void {
    for (const listener of this.data) listener(data);
  }
  end(exitCode: number): void {
    for (const listener of this.exit) listener({ exitCode });
  }
}

function setup(scrollbackChars?: number) {
  const ptys: FakePty[] = [];
  const spawned: { file: string; args: string[]; options: PtyOptions }[] = [];
  const service = createTerminalService({
    cwd: '/work/project',
    env: { PATH: '/bin', EMPTY: undefined },
    extraEnv: { FLOWCODE_API_URL: 'http://127.0.0.1:3001/api/v1' },
    shell: { file: 'test-shell', args: ['-x'] },
    ...(scrollbackChars === undefined ? {} : { scrollbackChars }),
    spawn: (file, args, options) => {
      const pty = new FakePty();
      ptys.push(pty);
      spawned.push({ file, args, options });
      return pty;
    },
  });
  const client = (): TerminalClient & { output: string[]; exits: number[] } => {
    const output: string[] = [];
    const exits: number[] = [];
    return {
      output,
      exits,
      onOutput: (data) => output.push(data),
      onExit: (code) => exits.push(code),
    };
  };
  return { service, ptys, spawned, client };
}

describe('createTerminalService', () => {
  it('should start no shell until someone looks at the terminal', () => {
    const { service, spawned, client } = setup();
    expect(spawned).toHaveLength(0);

    service.attach(client());

    expect(spawned).toEqual([
      {
        file: 'test-shell',
        args: ['-x'],
        options: {
          name: 'xterm-256color',
          cols: 100,
          rows: 30,
          cwd: '/work/project',
          env: { PATH: '/bin', FLOWCODE_API_URL: 'http://127.0.0.1:3001/api/v1' },
        },
      },
    ]);
  });

  it('should pass keys to the shell and its output to every client', () => {
    const { service, ptys, client } = setup();
    const first = client();
    const second = client();
    service.attach(first);
    service.attach(second);

    service.write('ls\r');
    ptys[0]?.print('a.py\r\n');

    expect(ptys).toHaveLength(1);
    expect(ptys[0]?.written).toEqual(['ls\r']);
    expect(first.output).toEqual(['a.py\r\n']);
    expect(second.output).toEqual(['a.py\r\n']);
  });

  it('should keep the shell when a tab leaves and replay its output to the next one', () => {
    const { service, ptys, client } = setup();
    const first = client();
    const detach = service.attach(first);
    ptys[0]?.print('one ');
    detach();
    ptys[0]?.print('two');

    const second = client();
    service.attach(second);

    expect(ptys).toHaveLength(1);
    expect(ptys[0]?.killed).toBe(false);
    expect(first.output).toEqual(['one ']);
    expect(second.output).toEqual(['one two']);
  });

  it('should keep only the newest output for a later tab', () => {
    const { service, ptys, client } = setup(10);
    service.attach(client());
    ptys[0]?.print('aaaaaa');
    ptys[0]?.print('bbbbbb');
    ptys[0]?.print('cccccc');

    const late = client();
    service.attach(late);

    expect(late.output).toEqual(['cccccc']);
  });

  it('should tell clients when the shell ends and start a new one on the next key', () => {
    const { service, ptys, client } = setup();
    const tab = client();
    service.attach(tab);

    ptys[0]?.end(3);
    expect(tab.exits).toEqual([3]);

    service.write('\r');
    expect(ptys).toHaveLength(2);
    expect(ptys[1]?.written).toEqual(['\r']);
    ptys[1]?.print('new shell');
    expect(tab.output).toEqual(['new shell']);
  });

  it('should resize the shell and start the next one at that size', () => {
    const { service, ptys, spawned, client } = setup();
    service.resize(120, 40);
    service.attach(client());
    service.resize(80, 24);

    expect(spawned[0]?.options).toMatchObject({ cols: 120, rows: 40 });
    expect(ptys[0]?.sizes).toEqual([[80, 24]]);
  });

  it('should end the shell when the server stops', () => {
    const { service, ptys, client } = setup();
    const tab = client();
    service.attach(tab);

    service.dispose();
    ptys[0]?.print('late');

    expect(ptys[0]?.killed).toBe(true);
    expect(tab.output).toEqual([]);
  });

  it('should run a real program in a real pseudo-terminal', async () => {
    const service = createTerminalService({
      cwd: process.cwd(),
      env: process.env,
      shell: { file: process.execPath, args: ['-e', 'console.log("pty " + (6 * 7))'] },
    });
    const output: string[] = [];
    const exited = new Promise<number>((resolve) => {
      service.attach({ onOutput: (data) => output.push(data), onExit: resolve });
    });

    try {
      expect(await exited).toBe(0);
      await vi.waitFor(() => {
        expect(output.join('')).toContain('pty 42');
      });
    } finally {
      service.dispose();
    }
  }, 15000);
});

describe('defaultShell', () => {
  it('should pick PowerShell on Windows and the login shell elsewhere', () => {
    expect(defaultShell('win32', {})).toEqual({ file: 'powershell.exe', args: ['-NoLogo'] });
    expect(defaultShell('linux', { SHELL: '/bin/zsh' })).toEqual({ file: '/bin/zsh', args: [] });
    expect(defaultShell('darwin', {})).toEqual({ file: '/bin/bash', args: [] });
  });
});
