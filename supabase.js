// Ders Notlarım — Supabase PostgREST + Storage yardımcı modülü (sıfır harici bağımlılık)
const crypto = require('crypto');

const SUPABASE_URL = String(process.env.SUPABASE_URL || 'https://lrzsmgabykakvjhrvmol.supabase.co').replace(/\/+$/, '');
const SUPABASE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const STORAGE_BUCKET = process.env.SUPABASE_BUCKET || 'ders-notlari-files';

function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

function newId() {
  return crypto.randomBytes(15).toString('base64url');
}

function baseHeaders(extra = {}) {
  if (!SUPABASE_KEY) {
    const err = new Error('SUPABASE_SERVICE_ROLE_KEY tanımlı değil.');
    err.status = 500;
    throw err;
  }
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    ...extra,
  };
}

async function parseErrorResponse(resp, context) {
  let text = '';
  try { text = await resp.text(); } catch { /* ignore */ }
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { /* ignore */ }
  const msg = parsed?.message || parsed?.error || parsed?.msg || text || `HTTP ${resp.status}`;
  const err = new Error(`Supabase [${context}] (${resp.status}): ${msg}`);
  err.status = resp.status >= 400 && resp.status < 600 ? resp.status : 500;
  err.sbCode = parsed?.code || '';
  return err;
}

async function sbSelect(table, query = '') {
  const qs = query ? (query.startsWith('?') ? query : `?${query}`) : '';
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: 'GET',
    headers: baseHeaders({ Accept: 'application/json' }),
  });
  if (!resp.ok) throw await parseErrorResponse(resp, `SELECT ${table}`);
  return resp.json();
}

async function sbSelectOne(table, query = '') {
  const sep = query ? '&' : '';
  const rows = await sbSelect(table, `${query}${sep}limit=1`);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function sbInsert(table, payload, opts = {}) {
  const prefer = ['return=representation'];
  if (opts.upsert) prefer.push('resolution=merge-duplicates');
  const qs = opts.onConflict ? `?on_conflict=${encodeURIComponent(opts.onConflict)}` : '';
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: 'POST',
    headers: baseHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: prefer.join(','),
    }),
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw await parseErrorResponse(resp, `INSERT ${table}`);
  return resp.json();
}

async function sbUpdate(table, matchQuery, payload) {
  const qs = matchQuery.startsWith('?') ? matchQuery : `?${matchQuery}`;
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: 'PATCH',
    headers: baseHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: 'return=representation',
    }),
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw await parseErrorResponse(resp, `UPDATE ${table}`);
  return resp.json();
}

async function sbDelete(table, matchQuery) {
  const qs = matchQuery.startsWith('?') ? matchQuery : `?${matchQuery}`;
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: 'DELETE',
    headers: baseHeaders({
      Accept: 'application/json',
      Prefer: 'return=representation',
    }),
  });
  if (!resp.ok) throw await parseErrorResponse(resp, `DELETE ${table}`);
  return resp.json();
}

function encodeStoragePath(storagePath) {
  return String(storagePath || '')
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function sbStorageUpload(storagePath, buffer, contentType = 'application/octet-stream') {
  const enc = encodeStoragePath(storagePath);
  const resp = await fetch(`${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${enc}`, {
    method: 'POST',
    headers: baseHeaders({
      'Content-Type': contentType,
      'x-upsert': 'true',
    }),
    body: buffer,
  });
  if (!resp.ok) throw await parseErrorResponse(resp, `STORAGE UPLOAD ${storagePath}`);
  return resp.json().catch(() => ({ Key: `${STORAGE_BUCKET}/${storagePath}` }));
}

async function sbStorageDownload(storagePath) {
  const enc = encodeStoragePath(storagePath);
  const resp = await fetch(`${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${enc}`, {
    method: 'GET',
    headers: baseHeaders(),
  });
  if (!resp.ok) {
    const err = await parseErrorResponse(resp, `STORAGE DOWNLOAD ${storagePath}`);
    if (resp.status === 400 || resp.status === 404) err.status = 404;
    throw err;
  }
  const ab = await resp.arrayBuffer();
  return Buffer.from(ab);
}

async function sbStorageDelete(paths) {
  const list = (Array.isArray(paths) ? paths : [paths]).filter((p) => typeof p === 'string' && p.trim());
  if (!list.length) return [];
  const resp = await fetch(`${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}`, {
    method: 'DELETE',
    headers: baseHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefixes: list }),
  });
  if (!resp.ok) throw await parseErrorResponse(resp, 'STORAGE DELETE');
  return resp.json().catch(() => []);
}

async function sbStorageList(prefix = '', limit = 1000) {
  const resp = await fetch(`${SUPABASE_URL}/storage/v1/object/list/${STORAGE_BUCKET}`, {
    method: 'POST',
    headers: baseHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefix, limit, offset: 0 }),
  });
  if (!resp.ok) throw await parseErrorResponse(resp, `STORAGE LIST ${prefix}`);
  return resp.json();
}

module.exports = {
  SUPABASE_URL,
  STORAGE_BUCKET,
  isSupabaseConfigured,
  newId,
  sbSelect,
  sbSelectOne,
  sbInsert,
  sbUpdate,
  sbDelete,
  sbStorageUpload,
  sbStorageDownload,
  sbStorageDelete,
  sbStorageList,
};
