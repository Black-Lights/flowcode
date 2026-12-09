import { describe, expect, it } from 'vitest';

import { buildCodeGraph } from '../../graph/build';
import { edgesOf, nodeOf } from '../../test-utils/graph-of';
import { createTypeScriptExtractor } from '../ecmascript/extract';
import type { FileFacts, LanguageExtractor } from '../language';

import { createCssExtractor, createHtmlExtractor, decodeEntities } from './extract';
import { parseAddress } from './links';

const html = await createHtmlExtractor();
const css = createCssExtractor();
const ts = await createTypeScriptExtractor();

const page = (...lines: string[]): string => `${lines.join('\n')}\n`;
const links = (text: string): string[] =>
  (html.extract('index.html', text).links ?? []).map(
    (link) => `${link.kind} ${link.target} L${String(link.line)}`,
  );

function graphOf(files: Record<string, string>) {
  const extractors: LanguageExtractor[] = [html, css, ts];
  const facts: FileFacts[] = Object.entries(files).map(([path, text]) => {
    const extension = path.slice(path.lastIndexOf('.')).toLowerCase();
    const extractor = extractors.find((candidate) => candidate.extensions.includes(extension));
    if (!extractor) throw new Error(`No extractor for ${path}`);
    return extractor.extract(path, text);
  });
  return buildCodeGraph('site', facts);
}

describe('HTML extraction', () => {
  it('should find scripts, stylesheets and links with their lines', () => {
    expect(
      links(
        page(
          '<!doctype html>',
          '<html><head>',
          '  <link rel="stylesheet" href="css/site.css">',
          '  <link rel="icon" href="favicon.ico">',
          '  <script src="js/app.js" defer></script>',
          '</head><body>',
          '  <a href="about.html">About</a>',
          '  <iframe src="embed/map.html"></iframe>',
          '  <img src="logo.png">',
          '</body></html>',
        ),
      ),
    ).toEqual([
      'loads-style css/site.css L3',
      'loads-script js/app.js L5',
      'links-to about.html L7',
      'links-to embed/map.html L8',
    ]);
  });

  it('should read tag and attribute names in any case and values in any quotes', () => {
    expect(
      links(
        page(
          "<SCRIPT SRC='a.js'></SCRIPT>",
          '<Link REL="alternate stylesheet" HREF=b.css>',
          '<a href = "c.html" >c</a>',
        ),
      ),
    ).toEqual(['loads-script a.js L1', 'loads-style b.css L2', 'links-to c.html L3']);
  });

  it('should not read tags written inside a script, a style or a comment', () => {
    expect(
      links(
        page(
          '<script>document.write(\'<script src="x.js"><\\/script><a href="y.html">y</a>\');</script>',
          '<style>a::after { content: \'<a href="z.html">\'; }</style>',
          '<!-- <a href="old.html">old</a> <script src="old.js"></script> -->',
          '<a href="real.html">real</a>',
        ),
      ),
    ).toEqual(['links-to real.html L4']);
  });

  it('should skip an inline script, an empty address and a tag with no address', () => {
    expect(
      links(
        page('<script>run()</script>', '<a>anchor</a>', '<a href="">top</a>', '<a href="  ">x</a>'),
      ),
    ).toEqual([]);
  });

  it('should decode the character references of an address', () => {
    expect(links(page('<a href="list.html?a=1&amp;b=2">l</a>'))).toEqual([
      'links-to list.html?a=1&b=2 L1',
    ]);
    expect(decodeEntities('a&#38;b&#x26;c&quot;&unknown;')).toBe('a&b&c"&unknown;');
  });

  it('should give a stylesheet and a page no definitions and no calls', () => {
    const sheet = css.extract('site.css', 'a { color: red }\n');
    expect(sheet).toMatchObject({ language: 'css', defs: [], calls: [], refs: [], imports: [] });
    expect(sheet.range.endLine).toBe(1);
    expect(html.extract('index.html', '<p>hi</p>\n').defs).toEqual([]);
  });
});

describe('parseAddress', () => {
  it('should tell an address inside the page, outside the project and a path apart', () => {
    expect(parseAddress('#top')).toEqual({ type: 'inside' });
    expect(parseAddress('?page=2')).toEqual({ type: 'inside' });
    for (const outside of [
      'https://example.org/a.js',
      '//cdn.example.org/a.js',
      'mailto:a@b.c',
      'javascript:void(0)',
      'data:text/css,a{}',
      'tel:+1',
    ]) {
      expect(parseAddress(outside), outside).toEqual({ type: 'outside' });
    }
    expect(parseAddress('docs/guide.html?x=1#part')).toEqual({
      type: 'path',
      path: 'docs/guide.html',
      fromRoot: false,
    });
    expect(parseAddress('/src/main.tsx')).toEqual({
      type: 'path',
      path: 'src/main.tsx',
      fromRoot: true,
    });
    expect(parseAddress('my%20page.html')).toMatchObject({ path: 'my page.html' });
  });
});

describe('HTML edges', () => {
  it('should link a page to the files of the project it loads and links to', () => {
    const graph = graphOf({
      'index.html': page(
        '<link rel="stylesheet" href="css/site.css">',
        '<script src="./js/app.js"></script>',
        '<a href="docs/">Docs</a>',
        '<a href="about">About</a>',
        '<a href="about.html#team">Team</a>',
      ),
      'about.html': page('<a href="index.html">Home</a>', '<a href="../outside.html">no</a>'),
      'docs/index.html': page(
        '<a href="../index.html">Home</a>',
        '<link rel="stylesheet" href="../css/site.css">',
      ),
      'css/site.css': 'a {}\n',
      'js/app.ts': 'export function start() {}\n',
    });

    expect(edgesOf(graph, 'loads-style')).toEqual([
      'html:docs/index.html -> css:css/site.css',
      'html:index.html -> css:css/site.css',
    ]);
    // `app.js` is built from `app.ts`.
    expect(edgesOf(graph, 'loads-script')).toEqual(['html:index.html -> ts:js/app.ts']);
    expect(edgesOf(graph, 'links-to')).toEqual([
      'html:about.html -> html:index.html',
      'html:docs/index.html -> html:index.html',
      'html:index.html -> html:about.html',
      'html:index.html -> html:docs/index.html',
    ]);
    const about = graph.edges.find(
      (edge) => edge.id === 'links-to:html:index.html->html:about.html',
    );
    expect(about).toMatchObject({ confidence: 'exact', lines: [4, 5] });
  });

  it('should read an address from the root at the page first, then above it as a guess', () => {
    const graph = graphOf({
      'web/index.html': page(
        '<script type="module" src="/src/main.ts"></script>',
        '<link rel="stylesheet" href="/shared/base.css">',
      ),
      'web/src/main.ts': 'export const x = 1;\n',
      'shared/base.css': 'a {}\n',
    });

    expect(graph.edges.map((edge) => `${edge.kind} ${edge.target} ${edge.confidence}`)).toEqual([
      'loads-script ts:web/src/main.ts exact',
      'loads-style css:shared/base.css heuristic',
    ]);
  });

  it('should list a script or stylesheet from another host as leaving the project', () => {
    const graph = graphOf({
      'index.html': page(
        '<script src="https://cdn.example.org/lib.js"></script>',
        '<link rel="stylesheet" href="//fonts.example.org/css">',
        '<a href="https://example.org/">site</a>',
        '<script src="missing.js"></script>',
      ),
    });

    expect(graph.edges).toEqual([]);
    expect(graph.externalImports).toEqual([
      { source: 'html:index.html', module: 'https://cdn.example.org/lib.js', line: 1 },
      { source: 'html:index.html', module: '//fonts.example.org/css', line: 2 },
    ]);
  });

  it('should only lead to a file of the kind the tag asks for', () => {
    const graph = graphOf({
      'index.html': page(
        '<script src="site.css"></script>',
        '<a href="app.ts">source</a>',
        '<link rel="stylesheet" href="other.html">',
      ),
      'other.html': '<p></p>\n',
      'site.css': 'a {}\n',
      'app.ts': 'export {};\n',
    });

    expect(graph.edges).toEqual([]);
  });

  it('should make file blocks with no inside for pages and stylesheets', () => {
    const graph = graphOf({ 'index.html': '<p></p>\n', 'css/site.css': 'a {}\n' });

    expect(nodeOf(graph, 'html:index.html')).toMatchObject({
      kind: 'file',
      language: 'html',
      childCount: 0,
      callStats: { total: 0, resolved: 0, ambiguous: 0, unmatched: 0 },
    });
    expect(nodeOf(graph, 'css:css/site.css')).toMatchObject({ kind: 'file', language: 'css' });
    expect(nodeOf(graph, 'dir:css').childCount).toBe(1);
  });
});
