// Scans the Angular source and lists every Supabase table/view, RPC, edge function
// and storage bucket the app references. Re-run whenever you add features:
//   npm run inventory
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(process.env.APP_SRC || path.join(here, '..', '..', 'src', 'app'));
if (!fs.existsSync(src)) {
  console.error(`Cannot find the Angular source at ${src}.\nPlace this folder next to your "src" folder or set APP_SRC=/path/to/src/app`);
  process.exit(1);
}

const tables = new Set(), rpcs = new Set(), functions = new Set(), buckets = new Set();
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);

for (const f of walk(src).filter((f) => f.endsWith('.ts'))) {
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(/\.from\(\s*['"`]([\w-]+)['"`]/g)) {
    const before = t.slice(Math.max(0, m.index - 40), m.index);
    (/storage/.test(before) ? buckets : tables).add(m[1]);
  }
  for (const m of t.matchAll(/\.rpc\(\s*['"`]([\w-]+)['"`]/g)) rpcs.add(m[1]);
  for (const m of t.matchAll(/functions\s*\.invoke\(\s*['"`]([\w-]+)['"`]/g)) functions.add(m[1]);
  for (const m of t.matchAll(/\/functions\/v1\/([\w-]+)/g)) functions.add(m[1]);
}
const out = {
  generatedAt: new Date().toISOString(),
  tables: [...tables].sort(), rpcs: [...rpcs].sort(),
  functions: [...functions].sort(), buckets: [...buckets].sort(),
};
fs.writeFileSync(path.join(here, '..', 'data', 'inventory.json'), JSON.stringify(out, null, 2));
console.log(`tables ${out.tables.length} | rpcs ${out.rpcs.length} | functions ${out.functions.length} | buckets ${out.buckets.length}`);
