import { describe, expect, it } from 'vitest';

import {
  ConfidenceScoreArtifactSchema,
  PlanArtifactSchema,
  ValidationReportArtifactSchema,
  DataShapeArtifactSchema,
  CodePreviewArtifactSchema,
  ExecutionSummaryArtifactSchema,
} from './artifacts';
import { createTestConfidenceArtifact, createTestPlanArtifact } from './test-utils/factories';

describe('PlanArtifactSchema', () => {
  it('should parse a valid plan artifact', () => {
    const artifact = createTestPlanArtifact();
    const result = PlanArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  it('should reject a plan with negative stepNumber', () => {
    const artifact = createTestPlanArtifact();
    const firstStep = artifact.data.steps[0];
    if (firstStep) {
      firstStep.stepNumber = -1;
    }
    const result = PlanArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(false);
  });
});

describe('ConfidenceScoreArtifactSchema', () => {
  it('should parse a valid confidence artifact', () => {
    const artifact = createTestConfidenceArtifact();
    const result = ConfidenceScoreArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  it('should reject a score above 100', () => {
    const artifact = createTestConfidenceArtifact();
    artifact.data.score = 101;
    const result = ConfidenceScoreArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(false);
  });

  it('should reject a score below 0', () => {
    const artifact = createTestConfidenceArtifact();
    artifact.data.score = -5;
    const result = ConfidenceScoreArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(false);
  });
});

describe('ValidationReportArtifactSchema', () => {
  it('should parse a valid validation report', () => {
    const artifact = {
      id: 'art_test12345',
      type: 'validation-report' as const,
      createdAt: new Date().toISOString(),
      relatedNodeIds: [],
      relatedEdgeIds: ['edge1'],
      status: 'completed' as const,
      data: {
        edgeId: 'edge1',
        level: 'ok' as const,
        message: 'Connection is valid',
        reasoning: 'Types match',
      },
    };
    const result = ValidationReportArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(true);
  });
});

describe('DataShapeArtifactSchema', () => {
  it('should parse a valid data shape artifact', () => {
    const artifact = {
      id: 'art_test12345',
      type: 'data-shape' as const,
      createdAt: new Date().toISOString(),
      relatedNodeIds: [],
      relatedEdgeIds: ['edge1'],
      status: 'completed' as const,
      data: {
        edgeId: 'edge1',
        predictedType: 'DataFrame',
        predictedColumns: ['col1', 'col2'],
        predictedRowCount: 100,
        confidence: 0.85,
      },
    };
    const result = DataShapeArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(true);
  });

  it('should reject confidence above 1', () => {
    const artifact = {
      id: 'art_test12345',
      type: 'data-shape' as const,
      createdAt: new Date().toISOString(),
      relatedNodeIds: [],
      relatedEdgeIds: [],
      status: 'completed' as const,
      data: {
        edgeId: 'edge1',
        predictedType: 'DataFrame',
        confidence: 1.5,
      },
    };
    const result = DataShapeArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(false);
  });
});

describe('CodePreviewArtifactSchema', () => {
  it('should parse a valid code preview artifact', () => {
    const artifact = {
      id: 'art_test12345',
      type: 'code-preview' as const,
      createdAt: new Date().toISOString(),
      relatedNodeIds: ['node1'],
      relatedEdgeIds: [],
      status: 'completed' as const,
      data: {
        code: 'import pandas as pd\ndf = pd.read_csv("data.csv")',
        language: 'python',
        blockMappings: [{ nodeId: 'node1', startLine: 0, endLine: 1 }],
      },
    };
    const result = CodePreviewArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(true);
  });
});

describe('ExecutionSummaryArtifactSchema', () => {
  it('should parse a valid execution summary', () => {
    const artifact = {
      id: 'art_test12345',
      type: 'execution-summary' as const,
      createdAt: new Date().toISOString(),
      relatedNodeIds: [],
      relatedEdgeIds: [],
      status: 'completed' as const,
      data: {
        totalDurationMs: 1500,
        blocks: [
          { nodeId: 'node1', durationMs: 500, memoryMb: 128, status: 'success' as const },
          {
            nodeId: 'node2',
            durationMs: 1000,
            memoryMb: 256,
            status: 'error' as const,
            error: 'Out of memory',
          },
        ],
        actualDataShapes: [{ edgeId: 'edge1', actualType: 'DataFrame', matchesPrediction: true }],
      },
    };
    const result = ExecutionSummaryArtifactSchema.safeParse(artifact);
    expect(result.success).toBe(true);
  });
});
