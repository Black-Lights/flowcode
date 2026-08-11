// Agentic layer — ReAct loop, tools, artifacts, knowledge base

// Core
export { MAX_ITERATIONS, STEP_TIMEOUT_MS, runReActLoop } from './agent';
export type { AgentEvent, AgentLoopResult, OnAgentEvent, ReActLoopParams } from './agent';
export { executeStep } from './executor';
export { observe, observeAI, observeRuleBased } from './observer';
export type { Observation } from './observer';
export {
  createAIPlan,
  createPlan,
  createRefinementPlan,
  createRuleBasedPlan,
  matchWorkspaceFiles,
} from './planner';
export type { AgentPlan, FileMatch, PlanStep, RefinementPatch, RefinementPlan } from './planner';
export {
  AI_TASK_TYPE,
  AI_TIER,
  isCloudOnly,
  isMediumComplexity,
  isRuleBasedTask,
  selectTier,
} from './router';
export type { AiTaskType, AiTier, RouterContext } from './router';

// Tool registry
export * from './tools/tool-registry';

// Tools
export { connectPortsTool } from './tools/connect-ports';
export {
  calculateConfidence,
  createBlockInputSchema,
  createBlockOutputSchema,
  createCreateBlockTool,
} from './tools/create-block';
export { disconnectPortsTool } from './tools/disconnect-ports';
export { generateCodeTool } from './tools/generate-code';
export { createKnowledgeBaseTool, knowledgeBaseTool } from './tools/knowledge-base';
export { predictDataShapeTool } from './tools/predict-data-shape';
export { removeBlockTool } from './tools/remove-block';
export { createSearchModulesTool, searchModulesTool } from './tools/search-modules';
export type { SearchModulesDeps } from './tools/search-modules';
export {
  createSuggestFixTool,
  suggestFixInputSchema,
  suggestFixOutputSchema,
  suggestFixTool,
} from './tools/suggest-fix';
export type { SuggestFixDeps } from './tools/suggest-fix';
export { updateParametersTool } from './tools/update-parameters';
export {
  createValidateConnectionTool,
  validateConnectionInputSchema,
  validateConnectionOutputSchema,
  validateConnectionTool,
} from './tools/validate-connection';
export type { ValidateConnectionDeps } from './tools/validate-connection';
export { validatePipelineTool } from './tools/validate-pipeline';

// Artifacts
export { createCodePreviewArtifact } from './artifacts/code-preview-artifact';
export { createConfidenceScore, getConfidenceBadgeColor } from './artifacts/confidence-score';
export { createDataShapeArtifact } from './artifacts/data-shape-artifact';
export { createExecutionSummary } from './artifacts/execution-summary';
export { createPlanArtifact } from './artifacts/plan-artifact';
export { createValidationReport } from './artifacts/validation-report';

// Knowledge
export { createInMemoryKnowledgeStore, feedExecutionResults } from './knowledge/execution-feed';
export type { ExecutionPatternType } from './knowledge/execution-feed';
export {
  KNOWLEDGE_PATTERN_TYPE,
  createKnowledgeEntry,
  createKnowledgeStore,
} from './knowledge/knowledge-store';
export type {
  KnowledgeEntry,
  KnowledgePatternType,
  KnowledgeStore,
} from './knowledge/knowledge-store';
export { applyPatterns } from './knowledge/pattern-applier';
export type { AppliedPattern } from './knowledge/pattern-applier';
export { extractPatterns } from './knowledge/pattern-extractor';
export type { ExtractedPattern } from './knowledge/pattern-extractor';
