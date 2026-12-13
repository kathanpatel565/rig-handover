import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Night } from '../src/digest/types.js';

const line = (at: string, job: string, status: string, owner: string | null, error?: string) =>
  JSON.stringify({ at, job, status, owner, ...(error ? { error } : {}) });

const NORMAL = [
  line('2026-10-28T02:00:00+01:00', 'zeta-sync', 'ok', 'dana'),
  line('2026-10-28T02:10:00+01:00', 'alpha-backup', 'retry', 'sam', 'timeout'),
  line('2026-10-28T02:20:00+01:00', 'alpha-backup', 'fail', 'sam', 'disk full'),
  line('2026-10-28T03:00:00+01:00', 'mid-report', 'ok', null),
].join('\n');

const FAIL_THEN_OK = [
  line('2026-10-25T02:00:00+01:00', 'flaky-job', 'fail', 'dana', 'boom'),
  line('2026-10-25T02:10:00+01:00', 'flaky-job', 'ok', 'dana'),
].join('\n');

const BAD = [line('2026-10-27T02:00:00+01:00', 'only-job', 'ok', 'dana'), 'not json at all'].join('\n');

let runsDir: string;
let app: ReturnType<typeof createApp>;

beforeAll(() => {
  runsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-digest-'));
  fs.writeFileSync(path.join(runsDir, '2026-10-28.jsonl'), `${NORMAL}\n`);
  fs.writeFileSync(path.join(runsDir, '2026-10-25.jsonl'), `${FAIL_THEN_OK}\n`);
  fs.writeFileSync(path.join(runsDir, '2026-10-26.jsonl'), '');
  fs.writeFileSync(path.join(runsDir, '2026-10-27.jsonl'), `${BAD}\n`);
  app = createApp({ adapter: 'shim', installed: '2026-10-29T14:06:00+01:00', beatEverySeconds: 60, runsDir });
});

afterAll(() => {
  fs.rmSync(runsDir, { recursive: true, force: true });
});

describe('digest page', () => {
  it('renders a normal night', async () => {
    const res = await app.request('/digest/2026-10-28');
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('digest · 2026-10-28');
    expect(html).toContain('alpha-backup');
    expect(html).toContain('disk full');
  });

  it('marks a job that failed and then passed', async () => {
    const html = await (await app.request('/digest/2026-10-25')).text();
    expect(html).toMatch(/<tr class="warn"><td>flaky-job<\/td>/);
  });

  it('404s for a night with no file', async () => {
    const res = await app.request('/digest/2026-01-01');
    expect(res.status).toBe(404);
  });

  it('says nothing ran for the empty night', async () => {
    const res = await app.request('/digest/2026-10-26');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('nothing ran');
  });

  it('shows the bad line count', async () => {
    const res = await app.request('/digest/2026-10-27');
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('bad lines: 1');
  });
});

describe('digest json', () => {
  it('returns a normal night', async () => {
    const res = await app.request('/api/digest/2026-10-28');
    const body = (await res.json()) as Night;
    expect(res.status).toBe(200);
    expect(body.night).toBe('2026-10-28');
    expect(body.badLines).toBe(0);
    expect(body.rows.map((r) => r.job)).toEqual(['alpha-backup', 'mid-report', 'zeta-sync']);
  });

  it('404s for a night with no file', async () => {
    const res = await app.request('/api/digest/2026-01-01');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'no such night' });
  });

  it('returns no rows for the empty night', async () => {
    const res = await app.request('/api/digest/2026-10-26');
    const body = (await res.json()) as Night;
    expect(res.status).toBe(200);
    expect(body.rows).toEqual([]);
  });

  it('counts the bad line', async () => {
    const res = await app.request('/api/digest/2026-10-27');
    const body = (await res.json()) as Night;
    expect(res.status).toBe(200);
    expect(body.badLines).toBe(1);
  });
});

describe('page and json agree', () => {
  it('list the same jobs in the same order', async () => {
    const html = await (await app.request('/digest/2026-10-28')).text();
    const body = (await (await app.request('/api/digest/2026-10-28')).json()) as Night;
    const jobs = body.rows.map((r) => r.job);
    const positions = jobs.map((j) => html.indexOf(j));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });
});
