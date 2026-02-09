import { z } from 'zod';

import type { FlowGraph, Port } from '../graph';

// ============================================================
//  AI Request/Response Types
// ============================================================

export interface AIBlockGenRequest {
  moduleName: string;
  context: FlowGraph;
  language: 'python' | 'javascript';
}

export interface AIBlockGenResponse {
  ports: Port[];
  description: string;
  suggestedConnections: Array<{
    fromPortId: string;
    toNodeId: string;
    toPortId: string;
  }>;
  confidence: number;
}

export interface AIValidationRequest {
  sourcePort: Port;
  targetPort: Port;
  context: FlowGraph;
}

export interface AIValidationResponse {
  valid: boolean;
  level: 'error' | 'warning' | 'ok';
  message: string;
  reasoning: string;
  suggestedFix?: {
    description: string;
    autoApplicable: boolean;
  };
}

export interface AINLRequest {
  prompt: string;
  context: FlowGraph;
  userPreferences?: Record<string, unknown>;
}

export interface AIAnalysisRequest {
  graph: FlowGraph;
  analysisType: 'health' | 'optimization' | 'data-shape';
}

export interface AIAnalysisResponse {
  issues: Array<{
    severity: 'error' | 'warning' | 'info';
    nodeId?: string;
    edgeId?: string;
    message: string;
    suggestedFix?: string;
  }>;
  score: number;
}

export interface AICodeGenRequest {
  graph: FlowGraph;
  targetNodeIds?: string[];
}

// ============================================================
//  The AIProvider Interface (THE Abstraction)
// ============================================================

export interface AIProvider {
  readonly id: string;
  readonly name: string;
  readonly tier: 'cloud' | 'local';
  readonly costPerToken: number;

  generateBlock(req: AIBlockGenRequest): Promise<AIBlockGenResponse>;
  validateConnection(req: AIValidationRequest): Promise<AIValidationResponse>;
  generatePipeline(req: AINLRequest): Promise<FlowGraph>;
  analyzePipeline(req: AIAnalysisRequest): Promise<AIAnalysisResponse>;
  generateCode(req: AICodeGenRequest): Promise<string>;
}

// ============================================================
//  Zod Schemas for AI Types
// ============================================================

export const AIBlockGenRequestSchema = z.object({
  moduleName: z.string().min(1),
  context: z.unknown(), // FlowGraphSchema is heavy; validate at call site
  language: z.enum(['python', 'javascript']),
});

export const AIBlockGenResponseSchema = z.object({
  ports: z.array(z.unknown()), // Validated against PortSchema at call site
  description: z.string(),
  suggestedConnections: z.array(
    z.object({
      fromPortId: z.string(),
      toNodeId: z.string(),
      toPortId: z.string(),
    }),
  ),
  confidence: z.number().min(0).max(1),
});

export const AIValidationResponseSchema = z.object({
  valid: z.boolean(),
  level: z.enum(['error', 'warning', 'ok']),
  message: z.string(),
  reasoning: z.string(),
  suggestedFix: z
    .object({
      description: z.string(),
      autoApplicable: z.boolean(),
    })
    .optional(),
});
