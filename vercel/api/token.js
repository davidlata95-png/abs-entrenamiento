import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';
import { apps, cors, cuerpo, cred } from './_comun.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const b = cuerpo(req);
    const p = await apps({ a: 'video', op: 'permiso', ...cred(b), mime: String(b.mime || ''), ...(b.bib ? { bib: String(b.bib) } : {}) });
    if (!p.ok) return res.status(403).json({ ok: false, error: p.error || 'permiso' });
    const token = await generateClientTokenFromReadWriteToken({
      pathname: p.ruta, allowedContentTypes: ['video/*'], maximumSizeInBytes: 60 * 1024 * 1024, addRandomSuffix: true, validUntil: Date.now() + 15 * 60 * 1000,
    });
    res.status(200).json({ ok: true, token, ruta: p.ruta });
  } catch (e) { res.status(500).json({ ok: false, error: 'servidor' }); }
}
