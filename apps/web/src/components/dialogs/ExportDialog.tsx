import { useCallback, useEffect, useState } from 'react';

import type { FlowGraph } from '@flowcode/types';

import { localFetch } from '../../lib/local-mode';
import { useCanvasStore } from '../../stores/canvas-store';
import { useProjectStore } from '../../stores/project-store';

// ============================================================
//  Props
// ============================================================

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
}

// ============================================================
//  Export response shape
// ============================================================

interface ExportData {
  readonly pythonCode: string;
  readonly requirementsTxt: string;
  readonly filename: string;
}

// ============================================================
//  Helper — download a blob as a file
// ============================================================

const downloadBlob = (content: string, filename: string, mimeType: string): void => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

// ============================================================
//  ExportDialog Component
// ============================================================

export const ExportDialog = ({ open, onClose }: ExportDialogProps) => {
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const projectId = useProjectStore((s) => s.projectId);
  const projectName = useProjectStore((s) => s.projectName);

  const [exportData, setExportData] = useState<ExportData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch export data when dialog opens
  useEffect(() => {
    if (!open) return;
    if (nodes.length === 0) return;

    setIsLoading(true);
    setError(null);
    setExportData(null);

    const graph: FlowGraph = {
      id: projectId,
      version: '1.0',
      name: projectName,
      language: 'python',
      nodes,
      edges,
      metadata: {
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        description: '',
        tags: [],
      },
    };

    // The address of the page's own server unless another is configured: the dev server
    // passes /api on, and `flowcode <folder>` serves the page and the API from one port.
    const apiUrl = (import.meta.env.VITE_FLOWCODE_API_URL as string | undefined) ?? '';

    void (async () => {
      try {
        const response = await localFetch(`${apiUrl}/api/v1/code/export`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ graph }),
        });

        const result = (await response.json()) as {
          success: boolean;
          data?: ExportData;
          error?: { code: string; message: string };
        };

        if (!result.success || !result.data) {
          setError(result.error?.message ?? 'Export failed');
          setIsLoading(false);
          return;
        }

        setExportData(result.data);
        setIsLoading(false);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Export request failed');
        setIsLoading(false);
      }
    })();
  }, [open, nodes, edges, projectId, projectName]);

  const handleDownloadPython = useCallback(() => {
    if (!exportData) return;
    downloadBlob(exportData.pythonCode, exportData.filename, 'text/x-python');
  }, [exportData]);

  const handleDownloadRequirements = useCallback(() => {
    if (!exportData) return;
    downloadBlob(exportData.requirementsTxt, 'requirements.txt', 'text/plain');
  }, [exportData]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="flex max-h-[80vh] w-[640px] flex-col rounded-lg border border-default bg-surface shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-default px-4 py-3">
          <span className="text-sm font-semibold text-primary">Export Pipeline</span>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-tertiary hover:text-primary"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {isLoading && (
            <div className="flex items-center justify-center py-8 text-sm text-secondary">
              Generating export...
            </div>
          )}

          {error && (
            <div className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          {exportData && (
            <>
              <div className="mb-3 text-xs font-medium text-secondary">Code Preview</div>
              <pre className="max-h-64 overflow-auto rounded-md bg-surface-secondary p-3 font-mono text-xs text-primary">
                {exportData.pythonCode}
              </pre>

              {exportData.requirementsTxt && (
                <>
                  <div className="mb-3 mt-4 text-xs font-medium text-secondary">
                    requirements.txt
                  </div>
                  <pre className="overflow-auto rounded-md bg-surface-secondary p-3 font-mono text-xs text-primary">
                    {exportData.requirementsTxt}
                  </pre>
                </>
              )}
            </>
          )}

          {nodes.length === 0 && (
            <div className="py-8 text-center text-sm text-secondary">
              Add blocks to the canvas before exporting.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-default px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-surface-secondary px-3 py-1.5 text-xs text-secondary hover:bg-surface-tertiary"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDownloadPython}
            disabled={!exportData}
            className="rounded-md bg-accent-primary px-3 py-1.5 text-xs text-white hover:opacity-90 disabled:opacity-50"
          >
            Download .py
          </button>
          <button
            type="button"
            onClick={handleDownloadRequirements}
            disabled={!exportData}
            className="rounded-md bg-accent-primary px-3 py-1.5 text-xs text-white hover:opacity-90 disabled:opacity-50"
          >
            Download requirements.txt
          </button>
        </div>
      </div>
    </div>
  );
};
