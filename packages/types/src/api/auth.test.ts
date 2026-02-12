import { describe, expect, it } from 'vitest';

import {
  AuthSessionSchema,
  AuthStateSchema,
  CreateApiKeyRequestSchema,
  FlowCodeUserSchema,
  UserApiKeyDisplaySchema,
} from './auth';

describe('auth schemas', () => {
  it('validates a valid FlowCodeUser', () => {
    const user = {
      id: 'abc1234567',
      email: 'test@example.com',
      name: 'Test User',
      avatarUrl: null,
      tier: 'free',
      role: 'user',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(FlowCodeUserSchema.parse(user)).toEqual(user);
  });

  it('rejects invalid tier', () => {
    const user = {
      id: 'abc1234567',
      email: 'test@example.com',
      name: null,
      avatarUrl: null,
      tier: 'ultra',
      role: 'user',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(() => FlowCodeUserSchema.parse(user)).toThrow();
  });

  it('rejects invalid email in FlowCodeUser', () => {
    const user = {
      id: 'abc1234567',
      email: 'not-an-email',
      name: null,
      avatarUrl: null,
      tier: 'free',
      role: 'user',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(() => FlowCodeUserSchema.parse(user)).toThrow();
  });

  it('validates AuthSession', () => {
    const session = {
      user: {
        id: 'abc1234567',
        email: 'test@example.com',
        name: 'Test',
        avatarUrl: null,
        tier: 'pro',
        role: 'user',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      sessionId: 'sess_12345',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    };
    expect(AuthSessionSchema.parse(session)).toEqual(session);
  });

  it('rejects AuthSession without sessionId', () => {
    const session = {
      user: {
        id: 'abc1234567',
        email: 'test@example.com',
        name: 'Test',
        avatarUrl: null,
        tier: 'pro',
        role: 'user',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      sessionId: '',
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    };
    expect(() => AuthSessionSchema.parse(session)).toThrow();
  });

  it('validates CreateApiKeyRequest', () => {
    const req = { provider: 'claude', apiKey: 'sk-ant-api03-xxxxx' };
    expect(CreateApiKeyRequestSchema.parse(req)).toEqual(req);
  });

  it('rejects short API key', () => {
    const req = { provider: 'claude', apiKey: 'short' };
    expect(() => CreateApiKeyRequestSchema.parse(req)).toThrow();
  });

  it('rejects invalid API key provider', () => {
    const req = { provider: 'unknown-provider', apiKey: 'sk-ant-api03-xxxxx' };
    expect(() => CreateApiKeyRequestSchema.parse(req)).toThrow();
  });

  it('validates UserApiKeyDisplay', () => {
    const key = {
      id: 'key1234567',
      provider: 'openai',
      keyHint: '...xK7q',
      createdAt: new Date().toISOString(),
    };
    expect(UserApiKeyDisplaySchema.parse(key)).toEqual(key);
  });

  it('validates AuthState with null user', () => {
    const state = { user: null, isAuthenticated: false, isLoading: true };
    expect(AuthStateSchema.parse(state)).toEqual(state);
  });

  it('validates AuthState with user', () => {
    const state = {
      user: {
        id: 'abc1234567',
        email: 'user@example.com',
        name: 'User',
        avatarUrl: 'https://example.com/avatar.png',
        tier: 'team',
        role: 'admin',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      isAuthenticated: true,
      isLoading: false,
    };
    expect(AuthStateSchema.parse(state)).toEqual(state);
  });

  it('validates all tier values', () => {
    const tiers = ['free', 'pro', 'team', 'self-hosted'] as const;
    for (const tier of tiers) {
      const user = {
        id: 'abc1234567',
        email: 'test@example.com',
        name: null,
        avatarUrl: null,
        tier,
        role: 'user',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      expect(FlowCodeUserSchema.parse(user)).toEqual(user);
    }
  });
});
