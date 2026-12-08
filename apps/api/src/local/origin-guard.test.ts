import { describe, expect, it } from 'vitest';

import { checkRequestOrigin } from './origin-guard';

const options = { allowedOrigins: ['http://localhost:5173', 'http://127.0.0.1:5173'] };

function allowed(headers: Record<string, string>): boolean {
  return checkRequestOrigin(headers, options).allowed;
}

describe('checkRequestOrigin', () => {
  it('should allow the web app calling through its own dev server', () => {
    // Same-origin GET through the Vite proxy: no Origin, the browser marks it same-origin.
    expect(allowed({ host: 'localhost:3001', 'sec-fetch-site': 'same-origin' })).toBe(true);
    // PUT and DELETE carry the Origin header.
    expect(allowed({ host: 'localhost:3001', origin: 'http://localhost:5173' })).toBe(true);
    expect(allowed({ host: '127.0.0.1:3001', origin: 'http://127.0.0.1:5173/' })).toBe(true);
    expect(allowed({ host: 'LOCALHOST:3001', origin: 'HTTP://LOCALHOST:5173' })).toBe(true);
  });

  it('should allow a program that is not a browser', () => {
    expect(allowed({ host: '127.0.0.1:3001' })).toBe(true);
    expect(allowed({ host: '[::1]:3001' })).toBe(true);
    expect(allowed({ host: 'localhost' })).toBe(true);
  });

  it('should allow an address the user typed into the browser', () => {
    expect(allowed({ host: 'localhost:3001', 'sec-fetch-site': 'none' })).toBe(true);
  });

  it('should refuse a request from another origin', () => {
    expect(allowed({ host: 'localhost:3001', origin: 'https://evil.example' })).toBe(false);
    // Another app on this machine is still not the web app.
    expect(allowed({ host: 'localhost:3001', origin: 'http://localhost:8080' })).toBe(false);
    // Sandboxed frames and file:// pages send the literal string "null".
    expect(allowed({ host: 'localhost:3001', origin: 'null' })).toBe(false);
    expect(allowed({ host: 'localhost:3001', origin: 'http://localhost:5173.evil.example' })).toBe(
      false,
    );
  });

  it('should refuse a cross-site request that carries no Origin header', () => {
    // An <img> or <script> tag on another site.
    expect(allowed({ host: 'localhost:3001', 'sec-fetch-site': 'cross-site' })).toBe(false);
    // Another port of this machine is the same site but not the same origin.
    expect(allowed({ host: 'localhost:3001', 'sec-fetch-site': 'same-site' })).toBe(false);
  });

  it('should refuse a host that is not this machine', () => {
    // DNS rebinding: the page's own domain resolves to 127.0.0.1.
    expect(allowed({ host: 'evil.example:3001', 'sec-fetch-site': 'same-origin' })).toBe(false);
    expect(allowed({ host: 'localhost.evil.example' })).toBe(false);
    expect(allowed({ host: '192.168.1.20:3001' })).toBe(false);
    expect(allowed({})).toBe(false);
  });

  it('should say why a request was refused', () => {
    const verdict = checkRequestOrigin(
      { host: 'localhost:3001', origin: 'https://evil.example' },
      options,
    );
    expect(verdict).toEqual({ allowed: false, reason: 'The Origin header is not the web app' });
  });
});
