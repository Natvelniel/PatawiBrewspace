import { describe, expect, it } from 'vitest';
import { getClientIp, parseJsonBody } from '@/lib/services/request-context';

describe('getClientIp header precedence', () => {
  it('prefers x-vercel-forwarded-for only when running on Vercel', () => {
    const prevVercel = process.env.VERCEL;
    const prevTrust = process.env.TRUST_PROXY_HEADERS;
    try {
      const request = new Request('http://localhost/api/orders', {
        headers: {
          'x-forwarded-for': '203.0.113.99, 10.0.0.1',
          'x-real-ip': '198.51.100.20',
          'x-vercel-forwarded-for': '192.0.2.44, 192.0.2.1',
        },
      });

      delete process.env.VERCEL;
      delete process.env.TRUST_PROXY_HEADERS;
      expect(getClientIp(request)).toBe('10.0.0.1');

      process.env.TRUST_PROXY_HEADERS = 'true';
      expect(getClientIp(request)).toBe('198.51.100.20');

      process.env.VERCEL = '1';
      expect(getClientIp(request)).toBe('192.0.2.44');
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevTrust === undefined) delete process.env.TRUST_PROXY_HEADERS;
      else process.env.TRUST_PROXY_HEADERS = prevTrust;
    }
  });

  it('prefers x-real-ip over x-forwarded-for only when proxy headers are trusted', () => {
    const prevTrust = process.env.TRUST_PROXY_HEADERS;
    const prevVercel = process.env.VERCEL;
    try {
      delete process.env.VERCEL;
      const request = new Request('http://localhost/api/orders', {
        headers: {
          'x-forwarded-for': '203.0.113.99',
          'x-real-ip': '198.51.100.20',
        },
      });

      delete process.env.TRUST_PROXY_HEADERS;
      expect(getClientIp(request)).toBe('203.0.113.99');

      process.env.TRUST_PROXY_HEADERS = 'true';
      expect(getClientIp(request)).toBe('198.51.100.20');
    } finally {
      if (prevTrust === undefined) delete process.env.TRUST_PROXY_HEADERS;
      else process.env.TRUST_PROXY_HEADERS = prevTrust;
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
    }
  });

  it('falls back to rightmost x-forwarded-for hop appended by proxy, then unknown when empty', () => {
    const forwardedReq = new Request('http://localhost/api/orders', {
      headers: {
        'x-forwarded-for': ' 203.0.113.99 , 198.51.100.77 ',
      },
    });
    expect(getClientIp(forwardedReq)).toBe('198.51.100.77');

    const emptyReq = new Request('http://localhost/api/orders', {
      headers: {
        'x-vercel-forwarded-for': '   ',
        'x-real-ip': '  ',
        'x-forwarded-for': ' , ',
      },
    });
    expect(getClientIp(emptyReq)).toBe('unknown');
  });
});

describe('parseJsonBody streaming limit', () => {
  it('rejects oversized streamed JSON without relying on Content-Length header', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify({ data: 'x'.repeat(256) })));
        controller.close();
      },
    });
    const req = new Request('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: stream,
      duplex: 'half',
    } as RequestInit);

    const parsed = await parseJsonBody(req, 64);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error).toMatch(/melebihi batas/i);
    }
  });
});
