import { createCodeEdgeId, createFileNodeId } from '@flowcode/types';
import type { CodeEdge, CodeLanguage, EdgeConfidence, ExternalImport } from '@flowcode/types';

import { LINK_KIND } from '../language';
import type { FileFacts, LinkKind } from '../language';

/**
 * Turns the addresses an HTML file writes into edges to files of the project.
 *
 * - An address with a scheme (`https:`, `mailto:`, `data:`) or a host (`//cdn...`) leaves
 *   the project. A script or stylesheet loaded that way is listed with the imports that
 *   left the project; a link to another site is not an import and is left out.
 * - `#part` alone points inside the page. The query and the fragment of any other address
 *   are dropped.
 * - A relative address is read from the folder of the page.
 * - An address that starts with `/` is read from the site's root, which the files do not
 *   name. The folder of the page is tried first (a page at the root of its site is the
 *   usual case, and then the edge is exact), then each folder above it up to the project
 *   folder (a guess).
 * - A folder means its `index.html`. A script written as `app.js` whose source is
 *   `app.ts` leads to the source. A page linked without its extension is tried with it.
 * - The file must be of the kind the tag asks for: a script for `<script>`, a stylesheet
 *   for `<link rel="stylesheet">`, a page for a link.
 */

export interface ResolvedLinks {
  /** Edges from the HTML file, sorted by ID. */
  edges: CodeEdge[];
  /** Scripts and stylesheets loaded from outside the project, sorted by line. */
  externalImports: ExternalImport[];
}

/** The languages a link of each kind may lead to. */
const TARGET_LANGUAGES: Record<LinkKind, readonly CodeLanguage[]> = {
  [LINK_KIND.SCRIPT]: ['javascript', 'typescript'],
  [LINK_KIND.STYLE]: ['css'],
  [LINK_KIND.PAGE]: ['html'],
};

/** A script written with a build's extension, to the extensions its source can have. */
const SOURCE_OF_OUTPUT: Readonly<Record<string, readonly string[]>> = {
  '.js': ['.ts', '.tsx', '.jsx'],
  '.mjs': ['.mts'],
  '.cjs': ['.cts'],
};

const INDEX_PAGES = ['index.html', 'index.htm'] as const;
const PAGE_EXTENSIONS = ['.html', '.htm'] as const;

/**
 * @param file - The facts of an HTML file.
 * @param languages - Every indexed file's language by path.
 */
export function resolveLinks(
  file: FileFacts,
  languages: ReadonlyMap<string, CodeLanguage>,
): ResolvedLinks {
  const source = createFileNodeId(file.language, file.path);
  const edges = new Map<string, CodeEdge & { seen: Set<number> }>();
  const external = new Map<string, ExternalImport>();

  for (const link of file.links ?? []) {
    const address = parseAddress(link.target);
    if (address.type === 'inside') continue;
    if (address.type === 'outside') {
      if (link.kind !== LINK_KIND.PAGE) {
        external.set(`${link.target}\u0000${String(link.line)}`, {
          source,
          module: link.target,
          line: link.line,
        });
      }
      continue;
    }
    const found = locate(file.path, address, link.kind, languages);
    if (!found || found.path === file.path) continue;
    const language = languages.get(found.path);
    if (language === undefined) continue;
    const target = createFileNodeId(language, found.path);
    const id = createCodeEdgeId(link.kind, source, target);
    const edge = edges.get(id);
    if (edge) {
      edge.seen.add(link.line);
      if (found.confidence === 'exact') edge.confidence = 'exact';
    } else {
      edges.set(id, {
        id,
        source,
        target,
        kind: link.kind,
        confidence: found.confidence,
        lines: [],
        seen: new Set([link.line]),
      });
    }
  }

  return {
    edges: [...edges.values()]
      .map(({ seen, ...edge }) => ({ ...edge, lines: [...seen].sort((a, b) => a - b) }))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    externalImports: [...external.values()].sort(
      (a, b) => a.line - b.line || (a.module < b.module ? -1 : a.module > b.module ? 1 : 0),
    ),
  };
}

type Address =
  | { type: 'inside' }
  | { type: 'outside' }
  | { type: 'path'; path: string; fromRoot: boolean };

/** Reads an address: where it leads, without its query and fragment. */
export function parseAddress(written: string): Address {
  const text = written.trim();
  if (text === '' || text.startsWith('#') || text.startsWith('?')) return { type: 'inside' };
  // A scheme, or `//host`: not a file of this project.
  if (/^[a-z][a-z0-9+.-]*:/i.test(text) || text.startsWith('//')) return { type: 'outside' };
  let path = text.replace(/[?#].*$/s, '');
  try {
    path = decodeURI(path);
  } catch {
    // Not valid percent-encoding: taken as written.
  }
  path = path.replace(/\\/g, '/');
  const fromRoot = path.startsWith('/');
  return { type: 'path', path: fromRoot ? path.replace(/^\/+/, '') : path, fromRoot };
}

function locate(
  fromPath: string,
  address: Extract<Address, { type: 'path' }>,
  kind: LinkKind,
  languages: ReadonlyMap<string, CodeLanguage>,
): { path: string; confidence: EdgeConfidence } | null {
  const wanted = TARGET_LANGUAGES[kind];
  const find = (base: string): string | null => {
    const joined = normalize(base === '' ? address.path : `${base}/${address.path}`);
    if (joined === null) return null;
    for (const candidate of candidatesOf(joined, kind, address.path.endsWith('/'))) {
      const language = languages.get(candidate);
      if (language !== undefined && wanted.includes(language)) return candidate;
    }
    return null;
  };

  const own = dirname(fromPath);
  if (!address.fromRoot) {
    const path = find(own);
    return path === null ? null : { path, confidence: 'exact' };
  }
  // From the site's root: the page's own folder first, then each folder above it.
  for (let base = own, first = true; ; base = dirname(base), first = false) {
    const path = find(base);
    if (path !== null) return { path, confidence: first ? 'exact' : 'heuristic' };
    if (base === '') return null;
  }
}

/** The files an address can mean, the most literal first. */
function candidatesOf(path: string, kind: LinkKind, isFolder: boolean): string[] {
  const candidates: string[] = [];
  if (!isFolder && path !== '') candidates.push(path);
  if (kind === LINK_KIND.PAGE) {
    for (const index of INDEX_PAGES) candidates.push(path === '' ? index : `${path}/${index}`);
    if (!isFolder && path !== '') {
      for (const extension of PAGE_EXTENSIONS) candidates.push(path + extension);
    }
  }
  if (kind === LINK_KIND.SCRIPT) {
    const dot = path.lastIndexOf('.');
    const extension = dot > path.lastIndexOf('/') ? path.slice(dot) : '';
    for (const source of SOURCE_OF_OUTPUT[extension] ?? []) {
      candidates.push(path.slice(0, dot) + source);
    }
  }
  return candidates;
}

/** Resolves `.` and `..` in a path. Null when it leaves the project folder. */
function normalize(path: string): string | null {
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.join('/');
}

function dirname(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}
