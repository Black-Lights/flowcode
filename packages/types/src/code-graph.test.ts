import { describe, expect, it } from 'vitest';

import {
  CODE_EDGE_KIND,
  CODE_LANGUAGE,
  CODE_NODE_KIND,
  CallStatsSchema,
  CodeEdgeKindSchema,
  CodeEdgeSchema,
  CodeGraphSchema,
  CodeLanguageSchema,
  CodeNodeKindSchema,
  CodeNodeSchema,
  PROJECT_NODE_ID,
  SourceRangeSchema,
  createCodeEdgeId,
  createFileNodeId,
  createFolderNodeId,
  createSymbolNodeId,
  isCodeEdge,
  isCodeGraph,
  isCodeNode,
  parseCodeNodeId,
} from './code-graph';
import {
  createTestCodeEdge,
  createTestCodeGraph,
  createTestCodeNode,
} from './test-utils/factories';

// ============================================================
//  ID Generation
// ============================================================

describe('Code node IDs', () => {
  it('should build folder, file and symbol IDs from the path', () => {
    expect(createFolderNodeId('src/app')).toBe('dir:src/app');
    expect(createFileNodeId('python', 'src/app/parser.py')).toBe('py:src/app/parser.py');
    expect(createFileNodeId('typescript', 'src/a.ts')).toBe('ts:src/a.ts');
    expect(createFileNodeId('javascript', 'src/a.js')).toBe('js:src/a.js');
    expect(createFileNodeId('html', 'index.html')).toBe('html:index.html');
    expect(createSymbolNodeId('py:src/app/parser.py', 'Parser.parse')).toBe(
      'py:src/app/parser.py::Parser.parse',
    );
  });

  it('should build the same ID for the same input every time', () => {
    expect(createFileNodeId('python', 'a.py')).toBe(createFileNodeId('python', 'a.py'));
  });

  it('should build edge IDs from kind, source and target', () => {
    expect(createCodeEdgeId('calls', 'py:a.py::f', 'py:b.py::g')).toBe(
      'calls:py:a.py::f->py:b.py::g',
    );
  });

  it('should parse a symbol ID back into its parts', () => {
    expect(parseCodeNodeId('py:src/app/parser.py::Parser.parse')).toEqual({
      scheme: 'py',
      path: 'src/app/parser.py',
      qualifiedName: 'Parser.parse',
    });
  });

  it('should parse file, folder and project IDs with no qualified name', () => {
    expect(parseCodeNodeId('py:src/app.py')).toEqual({
      scheme: 'py',
      path: 'src/app.py',
      qualifiedName: null,
    });
    expect(parseCodeNodeId('dir:src')).toEqual({ scheme: 'dir', path: 'src', qualifiedName: null });
    expect(parseCodeNodeId(PROJECT_NODE_ID)).toEqual({
      scheme: 'project',
      path: '.',
      qualifiedName: null,
    });
  });

  it('should keep a duplicate-name suffix inside the qualified name', () => {
    expect(parseCodeNodeId('py:a.py::f~2.inner')?.qualifiedName).toBe('f~2.inner');
  });

  it('should return null for malformed IDs', () => {
    expect(parseCodeNodeId('')).toBeNull();
    expect(parseCodeNodeId('no-scheme')).toBeNull();
    expect(parseCodeNodeId('rb:src/a.rb')).toBeNull();
    expect(parseCodeNodeId('py:')).toBeNull();
    expect(parseCodeNodeId('py:a.py::')).toBeNull();
    expect(parseCodeNodeId('py:::f')).toBeNull();
  });
});

// ============================================================
//  Const Objects Mirror Schemas
// ============================================================

describe('Const objects', () => {
  it('should list exactly the values the schemas accept', () => {
    expect(Object.values(CODE_NODE_KIND)).toEqual(CodeNodeKindSchema.options);
    expect(Object.values(CODE_EDGE_KIND)).toEqual(CodeEdgeKindSchema.options);
    expect(Object.values(CODE_LANGUAGE)).toEqual(CodeLanguageSchema.options);
  });
});

// ============================================================
//  Schemas
// ============================================================

describe('SourceRangeSchema', () => {
  it('should accept a valid range', () => {
    const range = { startLine: 1, endLine: 3, startByte: 0, endByte: 42 };
    expect(SourceRangeSchema.parse(range)).toEqual(range);
  });

  it('should reject a zero line number', () => {
    const result = SourceRangeSchema.safeParse({
      startLine: 0,
      endLine: 3,
      startByte: 0,
      endByte: 1,
    });
    expect(result.success).toBe(false);
  });
});

describe('CallStatsSchema', () => {
  it('should reject negative counts', () => {
    const result = CallStatsSchema.safeParse({
      total: 1,
      resolved: -1,
      ambiguous: 1,
      unmatched: 1,
    });
    expect(result.success).toBe(false);
  });
});

describe('CodeNodeSchema', () => {
  it('should accept a function node', () => {
    expect(CodeNodeSchema.safeParse(createTestCodeNode()).success).toBe(true);
  });

  it('should accept optional signature and decorators', () => {
    const node = createTestCodeNode({ signature: '(x: int) -> str', decorators: ['staticmethod'] });
    expect(CodeNodeSchema.parse(node)).toEqual(node);
  });

  it('should accept a folder node with null language, range, hash and callStats', () => {
    const folder = createTestCodeNode({
      id: 'dir:src',
      kind: 'folder',
      parentId: PROJECT_NODE_ID,
      label: 'src',
      language: null,
      path: 'src',
      range: null,
      hash: null,
      callStats: null,
    });
    expect(CodeNodeSchema.safeParse(folder).success).toBe(true);
  });

  it('should reject an unknown kind', () => {
    const result = CodeNodeSchema.safeParse({ ...createTestCodeNode(), kind: 'statement' });
    expect(result.success).toBe(false);
  });

  it('should reject a node with no callStats field', () => {
    const { callStats: _callStats, ...withoutStats } = createTestCodeNode();
    expect(CodeNodeSchema.safeParse(withoutStats).success).toBe(false);
  });
});

describe('CodeEdgeSchema', () => {
  it('should accept a calls edge', () => {
    expect(CodeEdgeSchema.safeParse(createTestCodeEdge()).success).toBe(true);
  });

  it('should reject an unknown confidence', () => {
    const result = CodeEdgeSchema.safeParse({ ...createTestCodeEdge(), confidence: 'maybe' });
    expect(result.success).toBe(false);
  });
});

describe('CodeGraphSchema', () => {
  it('should accept a graph with nodes, edges, external imports and diagnostics', () => {
    const graph = createTestCodeGraph({
      edges: [createTestCodeEdge()],
      externalImports: [{ source: 'py:src/app.py', module: 'numpy', line: 1 }],
      diagnostics: [{ path: 'src/app.py', line: 3, message: 'Syntax error' }],
    });
    expect(CodeGraphSchema.parse(graph)).toEqual(graph);
  });

  it('should reject a wrong version', () => {
    const result = CodeGraphSchema.safeParse({ ...createTestCodeGraph(), version: '2.0' });
    expect(result.success).toBe(false);
  });

  it('should survive a JSON round trip unchanged', () => {
    const graph = createTestCodeGraph({ edges: [createTestCodeEdge()] });
    expect(CodeGraphSchema.parse(JSON.parse(JSON.stringify(graph)))).toEqual(graph);
  });
});

// ============================================================
//  Type Guards
// ============================================================

describe('Type guards', () => {
  it('should recognise valid graphs, nodes and edges', () => {
    expect(isCodeGraph(createTestCodeGraph())).toBe(true);
    expect(isCodeNode(createTestCodeNode())).toBe(true);
    expect(isCodeEdge(createTestCodeEdge())).toBe(true);
  });

  it('should reject other data', () => {
    expect(isCodeGraph({ nodes: [] })).toBe(false);
    expect(isCodeNode(null)).toBe(false);
    expect(isCodeEdge('calls')).toBe(false);
  });
});
