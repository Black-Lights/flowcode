import { describe, it, expect } from 'vitest';

import type { FlowNode } from '@flowcode/types';

import {
  collectImports,
  deduplicateImports,
  formatImportBlock,
  parseImport,
  resolveImports,
} from './imports';

// ============================================================
//  Test Helpers
// ============================================================

/** Creates a minimal FlowNode with the given moduleName. */
const makeNode = (moduleName: string): FlowNode => ({
  id: 'test_001',
  type: 'block',
  position: { x: 0, y: 0 },
  data: {
    moduleName,
    label: 'Test',
    description: '',
    category: 'utility',
    ports: [],
    parameters: [],
    aiGenerated: false,
    cached: false,
  },
});

// ============================================================
//  parseImport
// ============================================================

describe('parseImport', () => {
  it('parses top-level module with known alias', () => {
    expect(parseImport('pandas')).toEqual({ module: 'pandas', alias: 'pd' });
  });

  it('parses top-level module without alias', () => {
    expect(parseImport('xgboost')).toEqual({ module: 'xgboost' });
  });

  it('parses numpy with alias', () => {
    expect(parseImport('numpy')).toEqual({ module: 'numpy', alias: 'np' });
  });

  it('parses dotted module with aliased parent as whole-module import', () => {
    // pandas has alias 'pd', so pandas.read_csv → import pandas as pd
    expect(parseImport('pandas.read_csv')).toEqual({ module: 'pandas', alias: 'pd' });
  });

  it('parses dotted module without aliased parent as from-import', () => {
    expect(parseImport('sklearn.metrics.accuracy_score')).toEqual({
      module: 'sklearn.metrics',
      name: 'accuracy_score',
    });
  });

  it('parses deeply nested module', () => {
    expect(parseImport('sklearn.model_selection.train_test_split')).toEqual({
      module: 'sklearn.model_selection',
      name: 'train_test_split',
    });
  });

  it('handles matplotlib.pyplot child as aliased whole-module import', () => {
    expect(parseImport('matplotlib.pyplot.plot')).toEqual({
      module: 'matplotlib.pyplot',
      alias: 'plt',
    });
  });

  it('parses seaborn with alias', () => {
    expect(parseImport('seaborn')).toEqual({ module: 'seaborn', alias: 'sns' });
  });

  it('parses stdlib module without alias', () => {
    expect(parseImport('json')).toEqual({ module: 'json' });
  });

  it('parses stdlib sub-module as from-import', () => {
    expect(parseImport('collections.OrderedDict')).toEqual({
      module: 'collections',
      name: 'OrderedDict',
    });
  });
});

// ============================================================
//  collectImports
// ============================================================

describe('collectImports', () => {
  it('collects imports from multiple nodes', () => {
    const nodes = [makeNode('pandas.read_csv'), makeNode('sklearn.metrics.accuracy_score')];
    const result = collectImports(nodes);
    expect(result).toHaveLength(2);
    // pandas has alias, so whole-module import
    expect(result[0]).toEqual({ module: 'pandas', alias: 'pd' });
    expect(result[1]).toEqual({ module: 'sklearn.metrics', name: 'accuracy_score' });
  });

  it('handles empty node array', () => {
    expect(collectImports([])).toEqual([]);
  });
});

// ============================================================
//  deduplicateImports
// ============================================================

describe('deduplicateImports', () => {
  it('merges from-imports from same module', () => {
    const result = deduplicateImports([
      { module: 'sklearn.metrics', name: 'accuracy_score' },
      { module: 'sklearn.metrics', name: 'f1_score' },
    ]);
    expect(result).toHaveLength(2);
    expect(result.map((i) => i.name)).toEqual(['accuracy_score', 'f1_score']);
  });

  it('deduplicates identical whole-module imports', () => {
    const result = deduplicateImports([
      { module: 'pandas', alias: 'pd' },
      { module: 'pandas', alias: 'pd' },
    ]);
    expect(result).toHaveLength(1);
  });

  it('drops from-imports when whole-module import exists', () => {
    const result = deduplicateImports([
      { module: 'pandas', alias: 'pd' },
      { module: 'pandas', name: 'read_csv' },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.alias).toBe('pd');
  });

  it('deduplicates identical from-imports', () => {
    const result = deduplicateImports([
      { module: 'sklearn.metrics', name: 'accuracy_score' },
      { module: 'sklearn.metrics', name: 'accuracy_score' },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.name).toBe('accuracy_score');
  });

  it('sorts from-import names alphabetically', () => {
    const result = deduplicateImports([
      { module: 'sklearn.metrics', name: 'f1_score' },
      { module: 'sklearn.metrics', name: 'accuracy_score' },
    ]);
    expect(result.map((i) => i.name)).toEqual(['accuracy_score', 'f1_score']);
  });
});

// ============================================================
//  formatImportBlock
// ============================================================

describe('formatImportBlock', () => {
  it('separates stdlib from third-party with blank line', () => {
    const output = formatImportBlock([{ module: 'json' }, { module: 'pandas', alias: 'pd' }]);
    expect(output).toContain('import json');
    expect(output).toContain('import pandas as pd');
    // stdlib should come first
    expect(output.indexOf('import json')).toBeLessThan(output.indexOf('import pandas'));
    // Blank line separates groups
    expect(output).toContain('\n\n');
  });

  it('formats from-imports correctly', () => {
    const output = formatImportBlock([{ module: 'sklearn.metrics', name: 'accuracy_score' }]);
    expect(output).toBe('from sklearn.metrics import accuracy_score');
  });

  it('formats aliased imports correctly', () => {
    const output = formatImportBlock([{ module: 'numpy', alias: 'np' }]);
    expect(output).toBe('import numpy as np');
  });

  it('formats plain imports correctly', () => {
    const output = formatImportBlock([{ module: 'xgboost' }]);
    expect(output).toBe('import xgboost');
  });

  it('sorts imports within each group alphabetically', () => {
    const output = formatImportBlock([
      { module: 'pandas', alias: 'pd' },
      { module: 'numpy', alias: 'np' },
    ]);
    expect(output.indexOf('import numpy')).toBeLessThan(output.indexOf('import pandas'));
  });

  it('groups whole-module and from-imports separately', () => {
    const output = formatImportBlock([
      { module: 'pandas', alias: 'pd' },
      { module: 'sklearn.metrics', name: 'accuracy_score' },
    ]);
    expect(output).toContain('import pandas as pd');
    expect(output).toContain('from sklearn.metrics import accuracy_score');
    // Blank line between groups
    expect(output).toContain('\n\n');
  });

  it('returns empty string for empty imports', () => {
    expect(formatImportBlock([])).toBe('');
  });
});

// ============================================================
//  resolveImports (integration)
// ============================================================

describe('resolveImports', () => {
  it('produces a complete import block from nodes', () => {
    const nodes = [makeNode('pandas.read_csv'), makeNode('sklearn.metrics.accuracy_score')];
    const result = resolveImports(nodes);
    // pandas has alias → import pandas as pd
    expect(result).toContain('import pandas as pd');
    expect(result).toContain('from sklearn.metrics import accuracy_score');
  });

  it('deduplicates aliased module imports from multiple nodes', () => {
    const nodes = [makeNode('pandas.read_csv'), makeNode('pandas.DataFrame')];
    const result = resolveImports(nodes);
    // Both trigger 'import pandas as pd' — should only appear once
    expect(result).toContain('import pandas as pd');
    const matches = result.match(/import pandas as pd/g);
    expect(matches).toHaveLength(1);
  });

  it('handles mixed stdlib and third-party imports', () => {
    const nodes = [makeNode('json.loads'), makeNode('pandas.read_csv')];
    const result = resolveImports(nodes);
    expect(result).toContain('from json import loads');
    expect(result).toContain('import pandas as pd');
    // Stdlib should come before third-party
    expect(result.indexOf('from json')).toBeLessThan(result.indexOf('import pandas'));
  });

  it('returns empty string for empty node list', () => {
    expect(resolveImports([])).toBe('');
  });
});
