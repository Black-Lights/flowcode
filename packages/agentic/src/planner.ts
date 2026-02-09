import type { AgentContext, PlanArtifact } from '@flowcode/types';
import { AIServiceError } from '@flowcode/types';

/**
 * Breaks a natural-language request into an ordered list of plan steps.
 *
 * @throws AIServiceError — always in Phase 0 (not yet implemented).
 */
export function createPlan(_request: string, _context: AgentContext): Promise<PlanArtifact> {
  return Promise.reject(
    new AIServiceError('Not implemented — Phase 2A', {
      component: 'planner',
      method: 'createPlan',
    }),
  );
}
