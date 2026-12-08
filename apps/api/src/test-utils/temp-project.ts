import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A small Python project: a package with two modules and a script that uses it. */
export const SMALL_PROJECT: Record<string, string> = {
  'shop/__init__.py': '',
  'shop/models.py': ['class Item:', '    def label(self):', '        return "item"', ''].join('\n'),
  'shop/cart.py': [
    'from shop.models import Item',
    '',
    'class Cart:',
    '    def add(self, thing):',
    '        return thing.label()',
    '',
    'def make_item():',
    '    return Item()',
    '',
  ].join('\n'),
  'main.py': ['from shop.cart import make_item', '', 'make_item()', 'print("done")', ''].join('\n'),
};

export interface TempProject {
  /** Absolute path of the project folder. */
  root: string;
  /** Writes or replaces a file, given by POSIX path relative to the root. */
  write(path: string, text: string): void;
  /** Deletes the folder. */
  remove(): void;
}

/**
 * Creates a project folder in the system temp directory, so tests that write the layout
 * sidecar never touch the repository.
 * @param files - File content by POSIX path relative to the project root.
 * @returns The folder and helpers to change and delete it.
 */
export function createTempProject(files: Record<string, string> = SMALL_PROJECT): TempProject {
  const root = mkdtempSync(join(tmpdir(), 'flowcode-local-'));
  const write = (path: string, text: string): void => {
    const target = join(root, ...path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text, 'utf8');
  };
  for (const [path, text] of Object.entries(files)) write(path, text);
  return {
    root,
    write,
    remove: () => {
      rmSync(root, { recursive: true, force: true });
    },
  };
}
