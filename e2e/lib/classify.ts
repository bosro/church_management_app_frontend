export type Kind = 'table' | 'rpc' | 'function' | 'storage' | 'auth' | 'other';

/** Turn a Supabase URL into {kind, name} so calls can be counted per endpoint. */
export function classify(url: string): { kind: Kind; name: string } {
  let p: string;
  try { p = new URL(url).pathname; } catch { return { kind: 'other', name: url }; }
  let m;
  if ((m = p.match(/^\/rest\/v1\/rpc\/([\w-]+)/))) return { kind: 'rpc', name: m[1] };
  if ((m = p.match(/^\/rest\/v1\/([\w-]+)/))) return { kind: 'table', name: m[1] };
  if ((m = p.match(/^\/functions\/v1\/([\w-]+)/))) return { kind: 'function', name: m[1] };
  if ((m = p.match(/^\/storage\/v1\/object\/(?:public|authenticated|sign|list|info)?\/?([\w-]+)/)))
    return { kind: 'storage', name: m[1] };
  if ((m = p.match(/^\/storage\/v1\/bucket\/([\w-]+)/))) return { kind: 'storage', name: m[1] };
  if ((m = p.match(/^\/auth\/v1\/([\w-]+)/))) return { kind: 'auth', name: m[1] };
  return { kind: 'other', name: p };
}
