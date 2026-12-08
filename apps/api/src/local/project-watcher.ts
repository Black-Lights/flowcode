import { relative, sep } from 'node:path';

import { watch } from 'chokidar';

import { isIgnoredFolderName } from '@flowcode/indexer';

/**
 * Watches a project folder and reports the files that changed. Editors, the built-in
 * terminal and coding agents all change files the same way, so this is the one place the
 * server learns that the code is no longer what it indexed.
 */

export interface ProjectWatcherOptions {
  /** Absolute path of the project folder. */
  root: string;
  /**
   * Called with the paths that changed since the last call, as POSIX paths relative to
   * the root, and the time the first of them was seen (`performance.now()`).
   */
  onChange: (paths: string[], firstSeenAt: number) => void;
  /**
   * How long to wait after the last event before reporting. A save is often several
   * events, and an agent writes many files in a row.
   */
  debounceMs?: number;
}

export interface ProjectWatcher {
  /** Resolves once the first scan of the folder is done and changes are being seen. */
  ready: Promise<void>;
  /** Stops watching. */
  close(): Promise<void>;
}

const DEFAULT_DEBOUNCE_MS = 120;

/**
 * Starts watching a project folder. Dependency and cache folders are not watched at all;
 * what a `.gitignore` excludes is watched and then left out by the indexer, which knows
 * the rules.
 * @param options - The folder and what to do with changes.
 */
export function createProjectWatcher(options: ProjectWatcherOptions): ProjectWatcher {
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const toRelative = (path: string): string => relative(options.root, path).split(sep).join('/');

  const watcher = watch(options.root, {
    ignoreInitial: true,
    ignored: (path) =>
      toRelative(path)
        .split('/')
        .some((part) => isIgnoredFolderName(part)),
  });

  const pending = new Set<string>();
  let firstSeenAt = 0;
  let timer: NodeJS.Timeout | null = null;
  const flush = (): void => {
    timer = null;
    const paths = [...pending].sort();
    pending.clear();
    if (paths.length > 0) options.onChange(paths, firstSeenAt);
  };
  const note = (path: string): void => {
    const changed = toRelative(path);
    if (changed === '' || changed.startsWith('..')) return;
    if (pending.size === 0) firstSeenAt = performance.now();
    pending.add(changed);
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, debounceMs);
  };

  watcher.on('add', note).on('change', note).on('unlink', note).on('unlinkDir', note);

  return {
    ready: new Promise((resolve) => {
      watcher.once('ready', () => {
        resolve();
      });
    }),
    async close(): Promise<void> {
      if (timer) clearTimeout(timer);
      pending.clear();
      await watcher.close();
    },
  };
}
