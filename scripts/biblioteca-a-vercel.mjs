// Copia los clips de la biblioteca (hoy en YouTube) a Vercel Blob para que se abran al instante en la app.
// Se ejecuta en tu ordenador, una vez (y otra cuando añadas ejercicios nuevos: solo copia los que faltan).
//
// Necesita: Node 18+, yt-dlp y ffmpeg instalados (Windows: winget install yt-dlp.yt-dlp Gyan.FFmpeg; Mac: brew install yt-dlp ffmpeg)
// Este script no necesita el token de Vercel: pide al servicio de vídeos (vercel/) un permiso de subida por cada clip,
// con tu clave de entrenador.
// Uso, desde la carpeta del repositorio:
//   cd scripts && npm i && cd ..
//   node scripts/biblioteca-a-vercel.mjs        (te pide la clave de entrenador)
//
// Cada ejercicio con vídeo de YouTube se baja (solo el tramo start/end si el enlace lo marca), se pasa a MP4 ligero
// (720p, sin sonido, listo para empezar a reproducirse en cuanto llega) y se sube. La URL queda en el ejercicio como «mp4».
import { put } from '@vercel/blob/client';
import { createInterface } from 'node:readline/promises';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

let CLAVE = process.env.ABS_CLAVE;
if (!CLAVE) { const rl = createInterface({ input: process.stdin, output: process.stdout }); CLAVE = (await rl.question('Clave de entrenador: ')).trim(); rl.close(); }
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = readFileSync(join(raiz, 'docs/index.html'), 'utf8').match(/ABS_API\s*=\s*"([^"]+)"/)[1];
const VIDEOS = (readFileSync(join(raiz, 'docs/index.html'), 'utf8').match(/ABS_VIDEOS\s*=\s*"([^"]+)"/) || [])[1];
const permiso = async q => VIDEOS ? (await fetch(VIDEOS + '/api/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) })).json() : api({ a: 'video', op: 'token', ...q });
const api = async body => (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' })).json();
const vidId = u => (String(u || '').match(/(?:shorts\/|v=|youtu\.be\/|embed\/)([\w-]{11})/) || [])[1];
const clip = u => { const a = String(u || '').match(/[?&]start=(\d+)/), b = String(u || '').match(/[?&]end=(\d+)/); return { s: a ? +a[1] : 0, e: b ? +b[1] : 0 }; };

const todo = await api({ a: 'coach', op: 'todo', clave: CLAVE });
if (!todo.ok) { console.error('El servidor no acepta la clave:', todo.error); process.exit(1); }
const ejs = (todo.datos.ejercicio || []).filter(e => vidId(e.video) && !e.mp4);
console.log(`${ejs.length} ejercicios por copiar`);

const hechos = {}; // mismo vídeo y tramo → una sola subida
let ok = 0, mal = 0;
for (const e of ejs) {
  const v = vidId(e.video), c = clip(e.video), clave = `${v}|${c.s}|${c.e}`;
  try {
    if (!hechos[clave]) {
      const dir = mkdtempSync(join(tmpdir(), 'abs-'));
      try {
        const args = ['-q', '--no-playlist', '-f', 'bv*[height<=1080]+ba/b', '-o', join(dir, 'in.%(ext)s')];
        if (c.e > c.s) args.push('--download-sections', `*${c.s}-${c.e}`, '--force-keyframes-at-cuts');
        execFileSync('yt-dlp', [...args, `https://www.youtube.com/watch?v=${v}`], { stdio: 'inherit' });
        const ent = readdirSync(dir).find(f => f.startsWith('in.'));
        const sal = join(dir, 'out.mp4');
        execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', join(dir, ent), '-an', '-vf', "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'",
          '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', sal], { stdio: 'inherit' });
        if (!existsSync(sal)) throw new Error('ffmpeg no generó el archivo');
        const t = await permiso({ clave: CLAVE, mime: 'video/mp4', bib: `${v}${c.e > c.s ? `-${c.s}-${c.e}` : ''}` });
        if (!t.ok) throw new Error(t.error === 'sinVercel' ? 'el Apps Script aún no tiene BLOB_RW' : t.error);
        const r = await put(t.ruta, new Blob([readFileSync(sal)], { type: 'video/mp4' }), { access: 'public', token: t.token, contentType: 'video/mp4' });
        hechos[clave] = r.url;
      } finally { rmSync(dir, { recursive: true, force: true }); }
    }
    e.mp4 = hechos[clave];
    const g = await api({ a: 'coach', op: 'guardar', clave: CLAVE, docs: [{ tipo: 'ejercicio', doc: e }] });
    if (!g.ok) throw new Error(g.error);
    ok++; console.log(`✓ ${e.nombre}`);
  } catch (err) { mal++; console.log(`✗ ${e.nombre}: ${err.message}`); }
}
console.log(`Listo: ${ok} copiados, ${mal} con error`);
