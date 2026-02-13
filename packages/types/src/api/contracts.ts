import { z } from 'zod';

// ============================================================
//  Generic API Response Wrappers
// ============================================================

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

// ============================================================
//  WebSocket Message Types
// ============================================================

export const WS_MESSAGE_TYPE = {
  EXECUTION_START: 'execution:start',
  EXECUTION_OUTPUT: 'execution:output',
  EXECUTION_ERROR: 'execution:error',
  EXECUTION_COMPLETE: 'execution:complete',
  AGENT_STEP: 'agent:step',
  AGENT_PLAN: 'agent:plan',
  AGENT_ARTIFACT: 'agent:artifact',
  AGENT_COMPLETE: 'agent:complete',
} as const;

export type WsMessageType = (typeof WS_MESSAGE_TYPE)[keyof typeof WS_MESSAGE_TYPE];

export interface WsMessage {
  type: WsMessageType;
  payload: unknown;
}

export const WsMessageSchema = z.object({
  type: z.string(),
  payload: z.unknown(),
});

// ============================================================
//  Project CRUD Schemas
// ============================================================

export const CreateProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).default(''),
  language: z.enum(['python', 'javascript']).default('python'),
});

export const UpdateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
});
