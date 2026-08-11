import { useCallback, useEffect, useRef, useState } from 'react';

import type { FlowGraph } from '@flowcode/types';

import { useAgentErrors } from '../../hooks/use-agent-errors';
import { useAgentStream } from '../../hooks/use-agent-stream';
import { useAutoSave } from '../../hooks/use-auto-save';
import { useCodeGeneration } from '../../hooks/use-code-generation';
import { useEdgeValidation } from '../../hooks/use-edge-validation';
import { useExecutionArtifacts } from '../../hooks/use-execution-artifacts';
import { useKeyboardShortcuts } from '../../hooks/use-keyboard-shortcuts';
import { useResizeHandle } from '../../hooks/use-resize-handle';
import { useAgentStore } from '../../stores/agent-store';
import { useAuthStore } from '../../stores/auth-store';
import { useCanvasStore } from '../../stores/canvas-store';
import { useProjectStore } from '../../stores/project-store';
import { AgentProgressOverlay } from '../agent/AgentProgressOverlay';
import { CommandBar } from '../agent/CommandBar';
import { PipelinePreview } from '../agent/PipelinePreview';
import { PlanApprovalCard } from '../agent/PlanApprovalCard';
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
  const [planCardDismissed, setPlanCardDismissed] = useState(false);
  const selectedNodeIds = useCanvasStore((s) => s.selectedNodeIds);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const projectId = useProjectStore((s) => s.projectId);
  const projectName = useProjectStore((s) => s.projectName);

  // ── Agent store selectors ─────────────────────────────
  const agentPlan = useAgentStore((s) => s.plan);
  const agentAutonomy = useAgentStore((s) => s.autonomyLevel);
  const agentCompletedStepIds = useAgentStore((s) => s.completedSteps);
  const agentCurrentStepId = useAgentStore((s) => s.currentStepId);
  const agentStreamedBlocks = useAgentStore((s) => s.streamedBlocks);
  const agentPlanStatus = useAgentStore((s) => s.planStatus);

  // Reset plan card visibility when a new plan arrives
  const prevPlanIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (agentPlan && agentPlan.id !== prevPlanIdRef.current) {
      prevPlanIdRef.current = agentPlan.id;
      setPlanCardDismissed(false);
    }
  }, [agentPlan]);

  // ── Resizable panel hooks ──────────────────────────────
  const {
    size: leftWidth,
    handleProps: leftHandleProps,
    isDragging: isLeftDragging,
  } = useResizeHandle({ direction: 'horizontal', initialSize: 256, minSize: 180, maxSize: 480 });

  const {
    size: rightWidth,
    handleProps: rightHandleProps,
    isDragging: isRightDragging,
  } = useResizeHandle({
    direction: 'horizontal',
    initialSize: 288,
    minSize: 220,
    maxSize: 520,
    inverted: true,
  });

  const {
    size: bottomHeight,
    handleProps: bottomHandleProps,
    isDragging: isBottomDragging,
  } = useResizeHandle({
    direction: 'vertical',
    initialSize: 220,
    minSize: 100,
    maxSize: 600,
    inverted: true,
  });

  const isAnyDragging = isLeftDragging || isRightDragging || isBottomDragging;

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

    // Clear generated code when canvas is empty (console output is persisted per-project)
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

  // Surface agent errors as toast notifications
  useAgentErrors();

  // Connect to agent WebSocket when a session is active
  const agentSessionId = useAgentStore((s) => s.sessionId);
  const { approvePlan: wsApprovePlan, cancelSession: wsCancelSession } =
    useAgentStream(agentSessionId);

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

  // ── Agent plan callbacks ───────────────────────────────
  const handleApprovePlan = useCallback(() => {
    useAgentStore.getState().approvePlan();
    wsApprovePlan();
  }, [wsApprovePlan]);

  const handleModifyPlan = useCallback(() => {
    useAgentStore.getState().setPlanStatus('generating');
  }, []);

  const handleCancelPlan = useCallback(() => {
    useAgentStore.getState().reset();
    wsCancelSession();
  }, [wsCancelSession]);

  const handleDismissPlan = useCallback(() => {
    setPlanCardDismissed(true);
  }, []);

  return (
    <div className={`flex h-screen w-screen flex-col bg-surface ${className}`}>
      {/* ---- Toast notifications ---- */}
      <ToastContainer />

      {/* ---- AI Command Bar (floating overlay, Ctrl+K) ---- */}
      <CommandBar
        onSubmit={(input) => {
          const store = useAgentStore.getState();
          store.startSession(input);

          // Include current canvas state so the AI can reason about existing blocks
          const canvasState = useCanvasStore.getState();

          // Call server to create session, then update with real ID
          fetch('/api/v1/agent/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              goal: input,
              autonomyLevel: store.autonomyLevel,
              graphSnapshot: {
                nodes: canvasState.nodes,
                edges: canvasState.edges,
              },
            }),
          })
            .then((res) => res.json())
            .then((json: unknown) => {
              const body = json as { success: boolean; data?: { sessionId: string } };
              if (body.success && body.data?.sessionId) {
                useAgentStore.getState().setSessionId(body.data.sessionId);
              } else {
                useAgentStore.getState().setExecutionStatus('failed');
                useAgentStore.getState().endSession();
              }
            })
            .catch(() => {
              useAgentStore.getState().setExecutionStatus('failed');
              useAgentStore.getState().endSession();
            });
        }}
      />

      {/* ---- Agent: Plan approval card (floating, shows when plan exists) ---- */}
      {agentPlan &&
        !planCardDismissed &&
        (agentPlanStatus === 'pending-approval' || agentPlanStatus === 'approved') && (
          <div className="fixed right-8 top-20 z-40 w-80">
            <PlanApprovalCard
              plan={agentPlan}
              autonomyLevel={agentAutonomy}
              completedStepIds={agentCompletedStepIds}
              currentStepId={agentCurrentStepId}
              onApprove={handleApprovePlan}
              onModify={handleModifyPlan}
              onCancel={handleCancelPlan}
              onDismiss={handleDismissPlan}
            />
          </div>
        )}

      {/* ---- Agent: Progress overlay (fixed bottom center, self-hides) ---- */}
      <AgentProgressOverlay
        steps={agentPlan?.steps ?? []}
        completedStepIds={agentCompletedStepIds}
        currentStepId={agentCurrentStepId}
        onCancel={handleCancelPlan}
      />

      {/* ---- Agent: Pipeline preview bar (fixed bottom, shows on completion) ---- */}
      <PipelinePreview streamedBlocks={agentStreamedBlocks} />

      {/* ---- Top toolbar ---- */}
      <CanvasToolbar onOpenSettings={handleOpenSettings} />

      {/* ---- Main area (horizontal: left | canvas | right) ---- */}
      <div className="flex flex-1 overflow-hidden">
        {/* ---- Left sidebar: Modules / Files tabs ---- */}
        {leftOpen && (
          <>
            <aside
              className="flex shrink-0 flex-col border-r border-default bg-surface"
              style={{ width: leftWidth }}
            >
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
                  <ProjectList className="max-h-64 shrink-0 overflow-y-auto" />
                  <div className="border-t border-default" />
                  <div className="flex items-center px-3 py-1">
                    <span className="text-xs font-semibold text-secondary">Data Files</span>
                  </div>
                  <FileBrowser className="flex-1 overflow-hidden" />
                </div>
              )}
            </aside>
            {/* Left resize handle */}
            <div
              {...leftHandleProps}
              className={`w-1 shrink-0 cursor-col-resize transition-colors hover:bg-accent-primary/40 ${
                isLeftDragging ? 'bg-accent-primary/50' : 'bg-transparent'
              }`}
            />
          </>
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

        {/* ---- Center: Canvas + Bottom panel (vertical split) ---- */}
        <div className="relative flex flex-1 flex-col overflow-hidden">
          {/* Canvas */}
          <main className="relative flex-1">
            <CanvasView />
            {/* Overlay to prevent iframes from stealing mouse during drag */}
            {isAnyDragging && <div className="absolute inset-0 z-50" />}
          </main>

          {/* ---- Bottom: Tabbed Panel ---- */}
          {bottomOpen && (
            <>
              {/* Bottom resize handle */}
              <div
                {...bottomHandleProps}
                className={`h-1 shrink-0 cursor-row-resize transition-colors hover:bg-accent-primary/40 ${
                  isBottomDragging ? 'bg-accent-primary/50' : 'bg-transparent'
                }`}
              />
              <div
                className="shrink-0 border-t border-default bg-surface"
                style={{ height: bottomHeight }}
              >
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
                  <div className="h-[calc(100%-28px)] overflow-auto">
                    {activeBottomTab === 'cache' && <CacheTray />}
                    {activeBottomTab === 'artifacts' && <ArtifactPanel />}
                    {activeBottomTab === 'code' && (
                      <div className="h-full">
                        <CodeViewer
                          code={code}
                          blockMappings={blockMappings}
                          isLoading={codeLoading}
                        />
                      </div>
                    )}
                    {activeBottomTab === 'console' && <ConsolePanel />}
                  </div>
                </ErrorBoundary>
              </div>
            </>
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
        </div>

        {/* ---- Right sidebar: Property Editor ---- */}
        {rightOpen && (
          <>
            {/* Right resize handle */}
            <div
              {...rightHandleProps}
              className={`w-1 shrink-0 cursor-col-resize transition-colors hover:bg-accent-primary/40 ${
                isRightDragging ? 'bg-accent-primary/50' : 'bg-transparent'
              }`}
            />
            <aside
              className="flex shrink-0 flex-col border-l border-default bg-surface"
              style={{ width: rightWidth }}
            >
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
          </>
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

      {/* ---- Settings Modal Overlay ---- */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <SettingsPage onClose={handleCloseSettings} />
        </div>
      )}
    </div>
  );
};
