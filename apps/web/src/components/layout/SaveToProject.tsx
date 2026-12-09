import { useCallback, useState } from 'react';

import { PIPELINES_FOLDER } from '@flowcode/types';

import { formatCodeHash } from '../../lib/code-hash';
import { pipelinePath, savePipelineToProject, toFlowGraph } from '../../lib/local-mode';
import type { SavePipelineOutcome } from '../../lib/local-mode';
import { useCanvasStore } from '../../stores/canvas-store';
import { useProjectStore } from '../../stores/project-store';

type Step = { status: 'idle' } | { status: 'saving' } | SavePipelineOutcome;

const BUTTON =
  'rounded-md bg-surface-secondary px-2 py-1 text-xs text-secondary hover:bg-surface-tertiary disabled:opacity-50';

/**
 * Local mode only: saves the pipeline on the canvas into the open project, as
 * `pipelines/<name>.py` with the pipeline file beside it. The Python file is an ordinary
 * source file, so it appears in the code canvas, and a link leads there.
 *
 * A file of that name that was changed since it was saved is not replaced without asking.
 * The question is asked here, in the toolbar, with what each answer does.
 */
export const SaveToProject = () => {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const projectId = useProjectStore((s) => s.projectId);
  const projectName = useProjectStore((s) => s.projectName);
  const [step, setStep] = useState<Step>({ status: 'idle' });

  const save = useCallback(
    (overwrite: boolean) => {
      setStep({ status: 'saving' });
      void savePipelineToProject(toFlowGraph(projectId, projectName, nodes, edges), overwrite).then(
        setStep,
      );
    },
    [projectId, projectName, nodes, edges],
  );

  const target = pipelinePath(projectName);
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={BUTTON}
        disabled={nodes.length === 0 || step.status === 'saving'}
        title={`Writes ${target} into the open project. It then shows in the code canvas.`}
        onClick={() => {
          save(false);
        }}
      >
        Save to project
      </button>
      {step.status === 'saved' && (
        <span role="status" className="text-xs text-secondary">
          Saved <span className="font-mono">{step.result.path}</span>.{' '}
          <a
            className="text-accent underline"
            href={formatCodeHash(`dir:${PIPELINES_FOLDER}`, step.result.nodeId)}
          >
            Show it in the code canvas
          </a>
        </span>
      )}
      {step.status === 'exists' && (
        <span role="alert" className="flex items-center gap-2 text-xs text-primary">
          <span>
            <span className="font-mono">{step.path}</span> was changed since it was saved.
          </span>
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              save(true);
            }}
          >
            Replace it
          </button>
          <button
            type="button"
            className={BUTTON}
            onClick={() => {
              setStep({ status: 'idle' });
            }}
          >
            Keep it
          </button>
        </span>
      )}
      {step.status === 'failed' && (
        <span role="alert" className="text-xs text-error">
          Not saved. {step.message}
        </span>
      )}
    </div>
  );
};
