import fs from 'node:fs';
import path from 'node:path';
import type { DigestRow, ReadNight, RunStatus } from './types.js';

type Entry = {
  at: string;
  time: number;
  job: string;
  status: RunStatus;
  owner: string | null;
  error: string | null;
};

const STATUSES: readonly unknown[] = ['ok', 'retry', 'fail'];
const isStatus = (v: unknown): v is RunStatus => STATUSES.includes(v);

// Parse one log line at the edge; null when it is not a valid entry.
function parseEntry(line: string): Entry | null {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const { at, job, status, owner, error } = o;
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at))) return null;
  if (typeof job !== 'string' || job === '') return null;
  if (!isStatus(status)) return null;
  if (owner !== null && typeof owner !== 'string') return null;
  if (error !== undefined && typeof error !== 'string') return null;
  return { at, time: Date.parse(at), job, status, owner, error: error ?? null };
}

export const readNight: ReadNight = (runsDir, night) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(night)) return null;
  const file = path.join(runsDir, `${night}.jsonl`);
  if (!fs.existsSync(file)) return null;

  let badLines = 0;
  const byJob = new Map<string, Entry[]>();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (line.trim() === '') continue;
    const entry = parseEntry(line);
    if (!entry) {
      badLines++;
      continue;
    }
    const list = byJob.get(entry.job);
    if (list) list.push(entry);
    else byJob.set(entry.job, [entry]);
  }

  const rows: DigestRow[] = [];
  for (const [job, entries] of byJob) {
    // stable sort: equal times keep file order
    const sorted = [...entries].sort((a, b) => a.time - b.time);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    rows.push({
      job,
      owner: last.owner,
      runs: sorted.length,
      retries: sorted.filter((e) => e.status === 'retry').length,
      fails: sorted.filter((e) => e.status === 'fail').length,
      lastStatus: last.status,
      lastError: [...sorted].reverse().find((e) => e.error !== null)?.error ?? null,
      firstAt: first.at,
      lastAt: last.at,
    });
  }
  rows.sort((a, b) => (a.job < b.job ? -1 : a.job > b.job ? 1 : 0));
  return { night, rows, badLines };
};
