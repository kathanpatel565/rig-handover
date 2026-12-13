import type { Night } from './types.js';

export type Counts = { ok: number; retry: number; fail: number };

// retry = retry entries, fail = jobs whose last status is fail, ok = the rest of the runs.
export function countNight(night: Night): Counts {
  const runs = night.rows.reduce((n, r) => n + r.runs, 0);
  const retry = night.rows.reduce((n, r) => n + r.retries, 0);
  const fail = night.rows.filter((r) => r.lastStatus === 'fail').length;
  return { ok: runs - retry - fail, retry, fail };
}
