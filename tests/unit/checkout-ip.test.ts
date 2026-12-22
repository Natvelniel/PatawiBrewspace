import { describe, expect, it } from 'vitest';
import { getClientIp } from '@/lib/services/request-context';

describe('getClientIp header precedence', () => {
  it('prefers x-vercel-forwarded-for only when running on Vercel', () => {
    const prev = process.env.VERCEL;
    try {
      const request = new Request('http://localhost/api/orders', {
        headers: {
          'x-forwarded-for': '203.0.113.99, 10.0.0.1',
          'x-real-ip': '198.51.100.20',
          'x-vercel-forwarded-for': '192.0.2.44, 192.0.2.1',
        },
      });

      delete process.env.VERCEL;
      expect(getClientIp(request)).toBe('198.51.100.20');

      process.env.VERCEL = '1';
      expect(getClientIp(request)).toBe('192.0.2.44');
    } finally {
      if (prev === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prev;
    }
  });

  it('prefers x-real-ip over x-forwarded-for when x-vercel-forwarded-for is absent', () => {
    const request = new Request('http://localhost/api/orders', {
      headers: {
        'x-forwarded-for': '203.0.113.99',
        'x-real-ip': '198.51.100.20',
      },
    });

    expect(getClientIp(request)).toBe('198.51.100.20');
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
