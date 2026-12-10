import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getSqlMock } = vi.hoisted(() => ({
  getSqlMock: vi.fn(),
}));

vi.mock('@/lib/db/client', () => ({
  getSql: getSqlMock,
}));

import { checkDatabaseHealth } from '@/lib/db/health';
import { dynamic, GET } from '@/app/api/health/route';

describe('checkDatabaseHealth', () => {
  it('returns 200 ok when SELECT 1 succeeds', async () => {
    const res = await checkDatabaseHealth(async () => [{ '?column?': 1 }]);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      status: 'ok',
      db: 'connected',
    });
  });

  it('returns 503 degraded when DB query throws', async () => {
    const res = await checkDatabaseHealth(async () => {
      throw new Error('connection refused');
    });
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({
      status: 'degraded',
      db: 'unreachable',
    });
  });
});

describe('GET /api/health', () => {
  beforeEach(() => {
    getSqlMock.mockReset();
  });

  it('forces dynamic rendering', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns 200 ok when SELECT 1 via getSql succeeds', async () => {
    const sqlTag = vi.fn<(...args: unknown[]) => Promise<unknown[]>>(async () => [
      { '?column?': 1 },
    ]);
    getSqlMock.mockReturnValue(sqlTag);

    const res = await GET();

    expect(getSqlMock).toHaveBeenCalledTimes(1);
    expect(sqlTag).toHaveBeenCalledTimes(1);
    expect(sqlTag.mock.calls[0]?.[0]).toEqual(['SELECT 1']);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      status: 'ok',
      db: 'connected',
    });
  });

  it('returns 503 degraded when SELECT 1 rejects', async () => {
    const sqlTag = vi.fn(async () => {
      throw new Error('pool exhausted');
    });
    getSqlMock.mockReturnValue(sqlTag);

    const res = await GET();

    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({
      status: 'degraded',
      db: 'unreachable',
    });
  });

  it('returns 503 degraded when getSql throws before querying', async () => {
    getSqlMock.mockImplementation(() => {
      throw new Error('Invalid environment configuration');
    });

    const res = await GET();

    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toEqual({
      status: 'degraded',
      db: 'unreachable',
    });
  });
});
