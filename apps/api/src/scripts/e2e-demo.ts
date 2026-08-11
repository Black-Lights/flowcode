/**
 * End-to-end demo: canvas graph → generated Python → Docker sandbox execution.
 *
 * This is the run the README could never point at. It builds a real FlowGraph
 * of the kind the canvas produces, transpiles it with the production
 * transpiler, and executes the result inside the flowcode-sandbox image,
 * printing the container's stdout.
 *
 *   docker build -f apps/api/Dockerfile.sandbox -t flowcode-sandbox:python3.11 apps/api
 *   cd apps/api && npx tsx src/scripts/e2e-demo.ts
 */
import { EventEmitter } from 'node:events';

import { transpileGraph } from '@flowcode/code-gen';
import type { FlowEdge, FlowGraph, FlowNode } from '@flowcode/types';

import { executePipeline } from '../services/execution-service';

// ── A three-node pipeline: read CSV → describe → print ──────

const nodes: FlowNode[] = [
  {
    id: 'n1',
    type: 'block',
    position: { x: 0, y: 0 },
    data: {
      moduleName: 'pandas.read_csv',
      label: 'Load CSV',
      description: 'Load the measurements CSV from the workspace',
      category: 'data-io',
      ports: [
        {
          id: 'out_0',
          label: 'dataframe',
          direction: 'output',
          dataType: 'dataframe',
          required: true,
          description: 'Loaded DataFrame',
        },
      ],
      parameters: [
        {
          id: 'p1',
          name: 'filepath_or_buffer',
          type: 'string',
          value: '/workspace/data/measurements.csv',
          description: 'Path to CSV file',
          required: true,
        },
      ],
      aiGenerated: false,
      cached: false,
    },
  },
  {
    id: 'n2',
    type: 'block',
    position: { x: 240, y: 0 },
    data: {
      moduleName: 'pandas.DataFrame.describe',
      label: 'Describe',
      description: 'Summary statistics for every numeric column',
      category: 'data-transform',
      ports: [
        {
          id: 'in_0',
          label: 'dataframe',
          direction: 'input',
          dataType: 'dataframe',
          required: true,
          description: 'Input DataFrame',
        },
        {
          id: 'out_0',
          label: 'dataframe',
          direction: 'output',
          dataType: 'dataframe',
          required: true,
          description: 'Summary statistics',
        },
      ],
      parameters: [],
      aiGenerated: false,
      cached: false,
    },
  },
];

nodes.push({
  id: 'n3',
  type: 'block',
  position: { x: 480, y: 0 },
  data: {
    moduleName: 'builtins.print',
    label: 'Print',
    description: 'Print the summary to stdout',
    category: 'utility',
    ports: [
      {
        id: 'in_0',
        label: 'value',
        direction: 'input',
        dataType: 'dataframe',
        required: true,
        description: 'Value to print',
      },
    ],
    parameters: [],
    aiGenerated: false,
    cached: false,
  },
});

const edges: FlowEdge[] = [
  {
    id: 'e1',
    source: 'n1',
    sourceHandle: 'out_0',
    target: 'n2',
    targetHandle: 'in_0',
    validated: true,
    validationLevel: 'ok',
  },
  {
    id: 'e2',
    source: 'n2',
    sourceHandle: 'out_0',
    target: 'n3',
    targetHandle: 'in_0',
    validated: true,
    validationLevel: 'ok',
  },
];

const graph: FlowGraph = {
  id: 'e2e-demo',
  version: '1.0',
  name: 'E2E demo pipeline',
  language: 'python',
  nodes,
  edges,
  metadata: {
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    description: 'Canvas → Python → Docker end-to-end demonstration',
    tags: ['demo'],
  },
};

// ── The CSV the pipeline reads, mounted at /workspace/data ──

const csv = [
  'sensor,depth_m,moisture_pct',
  'a,0.5,31.2',
  'b,1.0,28.7',
  'c,1.5,24.1',
  'd,2.0,19.8',
  'e,2.5,17.3',
].join('\n');

const main = async (): Promise<void> => {
  console.warn('1. Transpiling graph -> Python');
  const transpiled = transpileGraph(graph);
  console.warn('─'.repeat(64));
  console.warn(transpiled.code);
  console.warn('─'.repeat(64));
  console.warn(`   requirements: ${transpiled.requirements.join(', ') || '(none)'}`);

  console.warn('\n2. Executing in the flowcode-sandbox container');
  const emitter = new EventEmitter();
  let captured = '';
  emitter.on('output', (evt: { text: string }) => {
    captured += evt.text;
  });

  const result = await executePipeline(transpiled.code, transpiled.requirements, emitter, {}, [
    { filename: 'measurements.csv', data: Buffer.from(csv, 'utf-8') },
  ]);

  if (captured.trim()) {
    console.warn('─'.repeat(64));
    console.warn(captured.trimEnd());
    console.warn('─'.repeat(64));
  }

  console.warn('\n3. Result');
  console.warn(`   executionId: ${result.executionId}`);
  console.warn(`   status     : ${result.status}`);
  console.warn(`   exitCode   : ${String(result.exitCode)}`);
  console.warn(`   durationMs : ${String(result.durationMs)}`);

  process.exit(result.status === 'success' && result.exitCode === 0 ? 0 : 1);
};

void main();
