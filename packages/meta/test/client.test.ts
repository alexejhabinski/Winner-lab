import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { MetaApiError, MetaClient, normalizeAccountId, redactSecrets } from '../src/client';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function mockFetch(responses: Response[]) {
  const calls: { url: URL; init: RequestInit | undefined }[] = [];
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: new URL(String(input)), init });
    const next = responses.shift();
    if (!next) throw new Error('no more mocked responses');
    return next;
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

describe('MetaClient', () => {
  it('follows paging and returns all insights rows', async () => {
    const { fn, calls } = mockFetch([
      jsonResponse(fixture('insights-page-1.json')),
      jsonResponse(fixture('insights-page-2.json')),
    ]);
    const client = new MetaClient({ accessToken: 'TOKEN', fetch: fn });
    const rows = await client.getAdInsightsDaily('123', { datePreset: 'last_30d' });

    expect(rows).toHaveLength(3);
    expect(calls).toHaveLength(2);
    const first = calls[0]!.url;
    expect(first.hostname).toBe('graph.facebook.com');
    expect(first.pathname).toBe('/v27.0/act_123/insights');
    expect(first.searchParams.get('level')).toBe('ad');
    expect(first.searchParams.get('time_increment')).toBe('1');
    expect(first.searchParams.get('date_preset')).toBe('last_30d');
    expect(first.searchParams.get('fields')).toContain('video_thruplay_watched_actions');
    // The token from Meta's paging URL is replaced by ours.
    expect(calls[1]!.url.searchParams.get('access_token')).toBe('TOKEN');
    expect(calls[1]!.url.searchParams.get('after')).toBe('MQZDZD');
  });

  it('only ever sends GET requests', async () => {
    const { fn, calls } = mockFetch([jsonResponse({ data: [] }), jsonResponse({ data: [] }), jsonResponse({ id: 'act_1' })]);
    const client = new MetaClient({ accessToken: 'TOKEN', fetch: fn });
    await client.getAds('act_1');
    await client.getAdInsightsDaily('act_1', { since: '2026-12-01', until: '2026-12-03' });
    await client.getAdAccount('act_1');
    expect(calls.every((c) => c.init?.method === 'GET')).toBe(true);
    // The client has no write methods at all.
    const methods = Object.getOwnPropertyNames(MetaClient.prototype);
    expect(methods.filter((m) => /post|create|update|delete|put|patch/i.test(m))).toEqual([]);
  });

  it('sends time_range as JSON and rejects malformed dates', async () => {
    const { fn, calls } = mockFetch([jsonResponse({ data: [] })]);
    const client = new MetaClient({ accessToken: 'TOKEN', fetch: fn });
    await client.getAdInsightsDaily('1', { since: '2026-12-10', until: '2026-12-12' });
    expect(JSON.parse(calls[0]!.url.searchParams.get('time_range')!)).toEqual({ since: '2026-12-10', until: '2026-12-12' });
    await expect(client.getAdInsightsDaily('1', { since: '10.12.2026', until: '2026-12-12' })).rejects.toThrow(/Ungültiges Datum/);
  });

  it('adds appsecret_proof as HMAC-SHA256 of the token when an app secret is set', async () => {
    const { fn, calls } = mockFetch([jsonResponse({ id: 'act_1' })]);
    const client = new MetaClient({ accessToken: 'TOKEN', appSecret: 'SECRET', fetch: fn });
    await client.getAdAccount('1');
    // Reference value: echo -n TOKEN | openssl dgst -sha256 -hmac SECRET
    expect(calls[0]!.url.searchParams.get('appsecret_proof')).toBe(
      '9bcde7f1d5e226d86e4692a62e5ec88f99306fb302d74b2dc3bff8a03770b63d',
    );
  });

  it('retries on rate limit errors with backoff and then succeeds', async () => {
    const sleep = vi.fn(async () => {});
    const throttled = { error: { message: 'User request limit reached', code: 17, fbtrace_id: 'abc' } };
    const { fn, calls } = mockFetch([
      jsonResponse(throttled, 400),
      jsonResponse({ error: { message: 'Ads Insights throttled', code: 80000 } }, 400),
      jsonResponse({ data: [{ id: '1' }] }, 200, { 'x-business-use-case-usage': '{"1":[{"call_count":10}]}' }),
    ]);
    const client = new MetaClient({ accessToken: 'TOKEN', fetch: fn, sleep, retryBaseMs: 100 });
    const ads = await client.getAds('1');
    expect(ads).toHaveLength(1);
    expect(calls).toHaveLength(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    const delays = sleep.mock.calls.map((c) => (c as unknown as [number])[0]);
    expect(delays[0]).toBeGreaterThanOrEqual(100);
    expect(delays[1]).toBeGreaterThanOrEqual(200);
    expect(client.lastUsageHeaders).toEqual({ 'x-business-use-case-usage': '{"1":[{"call_count":10}]}' });
  });

  it('gives up after maxRetries on persistent throttling', async () => {
    const sleep = vi.fn(async () => {});
    const throttled = () => jsonResponse({ error: { message: 'limit', code: 4 } }, 400);
    const { fn } = mockFetch([throttled(), throttled(), throttled()]);
    const client = new MetaClient({ accessToken: 'TOKEN', fetch: fn, sleep, maxRetries: 2, retryBaseMs: 1 });
    await expect(client.getAds('1')).rejects.toMatchObject({ code: 4, isRateLimit: true });
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('does not retry permission errors and never leaks the token', async () => {
    const sleep = vi.fn(async () => {});
    const { fn } = mockFetch([
      jsonResponse(
        { error: { message: 'Unsupported get request. access_token=TOKEN is invalid', code: 100, fbtrace_id: 'xyz' } },
        400,
      ),
    ]);
    const client = new MetaClient({ accessToken: 'TOKEN', fetch: fn, sleep });
    const err = await client.getAds('1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MetaApiError);
    expect((err as MetaApiError).message).not.toContain('TOKEN');
    expect((err as MetaApiError).fbtraceId).toBe('xyz');
    expect(sleep).not.toHaveBeenCalled();
  });

  it('refuses to follow paging links to other hosts', async () => {
    const { fn } = mockFetch([jsonResponse({ data: [], paging: { next: 'https://evil.example.com/next?access_token=x' } })]);
    const client = new MetaClient({ accessToken: 'TOKEN', fetch: fn });
    await expect(client.getAds('1')).rejects.toThrow(/Paging-URL/);
  });
});

describe('helpers', () => {
  it('normalizes ad account ids', () => {
    expect(normalizeAccountId('act_123')).toBe('act_123');
    expect(normalizeAccountId(' 123 ')).toBe('act_123');
    expect(() => normalizeAccountId('act_12a')).toThrow();
  });

  it('redacts tokens in text', () => {
    expect(redactSecrets('https://x/?access_token=abc&appsecret_proof=def&a=1')).toBe(
      'https://x/?access_token=***&appsecret_proof=***&a=1',
    );
  });

  it('rejects a missing token and a malformed api version', () => {
    expect(() => new MetaClient({ accessToken: '' })).toThrow(/META_ACCESS_TOKEN/);
    expect(() => new MetaClient({ accessToken: 'x', apiVersion: '27' })).toThrow(/API-Version/);
  });
});
