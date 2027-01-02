/* ABS Entrenamiento · app de entrenador y deportistas
   Datos en la hoja de Google del entrenador a través de Apps Script (ver Codigo.gs). */
'use strict';
const API = window.ABS_API || '';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = o => JSON.parse(JSON.stringify(o));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};

/* ---------- Fechas (semana de lunes a domingo, hora local) ---------- */
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monday = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const today = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const fmtD = d => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const fmtLong = d => d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

/* ---------- Deportes ---------- */
const DEP = {
  fuerza: { n: 'Fuerza', c: 'var(--s-fuerza)' },
  natacion: { n: 'Natación', c: 'var(--s-natacion)' },
  carrera: { n: 'Carrera', c: 'var(--s-carrera)' },
  ciclismo: { n: 'Ciclismo', c: 'var(--s-ciclismo)' },
  otro: { n: 'Otro', c: 'var(--s-otro)' },
};
const CATS = {
  fuerza: ['Warm up', 'Activación', 'Saltos, pliometría y fuerza explosiva', 'Fuerza · Empuje', 'Fuerza · Tracción', 'Fuerza · Dominante de rodilla', 'Fuerza · Dominante de cadera', 'Accesorios'],
  natacion: ['Potencia', 'R100', 'R200', 'R400', 'PAE', 'AEI', 'AEM', 'AEL', 'Kick sets', 'UW', 'Ejercicios de técnica', 'Warm up', 'Cool down'],
  carrera: ['Calentamiento', 'Técnica de carrera', 'Rodaje', 'Series', 'Tempo', 'Cuestas', 'Vuelta a la calma'],
  ciclismo: ['Calentamiento', 'Rodaje', 'Fuerza y cadencia', 'Umbral', 'VO2 máx y sprint', 'Test', 'Vuelta a la calma'],
  otro: ['General'],
};
// Categorías antiguas → nuevas (se aplica sola al entrar el entrenador)
const CAT_ANT_NAT = { 'Calentamiento': 'Warm up', 'Técnica': 'Ejercicios de técnica', 'Velocidad': 'Potencia', 'Vuelta a la calma': 'Cool down' };
const CAT_ANT = { 'Movilidad': 'Warm up', 'Pliometría y lanzamientos': 'Saltos, pliometría y fuerza explosiva', 'Derivados olímpicos': 'Saltos, pliometría y fuerza explosiva', 'Empuje': 'Fuerza · Empuje', 'Tracción': 'Fuerza · Tracción', 'Dominante de rodilla': 'Fuerza · Dominante de rodilla', 'Dominante de cadera': 'Fuerza · Dominante de cadera', 'Core': 'Accesorios', 'Prevención de hombro': 'Accesorios' };
// Filtros por tipo de ejercicio de gimnasio: agrupan las categorías de arriba con los nombres que usa el entrenador
const TIPOS_EJ = [['mov', 'Movilidad', /warm|movil|calent/i], ['act', 'Activación', /activ/i], ['pot', 'Potencia', /salto|pliom|potenc|explos|ol[ií]mp/i], ['fza', 'Fuerza', /^fuerza/i], ['acc', 'Core y accesorios', /acces|core|prevenci/i]];
const SUB_FZA = [['fza.emp', 'Empuje', /empuje/i], ['fza.tra', 'Tracción', /tracci/i], ['fza.rod', 'Rodilla', /rodilla/i], ['fza.cad', 'Cadera', /cadera/i]];
const esGym = dep => dep === 'fuerza' || dep === 'otro';
const deTipo = (e, g) => {
  if (!g) return true; if (!esGym(e.deporte)) return false;
  const c = e.cat || '', [k, sub] = g.split('.'), tp = TIPOS_EJ.find(x => x[2].test(c));
  return tp?.[0] === k && (!sub || SUB_FZA.find(x => x[0] === g)[2].test(c));
};
function chipsTipo(g) {
  const hay = x => D.ejercicio.some(e => vidId(e.video) && deTipo(e, x[0])), ch = ([k, n], on, cls = '') => `<button type="button" class="chip ${cls}" data-tip="${k}" aria-pressed="${on}">${n}</button>`;
  return `<div class="chips tipos" role="group" aria-label="Tipo de ejercicio">${ch(['', 'Todos'], !g)}${TIPOS_EJ.filter(hay).map(x => ch(x, g.split('.')[0] === x[0]) + (x[0] === 'fza' && g.startsWith('fza') ? SUB_FZA.filter(hay).map(y => ch(y, g === y[0], 'sub')).join('') : '')).join('')}</div>`;
}
const ordCat = (dep, c) => { const i = (CATS[dep] || []).indexOf(c); return i < 0 ? 99 : i; };
// Natación: cada ejercicio va a un estilo (o submarino, salidas, virajes) y se ordena por dificultad (orden manual del entrenador)
const ESTILOS = ['Crol', 'Espalda', 'Braza', 'Mariposa', 'Submarino', 'Salidas', 'Virajes'];
const NIVELES = ['Iniciación', 'Básico', 'Intermedio', 'Avanzado'];
const ordDif = (a, b) => (a.orden ?? 1e6) - (b.orden ?? 1e6) || (NIVELES.indexOf(a.nivel) + 1 || 9) - (NIVELES.indexOf(b.nivel) + 1 || 9) || String(a.id).localeCompare(String(b.id));
const ordenEj = (a, b) => ordCat(a.deporte, a.cat) - ordCat(b.deporte, b.cat) || (a.deporte === 'natacion' ? (ESTILOS.indexOf(a.estilo) + 1 || 99) - (ESTILOS.indexOf(b.estilo) + 1 || 99) || ordDif(a, b) : 0) || a.nombre.localeCompare(b.nombre, 'es');
// Pone estilo a los ejercicios de natación que no lo tienen, por su nombre (y los de la hoja «Tec Crol» → Crol)
function migrarEstilos() {
  const reglas = [[/viraxe|viraje|volteo/i, 'Virajes'], [/salida/i, 'Salidas'], [/submarin|\buw\b|ondulaci|delf[ií]n/i, 'Submarino'], [/espalda/i, 'Espalda'], [/braza/i, 'Braza'], [/mariposa/i, 'Mariposa'], [/\bcrol\b/i, 'Crol']];
  const cambios = D.ejercicio.filter(e => e.deporte === 'natacion' && !e.estilo && vidId(e.video)).map(e => {
    const t = e.nombre + ' ' + (e.texto || ''), r = reglas.find(([re]) => re.test(t));
    const est = r ? r[1] : /tec crol/i.test(e.fuente || '') ? 'Crol' : '';
    return est ? { tipo: 'ejercicio', doc: { ...e, estilo: est } } : null;
  }).filter(Boolean);
  if (cambios.length) guardar(cambios);
}
// La biblioteca es solo de vídeos: lo que no tiene vídeo de YouTube pasa a la base de datos como entrenamiento escrito
function migrarBib() {
  const sin = D.ejercicio.filter(e => !vidId(e.video));
  if (!sin.length) return;
  const refs = sin.filter(e => (e.texto || '').trim()).map(e => ({ tipo: 'referencia', doc: { id: 'bib-' + e.id, origen: 'Biblioteca', deporte: e.deporte, tipo: e.cat || '', titulo: e.nombre, texto: e.texto, medida: e.def?.dist ? e.def.dist + ' m' : '', autor: e.fuente || '', url: '' } }));
  refs.forEach(x => { if (!byId('referencia', x.doc.id)) D.referencia.push(x.doc); });
  if (refs.length) guardar(refs);
  borrar(sin.map(e => ({ tipo: 'ejercicio', id: e.id })));
}
const escrito = r => !!((r.serie || '').trim() || ((r.texto || '').trim() && !igCode(r.url)));
function migrarCats() {
  const cambios = D.ejercicio.filter(e => (e.deporte === 'fuerza' && CAT_ANT[e.cat]) || (e.deporte === 'natacion' && CAT_ANT_NAT[e.cat])).map(e => ({ tipo: 'ejercicio', doc: { ...e, cat: (e.deporte === 'natacion' ? CAT_ANT_NAT : CAT_ANT)[e.cat] } }));
  if (cambios.length) guardar(cambios);
}
const RPE_TXT = ['Reposo', 'Muy, muy fácil', 'Fácil', 'Moderado', 'Algo duro', 'Duro', 'Duro', 'Muy duro', 'Muy duro', 'Muy duro', 'Máximo'];

/* ---------- ECOs (igual que Train2Go) ----------
   ECOs = minutos en cada zona × coeficiente de la zona × factor del deporte.
   Coeficientes y factores medidos en la calculadora de ECOs de Train2Go (nov 2026):
   R0 1 · R1 2 · R1+ 2 · R2 3 · R3 5 · R3+ 9 · R4 15 · R5 40 · R6 50 por minuto; natación × 0,75, carrera × 1.
   Las distancias se pasan a minutos con el ritmo de cada zona, que sale del ritmo R3 de la persona
   (o el de Train2Go por defecto: 1:37/100 m y 4:19/km). El descanso cuenta como tiempo en su zona (R0 si no se dice otra). */
const ZONAS = [['r0', 'R0'], ['r1', 'R1'], ['r1p', 'R1+'], ['r2', 'R2'], ['r3', 'R3'], ['r3p', 'R3+'], ['r4', 'R4'], ['r5', 'R5'], ['r6', 'R6']];
const ZN = Object.fromEntries(ZONAS);
/* Intensidades de natación (las del entrenador) con los colores de la tabla de Rushall, en el mismo orden:
   Suave = Clear · A1 = White · A2 = Pink · A3 = Red · PAE = Orange · R400 = Blue · R200 = Purple · R100 = Green · Fuerte = Gold.
   Por dentro son las mismas 9 zonas (r0…r6) que usan los ECOs. */
const ZONAS_NAT = [['r0', 'Suave'], ['r1', 'A1'], ['r1p', 'A2'], ['r2', 'A3'], ['r3', 'PAE'], ['r3p', 'R400'], ['r4', 'R200'], ['r5', 'R100'], ['r6', 'Fuerte']];
const ZNAT_K = { suave: 'r0', a1: 'r1', a2: 'r1p', a3: 'r2', pae: 'r3', r400: 'r3p', r200: 'r4', r100: 'r5', fuerte: 'r6' };
const ZNAT_DESC = { r0: 'Recuperación', r1: 'Aeróbico suave', r1p: 'Aeróbico medio', r2: 'Aeróbico fuerte', r3: 'Potencia aeróbica', r3p: 'Ritmo de 400', r4: 'Ritmo de 200', r5: 'Ritmo de 100', r6: 'Máxima velocidad' };
const ZNAT_PCT = { r0: '50-60%', r1: '60-70%', r1p: '70-75%', r2: '75-80%', r3: '80-85%', r3p: '85-90%', r4: '90-95%', r5: '95-98%', r6: '98-100%' };
const zonasDe = dep => dep === 'natacion' ? ZONAS_NAT : ZONAS;
const znDe = (dep, z) => (dep === 'natacion' ? Object.fromEntries(ZONAS_NAT) : ZN)[z];
// Busca en un trozo de texto la intensidad de natación (también acepta R0…R6 de Train2Go)
const ZNAT_RE = /(^|[^a-z0-9áéíóúñ])(suave|a[123]|pae|r400|r200|r100|fuerte)(?![a-z0-9áéíóúñ])/i;
const ZR_RE = /(^|[^a-z0-9])R\s?([0-6])(\s?\+|p\b)?(?!\d)/i;
function zonaNat(t) { let m = t.match(ZNAT_RE); if (m) return ZNAT_K[m[2].toLowerCase()]; m = t.match(ZR_RE); return m ? 'r' + m[2] + (m[3] ? 'p' : '') : ''; }
// Una línea de texto con, en natación, SOLO la intensidad en su color (A1, PAE, R200… como etiqueta; «fast», «easy», «200 pace»… en color)
const INT_RE = /(^|[^a-z0-9áéíóúñ])(?:(suave|a[123]|pae|r400|r200|r100|fuerte)|(R\s?[0-6](?:\s?\+|p\b)?)|((?:50|100|200|400)\s*(?:pace|rp)|ritmo(?:\s+de)?\s+(?:50|100|200|400)|fast|sprint|all[\s-]*out|r[aá]pid[oa]s?|explosiv[oa]s?|m[aá]xim[oa]s?|threshold|umbral|css|easy|recovery|recuperaci[oó]n|suelto|relajad[oa]))(?![a-z0-9áéíóúñ])/gi;
// Términos de natación en inglés que se ven en español (solo al mostrar; el texto guardado no cambia)
const GLOSA = [[/\b(400|200)\s*pace\b/gi, 'R$1'], [/\b(?:100|50)\s*pace\b/gi, 'R100'], [/\bw\/\s*fins\b|\bwith fins\b/gi, 'con aletas'], [/\bw\/\s*(?:paddles|padds)\b/gi, 'con palas'], [/\bw\/\s*/gi, 'con '],
  [/\bneg(?:ative)?\.?\s*split\b/gi, 'split negativo'], [/\bdesc(?:end)?\s+to\b/gi, 'descendiendo hasta'], [/\bdescend(?:ing)?\b/gi, 'descendiendo'], [/\bascend(?:ing)?\b/gi, 'ascendiendo'],
  [/\bbuild\s+to\b/gi, 'progresivo hasta'], [/\bbuild\b/gi, 'progresivo'], [/\bfins\b/gi, 'aletas'], [/\b(?:paddles|padds)\b/gi, 'palas'], [/\bkick\b/gi, 'patada'],
  [/\bfree\b|\bfr\b/gi, 'crol'], [/\bback\b/gi, 'espalda'], [/\bbreast\b/gi, 'braza'], [/\bfly\b/gi, 'mariposa'], [/\bdrills?\b/gi, 'técnica'], [/\bscull\b/gi, 'remada'],
  [/\bswim\b/gi, 'nado'], [/\bstroke\b/gi, 'estilo'], [/\bchoice\b/gi, 'a elegir'], [/\bloosen\b/gi, 'soltar'], [/\bEZ\b|\beasy\b/gi, 'suave'], [/\bc\/\s*25\s*m\b/gi, 'cada 25 m'],
  [/\bUW\b/g, 'subacuático'], [/\s*\(SD\)/g, ''], [/\bfast\b/gi, 'fuerte']];
const glosa = t => GLOSA.reduce((x, [re, es]) => x.replace(re, es), String(t));
// modo 'color': la intensidad como texto en su color (A1 60-70%), como en una hoja de entreno; si no, como etiqueta
function lineaHTML(l, dep, modo) {
  if (dep === 'natacion') l = glosa(l);
  const t = esc(l), col = modo === 'color';
  if (dep !== 'natacion' && dep !== 'carrera') return t;
  const nat = dep === 'natacion', pc = zk => nat && ZNAT_PCT[zk] ? ' <span class="zpct">' + ZNAT_PCT[zk] + '</span>' : '';
  const z = (zk, txt) => col ? `<span class="zi" data-z="${zk}">${txt}${pc(zk)}</span>` : `<b class="zp" data-z="${zk}">${txt}${pc(zk)}</b>`;
  const otra = /(^|[^a-z0-9])(a[123]|pae|r400|r200|r100|fuerte)(?![a-z0-9])/i.test(l); // «a1 muy suave»: la intensidad es A1
  return t.replace(INT_RE, (m, a, zn, rz, kw, off, all) => {
    if (zn && otra && /^suave$/i.test(zn) && /muy\s*$/i.test(all.slice(0, off + a.length))) return m;
    if (zn) { const zk = ZNAT_K[zn.toLowerCase()]; return a + z(zk, nat ? znDe('natacion', zk) : zn); }
    if (rz) { const zk = zonaNat(' ' + rz); return zk ? a + z(zk, rz) : m; }
    const zk = zonaSin(kw); return zk ? (col && nat ? a + z(zk, kw) : `${a}<b class="zk" data-z="${zk}">${kw}</b>`) : m;
  });
}
// Frases con mayúscula al empezar y punto al acabar (no toca las líneas que son series: «6 x 50…», «400 crol…»)
const frase = x => { if (!/^\d/.test(x)) x = x.charAt(0).toUpperCase() + x.slice(1); return /[a-záéíóúñ0-9)"'´]$/i.test(x) ? x + '.' : x; };
/* Entreno escrito maquetado como en Train2Go: párrafos con punto y aparte, cabeceras («6 x», «Main set:») en negrita
   y lo que va dentro de cada repetición como lista. En natación solo la intensidad va en color. */
const esCab = x => /^\d+\s*(x|×|rounds?|veces|vueltas|times|series)\b[^\d]*:?$/i.test(x) || /^\d+\s*[x×]\s*(\[[^\]]*\]|\([^)]*\))?\s*:?$/i.test(x) || (/:$/.test(x) && x.length < 60);
function txtHTML(texto, dep, dentro0) {
  const ls = String(texto || '').replace(/\r/g, '').split('\n'), out = [];
  let lista = null, dentro = !!dentro0;
  const cerrar = () => { if (lista) { out.push(`<ul class="tl">${lista.join('')}</ul>`); lista = null; } };
  ls.forEach(l => {
    const x = l.trim();
    if (!x) { cerrar(); dentro = false; return; }
    const cab = esCab(x);
    const vineta = x.match(/^(?:[-•*·–]\s+)(.*)$/), num = /^\d+\)\s/.test(x);
    if (cab) { cerrar(); out.push(`<p class="th">${lineaHTML(x.replace(/\s*:$/, ''), dep)}</p>`); dentro = true; return; }
    if (vineta || num || /^\s{2,}/.test(l) || (dentro && /^\d/.test(x))) { (lista = lista || []).push(`<li class="${num ? 'n' : ''}">${lineaHTML(frase(vineta ? vineta[1] : x), dep)}</li>`); return; }
    cerrar(); dentro = /:$/.test(x);
    out.push(`<p>${lineaHTML(frase(x), dep)}</p>`);
  });
  cerrar();
  return `<div class="txt2 ${dep === 'natacion' ? 'nat' : ''}">${out.join('')}</div>`;
}
// Título de una tarea: su nombre o, si no tiene (natación escrita), su primera línea; el resto va debajo
function tareaDe(it, dep) {
  if (it.nombre || !it.texto) return { tit: esc(it.nombre || ''), resto: it.texto || '', html: t => txtHTML(t, dep) };
  const ls = String(it.texto).replace(/\r/g, '').split('\n'), i = ls.findIndex(l => l.trim()), t0 = ls[i].trim(), cab = esCab(t0);
  let dentro = cab, tareas = 0;
  ls.slice(i + 1).forEach(l => { const x = l.trim(); if (!x) { dentro = false; return; } if (esCab(x) || /:$/.test(x)) { dentro = true; return; } if (!dentro && /^\d/.test(x) && !/^\d+\)/.test(x)) tareas++; });
  if (tareas >= 2 && !cab) return { tit: '', resto: it.texto, html: t => txtHTML(t, dep) };
  return { tit: lineaHTML(t0.replace(/\s*:$/, ''), dep), resto: ls.slice(i + 1).join('\n'), html: t => txtHTML(t, dep, cab) };
}
// Palabras habituales en sets escritos (Instagram, Train2Go…) que equivalen a una intensidad; solo para colorear
function zonaSin(t) {
  t = String(t);
  if (/\b(?:400\s*(?:pace|rp|race\s*pace)|(?:rp|ritmo(?:\s+de)?)\s*400)\b/i.test(t)) return 'r3p';
  if (/\b(?:200\s*(?:pace|rp|race\s*pace)|(?:rp|ritmo(?:\s+de)?)\s*200)\b/i.test(t)) return 'r4';
  if (/\b(?:(?:50|100)\s*(?:pace|rp|race\s*pace)|(?:rp|ritmo(?:\s+de)?)\s*(?:50|100))\b/i.test(t)) return 'r5';
  if (/\b(fast|sprint|max(?:imo|imal|imum)?|all[\s-]*out|r[aá]pid[oa]s?|explosiv[oa]s?|spike)\b/i.test(t)) return 'r6';
  if (/\b(threshold|umbral|css)\b/i.test(t)) return 'r3';
  if (/\b(easy|recovery|recuperaci[oó]n|loosen|soltar|suelto|relajad[oa]|choice\s+easy|social)\b/i.test(t)) return 'r0';
  return '';
}
/* Saca solo la parte principal (main set) de un entreno escrito y lo deja maquetado: quita calentamiento y vuelta a la calma,
   parte en líneas lo que venía seguido con « · » y sangra lo que va dentro de cada «N x» / «3 Rounds». */
const SEC_RE = /^\s*[«"“]?\s*(warm[\s-]*up|calentamiento|pre[\s-]*set|activaci[oó]n|main[\s-]*set|serie principal|parte principal|cool[\s-]*down|warm[\s-]*down|swim[\s-]*down|loosen[\s-]*down|vuelta a la calma|enfriamiento)\b\s*[:\-–—]?\s*/i;
function mainSet(t) {
  const ls = String(t || '').replace(/\r/g, '').split('\n').flatMap(l => l.split(/\s+·\s+/)).map(l => l.replace(/\s+$/, ''));
  const tipo = l => { const m = l.match(SEC_RE); if (!m) return null; const w = m[1].toLowerCase(); return /main|principal/.test(w) ? 'main' : /up|calent|pre|activ/.test(w) ? 'up' : 'down'; };
  const tipos = ls.map(tipo), out = [];
  if (tipos.includes('main')) {
    let dentro = false;
    ls.forEach((l, i) => { if (tipos[i]) { dentro = tipos[i] === 'main'; const resto = l.replace(SEC_RE, ''); if (dentro && resto.trim() && !/^\d+\s*m?$/.test(resto.trim())) out.push(resto); return; } if (dentro) out.push(l); });
  } else if (tipos.some(Boolean)) {
    let fuera = null; // 'up' hasta la primera línea en blanco; 'down' hasta el final
    ls.forEach((l, i) => { if (tipos[i]) { fuera = tipos[i]; return; } if (fuera === 'up' && !l.trim()) { fuera = null; return; } if (!fuera) out.push(l); });
  } else out.push(...ls);
  // sangría dentro de las repeticiones de bloque
  const res = []; let sang = false;
  out.forEach(l => {
    const x = l.trim();
    if (!x) { sang = false; if (res.length && res.at(-1) !== '') res.push(''); return; }
    const cab = /^(\d+)\s*(x|×|rounds?|veces|vueltas|times|series)\b[^\d]*:?$/i.test(x) || /^\d+\s*[x×]\s*(\[[^\]]*\]|\([^)]*\))?\s*:?$/i.test(x) || (/:$/.test(x) && x.length < 40);
    if (cab) { if (res.length && res.at(-1) !== '' && sang) res.push(''); res.push(x); sang = true; return; }
    res.push(sang && !/^\s/.test(l) ? '    ' + x : l.replace(/^\s{5,}/, '    '));
  });
  while (res.length && res.at(-1) === '') res.pop();
  return res.join('\n');
}
const leyendaNat = () => `<details class="zley"><summary>Intensidades</summary><div>${ZONAS_NAT.map(([k, n]) => `<span><b class="zp" data-z="${k}">${n} <span class="zpct">${ZNAT_PCT[k]}</span></b> ${ZNAT_DESC[k]}</span>`).join('')}</div></details>`;
const ZCOEF = { r0: 1, r1: 2, r1p: 2, r2: 3, r3: 5, r3p: 9, r4: 15, r5: 40, r6: 50 };
const ZVEL = { r0: .41667, r1: .45, r1p: .48333, r2: .53333, r3: .61667, r3p: .66667, r4: .74667, r5: .86667, r6: 1 };
const ECO_DEP = { natacion: { f: .75, por: 100, r3: '1:37', u: '/100 m' }, carrera: { f: 1, por: 1000, r3: '4:19', u: '/km' } };
const conEcos = dep => !!ECO_DEP[dep];
const segs = t => { const m = String(t || '').trim().match(/^(\d+)(?:[:'´’](\d{1,2}))?/); return m ? +m[1] * 60 + (+m[2] || 0) : 0; };
const fmtMin = m => { const t = Math.round(m * 60), h = Math.floor(t / 3600), mi = Math.floor(t % 3600 / 60), s = t % 60; return h ? `${h} h ${String(mi).padStart(2, '0')}'` : s ? `${mi}'${String(s).padStart(2, '0')}"` : `${mi}'`; };
const fmtDist = m => m >= 1000 ? `${(m / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} km` : `${Math.round(m)} m`;
// Ritmo R3 de referencia: el de la sesión (deportista o grupo) o el de Train2Go
function ritmoR3(s, dep) {
  const q = s ? (s.grupo ? byId('grupo', s.grupo) : byId('deportista', s.dep)) : null;
  return segs(q?.ritmos?.[dep]) || r3Test(q, dep) || segs(ECO_DEP[dep].r3);
}
// R3 sacado del último test: el ritmo medio del 400 m (natación, por 100 m) o del 5 km (carrera, por km)
const TESTS = { nat400: { n: 'Natación · 400 m', dep: 'natacion', div: 4 }, run5k: { n: 'Carrera · 5 km', dep: 'carrera', div: 5 }, otro: { n: 'Otro test' } };
const tseg = t => { const m = String(t || '').trim().match(/^(?:(\d+):)?(\d+)[:'´’](\d{1,2})(?:[.,](\d))?$/) || String(t || '').trim().match(/^()(\d+)[:'´’](\d{1,2})()$/); if (!m) return 0; return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + (+m[4] || 0) / 10; };
function testR3(q, dep) { const t = (q?.tests || []).filter(x => TESTS[x.tipo]?.dep === dep && tseg(x.tiempo)).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0]; return t ? { t, s: Math.round(tseg(t.tiempo) / TESTS[t.tipo].div) } : null; }
const r3Test = (q, dep) => testR3(q, dep)?.s || 0;
const velZ = (dep, z, r3s) => ECO_DEP[dep].por / (r3s / 60) * ZVEL[z || 'r0'] / ZVEL.r3; // metros por minuto en la zona
function minutosDe(m, u, z, dep, r3s) {
  m = +String(m || '').replace(',', '.') || 0;
  if (u === 'min') return m; if (u === 'seg') return m / 60; if (u === 'h') return m * 60;
  const met = u === 'km' ? m * 1000 : m;
  return met / velZ(dep, z, r3s);
}
const metrosDe = (m, u, z, dep, r3s) => { m = +String(m || '').replace(',', '.') || 0; return u === 'km' ? m * 1000 : u === 'm' ? m : minutosDe(m, u, z, dep, r3s) * velZ(dep, z, r3s); };
// Una fila tipo Train2Go: rep × (actividad m1 u1 z1 + descanso m2 u2 z2)
function calcFila(f, dep, r3s) {
  const rep = Math.max(1, +f.rep || 1), z1 = f.z1 || 'r1', z2 = f.z2 || 'r0';
  const tw = f.rit && ['m', 'km'].includes(f.u1) ? metrosDe(f.m1, f.u1, z1, dep, r3s) / ECO_DEP[dep].por * f.rit / 60 : minutosDe(f.m1, f.u1, z1, dep, r3s), tr = f.m2 ? minutosDe(f.m2, f.u2 || 'seg', z2, dep, r3s) : 0;
  const metros = rep * (metrosDe(f.m1, f.u1, z1, dep, r3s) + (f.m2 && ['m', 'km'].includes(f.u2) ? metrosDe(f.m2, f.u2, z2, dep, r3s) : 0));
  const bruto = rep * (tw * ZCOEF[z1] + tr * ZCOEF[z2]);
  return { min: rep * (tw + tr), metros, aprox: !['m', 'km'].includes(f.u1), bruto, ecos: bruto * ECO_DEP[dep].f };
}
function calcSesion(s) {
  const dep = s.deporte; if (!conEcos(dep)) return null;
  const r3s = ritmoR3(s, dep); let min = 0, metros = 0, bruto = 0, n = 0;
  (s.bloques || []).forEach(b => (b.items || []).forEach(it => (it.filas || []).forEach(f => { if (!+f.m1) return; const c = calcFila(f, dep, r3s); min += c.min; metros += c.metros; bruto += c.bruto; n++; })));
  return n ? { min, metros, ecos: Math.round(bruto * ECO_DEP[dep].f), n } : null;
}
const ecoDe = s => calcSesion(s) || s.eco || null;
const ecoTxt = e => e ? [e.metros && fmtDist(e.metros), e.ecos && e.ecos + ' ECOs'].filter(Boolean).join(' · ') : '';
const txtFila = (f, dep) => `${+f.rep > 1 ? f.rep + ' × ' : ''}${f.m1}${{ m: ' m', km: ' km', min: "'", seg: '"', h: ' h' }[f.u1] || ''} ${znDe(dep, f.z1 || 'r1')}${+f.m2 ? ` · d/${f.m2}${{ m: ' m', km: ' km', min: "'", seg: '"' }[f.u2 || 'seg']}${f.z2 && f.z2 !== 'r0' ? ' ' + znDe(dep, f.z2) : ''}` : ''}`;

/* Lee la forma de escribir de Train2Go ("8x50 d/10\" R2", "3x(700 R1+ d/30\" + 4x25 R3+ d/15\")", "10' R0-R1",
   "2,5k R2 @4'35\"", "9x200:" con líneas "3 R1+ @4'20\" c/4'35\"") y la pasa a filas.
   Es una ayuda para no teclear: las filas se revisan y se corrigen a mano. */
function leerT2G(txt, dep, r3s) {
  const filas = [], ZRE = /(?:^|[^a-záéíóúñ])R\s?([0-6])(\s?\+|p\b)?/i, por = ECO_DEP[dep].por;
  const nat = dep === 'natacion';
  const zona = t => { if (nat) return zonaNat(t); const m = t.match(ZRE); return m ? 'r' + m[1] + (m[2] ? 'p' : '') : ''; };
  const hayZ = t => nat ? !!zonaNat(t) : ZRE.test(t);
  const suave = t => /(^|\s)(su|suave|f[aá]cil|soltar|trote|var|cal|calentar|relax|recuperaci[oó]n|rec|descanso|parado|pausa)(\s|$|[.,:])/i.test(t);
  const medida = t => {
    t = t.trim(); let m;
    if ((m = t.match(/^(\d+)\s*h\b/i))) return { m1: +m[1], u1: 'h' };
    if ((m = t.match(/^(\d+)\s*['’´]\s*(\d+)\s*(?:"|''|”)?/))) return { m1: +(+m[1] + +m[2] / 60).toFixed(2), u1: 'min' };
    if ((m = t.match(/^(\d+)\s*(?:['’´]|min\b)/i))) return { m1: +m[1], u1: 'min' };
    if ((m = t.match(/^(\d+)\s*(?:"|''|”|seg\b|s\b)/i))) return { m1: +m[1], u1: 'seg' };
    if ((m = t.match(/^(\d+(?:[.,]\d+)?)\s*km?\b/i)) && /k/i.test(m[0])) return { m1: +m[1].replace(',', '.'), u1: 'km' };
    if ((m = t.match(/^(\d+(?:\.\d{3})?)\s*m\b/i))) return { m1: +m[1].replace('.', ''), u1: 'm' };
    if ((m = t.match(/^(\d+)(?![\d'"’´”.,x×ºª°])/i)) && +m[1] >= (dep === 'natacion' ? 25 : 100)) return { m1: +m[1], u1: 'm' };
    return null;
  };
  const aSeg = t => { const x = medida(t); return x && { min: x.m1 * 60, seg: x.m1, h: x.m1 * 3600 }[x.u1]; };
  const minW = f => f.rit ? metrosDe(f.m1, f.u1, f.z1, dep, r3s) / por * f.rit / 60 : minutosDe(f.m1, f.u1, f.z1, dep, r3s);
  const parte = (p, mult, base) => {
    p = p.trim(); if (!p) return;
    let rep = 1, m = p.match(/^(\d+)\s*[x×]\s*/i);
    if (m) { rep = +m[1]; p = p.slice(m[0].length); }
    let med = medida(p);
    if (!med && base) { med = base; if (m) rep = rep; else { const n = p.match(/^(\d+)\s/); if (n) rep = +n[1]; } }
    if (!med) return;
    const f = { rep: rep * mult, ...med, z1: zona(p), m2: '', u2: 'seg', z2: 'r0' };
    if (!f.z1) { f.z1 = suave(p) ? 'r0' : 'r1'; f.sup = 1; }
    const at = p.match(/@\s*(\d+\s*['’´:]\s*\d+|\d+\s*["”])/);
    if (at && ['m', 'km'].includes(f.u1)) { const r = aSeg(at[1].replace(':', "'")); if (r) f.rit = r; }
    const d = p.match(/\bd\s*\/\s*(\d+\s*['’´]\s*\d+\s*(?:"|''|”)?|\d+\s*(?:"|''|”|['’´]|min\b|seg\b|s\b|m\b|km\b))\s*(R\s?[0-6](?:\s?\+|p\b)?)?/i);
    if (d) { const x = medida(d[1]); if (x) { f.m2 = x.m1; f.u2 = x.u1 === 'h' ? 'min' : x.u1; } if (d[2]) f.z2 = zona(' ' + d[2]); }
    const c = p.match(/\bc\s*\/\s*(\d+\s*['’´:]\s*\d+|\d+\s*["”'’´])/i);
    if (c && !d) { const ciclo = aSeg(c[1].replace(':', "'")); if (ciclo) { const r = Math.round(ciclo - minW(f) * 60); if (r > 0) { f.m2 = r; f.u2 = 'seg'; } } }
    filas.push(f);
  };
  const partes = (t, mult, base) => t.split(/\s\+\s/).forEach(p => parte(p, mult, base));
  let multBloque = 1, base = null;
  String(txt || '').split(/\n/).forEach(l => {
    const linea = l.trim().replace(/^[-–•·*]\s*/, '');
    if (!linea) { multBloque = 1; base = null; return; }
    if (/^\d+\s*[º°ª]/.test(linea) || /^\d+\s*[.)]\s/.test(linea)) return; // detalle de cada repetición ("1º: 50 puños…")
    let m = linea.match(/^(\d+)\s*(?:veces|bloques|rondas|series)\b[^:]*:?\s*$/i) || linea.match(/^(\d+)\s*[x×]\s*(?:\[[^\]\d]*\]|[a-záéíóúñ][a-záéíóúñ ]*)?\s*:?\s*$/i);
    const vz = linea.match(/\(\s*(\d+)\s*veces\s*\)/i); // "15': 30\" prog + 2'30\" R0 (5 veces)"
    if (vz && !m) { partes(linea.replace(vz[0], '').replace(/^[^:]{1,12}:\s*/, ''), +vz[1] * multBloque); return; }
    if (m) { multBloque = +m[1]; base = null; return; }
    if ((m = linea.match(/^(\d+)\s*[x×]\s*(\d+)\s*:\s*$/i))) { base = { m1: +m[2], u1: 'm', n: +m[1] }; return; } // "9x200:" y debajo "3 R1+ …"
    if ((m = linea.match(/^(\d+)\s*[x×]\s*\((.*)\)/i))) { partes(m[2], +m[1] * multBloque); return; }
    if ((m = linea.match(/^(\d+)\s*[x×]\s*([^:]*):\s*(.+)$/i)) && !/(@|[cd]\s*\/)\s*\d*$/i.test(m[2]) && hayZ(m[3]) && (m[2] = m[3])) { partes(m[2], +m[1] * multBloque); return; } // "2x6': 2' R1 + 2' R2…"
    if ((m = linea.match(/^([^:]{1,24}):\s*(.+)$/)) && !/(@|[cd]\s*\/)\s*\d*$/i.test(m[1])) { // no si los «:» son de una hora («@ 1:40») // "400: 75 cr + 25 otro estilo" o "15': 10' R0 + 5' R1"
      if (hayZ(m[2]) && /^\s*(\d+\s*[x×]\s*)?\d/.test(m[2])) { partes(m[2], multBloque); return; }
      if (medida(m[1].replace(/^\d+\s*[x×]\s*/i, '')) || /^\d+\s*[x×]/.test(m[1])) { parte(m[1] + ' ' + (zona(linea) ? znDe(dep, zona(linea)) : m[2]), multBloque); return; }
    }
    if (base && /^\d+\s/.test(linea) && !medida(linea.replace(/^\d+\s+/, ''))) { parte(linea, multBloque, base); return; }
    partes(linea, multBloque);
  });
  return filas;
}

/* ---------- Estado ---------- */
const S = {
  auth: LS.get('abs2-auth', null), // {modo:'coach', clave} | {modo:'dep', id, pin, nombre}
  datos: { deportista: [], grupo: [], ejercicio: [], sesion: [], plan: [], registro: [], referencia: [], actividad: [], mensaje: [], checkin: [], favorita: [], video: [] },
  lista: null, tab: null, ui: { clip: LS.get('abs2-clip', []) }, guardando: 0,
};
const D = S.datos;
const byId = (t, id) => (D[t] || []).find(x => x.id === id);
const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');
const depsOrd = () => D.deportista.filter(d => !d.archivado).sort(porNombre);
const gruposOrd = () => [...D.grupo].sort(porNombre);
// Pausa: temporadas en las que un cliente no entrena, d.pausas = [{ desde, hasta }] (hasta = último día en pausa; vacío = sin fecha de vuelta).
// Sus sesiones no se tocan. Las que caen en la pausa y no ha hecho no cuentan como pendientes. En el servidor, enPausa_ corta los avisos al móvil.
const pausaDe = (d, k = key(today())) => (d?.pausas || []).find(p => p.desde <= k && (!p.hasta || k <= p.hasta));
const enPausa = (d, k) => !!pausaDe(d, k);
const vuelveEl = p => p?.hasta ? key(addDays(parseKey(p.hasta), 1)) : '';
const cuentaSes = (s, d) => !enPausa(d, s.fecha) || !!hechaPor(s, d);
const nomDep = d => d.nombre + (enPausa(d) ? ' (en pausa)' : '');
const txtPausa = p => `En pausa desde el ${fmtD(parseKey(p.desde))}${p.hasta ? ` · vuelve el ${fmtD(parseKey(vuelveEl(p)))}` : ' · sin fecha de vuelta'}`;
function ponerPausa(id, vuelve) {
  const d = clone(byId('deportista', id)), p = pausaDe(d), hasta = vuelve ? key(addDays(parseKey(vuelve), -1)) : '';
  if (p) p.hasta = hasta; else d.pausas = [...(d.pausas || []), { desde: key(today()), hasta }];
  guardar([{ tipo: 'deportista', doc: d }]); toast(p ? 'Fecha de vuelta cambiada' : `${d.nombre.split(' ')[0]} está en pausa`);
}
function quitarPausa(id) {
  const d = clone(byId('deportista', id)), p = pausaDe(d); if (!p) return;
  p.hasta = key(addDays(today(), -1)); p.auto = false; d.pausas = d.pausas.filter(x => !x.hasta || x.hasta >= x.desde);
  guardar([{ tipo: 'deportista', doc: d }]); toast(`${d.nombre.split(' ')[0]} vuelve a estar activo`);
}
const miembros = g => g ? depsOrd().filter(d => (d.grupos || []).includes(g.id)) : [];
// Destinatarios de una sesión: un grupo ("g:ID") o un deportista ("ID")
function quien(k) {
  if (String(k || '').startsWith('g:')) { const g = byId('grupo', k.slice(2)); return g && { k, grupo: g, nombre: g.nombre, filtro: s => s.grupo === g.id, asig: { grupo: g.id } }; }
  const d = byId('deportista', k); return d && !d.archivado && { k, dep: d, nombre: d.nombre, filtro: s => s.dep === d.id, asig: { dep: d.id } };
}
const destinos = () => [...gruposOrd().map(g => quien('g:' + g.id)), ...depsOrd().map(d => quien(d.id))];
const chipsDestinos = (attr, sel) => { const gs = gruposOrd(), ds = depsOrd(); return `${gs.length ? `<div class="l">Grupos<div class="chips">${gs.map(g => `<button type="button" class="chip" ${attr}="g:${g.id}" aria-pressed="${sel === 'g:' + g.id}"><i style="--c:var(--accent)"></i>${esc(g.nombre)}</button>`).join('')}</div></div>` : ''}<div class="l">Deportistas<div class="chips">${ds.map(d => `<button type="button" class="chip" ${attr}="${d.id}" aria-pressed="${sel === d.id}">${esc(nomDep(d))}</button>`).join('')}</div></div>`; };
// Registro de una sesión en el móvil del deportista: en las de grupo cada uno tiene el suyo
const rid = s => s.grupo ? `${s.id}~${S.yo?.id}` : s.id;
const regDe = s => s && byId('registro', rid(s));

/* ---------- API ---------- */
async function api(body) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  return r.json();
}
function toast(t, ms = 2200) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => el.hidden = true, ms);
}
// Guardado del entrenador: cola con reintento
let colaG = LS.get('abs2-cola', []);
async function guardar(docs) {
  docs.forEach(x => {
    const lista = D[x.tipo]; const i = lista.findIndex(d => d.id === x.doc.id);
    if (i >= 0) lista[i] = x.doc; else lista.push(x.doc);
  });
  colaG.push({ op: 'guardar', docs }); LS.set('abs2-cola', colaG); vaciarCola();
}
async function borrar(items) {
  // Vídeos de técnica guardados en Vercel: se borran también del almacén
  const urls = items.filter(x => x.tipo === 'video').map(x => byId('video', x.id)?.url).filter(Boolean);
  if (urls.length && window.ABS_VIDEOS && S.auth?.modo === 'coach') fetch(window.ABS_VIDEOS + '/api/borrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clave: S.auth.clave, urls }) }).catch(() => {});
  items.forEach(x => { D[x.tipo] = D[x.tipo].filter(d => d.id !== x.id); });
  colaG.push({ op: 'borrar', items }); LS.set('abs2-cola', colaG); vaciarCola();
}
let vaciando = false;
async function vaciarCola() {
  if (vaciando || !colaG.length || S.auth?.modo !== 'coach') return;
  vaciando = true; setSync('Guardando…');
  try {
    while (colaG.length) {
      const j = await api({ a: 'coach', clave: S.auth.clave, ...colaG[0] });
      if (!j.ok) throw new Error(j.error);
      colaG.shift(); LS.set('abs2-cola', colaG);
    }
    setSync('Guardado ✓');
  } catch (e) { setSync('Sin conexión: se guardará al volver la red'); }
  vaciando = false;
}
function setSync(t) { S.ui.sync = t; const el = $('#sync'); if (el) el.textContent = t; }
window.addEventListener('online', () => { vaciarCola(); enviarRegs(); });

/* ---------- Instalar en el móvil ---------- */
let promptInstalar = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptInstalar = e; document.querySelectorAll('[data-inst]').forEach(x => x.hidden = false); });
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function bannerInstalar() {
  if (instalada() || LS.get('abs2-noinst', false)) return '';
  const visible = promptInstalar || esIOS();
  return `<div class="card row" data-inst ${visible ? '' : 'hidden'}><img src="icon-192.png" alt="" width="40" height="40" style="border-radius:10px"><div class="grow"><b>Instala la app en tu móvil</b><div class="small muted">Se abre a pantalla completa desde un icono, como cualquier app.</div></div><button class="btn sm pri" id="inst">Instalar</button><button class="icon" id="noinst" aria-label="No mostrar más">✕</button></div>`;
}
function enlazarInstalar() {
  const b = $('#inst'); if (!b) return;
  b.onclick = async () => {
    if (promptInstalar) { promptInstalar.prompt(); await promptInstalar.userChoice; promptInstalar = null; document.querySelectorAll('[data-inst]').forEach(x => x.hidden = true); return; }
    abrirEd('Instalar en iPhone', `<div class="card list"><p><b>1.</b> Abre esta página en <b>Safari</b>.</p><p><b>2.</b> Pulsa el botón <b>Compartir</b> (el cuadrado con una flecha hacia arriba, abajo en el centro).</p><p><b>3.</b> Baja y elige <b>Añadir a pantalla de inicio</b>.</p><p><b>4.</b> Pulsa <b>Añadir</b>. Aparecerá el icono ABS en tu pantalla.</p></div>`, () => {}, 'Entendido');
  };
  $('#noinst').onclick = () => { LS.set('abs2-noinst', true); document.querySelectorAll('[data-inst]').forEach(x => x.remove()); };
}

/* ---------- Arranque ---------- */
async function iniciar() {
  const qs = new URLSearchParams(location.search);
  if (qs.get('strava')) { setTimeout(() => toast(qs.get('strava') === 'ok' ? 'Strava conectado: tus entrenos llegarán solos' : 'No se ha conectado Strava', 3500), 900); history.replaceState(null, '', location.pathname + (qs.get('g') ? '?g=' + encodeURIComponent(qs.get('g')) : '')); }
  // Enlaces de los avisos al móvil (?dia=…, ?informe=…, ?video=…)
  ['dia', 'informe', 'video', 'ses', 'pend'].forEach(k => { if (qs.get(k)) S.deep = { k, v: qs.get(k), dep: qs.get('dep') || '' }; });
  if (S.deep) history.replaceState(null, '', location.pathname + (qs.get('g') ? '?g=' + encodeURIComponent(qs.get('g')) : ''));
  if (S.auth?.modo === 'coach') return entrarCoach(S.auth.clave, true);
  if (S.auth?.modo === 'dep') return entrarDep(S.auth.id, S.auth.pin, true);
  pantallaAcceso();
}
// Código del grupo: llega en el enlace (?g=CODIGO) y se recuerda en el móvil
function codigoG() {
  const u = new URLSearchParams(location.search).get('g');
  if (u) LS.set('abs2-g', u.trim().toUpperCase());
  return LS.get('abs2-g', '');
}
const codigoAlta = () => new URLSearchParams(location.search).get('alta') || '';
async function cargarLista() {
  const g = codigoG(), al = codigoAlta();
  try { const j = await api(al ? { a: 'lista', alta: al } : g ? { a: 'lista', g } : { a: 'lista' }); if (j.ok) { if (j.grupoMal) LS.del('abs2-g'); S.lista = j; LS.set('abs2-lista', j); } }
  catch (e) { S.lista = LS.get('abs2-lista', null); }
}
function salir() { LS.del('abs2-auth'); LS.del('abs2-cache'); S.auth = null; location.reload(); }

/* ---------- Alta con el enlace personal (…/?alta=CÓDIGO) ---------- */
function pantallaAlta(L) {
  const box = $('#lg'), pinIn = id => `<input class="f mono" id="${id}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="new-password" required>`;
  if (L.altaOk === false) { box.innerHTML = `<h2>Enlace no válido</h2><p class="muted">Este enlace ya no sirve. Pide a tu entrenador el enlace nuevo.</p><button class="btn ghost sm" id="yaT">Ya tengo perfil: entrar</button>`; $('#yaT').onclick = () => { S.verLista = true; history.replaceState(null, '', location.pathname); pantallaAcceso(); }; return; }
  box.innerHTML = `<h2>Crea tu perfil</h2><p class="muted small" style="margin-top:0">Tu entrenador te ha invitado a ABS Entrenamiento. Escribe tu nombre y elige un PIN de 4 cifras: es lo que usarás para entrar.</p>
    <form id="fa" class="list"><label class="l">Nombre y apellido<input class="f" id="an" autocomplete="name" required></label>
      <label class="l">Elige un PIN de 4 cifras${pinIn('ap')}</label><label class="l">Repite el PIN${pinIn('ap2')}</label>
      <div class="l">¿Qué entrenas?<div class="chips">${Object.entries(DEP).map(([k, v]) => `<button type="button" class="chip" data-adp="${k}" aria-pressed="false"><i style="--c:${v.c}"></i>${v.n}</button>`).join('')}</div></div>
      <label class="l">¿Cuál es tu objetivo? (opcional)<input class="f" id="aob" placeholder="p. ej. aprobar la oposición, bajar de 1:05 en 100 libre…"></label>
      <label class="l">¿Tienes alguna lesión o molestia? (opcional)<input class="f" id="ale" placeholder="Si no, déjalo vacío"></label>
      <div class="l">¿Qué días puedes entrenar? (opcional)<div class="chips">${DIAS.map((n, i) => `<button type="button" class="chip" data-adia="${i + 1}" aria-pressed="false">${n}</button>`).join('')}</div></div>
      <button class="btn pri">Crear mi perfil y entrar</button><p id="erra" class="small" style="color:var(--bad)"></p></form>
    <button class="btn ghost sm" id="yaT" type="button">Ya tengo perfil: entrar</button>`;
  box.querySelectorAll('[data-adp],[data-adia]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
  $('#yaT').onclick = () => { S.verLista = true; pantallaAcceso(); };
  $('#fa').onsubmit = async e => {
    e.preventDefault();
    const nombre = $('#an').value.trim(), pin = $('#ap').value, err = $('#erra');
    if (nombre.split(/\s+/).length < 2) return err.textContent = 'Escribe tu nombre y apellido.';
    if (!/^\d{4}$/.test(pin)) return err.textContent = 'El PIN tiene que tener 4 cifras.';
    if (pin !== $('#ap2').value) return err.textContent = 'Los dos PIN no coinciden.';
    const sel = a => [...box.querySelectorAll(`[${a}][aria-pressed="true"]`)].map(b => b.getAttribute(a));
    err.textContent = 'Creando tu perfil…';
    try {
      const j = await api({ a: 'alta', alta: codigoAlta(), nombre, pin, deportes: sel('data-adp'), ficha: { objetivo: $('#aob').value.trim(), lesion: $('#ale').value.trim(), dias: sel('data-adia').map(Number) } });
      if (!j.ok) return err.textContent = ({ existe: 'Ya hay alguien con ese nombre. Pulsa «Ya tengo perfil» y entra con tu PIN.', enlace: 'Este enlace ya no sirve. Pide el nuevo a tu entrenador.', nombre: 'Escribe tu nombre y apellido.', pin: 'El PIN tiene que tener 4 cifras.' })[j.error] || 'No se pudo crear.';
      history.replaceState(null, '', location.pathname); S.lista = null; entrarDep(j.id, pin);
      setTimeout(() => toast('¡Listo! Tu entrenador ya puede prepararte el plan.', 4000), 1200);
    } catch (x) { err.textContent = 'No hay conexión.'; }
  };
}
/* ---------- Pantalla de acceso ---------- */
async function pantallaAcceso(modo = 'dep') {
  document.body.innerHTML = `<main class="narrow"><div class="login"><div class="row"><div class="logo">ABS</div><div><b>ABS Entrenamiento</b><div class="small muted">Plan, registro y carga</div></div></div><div id="lg" class="card">Conectando con la hoja del entrenador…</div><div id="instL"></div></div></main>`;
  if (!$('#ed')) document.body.insertAdjacentHTML('beforeend', dialogs()), setupDialogs();
  $('#instL').innerHTML = bannerInstalar(); enlazarInstalar();
  if (!S.lista) await cargarLista();
  const L = S.lista || { deportistas: [], entrenador: true };
  const box = $('#lg');
  if (modo === 'coach') {
    const nueva = !L.entrenador;
    box.innerHTML = `<h2>${nueva ? 'Crea tu clave de entrenador' : 'Entrenador'}</h2><p class="muted small">${nueva ? 'La usarás para entrar a gestionar deportistas, planes y carga. Mínimo 4 caracteres.' : 'Escribe tu clave.'}</p>
      <form id="fc" class="list"><input class="f" id="cl" type="password" autocomplete="current-password" placeholder="Clave" required minlength="4">${nueva ? '<input class="f" id="cl2" type="password" placeholder="Repite la clave" required>' : ''}
      <button class="btn pri">${nueva ? 'Crear y entrar' : 'Entrar'}</button><p id="err" class="small" style="color:var(--bad)"></p></form>
      <button class="btn ghost sm" id="vd">← Soy deportista</button>`;
    $('#vd').onclick = () => pantallaAcceso('dep');
    $('#fc').onsubmit = async e => {
      e.preventDefault(); const c = $('#cl').value;
      if (nueva && c !== $('#cl2').value) return $('#err').textContent = 'Las claves no coinciden.';
      if (nueva) { const j = await api({ a: 'coach', op: 'crearClave', clave: c }); if (!j.ok) return $('#err').textContent = 'No se pudo crear la clave.'; }
      entrarCoach(c);
    };
    return;
  }
  const deps = L.deportistas || [], G = L.grupo;
  if (codigoAlta() && !S.verLista) return pantallaAlta(L);
  const pinIn = (id, extra = '') => `<input class="f mono" id="${id}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required ${extra}>`;
  box.innerHTML = `${G ? `<p class="small muted" style="margin:0">Grupo</p><h2 style="margin-top:0">${esc(G.nombre)}</h2>` : '<h2>Entra</h2>'}
    ${L.grupoMal ? '<p class="small" style="color:var(--bad)">Ese enlace de grupo no existe. Pide el enlace nuevo a tu entrenador.</p>' : ''}
    <form id="fd" class="list"><label class="l">Nombre y apellido<input class="f" id="dn" autocomplete="username" autocapitalize="words" required placeholder="Como te dio de alta tu entrenador"></label>
    <label class="l"><span id="pnL">PIN (4 cifras)</span>${pinIn('pn', 'autocomplete="current-password"')}</label>
    <label class="l hidden" id="pn2W">Es tu primera vez: repite el PIN para crearlo${pinIn('pn2')}</label>
    <button class="btn pri">Entrar</button><p id="err" class="small" style="color:var(--bad)"></p></form>
    ${G ? `<button class="btn ghost" id="vu" type="button">¿Es tu primera vez? Únete al grupo</button>
    <form id="fu" class="list hidden"><label class="l">Nombre y apellido<input class="f" id="un" autocomplete="name" required></label>
      <label class="l">Elige un PIN de 4 cifras (lo usarás para entrar)${pinIn('up')}</label>
      <label class="l">Repite el PIN${pinIn('up2')}</label>
      <label class="l">¿Cuál es tu objetivo? (opcional)<input class="f" id="uob" placeholder="p. ej. bajar de 1:05 en 100 libre, aprobar la oposición…"></label>
      <label class="l">¿Tienes alguna lesión o molestia? (opcional)<input class="f" id="ule" placeholder="Si no, déjalo vacío"></label>
      <div class="l">¿Qué días puedes entrenar? (opcional)<div class="chips">${DIAS.map((n, i) => `<button type="button" class="chip" data-udia="${i + 1}" aria-pressed="false">${n}</button>`).join('')}</div></div>
      <button class="btn pri">Unirme y entrar</button><p id="erru" class="small" style="color:var(--bad)"></p></form>` : ''}
    <button class="btn ghost sm" id="vc" type="button">Soy el entrenador →</button>`;
  $('#vc').onclick = () => pantallaAcceso('coach');
  $('#pn2').required = false;
  $('#fd').onsubmit = async e => {
    e.preventDefault();
    const nombre = $('#dn').value.trim(), pin = $('#pn').value, err = $('#err'), primera = !$('#pn2W').classList.contains('hidden');
    if (!/^\d{4}$/.test(pin)) return err.textContent = 'El PIN tiene que tener 4 cifras.';
    if (primera && pin !== $('#pn2').value) return err.textContent = 'Los dos PIN no coinciden.';
    err.textContent = 'Entrando…';
    try {
      const j = await api({ a: 'entrar', nombre, pin, pin2: primera ? $('#pn2').value : '' });
      if (j.ok) { err.textContent = ''; return entrarDep(j.id, pin); }
      if (j.error === 'nuevo') { $('#pn2W').classList.remove('hidden'); $('#pn2').required = true; $('#pn2').focus(); return err.textContent = ''; }
      err.textContent = ({ pin: 'Nombre o PIN incorrectos.', espera: 'Demasiados intentos. Espera 15 minutos o pide ayuda a tu entrenador.' })[j.error] || 'No se pudo entrar.';
    } catch (x) { err.textContent = 'No hay conexión.'; }
  };
  if (G) {
    $('#vu').onclick = () => { $('#fu').classList.toggle('hidden'); $('#un').focus(); };
    document.querySelectorAll('[data-udia]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
    $('#fu').onsubmit = async e => {
      e.preventDefault();
      const nombre = $('#un').value.trim(), pin = $('#up').value, err = $('#erru');
      if (!/^\d{4}$/.test(pin)) return err.textContent = 'El PIN tiene que tener 4 cifras.';
      if (pin !== $('#up2').value) return err.textContent = 'Los dos PIN no coinciden.';
      err.textContent = 'Entrando…';
      try {
        const ficha = { objetivo: $('#uob').value.trim(), lesion: $('#ule').value.trim(), dias: [...document.querySelectorAll('[data-udia][aria-pressed="true"]')].map(b => +b.dataset.udia) };
        const j = await api({ a: 'unirse', g: codigoG(), nombre, pin, ficha });
        if (!j.ok) return err.textContent = ({ existe: 'Ya hay alguien con ese nombre. Entra arriba con tu nombre y tu PIN.', grupo: 'Ese grupo ya no existe.', nombre: 'Escribe tu nombre y apellido.', pin: 'El PIN tiene que tener 4 cifras.' })[j.error] || 'No se pudo completar.';
        S.lista = null; entrarDep(j.id, pin);
      } catch (x) { err.textContent = 'No hay conexión.'; }
    };
  }
}

/* ======================================================================
   MODO ENTRENADOR
   ====================================================================== */
async function entrarCoach(clave, silencioso) {
  const cache = LS.get('abs2-cache', null);
  if (silencioso && cache?.modo === 'coach') { Object.assign(D, cache.datos); marcoCoach(); }
  try {
    const j = await api({ a: 'coach', op: 'todo', clave });
    if (!j.ok) { if (j.error === 'clave') { LS.del('abs2-auth'); return silencioso ? pantallaAcceso('coach') : ($('#err').textContent = 'Clave incorrecta.'); } throw 0; }
    S.auth = { modo: 'coach', clave }; LS.set('abs2-auth', S.auth);
    for (const t of Object.keys(D)) D[t] = j.datos[t] || [];
    // Series escritas (transcritas de las imágenes de Instagram): se añaden a su entrenamiento de referencia si no tiene una propia
    (j.datos.serie || []).forEach(x => { const r = D.referencia.find(d => d.id === x.id); if (r && !r.serie && x.serie) r.serie = x.serie; });
    // aplica lo que quedó pendiente en la cola
    colaG.forEach(c => c.op === 'guardar' ? c.docs.forEach(x => { const l = D[x.tipo]; const i = l.findIndex(d => d.id === x.doc.id); if (i >= 0) l[i] = x.doc; else l.push(x.doc); }) : c.items.forEach(x => D[x.tipo] = D[x.tipo].filter(d => d.id !== x.id)));
    LS.set('abs2-cache', { modo: 'coach', datos: D });
    migrarCats(); migrarBib(); migrarEstilos(); marcoCoach(); abrirDeep(); vaciarCola(); importarFastForce(); importarFastForceV2(); importarFastForceV3(); importarHyroxDavid(); importarHyroxMayo().then(importarHyroxTransicion).then(importarHyroxX16).then(importarHyroxGrupo5).then(importarHyroxPrevencion).then(importarHyroxX16Real).then(importarHyroxX16Real2).then(importarHyroxHP).then(importarHyroxV18).then(importarHyroxTrineo).then(importarHyroxCadenas).then(importarHyroxMMSS).then(importarHyroxNerea); importarNoaEne27().then(importarNoaEne27Fechas); importarNachoEne27().then(importarNachoEne27Videos).then(importarNachoEne27Series); stravaSyncCoach(); pushCoach();
  } catch (e) {
    if (cache?.modo === 'coach') { Object.assign(D, cache.datos); marcoCoach(); setSync('Sin conexión: trabajando con la última copia'); }
    else if (!silencioso) $('#err').textContent = 'No hay conexión con la hoja.';
  }
}
// Iconos de trazo (24×24) para la barra lateral / inferior
const ICO = {
  inicio: '<path d="M4 10.5L12 4l8 6.5V19a1 1 0 01-1 1h-4.5v-6h-5v6H5a1 1 0 01-1-1z"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  dep: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  piscina: '<path d="M2 17c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M2 21c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><circle cx="15" cy="5" r="2"/><path d="M4 13l5-4 3 2 4-3"/>',
  grupos: '<circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6M15 15c2.5-.4 4.6.8 5.4 3.6"/>',
  bib: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  planes: '<path d="M4 18h3v-6H4zM10.5 18h3V8h-3zM17 18h3V5h-3z"/>',
  bd: '<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
  ia: '<path d="M12 3.5l1.8 4.7 4.7 1.8-4.7 1.8L12 16.5l-1.8-4.7L5.5 10l4.7-1.8zM18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/>',
  carga: '<path d="M3.5 18.5l5-6 4 3.5 7.5-9"/><path d="M15 7h5v5"/>',
  mas: '<circle cx="5.5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18.5" cy="12" r="1.4"/>',
  hoy: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  semana: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  micarga: '<path d="M3.5 18.5l5-6 4 3.5 7.5-9"/><path d="M15 7h5v5"/>',
  salir: '<path d="M14 4.5h4a2 2 0 012 2v11a2 2 0 01-2 2h-4M10 16l4-4-4-4M14 12H3.5"/>',
};
const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ''}</svg>`;
// Las cuatro primeras van siempre en la barra del móvil; el resto, en «Más»
const TABS_C = [['inicio', 'Inicio'], ['cal', 'Calendario'], ['piscina', 'Piscina'], ['dep', 'Deportistas'], ['grupos', 'Grupos'], ['bib', 'Biblioteca'], ['planes', 'Planes'], ['bd', 'Base de datos'], ['ia', 'Asistente IA'], ['carga', 'Estadísticas']];
function marcoCoach() {
  S.tab = S.tab || 'inicio';
  const tit = TABS_C.find(t => t[0] === S.tab)?.[1] || '';
  document.body.innerHTML = `<div class="shell"><aside class="side" aria-label="Secciones"><div class="logo">ABS</div>
      <nav>${TABS_C.map(([k, n], i) => `<button type="button" class="${i > 3 ? 'extra' : ''}" data-tab="${k}" aria-pressed="${S.tab === k}" title="${n}">${ico(k)}<span>${n}</span></button>`).join('')}
      <button type="button" class="mas" id="mas" aria-expanded="false" aria-pressed="${TABS_C.slice(4).some(t => t[0] === S.tab)}">${ico('mas')}<span>Más</span></button></nav>
      <button type="button" class="sout" id="out2" title="Salir">${ico('salir')}<span>Salir</span></button></aside>
    <div class="content"><header class="topbar"><div class="logo m">ABS</div><div class="grow"><small>Entrenador</small><h1>${tit}</h1></div><span id="sync" class="small muted">${esc(S.ui.sync || '')}</span><button class="btn sm ghost refr" id="refr" title="Actualizar la app" aria-label="Actualizar la app"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg></button><button class="btn sm ghost out" id="out">Salir</button></header>
    <main id="main"></main></div></div>
    <div class="masmenu" id="masmenu" hidden>${TABS_C.slice(4).map(([k, n]) => `<button type="button" data-tab="${k}" aria-pressed="${S.tab === k}">${ico(k)}${n}</button>`).join('')}</div>${dialogs()}`;
  $('#out').onclick = salir; $('#out2').onclick = salir;
  $('#mas').onclick = e => { e.stopPropagation(); const mm = $('#masmenu'); mm.hidden = !mm.hidden; $('#mas').setAttribute('aria-expanded', !mm.hidden); };
  if (!S.masL) { S.masL = 1; document.addEventListener('click', e => { const mm = $('#masmenu'); if (mm && !mm.hidden && !mm.contains(e.target)) mm.hidden = true; }); }
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; LS.set('abs2-tab', S.tab); S.ui.selOn = false; S.ui.sel?.clear(); $('#selbar')?.remove(); marcoCoach(); scrollTo(0, 0); });
  setupDialogs();
  renderCoach();
}
function renderCoach() {
  LS.set('abs2-cache', { modo: 'coach', datos: D });
  const m = $('#main');
  if (S.tab !== 'cal') $('#clipbar')?.remove();
  ({ inicio: vInicio, piscina: vPiscina, dep: vDeportistas, grupos: vGrupos, cal: vCalendario, planes: vPlanes, bib: vBiblioteca, bd: vBaseDatos, ia: vIA, carga: vCarga })[S.tab](m);
}

// Paso único: carga en el grupo Preparación física CDNS las 11 sesiones del mesociclo Fast Force (23/11–16/12),
// justo después del High Force. Solo añade las que faltan, así que no pisa nada.
// Fast Force v2 (19/11): movilidad MMSS + MMII, activación core + hombro + glúteo medio, lunes de alta carga a máxima velocidad
// (pérdida de velocidad 20-20-15-10 %) y sábado de dynamic effort. Sustituye las sesiones cdns-ff-* que aún no tengan registros.
// Fast Force v3 (19/11): el lunes pasa a series y repeticiones fijas (4-5 × 6-4) con pérdida de velocidad máxima 20-20-15-10 %.
async function importarFastForceV3() {
  if (LS.get('abs2-mig-fastforce3', false)) return;
  try {
    const docs = await (await fetch('migracion-fast-force-v3.json', { cache: 'no-store' })).json();
    const libres = docs.filter(x => !D.registro.some(r => r.ses === x.doc.id));
    if (libres.length) { guardar(libres); renderCoach(); toast('Fast Force: lunes de alta carga actualizado', 3500); }
    LS.set('abs2-mig-fastforce3', true);
  } catch (e) {}
}
async function importarFastForceV2() {
  if (LS.get('abs2-mig-fastforce2', false)) return;
  try {
    const docs = await (await fetch('migracion-fast-force-v2.json', { cache: 'no-store' })).json();
    const libres = docs.filter(x => !D.registro.some(r => r.ses === x.doc.id));
    if (libres.length) { guardar(libres); renderCoach(); toast('Fast Force actualizado (movilidad, activación y día de alta carga)', 3500); }
    LS.set('abs2-mig-fastforce2', true);
  } catch (e) {}
}
async function importarFastForce() {
  if (LS.get('abs2-mig-fastforce', false)) return;
  try {
    const docs = await (await fetch('migracion-fast-force.json', { cache: 'no-store' })).json();
    const faltan = docs.filter(x => !byId(x.tipo, x.doc.id));
    if (faltan.length) { guardar(faltan); renderCoach(); toast('Fast Force cargado en Preparación física CDNS (23/11–16/12)', 3500); }
    LS.set('abs2-mig-fastforce', true);
  } catch (e) {}
}

// Paso único: carga en el perfil de David Lata las 24 sesiones de Hyrox en pareja (2/11–13/12), aunque coincidan
// con las de sus grupos. Si el perfil no existe, lo crea sin PIN (lo elige él la primera vez que entra).
async function importarHyroxDavid() {
  if (LS.get('abs2-mig-hyrox-dl', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    let d = todos.find(x => !x.archivado) || todos[0];
    const nuevos = [];
    if (!d) { d = { id: 'd' + uid(), nombre: 'David Lata', pin: '', deportes: ['fuerza', 'carrera', 'otro'], grupos: [], notas: 'Hyrox 13 de diciembre (en pareja).' }; nuevos.push({ tipo: 'deportista', doc: d }); }
    const faltan = docs.filter(x => !byId('sesion', x.doc.id)).map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }));
    if (nuevos.length || faltan.length) { guardar([...nuevos, ...faltan]); renderCoach(); toast('Hyrox cargado en el perfil de David Lata (2/11–13/12)', 3500); }
    LS.set('abs2-mig-hyrox-dl', true);
  } catch (e) {}
}

// Paso único: carga en el perfil de David Lata el plan de Hyrox dobles de mayo 2027 (21/12–29/5, 6 días por semana, en pareja),
// aunque coincida con las sesiones de sus grupos. Solo añade las que faltan.
async function importarHyroxMayo() {
  if (LS.get('abs2-mig-hyrox-mayo', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-mayo.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    let d = todos.find(x => !x.archivado) || todos[0];
    const nuevos = [];
    if (!d) { d = { id: 'd' + uid(), nombre: 'David Lata', pin: '', deportes: ['fuerza', 'carrera', 'otro'], grupos: [], notas: 'Hyrox dobles mayo 2027 (en pareja).' }; nuevos.push({ tipo: 'deportista', doc: d }); }
    const faltan = docs.filter(x => !byId('sesion', x.doc.id)).map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }));
    if (nuevos.length || faltan.length) { guardar([...nuevos, ...faltan]); renderCoach(); toast('Hyrox de mayo cargado en el perfil de David Lata (21/12–29/5)', 3500); }
    LS.set('abs2-mig-hyrox-mayo', true);
  } catch (e) {}
}

// Paso único: semana de transición 15–20/12 en el perfil de David Lata, antes del Hyrox de mayo. Solo añade las que faltan.
async function importarHyroxTransicion() {
  if (LS.get('abs2-mig-hyrox-trans', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-transicion.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return; // el perfil lo crea importarHyroxMayo; se reintenta en la próxima apertura
    const faltan = docs.filter(x => !byId('sesion', x.doc.id)).map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }));
    if (faltan.length) { guardar(faltan); renderCoach(); toast('Semana de transición (15–20/12) cargada en el perfil de David Lata', 3500); }
    LS.set('abs2-mig-hyrox-trans', true);
  } catch (e) {}
}

// Paso único: sustituye la sesión del miércoles 16/12 (hyx-my-c23-16) por fuerza combinada con ergómetros para 2 parejas.
async function importarHyroxX16() {
  if (LS.get('abs2-mig-hyrox-x16', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-x16.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return; // el perfil lo crea importarHyroxMayo; se reintenta en la próxima apertura
    guardar(docs.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach();
    toast('Entreno de hoy (fuerza + ergos en pareja) cargado en el perfil de David Lata', 3500);
    LS.set('abs2-mig-hyrox-x16', true);
  } catch (e) {}
}

// Paso único: adapta el plan de Hyrox de David Lata al grupo de 5 y al material del gimnasio (sin trineo, cajón ni banco;
// airbike en vez de bici) y rehace el miércoles 16/12 para 5 personas. Sustituye las sesiones por id.
async function importarHyroxGrupo5() {
  if (LS.get('abs2-mig-hyrox-g5', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-grupo5.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    guardar(docs.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach();
    toast('Plan de Hyrox adaptado al grupo de 5 y a vuestro material', 3500);
    LS.set('abs2-mig-hyrox-g5', true);
  } catch (e) {}
}

// Paso único: días de fuerza del plan de Hyrox de David Lata con prevención (glúteo medio, hombro y gemelo)
// y pliometría / fuerza explosiva según la fase. Sustituye las sesiones por id.
async function importarHyroxPrevencion() {
  if (LS.get('abs2-mig-hyrox-prev', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-prevencion.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    guardar(docs.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach();
    toast('Días de fuerza con prevención y pliometría cargados en el perfil de David Lata', 3500);
    LS.set('abs2-mig-hyrox-prev', true);
  } catch (e) {}
}

// Paso único: el miércoles 16/12 queda con lo que se hizo de verdad (derivado olímpico + 3 circuitos).
async function importarHyroxX16Real() {
  if (LS.get('abs2-mig-hyrox-x16r', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-x16-real.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    guardar(docs.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach();
    toast('Sesión del 16/12 actualizada con lo que hicisteis', 3500);
    LS.set('abs2-mig-hyrox-x16r', true);
  } catch (e) {}
}

async function importarHyroxX16Real2() {
  if (LS.get('abs2-mig-hyrox-x16r2', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-x16-real2.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    guardar(docs.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach();
    toast('Sesión del 16/12: jump shrug / clean pull apuntado', 3500);
    LS.set('abs2-mig-hyrox-x16r2', true);
  } catch (e) {}
}

// Paso único (17/12): rehace el plan de Hyrox de David Lata desde el 18/12 con el formato de Hyrox Program
// (fuerza → fuerza específica → workout; carrera: fartlek, series y compromise run). Sustituye por id las sesiones sin registros.
async function importarHyroxHP() {
  if (LS.get('abs2-mig-hyrox-hp', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-hp.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    const libres = docs.filter(x => !D.registro.some(r => r.ses === x.doc.id));
    if (libres.length) { guardar(libres.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach(); toast('Plan de Hyrox rehecho con el formato Hyrox Program (desde el 18/12)', 3500); }
    LS.set('abs2-mig-hyrox-hp', true);
  } catch (e) {}
}

// Paso único (17/12): el viernes 18/12 pasa a ser específico con fuerza (el jueves ya corrió).
async function importarHyroxV18() {
  if (LS.get('abs2-mig-hyrox-v18', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-v18.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    guardar(docs.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach();
    toast('Viernes 18/12: específico con fuerza', 3500);
    LS.set('abs2-mig-hyrox-v18', true);
  } catch (e) {}
}

// Paso único (18/12): tienen dos trineos. Vuelven el sled push y el sled pull al plan de Hyrox de David Lata
// (sustituyen al airbike solo piernas y al remo con barra). Sustituye por id las sesiones sin registros.
async function importarHyroxTrineo() {
  if (LS.get('abs2-mig-hyrox-trineo', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-trineo.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    const libres = docs.filter(x => !D.registro.some(r => r.ses === x.doc.id));
    if (libres.length) { guardar(libres.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach(); toast('Sled push y sled pull de vuelta en el plan de Hyrox', 3500); }
    LS.set('abs2-mig-hyrox-trineo', true);
  } catch (e) {}
}

async function importarHyroxCadenas() {
  if (LS.get('abs2-mig-hyrox-cadenas', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-cadenas.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    const libres = docs.filter(x => !D.registro.some(r => r.ses === x.doc.id));
    if (libres.length) { guardar(libres.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach(); toast('Nuevas cadenas de estaciones en los viernes de Hyrox', 3500); }
    LS.set('abs2-mig-hyrox-cadenas', true);
  } catch (e) {}
}

async function importarHyroxMMSS() {
  if (LS.get('abs2-mig-hyrox-mmss', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-david-mmss.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'david lata');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    const libres = docs.filter(x => !D.registro.some(r => r.ses === x.doc.id));
    if (libres.length) { guardar(libres.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach(); toast('Biseries de Hyrox: ahora tren superior + tren inferior', 3500); }
    LS.set('abs2-mig-hyrox-mmss', true);
  } catch (e) {}
}

async function importarHyroxNerea() {
  if (LS.get('abs2-mig-hyrox-nerea', false)) return;
  try {
    const docs = await (await fetch('migracion-hyrox-nerea.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre) === 'nerea lopez');
    const d = todos.find(x => !x.archivado) || todos[0];
    if (!d) return;
    const libres = docs.filter(x => !D.registro.some(r => r.ses === x.doc.id));
    if (libres.length) { guardar(libres.map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }))); renderCoach(); toast('Plan de Hyrox copiado al perfil de Nerea López', 3500); }
    LS.set('abs2-mig-hyrox-nerea', true);
  } catch (e) {}
}

/* Noa Morales · mesociclo de fuerza xaneiro 2027 (4 semanas, martes y jueves). Solo en ABS. */
async function importarNoaEne27() {
  if (LS.get('abs2-mig-noa-ene27', false)) return;
  try {
    const docs = await (await fetch('migracion-noa-ene27.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre).startsWith('noa'));
    const pref = todos.filter(x => n(x.nombre).includes('morales'));
    const lista = pref.length ? pref : todos;
    let d = lista.find(x => !x.archivado) || lista[0];
    const nuevos = [];
    if (!d) { d = { id: 'd' + uid(), nombre: 'Noa Morales Sánchez', pin: '', deportes: ['fuerza'], grupos: [], notas: 'Principiante. 2 días/semana (martes e xoves).' }; nuevos.push({ tipo: 'deportista', doc: d }); }
    const faltan = docs.filter(x => !byId('sesion', x.doc.id)).map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }));
    if (nuevos.length || faltan.length) { guardar([...nuevos, ...faltan]); renderCoach(); toast('Nuevo mesociclo de Noa (enero, 8 sesiones)', 3500); }
    LS.set('abs2-mig-noa-ene27', true);
  } catch (e) {}
}

/* Noa · el mesociclo empieza el 30 de diciembre: mueve las fechas de las sesiones ya importadas */
async function importarNoaEne27Fechas() {
  if (LS.get('abs2-mig-noa-ene27-f2', false)) return;
  try {
    const docs = await (await fetch('migracion-noa-ene27.json', { cache: 'no-store' })).json();
    const cambios = docs.map(x => { const s = byId('sesion', x.doc.id); return s && s.fecha !== x.doc.fecha ? { tipo: 'sesion', doc: { ...s, fecha: x.doc.fecha, diaTxt: x.doc.diaTxt, subtitulo: x.doc.subtitulo, plan: x.doc.plan } } : null; }).filter(Boolean);
    if (cambios.length) { guardar(cambios); renderCoach(); toast('Mesociclo de Noa: empieza hoy, 30 de diciembre', 3500); }
    LS.set('abs2-mig-noa-ene27-f2', true);
  } catch (e) {}
}

/* Nacho Varela · mesociclo de fuerza enero 2027 (4 semanas, martes y jueves). Solo en ABS. */
async function importarNachoEne27() {
  if (LS.get('abs2-mig-nacho-ene27', false)) return;
  try {
    const docs = await (await fetch('migracion-nacho-ene27.json', { cache: 'no-store' })).json();
    const n = t => String(t || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const todos = D.deportista.filter(x => n(x.nombre).startsWith('nacho'));
    const pref = todos.filter(x => n(x.nombre).includes('varela'));
    const lista = pref.length ? pref : todos;
    let d = lista.find(x => !x.archivado) || lista[0];
    const nuevos = [];
    if (!d) { d = { id: 'd' + uid(), nombre: 'Nacho Varela Pérez', pin: '', deportes: ['fuerza'], grupos: [], notas: 'Triatlón. 2 sesiones de fuerza/semana (martes y jueves). Objetivo: dominadas.' }; nuevos.push({ tipo: 'deportista', doc: d }); }
    const faltan = docs.filter(x => !byId('sesion', x.doc.id)).map(x => ({ tipo: 'sesion', doc: { ...x.doc, dep: d.id } }));
    if (nuevos.length || faltan.length) { guardar([...nuevos, ...faltan]); renderCoach(); toast('Nuevo mesociclo de Nacho (enero, 8 sesiones)', 3500); }
    LS.set('abs2-mig-nacho-ene27', true);
  } catch (e) {}
}

/* Nacho · añade los vídeos a las sesiones de enero ya importadas */
async function importarNachoEne27Videos() {
  if (LS.get('abs2-mig-nacho-ene27-v', false)) return;
  try {
    const docs = await (await fetch('migracion-nacho-ene27.json', { cache: 'no-store' })).json();
    const cambios = docs.map(x => { const s = byId('sesion', x.doc.id); return s ? { tipo: 'sesion', doc: { ...s, bloques: x.doc.bloques } } : null; }).filter(Boolean);
    if (cambios.length) { guardar(cambios); renderCoach(); toast('Mesociclo de Nacho: vídeos añadidos', 3500); }
    LS.set('abs2-mig-nacho-ene27-v', true);
  } catch (e) {}
}

/* Nacho · las series van en el bloque: quita el número de series de cada ejercicio en las sesiones ya importadas */
async function importarNachoEne27Series() {
  if (LS.get('abs2-mig-nacho-ene27-s', false)) return;
  try {
    const docs = await (await fetch('migracion-nacho-ene27.json', { cache: 'no-store' })).json();
    const cambios = docs.map(x => { const s = byId('sesion', x.doc.id); return s ? { tipo: 'sesion', doc: { ...s, bloques: x.doc.bloques } } : null; }).filter(Boolean);
    if (cambios.length) { guardar(cambios); renderCoach(); toast('Mesociclo de Nacho: series por bloque', 3500); }
    LS.set('abs2-mig-nacho-ene27-s', true);
  } catch (e) {}
}

/* ---------- Piscina: entrenos de agua de los grupos del club, leídos de sus hojas ----------
   Sprinters → pestaña «SPRINT GROUP» (cada semana trae sus fechas)
   Main Group → «MACRO INV» (semanas numeradas 1, 2, 3…; la fecha sale de cuándo empieza la semana 1)
   Grupo noche → «Sesiones» de su hoja (Semana N con columnas L M X J V S; misma regla de fechas)
   Solo lo ve el entrenador. Las hojas no se tocan: se leen y se guardan en este navegador para abrir rápido. */
const HG = [['sprint', 'Sprinters'], ['main', 'Main Group'], ['noche', 'Grupo noche']];
const HG_INI = { main: '2026-09-07', noche: '2026-09-07' }; // lunes de la semana 1 si no se cambia
const MES_ES = { ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, sept: 8, set: 8, oct: 9, nov: 10, dic: 11 };
const DIA_ES = { lunes: 0, martes: 1, miercoles: 2, 'miércoles': 2, jueves: 3, viernes: 4, sabado: 5, 'sábado': 5, domingo: 6, l: 0, m: 1, x: 2, j: 3, v: 4, s: 5, d: 6 };
const numM = v => { const n = parseFloat(String(v || '').replace(/\./g, '').replace(',', '.')); return isNaN(n) ? 0 : n; };
const esTiempo = v => /^\d{1,2}:\d{2}(:\d{2})?$/.test(String(v || '').trim());
const minDe = v => { const p = String(v || '').trim().split(':').map(Number); return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p.length === 2 ? p[0] + p[1] / 60 : 0; };
function hgIni(g) { return (LS.get('abs2-hg-ini', {}) || {})[g] || HG_INI[g]; }
// Fecha más cercana a hoy con ese día y mes
function fechaCerca(d, mes) { const h = today(); let best = null; [-1, 0, 1].forEach(k => { const f = new Date(h.getFullYear() + k, mes, d, 12); if (!best || Math.abs(f - h) < Math.abs(best - h)) best = f; }); return best; }
// Sprinters: «Semana 11 · 9-15 nov», luego «LUNES 9 · título» cada 3 columnas, filas de tareas (tarea · tiempo · metros) y TOTAL
function leerSprint(F) {
  const dias = {};
  for (let i = 0; i < F.length; i++) {
    const w = String(F[i][0] || '').match(/^\s*Semana\s+(\d+)\s*[·\-–]\s*(\d{1,2})\s*[-–]\s*(\d{1,2})\s+([a-záé]+)/i);
    if (!w) continue;
    const mes = MES_ES[w[4].toLowerCase().slice(0, 4)] ?? MES_ES[w[4].toLowerCase().slice(0, 3)];
    if (mes == null) continue;
    const ini = fechaCerca(+w[2], mes), cab = F[i + 1] || [], grupos = [];
    for (let c = 0; c < cab.length; c += 3) { const h = String(cab[c] || '').trim(); if (!h) continue; const m = h.match(/^([A-ZÁÉa-záé]+)\s+(\d{1,2})\s*[·\-–:]?\s*(.*)$/); const dd = m ? DIA_ES[m[1].toLowerCase()] : null; grupos.push({ c, dd: dd ?? grupos.length, tit: m ? m[3] : h }); }
    const sem = grupos.map(g => ({ fecha: key(addDays(monday(ini), g.dd)), semana: 'Semana ' + w[1], titulo: g.tit, secciones: [{ nombre: '', tareas: [] }], total: null }));
    let j = i + 2;
    for (; j < F.length; j++) {
      const r = F[j]; if (/^\s*Semana\s+\d+/i.test(r[0] || '')) break;
      if (String(r[0] || '').trim().toUpperCase() === 'TOTAL') { grupos.forEach((g, k) => sem[k].total = { m: numM(r[g.c + 2]), t: r[g.c + 1] }); j++; break; }
      grupos.forEach((g, k) => { const t = String(r[g.c] || '').trim(); if (t) sem[k].secciones[0].tareas.push({ texto: t, t: r[g.c + 1], m: numM(r[g.c + 2]) }); });
    }
    sem.forEach(d => dias[d.fecha] = d); i = j - 1;
  }
  return dias;
}
// Main Group (MACRO INV): una fila con solo el número de semana; debajo, 6 días × (tarea · tiempo · metros); la fila sin tarea con metros es el total
const SEM_RE = /^\s*(?:semana\s+)?(\d{1,2})\s*$/i;
function leerMacro(F, ini0) {
  const dias = {}, ini = parseKey(ini0);
  for (let i = 0; i < F.length; i++) {
    const r = F[i], mk = String(r[0] || '').match(SEM_RE); if (!mk || r.slice(1, 18).some(x => String(x || '').trim())) continue;
    const n = +mk[1], lun = addDays(ini, 7 * (n - 1)), sem = Array.from({ length: 6 }, (_, k) => ({ fecha: key(addDays(lun, k)), semana: 'Semana ' + n, titulo: '', secciones: [{ nombre: '', tareas: [] }], total: null }));
    let j = i + 1;
    for (; j < F.length; j++) {
      const x = F[j]; if (SEM_RE.test(x[0] || '') && !x.slice(1, 18).some(y => String(y || '').trim())) break;
      for (let k = 0; k < 6; k++) {
        const t = String(x[3 * k] || '').trim(), ti = x[3 * k + 1], m = numM(x[3 * k + 2]);
        if (t) sem[k].secciones[0].tareas.push({ texto: t, t: ti, m });
        else if (m && (esTiempo(ti) || !String(ti || '').trim()) && sem[k].secciones[0].tareas.length) sem[k].total = { m, t: ti && ti !== '0:00:00' ? ti : '' };
      }
    }
    sem.forEach(d => { if (d.secciones[0].tareas.length) dias[d.fecha] = d; }); i = j - 1;
  }
  return dias;
}
// Grupo noche (Sesiones): «Semana N, L,,, M,,,, X…»; cada día empieza en la columna de su letra (tarea, luego metros y minutos);
// la primera columna da la parte (Calentamiento, TEC, P.PAL…); las filas Metros y Tiempo son los totales
function leerNoche(F, ini0) {
  const dias = {}, ini = parseKey(ini0);
  for (let i = 0; i < F.length; i++) {
    const w = String(F[i][0] || '').match(/^\s*Semana\s+(\d+)/i); if (!w) continue;
    const cab = F[i], cols = [];
    cab.forEach((v, c) => { const l = String(v || '').trim().toUpperCase(); if (c && /^[LMXJVSD]$/.test(l)) cols.push({ c, dd: DIA_ES[l.toLowerCase()] }); else if (c && /volumen/i.test(v)) cols.push({ c, fin: 1 }); });
    const ds = cols.filter(x => !x.fin), fin = (cols.find(x => x.fin) || {}).c || cab.length;
    const lun = addDays(ini, 7 * (+w[1] - 1)), sem = ds.map((d, k) => ({ c: d.c, h: (ds[k + 1] || { c: fin }).c, fecha: key(addDays(lun, d.dd)), semana: 'Semana ' + w[1], titulo: '', secciones: [], total: { m: 0, t: '' } }));
    let parte = '', j = i + 1;
    for (; j < F.length; j++) {
      const r = F[j], et = String(r[0] || '').trim(); if (/^Semana\s+\d+/i.test(et)) break;
      if (/^metros$/i.test(et)) { sem.forEach(d => d.total.m = numM(r[d.c])); continue; }
      if (/^tiempo$/i.test(et)) { sem.forEach(d => d.total.t = r[d.c] ? r[d.c] + "'" : ''); continue; }
      if (/^intensidad/i.test(et)) { sem.forEach(d => d.int = String(r[d.c] || '').trim()); continue; }
      if (et) parte = et;
      sem.forEach(d => {
        const t = String(r[d.c] || '').trim(); if (!t) return;
        const nums = r.slice(d.c + 1, d.h).map(x => String(x || '').trim()).filter(x => /^\d+([.,]\d+)?$/.test(x));
        let sec = d.secciones.at(-1); if (!sec || sec.nombre !== parte) d.secciones.push(sec = { nombre: parte, tareas: [] });
        sec.tareas.push({ texto: t, m: numM(nums[0]), t: nums[1] ? nums[1] + "'" : '' });
      });
    }
    sem.forEach(d => { if (!d.secciones.length) return; const ya = dias[d.fecha]; const mt = x => x.secciones.reduce((a, s) => a + s.tareas.length, 0); if (!ya || mt(d) >= mt(ya)) dias[d.fecha] = d; }); i = j - 1;
  }
  return dias;
}
const LEER_HG = { sprint: F => leerSprint(F), main: F => leerMacro(F, hgIni('main')), noche: F => leerNoche(F, hgIni('noche')) };
async function cargarHG(g, forzar) {
  const c = LS.get('abs2-hg-' + g, null);
  if (c && !forzar && Date.now() - c.at < 30 * 60e3) return c;
  try {
    const j = await api({ a: 'coach', op: 'hojaGrupo', g, clave: S.auth.clave });
    if (!j.ok) throw new Error(j.error || 'error');
    const n = { at: Date.now(), nombre: j.nombre, hoja: j.hoja, filas: j.filas }; LS.set('abs2-hg-' + g, n); return n;
  } catch (e) { if (c) { toast('Sin conexión: muestro la última copia'); return c; } throw e; }
}
// Un día como hoja de entreno (mismo formato que la natación: partes en negrita, una tarea por línea, intensidad en color)
function hgDocHTML(d) {
  const s = { deporte: 'natacion', bloques: d.secciones.map(x => ({ nombre: x.nombre, items: x.tareas.map(t => ({ texto: t.texto, dist: t.m, una: true })) })), eco: { metros: d.total?.m || d.secciones.reduce((a, x) => a + x.tareas.reduce((b, t) => b + (t.m || 0), 0), 0) } };
  return natDoc(s);
}
async function vPiscina(m) {
  const g = S.ui.hg || LS.get('abs2-hg', 'sprint'), modo = S.ui.hgModo || 'dia';
  S.ui.hgDia = S.ui.hgDia || key(today());
  const dia = parseKey(S.ui.hgDia), lun = monday(dia);
  m.innerHTML = `<div class="hgtop"><nav class="seg hgseg">${HG.map(([k, n]) => `<button type="button" data-hg="${k}" aria-pressed="${g === k}">${n}</button>`).join('')}</nav>
    <div class="hgbar"><nav class="seg hgmodo"><button type="button" data-hgm="dia" aria-pressed="${modo === 'dia'}">Día</button><button type="button" data-hgm="sem" aria-pressed="${modo === 'sem'}">Semana</button></nav>
    <button type="button" class="btn sm" id="hgre" title="Volver a leer la hoja">↻ Actualizar</button></div>
    <div class="stepper"><button id="hgp" aria-label="${modo === 'dia' ? 'Día anterior' : 'Semana anterior'}">‹</button><div class="d"><b>${modo === 'dia' ? `${(t => t.charAt(0).toUpperCase() + t.slice(1))(fmtLong(dia))}` : `${fmtD(lun)} – ${fmtD(addDays(lun, 6))}`}</b><span id="hgsem"></span></div><button id="hgn" aria-label="${modo === 'dia' ? 'Día siguiente' : 'Semana siguiente'}">›</button></div>
    ${key(dia) !== key(today()) ? `<button type="button" class="btn sm hghoy" id="hghoy">Ir a hoy</button>` : ''}</div><div id="hgc"><p class="muted center">Leyendo la hoja…</p></div>`;
  m.querySelectorAll('[data-hg]').forEach(b => b.onclick = () => { S.ui.hg = b.dataset.hg; LS.set('abs2-hg', S.ui.hg); vPiscina(m); });
  m.querySelectorAll('[data-hgm]').forEach(b => b.onclick = () => { S.ui.hgModo = b.dataset.hgm; vPiscina(m); });
  const mover = n => { S.ui.hgDia = key(addDays(dia, n)); vPiscina(m); };
  $('#hgp').onclick = () => mover(modo === 'dia' ? -1 : -7); $('#hgn').onclick = () => mover(modo === 'dia' ? 1 : 7);
  if ($('#hghoy')) $('#hghoy').onclick = () => { S.ui.hgDia = key(today()); vPiscina(m); };
  $('#hgre').onclick = async () => { $('#hgc').innerHTML = '<p class="muted center">Leyendo la hoja…</p>'; try { await cargarHG(g, true); toast('Hoja actualizada'); } catch (e) {} vPiscina(m); };
  let c;
  try { c = await cargarHG(g); } catch (e) { $('#hgc').innerHTML = `<section class="card"><p>No he podido leer la hoja: ${esc(e.message || '')}</p></section>`; return; }
  if (S.ui.hg && S.ui.hg !== g || S.tab !== 'piscina') return;
  const dias = LEER_HG[g](c.filas || []), hc = $('#hgc'); if (!hc) return;
  const ajuste = g !== 'sprint' ? `<details class="hgcfg"><summary>¿No cuadra la semana? Cambiar cuándo empieza la semana 1</summary><label>Lunes de la semana 1 en «${esc(c.hoja)}» <input type="date" id="hgini" value="${hgIni(g)}"></label></details>` : '';
  const pie = `<p class="muted hgpie">De la hoja «${esc(c.nombre)}» · pestaña «${esc(c.hoja)}» · leída ${new Date(c.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>${ajuste}`;
  if (modo === 'dia') {
    const d = dias[key(dia)];
    $('#hgsem').textContent = d ? d.semana + (d.titulo ? ' · ' + d.titulo : '') : '';
    hc.innerHTML = (d ? `${d.int ? `<p class="muted">Intensidad: ${esc(d.int)}</p>` : ''}${hgDocHTML(d)}${d.total?.t ? `<p class="muted center">Tiempo: ${esc(d.total.t)}</p>` : ''}` : `<section class="card empty"><p>No hay entrenamiento en la hoja para este día.</p></section>`) + pie;
  } else {
    const sem = Object.values(dias).find(d => d.fecha >= key(lun) && d.fecha <= key(addDays(lun, 6)))?.semana || '';
    $('#hgsem').textContent = sem;
    hc.innerHTML = `<div class="wplan">${[0, 1, 2, 3, 4, 5, 6].map(i => { const f = addDays(lun, i), k = key(f), d = dias[k]; return `<div class="wpday ${k === key(today()) ? 'today' : ''}"><div class="wpdh" data-hgd="${k}"><span>${DIAS[i]}</span><b>${f.getDate()}</b></div>${d ? `<button type="button" class="wpex wpdoc" data-hgd="${k}">${d.titulo ? `<b class="hgtit">${esc(d.titulo)}</b>` : ''}${natDoc({ deporte: 'natacion', bloques: d.secciones.map(x => ({ nombre: x.nombre, items: x.tareas.map(t => ({ texto: t.texto, dist: t.m, una: true })) })), eco: { metros: d.total?.m || 0 } }, true)}</button>` : '<div class="wprest">—</div>'}</div>`; }).join('')}</div>` + pie;
    hc.querySelectorAll('[data-hgd]').forEach(b => b.onclick = () => { S.ui.hgDia = b.dataset.hgd; S.ui.hgModo = 'dia'; vPiscina(m); scrollTo(0, 0); });
  }
  if ($('#hgini')) $('#hgini').onchange = e => { const v = e.target.value; if (!v) return; const o = LS.get('abs2-hg-ini', {}) || {}; o[g] = key(monday(parseKey(v))); LS.set('abs2-hg-ini', o); vPiscina(m); };
}

/* ---------- Inicio: quién entrena hoy y cómo va cada uno ---------- */
const sesionesDe = d => D.sesion.filter(s => s.dep === d.id || (s.grupo && (d.grupos || []).includes(s.grupo)));
function hechaPor(s, d) {
  const r = s.grupo ? D.registro.find(x => x.ses === s.id && x.dep === d.id) : byId('registro', s.id);
  if (r && ((r.rpe !== undefined && r.rpe !== '') || Object.values(r.sets || {}).some(v => v.ok || v.kg) || Object.values(r.hecho || {}).some(Boolean))) return 'reg';
  const tipos = Object.entries(DEP_STRAVA).filter(([, v]) => v === s.deporte).map(([k]) => k);
  return actividadesDe(d.id, s.fecha).some(a => tipos.includes(a.tipo)) ? 'strava' : '';
}
async function pushCoach() {
  try { const j = await api({ a: 'coach', op: 'pushEstado', clave: S.auth.clave }); if (j.ok) { S.pushE = j.estado; S.pushApp = j.estado.appId; if (S.pushApp) cargarPush('coach'); if (S.tab === 'inicio' && !$('#ed')?.open) renderCoach(); } } catch (e) {}
}
// Avisos del entrenador: mensajes nuevos, sesiones sin hacer, semanas sin plan, planes que se acaban y check-ins preocupantes
function avisosCoach() {
  const v = vistos(), off = LS.get('abs2-avisoOff', {}), hoy = key(today()), lunS = key(addDays(monday(today()), 7)), domS = key(addDays(monday(today()), 13)), hace7 = key(addDays(today(), -7));
  const out = [];
  depsOrd().filter(d => !d.archivado).forEach(d => {
    const ss = sesionesDe(d), nom = esc(d.nombre);
    // mensajes y comentarios sin leer (últimas 3 semanas)
    ss.filter(s => s.fecha >= key(addDays(today(), -21)) && s.fecha <= key(addDays(today(), 1))).forEach(s => {
      const r = s.grupo ? D.registro.find(x => x.ses === s.id && x.dep === d.id) : byId('registro', s.id);
      const nuevos = hilo(s, d, r).filter(m => m.de === 'dep' && !v[m.k]);
      if (nuevos.length) out.push({ k: 'msg|' + nuevos.map(m => m.k).join('§'), t: '💬', h: `<b>${nom}</b> ha escrito en «${esc(s.titulo || DEP[s.deporte]?.n)}» (${fmtD(parseKey(s.fecha))}): <i>${esc(nuevos.at(-1).txt.slice(0, 90))}</i>`, s: s.id, d: d.id });
    });
    (D.video || []).filter(v => v.dep === d.id && !(v.corr || []).length && !off['vid:' + v.id]).forEach(v => out.push({ k: 'vid:' + v.id, t: '🎥', h: `<b>${nom}</b> ha enviado un vídeo de técnica: <i>${esc(v.nombre)}</i>${v.fecha ? ` (${fmtD(parseKey(v.fecha))})` : ''}`, vid: v.id }));
    const noHechas = ss.filter(s => s.fecha >= hace7 && s.fecha < hoy && !hechaPor(s, d) && cuentaSes(s, d));
    // En pausa: solo llegan lo que escribe o envía y el aviso de que vuelve (desde 3 días antes hasta 3 días después)
    const pv = (d.pausas || []).find(p => p.hasta && p.hasta >= key(addDays(today(), -4)) && p.hasta < key(addDays(today(), 3)) && p.auto !== false), fv = vuelveEl(pv), kP = 'pau:' + d.id + ':' + fv;
    if (pv && !off[kP]) out.push({ k: kP, t: '▶️', h: `<b>${nom}</b> ${fv > hoy ? 'vuelve' : 'ha vuelto'} de la pausa ${fv === hoy ? 'hoy' : 'el ' + fmtD(parseKey(fv))}${ss.some(s => s.fecha >= fv && s.fecha >= hoy) ? '' : ' y no tiene nada programado'}`, u: d.id });
    if (enPausa(d)) return;
    const kN = 'nh:' + d.id + ':' + noHechas.map(s => s.id).join(',');
    if (noHechas.length && !off[kN]) out.push({ k: kN, t: '⏳', h: `<b>${nom}</b> no ha registrado ${noHechas.length === 1 ? 'una sesión' : noHechas.length + ' sesiones'} en los últimos 7 días: ${noHechas.map(s => DIAS[(parseKey(s.fecha).getDay() + 6) % 7]).join(', ')}`, u: d.id });
    const activo = ss.some(s => s.fecha >= key(addDays(today(), -28)));
    const kNu = 'nuevo:' + d.id;
    if (/enlace/.test(d.alta || '') && !ss.length && !off[kNu]) out.push({ k: kNu, t: '👋', h: `<b>${nom}</b> se ha registrado y aún no tiene plan${(d.objetivos || [])[0]?.titulo ? ` · objetivo: <i>${esc(d.objetivos[0].titulo)}</i>` : ''}`, u: d.id, ficha: 1 });
    if (activo) {
      const prox = ss.filter(s => s.fecha >= lunS && s.fecha <= domS).length, ult = ss.map(s => s.fecha).sort().at(-1);
      const kS = 'sp:' + d.id + ':' + lunS;
      if (!prox && !off[kS]) out.push({ k: kS, t: '📅', h: `<b>${nom}</b> no tiene nada programado la semana que viene`, u: d.id });
      const kF = 'fin:' + d.id + ':' + ult;
      if (ult && ult >= hoy && ult <= key(addDays(today(), 10)) && !off[kF]) out.push({ k: kF, t: '🏁', h: `A <b>${nom}</b> se le acaba el plan el ${fmtD(parseKey(ult))}`, u: d.id });
    }
    const c = checkinDe(d.id, lunesDe()), kC = 'ck:' + d.id + ':' + lunesDe();
    if (checkinMal(c) && !off[kC]) out.push({ k: kC, t: '⚠️', h: `Check-in de <b>${nom}</b>: ${CHECK_P.map(([k, n]) => `${n.split(' ')[0].toLowerCase()} ${c[k]}`).join(' · ')}${c.nota ? ` · <i>${esc(c.nota.slice(0, 80))}</i>` : ''}`, u: d.id, ficha: 1 });
    const les = (d.lesiones || []).filter(l => !l.hasta || l.hasta >= hoy);
    const kL = 'les:' + d.id + ':' + les.map(l => l.id).join(',');
    if (les.length && ss.some(s => s.fecha >= hoy && s.fecha <= key(addDays(today(), 7))) && !off[kL]) out.push({ k: kL, t: '🩹', h: `<b>${nom}</b> tiene una molestia anotada: ${esc(les.map(l => l.desc).join(' · ').slice(0, 100))}`, u: d.id, ficha: 1 });
  });
  return out;
}
function vInicio(m) {
  const hoy = key(today());
  S.ui.semIni = S.ui.semIni || key(monday(today()));
  const lunD = parseKey(S.ui.semIni), lun = key(lunD), dom = key(addDays(lunD, 6)), estaSem = lun === key(monday(today()));
  const dias = Array.from({ length: 7 }, (_, i) => key(addDays(lunD, i)));
  // Quien está en pausa no sale en la lista (se mira hoy o, en otra semana, su domingo: así aparece ya en la semana en que vuelve)
  const pausados = depsOrd().filter(d => enPausa(d)), refP = estaSem ? hoy : dom;
  const filas = depsOrd().filter(d => !enPausa(d, refP)).map(d => {
    const ss = sesionesDe(d).filter(s => cuentaSes(s, d)), sem = ss.filter(s => s.fecha >= lun && s.fecha <= dom);
    const hechas = sem.filter(s => hechaPor(s, d)).length;
    let ePlan = 0, eHecho = 0, mPlan = 0, mHecho = 0;
    sem.filter(s => conEcos(s.deporte)).forEach(s => { const x = realizado(s, d); if (x.plan) { ePlan += x.plan.ecos || 0; mPlan += x.plan.metros || 0; } eHecho += x.ecos || 0; mHecho += x.dist || 0; });
    return { d, sem, hechas, deHoy: ss.filter(s => s.fecha === hoy), pct: sem.length ? Math.round(hechas / sem.length * 100) : null, ePlan, eHecho, mPlan, mHecho, ck: checkinDe(d.id, lun) };
  }).filter(x => x.sem.length || x.d.grupos?.length || D.sesion.some(s => s.dep === x.d.id && s.fecha >= key(addDays(lunD, -28))))
    .sort((a, b) => (estaSem ? (b.deHoy.length > 0) - (a.deHoy.length > 0) : 0) || (b.sem.length > 0) - (a.sem.length > 0) || a.d.nombre.localeCompare(b.d.nombre, 'es'));
  const tot = filas.reduce((a, x) => a + x.sem.length, 0), hech = filas.reduce((a, x) => a + x.hechas, 0);
  const entrenanHoy = filas.filter(x => x.deHoy.length);
  const color = p => p === null ? 'var(--faint)' : p >= 80 ? 'var(--ok)' : p >= 50 ? 'var(--s-carrera)' : 'var(--bad)';
  const avs = avisosCoach();
  const sinPush = !('Notification' in window) || Notification.permission !== 'granted';
  m.innerHTML = `${sinPush ? `<section class="card pushban"><div class="row"><span style="font-size:22px">🔔</span><div class="grow"><b>Activa los avisos en este móvil</b><p class="small muted" style="margin:2px 0 0">Te llegará un aviso cuando un cliente comente, te escriba o suba un vídeo.</p></div><button class="btn pri sm" id="pushIni">Activar</button></div></section>` : ''}${avisosBox()}${avs.length ? `<section class="card avisos"><div class="row"><h3 class="grow">Avisos <span class="small muted">· ${avs.length}</span></h3></div>${avs.map(a => `<div class="av"><span class="ico">${a.t}</span><button class="grow lnkb" ${a.vid ? `data-avv="${a.vid}"` : a.s ? `data-avs="${a.s}|${a.d}"` : `data-avu="${a.u}" ${a.ficha ? 'data-avf="1"' : ''}`}>${a.h}</button><button class="icon" data-avx="${esc(a.k)}" aria-label="Quitar aviso">✕</button></div>`).join('')}</section>` : ''}
    <div class="stepper"><button id="iwP" aria-label="Semana anterior">‹</button><div class="d"><b>${fmtD(lunD)} – ${fmtD(addDays(lunD, 6))}${estaSem ? ' · esta semana' : ''}</b><span>${hech} de ${tot} sesiones hechas${tot ? ` (${Math.round(hech / tot * 100)} %)` : ''}${estaSem ? ` · hoy entrenan ${entrenanHoy.length}` : ''}</span></div><button id="iwN" aria-label="Semana siguiente">›</button></div>
    ${!estaSem ? '<button class="btn sm ghost" id="iwh" style="align-self:center">Volver a esta semana</button>' : ''}
    ${filas.length ? `<div class="list">${filas.map(x => `<div class="card urow2">
      <button class="uhead" data-u="${x.d.id}"><div class="avatar">${esc(ini(x.d.nombre))}</div>
        <div class="t"><b>${esc(x.d.nombre)}</b><small>${x.sem.length ? `${x.hechas} de ${x.sem.length} sesiones hechas` : 'Sin sesiones esta semana'}${estaSem && x.deHoy.length ? ` · <span class="hoyt">entrena hoy</span>` : ''}</small>
        ${x.ePlan ? `<small class="mono">ECOs ≈${x.eHecho} de ${x.ePlan}${x.mPlan ? ` · ${fmtDist(x.mHecho)} de ${fmtDist(x.mPlan)}` : ''}</small>` : ''}
        ${x.ck ? `<small>${checkinMal(x.ck) ? '⚠️' : '✓'} Check-in: ${CHECK_P.map(([k, n]) => n.split(' ')[0] + ' ' + x.ck[k]).join(' · ')}</small>` : ''}</div>
        <div class="pct" style="--c:${color(x.pct)};--p:${x.pct || 0}"><b>${x.pct === null ? '—' : x.pct + '%'}</b><small>${x.hechas}/${x.sem.length}</small></div></button>
      <div class="wk7">${dias.map((k, i) => { const l = x.sem.filter(s => s.fecha === k); return `<div class="d7 ${k === hoy ? 'hoy' : ''} ${k < hoy ? 'pas' : ''}"><span>${DIAS[i].slice(0, 1)}<b>${parseKey(k).getDate()}</b></span>${l.map(s => { const h = hechaPor(s, x.d); return `<button class="s7 ${h ? 'ok' : k < hoy ? 'no' : ''}" style="--c:${DEP[s.deporte]?.c}" data-vs="${s.id}|${x.d.id}" title="${esc(s.titulo || DEP[s.deporte]?.n)}">${h ? '✓ ' : ''}${esc(s.titulo || DEP[s.deporte]?.n)}</button>`; }).join('')}</div>`; }).join('')}</div></div>`).join('')}</div>`
      : '<div class="empty">No hay deportistas con sesiones esta semana.</div>'}
    ${pausados.length ? `<div class="card"><b>En pausa (${pausados.length})</b>${pausados.map(d => `<div class="pauln"><button class="lnkb grow" data-pf="${d.id}"><b>${esc(d.nombre)}</b><small class="muted">${txtPausa(pausaDe(d))}</small></button><button class="btn sm" data-react="${d.id}">Reactivar</button></div>`).join('')}</div>` : ''}
    <p class="small muted" style="margin:0">Una sesión cuenta como hecha si la ha registrado en la app (RPE, kilos o marcada) o si ese día tiene una actividad de Strava del mismo deporte. Toca un nombre para ir a su calendario y editar la semana, o una sesión para ver lo que hizo.</p>`;
  enlazarAvisos(); enlazarPausas(m);
  m.querySelectorAll('[data-avx]').forEach(b => b.onclick = () => { const k = b.dataset.avx; if (k.startsWith('msg|')) marcarVisto(k.slice(4).split('§')); else { const o = LS.get('abs2-avisoOff', {}); o[k] = 1; LS.set('abs2-avisoOff', o); } vInicio(m); });
  m.querySelectorAll('[data-avs]').forEach(b => b.onclick = () => { const [sid, did] = b.dataset.avs.split('|'); verSesion(byId('sesion', sid), did); });
  m.querySelectorAll('[data-avv]').forEach(b => b.onclick = () => verVideoTec(b.dataset.avv));
  m.querySelectorAll('[data-avu]').forEach(b => b.onclick = () => { if (b.dataset.avf) return editDeportista(byId('deportista', b.dataset.avu)); S.ui.dep = b.dataset.avu; S.ui.semana = key(monday(today())); S.tab = 'cal'; marcoCoach(); });
  const pi = $('#pushIni'); if (pi) pi.onclick = () => configAvisos();
  $("#iwP").onclick = () => { S.ui.semIni = key(addDays(lunD, -7)); vInicio(m); };
  $("#iwN").onclick = () => { S.ui.semIni = key(addDays(lunD, 7)); vInicio(m); };
  const h = $('#iwh'); if (h) h.onclick = () => { S.ui.semIni = null; vInicio(m); };
  m.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { S.ui.dep = b.dataset.u; S.ui.semana = lun; S.tab = 'cal'; marcoCoach(); scrollTo(0, 0); });
  m.querySelectorAll('[data-vs]').forEach(b => b.onclick = () => { const [sid, did] = b.dataset.vs.split('|'); verSesion(byId('sesion', sid), did); });
}

/* ---------- Deportistas ---------- */
function enlazarPausas(m) {
  m.querySelectorAll('[data-react]').forEach(b => b.onclick = () => { quitarPausa(b.dataset.react); renderCoach(); });
  m.querySelectorAll('[data-paus]').forEach(b => b.onclick = () => { ponerPausa(b.dataset.paus, ''); renderCoach(); });
  m.querySelectorAll('[data-pf]').forEach(b => b.onclick = () => editDeportista(byId('deportista', b.dataset.pf)));
}
function vDeportistas(m) {
  const deps = depsOrd().filter(d => !enPausa(d)), paus = depsOrd().filter(d => enPausa(d));
  const arch = D.deportista.filter(d => d.archivado);
  m.innerHTML = `<div class="row"><h2 class="grow">Deportistas</h2><button class="btn pri" id="enA">🔗 Enlace para nuevos</button><label class="btn" style="cursor:pointer">Importar<input type="file" id="dimp" accept=".json,application/json" hidden></label><button class="btn" id="cfP">🔔 Avisos</button><button class="btn" id="t2gB" title="${esc(t2gUltima())}">🔄 Train2Go</button><button class="btn strava-b" id="cfS">${STRAVA_LOGO} Strava</button><button class="btn pri" id="nd">+ Nuevo deportista</button></div>
    ${deps.length || paus.length ? `<div class="list">${deps.map(d => `<div class="item"><button class="lnkb filad" data-d="${d.id}"><div class="avatar">${esc(ini(d.nombre))}</div><div class="t"><b>${esc(d.nombre)}</b><small>${esc([...(d.grupos || []).map(g => byId('grupo', g)?.nombre), d.grupo, (d.deportes || []).map(x => DEP[x]?.n).join(' · ')].filter(Boolean).join(' · '))}</small></div><span class="chip mono">${d.pin ? 'PIN ' + esc(d.pin) : 'Sin PIN'}</span></button><button class="btn sm" data-paus="${d.id}" aria-label="Pausar a ${esc(d.nombre)}">Pausar</button></div>`).join('')}</div>` : '<div class="empty">Aún no hay deportistas. Crea el primero para asignarle sesiones o un plan.</div>'}
    ${paus.length ? `<h3 class="pauh">En pausa (${paus.length})</h3><div class="list">${paus.map(d => `<div class="item paus"><button class="lnkb t" data-pf="${d.id}"><b>${esc(d.nombre)}</b><small>${txtPausa(pausaDe(d))}</small></button><button class="btn sm" data-react="${d.id}">Reactivar</button></div>`).join('')}</div>` : ''}
    ${arch.length ? `<details><summary class="muted small">Archivados (${arch.length})</summary><div class="list" style="margin-top:8px">${arch.map(d => `<button class="item" data-d="${d.id}"><div class="avatar">${esc(ini(d.nombre))}</div><div class="t"><b>${esc(d.nombre)}</b></div></button>`).join('')}</div></details>` : ''}`;
  $('#nd').onclick = () => editDeportista(); enlazarPausas(m);
  $('#cfS').onclick = () => configStrava();
  $('#cfP').onclick = () => configAvisos();
  $('#t2gB').onclick = () => abrirT2G();
  $('#enA').onclick = () => enlaceAlta();
  $('#dimp').onchange = e => { const fi = e.target.files[0]; e.target.value = ''; if (fi) importarArchivo(fi); };
  m.querySelectorAll('[data-d]').forEach(b => b.onclick = () => editDeportista(byId('deportista', b.dataset.d)));
}
// Ritmo R3 (umbral) para pasar distancias a tiempo y calcular ECOs
const ritmosEd = q => `<div class="l">Ritmo R3 (para calcular los ECOs)<div class="grid2">${Object.entries(ECO_DEP).map(([k, v]) => `<label class="l">${DEP[k].n} (${v.u.slice(1)})<input class="f mono" data-rit="${k}" value="${esc(q.ritmos?.[k] || '')}" placeholder="${v.r3}" inputmode="numeric"></label>`).join('')}</div><small class="muted">En minutos:segundos. Vacío = el de Train2Go por defecto.</small></div>`;
function leerRitmos(q) { q.ritmos = {}; document.querySelectorAll('[data-rit]').forEach(i => { const v = i.value.trim().replace(/['´’.]/, ':').replace(/"$/, ''); if (segs(v)) q.ritmos[i.dataset.rit] = v; }); if (!Object.keys(q.ritmos).length) delete q.ritmos; }
// Ficha: objetivos, marcas, tests, lesiones y disponibilidad (en un grupo, solo objetivos/competiciones)
function fichaEd(q, el, modo) {
  ['objetivos', 'marcas', 'tests', 'lesiones'].forEach(k => q[k] = q[k] || []);
  const hoy = key(today());
  const CAMP = {
    objetivos: [['tipo', 'Tipo', 'sel', [['principal', 'Principal'], ['intermedio', 'Intermedio']]], ['titulo', modo === 'grupo' ? 'Competición u objetivo' : 'Objetivo'], ['fecha', 'Fecha', 'date']],
    marcas: [['prueba', 'Prueba (p. ej. 100 libre)'], ['tiempo', 'Marca'], ['fecha', 'Fecha', 'date']],
    tests: [['tipo', 'Test', 'sel', Object.entries(TESTS).map(([k, v]) => [k, v.n])], ['tiempo', 'Tiempo (m:ss)'], ['fecha', 'Fecha', 'date'], ['nota', 'Nota']],
    lesiones: [['desc', 'Lesión o molestia'], ['desde', 'Desde', 'date'], ['hasta', 'Hasta (vacío = sigue)', 'date']],
  };
  const TIT = { objetivos: modo === 'grupo' ? 'Objetivos y competiciones del grupo' : 'Objetivos', marcas: 'Marcas personales', tests: 'Tests', lesiones: 'Salud: lesiones y molestias' };
  const sec = k => `<div class="fsec"><div class="row"><b class="grow">${TIT[k]}</b><button type="button" class="btn sm" data-fa2="${k}">+ Añadir</button></div>
    ${k === 'tests' ? `<small class="muted">El ritmo R3 sale solo del último test (400 m de natación → ritmo por 100 m; 5 km de carrera → ritmo por km) si no lo escribes arriba.${['natacion', 'carrera'].map(dp => { const t = testR3(q, dp); return t ? ` ${DEP[dp].n}: <b class="mono">${fmtMin(t.s / 60)}${ECO_DEP[dp].u}</b> (${fmtD(parseKey(t.t.fecha || hoy))}).` : ''; }).join('')}</small>` : ''}
    ${q[k].length ? `<div class="frows">${q[k].map((x, i) => `<div class="frow ${k === 'lesiones' && (!x.hasta || x.hasta >= hoy) ? 'activa' : ''}">${CAMP[k].map(([c, n, t, opts]) => t === 'sel' ? `<label>${n}<select data-fv2="${k}|${i}|${c}">${opts.map(([v, l]) => `<option value="${v}" ${x[c] === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : `<label>${n}<input data-fv2="${k}|${i}|${c}" ${t === 'date' ? 'type="date"' : ''} value="${esc(x[c] || '')}"></label>`).join('')}<button type="button" class="icon" data-fd2="${k}|${i}" aria-label="Quitar">✕</button></div>`).join('')}</div>` : '<small class="muted">Nada anotado.</small>'}</div>`;
  const ckH = () => { const l = D.checkin.filter(c => c.dep === q.id).sort((a, b) => b.semana.localeCompare(a.semana)).slice(0, 8); return l.length ? `<div class="fsec"><b>Check-ins semanales</b><div class="scroll"><table class="data"><thead><tr><th>Semana</th>${CHECK_P.map(([, n]) => `<th class="n">${n.split(' ')[0]}</th>`).join('')}<th>Nota</th></tr></thead><tbody>${l.map(c => `<tr class="${checkinMal(c) ? 'mal' : ''}"><td>${fmtD(parseKey(c.semana))}</td>${CHECK_P.map(([k]) => `<td class="n">${esc(c[k])}</td>`).join('')}<td class="small">${esc(c.nota || '')}</td></tr>`).join('')}</tbody></table></div><small class="muted">Sueño y motivación: 5 es lo mejor. Fatiga, molestias y estrés: 5 es lo peor.</small></div>` : ''; };
  const pinta = () => {
    el.innerHTML = sec('objetivos') + (modo === 'dep' ? sec('tests') + sec('marcas') + sec('lesiones')
      + `<div class="fsec"><b>Días que puede entrenar</b><div class="chips">${DIAS.map((n, i) => `<button type="button" class="chip" data-fdia="${i + 1}" aria-pressed="${(q.disponibilidad || []).includes(i + 1)}">${n}</button>`).join('')}</div><small class="muted">Si no marcas ninguno, se entiende que todos.</small></div>` + ckH() : '');
    el.querySelectorAll('[data-fv2]').forEach(i => i.oninput = i.onchange = () => { const [k, n, c] = i.dataset.fv2.split('|'); q[k][+n][c] = i.value; });
    el.querySelectorAll('[data-fa2]').forEach(b => b.onclick = () => { const k = b.dataset.fa2; q[k].push({ id: uid(), ...(k === 'objetivos' ? { tipo: q.objetivos.some(o => o.tipo === 'principal') ? 'intermedio' : 'principal' } : k === 'tests' ? { tipo: 'nat400', fecha: hoy } : k === 'lesiones' ? { desde: hoy } : { fecha: hoy }) }); pinta(); });
    el.querySelectorAll('[data-fd2]').forEach(b => b.onclick = () => { const [k, n] = b.dataset.fd2.split('|'); q[k].splice(+n, 1); pinta(); });
    el.querySelectorAll('[data-fdia]').forEach(b => b.onclick = () => { const n = +b.dataset.fdia, l = new Set(q.disponibilidad || []); l.has(n) ? l.delete(n) : l.add(n); q.disponibilidad = [...l].sort(); b.setAttribute('aria-pressed', l.has(n)); });
    el.querySelectorAll('select[data-fv2$="|tipo"]').forEach(i => i.addEventListener('change', () => { if (i.dataset.fv2.startsWith('tests')) pinta(); }));
  };
  pinta();
}
const objetivosDe = Q => Q.grupo ? (Q.grupo.objetivos || []) : Q.dep ? [...(Q.dep.objetivos || []), ...(Q.dep.grupos || []).flatMap(g => byId('grupo', g)?.objetivos || [])] : [];
const ini = n => String(n).trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
function editDeportista(d) {
  const nuevo = !d;
  d = d ? clone(d) : { id: uid(), nombre: '', pin: String(Math.floor(1000 + Math.random() * 9000)), deportes: [], grupos: S.ui.dep?.startsWith('g:') ? [S.ui.dep.slice(2)] : [], notas: '' };
  d.grupos = d.grupos || [];
  const pau = !nuevo && !d.archivado && pausaDe(d), manana = key(addDays(today(), 1));
  abrirEd(nuevo ? 'Nuevo deportista' : d.nombre, `
    ${nuevo || d.archivado ? '' : `<div class="card list pausa"><div><b>${pau ? '' + txtPausa(pau) : '¿No está entrenando?'}</b><p class="small muted" style="margin:2px 0 0">En pausa no recibe los avisos de entreno en el móvil y deja de salir en Inicio y en tus avisos. Puede seguir entrando y sus sesiones no se borran.</p></div>
      <div class="row pauctl"><label class="l">Vuelve el (opcional)<input class="f" type="date" id="pauF" min="${manana}" value="${vuelveEl(pau)}"></label>${pau ? '<button type="button" class="btn" id="pauG">Cambiar fecha</button><button type="button" class="btn pri" id="pauQ">Reactivar</button>' : '<button type="button" class="btn" id="pauG">Pausar</button>'}</div></div>`}
    <div class="card list">
      <label class="l">Nombre y apellido<input class="f" id="dn" value="${esc(d.nombre)}" required></label>
      <label class="l">PIN de acceso (4 cifras)<input class="f mono" id="dpn" value="${esc(d.pin || '')}" inputmode="numeric" maxlength="4" style="max-width:160px"><small class="muted">Si lo dejas vacío, lo crea el deportista la primera vez que entra.</small></label>
      <div class="l">Grupos${D.grupo.length ? `<div class="chips">${gruposOrd().map(g => `<button type="button" class="chip" data-dgr="${g.id}" aria-pressed="${d.grupos.includes(g.id)}"><i style="--c:var(--accent)"></i>${esc(g.nombre)}</button>`).join('')}</div>` : '<small class="muted">Todavía no hay grupos. Créalos en la pestaña Grupos.</small>'}</div>
      ${d.grupo ? `<p class="small muted">Grupo anotado antes: ${esc(d.grupo)}</p>` : ''}
      <div class="l">Deportes<div class="chips">${Object.entries(DEP).map(([k, v]) => `<button type="button" class="chip" data-dp="${k}" aria-pressed="${(d.deportes || []).includes(k)}"><i style="--c:${v.c}"></i>${v.n}</button>`).join('')}</div></div>
      ${ritmosEd(d)}
      <div id="ficha"></div>
      ${nuevo ? '' : `<div class="l">Strava<div class="row">${S.stravaE?.conectados?.[d.id] ? `<span class="chip"><i style="--c:#fc4c02"></i>Conectado${S.stravaE.conectados[d.id].nombre ? ' · ' + esc(S.stravaE.conectados[d.id].nombre) : ''}</span><button type="button" class="btn sm ghost danger" id="stOff">Desconectar</button>` : `<span class="small muted grow">Sin conectar.</span><button type="button" class="btn sm" id="stL">Copiar enlace para conectar</button>`}</div></div>`}
      <label class="l">Notas<textarea class="f" id="dno">${esc(d.notas || '')}</textarea></label>
    </div>
    ${nuevo ? '' : `<div class="row"><button class="btn danger" id="arc">${d.archivado ? 'Recuperar' : 'Archivar'}</button><button class="btn danger" id="del">Borrar deportista y sus sesiones</button></div>`}`,
    () => {
      d.nombre = $('#dn').value.trim(); d.pin = $('#dpn').value.trim(); d.notas = $('#dno').value; leerRitmos(d);
      if (!d.nombre) return toast('Falta el nombre'), false;
      if (d.pin && !/^\d{4}$/.test(d.pin)) return toast('El PIN debe tener 4 cifras'), false;
      guardar([{ tipo: 'deportista', doc: d }]); renderCoach();
    });
  fichaEd(d, $('#ficha'), 'dep');
  const stL = $('#stL'); if (stL) stL.onclick = async () => {
    if (!S.stravaE?.configurado) return toast('Primero activa Strava en Deportistas → Strava');
    const j = await api({ a: 'coach', op: 'stravaUrl', clave: S.auth.clave, dep: d.id }).catch(() => ({}));
    if (!j.ok) return toast('No se ha podido crear el enlace');
    try { await navigator.clipboard.writeText(j.url); toast('Enlace copiado: mándaselo a ' + d.nombre.split(' ')[0]); } catch (e) { prompt('Copia este enlace', j.url); }
  };
  const stOff = $('#stOff'); if (stOff) stOff.onclick = async () => { if (!confirm('¿Desconectar el Strava de ' + d.nombre + '?')) return; const j = await api({ a: 'coach', op: 'stravaDesconectar', clave: S.auth.clave, dep: d.id }).catch(() => ({})); if (j.ok) { S.stravaE = j.estado; toast('Desconectado'); cerrarEd(); renderCoach(); } };
  document.querySelectorAll('[data-dgr]').forEach(b => b.onclick = () => { const k = b.dataset.dgr; const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); d.grupos = on ? [...new Set([...d.grupos, k])] : d.grupos.filter(x => x !== k); });
  document.querySelectorAll('[data-dp]').forEach(b => b.onclick = () => { const k = b.dataset.dp; const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); d.deportes = on ? [...new Set([...(d.deportes || []), k])] : d.deportes.filter(x => x !== k); });
  if ($('#pauG')) $('#pauG').onclick = () => { const f = $('#pauF').value; if (f && f < manana) return toast('La vuelta tiene que ser a partir de mañana'); ponerPausa(d.id, f); cerrarEd(); renderCoach(); };
  if ($('#pauQ')) $('#pauQ').onclick = () => { quitarPausa(d.id); cerrarEd(); renderCoach(); };
  if (!nuevo) {
    $('#arc').onclick = () => { d.archivado = !d.archivado; guardar([{ tipo: 'deportista', doc: d }]); cerrarEd(); renderCoach(); };
    $('#del').onclick = () => {
      if (!confirm(`¿Borrar a ${d.nombre} y todas sus sesiones y registros? No se puede deshacer.`)) return;
      const items = [{ tipo: 'deportista', id: d.id }, ...D.sesion.filter(s => s.dep === d.id).map(s => ({ tipo: 'sesion', id: s.id })), ...D.registro.filter(r => r.dep === d.id).map(r => ({ tipo: 'registro', id: r.id }))];
      borrar(items); cerrarEd(); renderCoach();
    };
  }
}

/* ---------- Grupos ---------- */
const enlaceG = g => `${location.origin}${location.pathname.replace(/index\.html$/, '')}?g=${encodeURIComponent(g.codigo)}`;
function codigoNuevo(nombre) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const base = norm(nombre || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  let c = base.length >= 3 && !D.grupo.some(g => g.codigo === base) ? base : '';
  while (!c || D.grupo.some(g => g.codigo === c)) c = Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join('');
  return c;
}
async function copiarEnlace(g) {
  const url = enlaceG(g);
  try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); }
  catch (e) { const i = document.querySelector(`[data-gl="${g.id}"]`); if (i) { i.select(); toast('Copia el enlace seleccionado'); } }
}
function vGrupos(m) {
  const gs = gruposOrd();
  m.innerHTML = `<div class="row"><h2 class="grow">Grupos</h2><button class="btn pri" id="ng">+ Nuevo grupo</button></div>
    <p class="muted small" style="margin-top:0">Todo el grupo recibe el mismo entrenamiento. Envía su enlace por WhatsApp: cada persona entra con su nombre y su PIN, y registra sus propios kilos, RPE y comentarios. Quien no esté en la lista puede unirse desde el enlace.</p>
    ${gs.length ? `<div class="list">${gs.map(g => { const n = miembros(g).length, ns = D.sesion.filter(x => x.grupo === g.id).length; return `<div class="card list">
      <div class="row"><div class="avatar">${esc(ini(g.nombre))}</div><div class="grow"><b>${esc(g.nombre)}</b><div class="small muted">${n} ${n === 1 ? 'persona' : 'personas'} · ${ns} ${ns === 1 ? 'sesión' : 'sesiones'} · código <span class="mono">${esc(g.codigo)}</span></div></div><button class="btn sm" data-ge="${g.id}">Editar</button></div>
      <div class="row"><input class="f mono grow" readonly value="${esc(enlaceG(g))}" aria-label="Enlace del grupo ${esc(g.nombre)}" data-gl="${g.id}" style="min-width:0"><button class="btn sm pri" data-gc="${g.id}">Copiar enlace</button>${navigator.share ? `<button class="btn sm" data-gs="${g.id}">Compartir</button>` : ''}<button class="btn sm ghost" data-gk="${g.id}">Calendario</button></div></div>`; }).join('')}</div>`
      : '<div class="empty">Aún no hay grupos. Crea uno, asígnale un plan o sesiones y envía el enlace.</div>'}`;
  $('#ng').onclick = () => editGrupo();
  m.querySelectorAll('[data-ge]').forEach(b => b.onclick = () => editGrupo(byId('grupo', b.dataset.ge)));
  m.querySelectorAll('[data-gc]').forEach(b => b.onclick = () => copiarEnlace(byId('grupo', b.dataset.gc)));
  m.querySelectorAll('[data-gs]').forEach(b => b.onclick = () => { const g = byId('grupo', b.dataset.gs); navigator.share({ title: g.nombre, text: `Entrenamiento de ${g.nombre}: entra con tu nombre y tu PIN`, url: enlaceG(g) }).catch(() => {}); });
  m.querySelectorAll('[data-gk]').forEach(b => b.onclick = () => { S.ui.dep = 'g:' + b.dataset.gk; S.tab = 'cal'; LS.set('abs2-tab', 'cal'); marcoCoach(); });
  m.querySelectorAll('[data-gl]').forEach(i => i.onfocus = () => i.select());
}
function editGrupo(g) {
  const nuevo = !g;
  g = g ? clone(g) : { id: uid(), nombre: '', codigo: '', deportes: [], notas: '' };
  const antes = new Set(miembros(byId('grupo', g.id)).map(d => d.id)), sel = new Set(antes);
  abrirEd(nuevo ? 'Nuevo grupo' : g.nombre, `<div class="card list">
      <label class="l">Nombre del grupo<input class="f" id="gn" value="${esc(g.nombre)}" placeholder="p. ej. Preparación física CDNS" required></label>
      <label class="l">Código del enlace<input class="f mono" id="gc" value="${esc(g.codigo)}" placeholder="Se crea solo" maxlength="12" style="max-width:200px;text-transform:uppercase"><small class="muted">Va al final del enlace (…?g=CÓDIGO). Si lo cambias, el enlace anterior deja de funcionar.</small></label>
      <div class="l">Deportes<div class="chips">${Object.entries(DEP).map(([k, v]) => `<button type="button" class="chip" data-gdp="${k}" aria-pressed="${(g.deportes || []).includes(k)}"><i style="--c:${v.c}"></i>${v.n}</button>`).join('')}</div></div>
      <div class="l">Personas del grupo${depsOrd().length ? `<div class="chips">${depsOrd().map(d => `<button type="button" class="chip" data-gm="${d.id}" aria-pressed="${sel.has(d.id)}">${esc(nomDep(d))}</button>`).join('')}</div>` : ''}<small class="muted">También se apuntan solas al entrar con el enlace.</small></div>
      ${ritmosEd(g)}
      <div id="ficha"></div>
      <label class="l">Notas<textarea class="f" id="gno">${esc(g.notas || '')}</textarea></label></div>
    ${nuevo ? '' : '<button class="btn danger" id="delg">Borrar grupo y sus sesiones</button>'}`,
    () => {
      g.nombre = $('#gn').value.trim();
      if (!g.nombre) return toast('Falta el nombre'), false;
      const c = $('#gc').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (c && c.length < 3) return toast('El código necesita al menos 3 letras o números'), false;
      if (c && D.grupo.some(x => x.id !== g.id && x.codigo === c)) return toast('Ese código ya lo usa otro grupo'), false;
      g.codigo = c || codigoNuevo(g.nombre); g.notas = $('#gno').value; leerRitmos(g);
      const docs = [{ tipo: 'grupo', doc: g }];
      D.deportista.forEach(d => {
        const tenia = (d.grupos || []).includes(g.id), tiene = sel.has(d.id);
        if (tenia !== tiene) docs.push({ tipo: 'deportista', doc: { ...d, grupos: tiene ? [...(d.grupos || []), g.id] : d.grupos.filter(x => x !== g.id) } });
      });
      guardar(docs); renderCoach();
      if (nuevo) toast('Grupo creado: copia su enlace y envíalo');
    });
  fichaEd(g, $('#ficha'), 'grupo');
  document.querySelectorAll('[data-gdp]').forEach(b => b.onclick = () => { const k = b.dataset.gdp; const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); g.deportes = on ? [...new Set([...(g.deportes || []), k])] : g.deportes.filter(x => x !== k); });
  document.querySelectorAll('[data-gm]').forEach(b => b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); on ? sel.add(b.dataset.gm) : sel.delete(b.dataset.gm); });
  if (!nuevo) $('#delg').onclick = () => {
    const ses = D.sesion.filter(x => x.grupo === g.id);
    if (!confirm(`¿Borrar el grupo "${g.nombre}", sus ${ses.length} sesiones y lo que registraron en ellas? Las personas no se borran. No se puede deshacer.`)) return;
    const ids = new Set(ses.map(x => x.id));
    borrar([{ tipo: 'grupo', id: g.id }, ...ses.map(x => ({ tipo: 'sesion', id: x.id })), ...D.registro.filter(r => ids.has(r.ses)).map(r => ({ tipo: 'registro', id: r.id }))]);
    const docs = D.deportista.filter(d => (d.grupos || []).includes(g.id)).map(d => ({ tipo: 'deportista', doc: { ...d, grupos: d.grupos.filter(x => x !== g.id) } }));
    if (docs.length) guardar(docs);
    if (S.ui.dep === 'g:' + g.id) S.ui.dep = null;
    cerrarEd(); renderCoach();
  };
}

/* ---------- Calendario ---------- */
function selDep(id, val = S.ui.dep) {
  const gs = gruposOrd(), ds = depsOrd();
  const op = (k, n) => `<option value="${k}" ${k === val ? 'selected' : ''}>${esc(n)}</option>`;
  return `<select class="f" id="${id}" style="max-width:300px" aria-label="Grupo o deportista">${gs.length ? `<optgroup label="Grupos">${gs.map(g => op('g:' + g.id, g.nombre)).join('')}</optgroup>` : ''}<optgroup label="Deportistas">${ds.map(d => op(d.id, nomDep(d))).join('')}</optgroup></select>`;
}
function vCalendario(m) {
  const ds = destinos();
  if (!ds.length) { m.innerHTML = '<div class="empty">Primero crea un grupo o un deportista.</div>'; return; }
  if (!quien(S.ui.dep)) S.ui.dep = ds[0].k;
  S.ui.semana = S.ui.semana || key(monday(new Date()));
  if (S.ui.calVista === undefined) { try { S.ui.calVista = LS.get('abs2-calvista') || 'sem'; } catch (e) { S.ui.calVista = 'sem'; } }
  const lun = parseKey(S.ui.semana), Q = quien(S.ui.dep);
  const ses = D.sesion.filter(Q.filtro);
  const fin = addDays(lun, 6), deSemana = ses.filter(s => s.fecha >= key(lun) && s.fecha <= key(fin));
  const ecoSem = deSemana.reduce((a, s) => a + (conEcos(s.deporte) ? ecoDe(s)?.ecos || 0 : 0), 0);
  const resumen = (ecoSem ? `${ecoSem} ECOs previstos · ` : '') + (Q.grupo ? `${miembros(Q.grupo).length} personas${(n => n ? ` (${n} en pausa)` : '')(miembros(Q.grupo).filter(x => enPausa(x)).length)} · ${deSemana.length} ${deSemana.length === 1 ? 'sesión' : 'sesiones'}` : `Carga registrada: ${deSemana.reduce((a, s) => a + ua(byId('registro', s.id)), 0)} UA`);
  // Vista como TrainingPeaks: una barra con el cliente, «Hoy» y las flechas, y debajo sus semanas. En el PC se puede abrir un segundo cliente al lado.
  const ancho = innerWidth >= 1100, doble = ancho && S.ui.calDoble;
  if (doble && !quien(S.ui.dep2)) S.ui.dep2 = (ds.find(x => x.k !== S.ui.dep) || ds[0]).k;
  S.ui.sem2 = S.ui.sem2 || S.ui.semana;
  const panel = n => {
    const qk = n === 1 ? S.ui.dep : S.ui.dep2, Qn = quien(qk), l0 = parseKey(n === 1 ? S.ui.semana : S.ui.sem2), sesn = D.sesion.filter(Qn.filtro), sx = n === 1 ? '' : '2';
    const esHoy = key(l0) === key(monday(today()));
    return `<div class="calp"><div class="tpbarra">${selDep('cd' + sx, qk)}<button class="btn sm" id="hoyW${sx}" ${esHoy ? 'disabled' : ''}>Hoy</button><button class="icon" id="pw${sx}" aria-label="Semana anterior">‹</button><button class="icon" id="nw${sx}" aria-label="Semana siguiente">›</button>
      <span class="tprango"><b>${fmtD(l0)} – ${fmtD(addDays(l0, 6))}</b>${n === 1 ? `<small>${resumen}</small>` : ''}</span>${n === 1 && !doble ? `<span class="segv" role="group" aria-label="Vista"><button type="button" class="${S.ui.calVista !== 'det' ? 'on' : ''}" data-cv="sem" aria-pressed="${S.ui.calVista !== 'det'}">Semanas</button><button type="button" class="${S.ui.calVista === 'det' ? 'on' : ''}" data-cv="det" aria-pressed="${S.ui.calVista === 'det'}">Semana completa</button></span>` : ''}</div>
      ${n === 1 && !doble ? fichaAviso(Q) + barraTemporada(lun, ses, objetivosDe(Q)) : ''}
      ${S.ui.calVista === 'det' && !doble ? tpSemanaDet(l0, sesn, Qn, { q: qk, n }) : tpSemanas(l0, sesn, Qn, { q: qk, n, sinRes: doble })}</div>`;
  };
  m.innerHTML = `<div class="row calbar"><div class="row grow" style="justify-content:flex-end">${ancho ? `<button class="btn sm ${doble ? 'pri' : ''}" id="cal2">${doble ? 'Ver un cliente' : '👥 Ver dos clientes'}</button>` : ''}${Q.grupo ? '<button class="btn sm" id="ce">Copiar enlace</button>' : ''}<button class="btn sm" id="ipl">📋 De la planificación</button><button class="btn sm" id="inat">🏊 Pegar natación</button><button class="btn sm" id="ap">Asignar plan</button><button class="btn sm" id="cs">Copiar semana a…</button><button class="btn sm ${S.ui.selOn ? 'pri' : ''}" id="selB">${S.ui.selOn ? 'Terminar selección' : 'Seleccionar'}</button></div></div>
    <div class="${doble ? 'caldos' : ''}">${panel(1)}${doble ? panel(2) : ''}</div>`;
  m.querySelectorAll('[data-cv]').forEach(b => b.onclick = () => { S.ui.calVista = b.dataset.cv; try { LS.set('abs2-calvista', S.ui.calVista); } catch (e) {} renderCoach(); });
  const c2 = $('#cal2'); if (c2) c2.onclick = () => { S.ui.calDoble = !S.ui.calDoble; renderCoach(); };
  if (doble) {
    $('#cd2').onchange = e => { S.ui.dep2 = e.target.value; renderCoach(); };
    $('#pw2').onclick = () => { S.ui.sem2 = key(addDays(parseKey(S.ui.sem2), -7)); renderCoach(); };
    $('#nw2').onclick = () => { S.ui.sem2 = key(addDays(parseKey(S.ui.sem2), 7)); renderCoach(); };
    $('#hoyW2').onclick = () => { S.ui.sem2 = key(monday(today())); renderCoach(); };
  }
  const hw = $('#hoyW'); if (hw) hw.onclick = () => { S.ui.semana = key(monday(today())); renderCoach(); };
  $('#cd').onchange = e => { S.ui.dep = e.target.value; renderCoach(); };
  $('#pw').onclick = () => { S.ui.semana = key(addDays(lun, -7)); renderCoach(); };
  $('#nw').onclick = () => { S.ui.semana = key(addDays(lun, 7)); renderCoach(); };
  $('#ap').onclick = () => asignarPlan();
  $('#inat').onclick = () => importarNatacion(Q.k);
  $('#ipl').onclick = () => importarPlani(Q.k);
  $('#cs').onclick = () => copiarSemana(lun, Q);
  const ce = $('#ce'); if (ce) ce.onclick = () => copiarEnlace(Q.grupo);
  m.querySelectorAll('[data-add]').forEach(b => b.onclick = () => nuevaSesion(b.dataset.add, b.dataset.q));
  m.querySelectorAll('[data-wk]').forEach(b => b.onclick = () => { S.ui.semana = b.dataset.wk; renderCoach(); });
  const wa = m.querySelector('.season [aria-current]'); if (wa) wa.scrollIntoView({ block: 'nearest', inline: 'center' });
  S.ui.sel = S.ui.sel || new Set();
  m.querySelectorAll('[data-s]').forEach(b => {
    if (S.ui.sel.has(b.dataset.s)) b.classList.add('sel');
    b.onclick = e => { if (e.target.closest('[data-cp]')) { e.stopPropagation(); return copiarSes([b.dataset.s]); }
      const ed = !S.ui.selOn && e.target.closest('[data-ed]'); if (ed && e.target.closest('.tdv')) { e.stopPropagation(); return verVideoEj(ed.dataset.ed); } if (ed) { e.stopPropagation(); return editarTarea(...ed.dataset.ed.split('|')); } if (!S.ui.selOn) return verSesion(byId('sesion', b.dataset.s)); S.ui.sel.has(b.dataset.s) ? S.ui.sel.delete(b.dataset.s) : S.ui.sel.add(b.dataset.s); b.classList.toggle('sel'); barraSel(); };
    // Arrastrar una sesión a otro día la mueve; con Ctrl (o Alt) pulsado, la copia
    b.draggable = true;
    b.ondragstart = e => { e.dataTransfer.setData('text/plain', b.dataset.s); e.dataTransfer.effectAllowed = 'copyMove'; b.classList.add('drag'); };
    b.ondragend = () => b.classList.remove('drag');
  });
  m.querySelectorAll('[data-drop]').forEach(w => {
    w.ondragover = e => { e.preventDefault(); e.dataTransfer.dropEffect = e.ctrlKey || e.altKey ? 'copy' : 'move'; w.classList.add('over'); };
    w.ondragleave = () => w.classList.remove('over');
    w.ondrop = async e => {
      e.preventDefault(); w.classList.remove('over');
      const copia = e.ctrlKey || e.altKey, s0 = byId('sesion', e.dataTransfer.getData('text/plain')); if (!s0) return;
      // Soltada encima de otra sesión: preguntar si se añade (quedan las dos) o si sustituye a la que había
      const tc = e.target.closest('[data-s]'), sT = tc && tc.dataset.s !== s0.id ? byId('sesion', tc.dataset.s) : null;
      if (sT) {
        const nom = x => '«' + (x.titulo || DEP[x.deporte]?.n || 'Sesión') + '»', conReg = D.registro.some(r => r.ses === sT.id);
        const r = await preguntar(`Has soltado ${nom(s0)} encima de ${nom(sT)}`, '¿Qué quieres hacer?',
          [copia ? 'Añadir la copia (quedan las dos)' : 'Moverla aquí (quedan las dos)', `Sustituir ${nom(sT)}` + (conReg ? ' (se borra también lo que registró el cliente en ella)' : ''), 'Cancelar']);
        if (r !== 0 && r !== 1) return;
        if (r === 1) borrar([{ tipo: 'sesion', id: sT.id }, ...D.registro.filter(x => x.ses === sT.id).map(x => ({ tipo: 'registro', id: x.id }))]);
        if (r === 1 && s0.fecha === w.dataset.drop && !copia) { toast('Sesión sustituida'); return renderCoach(); }
      }
      if (s0.fecha === w.dataset.drop && !copia && !sT) return;
      const Qd = w.dataset.q && quien(w.dataset.q);
      if (Qd && !Qd.filtro(s0)) { const n = clone(s0); delete n.dep; delete n.grupo; Object.assign(n, { id: uid(), ...Qd.asig, fecha: w.dataset.drop }); guardar([{ tipo: 'sesion', doc: n }]); toast('Sesión copiada a ' + Qd.nombre + ' el ' + fmtD(parseKey(n.fecha))); return renderCoach(); }
      if (e.ctrlKey || e.altKey) { const n = clone(s0); n.id = uid(); n.fecha = w.dataset.drop; guardar([{ tipo: 'sesion', doc: n }]); toast('Sesión copiada al ' + fmtD(parseKey(n.fecha))); }
      else { guardar([{ tipo: 'sesion', doc: { ...s0, fecha: w.dataset.drop } }]); toast('Sesión movida al ' + fmtD(parseKey(w.dataset.drop))); }
      renderCoach();
    };
  });
  m.querySelectorAll('[data-paste]').forEach(b => b.onclick = () => pegarSes(b.dataset.paste, b.dataset.q));
  m.querySelectorAll('[data-s]').forEach(b => b.onmouseenter = () => { S.ui.hovS = b.dataset.s; });
  m.querySelectorAll('[data-drop]').forEach(w => { w.onmouseenter = () => { S.ui.hovD = [w.dataset.drop, w.dataset.q]; }; w.onmouseleave = () => { S.ui.hovS = null; }; });
  barraClip();
  $('#selB').onclick = () => { S.ui.selOn = !S.ui.selOn; if (!S.ui.selOn) S.ui.sel.clear(); renderCoach(); };
  barraSel();
}
// Pregunta con varias opciones (botones); devuelve el número de la elegida, o -1 si se cierra
function preguntar(titulo, texto, ops) {
  return new Promise(res => {
    const d = document.createElement('dialog'); d.className = 'preg';
    d.innerHTML = `<h3>${esc(titulo)}</h3>${texto ? `<p>${esc(texto)}</p>` : ''}<div class="pregops">${ops.map((o, i) => `<button type="button" class="btn ${i === 0 ? 'pri' : i === ops.length - 1 ? 'ghost' : ''}" data-op="${i}">${esc(o)}</button>`).join('')}</div>`;
    document.body.appendChild(d); let v = -1;
    d.querySelectorAll('[data-op]').forEach(b => b.onclick = () => { v = +b.dataset.op; d.close(); });
    d.onclose = () => { d.remove(); res(v); };
    d.showModal(); d.querySelector('[data-op]')?.focus();
  });
}
// Editar una tarea desde el calendario (sin abrir la sesión): ejercicio de fuerza o tarea escrita de natación/carrera
function editarTarea(sid, bi, ii, despues) {
  const s0 = byId('sesion', sid), it0 = s0?.bloques?.[+bi]?.items?.[+ii]; if (!it0) return;
  const b0 = s0.bloques[+bi], fz = s0.deporte === 'fuerza' || (it0.texto === undefined && ('reps' in it0 || 'series' in it0)), txt = !fz && it0.texto !== undefined;
  const d = document.createElement('dialog'); d.className = 'preg edt';
  const f = (k, n, v, w, ph) => `<label class="l" style="${w ? 'flex:0 0 ' + w : 'flex:1'}">${n}<input class="f" data-tk="${k}" value="${esc(v ?? '')}" ${ph ? `placeholder="${esc(ph)}"` : ''}></label>`;
  d.innerHTML = `<h3>${esc(s0.titulo || DEP[s0.deporte]?.n || 'Sesión')} · ${esc(b0.nombre || 'Bloque ' + (+bi + 1))}</h3>
    <form method="dialog" class="list">${fz ? `${f('nombre', 'Ejercicio', it0.nombre, '', 'Escribe para buscar en la biblioteca')}<div class="edv"></div><div class="row">${f('series', b0.circuito ? 'Vueltas' : 'Series', it0.series || b0.series, '80px')}${f('reps', 'Reps', it0.reps, '100px')}${f('carga', 'Carga', it0.carga, '100px', 'p. ej. 70 %')}${f('rpe', 'RPE', it0.rpe, '70px')}${f('desc', 'Descanso', it0.desc, '100px')}</div>${f('notas', 'Indicaciones', it0.notas)}`
      : txt ? `<label class="l">Tarea<textarea class="f mono" data-tk="texto" rows="${Math.min(10, String(it0.texto).split('\n').length + 1)}">${esc(it0.texto)}</textarea></label>${f('dist', 'Metros', it0.dist, '120px')}`
      : `${f('nombre', 'Tarea', it0.nombre)}${f('dist', 'Metros', it0.dist, '120px')}`}
      <div class="pregops"><button type="submit" class="btn pri" value="ok">Guardar</button><button type="button" class="btn danger" data-tq>Quitar tarea</button><button type="submit" class="btn ghost" value="">Cancelar</button></div></form>`;
  document.body.appendChild(d);
  const fin = docN => { guardar([{ tipo: 'sesion', doc: docN }]); renderCoach(); if (despues) despues(docN); };
  d.querySelector('[data-tq]').onclick = () => { if (!confirm('¿Quitar esta tarea de la sesión?')) return; const n = clone(s0); n.bloques[+bi].items.splice(+ii, 1); d.close(); fin(n); toast('Tarea quitada'); };
  // Al cambiar el ejercicio cambia su vídeo: el de la biblioteca o, si el nombre no está en ella, ninguno (salvo que se deje el de antes)
  const nom = d.querySelector('[data-tk="nombre"]'), edv = d.querySelector('.edv'); let eleg = null, dejar = false;
  const ponerNombre = it => {
    const v = nom.value.trim(), e = eleg || (v !== String(it0.nombre || '').trim() && ejPorNombre(v));
    if (e) ponerEj(it, e); else if (v !== String(it0.nombre || '').trim()) { it.nombre = v; delete it.ej; if (dejar) it.video = vidDe(it0); else delete it.video; }
    return it;
  };
  const verVid = () => {
    if (!edv) return;
    const it = ponerNombre(clone(it0)), u = vidDe(it), antes = vidDe(it0), otro = it.nombre !== it0.nombre;
    edv.innerHTML = vidId(u) ? `<button type="button" class="edvb" aria-label="Ver vídeo">${miniVid(u)}<span>${PLAY}</span></button><small>${dejar && otro ? 'Se queda el vídeo de antes' : u !== antes ? 'Vídeo nuevo · toca para verlo' : 'Vídeo · toca para verlo'}</small>`
      : `<small>Sin vídeo${it.nombre && !ejPorNombre(it.nombre) ? ': no está en la biblioteca con ese nombre' : ''}</small>${otro && it.nombre && vidId(antes) ? '<button type="button" class="lnk" data-dejar>Dejar el de antes</button>' : ''}`;
    const b = edv.querySelector('.edvb'); if (b) b.onclick = () => { const c = clip(u); abrirVideo.h = !/shorts\//.test(u); abrirVideo(vidId(u), it.nombre, c.s, c.e); };
    const q = edv.querySelector('[data-dejar]'); if (q) q.onclick = () => { dejar = true; verVid(); };
  };
  if (nom) { nom.addEventListener('input', () => { eleg = null; dejar = false; verVid(); }); conSug(nom, s0.deporte, e => { eleg = e; verVid(); }); verVid(); }
  d.onclose = () => {
    if (d.returnValue === 'ok') {
      const n = clone(s0), it = n.bloques[+bi].items[+ii];
      if (nom) ponerNombre(it);
      d.querySelectorAll('[data-tk]').forEach(x => { const k = x.dataset.tk, v = x.value.trim(); if (k === 'series') { if (+v && +v !== +b0.series) it.series = +v; else delete it.series; } else if (k !== 'nombre') it[k] = v; });
      if (txt) delete it.filas;
      fin(n); toast('Tarea guardada');
    }
    d.remove();
  };
  d.showModal(); (nom || d.querySelector('[data-tk]'))?.focus(); nom?.select();
}
/* ---------- Copiar y pegar sesiones (como en TrainingPeaks) ----------
   ⧉ en la tarjeta (o Ctrl+C con el ratón encima) la copia; «📋 Pegar» en cualquier día (o Ctrl+V con el ratón encima) la pega,
   también en otro cliente. Si se copian varias (con «Seleccionar»), se pegan respetando los días entre ellas. */
const clipIds = () => (S.ui.clip || []).filter(id => byId('sesion', id));
function copiarSes(ids) {
  S.ui.clip = ids.filter(id => byId('sesion', id)); try { LS.set('abs2-clip', S.ui.clip); } catch (e) {}
  toast(S.ui.clip.length === 1 ? 'Sesión copiada · elige el día y pulsa «Pegar»' : S.ui.clip.length + ' sesiones copiadas'); renderCoach();
}
function pegarSes(dia, qk) {
  const l = clipIds().map(id => byId('sesion', id)).sort((a, b) => a.fecha.localeCompare(b.fecha)); if (!l.length) return;
  const Qd = quien(qk || S.ui.dep), base = parseKey(l[0].fecha), docs = l.map(s0 => {
    const n = clone(s0), off = Math.round((parseKey(s0.fecha) - base) / 864e5);
    delete n.dep; delete n.grupo; delete n.origen; delete n.t2gh;
    Object.assign(n, { id: uid(), fecha: key(addDays(parseKey(dia), off)), ...(Qd ? Qd.asig : { dep: s0.dep, grupo: s0.grupo }) });
    (n.bloques || []).forEach(b => { b.id = uid(); (b.items || []).forEach(it => { it.id = uid(); }); });
    return { tipo: 'sesion', doc: n };
  });
  guardar(docs); toast((docs.length === 1 ? 'Sesión pegada' : docs.length + ' sesiones pegadas') + ' el ' + fmtD(parseKey(dia)) + (Qd ? ' · ' + Qd.nombre : '')); renderCoach();
}
function barraClip() {
  let bar = $('#clipbar'); const l = clipIds();
  if (!l.length || S.tab !== 'cal') { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'clipbar'; bar.className = 'clipbar'; document.body.appendChild(bar); }
  const s0 = byId('sesion', l[0]);
  bar.innerHTML = `<span>📋 Copiada: <b>${esc(l.length === 1 ? (s0.titulo || DEP[s0.deporte]?.n || 'Sesión') : l.length + ' sesiones')}</b> · pulsa «Pegar» en el día que quieras</span><button class="btn sm" id="clipX">Terminar</button>`;
  $('#clipX').onclick = () => { S.ui.clip = []; try { LS.set('abs2-clip', []); } catch (e) {} renderCoach(); };
}
document.addEventListener('keydown', e => {
  if (S.auth?.modo !== 'coach' || S.tab !== 'cal' || !(e.ctrlKey || e.metaKey) || $('#ed')?.open) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || window.getSelection()?.toString()) return;
  const k = e.key.toLowerCase();
  if (k === 'c') { const ids = S.ui.selOn && S.ui.sel?.size ? [...S.ui.sel] : S.ui.hovS ? [S.ui.hovS] : []; if (ids.length) { e.preventDefault(); copiarSes(ids); } }
  if (k === 'v' && S.ui.hovD && clipIds().length) { e.preventDefault(); pegarSes(S.ui.hovD[0], S.ui.hovD[1]); }
});
/* ---------- Calendario por semanas (estilo TrainingPeaks) ----------
   Varias semanas una debajo de otra, los 7 días en columnas y una columna de resumen. Cada sesión es una tarjeta con su
   icono, título, duración (h:mm:ss), distancia, carga, el texto del entreno y una barra de color según lo hecho:
   verde = hecho (80–120 %), amarillo = a medias, rojo = no hecho, naranja = de más, sin color = aún no toca. */
const ICO_DEP = {
  fuerza: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  natacion: '<path d="M2 16c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M2 20c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><circle cx="16" cy="5.5" r="2"/><path d="M5 12l5-4 3 2.5 3-2.5"/>',
  carrera: '<circle cx="14" cy="4.5" r="2"/><path d="M8 21l3-6 3 2v5M6 12l3-3.5 4 .5 2 3 3 1M11 15l2-6.5"/>',
  ciclismo: '<circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="M6 16l4-7h5l3 7M10 9l2 7h-6M14 6h3"/>',
  otro: '<path d="M12 3.5l2.4 5 5.4.6-4 3.7 1.1 5.4L12 15.5l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
};
const icoDep = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO_DEP[d] || ICO_DEP.otro}</svg>`;
const hmsTxt = min => { const t = Math.round((+min || 0) * 60); return `${Math.floor(t / 3600)}:${String(Math.floor(t % 3600 / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const hm = min => { const t = Math.round(+min || 0); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
// Registro de una persona en una sesión (en las de grupo cada uno tiene el suyo)
const regDeEn = (s, d) => d && (s.grupo ? D.registro.find(x => x.ses === s.id && x.dep === d.id) : byId('registro', s.id));
const minPrev = s => +s.duracion || (conEcos(s.deporte) && ecoDe(s)?.min) || 0;
// Cuánto se ha hecho de una sesión (1 = lo previsto); null si aún no toca y no hay nada
function cumplido(s, d, hoy) {
  if (!d) return null;
  const rt = D.registro.find(r => r.ses === s.id && r.dep === d.id && r.t2g); if (rt) return rt.t2g / 100;
  if (!cuentaSes(s, d)) return null;
  const x = realizado(s, d), h = hechaPor(s, d);
  if (x.pct !== null && x.pct !== undefined && (x.pct > 0 || !h)) return x.pct;
  if (h) return 1;
  return s.fecha < hoy ? 0 : null;
}
const colorCump = p => p === null ? '' : p >= 1.2 ? 'mas' : p >= .8 ? 'ok' : p >= .5 ? 'medio' : 'no';
// Texto del entreno para la tarjeta de las sesiones escritas (natación, carrera): notas y primera línea de cada tarea
function textoSesion(s) {
  const l = (s.bloques || []).flatMap(b => (b.items || []).map(it => it.texto ? String(it.texto).split('\n')[0] : it.nombre ? it.nombre + (it.dist ? ' ' + it.dist : '') : '')).filter(Boolean);
  return [String(s.notas || '').trim(), l.join('\n')].filter(Boolean).join('\n');
}
// Lo que hay que hacer en un ejercicio: series × reps (o metros / tiempo), carga y RPE o RIR, tal como esté escrito en la sesión
function prescEj(s, b, it) {
  const n = nSeries(b, it), dist = it.dist && (/^[\d.,\s]+$/.test(it.dist) ? it.dist + ' m' : it.dist), tpo = it.tiempo && (/^[\d.,\s]+$/.test(it.tiempo) ? it.tiempo + ' min' : it.tiempo);
  const que = it.reps || dist || tpo, vol = que ? (n > 1 || it.reps ? n + ' × ' : '') + que : s.deporte === 'fuerza' || n > 1 ? n + (n === 1 ? ' serie' : ' series') : '';
  return { vol: [vol, it.reps && dist, que !== tpo && tpo].filter(Boolean).join(' · '), carga: it.carga || '', rpe: it.rpe ? (/^\d/.test(it.rpe) && !/%/.test(it.rpe) ? 'RPE ' + it.rpe : String(it.rpe)) : '' };
}
const CAL_RE = /movil|activ|calent|warm|vuelta a la calma|estira/i;
// Vista «Semanas»: todos los ejercicios del día con sus series, reps y RPE/RIR. El calentamiento va junto en un párrafo para no alargar la tarjeta.
// Devuelve '' si la sesión no tiene ejercicios sueltos (natación o carrera escritas): esas siguen con su texto.
function ejerciciosCard(s) {
  const bl = (s.bloques || []).map(b => ({ b, its: (b.items || []).filter(it => it.nombre || it.texto) })).filter(x => x.its.length);
  if (esNatDoc(s) || !bl.some(x => x.its.some(it => it.nombre && !it.texto))) return '';
  return bl.map(({ b, its }) => {
    const linea = it => { const x = prescEj(s, b, it); return [x.vol, x.carga, x.rpe].filter(Boolean).join(' · '); };
    if (CAL_RE.test(b.nombre || '')) return `<span class="tpcal0"><b>${esc(b.nombre)}:</b> ${its.map(it => it.texto ? esc(String(it.texto).split('\n')[0]) : esc(it.nombre) + (linea(it) ? ` <span>(${esc(linea(it))})</span>` : '')).join(', ')}</span>`;
    return `${bl.length > 1 && b.nombre ? `<span class="tpbn">${esc(b.nombre)}</span>` : ''}${its.map(it => {
      if (it.texto) return `<span class="tpe">${esc(String(it.texto).split('\n')[0])}</span>`;
      const x = prescEj(s, b, it), v = [x.vol, x.carga].filter(Boolean).join(' · ');
      return `<span class="tpe"><b>${esc(it.nombre)}</b>${v || x.rpe ? `<span class="tpq">${esc(v)}${rpePill(it.rpe)}</span>` : ''}</span>`;
    }).join('')}`;
  }).join('');
}
function tpCard(s, Q, hoy) {
  const d = Q.dep, e = conEcos(s.deporte) && ecoDe(s), r = regDeEn(s, d), mp = minPrev(s);
  let p = cumplido(s, d, hoy), hecho = '';
  if (Q.grupo) { const n = D.registro.filter(x => x.ses === s.id && (ua(x) || Object.values(x.sets || {}).some(v => v.ok || v.kg))).length, t = miembros(Q.grupo).filter(x => cuentaSes(s, x)).length; if (n) hecho = `✓ ${n} de ${t}`; p = t && (n || s.fecha < hoy) ? n / t : null; }
  else if (r && (r.minutos || r.rpe !== undefined && r.rpe !== '')) hecho = ['✓', r.minutos && hm(r.minutos), r.rpe !== undefined && r.rpe !== '' && 'RPE ' + r.rpe, ua(r) && ua(r) + ' UA'].filter(Boolean).join(' · ');
  else if (d && s.deporte !== 'fuerza') { const x = realizado(s, d); if (x.acts?.length) hecho = '✓ ' + [x.dist && fmtDist(x.dist), x.mov && hm(x.mov / 60)].filter(Boolean).join(' · '); }
  const nc = r ? Object.values(r.coment || {}).filter(Boolean).length + (r.nota ? 1 : 0) : 0;
  const nv = d ? (D.video || []).filter(v => v.ses === s.id && v.dep === d.id && !(v.corr || []).length).length : 0;
  const series = s.deporte === 'fuerza' ? (s.bloques || []).reduce((a, b) => a + (b.items || []).reduce((c, it) => c + (it.nombre ? nSeries(b, it) : 0), 0), 0) : 0;
  const pct = p === null ? '' : Math.round(p * 100) + ' %', ejs = ejerciciosCard(s), nota = String(s.notas || '').trim(), txt = ejs ? (nota.length > 90 ? nota.slice(0, 88).replace(/\s+\S*$/, '') + '…' : nota) : textoSesion(s);
  return `<button type="button" class="tpc ${colorCump(p)}" style="--c:${DEP[s.deporte]?.c || 'var(--muted)'}" data-s="${s.id}" title="${esc(s.titulo || DEP[s.deporte]?.n || '')}${pct ? ' · hecho ' + pct : ''}">
    <span class="tpcopy" data-cp="${s.id}" role="button" title="Copiar sesión (Ctrl+C)" aria-label="Copiar sesión">⧉</span>
    <span class="tph"><span class="tpi">${icoDep(s.deporte)}</span>${nc ? `<span class="tpb">💬 ${nc}</span>` : ''}${nv ? '<span class="tpb nuevo">🎥</span>' : ''}</span>
    <b class="tpt">${esc(s.titulo || DEP[s.deporte]?.n || 'Sesión')}</b>
    ${mp ? `<span class="tpd">${hmsTxt(mp)}</span>` : ''}
    ${e?.metros ? `<span class="tpm">${fmtDist(e.metros)}</span>` : ''}
    ${e?.ecos ? `<span class="tpm">${e.ecos} ECOs</span>` : series ? `<span class="tpm">${series} series</span>` : ''}
    ${hecho ? `<span class="tpok">${esc(hecho)}</span>` : ''}
    ${txt ? `<span class="tpx">${esc(txt)}</span>` : ''}
    ${ejs ? `<span class="tpejs">${ejs}</span>` : ''}
    <i class="tpbar" aria-label="${pct ? 'Hecho ' + pct : 'Sin hacer todavía'}"></i></button>`;
}
// Resumen de una semana (columna de la derecha)
function tpResumen(lista, Q, hoy) {
  const d = Q.dep; let mP = 0, mH = 0, distP = 0, distH = 0, eP = 0, eH = 0, uaT = 0, hechas = 0;
  lista.forEach(s => {
    mP += minPrev(s); const e = conEcos(s.deporte) && ecoDe(s); distP += e?.metros || 0; eP += e?.ecos || 0;
    if (!d) return;
    const r = regDeEn(s, d), x = realizado(s, d);
    if (r?.minutos) mH += +r.minutos; else if (x.mov) mH += x.mov / 60;
    distH += x.dist || 0; eH += x.ecos || 0; uaT += ua(r); if (hechaPor(s, d)) hechas++;
  });
  const fila = (n, a, b) => `<div class="tpr"><small>${n}</small><b>${a}</b>${b !== undefined ? `<span>${b}</span>` : ''}</div>`;
  if (!lista.length) return '<div class="tps vacia"><small class="muted">Sin sesiones</small></div>';
  return `<div class="tps">${d ? fila('Sesiones', `${hechas}/${lista.length}`, lista.filter(s => s.fecha < hoy).length ? Math.round(hechas / lista.length * 100) + ' %' : undefined) : fila('Sesiones', lista.length)}
    ${mP || mH ? fila('Duración', d ? hm(mH) : hm(mP), d ? 'de ' + hm(mP) : undefined) : ''}
    ${distP || distH ? fila('Distancia', d ? fmtDist(distH) : fmtDist(distP), d ? 'de ' + fmtDist(distP) : undefined) : ''}
    ${eP ? fila('ECOs', d ? eH : eP, d ? 'de ' + eP : undefined) : ''}
    ${uaT ? fila('Carga', uaT + ' UA') : ''}</div>`;
}
// El domingo no se entrena: no sale en el calendario. Si alguna sesión cae en domingo, sale como aviso en el sábado.
const domAviso = (ses, kSab) => { const kD = key(addDays(parseKey(kSab), 1)), l = ses.filter(s => s.fecha === kD); return l.length ? `<div class="domav">Domingo: ${l.map(s => `<button type="button" class="lnk" data-s="${s.id}">${esc(s.titulo || DEP[s.deporte]?.n || 'Sesión')}</button>`).join(' · ')}</div>` : ''; };
function tpSemanas(lun, ses, Q, o = {}) {
  const hoy = key(today()), sems = [-1, 0, 1, 2].map(n => addDays(lun, 7 * n)), objs = objetivosDe(Q);
  return `<div class="tpcal ${o.sinRes ? 'sinres' : ''}"><div class="tpgrid"><div class="tphd">${DIAS.slice(0, 6).map(x => `<span>${x}</span>`).join('')}${o.sinRes ? '' : '<span>Resumen</span>'}</div>
    ${sems.map(l0 => {
      const k0 = key(l0), k6 = key(addDays(l0, 6)), lista = ses.filter(s => s.fecha >= k0 && s.fecha <= k6);
      return `<div class="tpw ${k0 === key(lun) ? 'tpcur' : ''}" ${k0 === key(lun) && (o.n || 1) === 1 ? 'id="tpAct"' : ''}>${[0, 1, 2, 3, 4, 5].map(i => {
        const f = addDays(l0, i), k = key(f), del = ses.filter(s => s.fecha === k);
        const nod = Q.dep?.disponibilidad?.length && !Q.dep.disponibilidad.includes(i + 1), ob = objs.filter(o => o.fecha === k);
        return `<div class="tpd0 ${k === hoy ? 'hoy' : ''} ${k < hoy ? 'pas' : ''} ${nod ? 'nodisp' : ''}" data-drop="${k}" data-q="${esc(o.q || Q.k)}"><div class="tpn"><b>${f.getDate()}</b>${f.getDate() === 1 || i === 0 && l0 === sems[0] ? `<small>${f.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}</small>` : ''}${nod ? '<small>no disp.</small>' : ''}</div>
          ${ob.map(o => `<div class="objd">🏁 ${esc(o.titulo || 'Objetivo')}</div>`).join('')}
          ${del.map(s => tpCard(s, Q, hoy)).join('')}${Q.dep ? actividadesDe(Q.dep.id, k).map(actMini).join('') : ''}${i === 5 ? domAviso(ses, k) : ''}
          ${clipIds().length ? `<button type="button" class="tppaste" data-paste="${k}" data-q="${esc(o.q || Q.k)}" title="Pegar aquí (Ctrl+V)">📋 Pegar</button>` : ''}<button type="button" class="tpadd" data-add="${k}" data-q="${esc(o.q || Q.k)}" aria-label="Añadir sesión el ${fmtD(f)}">+</button></div>`;
      }).join('')}${o.sinRes ? '' : tpResumen(lista, Q, hoy)}</div>`;
    }).join('')}</div></div>
    <p class="small muted tpley"><i class="ok"></i>Hecho <i class="medio"></i>A medias <i class="no"></i>No hecho <i class="mas"></i>Más de lo previsto · Arrastra una sesión para moverla (con Ctrl, para copiarla) · ⧉ o Ctrl+C copia, «Pegar» o Ctrl+V pega</p>`;
}
/* ---------- Semana completa (como TrueCoach) ----------
   Una sola semana, los 7 días en columnas anchas y cada sesión entera: sus bloques y, en cada bloque, cada ejercicio con su
   letra (A, B1, B2…), su vídeo, series × reps y RPE. La natación escrita sale como hoja. Se arrastra, copia y pega igual. */
function tpCardDet(s, Q, hoy) {
  const d = Q.dep, e = conEcos(s.deporte) && ecoDe(s), mp = minPrev(s);
  let p = cumplido(s, d, hoy), hecho = '';
  if (Q.grupo) { const n = D.registro.filter(x => x.ses === s.id && (ua(x) || Object.values(x.sets || {}).some(v => v.ok || v.kg))).length, t = miembros(Q.grupo).filter(x => cuentaSes(s, x)).length; if (n) hecho = `✓ ${n} de ${t}`; p = t && (n || s.fecha < hoy) ? n / t : null; }
  else { const r = regDeEn(s, d); if (r && (r.minutos || r.rpe !== undefined && r.rpe !== '')) hecho = ['✓', r.minutos && hm(r.minutos), r.rpe !== undefined && r.rpe !== '' && 'RPE ' + r.rpe].filter(Boolean).join(' · '); }
  const pct = p === null ? '' : Math.round(p * 100) + ' %';
  const meta = [mp && hm(mp), e?.metros && fmtDist(e.metros), e?.ecos && e.ecos + ' ECOs'].filter(Boolean).join(' · ');
  let cuerpo = '';
  if (esNatDoc(s)) cuerpo = natDoc(s, true);
  else {
    let letra = 0;
    const conVideo = (s.bloques || []).map(b => ({ ...b, items: (b.items || []).map(it => ({ ...it, video: vidDe(it) })) }));
    cuerpo = conVideo.map((b, bi) => [b, bi]).filter(([b]) => (b.items || []).length).map(([b, bi]) => {
      const L = String.fromCharCode(65 + Math.min(letra++, 25)), varios = b.items.length > 1;
      const cab = [b.nombre, s.deporte === 'fuerza' && b.circuito ? '↻ circuito' : ''].filter(Boolean).join(' · ');
      return `<div class="tdb">${cab ? `<div class="tdbh">${esc(cab)}</div>` : ''}${b.items.map((it, ii) => {
        if (s.deporte !== 'fuerza' && it.texto) return `<div class="tdtx" data-ed="${s.id}|${bi}|${ii}">${txtHTML(String(it.texto), s.deporte)}</div>`;
        const v = vidId(it.video), pr = prescEj(s, b, it), x = [pr.vol, pr.carga, pr.rpe].filter(Boolean).join(' · ');
        return `<div class="tde" data-ed="${s.id}|${bi}|${ii}" title="Toca para editar"><span class="tdl">${L}${varios ? ii + 1 : ''}</span>${v ? `<img class="tdv" src="https://i.ytimg.com/vi/${v}/default.jpg" alt="" loading="lazy">` : ''}<span class="tden"><b>${esc(it.nombre || '')}</b>${x ? `<small>${esc(x)}</small>` : ''}</span></div>`;
      }).join('')}</div>`;
    }).join('');
  }
  const nota = String(s.notas || '').trim();
  return `<div role="button" tabindex="0" class="tpc tpdet ${colorCump(p)}" style="--c:${DEP[s.deporte]?.c || 'var(--muted)'}" data-s="${s.id}" title="${esc(s.titulo || DEP[s.deporte]?.n || '')}${pct ? ' · hecho ' + pct : ''}">
    <span class="tpcopy" data-cp="${s.id}" role="button" title="Copiar sesión (Ctrl+C)" aria-label="Copiar sesión">⧉</span>
    <span class="tph"><span class="tpi">${icoDep(s.deporte)}</span><b class="tpt">${esc(s.titulo || DEP[s.deporte]?.n || 'Sesión')}</b></span>
    ${meta ? `<span class="tpm">${esc(meta)}</span>` : ''}${hecho ? `<span class="tpok">${esc(hecho)}</span>` : ''}
    ${nota && s.deporte === 'fuerza' ? `<p class="tdn">${esc(nota)}</p>` : ''}
    <div class="tdcuerpo">${cuerpo}</div>
    ${nota && s.deporte !== 'fuerza' ? `<p class="tdn">${esc(nota)}</p>` : ''}
    <i class="tpbar" aria-label="${pct ? 'Hecho ' + pct : 'Sin hacer todavía'}"></i></div>`;
}
function tpSemanaDet(lun, ses, Q, o = {}) {
  const hoy = key(today()), objs = objetivosDe(Q), qk = esc(o.q || Q.k);
  return `<div class="tpcal tpdetcal"><div class="tdgrid sindom">${[0, 1, 2, 3, 4, 5].map(i => {
    const f = addDays(lun, i), k = key(f), del = ses.filter(s => s.fecha === k), ob = objs.filter(x => x.fecha === k);
    const nod = Q.dep?.disponibilidad?.length && !Q.dep.disponibilidad.includes(i + 1);
    return `<div class="tpd0 tdd ${k === hoy ? 'hoy' : ''} ${k < hoy ? 'pas' : ''} ${nod ? 'nodisp' : ''}" data-drop="${k}" data-q="${qk}"><div class="tdh"><span>${DIAS[i]}</span><b>${f.getDate()}</b><small>${f.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}</small>${nod ? '<small>no disp.</small>' : ''}${(() => { const mt = del.reduce((a, s) => a + (s.deporte === 'natacion' ? ecoDe(s)?.metros || 0 : 0), 0); return mt ? `<em class="tdm">${fmtDist(mt)}</em>` : ''; })()}</div>
      ${ob.map(x => `<div class="objd">🏁 ${esc(x.titulo || 'Objetivo')}</div>`).join('')}
      ${del.map(s => tpCardDet(s, Q, hoy)).join('')}${Q.dep ? actividadesDe(Q.dep.id, k).map(actMini).join('') : ''}${i === 5 ? domAviso(ses, k) : ''}
      ${clipIds().length ? `<button type="button" class="tppaste" data-paste="${k}" data-q="${qk}" title="Pegar aquí (Ctrl+V)">📋 Pegar</button>` : ''}<button type="button" class="tpadd" data-add="${k}" data-q="${qk}" aria-label="Añadir sesión el ${fmtD(f)}">+</button></div>`;
  }).join('')}</div></div>
    ${tpResumen(ses.filter(s => s.fecha >= key(lun) && s.fecha <= key(addDays(lun, 6))), Q, hoy).replace('class="tps', 'class="tps tdres')}
    <p class="small muted tpley"><i class="ok"></i>Hecho <i class="medio"></i>A medias <i class="no"></i>No hecho <i class="mas"></i>Más de lo previsto · Toca un ejercicio o una serie para editarlo ahí mismo, o el título para abrir la sesión · Arrastra para moverla (con Ctrl, para copiarla)</p>`;
}
// Barra de acciones para varias sesiones seleccionadas (mover, copiar o borrar de golpe)
function barraSel() {
  let bar = $('#selbar');
  if (!S.ui.selOn) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'selbar'; bar.className = 'selbar'; document.body.appendChild(bar); }
  const n = S.ui.sel.size;
  bar.innerHTML = `<b>${n ? n + (n === 1 ? ' sesión' : ' sesiones') : 'Toca las sesiones'}</b><button class="btn sm" id="sbM" ${n ? '' : 'disabled'}>Mover…</button><button class="btn sm" id="sbC" ${n ? '' : 'disabled'}>Copiar…</button><button class="btn sm danger" id="sbB" ${n ? '' : 'disabled'}>Borrar</button><button class="btn sm ghost" id="sbX">Cancelar</button>`;
  const sel = () => [...S.ui.sel].map(id => byId('sesion', id)).filter(Boolean);
  $('#sbX').onclick = () => { S.ui.selOn = false; S.ui.sel.clear(); renderCoach(); };
  $('#sbB').onclick = () => { const l = sel(); if (!confirm(`¿Borrar ${l.length} ${l.length === 1 ? 'sesión' : 'sesiones'} y lo que se registró en ellas?`)) return; const ids = new Set(l.map(x => x.id)); borrar([...l.map(x => ({ tipo: 'sesion', id: x.id })), ...D.registro.filter(r => ids.has(r.ses) || ids.has(r.id)).map(r => ({ tipo: 'registro', id: r.id }))]); S.ui.sel.clear(); renderCoach(); toast('Borradas'); };
  const mover = copia => {
    const l = sel(), min = l.map(x => x.fecha).sort()[0];
    abrirEd(copia ? 'Copiar sesiones' : 'Mover sesiones', `<div class="card list"><p class="muted" style="margin:0">${l.length} sesiones, del ${fmtD(parseKey(min))} al ${fmtD(parseKey(l.map(x => x.fecha).sort().at(-1)))}. Se mantienen los días entre ellas.</p>
      <label class="l">La primera pasa al día<input class="f" type="date" id="smF" value="${min}"></label>${copia ? chipsDestinos('data-smd', S.ui.dep) : ''}</div>`, () => {
      const off = Math.round((parseKey($('#smF').value) - parseKey(min)) / 864e5);
      if (copia) {
        const dest = [...document.querySelectorAll('[data-smd][aria-pressed="true"]')].map(b => b.dataset.smd); if (!dest.length) return toast('Elige a quién copiarlas'), false;
        const docs = []; dest.forEach(k => l.forEach(x => { const n = clone(x); delete n.dep; delete n.grupo; Object.assign(n, { id: uid(), ...quien(k).asig, fecha: key(addDays(parseKey(x.fecha), off)) }); docs.push({ tipo: 'sesion', doc: n }); }));
        guardar(docs); toast(`${docs.length} sesiones copiadas`);
      } else { if (!off) return; guardar(l.map(x => ({ tipo: 'sesion', doc: { ...x, fecha: key(addDays(parseKey(x.fecha), off)) } }))); toast('Sesiones movidas'); }
      S.ui.sel.clear(); S.ui.selOn = false; renderCoach();
    }, copia ? 'Copiar' : 'Mover');
    document.querySelectorAll('[data-smd]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
  };
  $('#sbM').onclick = () => mover(false); $('#sbC').onclick = () => mover(true);
}
// Temporada: 20 semanas alrededor de la que se ve, coloreadas por el plan (fase) de sus sesiones
const FASE_C = ['#8fd0c9', '#b9a6ee', '#f2b27c', '#9cc3f0', '#e9a2b8', '#b5d98f', '#f0d27a'];
function fichaAviso(Q) {
  const hoy = key(today()), x = [];
  if (Q.dep) (Q.dep.lesiones || []).filter(l => !l.hasta || l.hasta >= hoy).forEach(l => x.push(`🩹 <b>${esc(l.desc || 'Molestia')}</b> desde ${l.desde ? fmtD(parseKey(l.desde)) : '—'}`));
  const prox = objetivosDe(Q).filter(o => o.fecha && o.fecha >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  if (prox) { const dd = Math.round((parseKey(prox.fecha) - today()) / 864e5); x.push(`🏁 <b>${esc(prox.titulo || 'Objetivo')}</b> el ${fmtD(parseKey(prox.fecha))} · faltan ${dd} días (${Math.ceil(dd / 7)} semanas)`); }
  if (Q.dep?.disponibilidad?.length) x.push(`📅 Puede entrenar: ${Q.dep.disponibilidad.map(n => DIAS[n - 1]).join(', ')}`);
  return x.length ? `<div class="fav">${x.map(t => `<span>${t}</span>`).join('')}</div>` : '';
}
function barraTemporada(lun, ses, objs = []) {
  const ini = addDays(lun, -8 * 7), sem = Array.from({ length: 20 }, (_, i) => addDays(ini, i * 7));
  const color = id => FASE_C[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % FASE_C.length];
  const cel = sem.map(l => {
    const k0 = key(l), k1 = key(addDays(l, 6)), ss = ses.filter(s => s.fecha >= k0 && s.fecha <= k1);
    const pid = ss.map(s => s.plan?.id).find(Boolean), p = pid && byId('plan', pid);
    const eco = ss.reduce((a, s) => a + (conEcos(s.deporte) ? ecoDe(s)?.ecos || 0 : 0), 0);
    const ob = objs.filter(o => o.fecha && o.fecha >= k0 && o.fecha <= k1);
    return { k0, l, n: ss.length, p, c: p ? color(p.id) : ss.length ? '#d9dee2' : '', eco, act: k0 === key(lun), hoy: k0 === key(monday(today())), ob };
  });
  // Agrupa semanas seguidas del mismo plan en una franja con su nombre
  const fr = []; cel.forEach(c => { const u = fr.at(-1); if (u && u.p === c.p) u.n++; else fr.push({ p: c.p, c: c.c, n: 1 }); });
  return `<div class="season card"><div class="sh"><b>Temporada</b><small class="muted">Cada color es un plan · toca una semana para ir a ella</small></div><div class="scroll"><div class="sgrid" style="--n:${cel.length}">
    ${fr.map(f => `<div class="fase" style="grid-column:span ${f.n};--c:${f.c || 'transparent'}">${f.p ? esc(f.p.nombre) : ''}</div>`).join('')}
    ${cel.map(c => `<button type="button" class="wk ${c.hoy ? 'hoy' : ''}" data-wk="${c.k0}" ${c.act ? 'aria-current="true"' : ''} title="${fmtD(c.l)}${c.ob.map(o => ' · 🏁 ' + esc(o.titulo || '')).join('')}"><span>${c.ob.length ? '🏁 ' : ''}${c.l.getDate()}/${c.l.getMonth() + 1}</span><i style="--h:${Math.min(100, c.n * 18)}%;--c:${c.c || 'var(--line)'}"></i><small>${c.eco ? c.eco : c.n ? c.n + ' s' : ''}</small></button>`).join('')}</div></div></div>`;
}
function scard(s, plan) {
  const dep = S.auth?.modo === 'dep';
  const r = plan ? null : dep ? regDe(s) : s.grupo ? null : byId('registro', s.id);
  const nReg = !plan && !dep && s.grupo ? D.registro.filter(x => x.ses === s.id && (ua(x) || Object.values(x.sets || {}).some(v => v.ok || v.kg))).length : 0;
  return `<button class="scard" style="--c:${DEP[s.deporte]?.c || 'var(--muted)'}" data-s="${s.id}" ${plan ? `data-ps="${s.id}"` : ''}><b>${esc(s.titulo || DEP[s.deporte]?.n)}</b><small>${esc(DEP[s.deporte]?.n || '')}${s.duracion ? ` · ${s.duracion}'` : ''}</small>${conEcos(s.deporte) && ecoDe(s) ? `<small class="mono">${ecoTxt(ecoDe(s))}</small>` : ''}${r && r.rpe ? `<small class="ok">✓ RPE ${r.rpe} · ${ua(r)} UA</small>` : ''}${!plan && !dep && r ? (() => { const nc = Object.values(r.coment || {}).filter(Boolean).length + (r.nota ? 1 : 0), nk = Object.values(r.sets || {}).filter(v => v.kg).length; return nk || nc ? `<small class="ok">${nk ? `✓ ${nk} series con kilos` : ''}${nk && nc ? ' · ' : ''}${nc ? `💬 ${nc}` : ''}</small>` : ''; })() : ''}${nReg ? `<small class="ok">✓ ${nReg} de ${miembros(byId('grupo', s.grupo)).length} han registrado</small>` : ''}</button>`;
}
function nuevaSesion(fecha, qk) {
  if (qk && quien(qk)) S.ui.dep = qk;
  const Q = quien(S.ui.dep), dep = Q.dep || Q.grupo;
  const tipos = dep.deportes?.length ? dep.deportes : Object.keys(DEP);
  abrirEd('Nueva sesión', `<div class="card list"><p class="muted">${fmtLong(parseKey(fecha))} · ${Q.grupo ? 'Grupo ' : ''}${esc(dep.nombre)}</p>
    <div class="l">Deporte<div class="chips">${Object.entries(DEP).map(([k, v]) => `<button type="button" class="chip" data-nd="${k}" aria-pressed="${k === tipos[0]}"><i style="--c:${v.c}"></i>${v.n}</button>`).join('')}</div></div>
    ${D.favorita.length ? `<label class="l">O empieza desde una favorita<select class="f" id="deFav"><option value="">—</option>${D.favorita.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(f => `<option value="${f.id}">★ ${esc(f.nombre)} · ${esc(DEP[f.ses?.deporte]?.n || '')}</option>`).join('')}</select></label>` : ''}
    <label class="l">O copia una sesión de un plan<select class="f" id="dePlan"><option value="">Sesión en blanco</option>${D.plan.map(p => `<optgroup label="${esc(p.nombre)}">${(p.sesiones || []).map(s => `<option value="${p.id}|${s.id}">S${s.semana} ${DIAS[s.dia - 1]} · ${esc(s.titulo || DEP[s.deporte]?.n)}</option>`).join('')}</optgroup>`).join('')}</select></label></div>`,
    () => {
      const v = $('#dePlan').value, fv = $('#deFav')?.value;
      let s;
      if (fv) s = clone(byId('favorita', fv).ses);
      else if (v) { const [pid, sid] = v.split('|'); s = clone(byId('plan', pid).sesiones.find(x => x.id === sid)); delete s.semana; delete s.dia; }
      else s = { titulo: '', deporte: document.querySelector('[data-nd][aria-pressed="true"]').dataset.nd, duracion: '', bloques: [] };
      delete s.dep; delete s.grupo; Object.assign(s, { id: uid(), ...Q.asig, fecha });
      setTimeout(() => editSesion(s, true), 0);
    }, 'Continuar');
  document.querySelectorAll('[data-nd]').forEach(b => b.onclick = () => document.querySelectorAll('[data-nd]').forEach(x => x.setAttribute('aria-pressed', x === b)));
}
/* ---------- Importar entrenos de natación escritos ----------
   Se pega el texto (uno o varios días). Cada día empieza con una línea de fecha: «Lunes 9/11», «9/11», «09-11-2026»
   o «2026-11-09»; lo que va detrás de la fecha es el título. Si no hay ninguna fecha, todo va al día elegido. */
const DIA_RE = /^\s*((?:lun|mar|mi[eé]|jue|vie|s[aá]b|dom)[a-záéíóú]*\.?,?\s+)?(\d{1,2})\s*([\/.-])\s*(\d{1,2})(?:\s*[\/.-]\s*(\d{2,4}))?\s*(?:[:·–—-]\s*)?(.*)$/i;
const ISO_RE = /^\s*(\d{4})-(\d{2})-(\d{2})\s*(?:[:·–—-]\s*)?(.*)$/;
function fechaDe(linea) {
  let m = linea.match(ISO_RE), y, mo, d, resto;
  if (m) [, y, mo, d, resto] = m.map((x, i) => i && i < 4 ? +x : x);
  else if ((m = linea.match(DIA_RE)) && !/^\s*\d+\s*[x×]/i.test(linea)) {
    d = +m[2]; mo = +m[4]; resto = m[6];
    if (!m[1] && !m[5] && m[3] !== '/') return null; // «1-2 suave» no es una fecha
    if (/^\s*\d/.test(resto || '')) return null; // «1/2 50 …» tampoco
    y = m[5] ? (+m[5] < 100 ? 2000 + +m[5] : +m[5]) : null;
    if (!y) { const h = today(); y = h.getFullYear(); if (mo < h.getMonth() + 1 - 6) y++; else if (mo > h.getMonth() + 1 + 6) y--; }
  } else return null;
  const f = new Date(y, mo - 1, d);
  if (f.getMonth() !== mo - 1 || f.getDate() !== d) return null;
  return { fecha: key(f), titulo: String(resto || '').trim() };
}
function partirNatacion(txt, fechaPorDefecto) {
  const dias = []; let cur = null;
  String(txt || '').replace(/\r/g, '').split('\n').forEach(l => {
    const f = l.trim() && l.trim().length <= 60 ? fechaDe(l) : null;
    if (f) { cur = { ...f, lineas: [] }; dias.push(cur); return; }
    if (!cur) { if (!l.trim()) return; cur = { fecha: fechaPorDefecto, titulo: '', lineas: [] }; dias.push(cur); }
    cur.lineas.push(l.replace(/\t/g, '    '));
  });
  return dias.map(d => {
    while (d.lineas.length && !d.lineas[0].trim()) d.lineas.shift();
    while (d.lineas.length && !d.lineas.at(-1).trim()) d.lineas.pop();
    const sang = Math.min(...d.lineas.filter(x => x.trim()).map(x => x.match(/^ */)[0].length), 99);
    return { ...d, texto: d.lineas.map(x => x.slice(Math.min(sang, x.match(/^ */)[0].length))).join('\n') };
  }).filter(d => d.texto.trim());
}
function importarNatacion(k) {
  const ds = [...gruposOrd().map(g => ['g:' + g.id, 'Grupo · ' + g.nombre]), ...depsOrd().map(d => [d.id, nomDep(d)])];
  abrirEd('Importar natación', `<div class="card list">
    <label class="l">Para<select class="f" id="inQ">${opts(ds, k)}</select><small class="muted">Si es un grupo, lo ve cada persona del grupo en Hoy y en Programa. Para un grupo nuevo, créalo antes en Grupos.</small></label>
    <label class="l">Entrenos (pega uno o varios días)<textarea class="f mono" id="inT" rows="14" placeholder="Lunes 9/11 · Aeróbico\n300 Suave\n6x50 @ :50 A1\n\n6x [Patada]\n    100 @ 1:40 A1\n    3x25 @ :30 R100\n\nMartes 10/11\n…"></textarea>
    <small class="muted">Cada día empieza con su fecha en una línea (Lunes 9/11, 9/11 o 2026-11-09); lo que pongas detrás es el título. Se respetan las líneas en blanco y las sangrías. Intensidades: Suave, A1, A2, A3, PAE, R400, R200, R100, Fuerte.</small></label>
    <label class="l">Día si el texto no lleva fecha<input class="f" type="date" id="inF" value="${key(today())}" style="max-width:200px"></label>
    <label class="row small"><input type="checkbox" id="inR"> Sustituir la sesión de natación que ya haya ese día</label>
    ${leyendaNat()}
    <div id="inP"></div></div>`, () => {
    const Q = quien($('#inQ').value), dias = partirNatacion($('#inT').value, $('#inF').value);
    if (!dias.length) return toast('Pega al menos un entreno'), false;
    const ya = D.sesion.filter(s => Q.filtro(s) && s.deporte === 'natacion'), docs = [], fuera = [];
    dias.forEach(d => {
      const s = { id: uid(), ...Q.asig, fecha: d.fecha, titulo: d.titulo || 'Natación', deporte: 'natacion', duracion: '', origen: 'Importado (texto)', bloques: [{ nombre: d.titulo || 'Entrenamiento', items: [{ nombre: '', texto: d.texto }] }] };
      const fs = leerT2G(d.texto, 'natacion', ritmoR3(s, 'natacion')).filter(f => +f.m1); if (fs.length) s.bloques[0].items[0].filas = fs;
      if ($('#inR').checked) ya.filter(x => x.fecha === d.fecha).forEach(x => fuera.push({ tipo: 'sesion', id: x.id }));
      docs.push({ tipo: 'sesion', doc: s });
    });
    if (fuera.length) borrar(fuera);
    guardar(docs); S.ui.dep = Q.k; S.ui.semana = key(monday(parseKey(dias[0].fecha))); renderCoach();
    toast(`${docs.length} ${docs.length === 1 ? 'sesión importada' : 'sesiones importadas'} para ${Q.nombre}`);
  }, 'Importar');
  const prev = () => {
    const Q = quien($('#inQ').value), dias = partirNatacion($('#inT').value, $('#inF').value);
    $('#inP').innerHTML = dias.length ? `<h3 style="margin:12px 0 6px">Así lo verán (${dias.length} ${dias.length === 1 ? 'día' : 'días'})</h3>` + dias.map(d => {
      const s = { ...Q.asig, deporte: 'natacion', bloques: [{ items: [{ filas: leerT2G(d.texto, 'natacion', ritmoR3(Q.asig.grupo ? { grupo: Q.asig.grupo } : { dep: Q.asig.dep }, 'natacion')).filter(f => +f.m1) }] }] }, e = calcSesion(s);
      const hay = D.sesion.some(x => Q.filtro(x) && x.deporte === 'natacion' && x.fecha === d.fecha);
      return `<div class="card list" style="margin-top:8px"><p class="small" style="margin:0"><b>${fmtLong(parseKey(d.fecha))}</b>${d.titulo ? ' · ' + esc(d.titulo) : ''}${e ? ' · ' + ecoTxt(e) + ' (aprox.)' : ''}${hay ? ' · <span class="warn">ya hay natación ese día</span>' : ''}</p>${txtHTML(d.texto, 'natacion')}</div>`;
    }).join('') : '';
  };
  ['#inQ', '#inT', '#inF'].forEach(id => $(id).addEventListener('input', prev));
}
/* ---------- Importar de la planificación de natación (swim coach) ----------
   Lee las pestañas «Sesión dd-mm-aa» de la hoja Plani ABS/JUN: cada fila es tarea · tiempo · metros, con cabeceras
   «Warm up: …», «MAIN SET — ABS · …», «Warm down: …», filas «Transiciones» y «TOTAL ABS» / «TOTAL INFANTIL»
   que cierran la parte de cada grupo. Si una parte no trae calentamiento, usa el de la primera. */
const hms = t => { const m = String(t || '').trim().match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/); return m ? (m[3] !== undefined ? +m[1] * 60 + +m[2] + +m[3] / 60 : +m[1] + +m[2] / 60) : 0; };
const CAB_RE = /^(warm\s*-?\s*up|main\s*set|warm\s*-?\s*down|cool\s*-?\s*down|calentamiento|parte principal|vuelta a la calma)\b/i;
function partesPlani(filas) {
  const segs = []; let cur = { bloques: [] }, b = null;
  filas.forEach(([t, ti, me]) => {
    t = String(t || '').trim(); if (!t) return;
    const tot = t.match(/^TOTAL\s+(.+)$/i);
    if (tot) { if (cur.bloques.length) { cur.nombre = tot[1].trim(); cur.min = hms(ti); cur.metros = +String(me).replace(/\D/g, '') || 0; segs.push(cur); } cur = { bloques: [] }; b = null; return; }
    if (/^transici/i.test(t)) return;
    if (CAB_RE.test(t)) {
      const tipo = /main|principal/i.test(t) ? 'main' : /up|calentamiento/i.test(t) ? 'up' : 'down';
      let nombre = t.split(':')[0].replace(/\s*[—–-]\s*[A-ZÁÉÍÓÚÑ0-9 ]+?(?=\s*·|$)/, '').trim();
      nombre = nombre.replace(/^main\s*set/i, 'Main set').replace(/^warm\s*-?\s*up/i, 'Warm up').replace(/^warm\s*-?\s*down/i, 'Warm down');
      const foco = tipo === 'main' ? (t.split(':')[0].split('·')[1] || '').trim() : '';
      b = { tipo, nombre, foco, min: hms(ti), metros: +String(me).replace(/\D/g, '') || 0, items: [] }; cur.bloques.push(b); return;
    }
    if (!b) { b = { tipo: 'main', nombre: 'Entrenamiento', min: 0, metros: 0, items: [] }; cur.bloques.push(b); }
    b.items.push({ texto: t, min: hms(ti), metros: +String(me).replace(/\D/g, '') || 0 });
  });
  if (cur.bloques.length) { cur.nombre = cur.nombre || 'Sesión'; segs.push(cur); }
  const up = segs[0]?.bloques.find(x => x.tipo === 'up');
  segs.forEach(sg => { if (up && !sg.bloques.some(x => x.tipo === 'up')) sg.bloques.unshift(up); });
  return segs;
}
function sesionPlani(dia, parte, Q) {
  const sg = partesPlani(dia.filas).find(x => x.nombre.toUpperCase() === parte.toUpperCase()); if (!sg) return null;
  const main = sg.bloques.find(x => x.tipo === 'main');
  const s = { id: `plani-${(Q.grupo ? 'g' + Q.grupo.id : Q.dep.id)}-${dia.fecha}-${parte.toLowerCase().replace(/[^a-z0-9]/g, '')}`, ...Q.asig, fecha: dia.fecha, deporte: 'natacion', origen: 'Planificación · ' + dia.hoja,
    titulo: main?.foco || 'Natación', duracion: Math.round(sg.min) || '', bloques: [] };
  const r3s = ritmoR3(s, 'natacion'); let todas = true;
  s.bloques = sg.bloques.map(b => ({ nombre: b.nombre + (b.metros ? ` · ${b.metros} m` : ''), tiempo: b.min ? fmtMin(b.min) : '', items: b.items.map(x => {
    const it = { nombre: '', texto: x.texto, dist: x.metros ? String(x.metros) : '', tiempo: x.min ? String(Math.round(x.min)) : '' };
    const fs = leerT2G(x.texto, 'natacion', r3s).filter(f => +f.m1), m = fs.reduce((a, f) => a + calcFila(f, 'natacion', r3s).metros, 0);
    if (x.metros && Math.abs(m - x.metros) <= x.metros * .05) it.filas = fs; else if (x.metros) todas = false;
    return it;
  }) }));
  if (!todas) s.bloques.forEach(b => b.items.forEach(it => delete it.filas));
  s.eco = { metros: sg.metros || sg.bloques.reduce((a, b) => a + b.metros, 0), ecos: 0 };
  return s;
}
async function importarPlani(k) {
  toast('Leyendo la planificación…', 8000);
  let j; try { j = await api({ a: 'coach', op: 'plani', clave: S.auth.clave }); } catch (e) { return toast('No se pudo leer la planificación'); }
  if (!j.ok) return toast(j.error === 'clave' ? 'Vuelve a entrar como entrenador' : j.error || 'No se pudo leer la planificación');
  if (!j.dias.length) return toast('No hay pestañas «Sesión dd-mm-aa» en ' + j.nombre);
  const grupos = [...gruposOrd().map(g => ['g:' + g.id, 'Grupo · ' + g.nombre]), ...depsOrd().map(d => [d.id, nomDep(d)])];
  const partes = [...new Set(j.dias.flatMap(d => partesPlani(d.filas).map(x => x.nombre.toUpperCase())))];
  const prefs = LS.get('abs2-plani', {}), lun = key(monday(today()));
  abrirEd('De la planificación', `<div class="card list"><p class="muted small" style="margin:0">Hoja «${esc(j.nombre)}» · pestañas «Sesión dd-mm-aa»</p>
    <label class="l">Para<select class="f" id="plQ">${opts(grupos, k)}</select></label>
    <label class="l">Parte de la sesión<select class="f" id="plP">${opts(partes.map(p => [p, p]), prefs[k] || partes[0])}</select><small class="muted">Cada día de la planificación trae una parte por grupo (TOTAL ABS, TOTAL INFANTIL…).</small></label>
    <div class="l">Días<div class="chips">${j.dias.map(d => `<button type="button" class="chip" data-pld="${d.fecha}" aria-pressed="${d.fecha >= lun}">${fmtD(parseKey(d.fecha))}</button>`).join('')}</div><small class="muted">Si un día ya se importó, se actualiza (no se duplica).</small></div>
    <div id="plV"></div></div>`, () => {
    const Q = quien($('#plQ').value), parte = $('#plP').value;
    const sel = j.dias.filter(d => document.querySelector(`[data-pld="${d.fecha}"]`).getAttribute('aria-pressed') === 'true');
    const docs = sel.map(d => sesionPlani(d, parte, Q)).filter(Boolean).map(doc => ({ tipo: 'sesion', doc }));
    if (!docs.length) return toast('Elige al menos un día con esa parte'), false;
    prefs[Q.k] = parte; LS.set('abs2-plani', prefs);
    guardar(docs); S.ui.dep = Q.k; S.ui.semana = key(monday(parseKey(docs[0].doc.fecha))); renderCoach();
    toast(`${docs.length} ${docs.length === 1 ? 'sesión' : 'sesiones'} de ${parte} para ${Q.nombre}`);
  }, 'Importar');
  const vista = () => {
    const Q = quien($('#plQ').value), parte = $('#plP').value;
    const sel = j.dias.filter(d => document.querySelector(`[data-pld="${d.fecha}"]`).getAttribute('aria-pressed') === 'true');
    $('#plV').innerHTML = sel.map(d => { const s = sesionPlani(d, parte, Q); if (!s) return `<p class="small muted">${fmtLong(parseKey(d.fecha))}: no tiene parte ${esc(parte)}</p>`;
      const ya = byId('sesion', s.id);
      return `<details class="card list" style="margin-top:8px"><summary class="small"><b>${fmtLong(parseKey(d.fecha))}</b> · ${esc(s.titulo)} · ${ecoTxt(ecoDe(s))}${s.duracion ? ` · ${s.duracion} min` : ''}${ya ? ' · <span class="warn">se actualiza</span>' : ''}</summary>
        ${s.bloques.map(b => `<p class="small" style="margin:8px 0 4px"><b>${esc(b.nombre)}</b>${b.tiempo ? ' · ' + b.tiempo : ''}</p>${b.items.map(it => txtHTML(it.texto, 'natacion')).join('<div style="height:6px"></div>')}`).join('')}</details>`; }).join('');
  };
  document.querySelectorAll('[data-pld]').forEach(b => b.onclick = () => { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); vista(); });
  $('#plQ').onchange = () => { if (prefs[$('#plQ').value]) $('#plP').value = prefs[$('#plQ').value]; vista(); };
  $('#plP').onchange = vista; vista();
}
/* ---------- Train2Go → ABS ----------
   Recibe lo que saca docs/t2g-extract.js de Train2Go (actividades con su % hecho y comentarios de los últimos días)
   y lo guarda en ABS: sesiones «t2g-a<id>», deportistas «t2g-d<id>», mensajes «t2g-c<id>» y el % hecho en el registro.
   Lo que ya estaba no se duplica. Lo lanza la tarea programada desde el Chrome del entrenador. */
// Sesión de ABS a partir de una actividad de Train2Go: las de fuerza con sus bloques y ejercicios; el resto, con su texto
const hashTxt = t => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return String(h); };
const t2gBruta = s => (s.bloques || []).length === 1 && s.bloques[0].nombre === 'Sesión' && (s.bloques[0].items || []).length === 1 && !!s.bloques[0].items[0].texto;
function t2gSesion(a, depId, fecha, dSp) {
  const tit = a.tit || dSp[a.sp] || 'Sesión', m = String(a.med || '').match(/(?:(\d+)\s*h)?\s*(?:(\d+)\s*(?:min|'))?/i);
  const dur = m && (m[1] || m[2]) ? (+m[1] || 0) * 60 + (+m[2] || 0) : '';
  const s = { id: 't2g-a' + a.id, dep: depId, fecha, titulo: tit, deporte: DEP[a.sp] ? a.sp : 'otro', duracion: dur ? String(dur) : '', origen: 'Train2Go' };
  if (Array.isArray(a.blq) && a.blq.some(b => (b.items || []).length)) {
    s.deporte = 'fuerza'; s.notas = String(a.desc || '').trim();
    s.bloques = a.blq.filter(b => (b.items || []).length).map((b, bi) => ({ id: s.id + '-b' + bi, nombre: b.n || 'Bloque ' + (bi + 1), series: +b.r || 1,
      items: b.items.map((x, ii) => ({ id: s.id + '-' + bi + '-' + ii, nombre: x.n || 'Ejercicio', reps: String(x.reps ?? ''), ...(x.rir !== null && x.rir !== undefined && x.rir !== '' ? { rpe: 'RIR ' + x.rir } : {}),
        ...(x.rest ? { desc: x.rest } : {}), ...(x.w ? { carga: x.w + ' kg' } : {}), ...(x.nota ? { notas: x.nota } : {}), ...(x.yt ? { video: 'https://www.youtube.com/watch?v=' + x.yt } : {}) })) }));
  } else s.bloques = [{ nombre: 'Sesión', items: [{ nombre: tit, texto: [a.med, a.desc].filter(Boolean).join('\n') }] }];
  return s;
}
function t2gSync(p) {
  if (S.auth?.modo !== 'coach') return { error: 'entra como entrenador' };
  if (typeof p === 'string') p = JSON.parse(p);
  if (p.error) return { error: p.error };
  const docs = [], cuenta = { deportistas: 0, sesiones: 0, hechas: 0, comentarios: 0 };
  const dSp = { natacion: 'Natación', carrera: 'Carrera', fuerza: 'Gimnasio', ciclismo: 'Ciclismo', otro: 'Sesión' };
  (p.pupils || []).forEach(u => {
    const depId = 't2g-d' + u.id; let d = byId('deportista', depId);
    if (!d) { d = { id: depId, nombre: u.n || 'Deportista Train2Go', pin: '', deportes: [], grupos: [], notas: 'Viene de Train2Go.' }; docs.push({ tipo: 'deportista', doc: d }); D.deportista.push(d); cuenta.deportistas++; }
    (u.days || []).forEach(day => {
      const ids = [];
      (day.acts || []).forEach(a => {
        const sid = 't2g-a' + a.id; let s = byId('sesion', sid);
        const nueva = t2gSesion(a, depId, day.f, dSp), h = hashTxt(JSON.stringify([a.tit, a.med, a.desc, a.blq || null]));
        if (!s) {
          s = { ...nueva, t2gh: h };
          docs.push({ tipo: 'sesion', doc: s }); D.sesion.push(s); cuenta.sesiones++;
        } else if (s.origen === 'Train2Go' && s.t2gh !== h && (s.t2gh || t2gBruta(s))) {
          // Cambió en Train2Go (o estaba guardada como texto sin estructura): se actualiza con lo de Train2Go
          Object.assign(s, { ...nueva, fecha: s.fecha, t2gh: h }); docs.push({ tipo: 'sesion', doc: s }); cuenta.sesiones++;
        }
        ids.push(sid);
        const r0 = byId('registro', sid);
        if (a.pct > 0 && (!r0 || r0.t2g !== a.pct)) {
          const r = { ...(r0 || { id: sid, ses: sid, dep: depId, fecha: s.fecha, sets: {}, coment: {} }), t2g: a.pct, hecho: { ...(r0?.hecho || {}) } };
          (s.bloques || []).forEach((b, bi) => (b.items || []).forEach((it, ii) => { r.hecho[`${bi}|${ii}`] = true; }));
          docs.push({ tipo: 'registro', doc: r }); cuenta.hechas++;
        }
      });
      (day.com || []).forEach(c => {
        const id = 't2g-c' + c.id; if (byId('mensaje', id)) return;
        let ses = ids[0] || D.sesion.find(s => s.dep === depId && s.fecha === day.f)?.id;
        if (!ses) { const s = { id: `t2g-dia-${u.id}-${day.f}`, dep: depId, fecha: day.f, titulo: 'Comentarios del día', deporte: 'otro', origen: 'Train2Go', bloques: [] }; if (!byId('sesion', s.id)) { docs.push({ tipo: 'sesion', doc: s }); D.sesion.push(s); } ses = s.id; }
        const de = norm(c.a || '') === norm(d.nombre) || norm(c.a || '') === norm(u.n || '') ? 'dep' : 'coach';
        const f = new Date(String(c.t).replace(' ', 'T'));
        const m = { id, ses, dep: depId, de, txt: c.x, fecha: isNaN(f) ? new Date().toISOString() : f.toISOString(), origen: 'Train2Go', quien: de === 'dep' ? d.nombre : '' };
        docs.push({ tipo: 'mensaje', doc: m }); D.mensaje.push(m); if (de === 'dep') cuenta.comentarios++; else marcarVisto([id]);
      });
    });
  });
  if (docs.length) { guardar(docs); try { renderCoach(); } catch (e) {} }
  LS.set('abs2-t2g', { at: p.at || new Date().toISOString(), ...cuenta });
  return cuenta;
}
const t2gUltima = () => { const u = LS.get('abs2-t2g', null); return u ? `Última vez: ${new Date(u.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${u.comentarios} comentarios nuevos · ${u.hechas} sesiones hechas` : 'Aún no se ha traído nada de Train2Go'; };
// Abre Train2Go en otra pestaña; allí se ejecuta t2g-extract.js, que devuelve los datos a esta pestaña (postMessage)
function abrirT2G() { const w = window.open('https://app.train2go.com/trainer/index', 'abs-t2g'); toast(w ? 'Abierto Train2Go: esperando sus datos…' : 'El navegador ha bloqueado la ventana de Train2Go'); return !!w; }
addEventListener('message', e => {
  if (e.origin !== 'https://app.train2go.com' || e.data?.tipo !== 'abs-t2g') return;
  let r; try { r = t2gSync(e.data.data); } catch (x) { r = { error: x.message }; }
  window.__t2gRes = r;
  toast(r.error ? 'Train2Go: ' + r.error : `Train2Go: ${r.comentarios} comentarios nuevos · ${r.hechas} sesiones hechas · ${r.sesiones} sesiones nuevas`, 6000);
  try { e.source.postMessage({ tipo: 'abs-t2g-ok', r }, e.origin); } catch (x) {}
});
function asignarPlan() {
  if (!D.plan.length) return toast('Todavía no hay planes. Créalos en la pestaña Planes.');
  abrirEd('Asignar plan', `<div class="card list">
    <label class="l">Plan<select class="f" id="apl">${D.plan.map(p => `<option value="${p.id}">${esc(p.nombre)} · ${p.semanas} sem.</option>`).join('')}</select></label>
    <label class="l">Empieza el lunes<input class="f" type="date" id="afe" value="${key(monday(addDays(new Date(), 7)))}"></label>
    <div class="l">¿Desde qué semana del plan?<div class="chips"><button type="button" class="chip" data-am="ini" aria-pressed="true">Desde la semana 1</button><button type="button" class="chip" data-am="sem" aria-pressed="false">Desde otra semana</button><button type="button" class="chip" data-am="exa" aria-pressed="false">Ajustar a la fecha del examen</button></div></div>
    <label class="l hidden" id="wSem">Empieza en la semana del plan<select class="f" id="asem"></select></label>
    <label class="l hidden" id="wExa">Fecha del examen<input class="f" type="date" id="aex"></label>
    <p class="small" id="ares"></p>
    ${chipsDestinos('data-ad', S.ui.dep)}
    <p class="small muted">Se crean las sesiones en el calendario de cada grupo o deportista elegido (en un grupo, una sola vez para todos). Si el aspirante tiene menos semanas que el plan, se usan las últimas semanas del plan, para que la puesta a punto caiga justo antes del examen.</p></div>`,
    () => {
      const r = calc(); if (!r) return false;
      const sel = [...document.querySelectorAll('[data-ad][aria-pressed="true"]')].map(b => b.dataset.ad);
      if (!sel.length) return toast('Elige al menos un grupo o deportista'), false;
      const docs = [];
      sel.forEach(k => (r.p.sesiones || []).filter(s => s.semana >= r.desde).forEach(s => {
        const f = addDays(r.ini, (s.semana - r.desde) * 7 + (s.dia - 1));
        if (r.hasta && key(f) > r.hasta) return;
        const n = clone(s); delete n.semana; delete n.dia;
        Object.assign(n, { id: uid(), ...quien(k).asig, fecha: key(f), plan: { id: r.p.id, semana: s.semana, dia: s.dia } });
        docs.push({ tipo: 'sesion', doc: n });
      }));
      if (!docs.length) return toast('No queda ninguna sesión con esas fechas'), false;
      guardar(docs); S.ui.semana = key(r.ini); renderCoach(); toast(`${docs.length} sesiones creadas`);
    }, 'Asignar');
  let modo = 'ini';
  const calc = () => {
    const p = byId('plan', $('#apl').value), ini = monday(parseKey($('#afe').value || key(new Date())));
    let desde = 1, hasta = null, txt = '';
    if (modo === 'sem') desde = +$('#asem').value || 1;
    if (modo === 'exa') {
      if (!$('#aex').value) { $('#ares').textContent = 'Elige la fecha del examen.'; return null; }
      const ex = parseKey($('#aex').value); hasta = key(addDays(ex, -1));
      const sem = Math.floor((monday(ex) - ini) / (7 * 864e5)) + 1;
      if (sem < 1) { $('#ares').textContent = 'El examen es antes del inicio.'; return null; }
      desde = Math.max(1, p.semanas - sem + 1);
      txt = sem >= p.semanas ? `Hay ${sem} semanas hasta el examen: se asigna el plan entero.` : `Hay ${sem} semanas hasta el examen: se asignan las semanas ${desde} a ${p.semanas} del plan.`;
    } else txt = `Se asignan las semanas ${desde} a ${p.semanas} del plan (${p.semanas - desde + 1} semanas).`;
    $('#ares').textContent = txt;
    return { p, ini, desde, hasta };
  };
  const llenar = () => { const p = byId('plan', $('#apl').value); $('#asem').innerHTML = Array.from({ length: p.semanas }, (_, i) => `<option value="${i + 1}">Semana ${i + 1}</option>`).join(''); calc(); };
  document.querySelectorAll('[data-am]').forEach(b => b.onclick = () => { modo = b.dataset.am; document.querySelectorAll('[data-am]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#wSem').classList.toggle('hidden', modo !== 'sem'); $('#wExa').classList.toggle('hidden', modo !== 'exa'); calc(); });
  ['#apl'].forEach(s => $(s).onchange = llenar); ['#afe', '#asem', '#aex'].forEach(s => $(s).onchange = calc);
  llenar();
  document.querySelectorAll('[data-ad]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
}
function copiarSemana(lun, Q) {
  const fin = key(addDays(lun, 6)), ses = D.sesion.filter(s => Q.filtro(s) && s.fecha >= key(lun) && s.fecha <= fin);
  if (!ses.length) return toast('Esta semana no tiene sesiones');
  abrirEd('Copiar semana', `<div class="card list"><p class="muted">${ses.length} sesiones de ${esc(Q.nombre)} (${fmtD(lun)} – ${fmtD(addDays(lun, 6))})</p>
    <label class="l">A la semana que empieza el lunes<input class="f" type="date" id="cfe" value="${key(lun)}"></label>
    ${chipsDestinos('data-cd', '')}</div>`,
    () => {
      const dest = monday(parseKey($('#cfe').value)), off = Math.round((dest - lun) / 864e5);
      const sel = [...document.querySelectorAll('[data-cd][aria-pressed="true"]')].map(b => b.dataset.cd);
      if (!sel.length) return toast('Elige al menos un grupo o deportista'), false;
      const docs = [];
      sel.forEach(k => ses.forEach(s => { const n = clone(s); delete n.dep; delete n.grupo; Object.assign(n, { id: uid(), ...quien(k).asig, fecha: key(addDays(parseKey(s.fecha), off)) }); docs.push({ tipo: 'sesion', doc: n }); }));
      guardar(docs); renderCoach(); toast(`${docs.length} sesiones copiadas`);
    }, 'Copiar');
  document.querySelectorAll('[data-cd]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
}

/* ---------- Editor de sesión (sirve para calendario y planes) ---------- */
function editSesion(s, nueva, enPlan) {
  s = clone(s); s.bloques = s.bloques || [];
  const dep = enPlan ? null : s.grupo ? byId('grupo', s.grupo) : byId('deportista', s.dep);
  const r3s = () => conEcos(s.deporte) ? ritmoR3(enPlan ? null : s, s.deporte) : 0;
  const pintar = () => {
    const c = DEP[s.deporte]?.c;
    $('#edBody').innerHTML = `
      ${conEcos(s.deporte) ? `<div class="ecobar" id="ecoTot"></div>` : ''}
      <div class="card list">
        ${enPlan ? `<p class="muted small">Plan: ${esc(enPlan.nombre)} · Semana ${s.semana} · ${DIAS[s.dia - 1]}</p>` : `<p class="muted small">${s.grupo ? 'Grupo ' : ''}${esc(dep?.nombre || '')} · ${fmtLong(parseKey(s.fecha))}</p>`}
        <div class="grid2"><label class="l">Título<input class="f" data-k="titulo" value="${esc(s.titulo)}" placeholder="p. ej. Fuerza · Día 1"></label>
        <label class="l">Deporte<select class="f" data-k="deporte">${Object.entries(DEP).map(([k, v]) => `<option value="${k}" ${k === s.deporte ? 'selected' : ''}>${v.n}</option>`).join('')}</select></label>
        ${enPlan ? `<label class="l">Semana<input class="f" type="number" min="1" max="${enPlan.semanas}" data-k="semana" value="${s.semana}"></label><label class="l">Día<select class="f" data-k="dia">${DIAS.map((d, i) => `<option value="${i + 1}" ${i + 1 == s.dia ? 'selected' : ''}>${d}</option>`).join('')}</select></label>` : `<label class="l">Fecha<input class="f" type="date" data-k="fecha" value="${s.fecha}"></label>`}
        <label class="l">Duración prevista (min)<input class="f" type="number" min="0" data-k="duracion" value="${esc(s.duracion)}"></label>
        <label class="l">RPE objetivo<input class="f" data-k="rpeObj" value="${esc(s.rpeObj || '')}" placeholder="p. ej. 6–7"></label>
        <label class="l">Subtítulo<input class="f" data-k="subtitulo" value="${esc(s.subtitulo || '')}" placeholder="p. ej. Semana 1 · Base"></label></div>
        <label class="l">Notas para el deportista<textarea class="f" data-k="notas">${esc(s.notas || '')}</textarea></label>
      </div>
      ${s.bloques.map((b, bi) => `<div class="eblock" style="--c:${c}">
        <div class="row"><input class="f grow" data-b="${bi}" data-bk="nombre" value="${esc(b.nombre)}" placeholder="Nombre del bloque" style="font-weight:700">
        ${s.deporte === 'fuerza' ? `<label class="l" style="width:90px">${b.circuito ? 'Vueltas' : 'Series'}<input class="f" type="number" min="1" data-b="${bi}" data-bk="series" value="${esc(b.series || '')}"></label>` : ''}
        <label class="l" style="width:80px">Tiempo<input class="f" data-b="${bi}" data-bk="tiempo" value="${esc(b.tiempo || '')}" placeholder="10'"></label>
        <span class="chip">${(b.items || []).length} ${(b.items || []).length === 1 ? 'ejercicio' : 'ejercicios'}</span>${conEcos(s.deporte) ? `<span class="small mono btot" data-btot="${bi}"></span>` : ''}<button class="icon" data-mb="${bi}|-1" aria-label="Subir bloque">↑</button><button class="icon" data-mb="${bi}|1" aria-label="Bajar bloque">↓</button><button class="icon" data-db="${bi}" aria-label="Borrar bloque">✕</button></div>
        ${s.deporte === 'fuerza' ? `<div class="row circed"><label class="chk2"><input type="checkbox" data-b="${bi}" data-bk="circuito" ${b.circuito ? 'checked' : ''}> Circuito / biserie: los ejercicios se hacen seguidos</label>${b.circuito ? `<label class="l" style="width:170px">Descanso al acabar la vuelta<input class="f" data-b="${bi}" data-bk="descV" value="${esc(b.descV || '')}" placeholder="p. ej. 90 s"></label>` : ''}</div>` : ''}
        ${(b.items || []).map((it, ii) => itemEd(s.deporte, bi, ii, it, r3s())).join('')}
        <div class="row"><button class="btn sm" data-ai="${bi}">+ Desde la biblioteca</button><button class="btn sm ghost" data-ab="${bi}">+ Línea libre</button></div>
      </div>`).join('')}
      <div class="row"><button class="btn" id="nb">+ Añadir bloque</button>${s.deporte === 'fuerza' ? '<button class="btn ghost" id="nbF">+ Estructura de fuerza (warm up, activación, saltos y pliometría, fuerza 1, fuerza 2, accesorios)</button>' : ''}</div>
      <div class="row"><button class="btn sm" id="favB">★ Guardar como favorita</button>${nueva ? '' : `<button class="btn sm" id="dup">Duplicar</button><button class="btn sm danger" id="dels">Borrar sesión</button>`}</div>
      ${nueva || enPlan ? '' : resultados(s)}`;
    enlazar();
  };
  const leer = () => {
    document.querySelectorAll('#edBody [data-k]').forEach(i => { s[i.dataset.k] = ['semana', 'dia'].includes(i.dataset.k) ? +i.value : i.value; });
    document.querySelectorAll('#edBody [data-bk]').forEach(i => { s.bloques[+i.dataset.b][i.dataset.bk] = i.type === 'checkbox' ? i.checked : i.value; });
    document.querySelectorAll('#edBody [data-ik]').forEach(i => { const [bi, ii] = i.dataset.i.split('|').map(Number); s.bloques[bi].items[ii][i.dataset.ik] = i.value; });
    document.querySelectorAll('#edBody [data-fr]').forEach(i => { const [bi, ii, fi] = i.dataset.fr.split('|').map(Number), f = s.bloques[bi].items[ii].filas[fi]; const v = i.value; f[i.dataset.fk] = ['rep', 'm1', 'm2'].includes(i.dataset.fk) ? (v === '' ? '' : +v.replace(',', '.') || v) : v; if (i.dataset.fk === 'z1' && i.dataset.z !== v) delete f.sup; });
  };
  // Totales en vivo (por ítem, por bloque y de la sesión) sin repintar el formulario
  const totales = () => {
    if (!conEcos(s.deporte)) return;
    const d = s.deporte, r = r3s(), tx = c => `${c.metros ? fmtDist(c.metros) + ' · ' : ''}${fmtMin(c.min)} · <b>${c.ecos} ECOs</b>`;
    let T = { metros: 0, min: 0, ecos: 0 };
    s.bloques.forEach((b, bi) => {
      let B = { metros: 0, min: 0, ecos: 0 };
      (b.items || []).forEach((it, ii) => {
        let I = { metros: 0, min: 0, ecos: 0 };
        (it.filas || []).forEach((f, fi) => { if (!+f.m1) return; const c = calcFila(f, d, r); I.metros += c.metros; I.min += c.min; I.ecos += c.ecos; const e = document.querySelector(`[data-fe="${bi}|${ii}|${fi}"]`); if (e) e.textContent = Math.round(c.ecos); });
        const e = document.querySelector(`[data-ftot="${bi}|${ii}"]`); if (e) e.innerHTML = I.min ? tx({ ...I, ecos: Math.round(I.ecos) }) : '';
        ['metros', 'min', 'ecos'].forEach(k => B[k] += I[k]);
      });
      const e = document.querySelector(`[data-btot="${bi}"]`); if (e) e.innerHTML = B.min ? tx({ ...B, ecos: Math.round(B.ecos) }) : '';
      ['metros', 'min', 'ecos'].forEach(k => T[k] += B[k]);
    });
    const e = $('#ecoTot'); if (e) e.innerHTML = T.min ? `<span>Total</span><b>${T.metros ? fmtDist(T.metros) : '—'}</b><b>${fmtMin(T.min)}</b><b class="big">${Math.round(T.ecos)} ECOs</b><small>Ritmo R3: ${fmtMin(r / 60)}${ECO_DEP[d].u}</small>` : `<span>Escribe el entreno como en Train2Go y pulsa «Rellenar filas desde el texto», o añade filas: se calculan distancia, tiempo y ECOs.</span>`;
  };
  const enlazar = () => {
    const B = $('#edBody');
    B.querySelector('[data-k="deporte"]').onchange = () => { leer(); pintar(); };
    totales();
    B.oninput = e => { if (e.target.dataset.fr) { leer(); totales(); } };
    B.onchange = e => { if (e.target.dataset.fr && e.target.tagName === 'SELECT') { e.target.dataset.z = e.target.value; leer(); totales(); } };
    B.querySelectorAll('[data-fa]').forEach(x => x.onclick = () => { leer(); const [bi, ii] = x.dataset.fa.split('|').map(Number), it = s.bloques[bi].items[ii], u = it.filas?.at(-1); (it.filas = it.filas || []).push(u ? { ...u, sup: undefined } : { rep: 1, m1: '', u1: s.deporte === 'carrera' ? 'min' : 'm', z1: 'r1', m2: '', u2: 'seg', z2: 'r0' }); pintar(); });
    B.querySelectorAll('[data-fd]').forEach(x => x.onclick = () => { leer(); const [bi, ii, fi] = x.dataset.fd.split('|').map(Number); s.bloques[bi].items[ii].filas.splice(fi, 1); pintar(); });
    B.querySelectorAll('[data-ft]').forEach(x => x.onclick = () => {
      leer(); const [bi, ii] = x.dataset.ft.split('|').map(Number), it = s.bloques[bi].items[ii];
      const fs = leerT2G(it.texto || '', s.deporte, r3s());
      if (!fs.length) return toast('No he sabido leer ninguna fila: añádelas con «+ Fila»', 3500);
      if (it.filas?.length && !confirm('¿Cambiar las filas actuales por las que salen del texto?')) return;
      it.filas = fs; pintar(); toast(`${fs.length} filas. Revisa las marcadas en amarillo`);
    });
    $('#nb').onclick = () => { leer(); s.bloques.push({ id: uid(), nombre: '', series: s.deporte === 'fuerza' ? 3 : '', items: [] }); pintar(); };
    const nbF = $('#nbF'); if (nbF) nbF.onclick = () => { leer(); ['Warm up', 'Activación', 'Saltos, pliometría y fuerza explosiva', 'Fuerza 1 · dominante de cadera + empuje', 'Fuerza 2 · dominante de rodilla + tracción', 'Accesorios'].forEach((n, i) => s.bloques.push({ id: uid(), nombre: n, series: i < 2 ? 2 : 3, items: [] })); pintar(); };
    B.querySelectorAll('[data-db]').forEach(x => x.onclick = () => { leer(); s.bloques.splice(+x.dataset.db, 1); pintar(); });
    B.querySelectorAll('[data-mb]').forEach(x => x.onclick = () => { leer(); const [i, d] = x.dataset.mb.split('|').map(Number); const j = i + d; if (j < 0 || j >= s.bloques.length) return; [s.bloques[i], s.bloques[j]] = [s.bloques[j], s.bloques[i]]; pintar(); });
    B.querySelectorAll('[data-ab]').forEach(x => x.onclick = () => { leer(); s.bloques[+x.dataset.ab].items.push({ id: uid(), nombre: '' }); pintar(); });
    B.querySelectorAll('[data-ai]').forEach(x => x.onclick = () => { leer(); elegirEjercicio(s.deporte, ej => { s.bloques[+x.dataset.ai].items.push(itemDesde(ej)); pintar(); }); });
    B.querySelectorAll('[data-di]').forEach(x => x.onclick = () => { leer(); const [bi, ii] = x.dataset.di.split('|').map(Number); s.bloques[bi].items.splice(ii, 1); pintar(); });
    B.querySelectorAll('[data-mi]').forEach(x => x.onclick = () => { leer(); const [bi, ii, d] = x.dataset.mi.split('|').map(Number); const it = s.bloques[bi].items, j = ii + d; if (j < 0 || j >= it.length) return; [it[ii], it[j]] = [it[j], it[ii]]; pintar(); });
    // Nombre del ejercicio: al elegirlo de la biblioteca (o escribir uno que existe) se pone su vídeo; si es otro, se quita el que había
    B.querySelectorAll('[data-ik="nombre"]').forEach(el => {
      const [bi, ii] = el.dataset.i.split('|').map(Number), it = s.bloques[bi].items[ii], vi = B.querySelector(`[data-i="${el.dataset.i}"][data-ik="video"]`);
      const mini = () => { B.querySelector(`[data-edv="${el.dataset.i}"]`).innerHTML = vidEd({ nombre: el.value.trim(), ej: it.ej, video: vi.value }, s.deporte); };
      const poner = e => { ponerEj(it, e); vi.value = it.video || ''; mini(); };
      vi.addEventListener('input', mini);
      conSug(el, s.deporte, poner);
      el.addEventListener('change', () => {
        const v = el.value.trim(), antes = String(it.nombre || '').trim(); if (v === antes) return;
        const e = ejPorNombre(v), suyo = vi.value.trim() !== String(it.video || '').trim(); // enlace pegado a mano: se respeta
        if (e && !suyo) return poner(e);
        it.nombre = v; if (e) it.ej = e.id; else delete it.ej;
        if (!suyo && antes && vi.value) { vi.value = ''; delete it.video; toast(`«${v}» no está en la biblioteca: se ha quitado el vídeo anterior`, 3500); }
        mini();
      });
    });
    B.querySelectorAll('[data-bk="circuito"]').forEach(x => x.onchange = () => { leer(); pintar(); });
    $('#favB').onclick = () => {
      leer(); const nombre = prompt('Nombre de la sesión favorita', s.titulo || DEP[s.deporte]?.n || 'Sesión'); if (!nombre) return;
      const c = clone(s); ['id', 'fecha', 'dep', 'grupo', 'plan', 'semana', 'dia', 'eco'].forEach(k => delete c[k]);
      guardar([{ tipo: 'favorita', doc: { id: uid(), nombre: nombre.trim(), ses: c } }]); toast('Guardada en favoritas (Planes → Sesiones favoritas)');
    };
    const dup = $('#dup'); if (dup) dup.onclick = () => { leer(); const n = clone(s); n.id = uid(); n.titulo = (n.titulo || '') + ' (copia)'; cerrarEd(); editSesion(n, true, enPlan); };
    const dels = $('#dels'); if (dels) dels.onclick = () => {
      if (!confirm('¿Borrar esta sesión?')) return;
      if (enPlan) { enPlan.sesiones = enPlan.sesiones.filter(x => x.id !== s.id); guardar([{ tipo: 'plan', doc: enPlan }]); }
      else borrar([{ tipo: 'sesion', id: s.id }, ...D.registro.filter(r => r.ses === s.id).map(r => ({ tipo: 'registro', id: r.id }))]);
      cerrarEd(); renderCoach();
    };
  };
  abrirEd(nueva ? 'Nueva sesión' : (s.titulo || 'Sesión'), '', () => {
    leer();
    s.bloques.forEach(b => b.items = (b.items || []).filter(it => it.nombre || it.texto || it.filas?.length));
    s.bloques.forEach(b => b.items.forEach(it => { if (it.filas) it.filas = it.filas.filter(f => +f.m1); if (it.filas && !it.filas.length) delete it.filas; }));
    const c = calcSesion(enPlan ? { ...s, dep: null, grupo: null } : s);
    if (c) { s.eco = { ecos: c.ecos, metros: Math.round(c.metros), min: Math.round(c.min) }; if (!s.duracion) s.duracion = Math.round(c.min); } else delete s.eco;
    if (enPlan) { const i = enPlan.sesiones.findIndex(x => x.id === s.id); if (i >= 0) enPlan.sesiones[i] = s; else enPlan.sesiones.push(s); guardar([{ tipo: 'plan', doc: enPlan }]); }
    else guardar([{ tipo: 'sesion', doc: s }]);
    renderCoach();
  });
  pintar();
}
// Vista del entrenador de una sesión ya programada: el plan tal cual lo ve el deportista, con lo que ha hecho
// cada persona (kilos por serie, series hechas, comentarios, RPE) y lo que ha llegado de Strava ese día.
/* ---------- Sesión de fuerza en columnas (entrenador) ----------
   Un bloque por columna con sus ejercicios; todo se cambia ahí mismo y se guarda solo, sin pasar por «Editar». */
/* Sesión como hoja (opción C, 17 dic 2026): línea de tiempo vertical; cada bloque es un punto con su nombre y series,
   y debajo cada ejercicio en una línea «series×reps  ejercicio  RPE · descanso». Tocar una línea la edita ahí mismo. */
const rpePill = v => { if (!v) return ''; const t = String(v).trim(), n0 = parseFloat(t.replace(/^\D+/, '')), n = /^RIR/i.test(t) ? 10 - n0 : n0; return ` <span class="rpe" data-n="${isNaN(n) ? '' : n >= 8 ? 'alto' : n >= 6 ? 'medio' : 'bajo'}">${/^\d/.test(t) ? 'RPE ' : ''}${esc(t)}</span>`; };
// Lo mismo para el deportista (carrera, Hyrox, ergos…): cada línea con su check y, al tocar 💬, su comentario
function hojaDep(s, r) {
  const c = DEP[s.deporte]?.c || 'var(--accent)';
  return `<div class="card hoja" style="--c:${c}">${(s.bloques || []).map((b, bi) => [b, bi]).filter(([b]) => (b.items || []).length).map(([b, bi]) => {
    const nS = +b.series || 0;
    return `<div class="hst"><h3>${esc(b.nombre || 'Bloque ' + (bi + 1))}${nS ? `<em>${nS} ${b.circuito ? (nS === 1 ? 'vuelta' : 'vueltas') : (nS === 1 ? 'serie' : 'series')}${b.circuito ? ' · seguidos' : ''}</em>` : ''}</h3>
      ${b.items.map((it, ii) => {
        const n = nSeries(b, it), q = it.reps ? (b.circuito ? esc(it.reps) : n + '×' + esc(it.reps)) : (it.dist ? esc(it.dist) + ' m' : n > 1 ? n + '×' : '');
        const x = [it.carga, it.desc && 'desc. ' + it.desc].filter(Boolean).map(esc).join(' · '), k = `${s.id}|${bi}|${ii}`, com = r.coment?.[`${bi}|${ii}`] || '', ab = S.ui.hCom?.has(k);
        const vurl = vidDe(it), v = vidId(vurl), tx = it.texto && !it.nombre ? String(it.texto) : '';
        return `<div class="hln dep ${r.hecho?.[`${bi}|${ii}`] ? 'hecha' : ''}"><span class="q">${q}</span><span class="t">${tx ? `<span style="white-space:pre-wrap">${esc(tx)}</span>` : esc(it.nombre || '')}${rpePill(it.rpe)}${x ? `<span class="hx"> · ${x}</span>` : ''}${it.notas ? `<small>${esc(it.notas)}</small>` : ''}${v ? `<button type="button" class="lnk hvid" ${tramo(vurl)} data-n="${esc(it.nombre || '')}">▶ Ver vídeo</button>` : it.nombre && s.deporte !== 'carrera' ? `<a class="lnk hvid" href="${ytBusca(it.nombre)}" target="_blank" rel="noopener">▶ Buscar vídeo</a>` : ''}${ab ? `<textarea class="com" data-com="${k}" rows="2" placeholder="Comentario para el entrenador">${esc(com)}</textarea>` : com ? `<small class="cm">💬 ${esc(com)}</small>` : ''}</span>
          <button type="button" class="hcm" data-hx="hCom|${k}" aria-label="Comentar">💬</button><button type="button" class="chk" data-hecho="${k}" aria-pressed="${!!r.hecho?.[`${bi}|${ii}`]}" aria-label="Marcar hecho">${CHECK}</button></div>`;
      }).join('')}</div>`;
  }).join('')}</div>`;
}
function hojaSesion(s, r = {}, sel) {
  const c = DEP[s.deporte]?.c || 'var(--accent)';
  const bs = (s.bloques || []).map((b, bi) => [b, bi]).filter(([b]) => (b.items || []).length);
  if (!bs.length) return '<div class="card"><p class="muted" style="margin:0">Esta sesión no tiene ejercicios. Pulsa «Editar» para añadirlos.</p></div>';
  return `<div class="card hoja" style="--c:${c}">${bs.map(([b, bi]) => {
    const nS = +b.series || 0;
    return `<div class="hst"><h3>${esc(b.nombre || 'Bloque ' + (bi + 1))}${nS ? `<em>${nS} ${b.circuito ? (nS === 1 ? 'vuelta' : 'vueltas') : (nS === 1 ? 'serie' : 'series')}${b.circuito ? ' · seguidos' : ''}${b.descV ? ' · desc. ' + esc(b.descV) + ' al acabar' : ''}</em>` : ''}</h3>
      ${b.items.map((it, ii) => {
        const n = nSeries(b, it), q = it.reps ? (b.circuito ? esc(it.reps) : n + '×' + esc(it.reps)) : (it.dist ? esc(it.dist) + ' m' : n > 1 ? n + '×' : '');
        const x = [it.carga, it.desc && 'desc. ' + it.desc].filter(Boolean).map(esc).join(' · ');
        const kg = Object.entries(r.sets || {}).filter(([k, v]) => k.startsWith(bi + '|' + ii + '|') && v.kg).map(([, v]) => +String(v.kg).replace(',', '.')).filter(v => !isNaN(v));
        const hechas = Object.entries(r.sets || {}).filter(([k, v]) => k.startsWith(bi + '|' + ii + '|') && v.ok).length, com = r.coment?.[bi + '|' + ii];
        const tx = it.texto && !it.nombre ? String(it.texto) : '', vurl = vidDe(it), v = vidId(vurl);
        return `<div class="hln" data-ed="${s.id}|${bi}|${ii}" role="button" tabindex="0" title="Toca para editar"><span class="q">${q}</span><span class="t">${tx ? `<span style="white-space:pre-wrap">${esc(tx)}</span>` : esc(it.nombre || '')}${rpePill(it.rpe)}${x ? `<span class="hx"> · ${x}</span>` : ''}${it.notas ? `<small>${esc(it.notas)}</small>` : ''}${hechas || kg.length ? `<small class="ok">✓ ${hechas ? hechas + ' de ' + n : ''}${kg.length ? (hechas ? ' · ' : '') + 'hasta ' + Math.max(...kg) + ' kg' : ''}</small>` : ''}${com ? `<small class="cm">💬 ${esc(com)}</small>` : ''}${v ? `<button type="button" class="lnk hvid" ${tramo(vurl)} data-n="${esc(it.nombre || '')}">▶ Ver vídeo</button>` : ''}${sel ? videosCoachHTML(s, bi, ii, sel.id) : ''}</span></div>`;
      }).join('')}</div>`;
  }).join('')}<p class="small muted hpie">Toca un ejercicio para cambiarlo · «Editar» para añadir o quitar bloques</p></div>`;
}
function bloquesEdit(s, r, sel) {
  const c = DEP[s.deporte]?.c, inp = (attr, v, ph, cls = '') => `<input class="bin ${cls}" ${attr} value="${esc(v ?? '')}" placeholder="${ph}" autocomplete="off">`;
  const area = (attr, v, ph, cls = '') => `<textarea class="bin ${cls}" rows="1" ${attr} placeholder="${ph}">${esc(v ?? '')}</textarea>`;
  return `<div class="bcols">${(s.bloques || []).map((b, bi) => `<section class="bcol" style="--c:${c}">
    <div class="bch">${inp(`data-eb="${bi}|nombre"`, b.nombre, 'Bloque ' + (bi + 1), 'bn')}<label class="bser">${inp(`data-eb="${bi}|series" type="number" min="1" inputmode="numeric"`, b.series, '—')}<span>${b.circuito ? 'vueltas' : 'series'}</span></label><button type="button" class="bx" data-edelb="${bi}" aria-label="Quitar bloque">×</button></div>
    ${(b.items || []).some(it => !(it.texto !== undefined && !it.reps)) ? '<div class="bexf blab"><small>Reps</small><small>RPE/RIR</small><small>Desc.</small><small>Carga</small></div>' : ''}
    ${(b.items || []).map((it, ii) => {
      const v = vidId(it.video), k = `${bi}|${ii}`, kgs = Array.from({ length: nSeries(b, it) }, (_, j) => r.sets?.[`${k}|${j}`]?.kg).filter(x => x !== undefined && x !== ''), com = r.coment?.[k];
      return `<div class="bex">
        <div class="bexh">${v ? `<button type="button" class="bvid" ${tramo(it.video)} data-n="${esc(it.nombre || '')}" aria-label="Ver vídeo"><img src="https://i.ytimg.com/vi/${v}/mqdefault.jpg" alt="" loading="lazy"><span>${PLAY}</span></button>` : ''}${area(`data-ei="${k}|nombre"`, it.nombre, 'Ejercicio', 'bexn')}<button type="button" class="bx" data-edel="${k}" aria-label="Quitar ejercicio">×</button></div>
        ${it.texto !== undefined && !it.reps ? area(`data-ei="${k}|texto"`, it.texto, 'Tarea', 'btexto') : `<div class="bexf">${inp(`data-ei="${k}|reps" title="Reps"`, it.reps, '—')}${inp(`data-ei="${k}|rpe" title="RPE / RIR"`, it.rpe, '—')}${inp(`data-ei="${k}|desc" title="Descanso"`, it.desc, '—')}${inp(`data-ei="${k}|carga" title="Carga"`, it.carga, '—')}</div>`}
        ${area(`data-ei="${k}|notas"`, it.notas, 'Indicaciones', 'bnota')}
        ${kgs.length ? `<div class="bhizo">✓ ${esc(String(sel?.nombre || '').split(' ')[0])}: <b>${kgs.map(esc).join(' · ')} kg</b></div>` : ''}${com ? `<p class="bubble">${esc(com)}</p>` : ''}${sel ? videosCoachHTML(s, bi, ii, sel.id) : ''}
      </div>`;
    }).join('')}
    <button type="button" class="badd" data-eadd="${bi}">+ Ejercicio</button></section>`).join('')}
    <button type="button" class="badd baddb" data-eaddb="1">+ Bloque</button></div>`;
}
// Biblioteca de ejercicios: buscar por nombre y lista desplegable al escribir
const ejPorNombre = n => { const q = norm(String(n || '').trim()); return q ? D.ejercicio.find(e => norm(e.nombre || '') === q) : null; };
function ponerEj(it, e) { it.nombre = e.nombre; it.ej = e.id; if (vidId(e.video)) it.video = e.video; else delete it.video; }
let sugEl = null, sugI = -1, sugPick = null, sugDe = null, sugG = '';
function cerrarSug() { sugEl?.remove(); sugEl = null; sugI = -1; sugPick = null; sugDe = null; sugG = ''; }
// La lista va pegada al campo: debajo, o encima si el teclado del móvil no deja sitio
function colocarSug() {
  if (!sugEl || !sugDe) return;
  const r = sugDe.getBoundingClientRect(), vv = window.visualViewport, y0 = vv ? vv.offsetTop : 0, y1 = y0 + (vv ? vv.height : innerHeight);
  const ab = y1 - r.bottom - 10, ar = r.top - y0 - 10, sube = ab < 180 && ar > ab, w = Math.min(Math.max(r.width, 260), innerWidth - 16);
  Object.assign(sugEl.style, { left: Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px', width: w + 'px', maxHeight: Math.max(90, Math.min(330, sube ? ar : ab)) + 'px', top: sube ? 'auto' : r.bottom + 2 + 'px', bottom: sube ? innerHeight - r.top + 2 + 'px' : 'auto' });
}
document.addEventListener('scroll', e => { if (sugEl && !sugEl.contains(e.target)) colocarSug(); }, true);
window.visualViewport?.addEventListener('resize', colocarSug);
// Campo con el nombre de un ejercicio: al escribir sale la biblioteca; ratón, dedo o flechas + Intro para elegir
function conSug(el, dep, pick) {
  el.setAttribute('autocomplete', 'off');
  const abrir = () => sugerirEj(el, dep, e => { el.value = el.dataset.ini = e.nombre; cerrarSug(); pick(e); });
  el.dataset.ini = el.value; // mientras no se escriba, la lista enseña toda la biblioteca
  el.addEventListener('input', () => { if (el.value !== el.dataset.ini) el.dataset.ini = ''; abrir(); });
  el.addEventListener('focus', () => { if (!el.value.trim() && sugDe !== el) abrir(); });
  el.addEventListener('click', () => { if (sugDe !== el) { el.dataset.ini = el.value; abrir(); } });
  el.addEventListener('keydown', e => { if (sugNav(e)) e.stopImmediatePropagation(); }, true);
  el.addEventListener('blur', () => setTimeout(() => { if (sugDe === el && document.activeElement !== el) cerrarSug(); }, 150));
}
const miniVid = u => `<img src="https://i.ytimg.com/vi/${vidId(u)}/mqdefault.jpg" alt="" loading="lazy">`;
// Busca por palabras sueltas, sin tildes, plurales ni «de/con/en»; si ninguno las tiene todas, salen los más parecidos
const SUG_NO = new Set(['de', 'del', 'con', 'a', 'al', 'en', 'el', 'la', 'los', 'las', 'y', 'o', 'un', 'una']);
function buscarEj(txt, dep, g) {
  const q = norm(txt.trim()), ts = q.split(/[^a-z0-9ñ]+/).filter(Boolean), ut = ts.filter(w => !SUG_NO.has(w));
  const ws = (ut.length ? ut : ts).map(w => w.length > 4 ? w.replace(/([^aeiou])es$/, '$1').replace(/s$/, '') : w);
  const l = D.ejercicio.filter(e => deTipo(e, g)).map(e => { const n = norm(e.nombre || ''); return { e, k: ws.filter(w => n.includes(w)).length, ini: n.startsWith(q) }; });
  const todas = l.filter(x => x.k === ws.length), res = todas.length ? todas : l.filter(x => x.k >= ws.length / 2);
  if (!q) return res.map(x => x.e).sort((a, b) => (b.deporte === dep) - (a.deporte === dep) || ordenEj(a, b)).slice(0, 200);
  return res.sort((a, b) => b.k - a.k || (b.e.deporte === dep) - (a.e.deporte === dep) || b.ini - a.ini || a.e.nombre.localeCompare(b.e.nombre)).slice(0, g ? 40 : 12).map(x => x.e);
}
function sugerirEj(el, dep, pick) {
  const v = el.value.trim(), q = v && el.value === el.dataset.ini ? '' : v, gym = esGym(dep);
  if (q.length < 2 && !gym) return cerrarSug();
  const l = buscarEj(q, dep, sugG);
  if (!l.length && !(gym && (sugG || q.length > 2))) return cerrarSug();
  if (!sugEl) { sugEl = document.createElement('div'); sugEl.className = 'bsug'; (el.closest('dialog') || document.body).appendChild(sugEl); }
  sugDe = el; colocarSug();
  sugPick = i => pick(l[i]); sugI = -1;
  const px = sugEl.querySelector('.tipos')?.scrollLeft || 0;
  sugEl.innerHTML = (gym ? chipsTipo(sugG) : '') + (l.map((e, i) => `<button type="button" data-si="${i}">${vidId(e.video) ? miniVid(e.video) : '<i></i>'}<span>${esc(e.nombre)}</span>${e.cat ? `<small>${esc(e.cat)}</small>` : ''}</button>`).join('') || `<p>${sugG ? 'Nada parecido de este tipo. Prueba con «Todos»' : 'Nada parecido en la biblioteca: se guarda como lo escribas'}</p>`);
  sugEl.scrollTop = 0; if (px) sugEl.querySelector('.tipos').scrollLeft = px;
  sugEl.querySelectorAll('[data-tip]').forEach(b => b.onmousedown = ev => { ev.preventDefault(); sugG = b.dataset.tip; sugerirEj(el, dep, pick); });
  sugEl.querySelectorAll('[data-si]').forEach(b => b.onmousedown = ev => { ev.preventDefault(); sugPick?.(+b.dataset.si); });
}
function sugNav(e) {
  if (!sugEl) return false;
  const bs = [...sugEl.querySelectorAll('[data-si]')]; if (!bs.length && e.key !== 'Escape') return false;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sugI = (sugI + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs.forEach((b, i) => b.classList.toggle('on', i === sugI)); bs[sugI].scrollIntoView({ block: 'nearest' }); return true; }
  if (e.key === 'Enter' && sugI >= 0) { e.preventDefault(); sugPick?.(sugI); return true; }
  if (e.key === 'Escape') { e.preventDefault(); cerrarSug(); return true; }
  return false;
}
function enlazarBloquesEdit(s0, sel) {
  const body = $('#edBody'), ses = () => byId('sesion', s0.id) || s0;
  let t = null;
  // Al cerrar la sesión, el calendario se vuelve a pintar con los cambios
  const alCerrar = () => { const d = $('#ed'); if (d.dataset.bedit) return; d.dataset.bedit = '1'; d.addEventListener('close', () => { delete d.dataset.bedit; try { renderCoach(); } catch (e) {} }, { once: true }); };
  const grabar = (repinta) => { const s = ses(); alCerrar(); clearTimeout(t); t = setTimeout(() => { guardar([{ tipo: 'sesion', doc: s }]); toast('Guardado'); }, 300); if (repinta) verSesion(s, sel?.id); };
  // Nombre del ejercicio: lista de la biblioteca al escribir; al elegir (o escribir uno que existe) se pone su vídeo
  const elegir = (el, e) => { const [bi, ii] = el.dataset.ei.split('|'), it = ses().bloques[+bi]?.items?.[+ii]; if (!it) return; el.value = e.nombre; ponerEj(it, e); cerrarSug(); grabar(true); };
  body.querySelectorAll('textarea.bexn').forEach(el => {
    el.addEventListener('input', () => sugerirEj(el, ses().deporte, e => elegir(el, e)));
    el.addEventListener('keydown', e => { if (sugNav(e)) e.stopImmediatePropagation(); }, true);
    el.addEventListener('blur', () => setTimeout(cerrarSug, 150));
  });
  body.querySelectorAll('[data-eb],[data-ei]').forEach(el => el.onchange = () => {
    const s = ses(), v = el.value.trim();
    if (el.dataset.ei && el.dataset.ei.endsWith('|nombre')) { const [bi, ii] = el.dataset.ei.split('|'), it = s.bloques[+bi]?.items?.[+ii]; if (!it) return; if (it.nombre === v) return; it.nombre = v; const e = ejPorNombre(v); if (e) ponerEj(it, e); else { delete it.ej; delete it.video; } return grabar(true); }
    if (el.dataset.eb) { const [bi, f] = el.dataset.eb.split('|'), b = s.bloques[+bi]; if (!b) return; b[f] = f === 'series' ? (+v || '') : v; }
    else { const [bi, ii, f] = el.dataset.ei.split('|'), it = s.bloques[+bi]?.items?.[+ii]; if (!it) return; if (v) it[f] = v; else delete it[f]; }
    grabar(false);
  });
  body.querySelectorAll('textarea[data-ei]:not(.btexto)').forEach(el => el.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.blur(); } });
  body.querySelectorAll('[data-eadd]').forEach(b => b.onclick = () => { const s = ses(), bl = s.bloques[+b.dataset.eadd]; bl.items = bl.items || []; bl.items.push({ id: uid(), nombre: '' }); grabar(true); setTimeout(() => { const l = [...document.querySelectorAll(`[data-ei^="${b.dataset.eadd}|"][data-ei$="|nombre"]`)].pop(); l?.focus(); }, 50); });
  body.querySelectorAll('[data-eaddb]').forEach(b => b.onclick = () => { const s = ses(); s.bloques = s.bloques || []; s.bloques.push({ id: uid(), nombre: 'Bloque ' + (s.bloques.length + 1), series: 3, items: [{ id: uid(), nombre: '' }] }); grabar(true); });
  body.querySelectorAll('[data-edel]').forEach(b => b.onclick = () => { const [bi, ii] = b.dataset.edel.split('|').map(Number), s = ses(), it = s.bloques[bi].items[ii]; if (!confirm(`¿Quitar «${it.nombre || 'este ejercicio'}» de la sesión?`)) return; s.bloques[bi].items.splice(ii, 1); grabar(true); });
  body.querySelectorAll('[data-edelb]').forEach(b => b.onclick = () => { const bi = +b.dataset.edelb, s = ses(); if (!confirm(`¿Quitar el bloque «${s.bloques[bi].nombre || ''}» y sus ejercicios?`)) return; s.bloques.splice(bi, 1); grabar(true); });
}
function verSesion(s, quienId) {
  const gente = s.grupo ? miembros(byId('grupo', s.grupo)) : [byId('deportista', s.dep)].filter(Boolean);
  const regDep = d => d && (s.grupo ? D.registro.find(r => r.ses === s.id && r.dep === d.id) : byId('registro', s.id));
  const conAlgo = r => r && (r.rpe !== undefined && r.rpe !== '' || Object.values(r.sets || {}).some(v => v.ok || v.kg) || Object.values(r.hecho || {}).some(Boolean) || Object.values(r.coment || {}).some(Boolean) || r.nota);
  const sel = gente.find(d => d.id === quienId) || gente.find(d => conAlgo(regDep(d))) || gente[0];
  const r = regDep(sel) || {}, c = DEP[s.deporte]?.c, e = conEcos(s.deporte) && ecoDe(s);
  const acts = sel ? actividadesDe(sel.id, s.fecha) : [];
  const presc = (it, b) => [s.deporte === 'fuerza' && it.reps && 'Reps ' + it.reps, it.carga, it.rpe && (/^\d/.test(it.rpe) ? 'RPE ' + it.rpe : it.rpe), it.desc && 'Desc. ' + it.desc].filter(Boolean).join(' · ');
  // Todas las sesiones se editan ahí mismo (en columnas) salvo las de natación escritas como texto, que se ven como hoja
  const bloquesFuerza = !esNatDoc(s);
  const html = `
    <div class="card list"><p class="muted small" style="margin:0">${s.grupo ? 'Grupo ' + esc(byId('grupo', s.grupo)?.nombre || '') + ' · ' : ''}${fmtLong(parseKey(s.fecha))} · ${DEP[s.deporte]?.n || ''}${s.duracion ? ` · ${s.duracion} min` : ''}${e ? ' · ' + ecoTxt(e) : ''}</p>
      ${s.notas ? `<p class="small" style="margin:0;white-space:pre-wrap">${esc(s.notas)}</p>` : ''}
      ${gente.length > 1 ? `<div class="chips">${gente.map(d => `<button type="button" class="chip" data-vq="${d.id}" aria-pressed="${d === sel}">${conAlgo(regDep(d)) ? '<i style="--c:var(--ok)"></i>' : ''}${esc(d.nombre)}</button>`).join('')}</div>` : ''}
    </div>
    ${bloquesFuerza ? hojaSesion(s, r, sel) : ''}
    ${sel ? `<div class="vres card"><div class="row"><div class="avatar">${esc(ini(sel.nombre))}</div><b class="grow">${esc(sel.nombre)}</b>
      ${r.rpe !== undefined && r.rpe !== '' ? `<span class="kv"><small>RPE</small><b>${esc(r.rpe)}</b></span><span class="kv"><small>Min</small><b>${esc(r.minutos || '—')}</b></span><span class="kv"><small>Carga</small><b>${ua(r)} UA</b></span>` : '<small class="muted">Aún no ha registrado esta sesión</small>'}</div>
      ${r.nota ? `<p class="bubble">${esc(r.nota)}</p>` : ''}
      ${acts.map(actCard).join('')}${realizadoHTML(s, sel)}</div>
    <div class="card list"><h3>Conversación con ${esc(String(sel.nombre).split(' ')[0])}</h3>${hiloHTML(s, sel, regDep(sel), 'coach')}</div>` : ''}
    ${bloquesFuerza ? '' : esNatDoc(s) ? natDoc(s) : (s.bloques || []).map((b, bi) => `<section class="block" style="--c:${c}"><div class="bh"><i></i>${esc(b.nombre || 'Bloque ' + (bi + 1))}${b.series && s.deporte === 'fuerza' ? ` · ${b.series} ${b.circuito ? 'vueltas' : 'series'}` : ''}${b.tiempo ? `<em>${esc(b.tiempo)}</em>` : ''}</div>${b.circuito ? `<p class="circ">↻ Circuito${b.descV ? ` · descanso ${esc(b.descV)} al acabar cada vuelta` : ''}</p>` : ''}
      ${(b.items || []).map((it, ii) => {
        const v = vidId(it.video), com = r.coment?.[`${bi}|${ii}`], px = presc(it, b);
        let body = '';
        const tk = tareaDe(it, s.deporte);
        if (tk.resto.trim()) body += tk.html(tk.resto);
        else if (it.filas?.length) body += txtHTML(it.filas.map(f => txtFila(f, s.deporte)).join('\n'), s.deporte);
        if (s.deporte === 'fuerza') { const n = nSeries(b, it); body += `<table class="sets"><thead><tr><th>Serie</th><th>Reps</th><th>Kg</th><th class="c"></th></tr></thead><tbody>${Array.from({ length: n }, (_, k) => { const x = r.sets?.[`${bi}|${ii}|${k}`] || {}; return `<tr class="${x.ok ? 'done' : ''}"><td class="n">${k + 1}</td><td class="r">${esc(repsDe(it, k))}</td><td class="kg mono">${x.kg ? esc(x.kg) + ' kg' : '<span class="muted">—</span>'}</td><td class="c">${x.ok ? `<span class="chk" aria-pressed="true" aria-label="Hecha">${CHECK}</span>` : ''}</td></tr>`; }).join('')}</tbody></table>`; }
        if (com) body += `<p class="bubble">${esc(com)}</p>`;
        if (s.deporte === 'fuerza' && sel) body += videosCoachHTML(s, bi, ii, sel.id);
        const art = `<article class="ex" style="--c:${c}"><div class="exh"><div class="t"><h3>${tk.tit}</h3>${px ? `<span class="rx">${esc(px)}</span>` : ''}${it.notas ? `<span class="cue">${esc(it.notas)}</span>` : ''}</div>
          ${v ? `<button type="button" class="thumb" ${tramo(it.video)} data-n="${esc(it.nombre)}" aria-label="Ver vídeo"><img src="https://i.ytimg.com/vi/${v}/hqdefault.jpg" alt="" loading="lazy"><span>${PLAY}</span></button>` : ''}
          ${s.deporte !== 'fuerza' && r.hecho?.[`${bi}|${ii}`] ? `<span class="chk" aria-pressed="true" aria-label="Hecho">${CHECK}</span>` : ''}</div>${body}</article>`;
        if (s.deporte !== 'fuerza') return art;
        const n = nSeries(b, it), x = [n + (b.circuito ? (n === 1 ? ' vuelta' : ' vueltas') : ' × ' + (it.reps || '—')), it.carga, it.rpe && (/^\d/.test(it.rpe) ? 'RPE ' + it.rpe : it.rpe), it.desc && 'desc. ' + it.desc].filter(Boolean);
        return `<details class="exd"><summary><span class="exn">${esc(it.nombre || '')}</span><span class="exc">${x.map(esc).join(' · ')}</span>${com ? `<span class="exm on" aria-label="Tiene comentario">${ICO_H.nota}</span>` : ''}</summary>${art}</details>`;
      }).join('')}</section>`).join('')}`;
  abrirEd(s.titulo || DEP[s.deporte]?.n || 'Sesión', html, () => { setTimeout(() => editSesion(s), 0); }, 'Editar');
  if (bloquesFuerza) document.querySelectorAll('#edBody [data-ed]').forEach(x => x.onclick = e => e.target.closest('button') ? undefined : editarTarea(...x.dataset.ed.split('|'), n => verSesion(n, sel?.id)));
  document.querySelectorAll('[data-vq]').forEach(b => b.onclick = () => verSesion(s, b.dataset.vq));
  document.querySelectorAll('#edBody [data-vtec]').forEach(b => b.onclick = e => { e.preventDefault(); verVideoTec(b.dataset.vtec); });
  if (sel) marcarVisto(hilo(s, sel, regDep(sel)).map(m => m.k));
  document.querySelectorAll('#edBody [data-msgf]').forEach(f => f.onsubmit = e => { e.preventDefault(); const t = f.querySelector('textarea'), txt = t.value.trim(); if (!txt) return; enviarMensaje(s.id, sel.id, txt, 'coach'); verSesion(s, sel.id); toast('Enviado'); });
}
// Actividades que han llegado de Strava (o Garmin a través de Strava) para un deportista y un día
const actividadesDe = (dep, fecha) => (D.actividad || []).filter(a => a.dep === dep && a.fecha === fecha).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
const DEP_STRAVA = { Swim: 'natacion', Run: 'carrera', TrailRun: 'carrera', VirtualRun: 'carrera', Ride: 'ciclismo', VirtualRide: 'ciclismo', GravelRide: 'ciclismo', MountainBikeRide: 'ciclismo', WeightTraining: 'fuerza', Workout: 'otro', Walk: 'otro', Hike: 'otro' };
const actMini = a => { const dep = DEP_STRAVA[a.tipo] || 'otro'; return `<a class="actm" style="--c:${DEP[dep]?.c}" href="https://www.strava.com/activities/${encodeURIComponent(a.sid)}" target="_blank" rel="noopener"><span>${STRAVA_LOGO}</span><b>${esc(a.nombre || DEP[dep]?.n)}</b><small>${[a.dist && fmtDist(a.dist), a.mov && fmtMin(a.mov / 60)].filter(Boolean).join(' · ')}</small></a>`; };
function actCard(a) {
  const dep = DEP_STRAVA[a.tipo] || 'otro', km = a.dist ? fmtDist(a.dist) : '', t = a.mov ? fmtMin(a.mov / 60) : '';
  const ritmo = a.dist && a.mov ? (dep === 'natacion' ? fmtMin(a.mov / 60 / (a.dist / 100)) + '/100 m' : dep === 'carrera' ? fmtMin(a.mov / 60 / (a.dist / 1000)) + '/km' : dep === 'ciclismo' ? (a.dist / 1000 / (a.mov / 3600)).toFixed(1).replace('.', ',') + ' km/h' : '') : '';
  return `<a class="act" style="--c:${DEP[dep]?.c}" href="https://www.strava.com/activities/${encodeURIComponent(a.sid)}" target="_blank" rel="noopener"><span class="src">Strava${a.hora ? ' · ' + esc(a.hora) : ''}</span><b>${esc(a.nombre || DEP[dep]?.n || 'Actividad')}</b>
    <span class="nums">${[km, t, ritmo, a.fc && '♥ ' + Math.round(a.fc), a.desn && '↑ ' + Math.round(a.desn) + ' m'].filter(Boolean).map(x => `<span>${x}</span>`).join('')}</span></a>`;
}
// Lo que ha registrado cada persona en una sesión (vista del entrenador)
function resultados(s) {
  const gente = s.grupo ? miembros(byId('grupo', s.grupo)) : [byId('deportista', s.dep)].filter(Boolean);
  if (!gente.length) return '';
  const regDep = d => s.grupo ? D.registro.find(r => r.ses === s.id && r.dep === d.id) : byId('registro', s.id);
  const conAlgo = r => r && (ua(r) || Object.values(r.sets || {}).some(v => v.ok || v.kg) || Object.values(r.hecho || {}).some(Boolean) || Object.values(r.coment || {}).some(Boolean) || r.nota);
  const n = gente.filter(d => conAlgo(regDep(d))).length;
  const filas = gente.map(d => {
    const r = regDep(d);
    if (!conAlgo(r)) return `<div class="row"><b class="grow">${esc(d.nombre)}</b><small class="muted">Sin registrar</small></div>`;
    const ejs = [];
    (s.bloques || []).forEach((b, bi) => (b.items || []).forEach((it, ii) => {
      const kg = Object.entries(r.sets || {}).filter(([k, v]) => k.startsWith(`${bi}|${ii}|`) && v.kg).sort((x, y) => +x[0].split('|')[2] - +y[0].split('|')[2]).map(([, v]) => v.kg);
      const c = r.coment?.[`${bi}|${ii}`];
      if (kg.length || c) ejs.push(`<li>${esc(it.nombre)}${kg.length ? `: <span class="mono">${esc(kg.join(' · '))} kg</span>` : ''}${c ? ` <i class="muted">«${esc(c)}»</i>` : ''}</li>`);
    }));
    return `<div><div class="row"><b class="grow">${esc(d.nombre)}</b>${r.rpe !== undefined && r.rpe !== '' ? `<span class="chip mono">RPE ${esc(r.rpe)} · ${esc(r.minutos || 0)}' · ${ua(r)} UA</span>` : '<small class="muted">Sin RPE</small>'}</div>${ejs.length ? `<ul class="small" style="margin:4px 0 0;padding-left:18px">${ejs.join('')}</ul>` : ''}${r.nota ? `<p class="small muted" style="margin:4px 0 0">«${esc(r.nota)}»</p>` : ''}</div>`;
  }).join('');
  return `<details class="card" ${n ? 'open' : ''}><summary><b>Registros</b> <span class="small muted">· ${n} de ${gente.length}</span></summary><div class="list" style="margin-top:10px">${filas}</div></details>`;
}
function itemDesde(ej) {
  const it = { id: uid(), ej: ej.id, nombre: ej.nombre, video: ej.video || '' };
  ['reps', 'carga', 'rpe', 'desc', 'texto', 'dist', 'tiempo', 'ritmo', 'notas'].forEach(k => { if (ej.def?.[k]) it[k] = ej.def[k]; });
  if (ej.texto && !it.texto) it.texto = ej.texto;
  return it;
}
const CAMPOS = {
  fuerza: [['reps', 'Reps (por serie: 5-5-5-3)'], ['carga', 'Carga (kg / %)'], ['rpe', 'RPE'], ['desc', 'Descanso'], ['series', 'Series (si cambia)']],
  natacion: [['dist', 'Metros'], ['tiempo', 'Tiempo (min)'], ['rpe', 'Intensidad / RPE']],
  carrera: [['dist', 'Distancia'], ['tiempo', 'Tiempo'], ['ritmo', 'Ritmo / zona'], ['desc', 'Recuperación'], ['rpe', 'RPE']],
  ciclismo: [['tiempo', 'Tiempo'], ['ritmo', 'Potencia / zona / cadencia'], ['desc', 'Recuperación'], ['rpe', 'RPE']],
  otro: [['tiempo', 'Tiempo'], ['rpe', 'RPE']],
};
const UNID = [['m', 'm'], ['km', 'km'], ['min', "min"], ['seg', 'seg']];
const opts = (lista, v) => lista.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('');
function filasEd(dep, bi, ii, it, r3s) {
  const fs = it.filas || [], id = `${bi}|${ii}`;
  const fila = (f, fi) => { const k = `${id}|${fi}`, c = calcFila(f, dep, r3s); return `<tr class="${f.sup ? 'sup' : ''}">
    <td><input class="rep" data-fr="${k}" data-fk="rep" value="${esc(f.rep || 1)}" inputmode="numeric" aria-label="Repeticiones"></td><td class="x">×</td>
    <td><div class="mz"><input data-fr="${k}" data-fk="m1" value="${esc(f.m1 ?? '')}" inputmode="decimal" aria-label="Medida"><select data-fr="${k}" data-fk="u1" aria-label="Unidad">${opts(UNID, f.u1 || 'm')}</select><select class="z" data-fr="${k}" data-fk="z1" data-z="${f.z1 || 'r1'}" aria-label="Zona">${opts(zonasDe(dep), f.z1 || 'r1')}</select></div></td>
    <td><div class="mz"><input data-fr="${k}" data-fk="m2" value="${esc(f.m2 ?? '')}" inputmode="decimal" placeholder="—" aria-label="Descanso"><select data-fr="${k}" data-fk="u2" aria-label="Unidad del descanso">${opts(UNID, f.u2 || 'seg')}</select><select class="z" data-fr="${k}" data-fk="z2" data-z="${f.z2 || 'r0'}" aria-label="Zona del descanso">${opts(zonasDe(dep), f.z2 || 'r0')}</select></div></td>
    <td class="eco mono" data-fe="${k}">${+f.m1 ? Math.round(c.ecos) : ''}</td><td><button type="button" class="icon" data-fd="${k}" aria-label="Quitar fila">✕</button></td></tr>`; };
  return `<div class="t2g ${dep === 'natacion' ? 'nat' : ''}"><table><thead><tr><th>Rep</th><th></th><th>Actividad · zona</th><th>Descanso · zona</th><th>ECOs</th><th></th></tr></thead><tbody>${fs.map(fila).join('')}</tbody></table>
    ${fs.some(f => f.sup) ? '<p class="small muted" style="margin:4px 0 0">Las filas marcadas no decían zona: se ha supuesto. Revísalas.</p>' : ''}
    <div class="row"><button type="button" class="btn sm" data-fa="${id}">+ Fila</button><button type="button" class="btn sm ghost" data-ft="${id}">Rellenar filas desde el texto</button><span class="grow"></span><span class="tot mono" data-ftot="${id}"></span></div></div>`;
}
// Vídeo que verá el deportista en ese ejercicio, para abrirlo desde el editor
function vidEd(it, dep) {
  const u = vidDe(it);
  return vidId(u) ? `<button type="button" class="edvb" ${tramo(u)} data-n="${esc(it.nombre || '')}" aria-label="Ver vídeo de ${esc(it.nombre || 'este ejercicio')}">${miniVid(u)}<span>${PLAY}</span></button><small>Toca para ver el vídeo</small>` : dep === 'fuerza' && it.nombre ? '<small>Sin vídeo</small>' : '';
}
function itemEd(dep, bi, ii, it, r3s) {
  const id = `${bi}|${ii}`;
  const conTexto = dep !== 'fuerza', eco = conEcos(dep);
  return `<div class="eitem"><div class="top"><label class="grow">Ejercicio / tarea<input data-i="${id}" data-ik="nombre" value="${esc(it.nombre)}" placeholder="${conTexto ? 'p. ej. Calentamiento, 6x100 progresivo' : 'Nombre del ejercicio'}"></label>
    <button class="icon" data-mi="${bi}|${ii}|-1" aria-label="Subir">↑</button><button class="icon" data-mi="${bi}|${ii}|1" aria-label="Bajar">↓</button><button class="icon" data-di="${id}" aria-label="Quitar">✕</button></div>
    <div class="edv" data-edv="${id}">${vidEd(it, dep)}</div>
    ${conTexto ? `<label>${dep === 'natacion' ? 'Entreno escrito tal cual (p. ej. «6x50 @ :50 A1» o «200 A2 + 100 A3»; respeta sangrías)' : eco ? 'Entreno escrito como en Train2Go (p. ej. 8x50 R2 d/15")' : 'Descripción (texto tal cual lo verá el deportista)'}<textarea data-i="${id}" data-ik="texto" ${eco ? 'class="mono"' : ''}>${esc(it.texto || '')}</textarea></label>` : ''}
    ${dep === 'natacion' ? leyendaNat() : ''}${eco ? filasEd(dep, bi, ii, it, r3s) : ''}
    <div class="fields">${eco ? '' : (CAMPOS[dep] || CAMPOS.otro).map(([k, n]) => `<label>${n}<input data-i="${id}" data-ik="${k}" value="${esc(it[k] || '')}"></label>`).join('')}
    <label>Vídeo (enlace)<input data-i="${id}" data-ik="video" value="${esc(it.video || '')}" placeholder="YouTube"></label></div>
    <label>Indicación<input data-i="${id}" data-ik="notas" value="${esc(it.notas || '')}"></label></div>`;
}
function elegirEjercicio(dep, cb) {
  const dl = $('#pk'); let f = { q: '', dep, cat: '', g: '' }; const gym = esGym(dep);
  const pintar = () => {
    const lista = D.ejercicio.filter(e => (!f.dep || e.deporte === f.dep || (gym && esGym(e.deporte))) && deTipo(e, f.g) && (!f.cat || e.cat === f.cat) && (!f.q || norm(e.nombre).includes(norm(f.q)))).sort(ordenEj);
    $('#pkG').innerHTML = gym ? chipsTipo(f.g) : ''; $('#pkG').querySelectorAll('[data-tip]').forEach(b => b.onclick = () => { f.g = b.dataset.tip; pintar(); });
    let ult = null;
    $('#pkL').innerHTML = lista.length ? lista.slice(0, 300).map(e => `${e.cat !== ult ? `<div class="bh" style="--c:${DEP[e.deporte]?.c}"><i></i>${esc((ult = e.cat) || 'Sin categoría')}</div>` : ''}<button class="item" data-pe="${e.id}"><div class="t"><b>${esc(e.nombre)}</b><small>${esc(e.cat || '')}</small></div>${e.video ? '<span class="small muted">▶</span>' : ''}</button>`).join('') : '<div class="empty">Nada en la biblioteca con ese filtro.</div>';
    $('#pkL').querySelectorAll('[data-pe]').forEach(b => b.onclick = () => { dl.close(); cb(byId('ejercicio', b.dataset.pe)); });
  };
  $('#pkC').hidden = gym; $('#pkC').innerHTML = `<option value="">Todas las categorías</option>${(CATS[dep] || []).map(c => `<option>${esc(c)}</option>`).join('')}`;
  $('#pkQ').value = ''; $('#pkQ').oninput = e => { f.q = e.target.value; pintar(); };
  $('#pkC').onchange = e => { f.cat = e.target.value; pintar(); };
  pintar(); dl.showModal(); $('#pkQ').focus();
}
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- Planes ---------- */
function vPlanes(m) {
  m.innerHTML = `<div class="row"><h2 class="grow">Planes predeterminados</h2><button class="btn pri" id="np">+ Nuevo plan</button></div>
    ${D.plan.length ? `<div class="list">${D.plan.map(p => `<button class="item" data-p="${p.id}"><div class="t"><b>${esc(p.nombre)}</b><small>${p.semanas} semanas · ${(p.sesiones || []).length} sesiones${p.desc ? ' · ' + esc(p.desc.slice(0, 80)) : ''}</small></div></button>`).join('')}</div>` : '<div class="empty">Aún no hay planes. Un plan es una plantilla de varias semanas que luego asignas a uno o varios deportistas.</div>'}
    <h2 style="margin-top:10px">Sesiones favoritas</h2><p class="muted small" style="margin:0">Sesiones sueltas guardadas con «★ Guardar como favorita» en el editor. Al crear una sesión en el calendario puedes empezar desde una de ellas.</p>
    ${D.favorita.length ? `<div class="libgrid">${D.favorita.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(f => `<div class="item"><div class="t"><b>★ ${esc(f.nombre)}</b><small>${esc(DEP[f.ses?.deporte]?.n || '')}${f.ses?.duracion ? ` · ${f.ses.duracion}'` : ''} · ${(f.ses?.bloques || []).reduce((a, b) => a + (b.items || []).length, 0)} ejercicios</small></div><button class="icon" data-fvx="${f.id}" aria-label="Quitar de favoritas">✕</button></div>`).join('')}</div>` : '<div class="empty">Todavía no hay sesiones favoritas.</div>'}`;
  m.querySelectorAll('[data-fvx]').forEach(b => b.onclick = () => { if (confirm('¿Quitar esta sesión de favoritas?')) { borrar([{ tipo: 'favorita', id: b.dataset.fvx }]); vPlanes(m); } });
  $('#np').onclick = () => { const p = { id: uid(), nombre: 'Nuevo plan', desc: '', semanas: 4, sesiones: [] }; guardar([{ tipo: 'plan', doc: p }]); S.ui.plan = p.id; vPlan(m); };
  m.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { S.ui.plan = b.dataset.p; vPlan(m); });
}
function vPlan(m) {
  const p = byId('plan', S.ui.plan); if (!p) return vPlanes(m);
  const semanas = Array.from({ length: p.semanas }, (_, i) => i + 1);
  m.innerHTML = `<div class="row"><button class="btn sm ghost" id="vol">← Planes</button><div class="grow"></div><button class="btn sm" id="dupP">Duplicar plan</button><button class="btn sm danger" id="delP">Borrar plan</button></div>
    <div class="card list"><div class="grid2"><label class="l">Nombre<input class="f" id="pn" value="${esc(p.nombre)}"></label><label class="l">Semanas<input class="f" type="number" min="1" max="52" id="psem" value="${p.semanas}"></label></div>
    <label class="l">Descripción<textarea class="f" id="pde">${esc(p.desc || '')}</textarea></label>${p.fuente ? `<p class="small muted">Fuente: ${esc(p.fuente)}</p>` : ''}</div>
    <div class="scroll"><div class="pgrid"><div></div>${DIAS.map(d => `<div class="hd">${d}</div>`).join('')}
    ${semanas.map(w => `<div class="wl">Sem ${w}<br><button class="icon" data-cw="${w}" title="Copiar semana ${w} a la siguiente" aria-label="Copiar semana ${w} a la siguiente">⧉</button></div>${[1, 2, 3, 4, 5, 6, 7].map(d => `<div class="pc">${(p.sesiones || []).filter(s => s.semana === w && s.dia === d).map(s => scard(s, true)).join('')}<button class="add" data-pa="${w}|${d}" aria-label="Añadir sesión semana ${w} ${DIAS[d - 1]}">+</button></div>`).join('')}`).join('')}</div></div>`;
  const sv = () => { p.nombre = $('#pn').value; p.desc = $('#pde').value; p.semanas = Math.max(1, +$('#psem').value || 1); guardar([{ tipo: 'plan', doc: p }]); };
  $('#pn').onchange = sv; $('#pde').onchange = sv; $('#psem').onchange = () => { sv(); vPlan(m); };
  $('#vol').onclick = () => vPlanes(m);
  $('#delP').onclick = () => { if (confirm(`¿Borrar el plan "${p.nombre}"? Las sesiones ya asignadas a deportistas no se borran.`)) { borrar([{ tipo: 'plan', id: p.id }]); vPlanes(m); } };
  $('#dupP').onclick = () => { const n = clone(p); n.id = uid(); n.nombre += ' (copia)'; n.sesiones.forEach(s => s.id = uid()); guardar([{ tipo: 'plan', doc: n }]); S.ui.plan = n.id; vPlan(m); };
  m.querySelectorAll('[data-pa]').forEach(b => b.onclick = () => {
    const [w, d] = b.dataset.pa.split('|').map(Number);
    editSesion({ id: uid(), titulo: '', deporte: 'fuerza', semana: w, dia: d, bloques: [] }, true, p);
  });
  m.querySelectorAll('[data-ps]').forEach(b => b.onclick = () => editSesion(p.sesiones.find(s => s.id === b.dataset.ps), false, p));
  m.querySelectorAll('[data-cw]').forEach(b => b.onclick = () => {
    const w = +b.dataset.cw; if (w >= p.semanas) return toast('Es la última semana');
    p.sesiones.push(...p.sesiones.filter(s => s.semana === w).map(s => Object.assign(clone(s), { id: uid(), semana: w + 1 })));
    guardar([{ tipo: 'plan', doc: p }]); vPlan(m); toast(`Semana ${w} copiada a la ${w + 1}`);
  });
}

/* ---------- Biblioteca ---------- */
function vBiblioteca(m) {
  const f = S.ui.bib = S.ui.bib || { dep: 'fuerza', cat: '', q: '', est: '' };
  const nat = f.dep === 'natacion', est = nat ? f.est || '' : '', gym = f.dep === 'fuerza';
  const lista = D.ejercicio.filter(e => vidId(e.video) && e.deporte === f.dep && (gym ? deTipo(e, f.g || '') : !f.cat || e.cat === f.cat) && (!est || (est === '-' ? !e.estilo : e.estilo === est)) && (!f.q || norm(e.nombre + ' ' + (e.texto || '')).includes(norm(f.q)))).sort(est ? ordDif : ordenEj);
  const grupos = []; lista.forEach(e => { const g = grupos[grupos.length - 1]; if (g && g.cat === (e.cat || '')) g.l.push(e); else grupos.push({ cat: e.cat || '', l: [e] }); });
  const nEst = k => D.ejercicio.filter(e => e.deporte === 'natacion' && vidId(e.video) && (k === '-' ? !e.estilo : e.estilo === k)).length;
  const tarjeta = (e, i) => `<div class="item ejrow">${est ? `<span class="pos mono">${i + 1}</span>` : ''}<button class="t lnkb" data-e="${e.id}">${vidId(e.video) ? `<img src="https://i.ytimg.com/vi/${vidId(e.video)}/default.jpg" alt="" width="48" height="36" style="border-radius:6px;object-fit:cover;flex:none" loading="lazy">` : ''}<span><b>${esc(e.nombre)}</b><small>${[nat && !est && e.estilo, e.nivel, e.dur ? e.dur + ' s' : '', e.fuente].filter(Boolean).map(esc).join(' · ')}</small></span></button>${est && !f.q && !f.cat ? `<button class="icon" data-eo="${e.id}|-1" aria-label="Más fácil">↑</button><button class="icon" data-eo="${e.id}|1" aria-label="Más difícil">↓</button>` : ''}</div>`;
  const n = k => D.ejercicio.filter(e => e.deporte === k && vidId(e.video)).length;
  const vacia = !D.ejercicio.length && !D.plan.length;
  m.innerHTML = `<div class="row"><h2 class="grow">Biblioteca</h2><button class="btn pri" id="ne">+ Nuevo</button></div>
    ${vacia ? '<div class="card row"><div class="grow"><b>Biblioteca vacía</b><div class="small muted">Puedes empezar con los ejercicios de fuerza del mesociclo High Force (con vídeo), calentamientos de natación de @swimcoachjj y los dos planes High Force de 4 semanas.</div></div><button class="btn pri" id="ini">Cargar biblioteca inicial</button></div>' : ''}
    <div class="chips">${Object.entries(DEP).map(([k, v]) => `<button class="chip" data-bd="${k}" aria-pressed="${f.dep === k}"><i style="--c:${v.c}"></i>${v.n} · ${n(k)}</button>`).join('')}</div>
    ${nat ? `<div class="seg2" role="group" aria-label="Estilo"><button type="button" data-est="" aria-pressed="${!est}">Todos</button>${ESTILOS.map(k => `<button type="button" data-est="${k}" aria-pressed="${est === k}">${k}<small>${nEst(k)}</small></button>`).join('')}${nEst('-') ? `<button type="button" data-est="-" aria-pressed="${est === '-'}">Sin estilo<small>${nEst('-')}</small></button>` : ''}</div>` : ''}
    <div class="row"><input class="f grow" id="bq" placeholder="Buscar" value="${esc(f.q)}" style="max-width:320px"><select class="f" id="bc" ${gym ? 'hidden' : ''} style="max-width:260px"><option value="">Todas las categorías</option>${(CATS[f.dep] || []).map(c => `<option ${c === f.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
    ${gym ? chipsTipo(f.g || '') : ''}
    ${est && lista.length ? `<p class="small muted" style="margin:0">De más fácil a más difícil. Usa las flechas para cambiar el orden.</p><div class="list">${lista.map(tarjeta).join('')}</div>`
      : lista.length ? grupos.map(g => `<h3 style="margin-top:6px">${esc(g.cat || 'Sin categoría')} <span class="small muted">· ${g.l.length}</span></h3><div class="libgrid">${g.l.map(e => tarjeta(e)).join('')}</div>`).join('') : '<div class="empty">No hay nada aquí todavía.</div>'}`;
  m.querySelectorAll('[data-tip]').forEach(b => b.onclick = () => { f.g = b.dataset.tip; vBiblioteca(m); });
  m.querySelectorAll('[data-bd]').forEach(b => b.onclick = () => { f.dep = b.dataset.bd; f.cat = ''; vBiblioteca(m); });
  m.querySelectorAll('[data-est]').forEach(b => b.onclick = () => { f.est = b.dataset.est; vBiblioteca(m); });
  m.querySelectorAll('[data-eo]').forEach(b => b.onclick = () => {
    const [id, d] = b.dataset.eo.split('|'), i = lista.findIndex(e => e.id === id), j = i + +d;
    if (j < 0 || j >= lista.length) return;
    const nueva = lista.slice(); [nueva[i], nueva[j]] = [nueva[j], nueva[i]];
    const docs = nueva.map((e, k) => ({ e, k: (k + 1) * 10 })).filter(x => x.e.orden !== x.k).map(x => ({ tipo: 'ejercicio', doc: { ...x.e, orden: x.k } }));
    guardar(docs); const y = scrollY; vBiblioteca(m); scrollTo(0, y);
  });
  $('#bq').oninput = e => { f.q = e.target.value; clearTimeout(f._t); f._t = setTimeout(() => { vBiblioteca(m); const i = $('#bq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  $('#bc').onchange = e => { f.cat = e.target.value; vBiblioteca(m); };
  const bi = $('#ini'); if (bi) bi.onclick = async () => { bi.disabled = true; try { const docs = await (await fetch('inicial.json')).json(); guardar(docs); toast('Biblioteca cargada'); renderCoach(); } catch (e) { bi.disabled = false; toast('No se pudo cargar'); } };
  $('#ne').onclick = () => editEjercicio({ id: uid(), nombre: '', deporte: f.dep, cat: (gym ? f.g && CATS.fuerza.find(c => deTipo({ deporte: 'fuerza', cat: c }, f.g)) : f.cat) || (CATS[f.dep] || [])[0] || '', estilo: est && est !== '-' ? est : '', video: '', texto: '', def: {} }, true);
  m.querySelectorAll('[data-e]').forEach(b => b.onclick = () => editEjercicio(clone(byId('ejercicio', b.dataset.e))));
}
function editEjercicio(e, nuevo) {
  e.def = e.def || {};
  const pinta = () => `<div class="card list">
    <label class="l">Nombre<input class="f" id="en" value="${esc(e.nombre)}"></label>
    <div class="grid2"><label class="l">Deporte<select class="f" id="ed2">${Object.entries(DEP).map(([k, v]) => `<option value="${k}" ${k === e.deporte ? 'selected' : ''}>${v.n}</option>`).join('')}</select></label>
    <label class="l">Categoría<input class="f" id="ec" value="${esc(e.cat || '')}" list="cats"></label></div>
    <datalist id="cats">${(CATS[e.deporte] || []).map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    ${e.deporte === 'natacion' ? `<div class="grid2"><label class="l">Estilo<select class="f" id="ees"><option value="">—</option>${ESTILOS.map(k => `<option ${k === e.estilo ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <label class="l">Dificultad<select class="f" id="eni"><option value="">—</option>${NIVELES.map(k => `<option ${k === e.nivel ? 'selected' : ''}>${k}</option>`).join('')}</select></label></div>` : ''}
    <label class="l">Vídeo de YouTube (máximo 10 s, solo la ejecución)<input class="f" id="ev" value="${esc(e.video || '')}" placeholder="https://www.youtube.com/shorts/…"></label>
    <p class="small" id="evDur">${e.video && !vidId(e.video) ? '⚠ No es un enlace de YouTube.' : e.dur ? `Duración: ${e.dur} s ${e.dur <= 10 ? '✓' : '· ⚠ supera los 10 s'}` : ''}</p>
    ${vidId(e.video) ? `<button type="button" class="thumb" ${tramo(e.video)} data-n="${esc(e.nombre)}" aria-label="Ver vídeo"><img src="https://i.ytimg.com/vi/${vidId(e.video)}/hqdefault.jpg" alt=""><span>${PLAY}</span></button>` : ''}
    <label class="l">${e.deporte === 'fuerza' ? 'Indicaciones de ejecución' : 'Descripción de la tarea (texto tal cual)'}<textarea class="f ${e.deporte === 'fuerza' ? '' : 'mono'}" id="et" rows="5">${esc(e.texto || '')}</textarea></label>
    <label class="l">Fuente<input class="f" id="ef" value="${esc(e.fuente || '')}" placeholder="p. ej. @swimcoachjj, 19/10/26"></label>
    <div class="l">Valores por defecto al añadirlo a una sesión<div class="grid2">${(CAMPOS[e.deporte] || CAMPOS.otro).map(([k, n]) => `<label class="l">${n}<input class="f" data-df="${k}" value="${esc(e.def[k] || '')}"></label>`).join('')}</div></div></div>
    ${nuevo ? '' : '<button class="btn danger" id="dele">Borrar de la biblioteca</button>'}`;
  const leer = () => { e.nombre = $('#en').value.trim(); e.deporte = $('#ed2').value; e.cat = $('#ec').value.trim(); e.video = $('#ev').value.trim(); e.texto = $('#et').value; e.fuente = $('#ef').value.trim(); if ($('#ees')) { e.estilo = $('#ees').value; e.nivel = $('#eni').value; } document.querySelectorAll('[data-df]').forEach(i => { if (i.value) e.def[i.dataset.df] = i.value; else delete e.def[i.dataset.df]; }); };
  abrirEd(nuevo ? 'Nuevo ejercicio' : e.nombre, pinta(), () => { leer(); if (!e.nombre) return toast('Falta el nombre'), false; if (e.video && !vidId(e.video)) return toast('El vídeo tiene que ser un enlace de YouTube'), false; if (e.dur > 10) return toast(`El vídeo dura ${e.dur} s: elige uno de 10 s o menos`), false; if (!vidId(e.video)) return toast('Falta el vídeo de YouTube: la biblioteca es solo de vídeos. Los entrenamientos escritos van en Base de datos.', 4000), false; guardar([{ tipo: 'ejercicio', doc: e }]); renderCoach(); });
  const enl = () => {
    $('#ed2').onchange = () => { leer(); $('#edBody').innerHTML = pinta(); enl(); };
    $('#ev').onchange = async () => { leer(); delete e.dur; $('#edBody').innerHTML = pinta(); enl(); const v = vidId(e.video); if (!v) return; const c = clip(e.video); if (c.e > c.s) { e.dur = c.e - c.s; $('#evDur').textContent = `Tramo de ${e.dur} s ${e.dur <= 10 ? '✓' : '· ⚠ supera los 10 s'}`; return; } $('#evDur').textContent = 'Comprobando la duración…'; const d = await duracionYT(v); if (vidId(e.video) !== v) return; if (d) e.dur = d; $('#evDur').textContent = d ? `Duración: ${d} s ${d <= 10 ? '✓' : '· ⚠ supera los 10 s: elige otro vídeo'}` : 'No se pudo comprobar la duración.'; };
    const d = $('#dele'); if (d) d.onclick = () => { if (confirm('¿Borrar este ejercicio de la biblioteca? Las sesiones que ya lo usan no cambian.')) { borrar([{ tipo: 'ejercicio', id: e.id }]); cerrarEd(); renderCoach(); } };
  };
  enl();
}

/* ---------- Base de datos de entrenamientos (Train2Go, Instagram…) ---------- */
// Cada referencia: {id, origen, deporte, tipo, titulo, texto, autor, url, medida, coleccion}
const TIPOS_REF = {
  natacion: ['Potencia', 'R100', 'R200', 'R400', 'PAE', 'AEI', 'AEM', 'AEL', 'Kick sets', 'UW', 'Ejercicios de técnica', 'Warm up', 'Cool down', 'Sesión completa', 'Otros'],
  carrera: ['Rodaje y fondo', 'Fartlek', 'Cuestas', 'Umbral (R3)', 'VO2 máx y velocidad', 'Progresivos', 'Test', 'Calentamiento de competición'],
  ciclismo: ['Rodaje y fondo', 'Fuerza y cadencia', 'Umbral (R2–R3)', 'VO2 máx y sprint', 'Test', 'Calentamiento de competición'],
  fuerza: ['Core', 'Fuerza gimnasio', 'Fuerza en casa', 'Fuerza en seco para natación', 'Prevención y movilidad', 'Pliometría y potencia', 'Iniciación'],
  otro: ['General'],
};
function vBaseDatos(m) {
  const f = S.ui.bd = S.ui.bd || { dep: 'natacion', tipo: '', origen: '', q: '' };
  const todos = D.referencia.filter(escrito).filter(r => r.deporte !== 'natacion' || r.serie || !igCode(r.url));
  const lista = todos.filter(r => r.deporte === f.dep && (!f.tipo || r.tipo === f.tipo) && (!f.origen || r.origen === f.origen) && (!f.q || norm([r.titulo, r.serie, r.texto, r.autor].join(' ')).includes(norm(f.q))))
    .sort((a, b) => (TIPOS_REF[a.deporte] || []).indexOf(a.tipo) - (TIPOS_REF[b.deporte] || []).indexOf(b.tipo) || (!a.serie && !!igCode(a.url)) - (!b.serie && !!igCode(b.url)) || String(a.titulo).localeCompare(String(b.titulo), 'es'));
  const n = k => todos.filter(r => r.deporte === k).length;
  const origenes = [...new Set(todos.map(r => r.origen).filter(Boolean))].sort();
  const grupos = []; lista.forEach(r => { const g = grupos[grupos.length - 1]; if (g && g.tipo === r.tipo) g.l.push(r); else grupos.push({ tipo: r.tipo, l: [r] }); });
  m.innerHTML = `<div class="row"><h2 class="grow">Base de datos de entrenamientos</h2><label class="btn" style="cursor:pointer">Importar archivo<input type="file" id="rimp" accept=".json,application/json" hidden></label><button class="btn" id="nr">+ Añadir</button></div>
    <p class="muted small" style="margin-top:0">Solo entrenamientos escritos (de Train2Go, Instagram y los tuyos), ordenados por el contenido que trabajan. En natación se ve solo el main set, con cada intensidad en su color. El asistente de IA los usa como ejemplos.</p>
    ${f.dep === 'natacion' && todos.length ? leyendaNat() : ''}${todos.length ? '' : '<div class="empty">La base de datos está vacía.</div>'}
    <div class="chips">${Object.entries(DEP).filter(([k]) => n(k)).map(([k, v]) => `<button class="chip" data-rd="${k}" aria-pressed="${f.dep === k}"><i style="--c:${v.c}"></i>${v.n} · ${n(k)}</button>`).join('')}</div>
    <div class="row"><input class="f grow" id="rq" placeholder="Buscar (p. ej. 8x50, aletas, umbral)" value="${esc(f.q)}" style="max-width:320px">
      <select class="f" id="rt" style="max-width:240px"><option value="">Todos los contenidos</option>${(TIPOS_REF[f.dep] || []).map(t => `<option ${t === f.tipo ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <select class="f" id="ro" style="max-width:180px"><option value="">Todos los orígenes</option>${origenes.map(o => `<option ${o === f.origen ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>
    ${grupos.map(g => { const lim = (S.ui.bdMas || {})[g.tipo] || 12; return `<h3 style="margin-top:6px">${esc(g.tipo || 'Sin clasificar')} <span class="small muted">· ${g.l.length}</span></h3><div class="refgrid">${g.l.slice(0, lim).map(r => refCard(r)).join('')}</div>${g.l.length > lim ? `<button class="btn sm ghost" data-rmas="${esc(g.tipo)}">Ver ${Math.min(12, g.l.length - lim)} más</button>` : ''}`; }).join('')}
    ${todos.length && !lista.length ? '<div class="empty">Nada con ese filtro.</div>' : ''}`;
  m.querySelectorAll('[data-rd]').forEach(b => b.onclick = () => { f.dep = b.dataset.rd; f.tipo = ''; vBaseDatos(m); });
  $('#rq').oninput = e => { f.q = e.target.value; clearTimeout(f._t); f._t = setTimeout(() => { vBaseDatos(m); const i = $('#rq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  $('#rt').onchange = e => { f.tipo = e.target.value; vBaseDatos(m); };
  $('#ro').onchange = e => { f.origen = e.target.value; vBaseDatos(m); };
  $('#rimp').onchange = async e => {
    const fi = e.target.files[0]; if (!fi) return;
    try {
      const arr = JSON.parse(await fi.text());
      const docs = (Array.isArray(arr) ? arr : []).map(x => x.tipo === 'referencia' && x.doc ? x.doc : x).filter(d => d && d.id && d.titulo && d.deporte && !byId('referencia', d.id));
      if (!docs.length) return toast('No hay entrenamientos nuevos en ese archivo');
      for (let i = 0; i < docs.length; i += 40) guardar(docs.slice(i, i + 40).map(d => ({ tipo: 'referencia', doc: d })));
      toast(`${docs.length} entrenamientos importados`); renderCoach();
    } catch (x) { toast('Ese archivo no es una base de datos válida'); }
  };
  $('#nr').onclick = () => editRef({ id: uid(), origen: 'Propio', deporte: f.dep, tipo: f.tipo || (TIPOS_REF[f.dep] || [''])[0], titulo: '', texto: '' }, true);
  m.querySelectorAll('[data-re]').forEach(b => b.onclick = () => editRef(clone(byId('referencia', b.dataset.re))));
  m.querySelectorAll('[data-rcp]').forEach(b => b.onclick = async () => { const r = byId('referencia', b.dataset.rcp); try { await navigator.clipboard.writeText(r.deporte === 'natacion' ? mainSet(r.serie || r.texto) : (r.serie || r.texto || '')); toast('Copiado'); } catch (e) { toast('No se pudo copiar'); } });
  m.querySelectorAll('[data-rmas]').forEach(b => b.onclick = () => { const t = b.dataset.rmas; S.ui.bdMas = S.ui.bdMas || {}; S.ui.bdMas[t] = ((S.ui.bdMas[t]) || 12) + 12; const y = scrollY; vBaseDatos(m); scrollTo(0, y); });
}
// Tarjeta de la base de datos: el entrenamiento escrito en texto, listo para copiar
const igCode = u => (String(u || '').match(/instagram\.com\/(?:p|reel)\/([\w-]+)/) || [])[1];
function refCard(r) {
  const pie = `<div class="row small muted" style="justify-content:space-between;gap:6px"><span>${esc([r.origen === 'Instagram' && r.autor ? '@' + r.autor : r.origen, r.medida].filter(Boolean).join(' · '))}</span><span><button class="lnk" data-rcp="${r.id}">Copiar</button> · ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">Abrir</a> · ` : ''}<button class="lnk" data-re="${r.id}">Editar</button></span></div>`;
  const cap = r.texto && !/^\(Sin texto/.test(r.texto) ? r.texto : '';
  if (r.deporte === 'natacion' && (r.serie || (!igCode(r.url) && r.texto))) {
    const ms = mainSet(r.serie || r.texto) || r.serie || r.texto;
    return `<div class="card refc">${pie}${r.serie ? '' : `<b>${esc(r.titulo)}</b>`}${txtHTML(ms, 'natacion')}</div>`;
  }
  if (r.serie) return `<div class="card refc">${pie}<pre class="txt">${esc(r.serie)}</pre>${cap && cap.trim() !== r.serie.trim() ? `<details><summary class="small muted">Texto de la publicación</summary><pre class="txt">${esc(cap)}</pre></details>` : ''}</div>`;
  if (igCode(r.url)) return `<div class="card refc">${pie}<p class="small muted" style="margin:0">Sin serie escrita en la publicación. Texto del autor:</p><pre class="txt">${esc(cap || r.titulo)}</pre></div>`;
  return `<div class="card refc">${pie}<b>${esc(r.titulo)}</b><pre class="txt">${esc(r.texto)}</pre></div>`;
}
function editRef(r, nuevo) {
  abrirEd(nuevo ? 'Nuevo entrenamiento de referencia' : r.titulo, `<div class="card list">
    <label class="l">Título<input class="f" id="rft" value="${esc(r.titulo)}"></label>
    <div class="grid2"><label class="l">Deporte<select class="f" id="rfd">${Object.entries(DEP).map(([k, v]) => `<option value="${k}" ${k === r.deporte ? 'selected' : ''}>${v.n}</option>`).join('')}</select></label>
    <label class="l">Contenido que trabaja<input class="f" id="rfc" value="${esc(r.tipo || '')}" list="tiposRef"></label></div>
    <datalist id="tiposRef">${Object.values(TIPOS_REF).flat().map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <label class="l">Entrenamiento escrito<textarea class="f mono" id="rfs" rows="12">${esc(r.serie || '')}</textarea></label>
    <label class="l">${r.origen === 'Instagram' ? 'Texto de la publicación' : 'Notas'}<textarea class="f mono" id="rfx" rows="${r.origen === 'Instagram' ? 5 : 8}">${esc(r.texto)}</textarea></label>
    <div class="grid2"><label class="l">Origen<input class="f" id="rfo" value="${esc(r.origen || '')}"></label><label class="l">Enlace<input class="f" id="rfu" value="${esc(r.url || '')}"></label></div></div>
    ${nuevo ? '' : '<button class="btn danger" id="rfdel">Borrar de la base de datos</button>'}`,
    () => {
      Object.assign(r, { titulo: $('#rft').value.trim(), deporte: $('#rfd').value, tipo: $('#rfc').value.trim(), serie: $('#rfs').value.trim(), texto: $('#rfx').value, origen: $('#rfo').value.trim(), url: $('#rfu').value.trim() });
      if (!r.titulo) return toast('Falta el título'), false;
      if (!escrito(r)) return toast('Escribe el entrenamiento: la base de datos es solo de entrenamientos escritos'), false;
      guardar([{ tipo: 'referencia', doc: r }]); renderCoach();
    });
  if (!nuevo) $('#rfdel').onclick = () => { if (confirm('¿Borrar este entrenamiento de la base de datos?')) { borrar([{ tipo: 'referencia', id: r.id }]); cerrarEd(); renderCoach(); } };
}

/* ---------- Asistente IA (Gemini, gratis con la API de Google) ---------- */
const IA_MODELOS = [['gemini-2.5-flash', 'Gemini 2.5 Flash (rápido, recomendado)'], ['gemini-2.5-pro', 'Gemini 2.5 Pro (más potente, más lento)']];
let iaKey = null;
async function claveIA() {
  if (iaKey) return iaKey;
  const j = await api({ a: 'coach', op: 'iaClave', clave: S.auth.clave });
  if (!j.ok) throw new Error(j.error === 'op' ? 'script' : j.error);
  return (iaKey = j.key || '');
}
function vIA(m) {
  const f = S.ui.ia = S.ui.ia || { deporte: 'fuerza', objetivo: '', perfil: '', nivel: 'Intermedio', semanas: 4, dias: [1, 3, 6], duracion: 60, material: 'Barra, mancuernas, discos, rack, bancos, gomas, cajón y balón medicinal', fecha: '', notas: '', modelo: IA_MODELOS[0][0] };
  m.innerHTML = `<div class="row"><h2 class="grow">Asistente IA</h2><button class="btn sm ghost" id="iak">Clave de la API</button></div>
    <p class="muted small" style="margin-top:0">Describe a quién va dirigido y qué buscas. Gemini (gratis) prepara un plan basado en la evidencia, con los ejercicios de tu biblioteca y tu base de datos como referencia. El plan se guarda en Planes para que lo revises antes de asignarlo.</p>
    <div class="card list">
      <div class="l">Deporte<div class="chips">${Object.entries(DEP).map(([k, v]) => `<button type="button" class="chip" data-iad="${k}" aria-pressed="${f.deporte === k}"><i style="--c:${v.c}"></i>${v.n}</button>`).join('')}</div></div>
      <label class="l">Objetivo<textarea class="f" id="iao" rows="2" placeholder="p. ej. Mejorar la fuerza máxima y la potencia en el agua antes del campeonato de invierno">${esc(f.objetivo)}</textarea></label>
      <label class="l">Para quién<textarea class="f" id="iap" rows="2" placeholder="p. ej. Nadadores de 14 a 22 años, 3 años entrenando fuerza, 8 sesiones de agua por semana">${esc(f.perfil)}</textarea></label>
      <div class="grid2">
        <label class="l">Nivel<select class="f" id="ian">${['Iniciación', 'Intermedio', 'Avanzado', 'Alto rendimiento'].map(x => `<option ${x === f.nivel ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="l">Semanas<input class="f" type="number" min="1" max="16" id="ias" value="${f.semanas}"></label>
        <label class="l">Duración por sesión (min)<input class="f" type="number" min="10" max="240" id="iadu" value="${f.duracion}"></label>
        <label class="l">Fecha clave (competición, examen…)<input class="f" type="date" id="iaf" value="${esc(f.fecha)}"></label>
      </div>
      <div class="l">Días de entrenamiento<div class="chips">${DIAS.map((d, i) => `<button type="button" class="chip" data-iadia="${i + 1}" aria-pressed="${f.dias.includes(i + 1)}">${d}</button>`).join('')}</div></div>
      <label class="l">Material disponible<input class="f" id="iam" value="${esc(f.material)}"></label>
      <label class="l">Más detalles (lesiones, pruebas de la oposición, marcas, lo que no quieres…)<textarea class="f" id="iax" rows="3">${esc(f.notas)}</textarea></label>
      <label class="l">Modelo<select class="f" id="iamo" style="max-width:340px">${IA_MODELOS.map(([k, n]) => `<option value="${k}" ${k === f.modelo ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="row"><button class="btn pri" id="iag">Generar plan</button><span class="small muted" id="iae"></span></div>
    </div>
    <div id="iar"></div>`;
  const leer = () => Object.assign(f, { objetivo: $('#iao').value.trim(), perfil: $('#iap').value.trim(), nivel: $('#ian').value, semanas: Math.max(1, Math.min(16, +$('#ias').value || 1)), duracion: +$('#iadu').value || 60, fecha: $('#iaf').value, material: $('#iam').value.trim(), notas: $('#iax').value.trim(), modelo: $('#iamo').value });
  m.querySelectorAll('[data-iad]').forEach(b => b.onclick = () => { leer(); f.deporte = b.dataset.iad; vIA(m); });
  m.querySelectorAll('[data-iadia]').forEach(b => b.onclick = () => { const d = +b.dataset.iadia; f.dias = f.dias.includes(d) ? f.dias.filter(x => x !== d) : [...f.dias, d].sort(); b.setAttribute('aria-pressed', f.dias.includes(d)); });
  $('#iak').onclick = () => configIA();
  $('#iag').onclick = async () => {
    leer();
    if (!f.objetivo) return toast('Escribe el objetivo');
    if (!f.dias.length) return toast('Elige al menos un día');
    const btn = $('#iag'), est = $('#iae');
    let key;
    try { key = await claveIA(); } catch (e) { return toast(e.message === 'script' ? 'Falta actualizar el Apps Script con el código nuevo' : 'No hay conexión con la hoja'); }
    if (!key) return configIA(() => $('#iag').click());
    btn.disabled = true; est.textContent = 'Preparando el plan… (puede tardar 1–2 minutos)';
    try {
      const plan = await generarPlanIA(f, key);
      S.ui.iaRes = plan; pintarResultadoIA($('#iar'), plan);
      est.textContent = '';
    } catch (e) { est.textContent = ''; toast('No se pudo generar: ' + e.message, 6000); }
    btn.disabled = false;
  };
  if (S.ui.iaRes) pintarResultadoIA($('#iar'), S.ui.iaRes);
}
function configIA(despues) {
  abrirEd('Clave de la API de Gemini (gratis)', `<div class="card list">
    <p class="small">El asistente usa Gemini, de Google. Tiene un nivel gratuito: no hay que pagar ni poner tarjeta.</p>
    <p class="small"><b>1.</b> Entra en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> con tu cuenta de Google y pulsa <i>Create API key</i> (vale la que se crea sin proyecto de pago).<br><b>2.</b> Pégala aquí. Se guarda en el Apps Script de tu hoja (no en la hoja ni en el móvil de los deportistas).</p>
    <label class="l">Clave<input class="f mono" id="iakk" placeholder="AIza…" autocomplete="off"></label></div>`,
    () => {
      const k = $('#iakk').value.trim();
      if (!/^AIza[\w-]{20,}$/.test(k)) return toast('La clave de Gemini empieza por AIza'), false;
      api({ a: 'coach', op: 'iaGuardarClave', clave: S.auth.clave, key: k }).then(j => { if (j.ok) { iaKey = k; toast('Clave guardada'); despues && despues(); } else toast(j.error === 'op' ? 'Falta actualizar el Apps Script con el código nuevo' : 'No se pudo guardar'); }).catch(() => toast('No hay conexión'));
    });
}
// Ejemplos de la base de datos parecidos al objetivo (por palabras en común)
function refsParecidas(f, n = 12) {
  const pal = new Set(norm([f.objetivo, f.notas].join(' ')).split(/[^a-z0-9]+/).filter(w => w.length > 3));
  return D.referencia.filter(r => r.deporte === f.deporte)
    .map(r => ({ r, p: norm([r.titulo, r.tipo, r.serie, r.texto].join(' ')).split(/[^a-z0-9]+/).filter(w => pal.has(w)).length + Math.random() }))
    .sort((a, b) => b.p - a.p).slice(0, n).map(x => x.r);
}
const IA_SISTEMA = `Eres un preparador físico y entrenador de resistencia con formación universitaria en Ciencias del Deporte. Diseñas planes basados en la evidencia científica actual (sobrecarga progresiva, especificidad, periodización por bloques u ondulante, autorregulación con RPE/RIR, gestión de la fatiga, puesta a punto antes de competiciones o exámenes, prevención de lesiones).
Trabajas con la metodología del entrenador: sesiones de fuerza organizadas en bloques Warm up / movilidad, Activación, Saltos-pliometría y fuerza explosiva, Fuerza 1 (dominante de cadera + empuje), Fuerza 2 (dominante de rodilla + tracción), Accesorios/estructura, y bloque de acondicionamiento opcional. En natación organiza el trabajo por contenidos: Warm up, Ejercicios de técnica, AEL (aeróbico ligero), AEM (aeróbico medio), AEI (aeróbico intensivo/umbral), PAE (potencia aeróbica/VO2 máx), R400, R200 y R100 (ritmos de competición), Potencia (velocidad máxima/aláctico), Kick sets, UW (subacuático) y Cool down, y nómbralos así en los bloques. En carrera y ciclismo usa la nomenclatura de intensidades de sus sesiones de referencia (R0 recuperación … R6 máxima) y el formato de series habitual (p. ej. "8x50 d/10\\" aletas: 25 técnica + 25 nado").
Reglas:
- Usa SIEMPRE que puedas ejercicios de la biblioteca, indicando su id en "ej" y copiando su nombre exacto. Solo si ninguno sirve, propone uno nuevo con "ej": null y "nuevo": true.
- Solo ejercicios que el deportista pueda hacer solo con el material indicado.
- Las cargas de fuerza se expresan con RPE/REP o RIR y repeticiones; nunca kilos absolutos.
- Responde SOLO con un objeto JSON válido, sin texto antes ni después, con este formato:
{"nombre":"…","desc":"resumen de 1–2 frases","justificacion":"por qué está planteado así, citando los principios y la evidencia que lo apoyan (máx. 150 palabras)","etiquetasSemana":["Base","Carga",…],
 "sesiones":[{"dia":1,"semanas":[1,2,3,4],"titulo":"…","deporte":"fuerza|natacion|carrera|ciclismo|otro","duracion":60,"rpeObj":"6–7","notas":"…",
   "bloques":[{"nombre":"…","series":[3,3,4,4],"tiempo":"10'","items":[{"ej":"id o null","nuevo":false,"nombre":"…","reps":["5","5","5-5-5-3","5-3-3-3"],"rpe":["REP 7","REP 8","REP 8","REP 9"],"desc":"75 s","notas":"indicación técnica breve","texto":"solo en natación, carrera y ciclismo: la tarea escrita tal cual","dist":"","tiempo":"","ritmo":""}]}]}]}
- "dia" va de 1 (lunes) a 7 (domingo). "semanas" son las semanas del plan en que se repite esa sesión. Los campos que cambian cada semana (series, reps, rpe, dist, tiempo, ritmo, texto) pueden ser una lista con un valor por semana o un único valor si no cambian.
- En fuerza cada ejercicio lleva reps; si cambian por serie, sepáralas con guiones (5-5-3).`;
async function generarPlanIA(f, key) {
  const lib = D.ejercicio.filter(e => e.deporte === f.deporte || (f.deporte !== 'fuerza' && e.deporte === 'fuerza')).sort(ordenEj)
    .map(e => `${e.id} | ${e.deporte} | ${e.cat || ''} | ${e.nombre}`).join('\n');
  const refs = refsParecidas(f).map(r => `### ${r.titulo} (${r.tipo}${r.medida ? ', ' + r.medida : ''})\n${String(r.serie || r.texto).slice(0, 1200)}`).join('\n\n');
  const hoy = key2(new Date());
  const prompt = `Prepara un plan de ${f.semanas} ${f.semanas === 1 ? 'semana' : 'semanas'} de ${DEP[f.deporte].n.toLowerCase()}.
Objetivo: ${f.objetivo}
Para quién: ${f.perfil || 'sin especificar'}
Nivel: ${f.nivel}
Días: ${f.dias.map(d => DIAS[d - 1]).join(', ')} (${f.dias.length} sesiones por semana de este deporte)
Duración por sesión: unos ${f.duracion} minutos
Material: ${f.material || 'sin especificar'}
${f.fecha ? `Fecha clave: ${f.fecha} (hoy es ${hoy}); planifica la puesta a punto para que llegue en forma.` : ''}
Más detalles: ${f.notas || 'ninguno'}

BIBLIOTECA DE EJERCICIOS (id | deporte | categoría | nombre):
${lib || '(vacía)'}

${refs ? `SESIONES DE REFERENCIA DE LA BASE DE DATOS DEL ENTRENADOR (imita su estilo y notación):\n${refs}` : ''}`;
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(f.modelo) + ':generateContent', {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: IA_SISTEMA }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 60000, responseMimeType: 'application/json' },
    }),
  });
  const j = await r.json();
  if (!r.ok) { const m = j.error?.message || ''; throw new Error(/API key not valid|API_KEY_INVALID/i.test(m) ? 'la clave no es válida' : /quota|RESOURCE_EXHAUSTED/i.test(m) ? 'has llegado al límite gratuito por ahora; espera un momento o prueba con Gemini 2.5 Flash' : m || ('error ' + r.status)); }
  const cand = (j.candidates || [])[0];
  const txt = (cand?.content?.parts || []).map(p => p.text || '').join('');
  if (!txt) throw new Error(cand?.finishReason === 'MAX_TOKENS' ? 'el plan era demasiado largo; prueba con menos semanas' : (j.promptFeedback?.blockReason ? 'la respuesta fue bloqueada' : 'la respuesta no trae un plan'));
  const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('la respuesta no trae un plan');
  let plan;
  try { plan = JSON.parse(txt.slice(a, b + 1)); } catch (e) { throw new Error(cand?.finishReason === 'MAX_TOKENS' ? 'el plan era demasiado largo; prueba con menos semanas' : 'la respuesta no se pudo leer'); }
  plan._semanas = f.semanas; plan._deporte = f.deporte; plan._uso = j.usageMetadata;
  return plan;
}
const key2 = d => key(d);
// Convierte la respuesta de la IA en un plan de la app (una sesión por semana y día)
function planDesdeIA(p) {
  const N = p._semanas || 1, val = (v, w) => Array.isArray(v) ? (v[w - 1] ?? v[v.length - 1] ?? '') : (v ?? '');
  const sesiones = [];
  (p.sesiones || []).forEach(t => {
    const sem = (Array.isArray(t.semanas) && t.semanas.length ? t.semanas : Array.from({ length: N }, (_, i) => i + 1)).filter(w => w >= 1 && w <= N);
    sem.forEach(w => sesiones.push({
      id: uid(), semana: w, dia: Math.min(7, Math.max(1, +t.dia || 1)), titulo: t.titulo || '', deporte: DEP[t.deporte] ? t.deporte : p._deporte,
      subtitulo: `Semana ${w}${p.etiquetasSemana?.[w - 1] ? ' · ' + p.etiquetasSemana[w - 1] : ''}`, duracion: String(t.duracion || ''), rpeObj: String(val(t.rpeObj, w) || ''), notas: t.notas || '',
      bloques: (t.bloques || []).map(b => ({ id: uid(), nombre: b.nombre || '', series: val(b.series, w) || '', tiempo: b.tiempo || '', items: (b.items || []).map(it => {
        const ej = it.ej && byId('ejercicio', it.ej);
        const o = { id: uid(), nombre: ej ? ej.nombre : (it.nombre || ''), video: ej?.video || '' };
        if (ej) o.ej = ej.id;
        ['reps', 'carga', 'rpe', 'desc', 'dist', 'tiempo', 'ritmo', 'texto', 'series'].forEach(k => { const v = val(it[k], w); if (v !== '' && v != null) o[k] = String(v); });
        o.notas = [it.notas, !ej && it.nombre ? 'Ejercicio nuevo propuesto por la IA (sin vídeo)' : ''].filter(Boolean).join(' · ');
        return o;
      }) })),
    }));
  });
  return { id: uid(), nombre: p.nombre || 'Plan IA', desc: [p.desc, p.justificacion ? 'Justificación: ' + p.justificacion : ''].filter(Boolean).join('\n\n'), semanas: N, sesiones, fuente: 'Asistente IA' };
}
function pintarResultadoIA(el, p) {
  const pl = planDesdeIA(p);
  const nuevos = new Set(); pl.sesiones.forEach(s => s.bloques.forEach(b => b.items.forEach(it => { if (!it.ej && s.deporte === 'fuerza') nuevos.add(it.nombre); })));
  const sem1 = pl.sesiones.filter(s => s.semana === 1).sort((a, b) => a.dia - b.dia);
  el.innerHTML = `<div class="card list"><div class="row"><h3 class="grow" style="margin:0">${esc(pl.nombre)}</h3><button class="btn pri" id="iasv">Guardar en Planes</button></div>
    <p class="small" style="margin:0">${esc(p.desc || '')}</p>
    ${p.justificacion ? `<p class="small muted" style="margin:0"><b>Por qué así:</b> ${esc(p.justificacion)}</p>` : ''}
    <p class="small muted" style="margin:0">${pl.semanas} ${pl.semanas === 1 ? 'semana' : 'semanas'} · ${pl.sesiones.length} sesiones${nuevos.size ? ` · ${nuevos.size} ejercicios nuevos fuera de la biblioteca: ${esc([...nuevos].join(', '))}` : ''}</p>
    <h3 style="margin:6px 0 0">Semana 1</h3>
    ${sem1.map(s => `<details><summary><b>${DIAS[s.dia - 1]} · ${esc(s.titulo)}</b> <span class="small muted">${esc(DEP[s.deporte]?.n || '')}${s.duracion ? ' · ' + s.duracion + ' min' : ''}</span></summary>
      ${s.notas ? `<p class="small">${esc(s.notas)}</p>` : ''}
      ${s.bloques.map(b => `<p class="small" style="margin:6px 0 2px"><b>${esc(b.nombre)}</b>${b.series ? ` · ${esc(b.series)} series` : ''}${b.tiempo ? ` · ${esc(b.tiempo)}` : ''}</p><ul class="small" style="margin:0;padding-left:18px">${b.items.map(it => `<li>${esc(it.nombre)}${[it.reps && 'reps ' + it.reps, it.rpe, it.desc && 'desc. ' + it.desc].filter(Boolean).length ? ' · ' + esc([it.reps && 'reps ' + it.reps, it.rpe, it.desc && 'desc. ' + it.desc].filter(Boolean).join(' · ')) : ''}${it.texto ? txtHTML(it.texto, s.deporte) : ''}</li>`).join('')}</ul>`).join('')}</details>`).join('')}
  </div>`;
  $('#iasv').onclick = () => { guardar([{ tipo: 'plan', doc: pl }]); S.ui.iaRes = null; S.ui.plan = pl.id; S.tab = 'planes'; LS.set('abs2-tab', 'planes'); marcoCoach(); vPlan($('#main')); toast('Plan guardado: revísalo y asígnalo desde el Calendario'); };
}

/* ---------- Carga (sRPE) ---------- */
const ua = r => r && r.rpe && r.minutos ? Math.round(+r.rpe * +r.minutos) : 0;
function cargaPorDia(depId) {
  const m = {};
  D.registro.filter(r => (r.dep || S.yo?.id) === depId && ua(r)).forEach(r => { const f = r.fecha || byId('sesion', r.ses || r.id)?.fecha; if (f) m[f] = (m[f] || 0) + ua(r); });
  return m;
}
function semanas(porDia, n, hasta) {
  const lun = monday(hasta || new Date()); const out = [];
  for (let i = n - 1; i >= 0; i--) { const l = addDays(lun, -7 * i); let t = 0; for (let d = 0; d < 7; d++) t += porDia[key(addDays(l, d))] || 0; out.push({ l, t }); }
  return out;
}
// Grupo: sesiones previstas y hechas por semana (suma de todos), % por persona esta semana y la anterior
function grupoStatsHTML(deps) {
  if (!deps.length) return '';
  const W = deps.map(d => ({ d, w: statsSem(d, 8) }));
  return `<div class="card"><h3>Grupo: sesiones previstas y hechas</h3><div class="chart" id="chG"></div><p class="small muted" style="margin:4px 0 0"><i class="lg" style="--c:var(--line)"></i> previstas <i class="lg" style="--c:var(--s-natacion)"></i> hechas (suma de todo el grupo)</p></div>
    <div class="card scroll"><h3>% hecho por persona</h3><table class="data"><thead><tr><th>Deportista</th>${W[0].w.slice(-4).map(x => `<th class="n">${fmtD(x.l)}</th>`).join('')}<th>Check-in</th></tr></thead><tbody>
    ${W.map(({ d, w }) => `<tr><td>${esc(nomDep(d))}</td>${w.slice(-4).map(x => `<td class="n">${x.pct === null ? '—' : x.pct + ' %'}</td>`).join('')}<td class="small">${w.at(-1).c ? (checkinMal(w.at(-1).c) ? '⚠️ ' : '✓ ') + CHECK_P.map(([k]) => w.at(-1).c[k]).join('·') : '—'}</td></tr>`).join('')}</tbody></table></div>`;
}
function vCarga(m) {
  if (S.ui.cargaG && !byId('grupo', S.ui.cargaG)) S.ui.cargaG = '';
  const deps = S.ui.cargaG ? miembros(byId('grupo', S.ui.cargaG)) : depsOrd();
  if (!depsOrd().length) { m.innerHTML = '<div class="empty">No hay deportistas.</div>'; return; }
  if (S.ui.cargaDep && byId('deportista', S.ui.cargaDep)) return vCargaDep(m, byId('deportista', S.ui.cargaDep));
  const filas = deps.map(d => { const w = semanas(cargaPorDia(d.id), 2); return { d, ant: w[0].t, act: w[1].t }; });
  m.innerHTML = `<h2>Carga de entrenamiento</h2><p class="muted small">sRPE = RPE de la sesión × minutos. Lo registra cada deportista al terminar.</p>
    ${D.grupo.length ? `<div class="chips"><button class="chip" data-cgg="" aria-pressed="${!S.ui.cargaG}">Todos</button>${gruposOrd().map(g => `<button class="chip" data-cgg="${g.id}" aria-pressed="${S.ui.cargaG === g.id}"><i style="--c:var(--accent)"></i>${esc(g.nombre)}</button>`).join('')}</div>` : ''}
    ${S.ui.cargaG ? grupoStatsHTML(deps) : ''}
    <div class="card scroll"><table class="data"><thead><tr><th>Deportista</th><th class="n">Semana pasada (UA)</th><th class="n">Esta semana (UA)</th><th class="n">Cambio</th></tr></thead><tbody>
    ${filas.map(f => `<tr><td><button class="btn ghost sm" data-cg="${f.d.id}">${esc(nomDep(f.d))}</button></td><td class="n">${f.ant}</td><td class="n">${f.act}</td><td class="n">${f.ant ? (f.act >= f.ant ? '+' : '') + Math.round((f.act - f.ant) / f.ant * 100) + ' %' : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  m.querySelectorAll('[data-cg]').forEach(b => b.onclick = () => { S.ui.cargaDep = b.dataset.cg; renderCoach(); });
  const ch = $('#chG'); if (ch) { const W = deps.map(d => statsSem(d, 8)); barras2(ch, W[0].map((x, i) => { const a = W.reduce((t, w) => t + w[i].n, 0), b = W.reduce((t, w) => t + w[i].hechas, 0); return { etq: fmtD(x.l), a, b, tip: `Semana del ${fmtD(x.l)}: ${b} de ${a} sesiones hechas (${a ? Math.round(b / a * 100) : 0} %)` }; })); }
  m.querySelectorAll('[data-cgg]').forEach(b => b.onclick = () => { S.ui.cargaG = b.dataset.cgg; renderCoach(); });
}
function vCargaDep(m, dep, propio) {
  const porDia = cargaPorDia(dep.id);
  const sem = semanas(porDia, 8);
  const lun = monday(new Date());
  const dias = Array.from({ length: 28 }, (_, i) => { const d = addDays(lun, -21 + i); return { d, t: porDia[key(d)] || 0 }; });
  const regs = D.registro.filter(r => (r.dep || S.yo?.id) === dep.id && ua(r)).map(r => ({ r, s: byId('sesion', r.ses || r.id) })).sort((a, b) => (b.r.fecha || '').localeCompare(a.r.fecha || '')).slice(0, 40);
  const act = sem[7].t, ant = sem[6].t, media4 = Math.round((sem[3].t + sem[4].t + sem[5].t + sem[6].t) / 4);
  m.innerHTML = `${propio ? `<h2>Mi carga</h2>${S.strava?.conectado ? `<div class="row small muted"><span class="slogo">${STRAVA_LOGO}</span><span class="grow">Strava conectado${S.strava.nombre ? ' · ' + esc(S.strava.nombre) : ''}</span><button class="btn sm ghost" id="stA">Actualizar</button><button class="btn sm ghost danger" id="stD">Desconectar</button></div>` : stravaBoxDep()}` : `<div class="row"><button class="btn sm ghost" id="vc">← Todos</button><h2 class="grow">${esc(dep.nombre)}</h2></div>`}
    ${mesosHTML(dep)}
    <div class="kpis"><div class="kpi"><small>Esta semana</small><b>${act}</b> <span class="small muted">UA</span></div><div class="kpi"><small>Semana pasada</small><b>${ant}</b> <span class="small muted">UA</span></div><div class="kpi"><small>Media 4 semanas anteriores</small><b>${media4}</b> <span class="small muted">UA</span></div></div>
    ${statsHTML(statsSem(dep), !propio)}
    <div class="card"><h3>Carga semanal (últimas 8 semanas)</h3><div class="chart" id="chW"></div></div>
    <div class="card"><h3>Carga diaria (últimas 4 semanas)</h3><div class="chart" id="chD"></div></div>
    <div class="card scroll"><h3>Sesiones registradas</h3><table class="data"><thead><tr><th>Fecha</th><th>Sesión</th><th class="n">Min</th><th class="n">RPE</th><th class="n">UA</th></tr></thead><tbody>
    ${regs.length ? regs.map(({ r, s }) => `<tr><td>${r.fecha ? fmtD(parseKey(r.fecha)) : ''}</td><td>${esc(s?.titulo || DEP[s?.deporte]?.n || '')}</td><td class="n">${r.minutos}</td><td class="n">${r.rpe}</td><td class="n">${ua(r)}</td></tr>`).join('') : '<tr><td colspan="5" class="muted">Sin registros todavía.</td></tr>'}</tbody></table></div>`;
  const vc = $('#vc'); if (vc) vc.onclick = () => { S.ui.cargaDep = null; renderCoach(); };
  m.querySelectorAll('[data-meso]').forEach(b => b.onclick = () => { if (propio) marcarVisto(['meso:' + b.dataset.meso]); verProgreso(dep, b.dataset.meso); });
  if (propio) enlazarStravaDep();
  barras2($('#chPH'), statsSem(dep).map(x => ({ etq: fmtD(x.l), a: x.ePlan, b: x.eHecho, tip: `Semana del ${fmtD(x.l)}: ${x.ePlan} ECOs previstos · ≈${x.eHecho} hechos · ${x.hechas}/${x.n} sesiones` })));
  barras($('#chW'), sem.map(x => ({ etq: fmtD(x.l), v: x.t, tip: `Semana del ${fmtD(x.l)}: ${x.t} UA` })));
  barras($('#chD'), dias.map(x => ({ etq: x.d.getDay() === 1 ? fmtD(x.d) : '', v: x.t, tip: `${fmtLong(x.d)}: ${x.t} UA`, hoy: key(x.d) === key(today()) })));
}
// Gráfico de barras de una sola serie (SVG), con tooltip al pasar o tocar
// Previsto frente a hecho por semana (últimas n semanas) para una persona
function statsSem(d, n = 12) {
  const lun0 = monday(today()), ss = sesionesDe(d).filter(s => cuentaSes(s, d));
  return Array.from({ length: n }, (_, i) => {
    const l = addDays(lun0, -7 * (n - 1 - i)), k0 = key(l), k1 = key(addDays(l, 6)), sem = ss.filter(s => s.fecha >= k0 && s.fecha <= k1);
    let ePlan = 0, eHecho = 0, mPlan = 0, mHecho = 0, uaT = 0, rpes = [];
    sem.forEach(s => { const x = realizado(s, d); if (x.plan) { ePlan += x.plan.ecos || 0; mPlan += x.plan.metros || 0; eHecho += x.ecos || 0; mHecho += x.dist || 0; } const r = s.grupo ? D.registro.find(y => y.ses === s.id && y.dep === d.id) : (S.auth?.modo === 'dep' ? regDe(s) : byId('registro', s.id)); if (r) { uaT += ua(r); if (r.rpe !== undefined && r.rpe !== '') rpes.push(+r.rpe); } });
    const hechas = sem.filter(s => hechaPor(s, d)).length, c = checkinDe(d.id, k0);
    return { l, n: sem.length, hechas, pct: sem.length ? Math.round(hechas / sem.length * 100) : null, ePlan, eHecho, mPlan, mHecho, ua: uaT, rpe: rpes.length ? (rpes.reduce((a, b) => a + b, 0) / rpes.length) : null, c };
  });
}
function statsHTML(w, conCk) {
  return `<div class="card"><h3>Previsto y hecho por semana</h3><div class="chart" id="chPH"></div><p class="small muted" style="margin:4px 0 0"><i class="lg" style="--c:var(--line)"></i> ECOs previstos <i class="lg" style="--c:var(--s-natacion)"></i> ECOs hechos (≈, con la distancia o el tiempo de Strava)</p></div>
    <div class="card scroll"><h3>Semana a semana</h3><table class="data"><thead><tr><th>Semana</th><th class="n">Sesiones</th><th class="n">% hecho</th><th class="n">ECOs prev.</th><th class="n">ECOs hechos</th><th class="n">Distancia prev.</th><th class="n">Hecha</th><th class="n">Carga (UA)</th><th class="n">RPE medio</th>${conCk ? '<th>Check-in</th>' : ''}</tr></thead><tbody>
    ${w.slice().reverse().map(x => `<tr><td>${fmtD(x.l)}</td><td class="n">${x.hechas}/${x.n}</td><td class="n">${x.pct === null ? '—' : x.pct + ' %'}</td><td class="n">${x.ePlan || '—'}</td><td class="n">${x.ePlan ? x.eHecho : '—'}</td><td class="n">${x.mPlan ? fmtDist(x.mPlan) : '—'}</td><td class="n">${x.mPlan || x.mHecho ? fmtDist(x.mHecho) : '—'}</td><td class="n">${x.ua || '—'}</td><td class="n">${x.rpe === null ? '—' : x.rpe.toFixed(1).replace('.', ',')}</td>${conCk ? `<td class="small">${x.c ? (checkinMal(x.c) ? '⚠️ ' : '') + CHECK_P.map(([k]) => x.c[k]).join('·') : '—'}</td>` : ''}</tr>`).join('')}</tbody></table>
    ${conCk ? '<small class="muted">Check-in: sueño · fatiga · molestias · estrés · motivación (1–5).</small>' : ''}</div>`;
}
function barras2(el, datos) {
  const W = Math.max(300, Math.round(el.clientWidth || 640)), H = 200, pl = 40, pb = 22, pt = 8, max = Math.max(10, ...datos.flatMap(d => [d.a, d.b]));
  const paso = niceStep(max), top = Math.ceil(max / paso) * paso, n = datos.length, bw = (W - pl) / n, gap = Math.min(8, bw * .25), w2 = (bw - gap) / 2;
  const y = v => pt + (H - pt - pb) * (1 - v / top);
  let g = '';
  for (let v = 0; v <= top; v += paso) g += `<line x1="${pl}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--chart-grid)" stroke-width="1"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const bars = datos.map((d, i) => { const x = pl + i * bw + gap / 2; return `<rect x="${x}" y="${y(d.a)}" width="${w2 - 1}" height="${Math.max(0, y(0) - y(d.a))}" rx="3" fill="var(--line)"/><rect x="${x + w2}" y="${y(d.b)}" width="${w2 - 1}" height="${Math.max(0, y(0) - y(d.b))}" rx="3" fill="var(--s-natacion)"/><rect x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt - pb}" fill="transparent" data-i="${i}"/>${i % Math.max(1, Math.ceil(n * 52 / (W - pl))) === 0 ? `<text x="${x + w2}" y="${H - 6}" text-anchor="middle">${esc(d.etq)}</text>` : ''}`; }).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="ECOs previstos y hechos por semana">${g}${bars}</svg><div class="tip" hidden></div>`;
  const tip = el.querySelector('.tip'), svg = el.querySelector('svg');
  const show = ev => { const t = ev.target.closest('[data-i]'); if (!t) return tip.hidden = true; const d = datos[+t.dataset.i]; const b = svg.getBoundingClientRect(), s = b.width / W; tip.textContent = d.tip; tip.style.left = ((+t.getAttribute('x') + bw / 2) * s) + 'px'; tip.style.top = (y(Math.max(d.a, d.b)) * s) + 'px'; tip.hidden = false; };
  svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', () => tip.hidden = true);
}
function barras(el, datos) {
  const W = Math.max(300, Math.round(el.clientWidth || 640)), H = 200, pl = 36, pb = 22, pt = 8, max = Math.max(10, ...datos.map(d => d.v));
  const paso = niceStep(max), top = Math.ceil(max / paso) * paso, n = datos.length, bw = (W - pl) / n, gap = Math.min(6, bw * .25);
  const y = v => pt + (H - pt - pb) * (1 - v / top);
  const conEtq = datos.filter(d => d.etq).length, salto = Math.max(1, Math.ceil(conEtq * 52 / (W - pl)));
  let g = '';
  for (let v = 0; v <= top; v += paso) g += `<line x1="${pl}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--chart-grid)" stroke-width="1"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const bars = datos.map((d, i) => {
    const x = pl + i * bw + gap / 2, w = bw - gap, h = Math.max(0, y(0) - y(d.v)), r = Math.min(4, w / 2, h);
    const path = h ? `M${x},${y(0)}V${y(d.v) + r}Q${x},${y(d.v)} ${x + r},${y(d.v)}H${x + w - r}Q${x + w},${y(d.v)} ${x + w},${y(d.v) + r}V${y(0)}Z` : '';
    return `${path ? `<path d="${path}" fill="${d.hoy ? 'var(--accent)' : 'var(--s-natacion)'}"/>` : ''}<rect x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt - pb}" fill="transparent" data-i="${i}"/>${d.etq && (n - 1 - i) % salto === 0 ? `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${esc(d.etq)}</text>` : ''}`;
  }).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de carga">${g}${bars}</svg><div class="tip" hidden></div>`;
  const tip = el.querySelector('.tip'), svg = el.querySelector('svg');
  const show = ev => { const t = ev.target.closest('[data-i]'); if (!t) return tip.hidden = true; const d = datos[+t.dataset.i]; const b = svg.getBoundingClientRect(), s = b.width / W; tip.textContent = d.tip; tip.style.left = ((+t.getAttribute('x') + bw / 2) * s) + 'px'; tip.style.top = (y(d.v) * s) + 'px'; tip.hidden = false; };
  svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', () => tip.hidden = true);
}
function niceStep(max) { const r = max / 4, p = Math.pow(10, Math.floor(Math.log10(r))), m = r / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }

/* ======================================================================
   MODO DEPORTISTA
   ====================================================================== */
let colaR = LS.get('abs2-colaR', {});
const regLocal = {};
async function entrarDep(id, pin, silencioso) {
  const cache = LS.get('abs2-cache', null);
  if (silencioso && cache?.modo === 'dep') { aplicarDep(cache.r); marcoDep(); }
  try {
    const j = await api({ a: 'login', id, pin });
    if (!j.ok) { if (j.error === 'pin') { LS.del('abs2-auth'); return silencioso ? pantallaAcceso() : ($('#err').textContent = 'PIN incorrecto.'); } throw 0; }
    S.auth = { modo: 'dep', id, pin, nombre: j.dep.nombre }; LS.set('abs2-auth', S.auth);
    [...Object.values(colaR), ...Object.values(regLocal)].forEach(r => { const i = j.registros.findIndex(x => x.id === r.id); if (i >= 0) j.registros[i] = r; else j.registros.push(r); });
    LS.set('abs2-cache', { modo: 'dep', r: j });
    // Si el deportista está escribiendo (kg, comentario…), no repintamos hasta que suelte la casilla: así no se le cierra el teclado ni se pierde lo escrito
    const pintar = () => { aplicarDep(j); marcoDep(); enviarRegs(); abrirDeep(); }, foco = document.activeElement;
    if (foco && /^(INPUT|TEXTAREA)$/.test(foco.tagName) && foco.closest('#main')) { const f = () => { setTimeout(() => { if (!/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) { document.removeEventListener('focusout', f); pintar(); } }, 400); }; document.addEventListener('focusout', f); enviarRegs(); }
    else pintar();
  } catch (e) {
    if (cache?.modo === 'dep') { aplicarDep(cache.r); marcoDep(); setSync('Sin conexión'); abrirDeep(); }
    else if (!silencioso) $('#err').textContent = 'No hay conexión.';
  }
}
function aplicarDep(j) {
  S.yo = j.dep; D.deportista = [j.dep]; D.grupo = j.grupos || []; D.sesion = j.sesiones; D.registro = j.registros; D.ejercicio = j.ejercicios;
  D.actividad = j.actividades || []; S.strava = j.strava || {};
  D.mensaje = j.mensajes || []; D.checkin = j.checkins || []; S.pushApp = j.pushApp || S.pushApp || '';
  D.video = j.videos || []; S.planesDep = j.planes || [];
  if (S.pushApp) cargarPush(j.dep.id);
  reubicarGym();
}
/* Días de gimnasio: las sesiones de fuerza del grupo se colocan, semana a semana y en orden, en los días que la persona
   ha marcado (disponibilidad, 1 = lunes). Si hay más sesiones que días, las que sobran se quedan en su fecha.
   Una sesión que ya tiene algo registrado se queda en el día en que se hizo. */
function reubicarGym() {
  const dias = [...new Set(S.yo?.disponibilidad || [])].map(Number).filter(n => n >= 1 && n <= 7).sort((a, b) => a - b), sem = {};
  const mov = S.yo?.mov || {};
  (D.sesion || []).forEach(s => {
    s.fechaPlan = s.fechaPlan || s.fecha; s.fecha = s.fechaPlan;
    if (mov[s.id]) { s.fecha = mov[s.id]; return; } // la pasó él a otro día
    if (dias.length && s.deporte === 'fuerza' && s.grupo && s.fechaPlan) (sem[lunesDe(s.fechaPlan)] = sem[lunesDe(s.fechaPlan)] || []).push(s);
  });
  Object.entries(sem).forEach(([lun, l]) => {
    l.sort((a, b) => a.fechaPlan.localeCompare(b.fechaPlan) || String(a.id).localeCompare(String(b.id)));
    const r = l.map(s => regDe(s)), hecho = r.map(x => x?.fecha && (Object.keys(x.sets || {}).length || Object.keys(x.hecho || {}).length || x.minutos));
    const libres = dias.map(n => key(addDays(parseKey(lun), n - 1))).filter(f => !l.some((s, i) => hecho[i] && r[i].fecha === f));
    l.forEach((s, i) => { s.fecha = hecho[i] ? r[i].fecha : (libres.shift() || s.fechaPlan); });
  });
}
// El deportista cambia su PIN: el actual y el nuevo dos veces (4 cifras)
function cambiarPin() {
  const d = document.createElement('dialog'); d.className = 'preg';
  const f = (id, t) => `<label class="pinf"><span>${t}</span><input id="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off"></label>`;
  d.innerHTML = `<h3>Cambiar mi PIN</h3><p>Son 4 números. Lo usarás para entrar con tu nombre.</p>${f('pA', 'PIN actual')}${f('pN', 'PIN nuevo')}${f('pR', 'Repite el PIN nuevo')}<p class="small" id="pErr" style="color:var(--bad);margin:6px 0 0"></p>
    <div class="pregops" style="margin-top:12px"><button type="button" class="btn pri" id="pOk">Guardar PIN nuevo</button><button type="button" class="btn ghost" id="pNo">Cancelar</button></div>`;
  document.body.appendChild(d); d.onclose = () => d.remove(); d.showModal(); $('#pA').focus();
  const err = t => { $('#pErr').textContent = t; };
  $('#pNo').onclick = () => d.close();
  $('#pOk').onclick = async () => {
    const a = $('#pA').value.trim(), n = $('#pN').value.trim(), r = $('#pR').value.trim();
    if (a !== String(S.auth.pin)) return err('El PIN actual no es correcto.');
    if (!/^\d{4}$/.test(n)) return err('El PIN nuevo tiene que tener 4 números.');
    if (n !== r) return err('Los dos PIN nuevos no coinciden.');
    if (n === a) return err('Es el mismo PIN que ya tienes.');
    $('#pOk').disabled = true; err('');
    try {
      const j = await api({ a: 'cambiarPin', id: S.auth.id, pin: a, nuevo: n });
      if (!j.ok) throw new Error(j.error === 'pin' ? 'El PIN actual no es correcto.' : 'No se ha podido cambiar el PIN.');
      S.auth.pin = n; LS.set('abs2-auth', S.auth); d.close(); toast('PIN cambiado ✓');
    } catch (e) { $('#pOk').disabled = false; err(e.message && !/fetch|network/i.test(e.message) ? e.message : 'Sin conexión: inténtalo de nuevo.'); }
  };
}
document.addEventListener('click', e => { if (e.target.closest('#pinB')) cambiarPin(); });
// Aviso de la noche: «¿Has entrenado hoy?». Al abrirlo: la marca como hecha o la pasa a otro día.
async function sesionPendiente(sid) {
  const s = byId('sesion', sid); if (!s) return;
  if (hechaPor(s, S.yo)) return toast('Esa sesión ya está marcada como hecha ✓');
  const nom = '«' + (s.titulo || DEP[s.deporte]?.n || 'Sesión') + '»';
  const r = await preguntar(`¿Has hecho ${nom}?`, 'Todavía no la has marcado como hecha.', ['Sí, la hice: marcarla como hecha', 'No: pasarla a otro día', 'Ahora no']);
  if (r === 0) {
    S.ui.dia = s.fecha; if (S.tab !== 'hoy') { S.tab = 'hoy'; marcoDep(); } else renderDep();
    setTimeout(() => { const b = document.querySelector(`[data-hall="${sid}"]`); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); b?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 200);
  } else if (r === 1) pasarSesion(s);
}
async function pasarSesion(s) {
  const hoy = today(), dias = Array.from({ length: 7 }, (_, i) => addDays(hoy, i + 1));
  const ops = dias.map(f => f.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', ''));
  const i = await preguntar('¿A qué día la pasas?', '«' + (s.titulo || DEP[s.deporte]?.n || 'Sesión') + '» se moverá solo para ti.', [...ops.map(o => o[0].toUpperCase() + o.slice(1)), 'Cancelar']);
  if (i < 0 || i >= dias.length) return;
  const f = key(dias[i]);
  try {
    const j = await api({ a: 'moverSesion', id: S.auth.id, pin: S.auth.pin, ses: s.id, fecha: f });
    if (!j.ok) throw 0;
    S.yo.mov = j.mov || { ...(S.yo.mov || {}), [s.id]: f }; reubicarGym(); cacheDep(); renderDep(); toast('Sesión pasada al ' + ops[i]);
  } catch (e) { toast('Sin conexión: no se ha podido cambiar el día.'); }
}
function diasGymHTML() {
  const d = S.yo?.disponibilidad || [];
  return `<div class="gymdias"><b>Mis días de gimnasio</b><div class="chips">${DIAS.map((n, i) => `<button type="button" class="chip" data-gdia="${i + 1}" aria-pressed="${d.includes(i + 1)}">${n}</button>`).join('')}</div><small class="muted">${d.length ? 'Tus sesiones de fuerza del grupo aparecen en estos días.' : 'Marca los días que puedes ir al gimnasio y tus sesiones de fuerza se colocarán en ellos.'}</small></div>`;
}
function enlazarDiasGym(m) {
  m.querySelectorAll('[data-gdia]').forEach(b => b.onclick = async () => {
    const n = +b.dataset.gdia, l = new Set(S.yo.disponibilidad || []), antes = [...l];
    l.has(n) ? l.delete(n) : l.add(n);
    S.yo.disponibilidad = [...l].sort((a, c) => a - c);
    reubicarGym(); cacheDep(); renderDep();
    try { const j = await api({ a: 'depDias', id: S.auth.id, pin: S.auth.pin, dias: S.yo.disponibilidad }); if (!j.ok) throw 0; }
    catch (e) { S.yo.disponibilidad = antes; reubicarGym(); cacheDep(); renderDep(); toast('Sin conexión: no se han guardado tus días.'); }
  });
}
/* ---------- Seguimiento: mensajes, check-in semanal, previsto frente a hecho ---------- */
const mid = () => 'm' + uid();
const lunesDe = f => key(monday(f ? parseKey(f) : today()));
const CHECK_P = [['sueno', 'Sueño', 'muy mal', 'muy bien'], ['fatiga', 'Fatiga', 'nada', 'mucha'], ['molestias', 'Molestias o dolor', 'nada', 'mucho'], ['estres', 'Estrés', 'nada', 'mucho'], ['motivacion', 'Motivación', 'nada', 'mucha']];
const checkinMal = c => !!c && (+c.fatiga >= 4 || +c.molestias >= 4 || +c.estres >= 4 || (+c.sueno && +c.sueno <= 2) || (+c.motivacion && +c.motivacion <= 2));
const checkinDe = (dep, lun) => D.checkin.find(c => c.dep === dep && c.semana === lun);
const hashT = t => { let h = 5381; for (const ch of String(t)) h = (h * 33 + ch.charCodeAt(0)) >>> 0; return h.toString(36); };
const vistos = () => LS.get('abs2-visto', {});
const marcarVisto = ks => { const v = vistos(); ks.forEach(k => v[k] = 1); LS.set('abs2-visto', v); };
// Conversación de una sesión con una persona: sus comentarios del registro + los mensajes de los dos
function hilo(s, d, r) {
  const l = [];
  (s.bloques || []).forEach((b, bi) => (b.items || []).forEach((it, ii) => { const c = r?.coment?.[`${bi}|${ii}`]; if (c) l.push({ de: 'dep', txt: c, sobre: it.nombre, k: 'c:' + (r.id || s.id) + ':' + hashT(c) }); }));
  if (r?.nota) l.push({ de: 'dep', txt: r.nota, sobre: 'la sesión', k: 'c:' + (r.id || s.id) + ':' + hashT(r.nota) });
  D.mensaje.filter(m => m.ses === s.id && m.dep === d.id).sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '')).forEach(m => l.push({ ...m, k: m.id }));
  return l;
}
function hiloHTML(s, d, r, yo) {
  const l = hilo(s, d, r), nom = esc(String(d.nombre).split(' ')[0]);
  return `<div class="hilo">${l.length ? l.map(m => `<div class="msg ${m.de === yo ? 'mio' : ''}"><small>${m.de === 'coach' ? 'Entrenador' : nom}${m.sobre ? ' · sobre ' + esc(m.sobre) : ''}${m.origen ? ' · en ' + esc(m.origen) : ''}${m.fecha ? ' · ' + new Date(m.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</small><p>${esc(m.txt)}</p></div>`).join('')
      : `<p class="small muted" style="margin:0">${yo === 'coach' ? 'Todavía no ha escrito nada en esta sesión.' : '¿Alguna duda? Escribe aquí a tu entrenador.'}</p>`}
    <form class="msgf" data-msgf="${s.id}|${d.id}"><textarea class="com" rows="1" required placeholder="${yo === 'coach' ? 'Contestar a ' + nom + '…' : 'Escribe a tu entrenador…'}"></textarea><button class="btn sm pri">Enviar</button></form></div>`;
}
async function enviarMensaje(sid, depId, txt, yo) {
  const doc = { id: mid(), ses: sid, dep: depId, de: yo, txt, fecha: new Date().toISOString() };
  if (yo === 'coach') { guardar([{ tipo: 'mensaje', doc }]); marcarVisto([doc.id]); return; }
  D.mensaje.push(doc); marcarVisto([doc.id]); cacheDep();
  try { const j = await api({ a: 'depGuardar', id: S.auth.id, pin: S.auth.pin, docs: [{ tipo: 'mensaje', doc }] }); if (!j.ok) throw 0; toast('Enviado'); } catch (e) { toast('Sin conexión: no se ha enviado. Inténtalo luego.'); D.mensaje = D.mensaje.filter(m => m.id !== doc.id); }
}
function cacheDep() { const c = LS.get('abs2-cache', null); if (c?.modo === 'dep' && c.r) { c.r.mensajes = D.mensaje; c.r.checkins = D.checkin; if (S.yo && c.r.dep) { c.r.dep.disponibilidad = S.yo.disponibilidad || []; c.r.dep.mov = S.yo.mov || {}; } LS.set('abs2-cache', c); } }
// Lo hecho frente a lo previsto: en natación y carrera con Strava (distancia o tiempo); en fuerza, las series marcadas
function realizado(s, d) {
  const r = s.grupo ? D.registro.find(x => x.ses === s.id && x.dep === d.id) : (S.auth?.modo === 'dep' ? regDe(s) : byId('registro', s.id));
  if (s.deporte === 'fuerza') {
    let tot = 0, ok = 0; (s.bloques || []).forEach((b, bi) => (b.items || []).forEach((it, ii) => { const n = nSeries(b, it); for (let k = 0; k < n; k++) { tot++; if (r?.sets?.[`${bi}|${ii}|${k}`]?.ok) ok++; } }));
    return { tipo: 'series', tot, ok, pct: tot && (ok || r) ? ok / tot : null };
  }
  const tipos = Object.entries(DEP_STRAVA).filter(([, v]) => v === s.deporte).map(([k]) => k);
  const acts = actividadesDe(d.id, s.fecha).filter(a => tipos.includes(a.tipo));
  const plan = conEcos(s.deporte) ? ecoDe(s) : null, dist = acts.reduce((a, x) => a + (x.dist || 0), 0), mov = acts.reduce((a, x) => a + (x.mov || 0), 0);
  let pct = null;
  if (plan && acts.length) pct = plan.metros && dist ? dist / plan.metros : plan.min ? mov / 60 / plan.min : null;
  return { tipo: 'strava', plan, acts, dist, mov, pct, ecos: plan && pct !== null ? Math.round(plan.ecos * Math.min(pct, 1.5)) : null };
}
function realizadoHTML(s, d) {
  const rt = d && D.registro.find(r => r.ses === s.id && r.dep === d.id && r.t2g);
  if (rt) return `<div class="pvh"><span>Hecho en Train2Go</span><b>${rt.t2g} %</b><i class="bar"><i style="width:${Math.min(100, rt.t2g)}%"></i></i></div>`;
  const x = realizado(s, d);
  if (x.tipo === 'series') return x.tot ? `<div class="pvh"><span>Series hechas</span><b>${x.ok} de ${x.tot}</b>${x.pct !== null ? `<i class="bar"><i style="width:${Math.round(x.pct * 100)}%"></i></i><b>${Math.round(x.pct * 100)} %</b>` : ''}</div>` : '';
  if (!x.plan) return '';
  return `<div class="pvh"><span>Previsto</span><b>${ecoTxt(x.plan)} · ${fmtMin(x.plan.min)}</b>${x.acts.length ? `<span>Hecho (Strava)</span><b>${x.dist ? fmtDist(x.dist) + ' · ' : ''}${fmtMin(x.mov / 60)}${x.ecos !== null ? ` · ≈${x.ecos} ECOs` : ''}</b><i class="bar"><i style="width:${Math.min(100, Math.round(x.pct * 100))}%"></i></i><b>${Math.round(x.pct * 100)} %</b>` : '<span class="muted">Aún no hay actividad de Strava de este día</span>'}</div>`;
}
// Check-in semanal del deportista (lunes): 5 preguntas de 1 a 5
function checkinBox() {
  const lun = lunesDe(S.ui.dia), c = checkinDe(S.yo.id, lun);
  if (c || lun !== lunesDe()) return '';
  const v = S.ui.ck || (S.ui.ck = {});
  return `<section class="card list checkin"><h3>Check-in de la semana</h3><p class="small muted" style="margin:0">1 minuto: ayuda a tu entrenador a ajustar la semana.</p>
    ${CHECK_P.map(([k, n, a, b]) => `<div class="l">${n}<div class="ck5">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-ck="${k}|${i}" aria-pressed="${v[k] === i}">${i}</button>`).join('')}</div><small class="muted">1 = ${a} · 5 = ${b}</small></div>`).join('')}
    <textarea class="com" id="ckN" placeholder="¿Algo más que deba saber? (opcional)">${esc(v.nota || '')}</textarea>
    <button class="btn pri" id="ckG">Enviar check-in</button></section>`;
}
function enlazarCheckin(m) {
  m.querySelectorAll('[data-ck]').forEach(b => b.onclick = () => { const [k, i] = b.dataset.ck.split('|'); S.ui.ck[k] = +i; b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  const n = $('#ckN'); if (n) n.oninput = () => S.ui.ck.nota = n.value;
  const g = $('#ckG'); if (g) g.onclick = async () => {
    const v = S.ui.ck; if (CHECK_P.some(([k]) => !v[k])) return toast('Contesta las 5 preguntas');
    const doc = { id: S.yo.id + '~' + lunesDe(), dep: S.yo.id, semana: lunesDe(), ...v, fecha: new Date().toISOString() };
    g.disabled = true;
    try { const j = await api({ a: 'depGuardar', id: S.auth.id, pin: S.auth.pin, docs: [{ tipo: 'checkin', doc }] }); if (!j.ok) throw 0; D.checkin.push(doc); cacheDep(); S.ui.ck = null; toast('Check-in enviado. ¡Gracias!'); renderDep(); }
    catch (e) { g.disabled = false; toast('Sin conexión: inténtalo luego'); }
  };
}
/* ---------- Avisos al móvil (OneSignal) ---------- */
const enPantalla = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function cargarPush(ext) {
  if (!S.pushApp || S.pushCargado === ext) return; S.pushCargado = ext;
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  if (!document.getElementById('os-sdk')) { const sc = document.createElement('script'); sc.id = 'os-sdk'; sc.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js'; sc.defer = true; document.head.appendChild(sc); }
  const base = location.pathname.replace(/[^/]*$/, '');
  OneSignalDeferred.push(async OS => {
    try {
      if (!S.OS) await OS.init({ appId: S.pushApp, serviceWorkerPath: base.slice(1) + 'sw.js', serviceWorkerParam: { scope: base }, notifyButton: { enable: false }, allowLocalhostAsSecureOrigin: true });
      S.OS = OS; await OS.login(ext);
      OS.Notifications.addEventListener('permissionChange', () => (S.auth?.modo === 'dep' ? renderDep : renderCoach)());
    } catch (e) { console.warn('OneSignal', e); }
  });
}
function avisosBox() {
  if (!S.pushApp || !('Notification' in window || esIOS())) return '';
  if ('Notification' in window && Notification.permission !== 'default') return '';
  if (LS.get('abs2-pushNo', false)) return '';
  if (esIOS() && !enPantalla()) return `<div class="card row small"><span class="grow">🔔 Para recibir avisos en el iPhone, instala la app: botón Compartir → «Añadir a pantalla de inicio», y ábrela desde el icono.</span><button class="icon" id="pushX" aria-label="Cerrar">✕</button></div>`;
  return `<div class="card row"><span class="grow"><b>🔔 Activa los avisos</b><br><small class="muted">${S.auth?.modo === 'dep' ? 'Te avisamos cuando te toque entrenar y cuando tu entrenador te conteste.' : 'Te avisamos cuando alguien comente, mande un mensaje o tenga un check-in preocupante.'}</small></span><button class="btn sm pri" id="pushOn">Activar</button><button class="icon" id="pushX" aria-label="Ahora no">✕</button></div>`;
}
function enlazarAvisos() {
  const b = $('#pushOn'); if (b) b.onclick = async () => { if (!S.OS) return toast('Un momento, cargando…'); try { await S.OS.Notifications.requestPermission(); } catch (e) {} setTimeout(() => (S.auth?.modo === 'dep' ? renderDep : renderCoach)(), 500); };
  const x = $('#pushX'); if (x) x.onclick = () => { LS.set('abs2-pushNo', true); x.closest('.card').remove(); };
}
// Importa un archivo con deportistas y sus sesiones (p. ej. lo exportado de Train2Go): [{tipo, doc}, …]
async function importarArchivo(fi) {
  let arr;
  try { arr = JSON.parse(await fi.text()); } catch (e) { return toast('Ese archivo no se puede leer'); }
  const TIPOS = ['deportista', 'grupo', 'sesion', 'plan', 'ejercicio', 'referencia'];
  const docs = (Array.isArray(arr) ? arr : []).filter(x => x && TIPOS.includes(x.tipo) && x.doc?.id);
  if (!docs.length) return toast('El archivo no tiene deportistas ni sesiones');
  const nuevos = docs.filter(x => !byId(x.tipo, x.doc.id)), ya = docs.length - nuevos.length;
  const cuenta = t => nuevos.filter(x => x.tipo === t).length;
  const deps = nuevos.filter(x => x.tipo === 'deportista').map(x => x.doc);
  const mismoNombre = deps.filter(d => D.deportista.some(o => norm(o.nombre) === norm(d.nombre)));
  if (!nuevos.length) return toast('Ya estaba todo importado');
  const txt = `Se van a añadir ${cuenta('deportista')} deportistas y ${cuenta('sesion')} sesiones${cuenta('plan') ? `, ${cuenta('plan')} planes` : ''}${cuenta('ejercicio') ? `, ${cuenta('ejercicio')} ejercicios` : ''}${cuenta('referencia') ? `, ${cuenta('referencia')} entrenamientos escritos` : ''}.${ya ? ` ${ya} ya estaban y no se tocan.` : ''}${mismoNombre.length ? `\n\nOjo: ya hay alguien llamado ${mismoNombre.map(d => d.nombre).join(', ')}. Se creará otra ficha.` : ''}\n\n¿Importar?`;
  if (!confirm(txt)) return;
  for (let i = 0; i < nuevos.length; i += 25) guardar(nuevos.slice(i, i + 25));
  renderCoach(); toast(`Importado: ${cuenta('deportista')} deportistas y ${cuenta('sesion')} sesiones`, 3500);
}
/* ---------- Strava ---------- */
const STRAVA_LOGO = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M15.4 17.9l-2.1-4.1h-3.1l5.2 10.2 5.1-10.2h-3.1zM10.2 0L3.3 13.8h4.1l2.8-5.5 2.8 5.5h4.1z"/></svg>';
async function stravaConectar() {
  try { const j = await api({ a: 'strava', op: 'url', id: S.auth.id, pin: S.auth.pin }); if (!j.ok) return toast('El entrenador aún no ha activado Strava'); location.href = j.url; }
  catch (e) { toast('Sin conexión'); }
}
async function stravaActualizar(btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Actualizando…'; }
  try { const j = await api({ a: 'strava', op: 'sync', id: S.auth.id, pin: S.auth.pin }); if (j.ok) { D.actividad = j.actividades; S.strava = j.strava; const c = LS.get('abs2-cache', null); if (c?.r) { c.r.actividades = j.actividades; c.r.strava = j.strava; LS.set('abs2-cache', c); } toast('Strava al día'); } }
  catch (e) { toast('Sin conexión'); }
  renderDep();
}
function stravaBoxDep() {
  const st = S.strava || {};
  if (!st.configurado) return '';
  if (!st.conectado) return `<div class="card strava"><div class="row"><span class="slogo">${STRAVA_LOGO}</span><div class="grow"><b>Conecta tu Strava</b><div class="small muted">Tus entrenos (también los de Garmin si lo tienes enlazado con Strava) aparecerán solos en tu plan y los verá tu entrenador.</div></div><button class="btn sm strava-b" id="stC">Conectar</button></div></div>`;
  return `<div class="row small muted"><span class="slogo">${STRAVA_LOGO}</span><span class="grow">Strava conectado${st.nombre ? ' · ' + esc(st.nombre) : ''}</span><button class="btn sm ghost" id="stA">Actualizar</button></div>`;
}
function enlazarStravaDep() {
  const c = $('#stC'); if (c) c.onclick = stravaConectar;
  const a = $('#stA'); if (a) a.onclick = () => stravaActualizar(a);
  const d = $('#stD'); if (d) d.onclick = async () => { if (!confirm('¿Desconectar Strava? Dejarán de llegar tus entrenos.')) return; await api({ a: 'strava', op: 'desconectar', id: S.auth.id, pin: S.auth.pin }); S.strava.conectado = false; renderDep(); };
}
// Entrenador: trae lo nuevo de Strava de todos los conectados (sin bloquear la pantalla)
async function stravaSyncCoach(forzar) {
  try {
    const j = await api({ a: 'coach', op: 'stravaSync', clave: S.auth.clave, forzar: forzar ? 1 : 0 });
    if (!j.ok) return; D.actividad = j.actividad || []; S.stravaE = j.estado;
    LS.set('abs2-cache', { modo: 'coach', datos: D });
    if (['inicio', 'cal', 'dep'].includes(S.tab) && !$('#ed')?.open) renderCoach();
    if (forzar) toast(j.nuevas ? `${j.nuevas} actividades nuevas de Strava` : 'Strava al día');
  } catch (e) {}
}
// Enlace personal: quien lo abre crea su propio perfil con su PIN (sin grupo). Se puede cambiar para anular el anterior.
async function enlaceAlta(nuevo) {
  let j; try { j = await api({ a: 'coach', op: 'altaCodigo', clave: S.auth.clave, nuevo: nuevo ? 1 : 0 }); } catch (e) { return toast('Sin conexión'); }
  if (!j.ok) return toast('Actualiza el Apps Script para usar el enlace de alta');
  const url = `${location.origin}${location.pathname.replace(/index\.html$/, '')}?alta=${encodeURIComponent(j.codigo)}`;
  abrirEd('Enlace para nuevos deportistas', `<div class="card list">
    <p style="margin:0">Mándale este enlace a quien quieras (por WhatsApp, por ejemplo). Al abrirlo escribe su nombre, elige su PIN de 4 cifras y crea su propio perfil. No tienes que darle de alta tú.</p>
    <div class="row"><input class="f mono grow" readonly value="${esc(url)}" id="aUrl" style="min-width:0"><button class="btn pri" id="aCp">Copiar</button>${navigator.share ? '<button class="btn" id="aSh">Compartir</button>' : ''}</div>
    <p class="small muted" style="margin:0">Cuando alguien se registre te llegará un aviso y aparecerá en Deportistas y en Inicio («sin plan»). Desde su ficha le pones grupo o le asignas sesiones. Para unir a alguien directamente a un grupo, usa el enlace del grupo (pestaña Grupos).</p>
    <button class="btn sm danger" id="aNew">Cambiar el enlace (el anterior deja de funcionar)</button></div>`, null, 'Cerrar');
  $('#aUrl').onfocus = e => e.target.select();
  $('#aCp').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); } catch (e) { $('#aUrl').select(); } };
  const sh = $('#aSh'); if (sh) sh.onclick = () => navigator.share({ title: 'ABS Entrenamiento', text: 'Crea tu perfil en ABS Entrenamiento con este enlace:', url }).catch(() => {});
  $('#aNew').onclick = () => { if (confirm('¿Crear un enlace nuevo? El que ya enviaste dejará de servir para darse de alta (quien ya tiene perfil sigue entrando igual).')) { cerrarEd(); enlaceAlta(true); } };
}
function configAvisos() {
  const e = S.pushE || {}, base = location.pathname.replace(/[^/]*$/, '');
  const estado = !('Notification' in window) ? (esIOS() && !enPantalla() ? 'En el iPhone, instala primero la app en la pantalla de inicio y ábrela desde el icono.' : 'Este navegador no admite avisos.') : Notification.permission === 'granted' ? '✓ Este dispositivo recibe avisos.' : Notification.permission === 'denied' ? 'Los avisos están bloqueados en este navegador: actívalos en sus ajustes.' : 'Este dispositivo aún no recibe avisos.';
  abrirEd('Avisos al móvil', `<div class="card list">
    <p class="small" style="margin:0">Avisos que se mandan solos: a cada deportista, cada mañana a las 8 lo que le toca (y los lunes, que rellene el check-in) y cuando le contestas; a ti, cuando alguien comenta, te escribe, se une a un grupo o tiene un check-in preocupante.</p>
    ${e.appId && e.conClave ? '<p class="small" style="margin:0"><b>✓ Cuenta de OneSignal ya conectada.</b> No tienes que crear nada: solo activa los avisos en este móvil (arriba).</p><details><summary class="small muted">Configuración (ya hecha)</summary>' : ''}
    <ol class="small" style="margin:0;padding-left:18px;line-height:1.6">
      <li>Crea una cuenta gratuita en <a href="https://onesignal.com" target="_blank" rel="noopener">onesignal.com</a> → <b>New App/Website</b> → plataforma <b>Web</b>.</li>
      <li>Integración <b>Typical Site</b>. Site URL: <b class="mono">${esc(location.origin)}</b>. Activa «Auto Resubscribe».</li>
      <li>En <b>Advanced → Service worker</b>, activa la personalización: ruta <b class="mono">${esc(base)}</b>, archivo <b class="mono">sw.js</b> (en los dos campos) y alcance <b class="mono">${esc(base)}</b>.</li>
      <li>En <b>Settings → Keys &amp; IDs</b>, copia el <b>App ID</b> y crea una <b>API Key</b> (REST). Pégalos aquí.</li>
      <li>En el editor del Apps Script, ejecuta una vez <b class="mono">instalarAvisos</b> para el aviso diario de las 8:00.</li>
    </ol>
    <div class="grid2"><label class="l">App ID<input class="f mono" id="pAp" value="${esc(e.appId || '')}"></label><label class="l">API Key (REST)<input class="f mono" id="pKe" type="password" placeholder="${e.conClave ? 'Guardada · escribe para cambiarla' : ''}"></label></div>
    <small class="muted">La API Key se guarda en el Apps Script, no en la hoja.</small>${e.appId && e.conClave ? '</details>' : ''}</div>
    <div class="card list"><b>Este dispositivo</b><p class="small" style="margin:0">${estado}</p><div class="row">${'Notification' in window && Notification.permission === 'default' && e.appId ? '<button class="btn sm pri" id="pOn">Activar avisos aquí</button>' : ''}${e.appId && e.conClave ? '<button class="btn sm" id="pTe">Mandarme un aviso de prueba</button>' : ''}</div></div>`,
    () => {
      const appId = $('#pAp').value.trim(), k = $('#pKe').value.trim();
      if (!appId) return toast('Falta el App ID'), false;
      api({ a: 'coach', op: 'pushConfig', clave: S.auth.clave, appId, key: k }).then(j => { if (j.ok) { S.pushE = j.estado; S.pushApp = appId; cargarPush('coach'); toast('Avisos activados'); } else toast('No se ha podido guardar'); }).catch(() => toast('Sin conexión'));
    });
  // Si ya está configurado, lo primero que se ve es «Este dispositivo» (activar y probar)
  if (e.appId && e.conClave) { const dv = [...document.querySelectorAll('#edBody .card')].find(c => c.querySelector('#pOn,#pTe') || /^Este dispositivo/.test(c.textContent.trim())); if (dv) $('#edBody').prepend(dv); }
  const on = $('#pOn'); if (on) on.onclick = async () => { cargarPush('coach'); for (let i = 0; i < 20 && !S.OS; i++) await new Promise(r => setTimeout(r, 300)); if (!S.OS) return toast('No se ha podido cargar el servicio de avisos'); await S.OS.Notifications.requestPermission(); cerrarEd(); configAvisos(); };
  const te = $('#pTe'); if (te) te.onclick = async () => { const j = await api({ a: 'coach', op: 'pushPrueba', clave: S.auth.clave }).catch(() => ({})); toast(j.ok ? (j.r === 200 ? 'Aviso enviado' : 'Respuesta de OneSignal: ' + j.r) : 'No se ha podido enviar'); };
}
function configStrava() {
  const e = S.stravaE || {};
  const con = Object.entries(e.conectados || {});
  abrirEd('Strava', `<div class="card list">
    <p class="small" style="margin:0">Así llegan los entrenos de Strava (y de Garmin, si cada deportista enlaza Garmin con Strava) al plan de cada uno.</p>
    <ol class="small" style="margin:0;padding-left:18px;line-height:1.6">
      <li>Entra en <a href="https://www.strava.com/settings/api" target="_blank" rel="noopener">strava.com/settings/api</a> con tu cuenta y crea una aplicación (pide tener Strava de pago).</li>
      <li>Nombre: <b>ABS Entrenamiento</b> · Categoría: <b>Training</b> · Sitio web: <span class="mono">${esc(location.origin + location.pathname)}</span></li>
      <li>Dominio de devolución de llamada de autorización: <b class="mono">script.google.com</b></li>
      <li>Copia aquí el <b>ID de cliente</b> y el <b>secreto de cliente</b>.</li>
      <li>Al principio solo te deja conectar tu cuenta: en la misma página puedes subir a 10 deportistas. Para más, hay que pedir revisión a Strava.</li>
    </ol>
    <div class="grid2"><label class="l">ID de cliente<input class="f mono" id="sId" value="${esc(e.id || '')}" inputmode="numeric"></label>
    <label class="l">Secreto de cliente<input class="f mono" id="sSe" type="password" placeholder="${e.conSecreto ? 'Guardado · escribe para cambiarlo' : ''}"></label></div>
    <small class="muted">Se guardan en el Apps Script, no en la hoja.</small></div>
    <div class="card list"><h3>Conectados (${con.length})</h3>${con.length ? con.map(([id, x]) => `<div class="row"><b class="grow">${esc(byId('deportista', id)?.nombre || id)}</b><small class="muted">${esc(x.nombre || '')}${x.ult ? ' · ' + new Date(x.ult * 1000).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</small></div>`).join('') : '<small class="muted">Nadie todavía. Cada deportista pulsa «Conectar Strava» en su app, o le mandas su enlace desde su ficha.</small>'}
    ${con.length ? '<button class="btn sm" id="sSy">Traer actividades ahora</button>' : ''}</div>`,
    () => {
      const id = $('#sId').value.trim(), secret = $('#sSe').value.trim();
      if (!id) return toast('Falta el ID de cliente'), false;
      if (!secret && !e.conSecreto) return toast('Falta el secreto de cliente'), false;
      api({ a: 'coach', op: 'stravaConfig', clave: S.auth.clave, id, secret }).then(j => { if (j.ok) { S.stravaE = j.estado; toast('Strava activado'); } else toast('No se ha podido guardar'); }).catch(() => toast('Sin conexión'));
    });
  const sy = $('#sSy'); if (sy) sy.onclick = () => { cerrarEd(); stravaSyncCoach(true); };
}
const TABS_D = [['hoy', 'Hoy'], ['semana', 'Semana'], ['micarga', 'Mi carga']];
function marcoDep() {
  S.tab = TABS_D.some(t => t[0] === S.tab) ? S.tab : 'hoy';
  S.ui.dia = S.ui.dia || key(today());
  const g = (S.yo.grupos || []).map(x => byId('grupo', x)?.nombre).filter(Boolean)[0];
  document.body.innerHTML = `<header class="hero dep"><div class="top"><div class="logo">ABS</div><div class="who"><b>${esc(S.yo.nombre)}</b><span>${esc(g || 'ABS Entrenamiento')}</span></div><button class="out refr" id="pinB" title="Cambiar mi PIN" aria-label="Cambiar mi PIN"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="3.5"/><path d="M10 13l8-8M15 8l3 3M17 6l2 2"/></svg></button><button class="out refr" id="refr" title="Actualizar la app" aria-label="Actualizar la app"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg></button><button class="out" id="out">Salir</button></div>
    <p class="tag">Cada repetición cuenta.</p>
    <nav class="seg">${TABS_D.map(([k, n]) => `<button type="button" data-tab="${k}" aria-pressed="${S.tab === k}">${n}</button>`).join('')}</nav></header><main id="main" class="narrow"></main>
    <nav class="bbar" aria-label="Secciones">${TABS_D.map(([k, n]) => `<button type="button" data-tab="${k}" aria-pressed="${S.tab === k}">${ico(k)}<span>${n}</span></button>`).join('')}</nav>${dialogs()}`;
  $('#out').onclick = salir;
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; marcoDep(); });
  setupDialogs();
  renderDep();
}
function renderDep() {
  const m = $('#main');
  if (S.tab === 'hoy') vDia(m);
  else if (S.tab === 'semana') vSemanaDep(m);
  else vCargaDep(m, S.yo, true);
}
function vSemanaDep(m) {
  const lun = monday(parseKey(S.ui.dia));
  m.innerHTML = `<div class="stepper"><button id="pw" aria-label="Semana anterior">‹</button><div class="d"><b>${fmtD(lun)} – ${fmtD(addDays(lun, 6))}</b><span>Toca un ejercicio para ver detalles</span></div><button id="nw" aria-label="Semana siguiente">›</button></div>
    ${diasGymHTML()}
    <div class="wplan">${[0, 1, 2, 3, 4, 5, 6].map(i => {
      const d = addDays(lun, i), k = key(d), ss = D.sesion.filter(s => s.fecha === k);
      const esHoy = k === key(today());
      return `<div class="wpday ${esHoy ? 'today' : ''}" data-wpk="${k}"><div class="wpdh"><span>${DIAS[i]}</span><b>${d.getDate()}</b></div>
        ${ss.length ? ss.map(s => sesionCompacta(s)).join('') : actividadesDe(S.yo.id, k).length ? '' : '<div class="wprest">Descanso</div>'}
        ${actividadesDe(S.yo.id, k).map(a => `<div class="wpact">${actMini(a)}</div>`).join('')}</div>`;
    }).join('')}</div>`;
  $('#pw').onclick = () => { S.ui.dia = key(addDays(lun, -7)); renderDep(); };
  $('#nw').onclick = () => { S.ui.dia = key(addDays(lun, 7)); renderDep(); };
  enlazarDiasGym(m);
  // Tap en día header → abrir ese día completo
  m.querySelectorAll('[data-wpk]').forEach(d => d.querySelector('.wpdh').onclick = () => { S.ui.dia = d.dataset.wpk; S.tab = 'hoy'; marcoDep(); });
  // Tap en ejercicio → abrir el día
  m.querySelectorAll('[data-wpex]').forEach(b => { b.onclick = () => { S.ui.dia = b.closest('[data-wpk]').dataset.wpk; S.tab = 'hoy'; marcoDep(); }; });
}
function sesionCompacta(s) {
  const c = DEP[s.deporte]?.c, r = regDe(s) || {};
  let tot = 0, hech = 0;
  (s.bloques || []).forEach((b, bi) => (b.items || []).forEach((it, ii) => {
    if (s.deporte === 'fuerza') { const n = nSeries(b, it); for (let k = 0; k < n; k++) { tot++; if (r.sets?.[`${bi}|${ii}|${k}`]?.ok) hech++; } }
    else { tot++; if (r.hecho?.[`${bi}|${ii}`]) hech++; }
  }));
  const pct = tot ? Math.round(hech / tot * 100) : 0;
  // Cada bloque con su nombre y debajo sus ejercicios
  const items = (s.bloques || []).filter(b => (b.items || []).length).map((b, bi0) => { const bi = s.bloques.indexOf(b); return `<div class="wpblk"><div class="wpbh">${esc(b.nombre || 'Bloque ' + (bi + 1))}${b.circuito ? ' · ↻ circuito' : ''}</div>${(b.items || []).map((it, ii) => itemCompacto(s, b, bi, ii, it, r)).join('')}</div>`; });
  return `<div class="wpses" style="--c:${c}"><div class="wpsh"><i></i><b>${esc(s.titulo || DEP[s.deporte]?.n)}</b>${s.duracion ? `<small>${s.duracion}'</small>` : ''}${conEcos(s.deporte) && ecoDe(s) ? `<small class="mono">${ecoTxt(ecoDe(s))}</small>` : ''}${pct ? `<small class="wpok">${pct}%</small>` : ''}</div>
    ${esNatDoc(s) ? `<button class="wpex wpdoc" data-wpex="1">${natDoc(s, true)}</button>` : `<div class="wpitems">${items.join('')}</div>`}</div>`;
}
function itemCompacto(s, b, bi, ii, it, r) {
  const chips = [];
  // Solo series, repeticiones y RPE
  if (s.deporte === 'fuerza') {
    const n = nSeries(b, it); chips.push(n + (b.circuito ? (n === 1 ? ' vuelta' : ' vueltas') : (n === 1 ? ' serie' : ' series')));
    if (it.reps) chips.push(it.reps + ' reps');
  } else {
    if (it.series) chips.push(it.series + (+it.series === 1 ? ' serie' : ' series'));
    if (it.reps) chips.push(it.reps + ' reps');
  }
  if (it.rpe) chips.push(/^\d/.test(it.rpe) ? 'RPE ' + it.rpe : it.rpe);
  const done = s.deporte === 'fuerza' ? Array.from({ length: nSeries(b, it) }, (_, k) => r.sets?.[`${bi}|${ii}|${k}`]?.ok).every(Boolean) && nSeries(b, it) > 0 : !!r.hecho?.[`${bi}|${ii}`];
  if (!it.nombre && it.texto && s.deporte !== 'fuerza') { const d = it.dist ? (s.deporte === 'natacion' ? it.dist + ' m' : it.dist) : ''; if (d && !chips.includes(d)) chips.unshift(d); }
  return `<button class="wpex ${done ? 'done' : ''}" data-wpex="1"><span class="wpn">${tareaDe(it, s.deporte).tit}</span>${chips.length ? `<span class="wpc">${chips.map(c => esc(c)).join(' · ')}</span>` : ''}</button>`;
}
function vDia(m) {
  const dia = parseKey(S.ui.dia), lun = monday(dia);
  const ss = D.sesion.filter(s => s.fecha === S.ui.dia);
  m.innerHTML = `<div class="days">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(lun, i), k = key(d), l = D.sesion.filter(s => s.fecha === k); return `<button data-dia="${k}" aria-pressed="${k === S.ui.dia}" aria-label="${fmtLong(d)}">${DIAS[i]}<b>${d.getDate()}</b><span class="dots">${l.map(s => `<i style="--c:${DEP[s.deporte]?.c}"></i>`).join('')}</span></button>`; }).join('')}</div>
    <div class="datenav"><button id="pw" aria-label="Día anterior">‹</button><b>${fmtLong(dia)}</b>${S.ui.dia !== key(today()) ? '<button class="hoyb" id="hoy">Hoy</button>' : '<span class="hoyb on" id="hoy">Hoy</span>'}<button id="nw" aria-label="Día siguiente">›</button></div>
    <button type="button" class="vsem" id="vsem">📅 Ver la semana</button>
    ${ss.length ? ss.map(s => sesionDep(s)).join('') : `<div class="empty">${fmtLong(dia)}<br>No tienes sesión programada.</div>`}
    ${avisosBox()}${novedadesDep()}${respuestasNuevas()}${checkinBox()}
    ${stravaBoxDep()}
    ${actividadesDe(S.yo.id, S.ui.dia).length ? `<section class="list"><div class="bh"><i style="--c:#fc4c02"></i>Hecho · Strava</div>${actividadesDe(S.yo.id, S.ui.dia).map(actCard).join('')}</section>` : ''}
${bannerInstalar()}
    <p class="sync" id="sync">${esc(S.ui.sync || '')}</p>`;
  m.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => { S.ui.dia = b.dataset.dia; renderDep(); });
  enlazarInstalar(); enlazarStravaDep(); enlazarCheckin(m); enlazarAvisos();
  m.querySelectorAll('[data-irs]').forEach(b => b.onclick = () => { S.ui.dia = b.dataset.irs; renderDep(); setTimeout(() => document.querySelector('.hilo')?.scrollIntoView({ block: 'center' }), 50); });
  m.querySelectorAll('[data-msgf]').forEach(f => f.onsubmit = async e => { e.preventDefault(); const t = f.querySelector('textarea'), txt = t.value.trim(); if (!txt) return; const [sid, did] = f.dataset.msgf.split('|'); t.value = ''; await enviarMensaje(sid, did, txt, 'dep'); const y = scrollY; renderDep(); scrollTo(0, y); });
  // Flechas: día anterior / siguiente (también deslizando el dedo sobre la sesión)
  const irDia = n => { S.ui.dia = key(addDays(dia, n)); renderDep(); scrollTo(0, 0); };
  $('#pw').onclick = () => irDia(-1);
  $('#nw').onclick = () => irDia(1);
  $('#hoy').onclick = () => { S.ui.dia = key(today()); renderDep(); };
  $('#vsem').onclick = () => { S.tab = 'semana'; marcoDep(); scrollTo(0, 0); };
  let x0 = null, y0 = null;
  m.ontouchstart = e => { if (e.target.closest('input,textarea,button,.tv,.thumb')) { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; };
  m.ontouchend = e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) irDia(dx < 0 ? 1 : -1); };
  enlazarSesionDep(m);
}
const reg = sid => { const s = byId('sesion', sid); let r = regDe(s); if (!r) { r = { id: rid(s), ses: sid, dep: S.yo?.id, fecha: s.fecha, sets: {}, hecho: {}, coment: {} }; D.registro.push(r); } r.sets = r.sets || {}; r.hecho = r.hecho || {}; r.coment = r.coment || {}; return r; };
const repsDe = (it, k) => { const p = String(it.reps || '').split(/\s*[-·]\s*/).filter(Boolean); return p.length > 1 ? (p[k] ?? p[p.length - 1]) : (it.reps || ''); };
const nSeries = (b, it) => { const p = String(it.reps || '').split(/\s*[-·]\s*/).filter(Boolean); return +it.series || +b.series || (p.length > 1 ? p.length : 1); };
// Respuestas del entrenador que el deportista aún no ha visto
function respuestasNuevas() {
  const v = vistos(), l = D.mensaje.filter(m => m.de === 'coach' && !v[m.id]);
  if (!l.length) return '';
  const ss = [...new Set(l.map(m => m.ses))];
  return `<div class="card aviso"><b>💬 Tu entrenador te ha contestado</b>${ss.map(id => { const s = byId('sesion', id); return s ? `<button class="lnk" data-irs="${s.fecha}">${esc(s.titulo || DEP[s.deporte]?.n)} · ${fmtD(parseKey(s.fecha))}</button>` : ''; }).join('')}</div>`;
}
/* Sesión de natación como una hoja de entreno: título de cada parte en negrita, una tarea por línea, los detalles de cada
   tarea con viñetas, la intensidad en español con su % y en su color, y los kilómetros al final */
const SEC_ES = [[/^\s*(?:warm[\s-]*up|calentamiento)\b/i, 'Calentamiento'], [/^\s*(?:main[\s-]*set|serie principal|parte principal)\b/i, 'Serie principal'], [/^\s*(?:warm[\s-]*down|cool[\s-]*down|swim[\s-]*down|vuelta a la calma)\b/i, 'Vuelta a la calma'], [/^\s*pre[\s-]*set\b/i, 'Pre-serie']];
const esNatDoc = s => s?.deporte === 'natacion' && (s.bloques || []).some(b => (b.items || []).some(it => it.texto));
/* Resumen de una tarea de natación: repeticiones y distancia, qué se nada, intensidades y material.
   El texto completo sale al tocar la tarea. */
const MAT_NAT = [[/aletas|\bfins?\b/i, 'aletas'], [/palas|paddles|padds/i, 'palas'], [/pull[\s-]?bo[uy]{1,2}|pullboy|pull[\s-]?buoy/i, 'pull-buoy'], [/\btubo\b|snorkel/i, 'tubo'], [/tabla|kick\s?board|\bboard\b/i, 'tabla'], [/paraca[ií]das|\bchute\b/i, 'paracaídas'], [/\bgomas?\b|\bbandas?\b/i, 'goma'], [/\bsox\b|calcetines/i, 'calcetines'], [/loofah/i, 'loofah']];
const QUE_NAT = [[/\bIM\b|estilos/i, 'estilos'], [/patada|\bkick\b|\bpies\b/i, 'patada'], [/\bpull\b/i, 'pull'], [/t[eé]cnica|drill|\bTEC\b/i, 'técnica'], [/remada|scull/i, 'remada'], [/subacu[aá]tico|\bUW[KF]?\b|submarino/i, 'subacuático'], [/salidas?\b|\bstarts?\b/i, 'salidas'], [/virajes?\b|\bturns?\b/i, 'virajes'], [/mariposa|\bfly\b/i, 'mariposa'], [/espalda|\bback\b/i, 'espalda'], [/braza|breast/i, 'braza'], [/crol|\bfree\b|\bfr\b/i, 'crol']];
function resumenTarea(tit, det, dist) {
  const t0 = glosa(tit).trim(), todo = glosa([tit, ...det].join('\n')), x = '×';
  let rep = '', m;
  if ((m = t0.match(/^(\d+)\s*[x×]\s*\(([^)]{1,40})\)?/))) rep = `${m[1]} ${x} (${m[2].replace(/\s*[x×]\s*/g, x).replace(/\s+/g, ' ').trim()})`;
  else if ((m = t0.match(/^(\d+(?:\s*[x×]\s*\d+)+)/))) rep = m[1].replace(/\s*[x×]\s*/g, ` ${x} `);
  else if ((m = t0.match(/^(\d+)\s*(?:rounds?|rondas?|veces|vueltas|[x×])\s*:?\s*$/i)) || (m = t0.match(/^(\d+)\s*(?:rounds?|rondas?)\b/i))) {
    const dentro = det.map(l => (glosa(l).trim().match(/^(\d+\s*[x×]\s*\d+|\d{2,4})(?=\D|$)/) || [])[1]).filter(Boolean).slice(0, 3).map(v => v.replace(/\s*[x×]\s*/, x));
    rep = `${m[1]} ${+m[1] === 1 ? 'ronda' : 'rondas'}${dentro.length ? ': ' + dentro.join(' + ') : ''}`;
  } else if ((m = t0.match(/^(\d{2,4})(?=\D|$)/))) rep = m[1];
  const dm = +dist || 0, metros = dm && rep && !/^\d+$/.test(rep) && String(dm) !== rep ? `${dm.toLocaleString('es-ES')} m` : '';
  if (/^\d+$/.test(rep)) rep += ' m';
  const que = QUE_NAT.filter(([re]) => re.test(todo)).map(([, n]) => n).filter((n, i, a) => !(n === 'crol' && a.length > 1)).slice(0, 2);
  const ints = [], vistos = new Set();
  todo.replace(INT_RE, (mm, a, zn, rz, kw, off, all) => { const k = (zn || rz || kw || '').toLowerCase().replace(/\s/g, ''); if (zn && /^suave$/i.test(zn) && /muy\s*$/i.test(all.slice(0, off + a.length)) && /(a[123]|pae|r[124]00|fuerte)/i.test(all)) return mm; if (!vistos.has(k)) { vistos.add(k); ints.push(zn || rz || kw); } return mm; });
  const mat = MAT_NAT.filter(([re]) => re.test(todo)).map(([, n]) => n);
  return { rep: rep || t0.replace(/\(@[^)]*\)?/g, '').replace(/[:.]\s*$/, '').trim().split(/\s+/).slice(0, 5).join(' '), metros, que, ints, mat };
}
function natDoc(s, mini) {
  const ln = x => lineaHTML(x.charAt(0).toUpperCase() + x.slice(1), 'natacion', 'color');
  // Separa el texto de cada ítem en tareas: { tit, det: [líneas de detalle] }
  const tareas = it => {
    const ls = String(it.texto || '').replace(/\r/g, '').split('\n'), out = [];
    const variasT = !it.una && !tareaDe(it, 'natacion').tit;
    let dentro = false, previa = false;
    ls.forEach(l => {
      const x = l.trim().replace(/^[-•*·–]\s+/, '');
      if (!x) { dentro = previa = false; return; }
      const num = /^\d+\)\s/.test(x), vin = /^\s*[-•*·–]\s+/.test(l) || num || /^\s{2,}/.test(l);
      if (out.length && (vin || (dentro && /^\d/.test(x)) || (previa && (!variasT || !/^\d/.test(x))))) { out.at(-1).det.push({ x, num }); if (/:$/.test(x)) dentro = true; return; }
      out.push({ tit: x, det: [] }); dentro = esCab(x); previa = true;
    });
    if (out.length === 1 && it.dist) out[0].dist = it.dist;
    return out;
  };
  // Como una hoja de entreno: la tarea en su línea y, debajo y sangrado, lo que va dentro; todo visible, sin desplegar
  // «6x50 (aletas): 1 técnica + 1 nado» → «6x50 (aletas)» y debajo, sangrado, «1 técnica» / «1 nado» (como en una hoja de entreno)
  const partir = (x, sep) => { const out = []; let d = 0, cur = ''; for (let i = 0; i < x.length; i++) { const c = x[i]; if (c === '(' || c === '[') d++; if (c === ')' || c === ']') d--; if (!d && x.startsWith(sep, i)) { out.push(cur.trim()); cur = ''; i += sep.length - 1; continue; } cur += c; } out.push(cur.trim()); return out.filter(Boolean); };
  const abrir = t => {
    if (t.det.length) return t;
    const mm = t.tit.match(/^(\d+\s*[x×]?\s*\d*[^:]*?):\s+(.+)$/); if (!mm) return t;
    for (const sep of [' · ', ' + ']) { const ps = partir(mm[2], sep); if (ps.length >= 2 && ps.every(x => /^\d/.test(x))) return { ...t, tit: mm[1], det: ps.map(x => ({ x })) }; }
    return t;
  };
  // Propuesta A: repeticiones en columna a la izquierda; qué se nada, intervalo e intensidad a la derecha; detalles sangrados debajo
  const REP_RE = /^(\d+\s*[x×]\s*\d+(?:\s*[x×]\s*\d+)*|\d+\s*[x×](?=\s*[(\[]|\s*$|\s*:)|\d{2,4}(?=\D|$))\s*:?\s*(.*)$/i;
  /* Presentación como gorg: cada parte en su tarjeta numerada con metros por intensidad; cada serie en su fila
     (repeticiones · qué se nada · etiqueta de la intensidad en su color); las vueltas («2 ×») agrupan sus series.
     En el calendario (mini): parte en mayúsculas y cada serie con un punto del color de su intensidad. Arriba, el perfil
     de la sesión: una barra por serie, ancha según los metros y alta según la intensidad. */
  const ORD = ZONAS_NAT.map(([k]) => k), NOMZ = Object.fromEntries(ZONAS_NAT);
  const zonaTxt = x => { const g = glosa(x); let k = zonaNat(' ' + g); if (!k) { INT_RE.lastIndex = 0; g.replace(INT_RE, (mm, a, zn, rz, kw) => { if (!k && kw) k = zonaSin(kw) || ''; return mm; }); } if (!k && /t[eé]cnica|\bTEC\b|drill/i.test(g)) k = 'tec'; return k; };
  const quitarZ = x => { const y = quitarZ0(x); return /[a-záéíóúñ]{3}/i.test(y.replace(/@\S*/g, '')) ? y : glosa(x).trim(); };
  const quitarZ0 = x => glosa(x).replace(/(^|[\s(,;·-])(suave|a[123]|pae|r400|r200|r100|fuerte|R\s?[0-6](?:\s?\+|p\b)?)(?![a-z0-9áéíóúñ])(\s*\d{2,3}\s*-\s*\d{2,3}\s*%)?/gi, '$1').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.;:)])/g, '$1').replace(/^[\s,;:·-]+|[\s,;:·-]+$/g, '');
  const metrosRep = rep => { const ns = String(rep).split('×').map(x => parseInt(x, 10)).filter(n => !isNaN(n)); return ns.length > 1 ? ns.reduce((a, b) => a * b, 1) : ns[0] >= 25 ? ns[0] : 0; };
  const fmtM = n => n ? String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' m' : '';
  const repM = rep => rep && !/×\s*$/.test(rep) && !/\bm$/.test(rep) ? rep + ' m' : rep;
  const partirRep = x => { const mm = glosa(x).match(REP_RE); let rep = mm ? mm[1].replace(/\s*[x×]\s*/g, ' × ').trim() : '', resto = mm ? mm[2] : glosa(x); if (/^\(.*\)$/.test(resto.trim())) resto = resto.trim().slice(1, -1); return { rep, resto }; };
  // Una tarea → { tipo: 'serie' | 'grupo', … } con sus metros y su intensidad
  const pieza = t0 => {
    const t = abrir(t0), { rep, resto } = partirRep(t.tit);
    const nV = (t.tit.match(/^(\d+)\s*(?:[x×]|rounds?|rondas?|veces|vueltas)\s*[:(\[]?\s*$/i) || t.tit.match(/^(\d+)\s*[x×]\s*[(\[]/) || [])[1];
    const detSon = t.det.length && t.det.every(d => /^\d/.test(glosa(d.x).trim()));
    if (nV && detSon) {
      const filas = t.det.map(d => { const p = partirRep(d.x); return { rep: p.rep, txt: quitarZ(p.resto), z: zonaTxt(d.x), m: metrosRep(p.rep) }; });
      const vuelta = filas.reduce((a, f) => a + f.m, 0), extra = quitarZ(resto.replace(/^[(\[:]\s*|[)\]]\s*$/g, ''));
      return { tipo: 'grupo', n: +nV, filas, vuelta, m: +t.dist || vuelta * +nV, txt: extra };
    }
    const m = +t.dist || metrosRep(rep);
    return { tipo: 'serie', rep, txt: quitarZ(resto), det: t.det.map(d => quitarZ(d.x)).filter(Boolean), z: zonaTxt([t.tit, ...t.det.map(d => d.x)].join(' ')), m };
  };
  const pill = z => z ? `<b class="gzp" data-z="${z}">${z === 'tec' ? 'Téc' : esc(NOMZ[z] || '')}</b>` : '<span></span>';
  const dot = z => `<i class="gzd" data-z="${z || ''}"></i>`;
  const edA = f => mini && s.id && f.k ? ` data-ed="${s.id}|${f.k}"` : '';
  const filaHTML = f => mini
    ? `<p class="gzm"${edA(f)}>${dot(f.z)}<span><b>${esc(repM(f.rep))}</b> ${ln(f.txt || '')}${(f.det || []).length ? ' · ' + f.det.map(ln).join(' · ') : ''}</span></p>`
    : `<div class="gzr"><span class="gzr-r">${esc(repM(f.rep))}</span><span class="gzr-d">${f.txt ? ln(f.txt) : ''}${(f.det || []).length ? `<small>${f.det.map(ln).join('<br>')}</small>` : ''}</span>${pill(f.z)}</div>`;
  const piezaHTML = p => p.tipo === 'serie' ? filaHTML(p) : mini
    ? `<p class="gzm gzv"${edA(p)}><b>${p.n} ×</b>${p.txt ? ' ' + ln(p.txt) : ''}</p><div class="gzin">${p.filas.map(filaHTML).join('')}</div>`
    : `<div class="gzg"><div class="gzgh"><span>${p.n} ×${p.vuelta ? ' · ' + fmtM(p.vuelta) + ' por vuelta' : ''}${p.txt ? ' · ' + ln(p.txt) : ''}</span><b>${fmtM(p.m)}</b></div>${p.filas.map(filaHTML).join('')}</div>`;
  // Metros por intensidad de una lista de piezas (las vueltas cuentan n veces)
  const porZona = ps => { const o = {}; ps.forEach(p => (p.tipo === 'serie' ? [[p, 1]] : p.filas.map(f => [f, p.n])).forEach(([f, k]) => { if (f.m) o[f.z || ''] = (o[f.z || ''] || 0) + f.m * k; })); return o; };
  const zonasTxt = o => ['tec', ...ORD].filter(z => o[z]).sort((a, b) => o[b] - o[a]).map(z => `<span class="gzt" data-z="${z}">${z === 'tec' ? 'Téc' : esc(NOMZ[z])} ${fmtM(o[z])}</span>`).join(' · ');
  const perfil = ps => { const bs = []; ps.forEach(p => (p.tipo === 'serie' ? [p] : Array.from({ length: Math.min(p.n, 4) }, () => p.filas).flat()).forEach(f => bs.push(f))); const tot = bs.reduce((a, f) => a + (f.m || 0), 0); if (!tot || bs.length < 2) return ''; return `<div class="gzp0" aria-hidden="true">${bs.map(f => { const i = f.z === 'tec' ? 2 : Math.max(0, ORD.indexOf(f.z)); return `<i data-z="${f.z || ''}" style="flex:${Math.max(f.m || 25, 25)} 1 0;height:${18 + i * 10}%"></i>`; }).join('')}</div>`; };
  const secs = (s.bloques || []).map((b, bi) => [b, bi]).filter(([b]) => (b.items || []).length).map(([b, bi]) => {
    const nom = SEC_ES.reduce((t, [re, es]) => t.replace(re, es), b.nombre || ''), mm = nom.match(/\s*·\s*([\d.,]+)\s*m\s*$/);
    const ps = (b.items || []).flatMap((it, ii) => (it.texto ? tareas(it).map(pieza) : [{ tipo: 'serie', rep: it.dist ? String(it.dist) : '', txt: quitarZ(it.nombre || ''), z: zonaTxt(it.nombre || ''), m: +it.dist || 0 }]).map(p => { p.k = bi + '|' + ii; (p.filas || []).forEach(f => { f.k = p.k; }); return p; }));
    const mb = mm ? numM(mm[1]) : (b.items || []).reduce((x, it) => x + (+it.dist || 0), 0) || ps.reduce((a, p) => a + (p.m || 0), 0);
    return { nom: mm ? nom.slice(0, mm.index) : nom, mb, ps, tiempo: b.tiempo };
  });
  const todas = secs.flatMap(x => x.ps);
  const m = s.eco?.metros || secs.reduce((a, x) => a + x.mb, 0);
  const km = (m / 1000).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (mini) return `<section class="swdoc mini gz">${perfil(todas)}${secs.map(x => `${x.nom ? `<h5 class="gzh">${esc(x.nom)}</h5>` : ''}${x.ps.map(piezaHTML).join('')}`).join('')}${m ? `<p class="swkm">${fmtM(m)} (${km} km)</p>` : ''}</section>`;
  return `<section class="swdoc gz">${perfil(todas)}${secs.map((x, i) => { const z = zonasTxt(porZona(x.ps)); return `<div class="gzc"><div class="gzch"><span class="gzn">${i + 1}</span><b>${esc(x.nom || 'Parte ' + (i + 1))}</b><span class="gzcm">${[x.mb && `<b>${fmtM(x.mb)}</b>`, x.tiempo && esc(String(x.tiempo).replace(/"/g, '″')), z].filter(Boolean).join(' · ')}</span></div>${x.ps.map(piezaHTML).join('')}</div>`; }).join('')}
    ${m ? `<div class="swtot"><span>Total</span><span>${[km + ' km', +s.duracion ? (s.duracion >= 60 ? Math.floor(s.duracion / 60) + ' h ' + String(s.duracion % 60).padStart(2, '0') + "'" : s.duracion + "'") : ''].filter(Boolean).join(' · ')}</span></div>` : ''}${leyendaNat()}</section>`;
}
function sesionDep(s) {
  const r = regDe(s) || {}, c = DEP[s.deporte]?.c, g = s.grupo && byId('grupo', s.grupo);
  let tot = 0, hech = 0;
  (s.bloques || []).forEach((b, bi) => (b.items || []).forEach((it, ii) => { if (s.deporte === 'fuerza') { const n = nSeries(b, it); for (let k = 0; k < n; k++) { tot++; if (r.sets?.[`${bi}|${ii}|${k}`]?.ok) hech++; } } else { tot++; if (r.hecho?.[`${bi}|${ii}`]) hech++; } }));
  return `<section class="ses" style="--c:${c}" data-ses="${s.id}"><span class="meta">${g ? esc(g.nombre) + ' · ' : ''}${s.subtitulo ? esc(s.subtitulo) + ' · ' : ''}${DEP[s.deporte]?.n || ''}${s.duracion ? ` · ${s.duracion} min` : ''}${conEcos(s.deporte) && ecoDe(s) ? ' · ' + ecoTxt(ecoDe(s)) : ''}${s.rpeObj ? ` · RPE objetivo ${esc(s.rpeObj)}` : ''}</span><h2>${esc(s.titulo || DEP[s.deporte]?.n)}</h2>${s.notas ? `<p>${esc(s.notas)}</p>` : ''}
    ${tot && !esNatDoc(s) ? `<small class="muted">${hech} de ${tot} hechos</small><div class="progress"><i style="width:${tot ? hech / tot * 100 : 0}%"></i></div>` : ''}</section>
    ${esNatDoc(s) ? natDoc(s) : s.deporte === 'fuerza' ? gymDoc(s, r, tot, hech) : (s.bloques || []).some(b => (b.items || []).some(it => it.nombre)) ? hojaDep(s, r) : (s.bloques || []).map((b, bi) => `<section class="block" style="--c:${c}"><div class="bh"><i></i>${esc(b.nombre || 'Bloque ' + (bi + 1))}${b.series && s.deporte === 'fuerza' ? ` · ${b.series} ${b.circuito ? 'vueltas' : 'series'}` : ''} · ${(b.items || []).length} ${(b.items || []).length === 1 ? 'ejercicio' : 'ejercicios'}${b.tiempo ? `<em>${esc(b.tiempo)}</em>` : ''}</div>
      ${b.circuito ? `<p class="circ">↻ Circuito: haz los ejercicios seguidos${b.descV ? ` y descansa ${esc(b.descV)} al acabar cada vuelta` : ''}.</p>` : ''}
      ${(b.items || []).map((it, ii) => s.deporte === 'fuerza' ? itemHarbiz(s, b, bi, ii, it, r) : itemDep(s, b, bi, ii, it, r)).join('')}</section>`).join('')}
    <section class="card list" data-fin="${s.id}"><h3>${r.rpe ? 'Sesión registrada' : 'Al terminar la sesión'}</h3>
      <button type="button" class="sesok" data-hall="${s.id}" aria-pressed="${!!(tot && hech === tot)}"><span class="chk" aria-pressed="${!!(tot && hech === tot)}">${CHECK}</span>Sesión realizada</button>
      <label class="l">Minutos totales<input class="f mono" inputmode="numeric" data-min="${s.id}" value="${esc(r.minutos || s.duracion || '')}"></label>
      <div class="l">¿Cómo de dura ha sido? (RPE 0–10)<div class="rpe">${Array.from({ length: 11 }, (_, i) => `<button type="button" data-rpe="${s.id}|${i}" aria-pressed="${+r.rpe === i && r.rpe !== undefined && r.rpe !== ''}" aria-label="${i}: ${RPE_TXT[i]}">${i}</button>`).join('')}</div><small class="muted" id="rpeT-${s.id}">${r.rpe !== undefined && r.rpe !== '' ? RPE_TXT[+r.rpe] : 'Toca un número'}</small></div>
      <div class="row"><div class="grow"><small class="muted">Carga de la sesión</small><div class="ua" id="ua-${s.id}">${ua(r)} UA</div></div><button class="btn pri" data-guardar="${s.id}">Guardar</button></div>
      <textarea class="com" data-nota="${s.id}" placeholder="Comentario general de la sesión (opcional)">${esc(r.nota || '')}</textarea>
      ${realizadoHTML(s, S.yo)}</section>
    <section class="card list"><h3>Mensajes con tu entrenador</h3>${hiloHTML(s, S.yo, r, 'dep')}</section>${(() => { marcarVisto(D.mensaje.filter(m => m.ses === s.id).map(m => m.id)); return ''; })()}`;
}
/* Gimnasio: cada ejercicio en una línea (nombre · series × reps · RPE · descanso) y, al tocarlo, se abre con el vídeo,
   las indicaciones y la tabla para apuntar los kilos */
/* Gimnasio al estilo Harbiz: miniatura del vídeo, nombre, «3 series × 6», descanso y RPE; iconos de histórico, notas y
   cronómetro de descanso; «Insertar marcas» abre la tabla de series (reps y kg) y «Completar» marca el ejercicio entero */
const ICO_H = {
  hist: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 17l5-5 4 4 8-8"/><path d="M15 8h5v5"/></svg>',
  nota: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
  crono: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/></svg>',
  serie: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  reloj: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
};
// Histórico de un ejercicio: kilos de cada serie en las sesiones anteriores
function historialEj(it, s) {
  const out = [];
  D.sesion.filter(x => x.fecha < s.fecha && x.deporte === 'fuerza').forEach(x => (x.bloques || []).forEach((b, bi) => (b.items || []).forEach((y, ii) => {
    if (!((it.ej && y.ej === it.ej) || (!it.ej && y.nombre === it.nombre))) return;
    const r = regDe(x); if (!r?.sets) return;
    const kg = Object.entries(r.sets).filter(([k, v]) => k.startsWith(`${bi}|${ii}|`) && (v.kg || v.ok)).sort((a, c) => +a[0].split('|')[2] - +c[0].split('|')[2]).map(([, v]) => v.kg ? v.kg + ' kg' : '✓');
    if (kg.length) out.push({ f: x.fecha, reps: y.reps, kg });
  })));
  return out.sort((a, c) => c.f.localeCompare(a.f)).slice(0, 8);
}
function itemHarbiz(s, b, bi, ii, it, r) {
  const n = nSeries(b, it), k = `${s.id}|${bi}|${ii}`, vid = vidId(it.video);
  const ok = Array.from({ length: n }, (_, j) => !!r.sets?.[`${bi}|${ii}|${j}`]?.ok).filter(Boolean).length, hecho = ok === n && n > 0;
  const ui = x => S.ui[x]?.has(k), com = r.coment?.[`${bi}|${ii}`] || '';
  const rpe = it.rpe && (/^\d/.test(it.rpe) ? 'RPE ' + it.rpe : it.rpe);
  let html = `<article class="hz ${hecho ? 'done' : ''}" data-hz="${k}"><div class="hzt">
    ${vid ? `<button type="button" class="thumb hzv" ${tramo(it.video)} data-n="${esc(it.nombre)}" aria-label="Ver vídeo: ${esc(it.nombre)}"><img src="https://i.ytimg.com/vi/${vid}/hqdefault.jpg" alt="" loading="lazy"><span>${PLAY}</span></button>` : '<div class="hzv nov"></div>'}
    <div class="hzi"><b>${esc(it.nombre || '')}</b><div class="hzic">
      <button type="button" data-hx="hHist|${k}" aria-pressed="${!!ui('hHist')}" aria-label="Histórico">${ICO_H.hist}</button>
      <button type="button" data-hx="hNota|${k}" aria-pressed="${!!(ui('hNota') || com)}" aria-label="Notas">${ICO_H.nota}</button>
      ${it.desc ? `<button type="button" data-hcrono="${esc(it.desc)}|${esc(it.nombre || '')}" aria-label="Cronómetro de descanso">${ICO_H.crono}</button>` : ''}</div></div></div>
    <p class="hzm">${ICO_H.serie}${n} ${b.circuito ? (n === 1 ? 'vuelta' : 'vueltas') : (n === 1 ? 'serie' : 'series')} × ${esc(it.reps || '—')}${it.carga ? ' · ' + esc(it.carga) : ''}${rpe ? ' · ' + esc(rpe) : ''}</p>
    ${it.desc ? `<p class="hzm">${ICO_H.reloj}${esc(it.desc)}${/^\d/.test(it.desc) ? ' de descanso' : ''}</p>` : ''}
    ${it.notas ? `<p class="hzcue">${esc(it.notas)}</p>` : ''}
    <div class="hzb"><button type="button" class="btn" data-hx="hMarcas|${k}">${ui('hMarcas') ? '− Ocultar marcas' : '+ Insertar marcas'}</button><button type="button" class="btn ${hecho ? 'ok' : ''}" data-hcomp="${k}">${CHECK} ${hecho ? 'Completado' : ok ? `Completar (${ok}/${n})` : 'Completar'}</button></div>`;
  if (ui('hMarcas')) {
    const ult = ultimaKg(it, s);
    html += `<table class="sets hzs"><thead><tr><th>Series</th><th>Repeticiones</th><th>Peso (kg)</th><th class="c"></th></tr></thead><tbody>${Array.from({ length: n }, (_, j) => { const id = `${k}|${j}`, x = r.sets?.[`${bi}|${ii}|${j}`] || {}; return `<tr class="${x.ok ? 'done' : ''}"><td class="n">${j + 1}</td><td class="r">${esc(repsDe(it, j))}</td><td><input data-kg="${id}" inputmode="decimal" placeholder="${esc(ult?.kg[j] ?? ult?.kg.at(-1) ?? '0')}" value="${esc(x.kg || '')}" aria-label="Kilos serie ${j + 1}"></td><td class="c"><button type="button" class="chk" data-set="${id}" aria-pressed="${!!x.ok}" aria-label="Serie ${j + 1} hecha">${CHECK}</button></td></tr>`; }).join('')}</tbody></table>`;
  }
  if (ui('hHist')) {
    const h = historialEj(it, s);
    html += `<div class="hzh"><b>Histórico: ${esc(it.nombre || '')}</b>${h.length ? h.map(x => `<div><span>${fmtD(parseKey(x.f))}</span>${esc(x.kg.join(' · '))}</div>`).join('') : '<p class="muted">No tienes ningún dato pasado para este ejercicio</p>'}</div>`;
  }
  if (ui('hNota') || com) html += `<textarea class="com" data-com="${k}" rows="2" placeholder="Notas para tu entrenador">${esc(com)}</textarea>`;
  return html + '</article>';
}
/* Gimnasio como en Train2Go: la sesión en una hoja, cada parte con su título y cada ejercicio en una línea
   (series × reps · RPE · descanso) con su casilla de «Realizado». Al tocar el ejercicio se abre el detalle
   (vídeo, indicaciones y la tabla para apuntar los kilos). Abajo, «Marcar sesión como realizada». */
/* Gimnasio como en Train2Go: cada bloque con su nombre en amarillo, las vueltas (↻ 3) y la casilla de bloque hecho;
   cada ejercicio con su vídeo a la izquierda, el nombre y debajo RPE · series×reps · descanso, bocadillo amarillo si
   hay indicaciones o comentario, los kilos de la semana pasada y, a la derecha, la casilla para apuntar los kilos.
   La flecha abre el detalle (tabla de series y comentario para el entrenador). */
const ICO_VUELTAS = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>';
const ICO_RELOJ = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 7v5l3 2" stroke="var(--card)" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';
const ICO_CAM = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="M15.5 10.5l6-3.5v10l-6-3.5z"/></svg>';
const ICO_BOCA = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" fill="currentColor"/></svg>';
function gymDoc(s, r, tot, hech) {
  return `<section class="card tgym">${(s.bloques || []).filter(b => (b.items || []).length).map(b => {
    const bi = s.bloques.indexOf(b), ks = [];
    (b.items || []).forEach((it, ii) => { for (let j = 0; j < nSeries(b, it); j++) ks.push(`${bi}|${ii}|${j}`); });
    const hecho = ks.length && ks.every(k => r.sets?.[k]?.ok), plegado = S.ui.gPleg?.has(`${s.id}|${bi}`);
    return `<div class="tb"><div class="tbh"><span class="tbn">${esc(b.nombre || 'Bloque ' + (bi + 1))}</span>${b.series ? `<span class="tbv">${b.circuito ? ICO_VUELTAS + b.series + ' vueltas' : b.series + (+b.series === 1 ? ' serie' : ' series')}</span>` : ''}
      <button type="button" class="tbok" data-hblk="${s.id}|${bi}" aria-pressed="${!!hecho}" aria-label="Bloque hecho">${CHECK}</button>
      <button type="button" class="tbpl" data-hx="gPleg|${s.id}|${bi}" aria-label="${plegado ? 'Desplegar' : 'Plegar'} bloque">${plegado ? '⌄' : '⌃'}</button></div>
      ${plegado ? '' : (b.items || []).map((it, ii) => itemResumen(s, b, bi, ii, it, r)).join('')}</div>`;
  }).join('')}</section>`;
}
function itemResumen(s, b, bi, ii, it, r) {
  const n = nSeries(b, it), k = `${s.id}|${bi}|${ii}`, abierto = S.ui.exAb?.has(k), vurl = vidDe(it), vid = vidId(vurl);
  const ok = Array.from({ length: n }, (_, j) => !!r.sets?.[`${bi}|${ii}|${j}`]?.ok).filter(Boolean).length;
  const com = r.coment?.[`${bi}|${ii}`] || '', hay = !!(it.notas || com), verC = S.ui.hCom?.has(k);
  const rp = String(it.rpe || '').match(/^\s*(RPE|REP|RIR)\s*([\d.,\-–]+)\s*$/i);
  const rpe = it.rpe ? (rp ? `<span class="tm"><small>${esc(rp[1].toUpperCase() === 'REP' ? 'RPE' : rp[1].toUpperCase())}</small> ${esc(rp[2])}</span>` : /^\d/.test(it.rpe) ? `<span class="tm"><small>RPE</small> ${esc(it.rpe)}</span>` : `<span class="tm tx">${esc(it.rpe)}</span>`) : '';
  const sr = `<span class="tm">${n}<small>X</small>${esc(it.reps || '—')}</span>`;
  const ds = it.desc && /\d/.test(it.desc) ? `<span class="tm">${ICO_RELOJ} ${esc(it.desc)}</span>` : '';
  const u = ultimaKg(it, s), dd = u ? Math.round((parseKey(s.fecha) - parseKey(u.f)) / 864e5) : 0;
  const prev = u ? `<p class="tprev">${dd >= 5 && dd <= 9 ? 'Semana pasada' : 'Última vez (' + fmtD(parseKey(u.f)) + ')'}: <b>${esc(u.kg.join(' · '))} kg</b></p>` : '';
  const kgs = Array.from({ length: n }, (_, j) => r.sets?.[`${bi}|${ii}|${j}`]?.kg || ''), iguales = kgs.every(v => v === kgs[0]);
  const kg = `<label class="tkg">${iguales ? `<input data-kgall="${k}" inputmode="decimal" value="${esc(kgs[0])}" placeholder="${esc(u?.kg.at(-1) ?? '–')}" aria-label="Kilos de ${esc(it.nombre || '')}">` : `<span>${esc(kgs.filter(Boolean).join('·'))}</span>`}<small>kg</small></label>`;
  const panel = verC ? `<div class="exmc">${it.notas ? `<p><b>Indicaciones:</b> ${esc(it.notas)}</p>` : ''}<textarea class="com" data-com="${k}" rows="2" placeholder="Escribe un comentario para tu entrenador">${esc(com)}</textarea></div>` : '';
  return `<div class="te ${ok && ok === n ? 'done' : ''}">
    ${vid ? `<button type="button" class="tv" ${tramo(vurl)} data-n="${esc(it.nombre || '')}" aria-label="Ver vídeo: ${esc(it.nombre || '')}"><img src="https://i.ytimg.com/vi/${vid}/mqdefault.jpg" alt="" loading="lazy"><span>${PLAY}</span></button>` : it.nombre ? `<a class="tv nov yts" href="${ytBusca(it.nombre)}" target="_blank" rel="noopener" aria-label="Buscar vídeo de ${esc(it.nombre)} en YouTube">${PLAY}<small>Buscar</small></a>` : '<span class="tv nov"></span>'}
    <div class="ti">${vid ? `<button type="button" class="tn tnv" ${tramo(vurl)} data-n="${esc(it.nombre || '')}">${esc(it.nombre || '')} <small>▶ vídeo</small></button>` : `<b class="tn">${esc(it.nombre || '')}</b>`}<div class="tmeta">${rpe}${sr}${ds}<button type="button" class="tcm ${hay ? 'on' : ''}" data-hx="hCom|${k}" aria-pressed="${!!verC}" aria-label="${hay ? 'Ver comentario' : 'Escribir comentario'}">${ICO_BOCA}</button>${(() => { const l = videosDe(s.id, `${bi}|${ii}`, S.yo?.id), nv = l.some(v => corrNuevas(v).length); return `<button type="button" class="tcam ${l.length ? 'on' : ''} ${nv ? 'nuevo' : ''}" data-hx="exAb|${k}" aria-label="${l.length ? 'Ver tus vídeos de técnica' : 'Enviar un vídeo de técnica'}" title="Vídeo de técnica">${ICO_CAM}</button>`; })()}</div>${prev}</div>
    ${kg}<button type="button" class="tex" data-hx="exAb|${k}" aria-pressed="${!!abierto}" aria-label="Ver detalle">${abierto ? '⌃' : '⌄'}</button>
    ${panel}${abierto ? `<div class="tdet">${itemDep(s, b, bi, ii, it, r)}</div>` : ''}</div>`;
}
function itemDep(s, b, bi, ii, it, r) {
  const vurl = vidDe(it), v = vidId(vurl), c = DEP[s.deporte]?.c;
  const extra = [it.dist && (s.deporte === 'natacion' ? it.dist + ' m' : it.dist), it.tiempo && (s.deporte === 'natacion' ? it.tiempo + ' min' : it.tiempo), it.ritmo, it.carga, it.rpe && (/^\d/.test(it.rpe) ? 'RPE ' + it.rpe : it.rpe), it.desc && (s.deporte === 'fuerza' ? 'Desc. ' + it.desc : 'Rec. ' + it.desc)].filter(Boolean).join(' · ');
  const tk = tareaDe(it, s.deporte);
  const cab = `<div class="exh"><div class="t"><h3>${tk.tit}</h3>${s.deporte === 'fuerza' && it.reps ? `<span class="rx">Reps ${esc(it.reps)}${extra ? ' · ' + esc(extra) : ''}</span>` : extra ? `<span class="rx">${esc(extra)}</span>` : ''}${it.notas ? `<span class="cue">${esc(it.notas)}</span>` : ''}${s.deporte === 'fuerza' ? ultimaVez(it, s) : ''}</div>
    ${v ? `<button type="button" class="thumb" ${tramo(vurl)} data-n="${esc(it.nombre)}" aria-label="Ver vídeo: ${esc(it.nombre)}"><img src="https://i.ytimg.com/vi/${v}/hqdefault.jpg" alt="" loading="lazy"><span>${PLAY}</span></button>` : ''}
    ${s.deporte !== 'fuerza' ? `<button type="button" class="chk" data-hecho="${s.id}|${bi}|${ii}" aria-pressed="${!!r.hecho?.[`${bi}|${ii}`]}" aria-label="Marcar hecho">${CHECK}</button>` : ''}</div>`;
  let body = '';
  if (tk.resto.trim()) body += tk.html(tk.resto);
  else if (it.texto) { /* todo cabe en el título */ }
  else if (it.filas?.length) body += txtHTML(it.filas.map(f => txtFila(f, s.deporte)).join('\n'), s.deporte);
  if (s.deporte === 'fuerza') {
    const n = nSeries(b, it), ult = ultimaKg(it, s);
    body += `<table class="sets"><thead><tr><th>Serie</th><th>Reps</th><th>Kg</th><th class="c"></th></tr></thead><tbody>${Array.from({ length: n }, (_, k) => { const id = `${s.id}|${bi}|${ii}|${k}`, x = r.sets?.[`${bi}|${ii}|${k}`] || {}; return `<tr class="${x.ok ? 'done' : ''}"><td class="n">${k + 1}</td><td class="r">${esc(repsDe(it, k))}</td><td><input data-kg="${id}" inputmode="decimal" placeholder="${esc(ult?.kg[k] ?? ult?.kg.at(-1) ?? '—')}" value="${esc(x.kg || '')}" aria-label="Kilos serie ${k + 1}${ult ? ' (la última vez ' + esc(ult.kg[k] ?? ult.kg.at(-1)) + ' kg)' : ''}"></td><td class="c"><button type="button" class="chk" data-set="${id}" aria-pressed="${!!x.ok}" aria-label="Serie ${k + 1} hecha">${CHECK}</button></td></tr>`; }).join('')}</tbody></table>`;
  }
  if (s.deporte === 'fuerza' && S.auth?.modo === 'dep') body += videosEjHTML(s, bi, ii);
  body += `<textarea class="com" data-com="${s.id}|${bi}|${ii}" rows="1" placeholder="Comentario para el entrenador (opcional)">${esc(r.coment?.[`${bi}|${ii}`] || '')}</textarea>`;
  return `<article class="ex" style="--c:${c}">${cab}${body}</article>`;
}
// Mejor peso (el más alto registrado) en ese ejercicio
function mejorKg(it) {
  let m = 0;
  D.sesion.filter(x => x.deporte === 'fuerza').forEach(x => (x.bloques || []).forEach((b, bi) => (b.items || []).forEach((y, ii) => {
    if (!((it.ej && y.ej === it.ej) || (!it.ej && y.nombre === it.nombre))) return;
    const r = regDe(x); Object.entries(r?.sets || {}).forEach(([k, v]) => { if (k.startsWith(`${bi}|${ii}|`)) { const n = parseFloat(String(v.kg || '').replace(',', '.')); if (n > m) m = n; } });
  })));
  return m;
}
function ultimaKg(it, s) {
  let best = null;
  D.sesion.filter(x => x.fecha < s.fecha && x.deporte === 'fuerza').forEach(x => (x.bloques || []).forEach((b, bi) => (b.items || []).forEach((y, ii) => {
    if ((it.ej && y.ej === it.ej) || (!it.ej && y.nombre === it.nombre)) {
      const r = regDe(x); if (!r?.sets) return;
      const kg = Object.entries(r.sets).filter(([k, v]) => k.startsWith(`${bi}|${ii}|`) && v.kg).sort((a, b) => +a[0].split('|')[2] - +b[0].split('|')[2]).map(([, v]) => v.kg);
      if (kg.length && (!best || x.fecha > best.f)) best = { f: x.fecha, kg };
    }
  })));
  return best;
}
function ultimaVez(it, s) {
  const mj = mejorKg(it);
  let best = null;
  D.sesion.filter(x => x.fecha < s.fecha && x.deporte === 'fuerza').forEach(x => (x.bloques || []).forEach((b, bi) => (b.items || []).forEach((y, ii) => {
    if ((it.ej && y.ej === it.ej) || (!it.ej && y.nombre === it.nombre)) {
      const r = regDe(x); if (!r?.sets) return;
      const kg = Object.entries(r.sets).filter(([k, v]) => k.startsWith(`${bi}|${ii}|`) && v.kg).sort((a, b) => +a[0].split('|')[2] - +b[0].split('|')[2]).map(([, v]) => v.kg);
      if (kg.length && (!best || x.fecha > best.f)) best = { f: x.fecha, kg };
    }
  })));
  return best || mj ? `<span class="last">${best ? `Última vez (${fmtD(parseKey(best.f))}): ${esc(best.kg.join(' · '))} kg` : ''}${best && mj ? ' · ' : ''}${mj ? `Mejor: ${String(mj).replace('.', ',')} kg` : ''}</span>` : '';
}
// «¡Prepárate!» 3, 2, 1 antes de empezar (se puede saltar tocando)
function cuentaAtras(fin) {
  const el = document.createElement('div'); el.className = 'hzcd'; document.body.append(el);
  let n = 3, t; const acabar = () => { clearInterval(t); el.remove(); fin(); };
  const pinta = () => el.innerHTML = `<b>¡Prepárate!</b><span>Vamos a empezar</span><strong>${n}</strong><small>Pulsa para saltar</small>`;
  pinta(); el.onclick = acabar; t = setInterval(() => { n--; if (n <= 0) acabar(); else pinta(); }, 1000);
}
function enlazarSesionDep(m) {
  m.querySelectorAll('.exkgw').forEach(l => l.onclick = e => e.preventDefault() || l.querySelector('input')?.focus());
  m.querySelectorAll('[data-exd]').forEach(d => d.ontoggle = () => { S.ui.exAb = S.ui.exAb || new Set(); d.open ? S.ui.exAb.add(d.dataset.exd) : S.ui.exAb.delete(d.dataset.exd); });
  m.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const pinta = () => { const y = scrollY; renderDep(); scrollTo(0, y); };
    if (b.dataset.vtec) { e.preventDefault(); return verVideoTec(b.dataset.vtec); }
    if (b.dataset.meso) { e.preventDefault(); marcarVisto(['meso:' + b.dataset.meso]); pinta(); verProgreso(S.yo, b.dataset.meso); return; }
    if (b.dataset.hx) { e.preventDefault(); const [q, ...rest] = b.dataset.hx.split('|'), k = rest.join('|'); S.ui[q] = S.ui[q] || new Set(); S.ui[q].has(k) ? S.ui[q].delete(k) : S.ui[q].add(k); pinta(); if ((q === 'hNota' || q === 'hCom') && S.ui[q].has(k)) m.querySelector(`[data-com="${k}"]`)?.focus(); return; }
    if (b.dataset.hcrono) { const [d, ...nm] = b.dataset.hcrono.split('|'); return iniciarDescanso(d, nm.join('|')); }
    if (b.dataset.hall) {
      e.preventDefault(); const sid = b.dataset.hall, s = byId('sesion', sid), r = reg(sid), ks = [], fz = s.deporte === 'fuerza';
      (s.bloques || []).forEach((bl, bi) => (bl.items || []).forEach((it, ii) => { if (fz) for (let j = 0; j < nSeries(bl, it); j++) ks.push(`${bi}|${ii}|${j}`); else ks.push(`${bi}|${ii}`); }));
      const todas = ks.every(k => fz ? r.sets[k]?.ok : r.hecho[k]); ks.forEach(k => { if (fz) r.sets[k] = { ...(r.sets[k] || {}), ok: !todas }; else r.hecho[k] = !todas; });
      guardarReg(r); pinta(); if (!todas) toast('¡Sesión realizada! Ahora elige el RPE y guarda'); return;
    }
    if (b.dataset.hblk) { e.preventDefault(); const [sid, bi] = b.dataset.hblk.split('|'), ss = byId('sesion', sid), bl = ss.bloques[+bi], r = reg(sid), ks = [];
      (bl.items || []).forEach((it, ii) => { for (let j = 0; j < nSeries(bl, it); j++) ks.push(`${bi}|${ii}|${j}`); });
      const todas = ks.every(k => r.sets[k]?.ok); ks.forEach(k => r.sets[k] = { ...(r.sets[k] || {}), ok: !todas }); guardarReg(r); pinta(); return; }
    if (b.dataset.hcomp) { e.preventDefault();
      const [sid, bi, ii] = b.dataset.hcomp.split('|'), s = byId('sesion', sid), bl = s.bloques[+bi], it = bl.items[+ii], n = nSeries(bl, it), r = reg(sid);
      const todas = Array.from({ length: n }, (_, j) => r.sets[`${bi}|${ii}|${j}`]?.ok).every(Boolean);
      for (let j = 0; j < n; j++) r.sets[`${bi}|${ii}|${j}`] = { ...(r.sets[`${bi}|${ii}|${j}`] || {}), ok: !todas };
      guardarReg(r); pinta(); return;
    }
    if (b.dataset.hgo) {
      const sid = b.dataset.hgo; S.ui.hEnCurso = S.ui.hEnCurso || new Set();
      if (S.ui.hEnCurso.has(sid)) { S.ui.hEnCurso.delete(sid); pinta(); return m.querySelector(`[data-fin="${sid}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      return cuentaAtras(() => {
        S.ui.hEnCurso.add(sid); const s = byId('sesion', sid); S.ui.hMarcas = S.ui.hMarcas || new Set();
        (s.bloques || []).forEach((bl, bi) => (bl.items || []).forEach((_, ii) => S.ui.hMarcas.add(`${sid}|${bi}|${ii}`)));
        renderDep(); m.querySelector(`[data-ses="${sid}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    if (b.dataset.v) { e.preventDefault(); abrirVideo.h = !!b.dataset.h; return abrirVideo(b.dataset.v, b.dataset.n, b.dataset.s, b.dataset.e); }
    if (b.dataset.set) { const [sid, bi, ii, k] = b.dataset.set.split('|'); const r = reg(sid), kk = `${bi}|${ii}|${k}`; r.sets[kk] = { ...(r.sets[kk] || {}), ok: !r.sets[kk]?.ok }; guardarReg(r); const on = r.sets[kk].ok; const y = scrollY; renderDep(); scrollTo(0, y); if (on) { const s = byId('sesion', sid), bl = s.bloques[+bi], it = bl.items[+ii]; if (bl.circuito) { if (+ii === bl.items.length - 1) iniciarDescanso(bl.descV || it.desc, 'Fin de la vuelta ' + (+k + 1)); } else iniciarDescanso(it.desc, it.nombre); } return; }
    if (b.dataset.hecho) { const [sid, bi, ii] = b.dataset.hecho.split('|'); const r = reg(sid), kk = `${bi}|${ii}`; r.hecho[kk] = !r.hecho[kk]; guardarReg(r); const y = scrollY; renderDep(); scrollTo(0, y); return; }
    if (b.dataset.rpe) { const [sid, v] = b.dataset.rpe.split('|'); const r = reg(sid); r.rpe = +v; const mi = m.querySelector(`[data-min="${sid}"]`); r.minutos = +mi.value || ''; b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); $(`#rpeT-${sid}`).textContent = RPE_TXT[+v]; $(`#ua-${sid}`).textContent = ua(r) + ' UA'; return; }
    if (b.dataset.guardar) { const sid = b.dataset.guardar, r = reg(sid); r.minutos = +m.querySelector(`[data-min="${sid}"]`).value || ''; if (r.rpe === undefined || r.rpe === '') return toast('Elige el RPE de la sesión'); if (!r.minutos) return toast('Escribe los minutos'); guardarReg(r, true); toast(`Guardado: ${ua(r)} UA`); return; }
  };
  if (!m._sel) { m._sel = 1; m.addEventListener('focus', e => { const t = e.target; if ((t.dataset?.kg || t.dataset?.kgall) && t.value) { const v0 = t.value; setTimeout(() => { if (t.value === v0) t.select?.(); }, 80); } }, true); }
  m.onchange = e => { const t = e.target; if (!t.dataset?.vup) return; const f = t.files?.[0]; t.value = ''; if (f) { const [sid, bi, ii] = t.dataset.vup.split('|'); subirVideoTec(f, sid, bi, ii); } };
  m.oninput = e => {
    const t = e.target;
    if (t.dataset.kgall) { const [sid, bi, ii] = t.dataset.kgall.split('|'), s = byId('sesion', sid), bl = s.bloques[+bi], r = reg(sid); for (let j = 0; j < nSeries(bl, bl.items[+ii]); j++) r.sets[`${bi}|${ii}|${j}`] = { ...(r.sets[`${bi}|${ii}|${j}`] || {}), kg: t.value }; guardarReg(r); m.querySelectorAll(`[data-kg^="${sid}|${bi}|${ii}|"]`).forEach(x => x.value = t.value); }
    else if (t.dataset.kg) { const [sid, bi, ii, k] = t.dataset.kg.split('|'); const r = reg(sid), kk = `${bi}|${ii}|${k}`; r.sets[kk] = { ...(r.sets[kk] || {}), kg: t.value }; guardarReg(r); }
    else if (t.dataset.com) { const [sid, bi, ii] = t.dataset.com.split('|'); const r = reg(sid); r.coment[`${bi}|${ii}`] = t.value; guardarReg(r); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
    else if (t.dataset.nota) { const r = reg(t.dataset.nota); r.nota = t.value; guardarReg(r); }
    else if (t.dataset.min) { const r = reg(t.dataset.min); r.minutos = +t.value || ''; $(`#ua-${t.dataset.min}`).textContent = ua(r) + ' UA'; }
  };
}
let tReg;

function guardarReg(r, ya) {
  regLocal[r.id] = r; colaR[r.id] = r; LS.set('abs2-colaR', colaR);
  const c = LS.get('abs2-cache', null); if (c?.modo === 'dep') { const i = c.r.registros.findIndex(x => x.id === r.id); if (i >= 0) c.r.registros[i] = r; else c.r.registros.push(r); LS.set('abs2-cache', c); }
  clearTimeout(tReg); tReg = setTimeout(enviarRegs, ya ? 50 : 1200);
}
let enviando = false;
async function enviarRegs() {
  if (enviando || S.auth?.modo !== 'dep') return;
  const ids = Object.keys(colaR); if (!ids.length) return;
  enviando = true;
  try {
    for (const id of ids) { const r = colaR[id]; const j = await api({ a: 'registro', id: S.auth.id, pin: S.auth.pin, reg: r }); if (!j.ok) throw 0; if (colaR[id] === r) delete colaR[id]; }
    LS.set('abs2-colaR', colaR); setSync('Guardado en la hoja del entrenador ✓');
  } catch (e) { setSync('Sin conexión: se enviará al volver la red'); }
  enviando = false;
}

/* ======================================================================
   PROGRESO DE FUERZA POR MESOCICLO
   Cada plan (High Force, Fast Force…) es un mesociclo. Al acabarlo, el deportista ve una gráfica por ejercicio
   con el peso más alto de cada semana y el 1RM estimado.
   ====================================================================== */
const numKg = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; };
const numReps = t => { const m = String(t ?? '').match(/^\s*(\d{1,2})\s*(reps?\.?)?\s*$/i); return m ? +m[1] : 0; };
// 1RM estimado (Epley): kilos × (1 + reps / 30); solo hasta 12 repeticiones, donde la fórmula es fiable
const e1rm = (kg, reps) => !kg || !reps || reps > 12 ? 0 : reps === 1 ? kg : kg * (1 + reps / 30);
const regPara = (s, d) => byId('registro', s.grupo ? `${s.id}~${d.id}` : s.id);
// Nombre del mesociclo: el del plan; si el plan ya no existe, sale del identificador («abs-seco-high-force» → «High Force»)
const planNombre = id => byId('plan', id)?.nombre || (S.planesDep || []).find(p => p.id === id)?.nombre
  || (/^[a-z0-9-]+$/i.test(id) && /[a-z]{3}/i.test(id) && !/^(pl|m)[a-z0-9]{6,}$/.test(id) ? id.replace(/^abs-seco-/, '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Mesociclo');
const kgTxt = v => String(Math.round(v * 10) / 10).replace('.', ',');
function mesociclos(d) {
  if (!d) return [];
  const m = {}, hoy = key(today());
  sesionesDe(d).filter(s => s.plan?.id).forEach(s => (m[s.plan.id] = m[s.plan.id] || { id: s.plan.id, ses: [] }).ses.push(s));
  return Object.values(m).filter(x => x.ses.some(s => s.deporte === 'fuerza')).map(x => {
    const f = x.ses.map(s => s.fecha).sort();
    return { ...x, nombre: planNombre(x.id), ini: f[0], fin: f.at(-1), acabado: f.at(-1) < hoy };
  }).sort((a, b) => b.fin.localeCompare(a.fin));
}
function progresoMeso(d, me) {
  const ej = {}, l0 = monday(parseKey(me.ini));
  me.ses.filter(s => s.deporte === 'fuerza').forEach(s => {
    const r = regPara(s, d); if (!r?.sets) return;
    const w = +s.plan?.semana || Math.floor((parseKey(s.fecha) - l0) / 6048e5) + 1;
    (s.bloques || []).forEach((b, bi) => (b.items || []).forEach((it, ii) => {
      if (!it.nombre && !it.ej) return;
      const k = it.ej || norm(it.nombre).trim();
      for (let j = 0; j < nSeries(b, it); j++) {
        const kg = numKg(r.sets[`${bi}|${ii}|${j}`]?.kg); if (!kg) continue;
        const x = ej[k] = ej[k] || { nombre: it.nombre || byId('ejercicio', it.ej)?.nombre || 'Ejercicio', sem: {} };
        const y = x.sem[w] = x.sem[w] || { kg: 0, e1: 0 };
        y.kg = Math.max(y.kg, kg); y.e1 = Math.max(y.e1, e1rm(kg, numReps(repsDe(it, j))));
      }
    }));
  });
  return Object.values(ej).map(x => {
    const ws = Object.keys(x.sem).map(Number).sort((a, b) => a - b), a = x.sem[ws[0]], z = x.sem[ws.at(-1)];
    return { ...x, ws, dif: z.kg - a.kg, pct: a.kg ? (z.kg - a.kg) / a.kg * 100 : 0, e0: a.e1, e9: z.e1 };
  }).sort((a, b) => (b.ws.length > 1) - (a.ws.length > 1) || b.pct - a.pct || a.nombre.localeCompare(b.nombre, 'es'));
}
function verProgreso(d, pid) {
  const me = mesociclos(d).find(x => x.id === pid);
  if (!me) return toast('No hay sesiones de ese mesociclo');
  const P = progresoMeso(d, me), dos = P.filter(x => x.ws.length > 1), mej = dos.filter(x => x.dif > 0).length;
  const nF = me.ses.filter(s => s.deporte === 'fuerza').length;
  const html = `<div class="card list pgcab"><p class="muted small" style="margin:0">${esc(d.nombre)} · del ${fmtD(parseKey(me.ini))} al ${fmtD(parseKey(me.fin))} · ${nF} ${nF === 1 ? 'sesión' : 'sesiones'} de fuerza${me.acabado ? '' : ' · en curso'}</p>
      ${dos.length ? `<p class="pgres"><b>${mej}</b> de ${dos.length} ${dos.length === 1 ? 'ejercicio' : 'ejercicios'} con más kilos que al empezar</p>` : ''}</div>
    ${P.length ? P.map((x, i) => `<div class="card pgex"><div class="row"><b class="grow">${esc(x.nombre)}</b>${x.ws.length > 1 ? `<span class="pgd ${x.dif > 0 ? 'up' : x.dif < 0 ? 'down' : ''}">${x.dif > 0 ? '+' : ''}${kgTxt(x.dif)} kg${x.dif ? ` (${x.dif > 0 ? '+' : ''}${Math.round(x.pct)} %)` : ''}</span>` : ''}</div>
      <p class="small muted pgtx">${x.ws.length > 1 ? `Peso máximo: ${kgTxt(x.sem[x.ws[0]].kg)} → ${kgTxt(x.sem[x.ws.at(-1)].kg)} kg` : `Solo hay kilos de una semana: ${kgTxt(x.sem[x.ws[0]].kg)} kg`}${x.ws.length > 1 && x.e0 && x.e9 ? ` · 1RM estimado: ${kgTxt(x.e0)} → ${kgTxt(x.e9)} kg` : ''}</p>
      ${x.ws.length > 1 ? `<div class="chart" id="pg${i}"></div>` : ''}</div>`).join('') : '<div class="empty">Todavía no hay kilos apuntados en este mesociclo.</div>'}
    ${P.some(x => x.e0) ? '<p class="small muted">1RM estimado con la fórmula de Epley: kilos × (1 + repeticiones ÷ 30), en series de hasta 12 repeticiones.</p>' : ''}`;
  abrirEd('📈 ' + me.nombre, html, () => {}, 'Cerrar');
  P.forEach((x, i) => { if (x.ws.length > 1) lineas($('#pg' + i), x.ws.map(w => 'Sem. ' + w), [{ n: 'Peso máximo', c: 'var(--accent)', v: x.ws.map(w => x.sem[w].kg) }, ...(x.ws.some(w => x.sem[w].e1) ? [{ n: '1RM estimado', c: 'var(--s-fuerza)', v: x.ws.map(w => x.sem[w].e1 || null), dash: 1 }] : [])]); });
}
// Gráfico de líneas (SVG): una o dos series, valor escrito sobre cada punto de la primera
function lineas(el, etq, series) {
  if (!el) return;
  const W = Math.max(280, Math.round(el.clientWidth || 560)), H = 180, pl = 40, pr = 18, pb = 24, pt = 20, n = etq.length;
  const vals = series.flatMap(s => s.v).filter(v => v > 0), lo0 = Math.min(...vals), hi0 = Math.max(...vals);
  const paso = niceStep(Math.max(hi0 - lo0, hi0 * .08, 1) * 1.3), lo = Math.max(0, Math.floor(lo0 / paso) * paso - (lo0 % paso < paso * .2 ? paso : 0)), hi = Math.ceil(hi0 / paso) * paso + (hi0 % paso === 0 || hi0 % paso > paso * .8 ? paso : 0);
  const x = i => pl + (n === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1)), y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
  let g = '';
  for (let v = lo; v <= hi + 1e-9; v += paso) g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--chart-grid)"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${kgTxt(v)}</text>`;
  const salto = Math.max(1, Math.ceil(n * 56 / (W - pl - pr)));
  etq.forEach((t, i) => { if ((n - 1 - i) % salto === 0) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(t)}</text>`; });
  series.forEach((s, si) => {
    const pts = s.v.map((v, i) => v > 0 ? [x(i), y(v), v] : null).filter(Boolean);
    g += `<polyline points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}" fill="none" stroke="${s.c}" stroke-width="2.5" stroke-linejoin="round" ${s.dash ? 'stroke-dasharray="5 5"' : ''}/>`;
    g += pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${si ? 3 : 4}" fill="${si ? 'var(--card)' : s.c}" stroke="${s.c}" stroke-width="2"/>${si ? '' : `<text x="${p[0]}" y="${p[1] - 9}" text-anchor="middle" class="pgv">${kgTxt(p[2])}</text>`}`).join('');
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map(s => s.n).join(' y '))} por semana">${g}</svg><div class="pgley">${series.map(s => `<span><i style="--c:${s.c}" class="${s.dash ? 'dash' : ''}"></i>${esc(s.n)}</span>`).join('')}</div>`;
}
function mesosHTML(d) {
  const l = mesociclos(d); if (!l.length) return '';
  return `<div class="card list"><h3>Progreso de fuerza por mesociclo</h3>${l.map(x => `<button type="button" class="item" data-meso="${x.id}"><div class="t"><b>${x.acabado ? '🏆' : '⏳'} ${esc(x.nombre)}</b><small>${fmtD(parseKey(x.ini))} – ${fmtD(parseKey(x.fin))} · ${x.acabado ? 'terminado' : 'en curso'}</small></div><span class="chip">📈 Ver progreso</span></button>`).join('')}</div>`;
}

/* ======================================================================
   VÍDEOS DE TÉCNICA
   El deportista graba o elige un vídeo de un ejercicio (máximo 30 s): se comprime en el móvil y se guarda en privado
   en el Drive del entrenador. El entrenador lo para donde quiere, dibuja encima (trazo, línea, flecha, círculo)
   y escribe la corrección. Al deportista el vídeo se le para solo en cada corrección.
   ====================================================================== */
const VID_MAX = 30;
const videosDe = (sid, k, depId) => (D.video || []).filter(v => v.ses === sid && v.k === k && (!depId || v.dep === depId)).sort((a, b) => (a.creado || '').localeCompare(b.creado || ''));
const authVideo = () => S.auth?.modo === 'coach' ? { clave: S.auth.clave } : { id: S.auth.id, pin: S.auth.pin };
const corrNuevas = v => (v.corr || []).filter(c => !vistos()['vc:' + c.id]);
function videosEjHTML(s, bi, ii) {
  const l = videosDe(s.id, `${bi}|${ii}`, S.yo?.id);
  return `<div class="vtec">${l.map(v => { const n = (v.corr || []).length, nv = corrNuevas(v).length; return `<button type="button" class="vchip ${nv ? 'nuevo' : ''}" data-vtec="${v.id}">🎥 ${v.fecha ? fmtD(parseKey(v.fecha)) : 'Vídeo'} · ${n ? `${n} ${n === 1 ? 'corrección' : 'correcciones'}${nv ? ' · nueva' : ''}` : 'pendiente de corregir'}</button>`; }).join('')}
    <label class="btn sm vupb">🎥 ${l.length ? 'Enviar otro vídeo' : 'Enviar vídeo de técnica'}<input type="file" accept="video/*" data-vup="${s.id}|${bi}|${ii}" hidden></label>
    <small class="muted">Máximo ${VID_MAX} s · solo lo veis tú y tu entrenador</small></div>`;
}
// Novedades en «Hoy»: correcciones de vídeo sin ver y mesociclos recién terminados
function novedadesDep() {
  const vis = vistos(), out = [];
  (D.video || []).filter(v => corrNuevas(v).length).forEach(v => out.push(`<button type="button" class="novd" data-vtec="${v.id}"><span class="ic">✏️</span><span class="grow">Tu entrenador ha corregido tu vídeo de <b>${esc(v.nombre)}</b></span><b class="go">Ver</b></button>`));
  mesociclos(S.yo).filter(x => x.acabado && x.fin >= key(addDays(today(), -14)) && !vis['meso:' + x.id]).forEach(x => out.push(`<button type="button" class="novd" data-meso="${x.id}"><span class="ic">🏆</span><span class="grow">Has terminado <b>${esc(x.nombre)}</b>. Mira cuánto has mejorado</span><b class="go">Ver</b></button>`));
  return out.join('');
}
function capaSubida(txt) {
  let el = $('#vup'); if (!txt) return el?.remove();
  if (!el) { el = document.createElement('div'); el.id = 'vup'; el.className = 'vup'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.innerHTML = `<span class="spin"></span><span>${esc(txt)}</span>`;
}
// Reduce el vídeo (720 px como máximo, ~1,5 Mb/s, sin sonido, hasta 30 s) dibujándolo en un lienzo y grabándolo de nuevo
async function comprimirVideo(file, max, prog) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('sin soporte');
  const tipo = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported?.(t));
  if (!tipo) throw new Error('sin formato');
  const url = URL.createObjectURL(file), v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = url;
  try {
    await new Promise((ok, ko) => { v.onloadeddata = ok; v.onerror = () => ko(new Error('no se lee')); setTimeout(() => ko(new Error('tiempo')), 20000); });
    const dur = Math.min(max, isFinite(v.duration) && v.duration > 0 ? v.duration : max), f = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
    const W = Math.max(2, Math.round(v.videoWidth * f / 2) * 2), H = Math.max(2, Math.round(v.videoHeight * f / 2) * 2);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(v, 0, 0, W, H);
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: tipo, videoBitsPerSecond: 1500000 }), trozos = [];
    rec.ondataavailable = e => { if (e.data?.size) trozos.push(e.data); };
    const parado = new Promise(ok => rec.onstop = ok);
    rec.start(250); await v.play();
    await new Promise(ok => {
      const fin = () => { clearTimeout(t); ok(); }, t = setTimeout(fin, (dur + 8) * 1000); v.onended = fin;
      const paso = () => { g.drawImage(v, 0, 0, W, H); prog?.(Math.min(1, v.currentTime / dur)); if (v.ended || v.currentTime >= dur) return fin(); requestAnimationFrame(paso); };
      paso();
    });
    const durReal = Math.min(dur, v.currentTime || dur); v.pause(); rec.stop(); await parado;
    const mime = tipo.split(';')[0];
    return { blob: new Blob(trozos, { type: mime }), mime, dur: Math.round(durReal * 10) / 10 };
  } finally { URL.revokeObjectURL(url); }
}
async function subirVideoTec(file, sid, bi, ii) {
  const s = byId('sesion', sid), it = s?.bloques?.[+bi]?.items?.[+ii]; if (!it) return;
  if (file.type && !/^video\//.test(file.type)) return toast('Elige un vídeo');
  let out = null;
  capaSubida('Preparando el vídeo…');
  try { out = await comprimirVideo(file, VID_MAX, p => capaSubida(`Preparando el vídeo… ${Math.round(p * 100)} %`)); } catch (e) { out = null; }
  if (!out || out.blob.size < 1000) {
    if (file.size > 12e6) { capaSubida(); return toast(`No se ha podido preparar el vídeo. Prueba con uno más corto (máximo ${VID_MAX} s).`, 4500); }
    out = { blob: file, mime: file.type || 'video/mp4', dur: 0 };
  }
  capaSubida('Enviando a tu entrenador…');
  // Primero a Vercel Blob (directo desde el móvil, rápido); si el servidor aún no tiene Vercel, por Apps Script como antes
  try {
    const url = await subirBlob(out.blob, out.mime, p => capaSubida(`Enviando a tu entrenador… ${Math.round(p)} %`));
    if (url) {
      const j = await api({ a: 'video', op: 'subir', ...authVideo(), url, mime: out.mime, dur: out.dur, ses: sid, k: `${bi}|${ii}`, ej: it.ej || '', nombre: it.nombre || 'Ejercicio', fecha: s.fecha });
      if (!j.ok) throw new Error(j.error);
      D.video = [...(D.video || []), j.video];
      const c = LS.get('abs2-cache', null); if (c?.modo === 'dep') { c.r.videos = D.video; LS.set('abs2-cache', c); }
      capaSubida(); toast('Vídeo enviado a tu entrenador ✓', 3000);
      const y = scrollY; renderDep(); scrollTo(0, y); return;
    }
  } catch (e) { capaSubida(); return toast('No se ha podido enviar el vídeo. Revisa la conexión y vuelve a probar.', 4000); }
  try {
    const b64 = await new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = ko; fr.readAsDataURL(out.blob); });
    const j = await api({ a: 'video', op: 'subir', ...authVideo(), b64, mime: out.mime, dur: out.dur, ses: sid, k: `${bi}|${ii}`, ej: it.ej || '', nombre: it.nombre || 'Ejercicio', fecha: s.fecha });
    if (!j.ok) throw new Error(j.error);
    D.video = [...(D.video || []), j.video];
    const c = LS.get('abs2-cache', null); if (c?.modo === 'dep') { c.r.videos = D.video; LS.set('abs2-cache', c); }
    capaSubida(); toast('Vídeo enviado a tu entrenador ✓', 3000);
    const y = scrollY; renderDep(); scrollTo(0, y);
  } catch (e) { capaSubida(); toast('No se ha podido enviar el vídeo. Revisa la conexión y vuelve a probar.', 4000); }
}
// Sube un vídeo a Vercel Blob con un permiso de un solo uso que firma el servidor. Devuelve la URL, o '' si no hay Vercel.
async function subirBlob(blob, mime, prog, bib) {
  const q = { ...authVideo(), mime, ...(bib ? { bib } : {}) };
  // El servicio de Vercel (carpeta vercel/) firma la subida; si no está configurado, lo intenta el Apps Script
  const t = window.ABS_VIDEOS ? await (await fetch(window.ABS_VIDEOS + '/api/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) })).json() : await api({ a: 'video', op: 'token', ...q });
  if (!t.ok) { if (t.error === 'sinVercel') return ''; throw new Error(t.error); }
  const { put } = await import('https://esm.sh/@vercel/blob@3.0.0/client');
  const r = await put(t.ruta, blob, { access: 'public', token: t.token, contentType: mime, onUploadProgress: e => prog?.(e.percentage) });
  return r.url;
}
const vidCache = {};
async function urlVideo(v) {
  if (v.url) return v.url;
  if (vidCache[v.id]) return vidCache[v.id];
  const j = await api({ a: 'video', op: 'ver', vid: v.id, ...authVideo() });
  if (!j.ok) throw new Error(j.error);
  const bin = atob(j.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return vidCache[v.id] = URL.createObjectURL(new Blob([u8], { type: j.mime || v.mime || 'video/mp4' }));
}
const COL_T = [['#ff3b30', 'Rojo'], ['#ffd60a', 'Amarillo'], ['#34c759', 'Verde'], ['#ffffff', 'Blanco']];
const HERR_T = [['flecha', '➚', 'Flecha'], ['linea', '╱', 'Línea'], ['circulo', '◯', 'Círculo'], ['libre', '✎', 'Trazo libre']];
// Dibuja los trazos (coordenadas de 0 a 1 sobre la imagen del vídeo)
function pintarTrazos(g, ox, oy, W, H, trazos) {
  const lw = Math.max(3, W * .008);
  trazos.forEach(t => {
    const P = (t.p || []).map(([a, b]) => [ox + a * W, oy + b * H]); if (!P.length) return;
    g.save(); g.strokeStyle = g.fillStyle = t.c || '#ff3b30'; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4;
    const a = P[0], b = P.at(-1);
    g.beginPath();
    if (t.h === 'circulo') g.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(2, Math.abs(b[0] - a[0]) / 2), Math.max(2, Math.abs(b[1] - a[1]) / 2), 0, 0, 2 * Math.PI);
    else if (t.h === 'libre') P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    else { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); }
    g.stroke();
    if (t.h === 'flecha' && P.length > 1) { const an = Math.atan2(b[1] - a[1], b[0] - a[0]), L = lw * 4.5; g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(b[0] - L * Math.cos(an - .45), b[1] - L * Math.sin(an - .45)); g.lineTo(b[0] - L * Math.cos(an + .45), b[1] - L * Math.sin(an + .45)); g.closePath(); g.fill(); }
    g.restore();
  });
}
function verVideoTec(vid) {
  let v = byId('video', vid); if (!v) return toast('Ese vídeo ya no está');
  const coach = S.auth?.modo === 'coach', quien = coach ? byId('deportista', v.dep) : S.yo;
  let dlg = $('#vt');
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.id = 'vt'; dlg.className = 'vtd'; dlg.setAttribute('aria-label', 'Vídeo de técnica'); document.body.append(dlg);
    dlg.addEventListener('close', () => { dlg.querySelector('video')?.pause(); dlg._fin?.(); });
  }
  const st = { modo: 'ver', herr: 'flecha', col: COL_T[0][0], trazos: [], cur: null, actual: null, ult: -1, borrarV: false };
  dlg.innerHTML = `<div class="vtw"><header class="vth"><div class="grow"><b>${esc(v.nombre)}</b><small>${esc(quien?.nombre || '')}${v.fecha ? ' · ' + fmtD(parseKey(v.fecha)) : ''}${v.nota ? ' · ' + esc(v.nota) : ''}</small></div>
      ${coach ? '<button type="button" class="btn sm ghost danger" data-vtdel>Borrar vídeo</button>' : ''}<button type="button" class="icon" data-vtx aria-label="Cerrar">✕</button></header>
    <div class="vts"><video playsinline muted preload="auto"></video><canvas></canvas><div class="vtl">Cargando el vídeo…</div></div>
    <div class="vtc"><button type="button" class="btn sm" data-vtp aria-label="Reproducir">▶</button><div class="vtbar" data-vtbar><i></i></div><span class="mono small" data-vtt>0:00</span><button type="button" class="btn sm ghost" data-vtv aria-label="Velocidad">1×</button></div>
    <div class="vtn" hidden></div>
    <div class="vtdraw" hidden></div>
    ${coach ? '<div class="row vtacc"><button type="button" class="btn pri" data-vtdib>✏️ Corregir en este momento</button></div>' : ''}
    <div class="vtlist"></div></div>`;
  const q = s => dlg.querySelector(s), video = q('video'), cv = q('canvas'), g = cv.getContext('2d'), bar = q('[data-vtbar]');
  const dur = () => isFinite(video.duration) && video.duration > 0 ? video.duration : (v.dur || VID_MAX);
  const mm = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  // Zona que ocupa la imagen dentro del reproductor (sin las franjas negras)
  const zona = () => { const ew = video.clientWidth, eh = video.clientHeight, vw = video.videoWidth || ew, vh = video.videoHeight || eh, k = Math.min(ew / vw, eh / vh); return { ew, eh, W: vw * k, H: vh * k, ox: (ew - vw * k) / 2, oy: (eh - vh * k) / 2 }; };
  const redibujar = () => {
    const z = zona(), dpr = window.devicePixelRatio || 1;
    cv.style.width = z.ew + 'px'; cv.style.height = z.eh + 'px'; cv.width = Math.round(z.ew * dpr); cv.height = Math.round(z.eh * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, z.ew, z.eh);
    const tr = st.modo === 'dibujar' ? [...st.trazos, ...(st.cur ? [st.cur] : [])] : st.actual ? st.actual.trazos || [] : [];
    pintarTrazos(g, z.ox, z.oy, z.W, z.H, tr);
  };
  const barra = () => { q('[data-vtbar] i').style.width = (video.currentTime / dur() * 100) + '%'; q('[data-vtt]').textContent = `${mm(video.currentTime)} / ${mm(dur())}`; q('[data-vtp]').textContent = video.paused ? '▶' : '❚❚'; };
  const marcas = () => { bar.querySelectorAll('.vtm').forEach(x => x.remove()); (v.corr || []).forEach(c => { const b = document.createElement('button'); b.type = 'button'; b.className = 'vtm'; b.style.left = Math.min(100, c.t / dur() * 100) + '%'; b.dataset.vtc = c.id; b.setAttribute('aria-label', 'Corrección en ' + mm(c.t)); bar.append(b); }); };
  const mostrar = c => {
    st.actual = c; redibujar();
    const n = q('.vtn'); n.hidden = !c;
    if (c) n.innerHTML = `<div class="row"><b class="grow">✏️ Corrección en ${mm(c.t)}</b>${coach ? `<button type="button" class="btn sm ghost danger" data-vtcdel="${c.id}">Borrar</button>` : ''}<button type="button" class="btn sm pri" data-vtgo>▶ Seguir</button></div>${c.nota ? `<p>${esc(c.nota)}</p>` : ''}`;
  };
  const lista = () => {
    const l = (v.corr || []);
    q('.vtlist').innerHTML = l.length ? `<h3>${l.length === 1 ? '1 corrección' : l.length + ' correcciones'}</h3>${l.map(c => `<button type="button" class="vtli" data-vtc="${c.id}"><span class="mono">${mm(c.t)}</span><span class="grow">${esc(c.nota || (c.trazos?.length ? 'Dibujo' : ''))}</span></button>`).join('')}`
      : `<p class="muted small">${coach ? 'Para el vídeo donde quieras y pulsa «Corregir en este momento» para dibujar encima y escribir la corrección.' : 'Tu entrenador aún no lo ha corregido. Te llegará un aviso cuando lo haga.'}</p>`;
    marcas();
    if (!coach) marcarVisto(l.map(c => 'vc:' + c.id));
  };
  const guardarV = avisar => { const doc = { ...v, corr: v.corr || [] }; if (avisar) doc.avisar = true; guardar([{ tipo: 'video', doc }]); v = byId('video', vid); };
  // Modo dibujo (solo entrenador)
  const panelDibujo = () => {
    const p = q('.vtdraw'); p.hidden = st.modo !== 'dibujar'; cv.classList.toggle('on', st.modo === 'dibujar'); q('.vtacc')?.toggleAttribute('hidden', st.modo === 'dibujar');
    if (st.modo !== 'dibujar') return;
    p.innerHTML = `<div class="row wrap">${HERR_T.map(([k, s, n]) => `<button type="button" class="vtt ${st.herr === k ? 'on' : ''}" data-vth="${k}" aria-label="${n}" title="${n}">${s}</button>`).join('')}<span class="vtsep"></span>${COL_T.map(([c, n]) => `<button type="button" class="vtcol ${st.col === c ? 'on' : ''}" data-vtk="${c}" style="--c:${c}" aria-label="${n}" title="${n}"></button>`).join('')}<span class="grow"></span><button type="button" class="btn sm ghost" data-vtun>Deshacer</button><button type="button" class="btn sm ghost" data-vtcl>Borrar todo</button></div>
      <textarea class="com" rows="2" data-vtnota placeholder="Explica la corrección (p. ej. «Rodillas hacia fuera al bajar»)"></textarea>
      <div class="row"><span class="small muted grow">En ${mm(video.currentTime)} · dibuja sobre el vídeo</span><button type="button" class="btn sm ghost" data-vtcan>Cancelar</button><button type="button" class="btn sm pri" data-vtok>Guardar corrección</button></div>`;
  };
  const pt = e => { const r = cv.getBoundingClientRect(), z = zona(); return [Math.max(0, Math.min(1, (e.clientX - r.left - z.ox) / z.W)), Math.max(0, Math.min(1, (e.clientY - r.top - z.oy) / z.H))]; };
  cv.onpointerdown = e => { if (st.modo !== 'dibujar') return; e.preventDefault(); cv.setPointerCapture(e.pointerId); st.cur = { h: st.herr, c: st.col, p: [pt(e)] }; };
  cv.onpointermove = e => { if (!st.cur) return; const p = pt(e), u = st.cur.p.at(-1); if (st.cur.h === 'libre') { if (Math.hypot(p[0] - u[0], p[1] - u[1]) > .004) st.cur.p.push(p); } else st.cur.p = [st.cur.p[0], p]; redibujar(); };
  cv.onpointerup = cv.onpointercancel = () => { if (!st.cur) return; const p = st.cur.p, a = p[0], b = p.at(-1); if (p.length > 1 && Math.hypot(b[0] - a[0], b[1] - a[1]) > .01) st.trazos.push({ ...st.cur, p: st.cur.p.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]) }); st.cur = null; redibujar(); };
  // Reproducción: se para sola en cada corrección
  const bucle = () => {
    if (video.paused) return barra();
    const t = video.currentTime, c = (v.corr || []).find(c => c.t > st.ult && c.t <= t + .04);
    if (c && st.modo === 'ver') { video.pause(); video.currentTime = c.t; st.ult = c.t; mostrar(c); return barra(); }
    st.ult = t; barra(); requestAnimationFrame(bucle);
  };
  video.onplay = () => { if (st.actual) st.ult = st.actual.t; else st.ult = video.currentTime - .05; mostrar(null); requestAnimationFrame(bucle); };
  video.onpause = barra; video.onended = () => { st.ult = -1; barra(); };
  video.onloadedmetadata = () => {
    q('.vtl').remove(); redibujar(); marcas(); barra();
    if (!isFinite(video.duration)) { video.currentTime = 1e6; video.ontimeupdate = () => { video.ontimeupdate = null; video.currentTime = 0; marcas(); barra(); }; }
  };
  const ro = new ResizeObserver(() => redibujar()); ro.observe(video);
  dlg._fin = () => { ro.disconnect(); if (!coach && S.auth?.modo === 'dep') { const y = scrollY; renderDep(); scrollTo(0, y); } };
  dlg.onclick = e => {
    if (e.target === dlg) return dlg.close();
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if ('vtx' in d) return dlg.close();
    if ('vtp' in d) { if (st.modo === 'dibujar') return; video.paused ? video.play() : video.pause(); return; }
    if ('vtgo' in d) return video.play();
    if ('vtv' in d) { const r = video.playbackRate === 1 ? .5 : video.playbackRate === .5 ? .25 : 1; video.playbackRate = r; b.textContent = (r === 1 ? '1' : String(r).replace('.', ',')) + '×'; return; }
    if (d.vtc) { const c = (v.corr || []).find(x => x.id === d.vtc); if (!c) return; video.pause(); video.currentTime = c.t; st.ult = c.t; mostrar(c); barra(); return; }
    if ('vtdib' in d) { video.pause(); st.modo = 'dibujar'; st.trazos = []; mostrar(null); panelDibujo(); redibujar(); return; }
    if (d.vth) { st.herr = d.vth; const n = q('[data-vtnota]')?.value; panelDibujo(); if (n) q('[data-vtnota]').value = n; return; }
    if (d.vtk) { st.col = d.vtk; const n = q('[data-vtnota]')?.value; panelDibujo(); if (n) q('[data-vtnota]').value = n; return; }
    if ('vtun' in d) { st.trazos.pop(); return redibujar(); }
    if ('vtcl' in d) { st.trazos = []; return redibujar(); }
    if ('vtcan' in d) { st.modo = 'ver'; st.trazos = []; panelDibujo(); return redibujar(); }
    if ('vtok' in d) {
      const nota = q('[data-vtnota]').value.trim();
      if (!st.trazos.length && !nota) return toast('Dibuja algo o escribe la corrección');
      const c = { id: uid(), t: Math.round(video.currentTime * 100) / 100, trazos: st.trazos, nota, fecha: key(today()) };
      v.corr = [...(v.corr || []), c].sort((a, b) => a.t - b.t); guardarV(true);
      st.modo = 'ver'; st.trazos = []; panelDibujo(); lista(); mostrar(c); toast('Corrección guardada · le llega un aviso a ' + String(quien?.nombre || 'tu deportista').split(' ')[0]);
      return;
    }
    if (d.vtcdel) { v.corr = (v.corr || []).filter(c => c.id !== d.vtcdel); guardarV(false); mostrar(null); lista(); return; }
    if ('vtdel' in d) {
      if (!st.borrarV) { st.borrarV = true; b.textContent = '¿Seguro? Toca otra vez'; return; }
      borrar([{ tipo: 'video', id: vid }]); dlg.close(); toast('Vídeo borrado'); if (S.tab === 'inicio') renderCoach(); return;
    }
  };
  bar.onpointerdown = e => { if (e.target.closest('.vtm') || st.modo === 'dibujar') return; const r = bar.getBoundingClientRect(); video.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur(); st.ult = video.currentTime - .05; mostrar(null); barra(); };
  lista();
  if (!dlg.open) dlg.showModal();
  urlVideo(v).then(u => { video.src = u; }).catch(() => { const l = q('.vtl'); if (l) l.textContent = 'No se ha podido cargar el vídeo. Revisa la conexión.'; });
}
// Vídeos de un ejercicio en la vista de la sesión del entrenador
function videosCoachHTML(s, bi, ii, depId) {
  const l = videosDe(s.id, `${bi}|${ii}`, depId); if (!l.length) return '';
  return `<div class="vtec">${l.map(v => `<button type="button" class="vchip ${(v.corr || []).length ? '' : 'nuevo'}" data-vtec="${v.id}">🎥 Vídeo de técnica · ${(v.corr || []).length ? (v.corr.length === 1 ? '1 corrección' : v.corr.length + ' correcciones') : 'sin corregir'}</button>`).join('')}</div>`;
}
// Enlaces de los avisos al móvil: ?dia=…, ?informe=PLAN, ?video=ID
function abrirDeep() {
  const x = S.deep; if (!x) return; S.deep = null;
  if (x.k === 'dia' && S.auth?.modo === 'dep') { S.ui.dia = x.v; if (S.tab !== 'hoy') { S.tab = 'hoy'; marcoDep(); } else renderDep(); }
  else if (x.k === 'informe' && S.auth?.modo === 'dep') { marcarVisto(['meso:' + x.v]); verProgreso(S.yo, x.v); }
  else if (x.k === 'video') verVideoTec(x.v);
  else if (x.k === 'pend' && S.auth?.modo === 'dep') setTimeout(() => sesionPendiente(x.v), 300);
  // Comentario o mensaje de un deportista: el entrenador abre esa sesión con su conversación, lista para contestar
  else if (x.k === 'ses' && S.auth?.modo === 'coach') { const ss = byId('sesion', x.v); if (ss) verSesion(ss, x.dep); else toast('No encuentro esa sesión'); }
}

/* ---------- Vídeo emergente, descanso y editor a pantalla completa ---------- */
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const CHECK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>';
// Duración de un vídeo de YouTube con su reproductor oficial (sin clave de API)
let ytListo = null;
function cargarYT() {
  if (ytListo) return ytListo;
  ytListo = new Promise(ok => { if (window.YT?.Player) return ok(); window.onYouTubeIframeAPIReady = ok; const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.append(sc); });
  return ytListo;
}
async function duracionYT(v) {
  try {
    await Promise.race([cargarYT(), new Promise((_, n) => setTimeout(n, 8000))]);
    return await new Promise(ok => {
      const div = document.createElement('div'); div.style.cssText = 'position:fixed;left:-9999px;width:200px;height:200px'; const h = document.createElement('div'); div.append(h); document.body.append(div);
      const fin = d => { try { pl.destroy(); } catch (e) {} div.remove(); ok(d); };
      const t = setTimeout(() => fin(null), 10000);
      const pl = new YT.Player(h, { videoId: v, events: { onReady: () => { const d = Math.round(pl.getDuration()); if (d) { clearTimeout(t); fin(d); } else { pl.mute(); pl.playVideo(); } }, onStateChange: () => { const d = Math.round(pl.getDuration()); if (d) { clearTimeout(t); fin(d); } }, onError: () => { clearTimeout(t); fin(null); } } });
    });
  } catch (e) { return null; }
}
// Vídeo de un ejercicio: el suyo; si no tiene, el de la biblioteca o el de otra sesión con el mismo ejercicio (mismo nombre)
const nomN = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
let vidMapa = null, vidMapaK = '';
function vidDe(it) {
  if (vidId(it.video)) return it.video;
  const EJ = D.ejercicio || [], SS = D.sesion || [], k = EJ.length + '|' + SS.length;
  if (!vidMapa || vidMapaK !== k) {
    vidMapa = new Map(); vidMapaK = k;
    EJ.forEach(e => { if (vidId(e.video)) { vidMapa.set('#' + e.id, e.video); if (!vidMapa.has(nomN(e.nombre))) vidMapa.set(nomN(e.nombre), e.video); } });
    SS.forEach(x => (x.bloques || []).forEach(b => (b.items || []).forEach(y => { if (vidId(y.video) && !vidMapa.has(nomN(y.nombre))) vidMapa.set(nomN(y.nombre), y.video); })));
  }
  return (it.ej && vidMapa.get('#' + it.ej)) || vidMapa.get(nomN(it.nombre)) || '';
}
const ytBusca = n => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(String(n || '') + ' ejercicio técnica');
const vidId = u => (String(u || '').match(/(?:shorts\/|v=|youtu\.be\/|embed\/)([\w-]{11})/) || [])[1];
// Tramo del vídeo: ?start=S&end=E en el enlace (para quedarse con 10 s de un vídeo más largo); la app lo repite en bucle
const clip = u => { const a = String(u || '').match(/[?&]start=(\d+)/), b = String(u || '').match(/[?&]end=(\d+)/); return { s: a ? +a[1] : 0, e: b ? +b[1] : 0 }; };
const tramo = u => { const c = clip(u); return `data-v="${vidId(u)}" data-s="${c.s}" data-e="${c.e}"${/shorts\//.test(u) ? '' : ' data-h="1"'}`; };
let vidT = null;
function dialogs() {
  return `<dialog id="vd" aria-label="Vídeo del ejercicio"><div class="vbox"><button type="button" class="vclose" aria-label="Cerrar vídeo">×</button><div class="vframe"><iframe title="Vídeo" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><video muted autoplay loop playsinline preload="auto" hidden></video></div><p></p></div></dialog>
  <dialog id="ed"><div class="sheet"><header><button class="btn sm ghost" id="edX">Cancelar</button><h2 id="edT"></h2><button class="btn sm pri" id="edOk">Guardar</button></header><div class="body" id="edBody"></div></div></dialog>
  <dialog id="pk" aria-label="Elegir de la biblioteca"><div class="card" style="width:min(560px,94vw);max-height:84vh;display:flex;flex-direction:column;gap:8px"><div class="row"><b class="grow">Biblioteca</b><button class="icon" id="pkX" aria-label="Cerrar">✕</button></div><div class="row"><input class="f grow" id="pkQ" placeholder="Buscar"><select class="f" id="pkC" style="max-width:200px"></select></div><div id="pkG"></div><div class="list" id="pkL" style="overflow:auto"></div></div></dialog>
  <div id="rest" hidden role="status" aria-live="polite"><div class="rbar"><i></i></div><div class="rrow"><div class="rtx"><small><span id="rLbl">Descanso</span> · <span id="rName"></span></small><b id="rTime">0:00</b></div><button type="button" id="rPlus">+15 s</button><button type="button" id="rSkip">Cerrar</button></div></div>`;
}
let edOk = null;
function setupDialogs() {
  const vd = $('#vd');
  vd.addEventListener('click', e => { if (e.target === vd || e.target.closest('.vclose')) cerrarVideo(); });
  vd.addEventListener('close', () => { clearInterval(vidT); vd.querySelector('iframe').src = 'about:blank'; });
  $('#edX').onclick = cerrarEd;
  $('#edOk').onclick = () => { if (edOk && edOk() === false) return; cerrarEd(); };
  $('#pkX').onclick = () => $('#pk').close();
  $('#pk').addEventListener('click', e => { if (e.target.id === 'pk') $('#pk').close(); });
  $('#rPlus').onclick = () => { if (R.fin || R.none) return; R.end += 15000; R.tot += 15; tick(); };
  $('#rSkip').onclick = ocultarDescanso;
  document.addEventListener('click', e => { const t = e.target.closest('#edBody .thumb, #edBody .bvid, #edBody .hvid[data-v], #edBody .edvb[data-v]'); if (t) { abrirVideo.h = !!t.dataset.h; abrirVideo(t.dataset.v, t.dataset.n, t.dataset.s, t.dataset.e); } });
}
function abrirEd(titulo, html, ok, okTxt = 'Guardar') { $('#edT').textContent = titulo; $('#edBody').classList.remove('ancho'); $('#edBody').innerHTML = html; $('#edOk').textContent = okTxt; edOk = ok; const d = $('#ed'); if (!d.open) d.showModal(); $('#edBody').scrollTop = 0; }
function cerrarEd() { const d = $('#ed'); if (d.open) d.close(); edOk = null; }
// Botón ↻: trae la última versión de la app y los datos sin cerrarla. Lo pendiente de guardar está en el móvil (localStorage) y se envía al volver a abrir.
async function actualizarApp() {
  const b = $('#refr'); if (b) { b.disabled = true; b.classList.add('girando'); }
  toast('Actualizando…');
  try { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); } catch (e) {}
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
  setTimeout(() => location.reload(), 300);
}
document.addEventListener('click', e => { if (e.target.closest('#refr')) actualizarApp(); });
// Clips de la biblioteca copiados a Vercel: el ejercicio guarda la URL en «mp4» (ya recortado al tramo de su enlace de YouTube)
function mp4De(v, s, e) {
  const x = D.ejercicio.find(j => j.mp4 && vidId(j.video) === v && clip(j.video).s === s && clip(j.video).e === e);
  return x ? x.mp4 : '';
}
function abrirVideo(v, n, s, e) {
  const d = $('#vd'), f = d.querySelector('iframe'), mv = d.querySelector('video'); d.querySelector('p').textContent = n || ''; d.classList.toggle('h', !!abrirVideo.h); s = +s || 0; e = +e || 0;
  const mp4 = mp4De(v, s, e); clearInterval(vidT);
  f.hidden = !!mp4; mv.hidden = !mp4;
  if (mp4) { f.src = 'about:blank'; mv.src = mp4; mv.play().catch(() => {}); return d.showModal(); }
  mv.removeAttribute('src'); mv.load();
  const base = `https://www.youtube-nocookie.com/embed/${v}?autoplay=1&mute=1&playsinline=1&controls=0&rel=0&modestbranding=1`;
  const url = e > s ? `${base}&start=${s}&end=${e}` : `${base}&loop=1&playlist=${v}`;
  f.src = url; clearInterval(vidT); if (e > s) vidT = setInterval(() => { f.src = url; }, (e - s) * 1000 + 1500);
  d.showModal();
}
// Vídeo de un ejercicio de una sesión, por su posición «sesión|bloque|ejercicio»
function verVideoEj(k) {
  const [sid, bi, ii] = k.split('|'), it = byId('sesion', sid)?.bloques?.[+bi]?.items?.[+ii], u = it && vidDe(it); if (!vidId(u)) return;
  const c = clip(u); abrirVideo.h = !/shorts\//.test(u); abrirVideo(vidId(u), it.nombre, c.s, c.e);
}
function cerrarVideo() { clearInterval(vidT); const d = $('#vd'), mv = d.querySelector('video'); d.querySelector('iframe').src = 'about:blank'; mv.pause(); mv.removeAttribute('src'); mv.load(); if (d.open) d.close(); }

const R = { end: 0, tot: 0, int: null, done: null, fin: false, none: false, ctx: null };
const mmss = t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
function beep() { try { const a = R.ctx; if (!a) return; const t = a.currentTime; [0, .25, .5].forEach((o, i) => { const g = a.createGain(), os = a.createOscillator(); os.frequency.value = i === 2 ? 1175 : 880; g.gain.setValueAtTime(.0001, t + o); g.gain.exponentialRampToValueAtTime(.4, t + o + .02); g.gain.exponentialRampToValueAtTime(.0001, t + o + .2); os.connect(g).connect(a.destination); os.start(t + o); os.stop(t + o + .22); }); } catch (e) {} }
function tick() {
  const el = $('#rest'); if (!el) return;
  const left = Math.max(0, Math.ceil((R.end - Date.now()) / 1000));
  $('#rTime').textContent = mmss(left); el.querySelector('.rbar i').style.width = (R.tot ? left / R.tot * 100 : 0) + '%';
  if (left <= 0) { clearInterval(R.int); R.int = null; R.fin = true; el.classList.add('fin'); $('#rLbl').textContent = '¡A por la siguiente serie!'; beep(); try { navigator.vibrate && navigator.vibrate([300, 120, 300]); } catch (e) {} clearTimeout(R.done); R.done = setTimeout(ocultarDescanso, 5000); }
}
function ocultarDescanso() { clearInterval(R.int); R.int = null; clearTimeout(R.done); const el = $('#rest'); if (el) { el.hidden = true; el.classList.remove('fin', 'none'); } R.fin = R.none = false; }
function iniciarDescanso(desc, nombre) {
  try { R.ctx = R.ctx || new (window.AudioContext || window.webkitAudioContext)(); R.ctx.resume && R.ctx.resume(); } catch (e) {}
  const el = $('#rest'); clearTimeout(R.done); clearInterval(R.int); el.classList.remove('fin', 'none'); R.fin = R.none = false;
  $('#rName').textContent = nombre || '';
  const m = String(desc || '').match(/(\d+(?:[.,]\d+)?)\s*(s|seg|''|"|'|min|m\b)?/i);
  if (!m) { R.none = true; el.classList.add('none'); $('#rLbl').textContent = (desc ? String(desc).charAt(0).toUpperCase() + String(desc).slice(1) + ': sigue' : 'Sin descanso marcado: sigue') + ' con el siguiente ejercicio'; $('#rTime').textContent = ''; el.hidden = false; R.done = setTimeout(ocultarDescanso, 3000); return; }
  const n = parseFloat(m[1].replace(',', '.')), u = (m[2] || 's').toLowerCase();
  R.tot = Math.round(u === "'" || u.startsWith('m') ? n * 60 : n); R.end = Date.now() + R.tot * 1000;
  $('#rLbl').textContent = 'Descanso'; el.hidden = false; tick(); R.int = setInterval(tick, 250);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (R.int) tick(); if (S.auth?.modo === 'dep') enviarRegs(); else vaciarCola(); } });

iniciar();
