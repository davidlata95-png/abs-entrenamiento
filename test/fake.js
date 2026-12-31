// Simulación mínima de Apps Script para probar Codigo.gs en Node
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');
function makeSheet(name) {
  const rows = [];
  const sh = {
    name, rows,
    getLastRow: () => rows.length,
    getLastColumn: () => Math.max(0, ...rows.map(r => r.length)),
    appendRow: r => rows.push(r.slice()),
    setFrozenRows: () => {},
    deleteRow: i => rows.splice(i - 1, 1),
    getRange: (a, c, nr, nc) => {
      if (typeof a === 'string') { const m = a.match(/([A-Z])(\d+)/); c = m[1].charCodeAt(0) - 64; a = +m[2]; nr = 1; nc = 1; }
      nr = nr || 1; nc = nc || 1;
      return {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((rows[a - 1 + i] || [])[c - 1 + j]) ?? '')),
        getDisplayValues() { return this.getValues().map(r => r.map(String)); },
        getValue: () => ((rows[a - 1] || [])[c - 1]) ?? '',
        setValue: v => { while (rows.length < a) rows.push([]); rows[a - 1][c - 1] = v; },
        setValues: vals => vals.forEach((r, i) => { while (rows.length < a + i) rows.push([]); r.forEach((v, j) => rows[a - 1 + i][c - 1 + j] = v); }),
      };
    },
  };
  return sh;
}
function load() {
  const sheets = {};
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = makeSheet(n)) };
  ['Registro', 'Comentarios', 'App'].forEach(n => ss.insertSheet(n));
  const ctx = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => { const P = global.__plani || []; return { getName: () => 'Plani prueba', getSheets: () => P.map(x => { const sh = makeSheet(x.name); x.rows.forEach(r => sh.appendRow(r)); sh.getName = () => x.name; return sh; }) }; } },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    UrlFetchApp: { fetch: (u, o) => { const r = (global.__strava || (() => ({ code: 404, body: '{}' })))(u, o || {}); return { getResponseCode: () => r.code, getContentText: () => r.body }; } },
    HtmlService: { XFrameOptionsMode: { ALLOWALL: 1 }, createHtmlOutput: h => ({ html: h, setTitle() { return this; }, setXFrameOptionsMode() { return this; } }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType() { return this; }, text: t }) },
    PropertiesService: (() => { const P = {}; const sp = { getProperty: k => P[k] ?? null, setProperty: (k, v) => { P[k] = v; }, getKeys: () => Object.keys(P), deleteProperty: k => { delete P[k]; } }; return { getScriptProperties: () => sp }; })(),
    DriveApp: (() => { const F = global.__drive = {}; let n = 0; const folder = { getId: () => 'dir1', createFile: b => { const id = 'f' + (++n); F[id] = { blob: b, trashed: false }; return { getId: () => id }; } };
      return { createFolder: () => folder, getFolderById: () => folder, getFileById: id => { if (!F[id]) throw new Error('no'); return { getBlob: () => F[id].blob, setTrashed: t => { F[id].trashed = t; } }; } }; })(),
    Utilities: {
      base64Decode: t => Array.from(Buffer.from(t, 'base64')).map(b => b > 127 ? b - 256 : b),
      base64Encode: b => Buffer.from(b.map(x => x & 255)).toString('base64'),
      newBlob: (bytes, mime, name) => ({ getBytes: () => bytes, getContentType: () => mime, getName: () => name }),
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
      getUuid: () => crypto.randomUUID(),
      formatDate: (d, tz, f) => f === 'u' ? String((d.getDay() + 6) % 7 + 1) : d.toISOString().slice(0, 10),
      computeHmacSha256Signature: (s, k) => Array.from(crypto.createHmac('sha256', k).update(s).digest()),
      base64EncodeWebSafe: b => Buffer.from(b.map(x => x & 255)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      computeDigest: (_, s) => Array.from(crypto.createHash('sha256').update(s).digest()).map(b => b > 127 ? b - 256 : b),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Codigo.gs', 'utf8') + '\n;this.doPost=doPost;this.doGet=doGet;this.avisosDiarios=avisosDiarios;this.avisosNoche=avisosNoche;this.resumenSesion_=resumenSesion_;', ctx);
  const post = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  const get = params => { const o = ctx.doGet({ parameter: params }); return o.text ? JSON.parse(o.text) : o; };
  return { post, get, sheets, ctx };
}
module.exports = { load };
