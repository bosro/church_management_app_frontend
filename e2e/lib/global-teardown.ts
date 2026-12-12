import fs from 'node:fs';
import path from 'node:path';
import inventory from '../data/inventory.json';
import { NET_DIR, NetEntry, RouteOutcome } from './recorder';

const readJsonl = <T>(prefix: (f: string) => boolean): T[] => {
  if (!fs.existsSync(NET_DIR)) return [];
  return fs.readdirSync(NET_DIR).filter(prefix).flatMap((f) =>
    fs.readFileSync(path.join(NET_DIR, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
};

export default async function globalTeardown() {
  const net = readJsonl<NetEntry>((f) => f.endsWith('.jsonl') && !f.startsWith('routes-'));
  const routes = readJsonl<RouteOutcome>((f) => f.startsWith('routes-'));

  const lists: Record<string, string[]> = {
    table: inventory.tables, rpc: inventory.rpcs, function: inventory.functions, storage: inventory.buckets,
  };
  const label: Record<string, string> = { table: 'Tables / views', rpc: 'Database functions (RPC)', function: 'Edge functions', storage: 'Storage buckets' };

  const uiHit = new Map<string, number>(); const probed = new Set<string>(); const blockedMap = new Map<string, Set<string>>();
  const failures = new Map<string, { count: number; pages: Set<string> }>();
  for (const e of net) {
    const key = `${e.kind}:${e.name}`;
    if (e.status === 'blocked') {
      if (!blockedMap.has(key)) blockedMap.set(key, new Set());
      blockedMap.get(key)!.add(e.blockedReason ?? 'blocked');
      continue;
    }
    if (e.source === 'ui' && typeof e.status === 'number') {
      if (e.status < 400 || e.status === 406) uiHit.set(key, (uiHit.get(key) ?? 0) + 1);
      if (e.status >= 400 && e.status !== 406) {
        const k = `${e.method} ${e.kind}/${e.name} → ${e.status}`;
        const f = failures.get(k) ?? { count: 0, pages: new Set<string>() };
        f.count++; if (e.page) f.pages.add(e.page); failures.set(k, f);
      }
    } else probed.add(key);
  }

  const out: string[] = [];
  out.push(`# Churchmann E2E coverage report`, ``, `Generated: ${new Date().toISOString()}`, ``);
  out.push(`"Exercised" = the real app called it while pages were opened. "Probed" = the API check confirmed it exists (without running it). "Blocked" = the safety net stopped it (write/Paystack/SMS/email). **Not touched** = nothing reached it: those are the stones left unturned.`, ``);

  const untouched: string[] = [];
  for (const kind of Object.keys(lists)) {
    const names = lists[kind];
    const rows = names.map((n) => {
      const k = `${kind}:${n}`;
      const state = uiHit.has(k) ? 'exercised' : blockedMap.has(k) ? `blocked (${[...blockedMap.get(k)!].join(', ')})` : probed.has(k) ? 'probed only' : 'NOT TOUCHED';
      if (state === 'NOT TOUCHED' || state === 'probed only') untouched.push(`${kind}/${n} — ${state}`);
      return { n, state, hits: uiHit.get(k) ?? 0 };
    });
    const count = (s: string) => rows.filter((r) => r.state.startsWith(s)).length;
    out.push(`## ${label[kind]} (${names.length})`, ``, `exercised ${count('exercised')} · probed only ${count('probed')} · blocked ${count('blocked')} · not touched ${count('NOT')}`, ``);
    out.push(`| Name | State | Calls from UI |`, `|---|---|---|`);
    for (const r of rows.sort((a, b) => a.state.localeCompare(b.state) || a.n.localeCompare(b.n))) out.push(`| ${r.n} | ${r.state} | ${r.hits} |`);
    out.push(``);
  }

  out.push(`## Failing backend calls seen while browsing`, ``);
  if (!failures.size) out.push(`None.`, ``);
  else {
    out.push(`| Call | Times | Seen on |`, `|---|---|---|`);
    for (const [k, f] of [...failures.entries()].sort((a, b) => b[1].count - a[1].count)) out.push(`| ${k} | ${f.count} | ${[...f.pages].slice(0, 3).join('; ')} |`);
    out.push(``);
  }

  out.push(`## Route access matrix`, ``);
  const roles = [...new Set(routes.map((r) => r.role))].sort();
  const paths = [...new Set(routes.map((r) => r.path))].sort();
  if (paths.length) {
    out.push(`| Route | ${roles.join(' | ')} |`, `|---|${roles.map(() => '---').join('|')}|`);
    for (const p of paths) {
      const cells = roles.map((r) => routes.filter((x) => x.role === r && x.path === p).map((x) => x.outcome).pop() ?? '—');
      out.push(`| ${p} | ${cells.join(' | ')} |`);
    }
  } else out.push(`(UI projects did not run)`);
  out.push(``);

  const md = out.join('\n');
  fs.mkdirSync('reports', { recursive: true });
  fs.writeFileSync('reports/coverage.md', md);
  fs.writeFileSync('reports/coverage.json', JSON.stringify({ untouched, failures: [...failures.keys()] }, null, 2));
  console.log(`\nCoverage report: reports/coverage.md  (${untouched.length} endpoints not exercised by the UI)`);
}
