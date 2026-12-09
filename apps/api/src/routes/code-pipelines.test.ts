import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  FlowGraphSchema,
  SavePipelineResultSchema,
  createTestGraph,
  pipelineFileName,
} from '@flowcode/types';

import { buildLocalApp } from '../local/local-server';
import type { CodeGraphService } from '../services/code-graph-service';
import { savePipeline } from '../services/pipeline-export';
import { createTempProject } from '../test-utils/temp-project';
import type { TempProject } from '../test-utils/temp-project';

const ORIGIN = 'http://localhost:5173';
const TOKEN = 'token-of-this-test-run';

interface Body {
  success: boolean;
  data?: unknown;
  error?: { code: string; message: string; details?: Record<string, unknown> };
}

describe('pipelineFileName', () => {
  it('should make a plain file name of any pipeline name', () => {
    expect(pipelineFileName('Sales report (v2)')).toBe('sales_report_v2');
    expect(pipelineFileName('  ../../etc/passwd  ')).toBe('etc_passwd');
    expect(pipelineFileName('C:\\Windows\\system32')).toBe('c_windows_system32');
    expect(pipelineFileName('!!!')).toBe('pipeline');
    expect(pipelineFileName('a'.repeat(300))).toHaveLength(64);
    expect(pipelineFileName('Über größe')).toBe('ber_gr_e');
  });
});

describe('saving a pipeline into the open project', () => {
  let project: TempProject;
  let app: FastifyInstance;
  let graph: CodeGraphService;

  const save = async (
    payload: Record<string, unknown>,
    headers: Record<string, string> = { origin: ORIGIN, authorization: `Bearer ${TOKEN}` },
  ): Promise<{ status: number; body: Body }> => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/pipelines',
      payload,
      headers,
    });
    return { status: response.statusCode, body: response.json() };
  };
  const read = (path: string): string => readFileSync(join(project.root, path), 'utf8');

  beforeEach(async () => {
    project = createTempProject();
    ({ app, graph } = await buildLocalApp({
      projectRoot: project.root,
      allowedOrigins: [ORIGIN],
      token: TOKEN,
    }));
    await graph.reindex();
  });

  afterEach(async () => {
    await app.close();
    project.remove();
  });

  it('should write the generated Python and the pipeline file under pipelines/', async () => {
    const pipeline = createTestGraph({ name: 'Monthly Sales' });
    const { status, body } = await save({ name: 'Monthly Sales', graph: pipeline });

    expect(status).toBe(200);
    const saved = SavePipelineResultSchema.parse(body.data);
    expect(saved).toEqual({
      path: 'pipelines/monthly_sales.py',
      projectFile: 'pipelines/monthly_sales.fc',
      nodeId: 'py:pipelines/monthly_sales.py',
      replaced: false,
    });
    expect(read(saved.path).length).toBeGreaterThan(0);
    // The .fc file is the pipeline itself, to open it as blocks again.
    expect(FlowGraphSchema.safeParse(JSON.parse(read(saved.projectFile))).success).toBe(true);
    // No temporary file is left behind.
    expect(existsSync(join(project.root, 'pipelines', '.monthly_sales.py.flowcode-tmp'))).toBe(
      false,
    );
  });

  it('should make the pipeline a file of the code graph', async () => {
    const { body } = await save({ name: 'report', graph: createTestGraph() });
    const saved = SavePipelineResultSchema.parse(body.data);

    await graph.applyChanges([saved.path]);

    const level = graph.getLevel('dir:pipelines');
    expect(level.blocks.map((block) => block.node.id)).toEqual([saved.nodeId]);
  });

  it('should save the same pipeline again without asking', async () => {
    const pipeline = createTestGraph();
    await save({ name: 'report', graph: pipeline });
    const again = await save({ name: 'report', graph: pipeline });

    expect(again.status).toBe(200);
    expect(SavePipelineResultSchema.parse(again.body.data).replaced).toBe(true);
  });

  it('should replace its own output when the pipeline changed, without asking', async () => {
    await save({ name: 'report', graph: createTestGraph({ name: 'report' }) });
    const before = read('pipelines/report.py');
    // The same file with another time in its header is still its own output.
    writeFileSync(
      join(project.root, 'pipelines', 'report.py'),
      before.replace(/^# Generated at: .*$/m, '# Generated at: 2001-01-01T00:00:00.000Z'),
      'utf8',
    );

    const changed = createTestGraph({ name: 'report', nodes: [] });
    const again = await save({ name: 'report', graph: changed });

    expect(again.status).toBe(200);
    expect(JSON.parse(read('pipelines/report.fc'))).toMatchObject({ nodes: [] });
  });

  it('should not replace a file that was changed by hand unless told to', async () => {
    const pipeline = createTestGraph();
    await save({ name: 'report', graph: pipeline });
    writeFileSync(join(project.root, 'pipelines', 'report.py'), '# edited by hand\n', 'utf8');

    const refused = await save({ name: 'report', graph: pipeline });
    expect(refused.status).toBe(409);
    expect(refused.body.error).toMatchObject({
      code: 'PIPELINE_EXISTS',
      details: { path: 'pipelines/report.py' },
    });
    expect(read('pipelines/report.py')).toBe('# edited by hand\n');

    const replaced = await save({ name: 'report', graph: pipeline, overwrite: true });
    expect(replaced.status).toBe(200);
    expect(read('pipelines/report.py')).not.toBe('# edited by hand\n');
  });

  it('should keep a hostile name inside the pipelines folder', async () => {
    const { status, body } = await save({ name: '../../outside', graph: createTestGraph() });

    expect(status).toBe(200);
    expect(SavePipelineResultSchema.parse(body.data).path).toBe('pipelines/outside.py');
    expect(existsSync(join(project.root, '..', 'outside.py'))).toBe(false);
  });

  it('should refuse a body that is not a pipeline', async () => {
    expect((await save({ name: 'x', graph: { nodes: 'no' } })).status).toBe(400);
    expect((await save({ graph: createTestGraph() })).status).toBe(400);
    expect(existsSync(join(project.root, 'pipelines'))).toBe(false);
  });

  it('should refuse a request without the session token or from another site', async () => {
    const pipeline = createTestGraph();
    expect((await save({ name: 'x', graph: pipeline }, { origin: ORIGIN })).status).toBe(401);
    expect(
      (
        await save(
          { name: 'x', graph: pipeline },
          { origin: 'https://evil.example', authorization: `Bearer ${TOKEN}` },
        )
      ).status,
    ).toBe(403);
    expect(existsSync(join(project.root, 'pipelines'))).toBe(false);
  });

  it('should turn blocks into Python in local mode, with no account', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/code/generate',
      payload: { graph: createTestGraph() },
      headers: { origin: ORIGIN, authorization: `Bearer ${TOKEN}` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<Body>().success).toBe(true);
  });
});

describe('savePipeline', () => {
  it('should write into a pipelines folder that already holds other files', () => {
    const project = createTempProject();
    try {
      mkdirSync(join(project.root, 'pipelines'));
      writeFileSync(join(project.root, 'pipelines', 'keep.py'), 'x = 1\n', 'utf8');

      const saved = savePipeline(project.root, 'New One', createTestGraph());

      expect(saved.path).toBe('pipelines/new_one.py');
      expect(readFileSync(join(project.root, 'pipelines', 'keep.py'), 'utf8')).toBe('x = 1\n');
    } finally {
      project.remove();
    }
  });
});
