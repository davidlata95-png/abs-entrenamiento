import { del } from '@vercel/blob';
import { apps, cors, cuerpo } from './_comun.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const b = cuerpo(req);
    const p = await apps({ a: 'video', op: 'permiso', clave: String(b.clave || '') });
    if (!p.ok || !p.coach) return res.status(403).json({ ok: false, error: 'clave' });
    const urls = (b.urls || []).map(String).filter(u => /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//i.test(u)).slice(0, 100);
    if (urls.length) await del(urls);
    res.status(200).json({ ok: true, n: urls.length });
  } catch (e) { res.status(500).json({ ok: false, error: 'servidor' }); }
}
