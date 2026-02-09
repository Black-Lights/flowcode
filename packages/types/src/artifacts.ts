import { z } from 'zod';

// ============================================================
//  Artifact Const Objects
// ============================================================

export const ARTIFACT_TYPE = {
  PLAN: 'plan',
  VALIDATION_REPORT: 'validation-report',
  DATA_SHAPE: 'data-shape',
  CODE_PREVIEW: 'code-preview',
  EXECUTION_SUMMARY: 'execution-summary',
  CONFIDENCE_SCORE: 'confidence-score',
} as const;

export type ArtifactType = (typeof ARTIFACT_TYPE)[keyof typeof ARTIFACT_TYPE];

export const ARTIFACT_STATUS = {
  PENDING: 'pending',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;

export type ArtifactStatus = (typeof ARTIFACT_STATUS)[keyof typeof ARTIFACT_STATUS];

// ============================================================
//  Base Artifact Interface
// ============================================================

export interface Artifact {
  id: string;
  type: ArtifactType;
  createdAt: string;
  relatedNodeIds: string[];
  relatedEdgeIds: string[];
  status: ArtifactStatus;
}

// ============================================================
//  Specific Artifact Types
// ============================================================

export interface PlanStep {
  stepNumber: number;
  description: string;
  toolName: string;
  status: 'pending' | 'in-progress' | 'completed' | 'failed';
}

export interface PlanArtifact extends Artifact {
  type: 'plan';
  data: {
    steps: PlanStep[];
    reasoning: string;
    estimatedBlocks: number;
    estimatedConnections: number;
  };
}

export interface ValidationReportArtifact extends Artifact {
  type: 'validation-report';
  data: {
    edgeId: string;
    level: 'ok' | 'warning' | 'error';
    message: string;
    reasoning: string;
    suggestedFix?: string;
  };
}

export interface DataShapeArtifact extends Artifact {
  type: 'data-shape';
  data: {
    edgeId: string;
    predictedType: string;
    predictedColumns?: string[];
    predictedRowCount?: number;
    confidence: number;
  };
}

export interface CodePreviewArtifact extends Artifact {
  type: 'code-preview';
  data: {
    code: string;
    language: string;
    blockMappings: Array<{
      nodeId: string;
      startLine: number;
      endLine: number;
    }>;
  };
}

export interface ExecutionSummaryArtifact extends Artifact {
  type: 'execution-summary';
  data: {
    totalDurationMs: number;
    blocks: Array<{
      nodeId: string;
      durationMs: number;
      memoryMb: number;
      status: 'success' | 'error';
      error?: string;
    }>;
    actualDataShapes: Array<{
      edgeId: string;
      actualType: string;
      matchesPrediction: boolean;
    }>;
  };
}

export interface ConfidenceScoreArtifact extends Artifact {
  type: 'confidence-score';
  data: {
    nodeId: string;
    score: number;
    factors: Array<{
      factor: string;
      impact: 'positive' | 'negative';
      detail: string;
    }>;
  };
}

/** Union type for all artifact variants. */
export type AnyArtifact =
  | PlanArtifact
  | ValidationReportArtifact
  | DataShapeArtifact
  | CodePreviewArtifact
  | ExecutionSummaryArtifact
  | ConfidenceScoreArtifact;

// ============================================================
//  Zod Schemas
// ============================================================

export const ArtifactBaseSchema = z.object({
  id: z.string(),
  type: z.enum([
    'plan',
    'validation-report',
    'data-shape',
    'code-preview',
    'execution-summary',
    'confidence-score',
  ]),
  createdAt: z.string().datetime(),
  relatedNodeIds: z.array(z.string()),
  relatedEdgeIds: z.array(z.string()),
  status: z.enum(['pending', 'completed', 'failed']),
});

export const PlanStepSchema = z.object({
  stepNumber: z.number().int().positive(),
  description: z.string(),
  toolName: z.string(),
  status: z.enum(['pending', 'in-progress', 'completed', 'failed']),
});

export const PlanArtifactSchema = ArtifactBaseSchema.extend({
  type: z.literal('plan'),
  data: z.object({
    steps: z.array(PlanStepSchema),
    reasoning: z.string(),
    estimatedBlocks: z.number().int().nonnegative(),
    estimatedConnections: z.number().int().nonnegative(),
  }),
});

export const ValidationReportArtifactSchema = ArtifactBaseSchema.extend({
  type: z.literal('validation-report'),
  data: z.object({
    edgeId: z.string(),
    level: z.enum(['ok', 'warning', 'error']),
    message: z.string(),
    reasoning: z.string(),
    suggestedFix: z.string().optional(),
  }),
});

export const DataShapeArtifactSchema = ArtifactBaseSchema.extend({
  type: z.literal('data-shape'),
  data: z.object({
    edgeId: z.string(),
    predictedType: z.string(),
    predictedColumns: z.array(z.string()).optional(),
    predictedRowCount: z.number().int().nonnegative().optional(),
    confidence: z.number().min(0).max(1),
  }),
});

export const CodePreviewArtifactSchema = ArtifactBaseSchema.extend({
  type: z.literal('code-preview'),
  data: z.object({
    code: z.string(),
    language: z.string(),
    blockMappings: z.array(
      z.object({
        nodeId: z.string(),
        startLine: z.number().int().nonnegative(),
        endLine: z.number().int().nonnegative(),
      }),
    ),
  }),
});

export const ExecutionSummaryArtifactSchema = ArtifactBaseSchema.extend({
  type: z.literal('execution-summary'),
  data: z.object({
    totalDurationMs: z.number().nonnegative(),
    blocks: z.array(
      z.object({
        nodeId: z.string(),
        durationMs: z.number().nonnegative(),
        memoryMb: z.number().nonnegative(),
        status: z.enum(['success', 'error']),
        error: z.string().optional(),
      }),
    ),
    actualDataShapes: z.array(
      z.object({
        edgeId: z.string(),
        actualType: z.string(),
        matchesPrediction: z.boolean(),
      }),
    ),
  }),
});

export const ConfidenceScoreArtifactSchema = ArtifactBaseSchema.extend({
  type: z.literal('confidence-score'),
  data: z.object({
    nodeId: z.string(),
    score: z.number().min(0).max(100),
    factors: z.array(
      z.object({
        factor: z.string(),
        impact: z.enum(['positive', 'negative']),
        detail: z.string(),
      }),
    ),
  }),
});
