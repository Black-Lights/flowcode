// Agentic layer — ReAct loop, tools, artifacts, knowledge base

// Core
export { runReActLoop, MAX_ITERATIONS, STEP_TIMEOUT_MS } from './agent';
export { createPlan } from './planner';
export { executeStep } from './executor';
export type { Observation } from './observer';
export { observe } from './observer';
export { AI_TIER, selectTier } from './router';
export type { AiTier } from './router';

// Tool registry
export * from './tools/tool-registry';

// Tools
export { createBlockTool } from './tools/create-block';
export { removeBlockTool } from './tools/remove-block';
export { connectPortsTool } from './tools/connect-ports';
export { disconnectPortsTool } from './tools/disconnect-ports';
export { updateParametersTool } from './tools/update-parameters';
export { validateConnectionTool } from './tools/validate-connection';
export { validatePipelineTool } from './tools/validate-pipeline';
export { generateCodeTool } from './tools/generate-code';
export { predictDataShapeTool } from './tools/predict-data-shape';
export { suggestFixTool } from './tools/suggest-fix';
export { searchModulesTool } from './tools/search-modules';
export { knowledgeBaseTool } from './tools/knowledge-base';

// Artifacts
export { createPlanArtifact } from './artifacts/plan-artifact';
export { createValidationReport } from './artifacts/validation-report';
export { createDataShapeArtifact } from './artifacts/data-shape-artifact';
export { createCodePreviewArtifact } from './artifacts/code-preview-artifact';
export { createExecutionSummary } from './artifacts/execution-summary';
export { createConfidenceScore } from './artifacts/confidence-score';

// Knowledge
export type { KnowledgeEntry, KnowledgeStore } from './knowledge/knowledge-store';
export { createKnowledgeStore } from './knowledge/knowledge-store';
export type { ExtractedPattern } from './knowledge/pattern-extractor';
export { extractPatterns } from './knowledge/pattern-extractor';
export type { AppliedPattern } from './knowledge/pattern-applier';
export { applyPatterns } from './knowledge/pattern-applier';
