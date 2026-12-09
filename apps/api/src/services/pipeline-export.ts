import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';

import { transpileGraph } from '@flowcode/code-gen';
import {
  FlowGraphSchema,
  PIPELINES_FOLDER,
  createFileNodeId,
  pipelineFileName,
} from '@flowcode/types';
import type { FlowGraph, SavePipelineResult } from '@flowcode/types';

import { PipelineExistsError, SourceWriteError } from '../local/errors';

/**
 * Saves a pipeline built on the pipeline canvas into the open project: its generated
 * Python as `pipelines/<name>.py` and the pipeline itself, as blocks, as
 * `pipelines/<name>.fc` beside it.
 *
 * The Python file is an ordinary source file. The file watcher sees it appear, the
 * indexer reads it, and the pipeline shows up in the code canvas like any other file. The
 * `.fc` file is what opens the pipeline as blocks again; a `.py` edited by hand is not
 * read back into blocks.
 *
 * The code is generated here, from the graph: a client cannot have arbitrary text written
 * under the name of a pipeline. The file name is made from the pipeline's name and can
 * only be a plain name inside the `pipelines` folder.
 *
 * @param root - The project folder.
 * @param name - The pipeline's name as the user wrote it.
 * @param graph - The pipeline.
 * @param overwrite - Replace a Python file of that name whose content differs.
 * @throws PipelineExistsError when the file exists with other content and `overwrite` is false.
 * @throws SourceWriteError when the folder is not inside the project or cannot be written.
 */
export function savePipeline(
  root: string,
  name: string,
  graph: FlowGraph,
  overwrite = false,
): SavePipelineResult {
  const file = pipelineFileName(name);
  const path = `${PIPELINES_FOLDER}/${file}.py`;
  const projectFile = `${PIPELINES_FOLDER}/${file}.fc`;
  const folder = join(root, PIPELINES_FOLDER);
  const code = transpileGraph(graph).code;

  try {
    mkdirSync(folder, { recursive: true });
  } catch (cause) {
    throw new SourceWriteError(`The folder ${PIPELINES_FOLDER} could not be made`, {
      reason: cause instanceof Error ? cause.message : String(cause),
    });
  }
  // A `pipelines` that is a link to somewhere else must not take the files out of the project.
  const realRoot = realpathSync(root);
  const realFolder = realpathSync(folder);
  if (realFolder !== join(realRoot, PIPELINES_FOLDER) && !realFolder.startsWith(realRoot + sep)) {
    throw new SourceWriteError(`${PIPELINES_FOLDER} is not inside the project folder`);
  }

  const target = join(realFolder, `${file}.py`);
  const existed = existsSync(target);
  if (existed && !overwrite && editedByHand(target, join(realFolder, `${file}.fc`), code)) {
    throw new PipelineExistsError(path);
  }

  try {
    writeWhole(target, code);
    writeWhole(join(realFolder, `${file}.fc`), `${JSON.stringify(graph, null, 2)}\n`);
  } catch (cause) {
    throw new SourceWriteError(`${path} could not be written`, {
      reason: cause instanceof Error ? cause.message : String(cause),
    });
  }
  return { path, projectFile, nodeId: createFileNodeId('python', path), replaced: existed };
}

/**
 * Whether the Python file on disk is something other than what this tool generated. It
 * is untouched when it is what the pipeline file beside it generates, or what is about to
 * be written; the line that says when it was generated does not count.
 */
function editedByHand(pythonFile: string, pipelineFile: string, next: string): boolean {
  const onDisk = withoutTimestamp(readFileSync(pythonFile, 'utf8'));
  if (onDisk === withoutTimestamp(next)) return false;
  try {
    const before = FlowGraphSchema.safeParse(JSON.parse(readFileSync(pipelineFile, 'utf8')));
    if (!before.success) return true;
    return onDisk !== withoutTimestamp(transpileGraph(before.data as unknown as FlowGraph).code);
  } catch {
    // No pipeline file, or one that cannot be read: nothing says the Python came from here.
    return true;
  }
}

/** Generated code without the line that changes on every run. */
function withoutTimestamp(code: string): string {
  return code.replace(/^# Generated at: .*$/m, '').replace(/\r\n/g, '\n');
}

/** Writes a file in one step: to a temporary file beside it, then renamed over it. */
function writeWhole(target: string, text: string): void {
  const temporary = join(dirname(target), `.${basename(target)}.flowcode-tmp`);
  writeFileSync(temporary, text, 'utf8');
  renameSync(temporary, target);
}
