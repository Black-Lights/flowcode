import { spawn as spawnPty } from 'node-pty';

/**
 * The shell behind the built-in terminal. One shell runs per server, in the project
 * folder. It belongs to the server, not to a browser tab: a page refresh or a second tab
 * attaches to the same shell and is sent what it printed so far, so an agent that is
 * working in it is not killed by a reload.
 */

/** The part of a pseudo-terminal the service uses. `node-pty` provides it; tests fake it. */
export interface PtyProcess {
  onData(listener: (data: string) => void): unknown;
  onExit(listener: (event: { exitCode: number }) => void): unknown;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
}

export interface PtyOptions {
  name: string;
  cols: number;
  rows: number;
  cwd: string;
  env: Record<string, string>;
}

export type SpawnPty = (file: string, args: string[], options: PtyOptions) => PtyProcess;

export interface ShellCommand {
  file: string;
  args: string[];
}

export interface TerminalServiceOptions {
  /** The folder the shell starts in: the project folder. */
  cwd: string;
  /** The environment of the shell: the server's own, usually. */
  env: Record<string, string | undefined>;
  /** Variables added for programs run in the terminal, such as the address of this server. */
  extraEnv?: Record<string, string>;
  /** The shell to run. Chosen from the platform when omitted. */
  shell?: ShellCommand;
  /** Starts the pseudo-terminal. Replaced in tests. */
  spawn?: SpawnPty;
  /** How many characters of output are kept for a tab that attaches later. */
  scrollbackChars?: number;
}

/** A browser tab, or anything else, that shows the terminal. */
export interface TerminalClient {
  onOutput(data: string): void;
  onExit(code: number): void;
}

export interface TerminalService {
  readonly cwd: string;
  /** The program the shell is, for display. */
  readonly shell: string;
  /**
   * Shows the terminal to a client: starts the shell when none runs, sends what it
   * printed so far, then everything it prints.
   * @returns A function that stops sending to this client. The shell keeps running.
   */
  attach(client: TerminalClient): () => void;
  /** Sends typed keys to the shell, starting one when the last has ended. */
  write(data: string): void;
  /** Tells the shell the size of the terminal in character cells. */
  resize(cols: number, rows: number): void;
  /** Ends the shell and forgets its output. Called when the server stops. */
  dispose(): void;
}

const DEFAULT_SCROLLBACK_CHARS = 200_000;
const DEFAULT_SIZE = { cols: 100, rows: 30 } as const;

/**
 * The shell a platform's users expect: PowerShell on Windows, the login shell elsewhere.
 * @param platform - `process.platform`.
 * @param env - The environment, for `SHELL` and `ComSpec`.
 */
export function defaultShell(
  platform: string,
  env: Record<string, string | undefined>,
): ShellCommand {
  if (platform === 'win32') return { file: 'powershell.exe', args: ['-NoLogo'] };
  return { file: env['SHELL'] ?? '/bin/bash', args: [] };
}

/**
 * Creates the terminal service. No shell is started until a client attaches.
 * @param options - Where the shell runs and with which environment.
 */
export function createTerminalService(options: TerminalServiceOptions): TerminalService {
  const spawn: SpawnPty =
    options.spawn ?? ((file, args, ptyOptions) => spawnPty(file, args, ptyOptions));
  const shell = options.shell ?? defaultShell(process.platform, options.env);
  const limit = options.scrollbackChars ?? DEFAULT_SCROLLBACK_CHARS;

  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries({ ...options.env, ...options.extraEnv })) {
    if (value !== undefined) env[name] = value;
  }

  const clients = new Set<TerminalClient>();
  let pty: PtyProcess | null = null;
  let size: { cols: number; rows: number } = { ...DEFAULT_SIZE };
  let scrollback: string[] = [];
  let kept = 0;

  const remember = (data: string): void => {
    scrollback.push(data);
    kept += data.length;
    while (kept > limit && scrollback.length > 1) kept -= scrollback.shift()?.length ?? 0;
  };

  const start = (): PtyProcess => {
    const started = spawn(shell.file, shell.args, {
      name: 'xterm-256color',
      cols: size.cols,
      rows: size.rows,
      cwd: options.cwd,
      env,
    });
    pty = started;
    started.onData((data) => {
      remember(data);
      for (const client of clients) client.onOutput(data);
    });
    started.onExit(({ exitCode }) => {
      // A later shell may already have taken this one's place.
      if (pty === started) pty = null;
      for (const client of clients) client.onExit(exitCode);
    });
    return started;
  };

  return {
    cwd: options.cwd,
    shell: shell.file,

    attach(client: TerminalClient): () => void {
      clients.add(client);
      if (!pty) start();
      else if (scrollback.length > 0) client.onOutput(scrollback.join(''));
      return () => {
        clients.delete(client);
      };
    },

    write(data: string): void {
      (pty ?? start()).write(data);
    },

    resize(cols: number, rows: number): void {
      size = { cols, rows };
      try {
        pty?.resize(cols, rows);
      } catch {
        // The shell ended between the check and the call.
      }
    },

    dispose(): void {
      clients.clear();
      const running = pty;
      pty = null;
      scrollback = [];
      kept = 0;
      try {
        running?.kill();
      } catch {
        // Already gone.
      }
    },
  };
}
