import { useCallback, useEffect, useRef, useState } from 'react';

import type { FlowGraph } from '@flowcode/types';

import { useAutoSave } from '../../hooks/use-auto-save';
import { useCodeGeneration } from '../../hooks/use-code-generation';
import { useEdgeValidation } from '../../hooks/use-edge-validation';
import { useExecutionArtifacts } from '../../hooks/use-execution-artifacts';
import { useKeyboardShortcuts } from '../../hooks/use-keyboard-shortcuts';
import { useAuthStore } from '../../stores/auth-store';
import { useCanvasStore } from '../../stores/canvas-store';
import { useProjectStore } from '../../stores/project-store';
import { ArtifactPanel } from '../artifacts/ArtifactPanel';
import { CanvasView } from '../canvas/CanvasView';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { ToastContainer } from '../common/ToastContainer';
import { CacheTray } from '../panels/CacheTray';
import { CodeViewer } from '../panels/CodeViewer';
import { ConsolePanel } from '../panels/ConsolePanel';
import { ModuleSearch } from '../panels/ModuleSearch';
import { PropertyEditor } from '../panels/PropertyEditor';
import { SettingsPage } from '../settings/SettingsPage';
import { FileBrowser } from '../workspace/FileBrowser';
import { ProjectList } from '../workspace/ProjectList';

import { CanvasToolbar } from './CanvasToolbar';

// ============================================================
//  Bottom tab type
// ============================================================

type BottomTab = 'cache' | 'artifacts' | 'code' | 'console';
type LeftTab = 'modules' | 'files';

// ============================================================
//  Props
// ============================================================

interface AppShellProps {
  className?: string;
}

// ============================================================
//  AppShell — main layout
// ============================================================
//
//  ┌──────────────────────────────────────────────────┐
//  │  Toolbar (top bar)                                │
//  ├────────┬─────────────────────────────┬───────────┤
//  │ Search │       Canvas (React Flow)   │ Property  │
//  │ Sidebar│                             │  Editor   │
//  │ (left) │                             │  (right)  │
//  ├────────┴─────────────────────────────┴───────────┤
//  │  Cache Tray (bottom)                              │
//  └──────────────────────────────────────────────────┘

export const AppShell = ({ className = '' }: AppShellProps) => {
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(false);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [activeBottomTab, setActiveBottomTab] = useState<BottomTab>('cache');
  const [activeLeftTab, setActiveLeftTab] = useState<LeftTab>('modules');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const projectId = useProjectStore((s) => s.projectId);
  const projectName = useProjectStore((s) => s.projectName);

  // Code generation hook
  const {
    code,
    blockMappings,
    isLoading: codeLoading,
    generateCode,
    clearCode,
  } = useCodeGeneration();

  // Auto-trigger code generation when canvas graph changes (debounced)
  const codeGenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (codeGenTimerRef.current) clearTimeout(codeGenTimerRef.current);

    // Clear generated code when canvas is empty
    if (nodes.length === 0) {
      clearCode();
      return;
    }

    codeGenTimerRef.current = setTimeout(() => {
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
      void generateCode(graph);
    }, 500);

    return () => {
      if (codeGenTimerRef.current) clearTimeout(codeGenTimerRef.current);
    };
  }, [nodes, edges, projectId, projectName, generateCode, clearCode]);

  // Re-validate edges when nodes change
  useEdgeValidation();

  // Keyboard shortcuts (must be inside ReactFlowProvider — CanvasView wraps it)
  useKeyboardShortcuts();

  // Auto-save to localStorage
  useAutoSave();

  // Restore user-scoped project from localStorage on mount
  const authUser = useAuthStore((s) => s.user);
  const setUserId = useProjectStore((s) => s.setUserId);
  const hasRestoredRef = useRef(false);
  useEffect(() => {
    if (!hasRestoredRef.current && authUser?.id) {
      hasRestoredRef.current = true;
      setUserId(authUser.id);
    }
  }, [authUser, setUserId]);

  // Create execution summary artifacts on completion
  useExecutionArtifacts();

  // Auto-open right panel when a node is selected
  useEffect(() => {
    if (selectedNodeIds.length > 0) {
      setRightOpen(true);
    }
  }, [selectedNodeIds]);

  const handleToggleLeft = useCallback(() => {
    setLeftOpen((v) => !v);
  }, []);
  const handleToggleRight = useCallback(() => {
    setRightOpen((v) => !v);
  }, []);
  const handleToggleBottom = useCallback(() => {
    setBottomOpen((v) => !v);
  }, []);

  const handleOpenSettings = useCallback(() => {
    setSettingsOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  return (
    <div className={`flex h-screen w-screen flex-col bg-surface ${className}`}>
      {/* ---- Toast notifications ---- */}
      <ToastContainer />

      {/* ---- Top toolbar ---- */}
      <CanvasToolbar onOpenSettings={handleOpenSettings} />

      {/* ---- Main area ---- */}
      <div className="flex flex-1 overflow-hidden">
        {/* ---- Left sidebar: Modules / Files tabs ---- */}
        {leftOpen && (
          <aside className="flex w-64 shrink-0 flex-col border-r border-default bg-surface">
            <div className="flex items-center justify-between border-b border-default px-3 py-1">
              <div className="flex items-center gap-1">
                {(['modules', 'files'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setActiveLeftTab(tab);
                    }}
                    className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                      activeLeftTab === tab
                        ? 'bg-surface-secondary text-primary'
                        : 'text-tertiary hover:text-secondary'
                    }`}
                  >
                    {tab === 'modules' ? '📦 Modules' : '📁 Files'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleToggleLeft}
                className="text-xs text-tertiary hover:text-primary"
              >
                ✕
              </button>
            </div>
            {activeLeftTab === 'modules' && <ModuleSearch className="flex-1" />}
            {activeLeftTab === 'files' && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <ProjectList className="shrink-0 max-h-64 overflow-y-auto" />
                <div className="border-t border-default" />
                <div className="flex items-center px-3 py-1">
                  <span className="text-xs font-semibold text-secondary">Data Files</span>
                </div>
                <FileBrowser className="flex-1 overflow-hidden" />
              </div>
            )}
          </aside>
        )}

        {/* Toggle button when sidebar is collapsed */}
        {!leftOpen && (
          <button
            type="button"
            onClick={handleToggleLeft}
            className="flex w-6 shrink-0 items-center justify-center border-r border-default bg-surface-secondary text-tertiary hover:text-primary"
          >
            ▶
          </button>
        )}

        {/* ---- Center: Canvas ---- */}
        <main className="relative flex-1">
          <CanvasView />
        </main>

        {/* ---- Right sidebar: Property Editor ---- */}
        {rightOpen && (
          <aside className="flex w-72 shrink-0 flex-col border-l border-default bg-surface">
            <div className="flex items-center justify-between border-b border-default px-3 py-2">
              <span className="text-xs font-semibold text-secondary">Properties</span>
              <button
                type="button"
                onClick={handleToggleRight}
                className="text-xs text-tertiary hover:text-primary"
              >
                ✕
              </button>
            </div>
            <PropertyEditor className="flex-1" />
          </aside>
        )}

        {!rightOpen && (
          <button
            type="button"
            onClick={handleToggleRight}
            className="flex w-6 shrink-0 items-center justify-center border-l border-default bg-surface-secondary text-tertiary hover:text-primary"
          >
            ◀
          </button>
        )}
      </div>

      {/* ---- Bottom: Tabbed Panel ---- */}
      {bottomOpen && (
        <div className="border-t border-default bg-surface">
          <div className="flex items-center justify-between border-b border-default px-3 py-1">
            <div className="flex items-center gap-1">
              {(['cache', 'artifacts', 'code', 'console'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveBottomTab(tab);
                  }}
                  className={`rounded-t px-3 py-1 text-xs font-medium ${
                    activeBottomTab === tab
                      ? 'bg-surface-secondary text-primary'
                      : 'text-tertiary hover:text-secondary'
                  }`}
                >
                  {tab === 'cache'
                    ? 'Cache'
                    : tab === 'artifacts'
                      ? 'Artifacts'
                      : tab === 'code'
                        ? 'Code'
                        : 'Console'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleToggleBottom}
              className="text-xs text-tertiary hover:text-primary"
            >
              ✕
            </button>
          </div>
          <ErrorBoundary label="bottom panel">
            {activeBottomTab === 'cache' && <CacheTray />}
            {activeBottomTab === 'artifacts' && <ArtifactPanel />}
            {activeBottomTab === 'code' && (
              <div className="h-64">
                <CodeViewer code={code} blockMappings={blockMappings} isLoading={codeLoading} />
              </div>
            )}
            {activeBottomTab === 'console' && <ConsolePanel />}
          </ErrorBoundary>
        </div>
      )}

      {!bottomOpen && (
        <button
          type="button"
          onClick={handleToggleBottom}
          className="border-t border-default bg-surface-secondary px-3 py-1 text-xs text-tertiary hover:text-primary"
        >
          ▲ Panels
        </button>
      )}

      {/* ---- Settings Modal Overlay ---- */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <SettingsPage onClose={handleCloseSettings} />
        </div>
      )}
    </div>
  );
};
