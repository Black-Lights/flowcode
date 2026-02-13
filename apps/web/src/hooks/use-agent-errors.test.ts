// apps/web/src/hooks/use-agent-errors.test.ts
//
// Tests for the agent error bridge — validateAgentInput, messages, constants.

import { describe, expect, it, beforeEach } from 'vitest';

import { useAgentStore } from '../stores/agent-store';
import { useUiStore } from '../stores/ui-store';

import { AGENT_ERROR_MESSAGES, TIMEOUT_THRESHOLD_MS, validateAgentInput } from './use-agent-errors';

describe('AGENT_ERROR_MESSAGES', () => {
  it('contains all required message keys', () => {
    expect(AGENT_ERROR_MESSAGES.GENERIC_FAILURE).toBeTruthy();
    expect(AGENT_ERROR_MESSAGES.TIMEOUT_WARNING).toBeTruthy();
    expect(AGENT_ERROR_MESSAGES.QUOTA_EXCEEDED).toBeTruthy();
    expect(AGENT_ERROR_MESSAGES.WS_DISCONNECTED).toBeTruthy();
    expect(AGENT_ERROR_MESSAGES.EMPTY_INPUT).toBeTruthy();
    expect(AGENT_ERROR_MESSAGES.SHORT_INPUT).toBeTruthy();
  });

  it('TIMEOUT_THRESHOLD_MS is at least 10 seconds', () => {
    expect(TIMEOUT_THRESHOLD_MS).toBeGreaterThanOrEqual(10_000);
  });
});

describe('validateAgentInput', () => {
  it('rejects empty strings', () => {
    const result = validateAgentInput('');
    expect(result.valid).toBe(false);
    expect(result.errorKey).toBe('EMPTY_INPUT');
  });

  it('rejects whitespace-only strings', () => {
    const result = validateAgentInput('   ');
    expect(result.valid).toBe(false);
    expect(result.errorKey).toBe('EMPTY_INPUT');
  });

  it('rejects strings shorter than 5 characters', () => {
    const result = validateAgentInput('Load');
    expect(result.valid).toBe(false);
    expect(result.errorKey).toBe('SHORT_INPUT');
  });

  it('accepts valid pipeline descriptions', () => {
    const result = validateAgentInput('Load CSV and train a model');
    expect(result.valid).toBe(true);
    expect(result.errorKey).toBeUndefined();
  });

  it('accepts exactly 5-char input', () => {
    const result = validateAgentInput('Hello');
    expect(result.valid).toBe(true);
  });
});

describe('agent error → toast bridge (store integration)', () => {
  beforeEach(() => {
    useAgentStore.getState().reset();
    // Clear toasts
    const { toasts, removeToast } = useUiStore.getState();
    for (const t of toasts) {
      removeToast(t.id);
    }
  });

  it('setExecutionStatus to failed can be observed', () => {
    useAgentStore.getState().setExecutionStatus('failed');
    expect(useAgentStore.getState().executionStatus).toBe('failed');
  });

  it('addToast appends a toast to the UI store', () => {
    useUiStore.getState().addToast({
      type: 'error',
      message: AGENT_ERROR_MESSAGES.GENERIC_FAILURE,
      durationMs: 6_000,
    });
    const toasts = useUiStore.getState().toasts;
    expect(toasts.length).toBeGreaterThanOrEqual(1);
    expect(toasts[toasts.length - 1]?.message).toBe(AGENT_ERROR_MESSAGES.GENERIC_FAILURE);
  });

  it('quota exceeded message mentions credit limit', () => {
    expect(AGENT_ERROR_MESSAGES.QUOTA_EXCEEDED).toContain('credit limit');
  });

  it('disconnect message mentions reconnect', () => {
    expect(AGENT_ERROR_MESSAGES.WS_DISCONNECTED).toContain('reconnect');
  });
});
