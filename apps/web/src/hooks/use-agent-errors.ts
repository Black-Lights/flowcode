// apps/web/src/hooks/use-agent-errors.ts
//
// Bridge between agent execution state and the toast notification
// system.  Subscribes to agent-store and fires user-friendly toasts
// for failures, timeouts, and quota errors.

import { useEffect, useRef } from 'react';

import type { ExecutionStatus } from '../stores/agent-store';
import { useAgentStore } from '../stores/agent-store';
import { useUiStore } from '../stores/ui-store';

// ============================================================
//  Constants
// ============================================================

/** Time (ms) before we show a "taking longer than expected" toast. */
const TIMEOUT_THRESHOLD_MS = 30_000;

const AGENT_ERROR_MESSAGES = {
  GENERIC_FAILURE: 'Something went wrong while building the pipeline. Please try again.',
  TIMEOUT_WARNING: 'The agent is taking longer than expected. Hang tight or cancel.',
  QUOTA_EXCEEDED: 'You have reached your AI credit limit. Upgrade your plan to continue.',
  WS_DISCONNECTED: 'Lost connection to the server. Attempting to reconnect.',
  EMPTY_INPUT: 'Please describe the pipeline you want to build.',
  SHORT_INPUT: 'Please provide a more detailed description (at least 5 characters).',
} as const;

type AgentErrorKey = keyof typeof AGENT_ERROR_MESSAGES;

// ============================================================
//  Hook
// ============================================================

/**
 * Monitors agent execution state and surfaces errors as toast
 * notifications.  Mount once at the app-shell level.
 */
export const useAgentErrors = () => {
  const executionStatus = useAgentStore((s) => s.executionStatus);
  const isActive = useAgentStore((s) => s.isActive);
  const addToast = useUiStore((s) => s.addToast);

  const prevStatusRef = useRef<ExecutionStatus>('idle');
  const timeoutIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── React to execution status changes ─────────────────────
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = executionStatus;

    // Transition to running → start timeout timer
    if (executionStatus === 'running' && prev !== 'running') {
      timeoutIdRef.current = setTimeout(() => {
        // Only warn if still running
        if (useAgentStore.getState().executionStatus === 'running') {
          addToast({
            type: 'warning',
            message: AGENT_ERROR_MESSAGES.TIMEOUT_WARNING,
            durationMs: 8_000,
          });
        }
      }, TIMEOUT_THRESHOLD_MS);
    }

    // Transition away from running → clear timeout
    if (executionStatus !== 'running' && prev === 'running' && timeoutIdRef.current) {
      clearTimeout(timeoutIdRef.current);
      timeoutIdRef.current = null;
    }

    // Transition to failed → show error toast
    if (executionStatus === 'failed' && prev !== 'failed') {
      addToast({
        type: 'error',
        message: AGENT_ERROR_MESSAGES.GENERIC_FAILURE,
        durationMs: 6_000,
      });
    }

    // Transition to completed → success toast
    if (executionStatus === 'completed' && prev !== 'completed') {
      addToast({
        type: 'success',
        message: 'Pipeline built successfully!',
        durationMs: 4_000,
      });
    }
  }, [executionStatus, addToast]);

  // ── Cleanup on unmount ────────────────────────────────────
  useEffect(() => {
    return () => {
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current);
      }
    };
  }, []);

  return { isActive, executionStatus };
};

// ============================================================
//  Utility: validate NL input before submission
// ============================================================

interface ValidationResult {
  readonly valid: boolean;
  readonly errorKey?: AgentErrorKey;
}

const MIN_INPUT_LENGTH = 5;

export const validateAgentInput = (input: string): ValidationResult => {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return { valid: false, errorKey: 'EMPTY_INPUT' };
  }
  if (trimmed.length < MIN_INPUT_LENGTH) {
    return { valid: false, errorKey: 'SHORT_INPUT' };
  }
  return { valid: true };
};

export { AGENT_ERROR_MESSAGES, TIMEOUT_THRESHOLD_MS };
export type { AgentErrorKey };
