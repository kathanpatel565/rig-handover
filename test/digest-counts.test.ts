import { describe, expect, it } from 'vitest';
import { countNight } from '../src/digest/counts.js';
import type { DigestRow } from '../src/digest/types.js';

const row = (job: string, runs: number, retries: number, fails: number, lastStatus: DigestRow['lastStatus']): DigestRow => ({
  job, owner: null, runs, retries, fails, lastStatus, lastError: null, firstAt: '', lastAt: '',
});

describe('countNight', () => {
  it('counts ok, retry and fail', () => {
    const night = { night: '2026-10-28', badLines: 0, rows: [row('a', 5, 2, 0, 'ok'), row('b', 3, 1, 1, 'fail')] };
    expect(countNight(night)).toEqual({ ok: 4, retry: 3, fail: 1 });
  });

  it('counts a fail followed by an ok as fail', () => {
    const night = { night: 'x', badLines: 0, rows: [row('a', 2, 0, 1, 'ok')] };
    expect(countNight(night)).toEqual({ ok: 1, retry: 0, fail: 1 });
  });

  it('is all zero for an empty night', () => {
    expect(countNight({ night: 'x', badLines: 0, rows: [] })).toEqual({ ok: 0, retry: 0, fail: 0 });
  });
});
