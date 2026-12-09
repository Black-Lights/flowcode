import type { Node } from 'web-tree-sitter';

import { GRAMMAR, createSourceParser } from '../../parse/parser';
import type { SourceParser } from '../../parse/parser';
import { hashText, prepareSource } from '../../parse/text';
import { LINK_KIND } from '../language';
import type { FileFacts, LanguageExtractor, LinkKind, RawLink } from '../language';
import { collectDiagnostics } from '../shared';

/**
 * HTML and CSS. An HTML file is a file block with no definitions inside; what it gives
 * the graph is where it leads: the scripts and stylesheets it loads and the pages it
 * links to. A CSS file is a file block and nothing more, so that a page has something to
 * load.
 */

/** Tags whose address attribute is a link to another page. */
const PAGE_LINKS: Readonly<Record<string, string>> = {
  a: 'href',
  area: 'href',
  iframe: 'src',
  frame: 'src',
};

/** The character references an address is likely to hold. Others are left as written. */
const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/**
 * Creates the HTML extractor, for `.html` and `.htm`.
 * Loading the grammar is asynchronous; extraction itself is synchronous.
 */
export async function createHtmlExtractor(): Promise<LanguageExtractor> {
  const parser = await createSourceParser(GRAMMAR.HTML);
  return {
    language: 'html',
    extensions: ['.html', '.htm'],
    extract: (path, text) => extractHtml(parser, path, text),
  };
}

/** Creates the CSS extractor, for `.css`. A stylesheet is not parsed: it has no blocks. */
export function createCssExtractor(): LanguageExtractor {
  return {
    language: 'css',
    extensions: ['.css'],
    extract: (path, raw) => emptyFacts(path, raw, 'css'),
  };
}

function emptyFacts(path: string, raw: string, language: 'html' | 'css'): FileFacts {
  const source = prepareSource(raw);
  return {
    path,
    language,
    range: { startLine: 1, endLine: source.lineCount, startByte: 0, endByte: source.byteLength },
    hash: hashText(raw),
    defs: [],
    imports: [],
    calls: [],
    refs: [],
    diagnostics: [],
  };
}

function extractHtml(parser: SourceParser, path: string, raw: string): FileFacts {
  const facts = emptyFacts(path, raw, 'html');
  const tree = parser.parse(prepareSource(raw).text);
  try {
    const links: RawLink[] = [];
    // An explicit stack: a page can nest deeper than the call stack allows.
    const stack: Node[] = [tree.rootNode];
    for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
      if (node.type === 'start_tag' || node.type === 'self_closing_tag') {
        const link = linkOf(node);
        if (link) links.push(link);
        continue;
      }
      // The text of a script or a style is not markup, and a comment holds no tags.
      if (node.type === 'raw_text' || node.type === 'comment' || node.type === 'text') continue;
      for (let i = node.namedChildCount - 1; i >= 0; i--) {
        const child = node.namedChild(i);
        if (child) stack.push(child);
      }
    }
    facts.links = links.sort((a, b) => a.line - b.line);
    facts.diagnostics = collectDiagnostics(tree.rootNode);
    return facts;
  } finally {
    tree.delete();
  }
}

/** The link a tag makes, or null when it makes none. */
function linkOf(tag: Node): RawLink | null {
  const name = tag.namedChildren.find((child) => child.type === 'tag_name')?.text.toLowerCase();
  if (name === undefined) return null;
  const attributes = attributesOf(tag);

  let kind: LinkKind | null = null;
  let target: string | undefined;
  if (name === 'script') {
    kind = LINK_KIND.SCRIPT;
    target = attributes.get('src');
  } else if (name === 'link') {
    // `rel` is a list of words: `stylesheet`, `alternate stylesheet`.
    const rel = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/);
    if (rel.includes('stylesheet')) {
      kind = LINK_KIND.STYLE;
      target = attributes.get('href');
    }
  } else {
    const attribute = PAGE_LINKS[name];
    if (attribute !== undefined) {
      kind = LINK_KIND.PAGE;
      target = attributes.get(attribute);
    }
  }
  if (kind === null || target === undefined) return null;
  const address = target.trim();
  return address === '' ? null : { kind, target: address, line: tag.startPosition.row + 1 };
}

/** The attributes of a tag by lower-case name. The first of a repeated name wins, as in a browser. */
function attributesOf(tag: Node): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const attribute of tag.namedChildren) {
    if (attribute.type !== 'attribute') continue;
    const name = attribute.namedChildren.find((child) => child.type === 'attribute_name');
    if (!name) continue;
    const key = name.text.toLowerCase();
    if (attributes.has(key)) continue;
    const quoted = attribute.namedChildren.find((child) => child.type === 'quoted_attribute_value');
    const value = quoted
      ? (quoted.namedChildren.find((child) => child.type === 'attribute_value')?.text ?? '')
      : (attribute.namedChildren.find((child) => child.type === 'attribute_value')?.text ?? '');
    attributes.set(key, decodeEntities(value));
  }
  return attributes;
}

/** Decodes the character references an address can hold: `&amp;`, `&#38;`, `&#x26;`. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, body: string) => {
    if (body.startsWith('#')) {
      const code =
        body[1]?.toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    return ENTITIES[body.toLowerCase()] ?? whole;
  });
}
