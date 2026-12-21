// URL del Apps Script de la app (la misma que window.ABS_API en docs/index.html)
export const API = process.env.ABS_API || 'https://script.google.com/macros/s/AKfycbyYBd73ePdCyP2pho3jQjm6-5SmCijbgQuyz_87Mxhm6cHz_6yyVoRCx8CIhB5xBrXqEw/exec';
export const apps = async body => (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' })).json();
export function cors(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(204).end(); return true; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'metodo' }); return true; }
  return false;
}
export const cuerpo = req => typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
// Solo las credenciales y los datos que el Apps Script necesita, nada más
export const cred = b => b.clave ? { clave: String(b.clave) } : { id: String(b.id || ''), pin: String(b.pin || '') };
