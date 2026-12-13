import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readNight } from '../src/digest/reader.js';

const runsDir = 'runs';

function tempRuns(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rig-runs-'));
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
  return dir;
}

describe('readNight', () => {
  const night = readNight(runsDir, '2026-10-28');

  it('reads 5 jobs and 1 bad line from the real night', () => {
    expect(night?.rows).toHaveLength(5);
    expect(night?.badLines).toBe(1);
  });

  it('summarises fixtures/refresh', () => {
    expect(night?.rows.find((r) => r.job === 'fixtures/refresh')).toMatchObject({
      runs: 4,
      retries: 3,
      lastStatus: 'ok',
      lastError: 'upstream 503',
      firstAt: '2026-10-29T01:30:00+01:00',
      lastAt: '2026-10-29T01:37:00+01:00',
    });
  });

  it('summarises notes/backup and digest/render', () => {
    expect(night?.rows.find((r) => r.job === 'notes/backup')).toMatchObject({
      fails: 1,
      lastStatus: 'fail',
      lastError: 'quota exceeded',
    });
    expect(night?.rows.find((r) => r.job === 'digest/render')?.owner).toBeNull();
  });

  it('returns null for a missing night and a bad night string', () => {
    const dir = tempRuns({});
    expect(readNight(dir, '2026-01-01')).toBeNull();
    expect(readNight(dir, '../2026-01-01')).toBeNull();
  });

  it('returns no rows for an empty file', () => {
    const dir = tempRuns({ '2026-01-01.jsonl': '' });
    expect(readNight(dir, '2026-01-01')).toEqual({ night: '2026-01-01', rows: [], badLines: 0 });
  });

  it('counts a line with an invalid status as bad', () => {
    const dir = tempRuns({
      '2026-01-01.jsonl':
        '{"at":"2026-01-01T01:00:00+01:00","job":"a","status":"ok","owner":null}\n\n' +
        '{"at":"2026-01-01T02:00:00+01:00","job":"a","status":"boom","owner":null}\n',
    });
    const n = readNight(dir, '2026-01-01');
    expect(n?.badLines).toBe(1);
    expect(n?.rows).toHaveLength(1);
  });

  it('counts a fail followed by an ok', () => {
    const dir = tempRuns({
      '2026-01-01.jsonl':
        '{"at":"2026-01-01T01:00:00+01:00","job":"a","status":"fail","owner":null,"error":"boom"}\n' +
        '{"at":"2026-01-01T02:00:00+01:00","job":"a","status":"ok","owner":null}\n',
    });
    expect(readNight(dir, '2026-01-01')?.rows[0]).toMatchObject({ runs: 2, fails: 1, lastStatus: 'ok' });
  });

  it('orders lines by time, not by file order', () => {
    const dir = tempRuns({
      '2026-01-01.jsonl':
        '{"at":"2026-01-01T02:00:00+01:00","job":"a","status":"ok","owner":"x"}\n' +
        '{"at":"2026-01-01T00:30:00+00:00","job":"a","status":"fail","owner":"y","error":"boom"}\n',
    });
    expect(readNight(dir, '2026-01-01')?.rows[0]).toMatchObject({
      lastStatus: 'ok',
      owner: 'x',
      lastError: 'boom',
      firstAt: '2026-01-01T00:30:00+00:00',
      lastAt: '2026-01-01T02:00:00+01:00',
    });
  });
});
