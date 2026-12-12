import fs from 'node:fs';
import path from 'node:path';
import { classify, Kind } from './classify';

export const NET_DIR = path.resolve(__dirname, '..', 'test-results', 'e2e-network');

export interface NetEntry {
  source: 'ui' | 'api-probe' | 'api-check';
  role: string;
  page?: string;
  method: string;
  kind: Kind;
  name: string;
  status: number | 'blocked';
  blockedReason?: string;
}

export function record(e: NetEntry) {
  try {
    fs.mkdirSync(NET_DIR, { recursive: true });
    fs.appendFileSync(path.join(NET_DIR, `${process.pid}.jsonl`), JSON.stringify(e) + '\n');
  } catch { /* never let reporting break a test */ }
}

export function recordUrl(
  source: NetEntry['source'], role: string, method: string, url: string,
  status: number | 'blocked', page?: string, blockedReason?: string,
) {
  const { kind, name } = classify(url);
  record({ source, role, page, method, kind, name, status, blockedReason });
}

export interface RouteOutcome {
  role: string; path: string; outcome: 'loaded' | 'denied' | 'logged-out' | 'skipped' | 'error';
  note?: string;
}
export function recordRoute(r: RouteOutcome) {
  try {
    fs.mkdirSync(NET_DIR, { recursive: true });
    fs.appendFileSync(path.join(NET_DIR, `routes-${process.pid}.jsonl`), JSON.stringify(r) + '\n');
  } catch { /* ignore */ }
}
