// Ders Notlarım — Express sunucu + Supabase (PostgreSQL & Storage) + Firebase Auth doğrulama
// Günlük Firestore kotası olmadan sınırsız okuma/yazma + 1 GB Supabase Storage + Google Drive PDF proxy.
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const {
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
} = require('./supabase');

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8'),
);

const adminApp = initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const ADMIN_EMAIL = 'dingazemir7@gmail.com';
const BOOK_CHUNK_SIZE = 700 * 1024;          // 700 KiB parça boyutu (tarayıcı ilerleme çubuğu için)
const MAX_CHUNK_BYTES = 750 * 1024;
const MAX_BOOK_BYTES = 50 * 1024 * 1024;     // Supabase Storage ücretsiz tek dosya sınırı: 50 MB (daha büyükler için Drive!)
const MAX_BOOK_CHUNKS = 76;                  // ~52 MB
const MAX_NOTE_PDF_BYTES = 30 * 1024 * 1024; // 30 MB tek istekte PDF not yükleme
const BOOK_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const DRIVE_ID_RE = /^[A-Za-z0-9_-]{10,80}$/;
const INDEX_RE = /^\d{1,3}$/;
const PDF_FILE_RE = /^.+\.pdf$/i;
const THUMB_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
const PDF_MAGIC = Buffer.from('%PDF-');

const BOOK_UPLOAD_TMP_DIR = path.join(os.tmpdir(), 'dn-book-uploads');
try { fs.mkdirSync(BOOK_UPLOAD_TMP_DIR, { recursive: true }); } catch { /* ignore */ }

let dataVersion = Date.now();
let dataSnapshotCache = null; // { version, expiresAt, rawBuf, gzBuf }
const DATA_SNAPSHOT_TTL_MS = 60 * 1000;
function bumpDataVersion() {
  dataVersion += 1;
  dataSnapshotCache = null;
}

function isGzipBuffer(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
}

function isValidPdfOrGzipPdfHead(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 5) return false;
  const head = buf.subarray(0, Math.min(buf.length, 1024));
  if (head.includes(PDF_MAGIC)) return true;
  if (isGzipBuffer(buf)) {
    try {
      const partial = zlib.gunzipSync(buf.subarray(0, Math.min(buf.length, 65536)), {
        finishFlush: zlib.constants.Z_SYNC_FLUSH,
        maxOutputLength: 262144,
      });
      return partial.subarray(0, Math.min(partial.length, 1024)).includes(PDF_MAGIC);
    } catch {
      return false;
    }
  }
  return false;
}

function maybeGunzipBuffer(buf) {
  if (!isGzipBuffer(buf)) return buf;
  return zlib.gunzipSync(buf, { maxOutputLength: 170 * 1024 * 1024 });
}

function extractDriveFileId(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (DRIVE_ID_RE.test(raw) && !raw.includes('/') && !raw.includes('.')) return raw;
  const patterns = [
    /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,80})/i,
    /drive\.google\.com\/open\?[^#]*\bid=([A-Za-z0-9_-]{10,80})/i,
    /drive\.google\.com\/uc\?[^#]*\bid=([A-Za-z0-9_-]{10,80})/i,
    /drive\.usercontent\.google\.com\/download\?[^#]*\bid=([A-Za-z0-9_-]{10,80})/i,
    /[?&]id=([A-Za-z0-9_-]{10,80})/i,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m && DRIVE_ID_RE.test(m[1])) return m[1];
  }
  return '';
}

function toMs(ts) {
  if (!ts) return Date.now();
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : Date.now();
}

function serializeCourse(row) {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    color: String(row.color || '#3B82F6'),
    ownerId: String(row.owner_id || ''),
    createdAtMs: toMs(row.created_at),
  };
}

function serializeNote(row) {
  const imgPaths = Array.isArray(row.image_paths) ? row.image_paths : [];
  return {
    id: String(row.id),
    title: String(row.title || ''),
    courseId: String(row.course_id || ''),
    kind: row.kind === 'images' ? 'images' : 'pdf',
    fileName: String(row.file_name || ''),
    sizeBytes: Number(row.size_bytes) || 0,
    source: row.source === 'drive' ? 'drive' : 'storage',
    driveFileId: String(row.drive_file_id || ''),
    pageCount: Number(row.page_count) || imgPaths.length || 0,
    chunkCount: row.kind === 'images' ? (Number(row.page_count) || imgPaths.length || 0) : 1,
    tags: Array.isArray(row.tags) ? row.tags : [],
    thumb: row.thumb || null,
    ownerId: String(row.owner_id || ''),
    uploaderName: String(row.uploader_name || ''),
    createdAtMs: toMs(row.created_at),
  };
}

function serializeBook(row) {
  return {
    id: String(row.id),
    title: String(row.title || ''),
    courseId: String(row.course_id || ''),
    fileName: String(row.file_name || ''),
    sizeBytes: Number(row.size_bytes) || 0,
    chunkCount: row.source === 'drive' ? 0 : 1,
    source: row.source === 'drive' ? 'drive' : 'storage',
    driveFileId: String(row.drive_file_id || ''),
    thumb: row.thumb || null,
    ownerId: String(row.owner_id || ''),
    uploaderName: String(row.uploader_name || ''),
    createdAtMs: toMs(row.created_at),
  };
}

const AUDIO_EXT_MIME = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/opus',
  '.webm': 'audio/webm',
};
const AUDIO_FILE_RE = /^.+\.(mp3|m4a|mp4|aac|wav|ogg|oga|opus|webm)$/i;
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const AUDIO_CHUNK_SIZE = 700 * 1024;
const MAX_AUDIO_CHUNKS = 76;
const AUDIO_UPLOAD_TMP_DIR = path.join(os.tmpdir(), 'dn-audio-uploads');
try { fs.mkdirSync(AUDIO_UPLOAD_TMP_DIR, { recursive: true }); } catch { /* ignore */ }

function inferAudioMime(fileName) {
  const ext = path.extname(String(fileName || '')).toLowerCase();
  return AUDIO_EXT_MIME[ext] || 'audio/mpeg';
}

function serializeRecording(row) {
  const fileName = String(row.file_name || `${row.title || 'kayit'}.mp3`);
  const tags = Array.isArray(row.tags) ? row.tags : [];
  const mimeTag = tags.find((t) => typeof t === 'string' && t.startsWith('mime:'));
  return {
    id: String(row.id),
    title: String(row.title || ''),
    courseId: String(row.course_id || ''),
    fileName,
    mimeType: mimeTag ? mimeTag.slice(5) : inferAudioMime(fileName),
    sizeBytes: Number(row.size_bytes) || 0,
    durationSec: Math.max(0, Number(row.page_count) || 0),
    source: row.source === 'drive' ? 'drive' : 'storage',
    driveFileId: String(row.drive_file_id || ''),
    ownerId: String(row.owner_id || ''),
    uploaderName: String(row.uploader_name || ''),
    createdAtMs: toMs(row.created_at),
  };
}

function serializeUser(row) {
  return {
    id: String(row.uid),
    uid: String(row.uid),
    email: String(row.email || ''),
    username: String(row.username || ''),
    displayName: String(row.display_name || ''),
    approved: Boolean(row.approved),
    blocked: Boolean(row.blocked),
    createdAtMs: toMs(row.created_at),
  };
}

function deriveSafeUsername(email, displayName, uid) {
  const trMap = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
  const raw = (email ? email.split('@')[0] : '') || displayName || uid || 'uye';
  let clean = String(raw)
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (ch) => trMap[ch] || '')
    .replace(/[^a-z0-9._-]+/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 30);
  if (clean.length < 3) {
    clean = `uye_${String(uid || '').slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  }
  return clean;
}

// Onay ve profil önbelleği (10 dk — yönetici yetki değiştirince anında silinir)
const approvedCache = new Map();
const APPROVED_TTL_MS = 10 * 60 * 1000;
const userProfileCache = new Map();
const PROFILE_TTL_MS = 5 * 60 * 1000;

// Aktif kitap yükleme oturumları (/tmp/dn-book-uploads/${bookId})
const uploadSessions = new Map();
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

function cleanupBookTmpDir(bookId) {
  try { fs.rmSync(path.join(BOOK_UPLOAD_TMP_DIR, bookId), { recursive: true, force: true }); } catch { /* ignore */ }
}

function pruneCaches() {
  const now = Date.now();
  for (const [uid, entry] of approvedCache) {
    if (!entry || entry.expiresAt <= now) approvedCache.delete(uid);
  }
  for (const [uid, entry] of userProfileCache) {
    if (!entry || entry.expiresAt <= now) userProfileCache.delete(uid);
  }
  for (const [bid, sess] of uploadSessions) {
    if (now - sess.createdAt > SESSION_TTL_MS) {
      uploadSessions.delete(bid);
      cleanupBookTmpDir(bid);
    }
  }
}

function mapDbError(err, fallbackMsg) {
  const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
  return { status, code: err?.sbCode || 'DB_ERROR', error: fallbackMsg };
}

const app = express();
const PORT = process.env.PORT || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.disable('x-powered-by');

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Oturum doğrulanamadı. Lütfen yeniden giriş yap.' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(match[1]);
    const isAdmin = decoded.email === ADMIN_EMAIL && decoded.email_verified === true;
    req.decoded = decoded;
    req.user = {
      uid: decoded.uid,
      email: decoded.email || '',
      displayName: decoded.name || '',
      isAdmin,
      uploaderName: isAdmin ? 'Yönetici' : 'Üye',
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'Oturum süresi doldu. Lütfen yeniden giriş yap.' });
  }
}

async function requireApprovedUser(req, res, next) {
  return requireAuth(req, res, async () => {
    if (req.user.isAdmin) return next();
    const now = Date.now();
    const cached = approvedCache.get(req.user.uid);
    if (cached && cached.expiresAt > now) {
      req.user.uploaderName = cached.uploaderName;
      return next();
    }
    try {
      const row = await sbSelectOne('users', `uid=eq.${encodeURIComponent(req.user.uid)}`);
      if (row && row.approved === true && row.blocked !== true) {
        const uname = String(row.username || '').trim();
        const uploaderName = (uname ? `@${uname}` : (row.display_name || 'Üye')).slice(0, 40);
        approvedCache.set(req.user.uid, { expiresAt: now + APPROVED_TTL_MS, uploaderName });
        req.user.uploaderName = uploaderName;
        return next();
      }
      approvedCache.delete(req.user.uid);
      return res.status(403).json({ error: 'Bu işlem için yönetici onayı gerekiyor.' });
    } catch (err) {
      console.error('[auth/approval]', err?.message);
      return res.status(500).json({ error: 'Üyelik onayı doğrulanamadı.' });
    }
  });
}

async function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user.isAdmin) return next();
    return res.status(403).json({ error: 'Bu işlem yalnızca yöneticiye açıktır.' });
  });
}

// ---- Sağlık Kontrolü ----
app.get('/api/health', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, db: 'supabase' });
});

// ---- Kullanıcı Profili & Onay Durumu (RAM önbellekli — 2ms yanıt) ----
app.get('/api/me', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const now = Date.now();
  const cached = userProfileCache.get(req.user.uid);
  if (cached && cached.expiresAt > now) {
    return res.json(cached.payload);
  }
  try {
    let row = await sbSelectOne('users', `uid=eq.${encodeURIComponent(req.user.uid)}`);
    if (!row) {
      const uname = req.user.isAdmin ? 'yonetici' : deriveSafeUsername(req.user.email, req.user.displayName, req.user.uid);
      const inserted = await sbInsert('users', {
        uid: req.user.uid,
        email: req.user.email || '',
        username: uname,
        display_name: req.user.displayName || (req.user.isAdmin ? 'Yönetici' : uname),
        approved: req.user.isAdmin,
        blocked: false,
      }, { upsert: true, onConflict: 'uid' });
      row = inserted[0] || null;
    }
    const profile = row ? serializeUser(row) : {
      id: req.user.uid,
      uid: req.user.uid,
      email: req.user.email,
      username: req.user.isAdmin ? 'yonetici' : '',
      displayName: req.user.displayName || '',
      approved: req.user.isAdmin,
      blocked: false,
      createdAtMs: Date.now(),
    };
    const approved = req.user.isAdmin || (profile.approved && !profile.blocked);
    const payload = { ok: true, isAdmin: req.user.isAdmin, approved, profile };
    // Yalnızca onaylı üyeleri 5 dk önbellekle; onay bekleyenleri 20 sn önbellekle ki onay anında düşsün
    userProfileCache.set(req.user.uid, { expiresAt: now + (approved ? PROFILE_TTL_MS : 20000), payload });
    if (approved && !req.user.isAdmin) {
      const uname = String(profile.username || '').trim();
      const uploaderName = (uname ? `@${uname}` : (profile.displayName || 'Üye')).slice(0, 40);
      approvedCache.set(req.user.uid, { expiresAt: now + APPROVED_TTL_MS, uploaderName });
    }
    return res.json(payload);
  } catch (err) {
    console.error('[api/me]', err?.message);
    const mapped = mapDbError(err, 'Hesap durumu okunamadı.');
    return res.status(mapped.status).json({ error: mapped.error });
  }
});

app.post('/api/me/ensure', requireAuth, express.json({ limit: '8kb' }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const existing = await sbSelectOne('users', `uid=eq.${encodeURIComponent(req.user.uid)}`);
    if (existing) {
      return res.json({ ok: true, profile: serializeUser(existing) });
    }
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const rawDisplay = typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 60) : '';
    const uname = rawUsername && /^[a-z0-9._-]{3,30}$/.test(rawUsername)
      ? rawUsername
      : deriveSafeUsername(req.user.email, rawDisplay || req.user.displayName, req.user.uid);
    const inserted = await sbInsert('users', {
      uid: req.user.uid,
      email: req.user.email || '',
      username: uname,
      display_name: rawDisplay || req.user.displayName || uname,
      approved: req.user.isAdmin,
      blocked: false,
    }, { upsert: true, onConflict: 'uid' });
    userProfileCache.delete(req.user.uid);
    return res.status(201).json({ ok: true, profile: serializeUser(inserted[0]) });
  } catch (err) {
    console.error('[api/me/ensure]', err?.message);
    const mapped = mapDbError(err, 'Kullanıcı profili kaydedilemedi.');
    return res.status(mapped.status).json({ error: mapped.error });
  }
});

// ---- Yönetici: Kullanıcı Listesi & Onay Yönetimi ----
app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const rows = await sbSelect('users', 'select=*&order=created_at.desc');
    return res.json({ ok: true, users: rows.map(serializeUser) });
  } catch (err) {
    console.error('[admin/users/list]', err?.message);
    return res.status(500).json({ error: 'Üyeler yüklenemedi.' });
  }
});

app.patch('/api/admin/users/:uid', requireAdmin, express.json({ limit: '4kb' }), async (req, res) => {
  const targetUid = String(req.params.uid || '').trim();
  if (!targetUid || targetUid.length > 128) {
    return res.status(400).json({ error: 'Geçersiz kullanıcı kimliği.' });
  }
  const patch = {};
  if (typeof req.body?.approved === 'boolean') patch.approved = req.body.approved;
  if (typeof req.body?.blocked === 'boolean') patch.blocked = req.body.blocked;
  if (!Object.keys(patch).length) {
    return res.status(400).json({ error: 'Güncellenecek alan belirtilmedi.' });
  }
  try {
    const rows = await sbUpdate('users', `uid=eq.${encodeURIComponent(targetUid)}`, patch);
    approvedCache.delete(targetUid);
    userProfileCache.delete(targetUid);
    if (!rows.length) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    return res.json({ ok: true, user: serializeUser(rows[0]) });
  } catch (err) {
    console.error('[admin/users/patch]', err?.message);
    return res.status(500).json({ error: 'Üyelik durumu güncellenemedi.' });
  }
});

app.delete('/api/admin/users/:uid', requireAdmin, async (req, res) => {
  const targetUid = String(req.params.uid || '').trim();
  if (!targetUid || targetUid.length > 128) {
    return res.status(400).json({ error: 'Geçersiz kullanıcı kimliği.' });
  }
  try {
    await sbDelete('users', `uid=eq.${encodeURIComponent(targetUid)}`);
    approvedCache.delete(targetUid);
    userProfileCache.delete(targetUid);
    return res.json({ ok: true });
  } catch (err) {
    console.error('[admin/users/delete]', err?.message);
    return res.status(500).json({ error: 'Kullanıcı silinemedi.' });
  }
});

// ---- Ana Veri Akışı (Dersler + Notlar + Kitaplar + Ses Kayıtları + Duyuru — RAM + gzip önbellekli) ----
app.get('/api/data', requireApprovedUser, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('Vary', 'Accept-Encoding');
  const since = Number(req.query.since || 0);
  if (since && since === dataVersion) {
    return res.json({ ok: true, unchanged: true, version: dataVersion });
  }
  const wantsGzip = /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
  const now = Date.now();
  if (dataSnapshotCache && dataSnapshotCache.version === dataVersion && dataSnapshotCache.expiresAt > now) {
    res.set('Content-Type', 'application/json; charset=utf-8');
    if (wantsGzip) {
      res.set('Content-Encoding', 'gzip');
      res.set('Content-Length', String(dataSnapshotCache.gzBuf.length));
      return res.send(dataSnapshotCache.gzBuf);
    }
    res.set('Content-Length', String(dataSnapshotCache.rawBuf.length));
    return res.send(dataSnapshotCache.rawBuf);
  }
  try {
    const [courseRows, noteRows, bookRows, annRow] = await Promise.all([
      sbSelect('courses', 'select=*&order=name.asc'),
      sbSelect('notes', 'select=*&order=created_at.desc'),
      sbSelect('books', 'select=*&order=created_at.desc'),
      sbSelectOne('settings', 'key=eq.announcement'),
    ]);
    const normalNotes = noteRows.filter((r) => r.kind !== 'audio');
    const audioRows = noteRows.filter((r) => r.kind === 'audio');
    const payload = {
      ok: true,
      version: dataVersion,
      courses: courseRows.map(serializeCourse),
      notes: normalNotes.map(serializeNote),
      books: bookRows.map(serializeBook),
      recordings: audioRows.map(serializeRecording),
      announcement: annRow?.value?.text ? annRow.value : null,
    };
    const rawBuf = Buffer.from(JSON.stringify(payload));
    const gzBuf = zlib.gzipSync(rawBuf, { level: 6 });
    dataSnapshotCache = { version: dataVersion, expiresAt: now + DATA_SNAPSHOT_TTL_MS, rawBuf, gzBuf };
    res.set('Content-Type', 'application/json; charset=utf-8');
    if (wantsGzip) {
      res.set('Content-Encoding', 'gzip');
      res.set('Content-Length', String(gzBuf.length));
      return res.send(gzBuf);
    }
    res.set('Content-Length', String(rawBuf.length));
    return res.send(rawBuf);
  } catch (err) {
    console.error('[api/data]', err?.message);
    return res.status(500).json({ error: 'Veriler yüklenemedi.' });
  }
});

// ---- Dersler (Courses) ----
app.post('/api/courses', requireAdmin, express.json({ limit: '8kb' }), async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const color = typeof req.body?.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(req.body.color)
    ? req.body.color
    : '#3B82F6';
  if (!name || name.length > 80) {
    return res.status(400).json({ error: 'Ders adı 1 ile 80 karakter arasında olmalıdır.' });
  }
  try {
    const id = newId();
    const rows = await sbInsert('courses', { id, name, color, owner_id: req.user.uid });
    bumpDataVersion();
    return res.status(201).json({ ok: true, course: serializeCourse(rows[0]) });
  } catch (err) {
    console.error('[courses/create]', err?.message);
    return res.status(500).json({ error: 'Ders oluşturulamadı.' });
  }
});

app.patch('/api/courses/:id', requireAdmin, express.json({ limit: '8kb' }), async (req, res) => {
  const { id } = req.params;
  if (!BOOK_ID_RE.test(id)) return res.status(400).json({ error: 'Geçersiz ders kimliği.' });
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const color = typeof req.body?.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(req.body.color)
    ? req.body.color
    : '#3B82F6';
  if (!name || name.length > 80) {
    return res.status(400).json({ error: 'Ders adı 1 ile 80 karakter arasında olmalıdır.' });
  }
  try {
    const rows = await sbUpdate('courses', `id=eq.${encodeURIComponent(id)}`, { name, color });
    if (!rows.length) return res.status(404).json({ error: 'Ders bulunamadı.' });
    bumpDataVersion();
    return res.json({ ok: true, course: serializeCourse(rows[0]) });
  } catch (err) {
    console.error('[courses/update]', err?.message);
    return res.status(500).json({ error: 'Ders güncellenemedi.' });
  }
});

app.delete('/api/courses/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  if (!BOOK_ID_RE.test(id)) return res.status(400).json({ error: 'Geçersiz ders kimliği.' });
  try {
    // Önce bu derse ait Supabase Storage dosyalarını topla ve sil
    const [notes, books] = await Promise.all([
      sbSelect('notes', `select=id,storage_path,image_paths&course_id=eq.${encodeURIComponent(id)}`),
      sbSelect('books', `select=id,storage_path&course_id=eq.${encodeURIComponent(id)}`),
    ]);
    const pathsToRemove = [];
    for (const n of notes) {
      if (n.storage_path) pathsToRemove.push(n.storage_path);
      if (Array.isArray(n.image_paths)) pathsToRemove.push(...n.image_paths);
      evictServerFileCache(`note:${n.id}`);
    }
    for (const b of books) {
      if (b.storage_path) pathsToRemove.push(b.storage_path);
      evictServerFileCache(`book:${b.id}`);
    }
    if (pathsToRemove.length) {
      await sbStorageDelete(pathsToRemove).catch(() => {});
    }
    await sbDelete('courses', `id=eq.${encodeURIComponent(id)}`);
    bumpDataVersion();
    return res.json({ ok: true });
  } catch (err) {
    console.error('[courses/delete]', err?.message);
    return res.status(500).json({ error: 'Ders silinemedi.' });
  }
});

// ---- Duyuru (Announcement) ----
app.put('/api/admin/announcement', requireAdmin, express.json({ limit: '8kb' }), async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 600) : '';
  if (!text) return res.status(400).json({ error: 'Duyuru metni boş olamaz.' });
  try {
    const val = { text, updatedAtMs: Date.now(), updatedBy: req.user.uid };
    await sbInsert('settings', { key: 'announcement', value: val, updated_at: new Date().toISOString() }, { upsert: true, onConflict: 'key' });
    bumpDataVersion();
    return res.json({ ok: true, announcement: val });
  } catch (err) {
    console.error('[announcement/save]', err?.message);
    return res.status(500).json({ error: 'Duyuru kaydedilemedi.' });
  }
});

app.delete('/api/admin/announcement', requireAdmin, async (_req, res) => {
  try {
    await sbDelete('settings', 'key=eq.announcement');
    bumpDataVersion();
    return res.json({ ok: true });
  } catch (err) {
    console.error('[announcement/delete]', err?.message);
    return res.status(500).json({ error: 'Duyuru kaldırılamadı.' });
  }
});

// ---- Ders Notları (PDF + Fotoğraf + Google Drive) ----
function sanitizeTags(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const t of raw) {
    const clean = String(t || '').trim().toLowerCase().slice(0, 24);
    if (clean && !seen.has(clean) && out.length < 8) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

// PDF not yükleme (tek dosya Supabase Storage'a — ham PDF veya gzip)
app.post('/api/notes/pdf', requireApprovedUser, express.raw({ type: () => true, limit: '31mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length < 5 || req.body.length > MAX_NOTE_PDF_BYTES) {
    return res.status(400).json({ error: 'PDF dosyası 1 bayt ile 30 MB arasında olmalıdır.' });
  }
  let meta = {};
  try {
    const rawMeta = String(req.headers['x-note-meta'] || '');
    meta = JSON.parse(Buffer.from(rawMeta, 'base64').toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'Not bilgileri eksik veya geçersiz.' });
  }

  const title = typeof meta?.title === 'string' ? meta.title.trim() : '';
  const courseId = typeof meta?.courseId === 'string' ? meta.courseId.trim() : '';
  const fileName = typeof meta?.fileName === 'string' ? meta.fileName.trim() : `${title}.pdf`;
  const tags = sanitizeTags(meta?.tags);
  const thumb = (typeof meta?.thumb === 'string' && meta.thumb.length <= 45000 && THUMB_RE.test(meta.thumb)) ? meta.thumb : null;

  if (!title || title.length > 150) return res.status(400).json({ error: 'Not başlığı 1 ile 150 karakter arasında olmalıdır.' });
  if (!courseId || !BOOK_ID_RE.test(courseId)) return res.status(400).json({ error: 'Geçersiz ders seçimi.' });
  if (!isValidPdfOrGzipPdfHead(req.body)) {
    return res.status(400).json({ error: 'Geçersiz PDF dosyası. Yalnızca gerçek PDF yüklenebilir.' });
  }

  try {
    const course = await sbSelectOne('courses', `select=id&id=eq.${encodeURIComponent(courseId)}`);
    if (!course) return res.status(400).json({ error: 'Seçilen ders bulunamadı.' });

    const pdfBuf = maybeGunzipBuffer(req.body);
    const noteId = newId();
    const storagePath = `notes/${noteId}.pdf`;
    await sbStorageUpload(storagePath, pdfBuf, 'application/pdf');
    putServerFileCache(`note:${noteId}`, pdfBuf, fileName);

    const rows = await sbInsert('notes', {
      id: noteId,
      title,
      course_id: courseId,
      kind: 'pdf',
      file_name: fileName.slice(0, 200),
      size_bytes: pdfBuf.length,
      source: 'storage',
      drive_file_id: '',
      storage_path: storagePath,
      image_paths: [],
      page_count: 0,
      tags,
      thumb,
      owner_id: req.user.uid,
      uploader_name: String(req.user.uploaderName || '').slice(0, 40),
    });
    bumpDataVersion();
    return res.status(201).json({ ok: true, note: serializeNote(rows[0]) });
  } catch (err) {
    console.error('[notes/pdf]', err?.message);
    return res.status(500).json({ error: 'PDF not yüklenemedi.' });
  }
});

// Not kapak önizlemesini JSON gövdesiyle kaydet (HTTP 431 başlık sınırı hatasını önler)
app.patch('/api/notes/:noteId/thumb', requireApprovedUser, express.json({ limit: '96kb' }), async (req, res) => {
  const { noteId } = req.params;
  if (!BOOK_ID_RE.test(noteId)) return res.status(400).json({ error: 'Geçersiz not kimliği.' });
  const thumb = (typeof req.body?.thumb === 'string' && req.body.thumb.length <= 45000 && THUMB_RE.test(req.body.thumb))
    ? req.body.thumb
    : null;
  if (!thumb) return res.status(400).json({ error: 'Geçersiz kapak fotoğrafı.' });
  try {
    const row = await sbSelectOne('notes', `select=id,owner_id&id=eq.${encodeURIComponent(noteId)}`);
    if (!row) return res.status(404).json({ error: 'Not bulunamadı.' });
    if (!req.user.isAdmin && row.owner_id !== req.user.uid) {
      return res.status(403).json({ error: 'Bu notu güncelleme yetkin yok.' });
    }
    await sbUpdate('notes', `id=eq.${encodeURIComponent(noteId)}`, { thumb });
    bumpDataVersion();
    return res.json({ ok: true });
  } catch (err) {
    console.error(`[notes/thumb ${noteId}]`, err?.message);
    return res.status(500).json({ error: 'Kapak kaydedilemedi.' });
  }
});

// Fotoğraf notu yükleme (JSON base64 sayfalar -> Supabase Storage)
app.post('/api/notes/images', requireApprovedUser, express.json({ limit: '30mb' }), async (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
  const tags = sanitizeTags(req.body?.tags);
  const thumb = (typeof req.body?.thumb === 'string' && req.body.thumb.length <= 45000 && THUMB_RE.test(req.body.thumb)) ? req.body.thumb : null;
  const rawPages = Array.isArray(req.body?.pages) ? req.body.pages : [];

  if (!title || title.length > 150) return res.status(400).json({ error: 'Not başlığı 1 ile 150 karakter arasında olmalıdır.' });
  if (!courseId || !BOOK_ID_RE.test(courseId)) return res.status(400).json({ error: 'Geçersiz ders seçimi.' });
  if (!rawPages.length || rawPages.length > 40) {
    return res.status(400).json({ error: 'Fotoğraf notu 1 ile 40 sayfa arasında olmalıdır.' });
  }

  try {
    const course = await sbSelectOne('courses', `select=id&id=eq.${encodeURIComponent(courseId)}`);
    if (!course) return res.status(400).json({ error: 'Seçilen ders bulunamadı.' });

    const noteId = newId();
    const imagePaths = [];
    let totalBytes = 0;

    for (let i = 0; i < rawPages.length; i++) {
      const b64 = String(rawPages[i] || '').replace(/^data:image\/[a-z]+;base64,/i, '').trim();
      const buf = Buffer.from(b64, 'base64');
      if (!buf.length || buf.length > 4 * 1024 * 1024) {
        if (imagePaths.length) await sbStorageDelete(imagePaths).catch(() => {});
        return res.status(400).json({ error: `${i + 1}. fotoğraf geçersiz veya çok büyük.` });
      }
      const p = `notes/${noteId}/page_${i}.jpg`;
      await sbStorageUpload(p, buf, 'image/jpeg');
      imagePaths.push(p);
      totalBytes += buf.length;
    }

    const rows = await sbInsert('notes', {
      id: noteId,
      title,
      course_id: courseId,
      kind: 'images',
      file_name: `${title}.jpg`.slice(0, 200),
      size_bytes: totalBytes,
      source: 'storage',
      drive_file_id: '',
      storage_path: '',
      image_paths: imagePaths,
      page_count: imagePaths.length,
      tags,
      thumb,
      owner_id: req.user.uid,
      uploader_name: String(req.user.uploaderName || '').slice(0, 40),
    });
    bumpDataVersion();
    return res.status(201).json({ ok: true, note: serializeNote(rows[0]) });
  } catch (err) {
    console.error('[notes/images]', err?.message);
    return res.status(500).json({ error: 'Fotoğraf notu yüklenemedi.' });
  }
});

// Fotoğraf notu tek sayfasını indir
app.get('/api/files/note-image/:noteId/:index', requireApprovedUser, async (req, res) => {
  const { noteId, index: idxStr } = req.params;
  if (!BOOK_ID_RE.test(noteId) || !INDEX_RE.test(idxStr)) {
    return res.status(400).json({ error: 'Geçersiz sayfa isteği.' });
  }
  const idx = Number(idxStr);
  const storagePath = `notes/${noteId}/page_${idx}.jpg`;
  try {
    const buf = await sbStorageDownload(storagePath);
    res.set('Content-Type', 'image/jpeg');
    res.set('Cache-Control', 'private, max-age=86400');
    res.set('Content-Length', String(buf.length));
    return res.send(buf);
  } catch (err) {
    console.error(`[note-image ${noteId}/${idx}]`, err?.message);
    return res.status(err?.status === 404 ? 404 : 500).json({ error: 'Not fotoğrafı indirilemedi.' });
  }
});

// Not silme
app.delete('/api/notes/:noteId', requireApprovedUser, async (req, res) => {
  const { noteId } = req.params;
  if (!BOOK_ID_RE.test(noteId)) return res.status(400).json({ error: 'Geçersiz not kimliği.' });
  try {
    const row = await sbSelectOne('notes', `id=eq.${encodeURIComponent(noteId)}`);
    if (!row) return res.json({ ok: true });
    if (!req.user.isAdmin && row.owner_id !== req.user.uid) {
      return res.status(403).json({ error: 'Yalnızca kendi yüklediğin notları silebilirsin.' });
    }
    const paths = [];
    if (row.storage_path) paths.push(row.storage_path);
    if (Array.isArray(row.image_paths)) paths.push(...row.image_paths);
    if (paths.length) await sbStorageDelete(paths).catch(() => {});
    await sbDelete('notes', `id=eq.${encodeURIComponent(noteId)}`);
    await sbDelete('qa', `kind=eq.note&doc_id=eq.${encodeURIComponent(noteId)}`).catch(() => {});
    evictServerFileCache(`note:${noteId}`);
    bumpDataVersion();
    return res.json({ ok: true });
  } catch (err) {
    console.error(`[notes/delete ${noteId}]`, err?.message);
    return res.status(500).json({ error: 'Not silinemedi.' });
  }
});

// ---- Not İpuçları (note_tips) ----
app.get('/api/notes/:noteId/tips', requireApprovedUser, async (req, res) => {
  const { noteId } = req.params;
  if (!BOOK_ID_RE.test(noteId)) return res.status(400).json({ error: 'Geçersiz not kimliği.' });
  try {
    const rows = await sbSelect('note_tips', `note_id=eq.${encodeURIComponent(noteId)}&order=created_at.desc`);
    const tips = rows.map((r) => ({
      id: String(r.id),
      text: String(r.text || ''),
      authorName: String(r.author_name || 'Üye'),
      ownerId: String(r.owner_id || ''),
      createdAtMs: toMs(r.created_at),
    }));
    return res.json({ ok: true, tips });
  } catch (err) {
    console.error(`[tips/list ${noteId}]`, err?.message);
    return res.status(500).json({ error: 'Not ipuçları yüklenemedi.' });
  }
});

app.post('/api/notes/:noteId/tips', requireApprovedUser, express.json({ limit: '8kb' }), async (req, res) => {
  const { noteId } = req.params;
  if (!BOOK_ID_RE.test(noteId)) return res.status(400).json({ error: 'Geçersiz not kimliği.' });
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (text.length < 1 || text.length > 500) {
    return res.status(400).json({ error: 'İpucu 1 ile 500 karakter arasında olmalıdır.' });
  }
  try {
    const id = newId();
    const authorName = String(req.user.uploaderName || (req.user.isAdmin ? 'Yönetici' : 'Üye')).slice(0, 40);
    const rows = await sbInsert('note_tips', {
      id,
      note_id: noteId,
      text,
      author_name: authorName,
      owner_id: req.user.uid,
    });
    const r = rows[0];
    return res.status(201).json({
      ok: true,
      tip: {
        id: String(r.id),
        text: String(r.text),
        authorName: String(r.author_name),
        ownerId: String(r.owner_id),
        createdAtMs: toMs(r.created_at),
      },
    });
  } catch (err) {
    console.error(`[tips/create ${noteId}]`, err?.message);
    return res.status(500).json({ error: 'İpucu kaydedilemedi.' });
  }
});

app.delete('/api/notes/:noteId/tips/:tipId', requireApprovedUser, async (req, res) => {
  const { noteId, tipId } = req.params;
  if (!BOOK_ID_RE.test(noteId) || !BOOK_ID_RE.test(tipId)) {
    return res.status(400).json({ error: 'Geçersiz istek.' });
  }
  try {
    const row = await sbSelectOne('note_tips', `id=eq.${encodeURIComponent(tipId)}&note_id=eq.${encodeURIComponent(noteId)}`);
    if (!row) return res.json({ ok: true });
    if (!req.user.isAdmin && row.owner_id !== req.user.uid) {
      return res.status(403).json({ error: 'Yalnızca kendi ipucunu silebilirsin.' });
    }
    await sbDelete('note_tips', `id=eq.${encodeURIComponent(tipId)}`);
    return res.json({ ok: true });
  } catch (err) {
    console.error(`[tips/delete ${tipId}]`, err?.message);
    return res.status(500).json({ error: 'İpucu silinemedi.' });
  }
});

// ---- Kitaplar: Parçalı Yükleme -> Supabase Storage (50 MB'a kadar) ----
function validateBookMeta(body) {
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const courseId = typeof body?.courseId === 'string' ? body.courseId.trim() : '';
  const fileName = typeof body?.fileName === 'string' ? body.fileName.trim() : '';
  const sizeBytes = Number(body?.sizeBytes);

  if (!title || title.length > 150) {
    return { error: 'Kitap adı 1 ile 150 karakter arasında olmalıdır.' };
  }
  if (!courseId || !BOOK_ID_RE.test(courseId)) {
    return { error: 'Geçersiz ders seçimi.' };
  }
  if (!fileName || fileName.length < 5 || fileName.length > 200 || !PDF_FILE_RE.test(fileName)) {
    return { error: 'Yalnızca .pdf uzantılı dosyalar yüklenebilir.' };
  }
  if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > MAX_BOOK_BYTES) {
    return { error: 'Doğrudan yüklenen kitap en fazla 50 MB olabilir. Daha büyük kitaplar için Google Drive sekmesini kullan.' };
  }
  const chunkCount = Math.ceil(sizeBytes / BOOK_CHUNK_SIZE);
  if (chunkCount < 1 || chunkCount > MAX_BOOK_CHUNKS) {
    return { error: 'PDF dosyası izin verilen maksimum boyutu (50 MB) aşıyor.' };
  }
  return { title, courseId, fileName, sizeBytes, chunkCount };
}

app.post('/api/books/init', requireApprovedUser, express.json({ limit: '32kb' }), async (req, res) => {
  pruneCaches();
  const meta = validateBookMeta(req.body);
  if (meta.error) return res.status(400).json({ error: meta.error });

  try {
    const course = await sbSelectOne('courses', `select=id&id=eq.${encodeURIComponent(meta.courseId)}`);
    if (!course) return res.status(400).json({ error: 'Seçilen ders bulunamadı.' });
    const bookId = newId();
    fs.mkdirSync(path.join(BOOK_UPLOAD_TMP_DIR, bookId), { recursive: true });
    uploadSessions.set(bookId, {
      ownerId: req.user.uid,
      uploaderName: req.user.uploaderName || '',
      courseId: meta.courseId,
      fileName: meta.fileName,
      sizeBytes: meta.sizeBytes,
      chunkSize: BOOK_CHUNK_SIZE,
      chunkCount: meta.chunkCount,
      uploaded: new Set(),
      createdAt: Date.now(),
    });
    return res.json({ bookId, chunkSize: BOOK_CHUNK_SIZE, chunkCount: meta.chunkCount });
  } catch (err) {
    console.error('[books/init]', err?.message);
    return res.status(500).json({ error: 'Kitap yükleme başlatılamadı.' });
  }
});

app.put('/api/books/:bookId/chunks/:index', requireApprovedUser, express.raw({ type: () => true, limit: '1mb' }), async (req, res) => {
  const { bookId, index: indexStr } = req.params;
  if (!BOOK_ID_RE.test(bookId) || !INDEX_RE.test(indexStr)) {
    return res.status(400).json({ error: 'Geçersiz kitap veya parça numarası.' });
  }
  const index = Number(indexStr);
  const session = uploadSessions.get(bookId);
  if (!session) {
    return res.status(404).json({ error: 'Yükleme oturumu bulunamadı veya süresi doldu. Lütfen tekrar başlat.' });
  }
  if (!req.user.isAdmin && session.ownerId !== req.user.uid) {
    return res.status(403).json({ error: 'Bu yükleme oturumu başka bir kullanıcıya ait.' });
  }
  if (!Number.isInteger(index) || index < 0 || index >= session.chunkCount) {
    return res.status(400).json({ error: 'Parça numarası geçersiz.' });
  }
  if (!Buffer.isBuffer(req.body) || req.body.length < 1 || req.body.length > MAX_CHUNK_BYTES) {
    return res.status(400).json({ error: 'Geçersiz parça boyutu.' });
  }
  if (index === 0 && !isValidPdfOrGzipPdfHead(req.body)) {
    return res.status(400).json({ error: 'Geçersiz PDF dosyası. Yalnızca gerçek PDF dosyaları yüklenebilir.' });
  }

  try {
    const dir = path.join(BOOK_UPLOAD_TMP_DIR, bookId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${index}.bin`), req.body);
    session.uploaded.add(index);
    return res.json({ ok: true, index, bytes: req.body.length });
  } catch (err) {
    console.error(`[books/chunk ${bookId}_${index}]`, err?.message);
    return res.status(500).json({ error: `Parça ${index + 1} kaydedilemedi.` });
  }
});

app.get('/api/books/:bookId/status', requireApprovedUser, async (req, res) => {
  const { bookId } = req.params;
  if (!BOOK_ID_RE.test(bookId)) return res.status(400).json({ error: 'Geçersiz kitap kimliği.' });
  const session = uploadSessions.get(bookId);
  if (session) {
    if (!req.user.isAdmin && session.ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Bu yükleme oturumuna erişim yetkin yok.' });
    }
    return res.json({ bookId, finalized: false, uploadedIndices: [...session.uploaded].sort((a, b) => a - b) });
  }
  try {
    const existing = await sbSelectOne('books', `select=id,owner_id&id=eq.${encodeURIComponent(bookId)}`);
    if (existing) return res.json({ bookId, finalized: true, uploadedIndices: [] });
    return res.json({ bookId, finalized: false, uploadedIndices: [] });
  } catch {
    return res.json({ bookId, finalized: false, uploadedIndices: [] });
  }
});

app.post('/api/books/:bookId/finalize', requireApprovedUser, express.json({ limit: '128kb' }), async (req, res) => {
  const { bookId } = req.params;
  if (!BOOK_ID_RE.test(bookId)) return res.status(400).json({ error: 'Geçersiz kitap kimliği.' });
  const meta = validateBookMeta(req.body);
  if (meta.error) return res.status(400).json({ error: meta.error });

  const session = uploadSessions.get(bookId);
  if (!session) {
    return res.status(404).json({ error: 'Yükleme oturumu bulunamadı. Lütfen kitabı yeniden yükle.' });
  }
  if (!req.user.isAdmin && session.ownerId !== req.user.uid) {
    return res.status(403).json({ error: 'Bu yükleme oturumu başka bir kullanıcıya ait.' });
  }

  const missingIndices = [];
  for (let i = 0; i < meta.chunkCount; i++) {
    if (!session.uploaded.has(i)) missingIndices.push(i);
  }
  if (missingIndices.length > 0) {
    return res.status(409).json({ error: `${missingIndices.length} parça eksik, yükleme tamamlanmadı.`, missingIndices });
  }

  let thumb = null;
  if (typeof req.body?.thumb === 'string' && req.body.thumb.length <= 45000 && THUMB_RE.test(req.body.thumb)) {
    thumb = req.body.thumb;
  }

  try {
    const dir = path.join(BOOK_UPLOAD_TMP_DIR, bookId);
    const parts = [];
    for (let i = 0; i < meta.chunkCount; i++) {
      parts.push(fs.readFileSync(path.join(dir, `${i}.bin`)));
    }
    const pdfBuf = maybeGunzipBuffer(Buffer.concat(parts));
    if (pdfBuf.length > MAX_BOOK_BYTES) {
      cleanupBookTmpDir(bookId);
      uploadSessions.delete(bookId);
      return res.status(400).json({ error: 'Açılmış PDF 50 MB sınırını aşıyor. Büyük kitapları Google Drive linkiyle ekle.' });
    }

    const storagePath = `books/${bookId}.pdf`;
    await sbStorageUpload(storagePath, pdfBuf, 'application/pdf');
    putServerFileCache(`book:${bookId}`, pdfBuf, meta.fileName);

    const rows = await sbInsert('books', {
      id: bookId,
      title: meta.title,
      course_id: meta.courseId,
      file_name: meta.fileName,
      size_bytes: pdfBuf.length,
      source: 'storage',
      drive_file_id: '',
      storage_path: storagePath,
      thumb,
      owner_id: session.ownerId,
      uploader_name: String(session.uploaderName || req.user.uploaderName || '').slice(0, 40),
    });

    uploadSessions.delete(bookId);
    cleanupBookTmpDir(bookId);
    bumpDataVersion();
    return res.status(201).json({ ok: true, bookId, book: serializeBook(rows[0]) });
  } catch (err) {
    console.error(`[books/finalize ${bookId}]`, err?.message);
    return res.status(500).json({ error: 'Kitap kaydı tamamlanamadı.' });
  }
});

app.delete('/api/books/:bookId', requireApprovedUser, async (req, res) => {
  const { bookId } = req.params;
  if (!BOOK_ID_RE.test(bookId)) return res.status(400).json({ error: 'Geçersiz kitap kimliği.' });
  const session = uploadSessions.get(bookId);
  try {
    const row = await sbSelectOne('books', `id=eq.${encodeURIComponent(bookId)}`);
    if (row) {
      if (!req.user.isAdmin && row.owner_id !== req.user.uid) {
        return res.status(403).json({ error: 'Yalnızca kendi eklediğin kitapları silebilirsin.' });
      }
      if (row.storage_path) await sbStorageDelete([row.storage_path]).catch(() => {});
      await sbDelete('books', `id=eq.${encodeURIComponent(bookId)}`);
      await sbDelete('qa', `kind=eq.book&doc_id=eq.${encodeURIComponent(bookId)}`).catch(() => {});
      bumpDataVersion();
    } else if (session && !req.user.isAdmin && session.ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Bu yükleme oturumunu silme yetkin yok.' });
    }
    uploadSessions.delete(bookId);
    cleanupBookTmpDir(bookId);
    evictServerFileCache(`book:${bookId}`);
    return res.json({ ok: true });
  } catch (err) {
    console.error(`[books/delete ${bookId}]`, err?.message);
    return res.status(500).json({ error: 'Kitap silinemedi.' });
  }
});

app.patch('/api/books/:bookId', requireApprovedUser, express.json({ limit: '96kb' }), async (req, res) => {
  const { bookId } = req.params;
  if (!BOOK_ID_RE.test(bookId)) return res.status(400).json({ error: 'Geçersiz kitap kimliği.' });
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  if (!title || title.length > 150) {
    return res.status(400).json({ error: 'Kitap adı 1 ile 150 karakter arasında olmalıdır.' });
  }

  const updateData = { title };
  if (Object.prototype.hasOwnProperty.call(req.body || {}, 'thumb')) {
    if (req.body.thumb === null) {
      updateData.thumb = null;
    } else if (typeof req.body.thumb === 'string' && req.body.thumb.length <= 45000 && THUMB_RE.test(req.body.thumb)) {
      updateData.thumb = req.body.thumb;
    } else {
      return res.status(400).json({ error: 'Geçersiz kapak fotoğrafı formatı veya boyutu.' });
    }
  }

  try {
    const row = await sbSelectOne('books', `id=eq.${encodeURIComponent(bookId)}`);
    if (!row) return res.status(404).json({ error: 'Kitap bulunamadı.' });
    if (!req.user.isAdmin && row.owner_id !== req.user.uid) {
      return res.status(403).json({ error: 'Yalnızca kendi eklediğin kitapları düzenleyebilirsin.' });
    }
    const updated = await sbUpdate('books', `id=eq.${encodeURIComponent(bookId)}`, updateData);
    bumpDataVersion();
    return res.json({
      ok: true,
      title,
      thumbUpdated: Object.prototype.hasOwnProperty.call(updateData, 'thumb'),
      book: updated[0] ? serializeBook(updated[0]) : null,
    });
  } catch (err) {
    console.error(`[books/rename ${bookId}]`, err?.message);
    return res.status(500).json({ error: 'Kitap güncellenemedi.' });
  }
});

// ---- Cloud Run Sunucu Dosya Önbelleği + Google Drive Motoru ----
const FILE_CACHE_DIR = path.join(os.tmpdir(), 'dn-file-cache');
const MAX_SERVER_CACHE_BYTES = 140 * 1024 * 1024;
const MAX_DRIVE_PDF_BYTES = 160 * 1024 * 1024;
const fileCacheIndex = new Map();
let serverCacheTotalBytes = 0;
const inFlightServerFiles = new Map();

try { fs.mkdirSync(FILE_CACHE_DIR, { recursive: true }); } catch { /* ignore */ }

function safeCacheFilePath(cacheKey) {
  return path.join(FILE_CACHE_DIR, `${cacheKey.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`);
}

function evictServerFileCache(cacheKey) {
  const entry = fileCacheIndex.get(cacheKey);
  if (!entry) return;
  fileCacheIndex.delete(cacheKey);
  serverCacheTotalBytes = Math.max(0, serverCacheTotalBytes - entry.size);
  try { fs.unlinkSync(entry.filePath); } catch { /* ignore */ }
}

function putServerFileCache(cacheKey, buf, fileName) {
  if (!Buffer.isBuffer(buf) || !buf.length || buf.length > MAX_SERVER_CACHE_BYTES) return null;
  evictServerFileCache(cacheKey);
  while (serverCacheTotalBytes + buf.length > MAX_SERVER_CACHE_BYTES && fileCacheIndex.size > 0) {
    let oldestKey = null;
    let oldestTime = Infinity;
    for (const [k, v] of fileCacheIndex.entries()) {
      if (v.lastAccess < oldestTime) {
        oldestTime = v.lastAccess;
        oldestKey = k;
      }
    }
    if (!oldestKey) break;
    evictServerFileCache(oldestKey);
  }
  const filePath = safeCacheFilePath(cacheKey);
  try {
    fs.writeFileSync(filePath, buf);
    const entry = { filePath, size: buf.length, lastAccess: Date.now(), fileName: fileName || 'belge.pdf' };
    fileCacheIndex.set(cacheKey, entry);
    serverCacheTotalBytes += buf.length;
    return entry;
  } catch (err) {
    console.error('[file-cache/write]', err?.message);
    return null;
  }
}

function buildDriveDownloadUrl(driveFileId, confirmToken = 't', uuid = '') {
  const u = new URL('https://drive.usercontent.google.com/download');
  u.searchParams.set('id', driveFileId);
  u.searchParams.set('export', 'download');
  u.searchParams.set('authuser', '0');
  if (confirmToken) u.searchParams.set('confirm', confirmToken);
  if (uuid) u.searchParams.set('uuid', uuid);
  return u.toString();
}

function parseDriveConfirmForm(html) {
  const confirmMatch = html.match(/name="confirm"\s+value="([^"]+)"/i) || html.match(/confirm=([0-9A-Za-z_-]+)/i);
  const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/i);
  return {
    confirm: confirmMatch ? confirmMatch[1] : 't',
    uuid: uuidMatch ? uuidMatch[1] : '',
  };
}

function parseFileNameFromDisposition(header) {
  const h = String(header || '');
  const utf8 = h.match(/filename\*=UTF-8''([^;\r\n]+)/i);
  if (utf8) {
    try { return decodeURIComponent(utf8[1]).trim(); } catch { /* ignore */ }
  }
  const plain = h.match(/filename="?([^";\r\n]+)"?/i);
  return plain ? plain[1].trim() : '';
}

async function fetchDriveResponse(driveFileId, { rangeHeader = '', timeoutMs = 45000 } = {}) {
  const headers = { 'User-Agent': 'Mozilla/5.0 (compatible; DersNotlarim/1.0)' };
  if (rangeHeader) headers.Range = rangeHeader;
  const doFetch = async (url) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { headers, redirect: 'follow', signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  };
  let resp = await doFetch(buildDriveDownloadUrl(driveFileId, 't'));
  const ct = String(resp.headers.get('content-type') || '').toLowerCase();
  if (resp.ok && ct.includes('text/html')) {
    const html = await resp.text();
    if (/accounts\.google\.com|ServiceLogin|Sign in|Oturum aç/i.test(html)) {
      const err = new Error('Bu Drive dosyası herkese açık değil. Drive’da Paylaş → "Bağlantıya sahip olan herkes (Görüntüleyen)" yapıp tekrar dene.');
      err.status = 403;
      throw err;
    }
    const { confirm, uuid } = parseDriveConfirmForm(html);
    if (uuid || confirm) resp = await doFetch(buildDriveDownloadUrl(driveFileId, confirm, uuid));
  }
  return resp;
}

async function probePublicDrivePdf(driveFileId) {
  const resp = await fetchDriveResponse(driveFileId, { rangeHeader: 'bytes=0-4095', timeoutMs: 25000 });
  if (!resp.ok && resp.status !== 206) {
    const err = new Error(resp.status === 404
      ? 'Google Drive dosyası bulunamadı. Linki kontrol et.'
      : resp.status === 401 || resp.status === 403
        ? 'Bu Drive dosyasına erişilemiyor. Paylaşım ayarını "Bağlantıya sahip olan herkes" yap.'
        : `Google Drive yanıt vermedi (HTTP ${resp.status}).`);
    err.status = resp.status === 404 ? 400 : (resp.status === 401 || resp.status === 403 ? 403 : 502);
    throw err;
  }
  const ct = String(resp.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    const err = new Error('Bu Drive linki doğrudan PDF indirmiyor. Paylaşım ayarını "Bağlantıya sahip olan herkes (Görüntüleyen)" olarak aç.');
    err.status = 400;
    throw err;
  }
  const reader = resp.body?.getReader?.();
  const chunks = [];
  let collected = 0;
  if (reader) {
    try {
      while (collected < 4096) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) { chunks.push(Buffer.from(value)); collected += value.byteLength; }
      }
    } finally {
      try { await reader.cancel(); } catch { /* ignore */ }
    }
  } else {
    const ab = await resp.arrayBuffer();
    chunks.push(Buffer.from(ab.slice(0, 4096)));
  }
  const head = Buffer.concat(chunks);
  if (!head.subarray(0, Math.min(head.length, 1024)).includes(PDF_MAGIC)) {
    const err = new Error('Seçilen Google Drive dosyası geçerli bir PDF değil.');
    err.status = 400;
    throw err;
  }
  let sizeBytes = 0;
  const contentRange = String(resp.headers.get('content-range') || '');
  const rangeTotal = contentRange.match(/\/(\d+)$/);
  if (rangeTotal) sizeBytes = Number(rangeTotal[1]);
  else sizeBytes = Number(resp.headers.get('content-length')) || head.length;
  if (sizeBytes > MAX_DRIVE_PDF_BYTES) {
    const err = new Error('Drive PDF dosyası en fazla 160 MB olabilir.');
    err.status = 400;
    throw err;
  }
  const fileName = parseFileNameFromDisposition(resp.headers.get('content-disposition'));
  return { sizeBytes: Math.max(1, sizeBytes), fileName };
}

async function downloadPublicDrivePdf(driveFileId) {
  const resp = await fetchDriveResponse(driveFileId, { timeoutMs: 90000 });
  if (!resp.ok) {
    const err = new Error(resp.status === 403 || resp.status === 404
      ? 'Google Drive dosyasına erişilemiyor. Paylaşım izni kapatılmış veya dosya silinmiş olabilir.'
      : `Google Drive indirme hatası (HTTP ${resp.status}).`);
    err.status = resp.status === 403 ? 403 : 502;
    throw err;
  }
  const ct = String(resp.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    const err = new Error('Google Drive dosyası herkese açık değil veya indirme sınırı nedeniyle HTML döndürdü.');
    err.status = 403;
    throw err;
  }
  const reader = resp.body?.getReader?.();
  const chunks = [];
  let total = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_DRIVE_PDF_BYTES) {
          try { await reader.cancel(); } catch { /* ignore */ }
          const err = new Error('Drive PDF dosyası izin verilen maksimum boyutu (160 MB) aşıyor.');
          err.status = 413;
          throw err;
        }
        chunks.push(Buffer.from(value));
      }
    }
  } else {
    const ab = await resp.arrayBuffer();
    if (ab.byteLength > MAX_DRIVE_PDF_BYTES) {
      const err = new Error('Drive PDF dosyası izin verilen maksimum boyutu (160 MB) aşıyor.');
      err.status = 413;
      throw err;
    }
    chunks.push(Buffer.from(ab));
  }
  const buf = Buffer.concat(chunks);
  if (!buf.subarray(0, Math.min(buf.length, 1024)).includes(PDF_MAGIC)) {
    const err = new Error('Google Drive’dan geçerli bir PDF alınamadı.');
    err.status = 502;
    throw err;
  }
  return buf;
}

// Google Drive Kitap Ekle
app.post('/api/books/drive', requireApprovedUser, express.json({ limit: '96kb' }), async (req, res) => {
  pruneCaches();
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
  const driveFileId = extractDriveFileId(req.body?.driveUrl);

  if (!title || title.length > 150) return res.status(400).json({ error: 'Kitap adı 1 ile 150 karakter arasında olmalıdır.' });
  if (!courseId || !BOOK_ID_RE.test(courseId)) return res.status(400).json({ error: 'Geçersiz ders seçimi.' });
  if (!driveFileId) return res.status(400).json({ error: 'Geçerli bir Google Drive paylaşım linki gir (örn. https://drive.google.com/file/d/.../view).' });

  let thumb = null;
  if (typeof req.body?.thumb === 'string' && req.body.thumb.length <= 45000 && THUMB_RE.test(req.body.thumb)) {
    thumb = req.body.thumb;
  }

  try {
    const [course, probe] = await Promise.all([
      sbSelectOne('courses', `select=id&id=eq.${encodeURIComponent(courseId)}`),
      probePublicDrivePdf(driveFileId),
    ]);
    if (!course) return res.status(400).json({ error: 'Seçilen ders bulunamadı.' });

    const rawName = probe.fileName || `${title}.pdf`;
    const fileName = (/\.pdf$/i.test(rawName) ? rawName : `${rawName}.pdf`).slice(0, 200);
    const bookId = newId();
    const rows = await sbInsert('books', {
      id: bookId,
      title,
      course_id: courseId,
      file_name: fileName,
      size_bytes: probe.sizeBytes,
      source: 'drive',
      drive_file_id: driveFileId,
      storage_path: '',
      thumb,
      owner_id: req.user.uid,
      uploader_name: String(req.user.uploaderName || '').slice(0, 40),
    });
    bumpDataVersion();
    return res.status(201).json({
      ok: true,
      bookId,
      driveFileId,
      sizeBytes: probe.sizeBytes,
      fileName,
      book: serializeBook(rows[0]),
    });
  } catch (err) {
    console.error('[books/drive]', err?.message);
    return res.status(err?.status || 500).json({ error: err?.message || 'Google Drive kitabı eklenemedi.' });
  }
});

// Google Drive Not Ekle
app.post('/api/notes/drive', requireApprovedUser, express.json({ limit: '96kb' }), async (req, res) => {
  pruneCaches();
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
  const driveFileId = extractDriveFileId(req.body?.driveUrl);

  if (!title || title.length > 150) return res.status(400).json({ error: 'Not başlığı 1 ile 150 karakter arasında olmalıdır.' });
  if (!courseId || !BOOK_ID_RE.test(courseId)) return res.status(400).json({ error: 'Geçersiz ders seçimi.' });
  if (!driveFileId) return res.status(400).json({ error: 'Geçerli bir Google Drive paylaşım linki gir (örn. https://drive.google.com/file/d/.../view).' });

  let thumb = null;
  if (typeof req.body?.thumb === 'string' && req.body.thumb.length <= 45000 && THUMB_RE.test(req.body.thumb)) {
    thumb = req.body.thumb;
  }

  try {
    const [course, probe] = await Promise.all([
      sbSelectOne('courses', `select=id&id=eq.${encodeURIComponent(courseId)}`),
      probePublicDrivePdf(driveFileId),
    ]);
    if (!course) return res.status(400).json({ error: 'Seçilen ders bulunamadı.' });

    const rawName = probe.fileName || `${title}.pdf`;
    const fileName = (/\.pdf$/i.test(rawName) ? rawName : `${rawName}.pdf`).slice(0, 200);
    const noteId = newId();
    const rows = await sbInsert('notes', {
      id: noteId,
      title,
      course_id: courseId,
      kind: 'pdf',
      file_name: fileName,
      size_bytes: probe.sizeBytes,
      source: 'drive',
      drive_file_id: driveFileId,
      storage_path: '',
      image_paths: [],
      page_count: 0,
      tags: sanitizeTags(req.body?.tags),
      thumb,
      owner_id: req.user.uid,
      uploader_name: String(req.user.uploaderName || '').slice(0, 40),
    });
    bumpDataVersion();
    return res.status(201).json({
      ok: true,
      noteId,
      driveFileId,
      sizeBytes: probe.sizeBytes,
      fileName,
      note: serializeNote(rows[0]),
    });
  } catch (err) {
    console.error('[notes/drive]', err?.message);
    return res.status(err?.status || 500).json({ error: err?.message || 'Google Drive notu eklenemedi.' });
  }
});

// Sunucu Önbellekli PDF İndirme (Supabase Storage + Google Drive)
app.get('/api/files/:kind/:id', requireApprovedUser, async (req, res) => {
  const { kind, id } = req.params;
  if ((kind !== 'book' && kind !== 'note') || !BOOK_ID_RE.test(id)) {
    return res.status(400).json({ error: 'Geçersiz dosya isteği.' });
  }
  const rawDriveId = typeof req.query.driveFileId === 'string' ? req.query.driveFileId.trim() : '';
  const qDriveId = rawDriveId && DRIVE_ID_RE.test(rawDriveId) ? rawDriveId : '';
  const cacheKey = `${kind}:${id}`;

  const existing = fileCacheIndex.get(cacheKey);
  if (existing && fs.existsSync(existing.filePath)) {
    existing.lastAccess = Date.now();
    res.set('Content-Type', 'application/pdf');
    res.set('Cache-Control', 'private, max-age=86400');
    res.set('X-Cache', 'HIT');
    res.set('Content-Length', String(existing.size));
    const stream = fs.createReadStream(existing.filePath);
    stream.on('error', () => {
      evictServerFileCache(cacheKey);
      if (!res.headersSent) res.status(500).json({ error: 'Önbellek okunamadı.' });
    });
    return stream.pipe(res);
  }
  if (existing) evictServerFileCache(cacheKey);

  let loader = inFlightServerFiles.get(cacheKey);
  if (!loader) {
    loader = (async () => {
      if (qDriveId) {
        const pdfBuf = await downloadPublicDrivePdf(qDriveId);
        const fileName = `${id}.pdf`;
        const cached = putServerFileCache(cacheKey, pdfBuf, fileName);
        return { cached, pdfBuf, fileName };
      }

      const table = kind === 'book' ? 'books' : 'notes';
      const row = await sbSelectOne(table, `id=eq.${encodeURIComponent(id)}`);
      if (!row) {
        const err = new Error(kind === 'book' ? 'Kitap bulunamadı.' : 'Not bulunamadı.');
        err.status = 404;
        throw err;
      }
      const fileName = String(row.file_name || `${row.title || 'belge'}.pdf`);
      let pdfBuf;
      if (row.source === 'drive' && row.drive_file_id && DRIVE_ID_RE.test(row.drive_file_id)) {
        pdfBuf = await downloadPublicDrivePdf(row.drive_file_id);
      } else {
        if (kind === 'note' && row.kind === 'images') {
          const err = new Error('Fotoğraf notları doğrudan görüntülenir.');
          err.status = 400;
          throw err;
        }
        const storagePath = row.storage_path || `${kind === 'book' ? 'books' : 'notes'}/${id}.pdf`;
        pdfBuf = maybeGunzipBuffer(await sbStorageDownload(storagePath));
      }

      const cached = putServerFileCache(cacheKey, pdfBuf, fileName);
      return { cached, pdfBuf, fileName };
    })();
    inFlightServerFiles.set(cacheKey, loader);
    loader.finally(() => inFlightServerFiles.delete(cacheKey)).catch(() => {});
  }

  try {
    const result = await loader;
    if (result.cached && fs.existsSync(result.cached.filePath)) {
      result.cached.lastAccess = Date.now();
      res.set('Content-Type', 'application/pdf');
      res.set('Cache-Control', 'private, max-age=86400');
      res.set('X-Cache', 'MISS');
      res.set('Content-Length', String(result.cached.size));
      return fs.createReadStream(result.cached.filePath).pipe(res);
    }
    res.set('Content-Type', 'application/pdf');
    res.set('Cache-Control', 'private, max-age=3600');
    res.set('X-Cache', 'BYPASS');
    res.set('Content-Length', String(result.pdfBuf.length));
    return res.send(result.pdfBuf);
  } catch (err) {
    console.error(`[files/${kind}/${id}]`, err?.message);
    return res.status(err?.status || 500).json({ error: err?.message || 'Dosya indirilemedi.' });
  }
});

// ---- Ders Ses Kayıtları (Supabase Storage 50 MB'a kadar + Google Drive + HTTP Range Akışı) ----
const audioUploadSessions = new Map();
const audioStreamTokens = new Map(); // token -> { recId, uid, expiresAt }
const AUDIO_TOKEN_TTL_MS = 25 * 60 * 1000;

function cleanupAudioTmpDir(recId) {
  try { fs.rmSync(path.join(AUDIO_UPLOAD_TMP_DIR, recId), { recursive: true, force: true }); } catch { /* ignore */ }
}

function pruneAudioState() {
  const now = Date.now();
  for (const [id, s] of audioUploadSessions) {
    if (now - s.createdAt > SESSION_TTL_MS) {
      audioUploadSessions.delete(id);
      cleanupAudioTmpDir(id);
    }
  }
  for (const [tok, entry] of audioStreamTokens) {
    if (!entry || entry.expiresAt <= now) audioStreamTokens.delete(tok);
  }
}

function validateAudioMeta(body) {
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const courseId = typeof body?.courseId === 'string' ? body.courseId.trim() : '';
  const fileName = typeof body?.fileName === 'string' ? body.fileName.trim() : '';
  const sizeBytes = Number(body?.sizeBytes);
  const durationSec = Math.max(0, Math.min(86400, Math.round(Number(body?.durationSec) || 0)));

  if (!title || title.length > 150) return { error: 'Ses kaydı başlığı 1 ile 150 karakter arasında olmalıdır.' };
  if (!courseId || !BOOK_ID_RE.test(courseId)) return { error: 'Geçersiz ders seçimi.' };
  if (!fileName || fileName.length < 4 || fileName.length > 200 || !AUDIO_FILE_RE.test(fileName)) {
    return { error: 'Yalnızca MP3, M4A, WAV, OGG, AAC, OPUS veya WebM ses dosyaları yüklenebilir.' };
  }
  if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > MAX_AUDIO_BYTES) {
    return { error: 'Doğrudan yüklenen ses kaydı en fazla 50 MB olabilir. Daha uzun kayıtlar için Google Drive sekmesini kullan.' };
  }
  const chunkCount = Math.ceil(sizeBytes / AUDIO_CHUNK_SIZE);
  if (chunkCount < 1 || chunkCount > MAX_AUDIO_CHUNKS) {
    return { error: 'Ses dosyası izin verilen maksimum boyutu (50 MB) aşıyor.' };
  }
  return { title, courseId, fileName, sizeBytes, durationSec, chunkCount };
}

async function probePublicDriveAudio(driveFileId) {
  const resp = await fetchDriveResponse(driveFileId, { rangeHeader: 'bytes=0-4095', timeoutMs: 25000 });
  if (!resp.ok && resp.status !== 206) {
    const err = new Error(resp.status === 404
      ? 'Google Drive dosyası bulunamadı. Linki kontrol et.'
      : resp.status === 401 || resp.status === 403
        ? 'Bu Drive dosyasına erişilemiyor. Paylaşım ayarını "Bağlantıya sahip olan herkes" yap.'
        : `Google Drive yanıt vermedi (HTTP ${resp.status}).`);
    err.status = resp.status === 404 ? 400 : (resp.status === 401 || resp.status === 403 ? 403 : 502);
    throw err;
  }
  const ct = String(resp.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    const err = new Error('Bu Drive linki doğrudan ses dosyası indirmiyor. Paylaşım ayarını "Bağlantıya sahip olan herkes (Görüntüleyen)" olarak aç.');
    err.status = 400;
    throw err;
  }
  try { await resp.body?.cancel?.(); } catch { /* ignore */ }
  let sizeBytes = 0;
  const contentRange = String(resp.headers.get('content-range') || '');
  const rangeTotal = contentRange.match(/\/(\d+)$/);
  if (rangeTotal) sizeBytes = Number(rangeTotal[1]);
  else sizeBytes = Number(resp.headers.get('content-length')) || 1;
  if (sizeBytes > MAX_DRIVE_PDF_BYTES) {
    const err = new Error('Drive ses dosyası en fazla 160 MB olabilir.');
    err.status = 400;
    throw err;
  }
  const fileName = parseFileNameFromDisposition(resp.headers.get('content-disposition'));
  return { sizeBytes: Math.max(1, sizeBytes), fileName, contentType: ct };
}

async function downloadPublicDriveAudio(driveFileId) {
  const resp = await fetchDriveResponse(driveFileId, { timeoutMs: 90000 });
  if (!resp.ok) {
    const err = new Error(resp.status === 403 || resp.status === 404
      ? 'Google Drive ses dosyasına erişilemiyor. Paylaşım izni kapatılmış veya dosya silinmiş olabilir.'
      : `Google Drive indirme hatası (HTTP ${resp.status}).`);
    err.status = resp.status === 403 ? 403 : 502;
    throw err;
  }
  const ct = String(resp.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    const err = new Error('Google Drive dosyası herkese açık değil veya HTML döndürdü.');
    err.status = 403;
    throw err;
  }
  const reader = resp.body?.getReader?.();
  const chunks = [];
  let total = 0;
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_DRIVE_PDF_BYTES) {
          try { await reader.cancel(); } catch { /* ignore */ }
          const err = new Error('Drive ses dosyası izin verilen maksimum boyutu (160 MB) aşıyor.');
          err.status = 413;
          throw err;
        }
        chunks.push(Buffer.from(value));
      }
    }
  } else {
    const ab = await resp.arrayBuffer();
    if (ab.byteLength > MAX_DRIVE_PDF_BYTES) {
      const err = new Error('Drive ses dosyası izin verilen maksimum boyutu (160 MB) aşıyor.');
      err.status = 413;
      throw err;
    }
    chunks.push(Buffer.from(ab));
  }
  return Buffer.concat(chunks);
}

app.post('/api/recordings/init', requireApprovedUser, express.json({ limit: '32kb' }), async (req, res) => {
  pruneCaches();
  pruneAudioState();
  const meta = validateAudioMeta(req.body);
  if (meta.error) return res.status(400).json({ error: meta.error });
  try {
    const course = await sbSelectOne('courses', `select=id&id=eq.${encodeURIComponent(meta.courseId)}`);
    if (!course) return res.status(400).json({ error: 'Seçilen ders bulunamadı.' });
    const recId = newId();
    fs.mkdirSync(path.join(AUDIO_UPLOAD_TMP_DIR, recId), { recursive: true });
    audioUploadSessions.set(recId, {
      ownerId: req.user.uid,
      uploaderName: req.user.uploaderName || '',
      courseId: meta.courseId,
      fileName: meta.fileName,
      sizeBytes: meta.sizeBytes,
      durationSec: meta.durationSec,
      chunkCount: meta.chunkCount,
      uploaded: new Set(),
      createdAt: Date.now(),
    });
    return res.json({ recId, chunkSize: AUDIO_CHUNK_SIZE, chunkCount: meta.chunkCount });
  } catch (err) {
    console.error('[recordings/init]', err?.message);
    return res.status(500).json({ error: 'Ses kaydı yüklemesi başlatılamadı.' });
  }
});

app.put('/api/recordings/:recId/chunks/:index', requireApprovedUser, express.raw({ type: () => true, limit: '1mb' }), async (req, res) => {
  const { recId, index: idxStr } = req.params;
  if (!BOOK_ID_RE.test(recId) || !INDEX_RE.test(idxStr)) {
    return res.status(400).json({ error: 'Geçersiz kayıt veya parça numarası.' });
  }
  const index = Number(idxStr);
  const session = audioUploadSessions.get(recId);
  if (!session) return res.status(404).json({ error: 'Yükleme oturumu bulunamadı. Tekrar başlat.' });
  if (!req.user.isAdmin && session.ownerId !== req.user.uid) {
    return res.status(403).json({ error: 'Bu yükleme oturumu başka bir kullanıcıya ait.' });
  }
  if (!Number.isInteger(index) || index < 0 || index >= session.chunkCount) {
    return res.status(400).json({ error: 'Parça numarası geçersiz.' });
  }
  if (!Buffer.isBuffer(req.body) || req.body.length < 1 || req.body.length > MAX_CHUNK_BYTES) {
    return res.status(400).json({ error: 'Geçersiz parça boyutu.' });
  }
  try {
    const dir = path.join(AUDIO_UPLOAD_TMP_DIR, recId);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${index}.bin`), req.body);
    session.uploaded.add(index);
    return res.json({ ok: true, index, bytes: req.body.length });
  } catch (err) {
    console.error(`[recordings/chunk ${recId}_${index}]`, err?.message);
    return res.status(500).json({ error: `Parça ${index + 1} kaydedilemedi.` });
  }
});

app.post('/api/recordings/:recId/finalize', requireApprovedUser, express.json({ limit: '32kb' }), async (req, res) => {
  const { recId } = req.params;
  if (!BOOK_ID_RE.test(recId)) return res.status(400).json({ error: 'Geçersiz ses kaydı kimliği.' });
  const meta = validateAudioMeta(req.body);
  if (meta.error) return res.status(400).json({ error: meta.error });

  const session = audioUploadSessions.get(recId);
  if (!session) return res.status(404).json({ error: 'Yükleme oturumu bulunamadı. Lütfen yeniden yükle.' });
  if (!req.user.isAdmin && session.ownerId !== req.user.uid) {
    return res.status(403).json({ error: 'Bu yükleme oturumu başka bir kullanıcıya ait.' });
  }
  const missing = [];
  for (let i = 0; i < meta.chunkCount; i++) {
    if (!session.uploaded.has(i)) missing.push(i);
  }
  if (missing.length) {
    return res.status(409).json({ error: `${missing.length} parça eksik.`, missingIndices: missing });
  }

  try {
    const dir = path.join(AUDIO_UPLOAD_TMP_DIR, recId);
    const parts = [];
    for (let i = 0; i < meta.chunkCount; i++) parts.push(fs.readFileSync(path.join(dir, `${i}.bin`)));
    const audioBuf = Buffer.concat(parts);
    const ext = (path.extname(meta.fileName).toLowerCase() || '.mp3').replace(/[^a-z0-9.]/g, '') || '.mp3';
    const mimeType = inferAudioMime(meta.fileName);
    const storagePath = `recordings/${recId}${ext}`;
    await sbStorageUpload(storagePath, audioBuf, mimeType);
    putServerFileCache(`rec:${recId}`, audioBuf, meta.fileName);

    const rows = await sbInsert('notes', {
      id: recId,
      title: meta.title,
      course_id: meta.courseId,
      kind: 'audio',
      file_name: meta.fileName,
      size_bytes: audioBuf.length,
      source: 'storage',
      drive_file_id: '',
      storage_path: storagePath,
      image_paths: [],
      page_count: meta.durationSec,
      tags: [`mime:${mimeType}`],
      thumb: null,
      owner_id: session.ownerId,
      uploader_name: String(session.uploaderName || req.user.uploaderName || '').slice(0, 40),
    });

    audioUploadSessions.delete(recId);
    cleanupAudioTmpDir(recId);
    bumpDataVersion();
    return res.status(201).json({ ok: true, recording: serializeRecording(rows[0]) });
  } catch (err) {
    console.error(`[recordings/finalize ${recId}]`, err?.message);
    return res.status(500).json({ error: 'Ses kaydı kaydedilemedi.' });
  }
});

app.post('/api/recordings/drive', requireApprovedUser, express.json({ limit: '32kb' }), async (req, res) => {
  pruneCaches();
  pruneAudioState();
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
  const driveFileId = extractDriveFileId(req.body?.driveUrl);
  const durationSec = Math.max(0, Math.min(86400, Math.round(Number(req.body?.durationSec) || 0)));

  if (!title || title.length > 150) return res.status(400).json({ error: 'Ses kaydı başlığı 1 ile 150 karakter arasında olmalıdır.' });
  if (!courseId || !BOOK_ID_RE.test(courseId)) return res.status(400).json({ error: 'Geçersiz ders seçimi.' });
  if (!driveFileId) return res.status(400).json({ error: 'Geçerli bir Google Drive paylaşım linki gir.' });

  try {
    const [course, probe] = await Promise.all([
      sbSelectOne('courses', `select=id&id=eq.${encodeURIComponent(courseId)}`),
      probePublicDriveAudio(driveFileId),
    ]);
    if (!course) return res.status(400).json({ error: 'Seçilen ders bulunamadı.' });
    const rawName = probe.fileName || `${title}.mp3`;
    const fileName = (AUDIO_FILE_RE.test(rawName) ? rawName : `${rawName}.mp3`).slice(0, 200);
    const mimeType = (probe.contentType && probe.contentType.startsWith('audio/'))
      ? probe.contentType.split(';')[0]
      : inferAudioMime(fileName);
    const recId = newId();
    const rows = await sbInsert('notes', {
      id: recId,
      title,
      course_id: courseId,
      kind: 'audio',
      file_name: fileName,
      size_bytes: probe.sizeBytes,
      source: 'drive',
      drive_file_id: driveFileId,
      storage_path: '',
      image_paths: [],
      page_count: durationSec,
      tags: [`mime:${mimeType}`],
      thumb: null,
      owner_id: req.user.uid,
      uploader_name: String(req.user.uploaderName || '').slice(0, 40),
    });
    bumpDataVersion();
    return res.status(201).json({ ok: true, recording: serializeRecording(rows[0]) });
  } catch (err) {
    console.error('[recordings/drive]', err?.message);
    return res.status(err?.status || 500).json({ error: err?.message || 'Google Drive ses kaydı eklenemedi.' });
  }
});

app.patch('/api/recordings/:recId', requireApprovedUser, express.json({ limit: '8kb' }), async (req, res) => {
  const { recId } = req.params;
  if (!BOOK_ID_RE.test(recId)) return res.status(400).json({ error: 'Geçersiz ses kaydı kimliği.' });
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  if (!title || title.length > 150) return res.status(400).json({ error: 'Başlık 1 ile 150 karakter arasında olmalıdır.' });
  try {
    const row = await sbSelectOne('notes', `id=eq.${encodeURIComponent(recId)}&kind=eq.audio`);
    if (!row) return res.status(404).json({ error: 'Ses kaydı bulunamadı.' });
    if (!req.user.isAdmin && row.owner_id !== req.user.uid) {
      return res.status(403).json({ error: 'Yalnızca kendi eklediğin ses kayıtlarını düzenleyebilirsin.' });
    }
    const updated = await sbUpdate('notes', `id=eq.${encodeURIComponent(recId)}`, { title });
    bumpDataVersion();
    return res.json({ ok: true, recording: updated[0] ? serializeRecording(updated[0]) : null });
  } catch (err) {
    console.error(`[recordings/patch ${recId}]`, err?.message);
    return res.status(500).json({ error: 'Ses kaydı güncellenemedi.' });
  }
});

app.delete('/api/recordings/:recId', requireApprovedUser, async (req, res) => {
  const { recId } = req.params;
  if (!BOOK_ID_RE.test(recId)) return res.status(400).json({ error: 'Geçersiz ses kaydı kimliği.' });
  try {
    const row = await sbSelectOne('notes', `id=eq.${encodeURIComponent(recId)}&kind=eq.audio`);
    if (row) {
      if (!req.user.isAdmin && row.owner_id !== req.user.uid) {
        return res.status(403).json({ error: 'Yalnızca kendi eklediğin ses kayıtlarını silebilirsin.' });
      }
      if (row.storage_path) await sbStorageDelete([row.storage_path]).catch(() => {});
      await sbDelete('notes', `id=eq.${encodeURIComponent(recId)}`);
      bumpDataVersion();
    }
    audioUploadSessions.delete(recId);
    cleanupAudioTmpDir(recId);
    evictServerFileCache(`rec:${recId}`);
    return res.json({ ok: true });
  } catch (err) {
    console.error(`[recordings/delete ${recId}]`, err?.message);
    return res.status(500).json({ error: 'Ses kaydı silinemedi.' });
  }
});

// Kısa süreli imzalı ses akış belirteci (<audio> etiketi HTTP Range ile anında sarabilsin diye)
app.post('/api/files/recording/:recId/stream-token', requireApprovedUser, (req, res) => {
  const { recId } = req.params;
  if (!BOOK_ID_RE.test(recId)) return res.status(400).json({ error: 'Geçersiz ses kaydı kimliği.' });
  pruneAudioState();
  const st = newId() + newId();
  audioStreamTokens.set(st, { recId, uid: req.user.uid, expiresAt: Date.now() + AUDIO_TOKEN_TTL_MS });
  res.set('Cache-Control', 'no-store');
  return res.json({ ok: true, token: st, expiresInSec: Math.floor(AUDIO_TOKEN_TTL_MS / 1000) });
});

function requireRecordingAccess(req, res, next) {
  const st = typeof req.query.st === 'string' ? req.query.st.trim() : '';
  if (st) {
    const entry = audioStreamTokens.get(st);
    if (entry && entry.recId === req.params.recId && entry.expiresAt > Date.now()) {
      req.user = { uid: entry.uid, isAdmin: false };
      return next();
    }
    return res.status(401).json({ error: 'Ses akış oturumu sona erdi, lütfen tekrar oynat.' });
  }
  return requireApprovedUser(req, res, next);
}

app.get('/api/files/recording/:recId', requireRecordingAccess, async (req, res) => {
  const { recId } = req.params;
  if (!BOOK_ID_RE.test(recId)) return res.status(400).json({ error: 'Geçersiz ses kaydı kimliği.' });
  const cacheKey = `rec:${recId}`;
  const isDownload = req.query.download === '1';

  const sendRangeFile = (filePath, totalSize, mimeType, fileName) => {
    res.set('Content-Type', mimeType || 'audio/mpeg');
    res.set('Accept-Ranges', 'bytes');
    res.set('Cache-Control', 'private, max-age=3600');
    if (isDownload) {
      const safeName = String(fileName || 'ses_kaydi.mp3').replace(/[\r\n"]/g, '_');
      res.set('Content-Disposition', `attachment; filename="${safeName}"`);
    }
    const range = req.headers.range;
    if (range && !isDownload) {
      const m = String(range).match(/^bytes=(\d*)-(\d*)$/);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(totalSize - 1, Number(m[2])) : totalSize - 1;
        if (start >= 0 && start <= end && end < totalSize) {
          res.status(206);
          res.set('Content-Range', `bytes ${start}-${end}/${totalSize}`);
          res.set('Content-Length', String(end - start + 1));
          return fs.createReadStream(filePath, { start, end }).pipe(res);
        }
      }
      res.status(416);
      res.set('Content-Range', `bytes */${totalSize}`);
      return res.end();
    }
    res.set('Content-Length', String(totalSize));
    return fs.createReadStream(filePath).pipe(res);
  };

  const existing = fileCacheIndex.get(cacheKey);
  if (existing && fs.existsSync(existing.filePath)) {
    existing.lastAccess = Date.now();
    return sendRangeFile(existing.filePath, existing.size, inferAudioMime(existing.fileName), existing.fileName);
  }
  if (existing) evictServerFileCache(cacheKey);

  let loader = inFlightServerFiles.get(cacheKey);
  if (!loader) {
    loader = (async () => {
      const row = await sbSelectOne('notes', `id=eq.${encodeURIComponent(recId)}&kind=eq.audio`);
      if (!row) {
        const err = new Error('Ses kaydı bulunamadı.');
        err.status = 404;
        throw err;
      }
      const fileName = String(row.file_name || `${row.title || 'ses_kaydi'}.mp3`);
      const mimeType = inferAudioMime(fileName);
      let audioBuf;
      if (row.source === 'drive' && row.drive_file_id && DRIVE_ID_RE.test(row.drive_file_id)) {
        audioBuf = await downloadPublicDriveAudio(row.drive_file_id);
      } else {
        const storagePath = row.storage_path || `recordings/${recId}.mp3`;
        audioBuf = await sbStorageDownload(storagePath);
      }
      const cached = putServerFileCache(cacheKey, audioBuf, fileName);
      return { cached, audioBuf, fileName, mimeType };
    })();
    inFlightServerFiles.set(cacheKey, loader);
    loader.finally(() => inFlightServerFiles.delete(cacheKey)).catch(() => {});
  }

  try {
    const result = await loader;
    if (result.cached && fs.existsSync(result.cached.filePath)) {
      result.cached.lastAccess = Date.now();
      return sendRangeFile(result.cached.filePath, result.cached.size, result.mimeType, result.fileName);
    }
    res.set('Content-Type', result.mimeType || 'audio/mpeg');
    res.set('Accept-Ranges', 'bytes');
    res.set('Content-Length', String(result.audioBuf.length));
    return res.send(result.audioBuf);
  } catch (err) {
    console.error(`[files/recording/${recId}]`, err?.message);
    return res.status(err?.status || 500).json({ error: err?.message || 'Ses kaydı yüklenemedi.' });
  }
});

// ---- Sayfa Bazlı Soru-Cevap (Supabase public.qa) ----
const qaListCache = new Map();
const QA_CACHE_TTL_MS = 20 * 1000;

function serializeQaRow(row) {
  const rawReplies = Array.isArray(row.replies) ? row.replies : [];
  return {
    id: String(row.id),
    page: Math.max(1, Number(row.page) || 1),
    text: String(row.text || ''),
    authorName: String(row.author_name || 'Üye'),
    ownerId: String(row.owner_id || ''),
    createdAtMs: toMs(row.created_at),
    replies: rawReplies.map((r) => ({
      id: String(r.id || ''),
      text: String(r.text || ''),
      authorName: String(r.authorName || 'Üye'),
      ownerId: String(r.ownerId || ''),
      createdAtMs: Number(r.createdAtMs) || Date.now(),
    })),
  };
}

app.get('/api/qa/:kind/:docId', requireApprovedUser, async (req, res) => {
  const { kind, docId } = req.params;
  if ((kind !== 'note' && kind !== 'book') || !BOOK_ID_RE.test(docId)) {
    return res.status(400).json({ error: 'Geçersiz belge kimliği.' });
  }
  const cacheKey = `${kind}:${docId}`;
  const now = Date.now();
  const cached = qaListCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return res.json({ ok: true, items: cached.items });
  }
  try {
    const rows = await sbSelect(
      'qa',
      `kind=eq.${encodeURIComponent(kind)}&doc_id=eq.${encodeURIComponent(docId)}&order=created_at.desc&limit=80`,
    );
    const items = rows.map(serializeQaRow);
    qaListCache.set(cacheKey, { expiresAt: now + QA_CACHE_TTL_MS, items });
    return res.json({ ok: true, items });
  } catch (err) {
    console.error(`[qa/list ${cacheKey}]`, err?.message);
    return res.status(500).json({ error: 'Sorular yüklenemedi.' });
  }
});

app.post('/api/qa/:kind/:docId', requireApprovedUser, express.json({ limit: '8kb' }), async (req, res) => {
  const { kind, docId } = req.params;
  if ((kind !== 'note' && kind !== 'book') || !BOOK_ID_RE.test(docId)) {
    return res.status(400).json({ error: 'Geçersiz belge kimliği.' });
  }
  const page = Math.max(1, Math.min(2000, Math.floor(Number(req.body?.page) || 1)));
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (text.length < 2 || text.length > 500) {
    return res.status(400).json({ error: 'Soru 2 ile 500 karakter arasında olmalıdır.' });
  }
  try {
    const parentTable = kind === 'book' ? 'books' : 'notes';
    const parent = await sbSelectOne(parentTable, `select=id&id=eq.${encodeURIComponent(docId)}`);
    if (!parent) return res.status(404).json({ error: 'Belge bulunamadı.' });

    const id = newId();
    const authorName = String(req.user.uploaderName || (req.user.isAdmin ? 'Yönetici' : 'Üye')).slice(0, 40);
    const rows = await sbInsert('qa', {
      id,
      kind,
      doc_id: docId,
      page,
      text,
      author_name: authorName,
      owner_id: req.user.uid,
      replies: [],
    });
    qaListCache.delete(`${kind}:${docId}`);
    return res.status(201).json({ ok: true, item: serializeQaRow(rows[0]) });
  } catch (err) {
    console.error(`[qa/create ${kind}:${docId}]`, err?.message);
    return res.status(500).json({ error: 'Soru kaydedilemedi.' });
  }
});

app.post('/api/qa/:kind/:docId/:qaId/replies', requireApprovedUser, express.json({ limit: '8kb' }), async (req, res) => {
  const { kind, docId, qaId } = req.params;
  if ((kind !== 'note' && kind !== 'book') || !BOOK_ID_RE.test(docId) || !BOOK_ID_RE.test(qaId)) {
    return res.status(400).json({ error: 'Geçersiz istek.' });
  }
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (text.length < 1 || text.length > 400) {
    return res.status(400).json({ error: 'Cevap 1 ile 400 karakter arasında olmalıdır.' });
  }
  try {
    const row = await sbSelectOne('qa', `id=eq.${encodeURIComponent(qaId)}&kind=eq.${encodeURIComponent(kind)}&doc_id=eq.${encodeURIComponent(docId)}`);
    if (!row) return res.status(404).json({ error: 'Soru bulunamadı.' });
    const curReplies = Array.isArray(row.replies) ? row.replies : [];
    if (curReplies.length >= 25) {
      return res.status(400).json({ error: 'Bu soruya en fazla 25 cevap eklenebilir.' });
    }
    const reply = {
      id: `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      text,
      authorName: String(req.user.uploaderName || (req.user.isAdmin ? 'Yönetici' : 'Üye')).slice(0, 40),
      ownerId: req.user.uid,
      createdAtMs: Date.now(),
    };
    await sbUpdate('qa', `id=eq.${encodeURIComponent(qaId)}`, { replies: [...curReplies, reply] });
    qaListCache.delete(`${kind}:${docId}`);
    return res.status(201).json({ ok: true, reply });
  } catch (err) {
    console.error(`[qa/reply ${qaId}]`, err?.message);
    return res.status(500).json({ error: 'Cevap eklenemedi.' });
  }
});

app.delete('/api/qa/:kind/:docId/:qaId', requireApprovedUser, async (req, res) => {
  const { kind, docId, qaId } = req.params;
  if ((kind !== 'note' && kind !== 'book') || !BOOK_ID_RE.test(docId) || !BOOK_ID_RE.test(qaId)) {
    return res.status(400).json({ error: 'Geçersiz istek.' });
  }
  try {
    const row = await sbSelectOne('qa', `id=eq.${encodeURIComponent(qaId)}`);
    if (!row) return res.json({ ok: true });
    if (!req.user.isAdmin && row.owner_id !== req.user.uid) {
      return res.status(403).json({ error: 'Yalnızca kendi sorduğun soruyu silebilirsin.' });
    }
    await sbDelete('qa', `id=eq.${encodeURIComponent(qaId)}`);
    qaListCache.delete(`${kind}:${docId}`);
    return res.json({ ok: true });
  } catch (err) {
    console.error(`[qa/delete ${qaId}]`, err?.message);
    return res.status(500).json({ error: 'Soru silinemedi.' });
  }
});

app.delete('/api/qa/:kind/:docId/:qaId/replies/:replyId', requireApprovedUser, async (req, res) => {
  const { kind, docId, qaId, replyId } = req.params;
  if ((kind !== 'note' && kind !== 'book') || !BOOK_ID_RE.test(docId) || !BOOK_ID_RE.test(qaId)) {
    return res.status(400).json({ error: 'Geçersiz istek.' });
  }
  try {
    const row = await sbSelectOne('qa', `id=eq.${encodeURIComponent(qaId)}`);
    if (!row) return res.json({ ok: true });
    const curReplies = Array.isArray(row.replies) ? row.replies : [];
    const target = curReplies.find((r) => r.id === replyId);
    if (!target) return res.json({ ok: true });
    if (!req.user.isAdmin && target.ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Yalnızca kendi cevabını silebilirsin.' });
    }
    await sbUpdate('qa', `id=eq.${encodeURIComponent(qaId)}`, { replies: curReplies.filter((r) => r.id !== replyId) });
    qaListCache.delete(`${kind}:${docId}`);
    return res.json({ ok: true });
  } catch (err) {
    console.error(`[qa/reply-del ${qaId}]`, err?.message);
    return res.status(500).json({ error: 'Cevap silinemedi.' });
  }
});

// ---- Canlı Ortak Çalışma Odası & Eşzamanlı Pomodoro (100% RAM) ----
const studyRoomMembers = new Map();
const STUDY_ROOM_TTL_MS = 95 * 1000;

function getActiveStudyRoomList() {
  const now = Date.now();
  const list = [];
  for (const [uid, m] of studyRoomMembers.entries()) {
    if (now - m.updatedAt > STUDY_ROOM_TTL_MS) {
      studyRoomMembers.delete(uid);
      continue;
    }
    const remainingSec = (m.pomoRunning && m.pomoEndAt > now)
      ? Math.max(0, Math.ceil((m.pomoEndAt - now) / 1000))
      : 0;
    list.push({
      uid: m.uid,
      name: m.name,
      isAdmin: m.isAdmin,
      courseId: m.courseId,
      courseName: m.courseName,
      docTitle: m.docTitle,
      mode: m.mode,
      pomoRunning: Boolean(m.pomoRunning && remainingSec > 0),
      pomoEndAt: m.pomoEndAt,
      pomoTotalSec: m.pomoTotalSec,
      remainingSec,
    });
  }
  list.sort((a, b) => (b.pomoRunning ? 1 : 0) - (a.pomoRunning ? 1 : 0) || a.name.localeCompare(b.name, 'tr'));
  return list;
}

app.get('/api/study-room/active', requireApprovedUser, (_req, res) => {
  res.set('Cache-Control', 'no-store');
  const learners = getActiveStudyRoomList();
  return res.json({ ok: true, count: learners.length, learners });
});

app.post('/api/study-room/heartbeat', requireApprovedUser, express.json({ limit: '4kb' }), (req, res) => {
  res.set('Cache-Control', 'no-store');
  const now = Date.now();
  const mode = ['focus', 'short', 'long', 'reading'].includes(req.body?.mode) ? req.body.mode : 'reading';
  const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim().slice(0, 128) : '';
  const courseName = typeof req.body?.courseName === 'string' ? req.body.courseName.trim().slice(0, 60) : 'Genel';
  const docTitle = typeof req.body?.docTitle === 'string' ? req.body.docTitle.trim().slice(0, 90) : '';
  const pomoRunning = Boolean(req.body?.pomoRunning);
  const rawRem = Math.max(0, Math.min(7200, Math.floor(Number(req.body?.remainingSec) || 0)));
  const pomoTotalSec = Math.max(60, Math.min(7200, Math.floor(Number(req.body?.totalSec) || 1500)));

  studyRoomMembers.set(req.user.uid, {
    uid: req.user.uid,
    name: String(req.user.uploaderName || (req.user.isAdmin ? 'Yönetici' : 'Üye')).slice(0, 40),
    isAdmin: Boolean(req.user.isAdmin),
    courseId,
    courseName: courseName || 'Genel',
    docTitle,
    mode,
    pomoRunning: pomoRunning && rawRem > 0,
    pomoEndAt: pomoRunning && rawRem > 0 ? now + rawRem * 1000 : 0,
    pomoTotalSec,
    updatedAt: now,
  });
  const learners = getActiveStudyRoomList();
  return res.json({ ok: true, count: learners.length, learners });
});

app.post('/api/study-room/leave', requireApprovedUser, (req, res) => {
  res.set('Cache-Control', 'no-store');
  studyRoomMembers.delete(req.user.uid);
  const learners = getActiveStudyRoomList();
  return res.json({ ok: true, count: learners.length, learners });
});

// ---- Yapay Zeka Çalışma Asistanı (Gemini — ayarlar Supabase settings tablosunda) ----
const AI_MODELS = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'];
const DEFAULT_AI_MODEL = 'gemini-3.5-flash-lite';
const AI_ALLOWED_MODES = new Set(['summary', 'quiz', 'flashcards', 'explain', 'chat']);
const AI_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const AI_CONFIG_TTL_MS = 5 * 60 * 1000;
const AI_RATE_WINDOW_MS = 60 * 60 * 1000;
const AI_RATE_LIMIT_USER = 25;
const AI_RATE_LIMIT_ADMIN = 60;

let aiConfigCache = null;
const aiRateMap = new Map();

function maskApiKey(key) {
  const s = String(key || '').trim();
  if (s.length <= 8) return s ? '••••••••' : '';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

async function getGeminiConfig(forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && aiConfigCache && aiConfigCache.expiresAt > now) return aiConfigCache;
  let apiKey = '';
  let model = DEFAULT_AI_MODEL;
  let source = 'none';
  try {
    const row = await sbSelectOne('settings', 'key=eq.gemini');
    if (row?.value) {
      const k = typeof row.value.apiKey === 'string' ? row.value.apiKey.trim() : '';
      const m = typeof row.value.model === 'string' && AI_MODELS.includes(row.value.model) ? row.value.model : DEFAULT_AI_MODEL;
      if (k) { apiKey = k; model = m; source = 'supabase'; }
    }
  } catch (err) {
    console.error('[ai/config/read]', err?.message);
  }
  if (!apiKey && process.env.GEMINI_API_KEY) {
    apiKey = String(process.env.GEMINI_API_KEY).trim();
    model = AI_MODELS.includes(process.env.GEMINI_MODEL) ? process.env.GEMINI_MODEL : DEFAULT_AI_MODEL;
    source = 'env';
  }
  aiConfigCache = { expiresAt: now + AI_CONFIG_TTL_MS, apiKey, model, source };
  return aiConfigCache;
}

function checkAiRateLimit(uid, isAdmin) {
  const now = Date.now();
  const limit = isAdmin ? AI_RATE_LIMIT_ADMIN : AI_RATE_LIMIT_USER;
  const prev = aiRateMap.get(uid) || [];
  const recent = prev.filter((t) => now - t < AI_RATE_WINDOW_MS);
  if (recent.length >= limit) {
    aiRateMap.set(uid, recent);
    return { allowed: false, remaining: 0, retryAfterMin: Math.max(1, Math.ceil((AI_RATE_WINDOW_MS - (now - recent[0])) / 60000)) };
  }
  recent.push(now);
  aiRateMap.set(uid, recent);
  return { allowed: true, remaining: limit - recent.length };
}

async function callGeminiApi({ apiKey, model, systemInstruction, contents, generationConfig, timeoutMs = 45000 }) {
  const safeModel = AI_MODELS.includes(model) ? model : DEFAULT_AI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const body = { contents, generationConfig: generationConfig || { temperature: 0.4, maxOutputTokens: 2048 } };
    if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const apiMsg = String(data?.error?.message || '');
      if (resp.status === 429) {
        const err = new Error('Gemini ücretsiz istek sınırına ulaşıldı. 15–20 saniye sonra tekrar dene.');
        err.status = 429;
        throw err;
      }
      if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
        const err = new Error(/API key|permission|unauthenticated/i.test(apiMsg)
          ? 'Gemini API anahtarı geçersiz veya yetkisiz. Yönetici ayarlarını kontrol et.'
          : (apiMsg || 'Gemini isteği reddedildi.'));
        err.status = 400;
        throw err;
      }
      const err = new Error(apiMsg || `Gemini servisi yanıt veremedi (HTTP ${resp.status}).`);
      err.status = 502;
      throw err;
    }
    const candidate = data?.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const text = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
    if (!text) {
      const reason = candidate?.finishReason || data?.promptFeedback?.blockReason || '';
      const err = new Error(reason === 'SAFETY'
        ? 'İçerik güvenlik filtresi nedeniyle yanıt üretilemedi.'
        : 'Yapay zeka boş yanıt döndürdü, lütfen tekrar dene.');
      err.status = 502;
      throw err;
    }
    return text;
  } catch (err) {
    if (err?.name === 'AbortError') {
      const e = new Error('Yapay zeka yanıtı zaman aşımına uğradı. Daha kısa bir bölüm seçip tekrar dene.');
      e.status = 504;
      throw e;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

app.get('/api/ai/status', requireApprovedUser, async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  const cfg = await getGeminiConfig();
  return res.json({ configured: Boolean(cfg.apiKey), model: cfg.model });
});

app.get('/api/ai/config', requireAdmin, async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  const cfg = await getGeminiConfig(true);
  return res.json({ configured: Boolean(cfg.apiKey), maskedKey: maskApiKey(cfg.apiKey), model: cfg.model, source: cfg.source, models: AI_MODELS });
});

app.post('/api/ai/config', requireAdmin, express.json({ limit: '16kb' }), async (req, res) => {
  const rawKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
  const model = typeof req.body?.model === 'string' && AI_MODELS.includes(req.body.model) ? req.body.model : DEFAULT_AI_MODEL;
  const existing = await getGeminiConfig(true);
  const apiKey = rawKey || existing.apiKey;
  if (!apiKey || apiKey.length < 10 || apiKey.length > 200 || /\s/.test(apiKey)) {
    return res.status(400).json({ error: 'Geçerli bir Gemini API anahtarı girmelisin (boşluksuz, en az 10 karakter).' });
  }
  try {
    await callGeminiApi({
      apiKey,
      model,
      contents: [{ role: 'user', parts: [{ text: 'Sadece OK yaz.' }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 16 },
      timeoutMs: 20000,
    });
  } catch (err) {
    return res.status(err.status || 400).json({ error: `Anahtar doğrulanamadı: ${err.message}` });
  }
  try {
    await sbInsert('settings', {
      key: 'gemini',
      value: { apiKey, model, updatedBy: req.user.uid, updatedAtMs: Date.now() },
      updated_at: new Date().toISOString(),
    }, { upsert: true, onConflict: 'key' });
    aiConfigCache = { expiresAt: Date.now() + AI_CONFIG_TTL_MS, apiKey, model, source: 'supabase' };
    return res.json({ ok: true, configured: true, maskedKey: maskApiKey(apiKey), model, source: 'supabase' });
  } catch (err) {
    console.error('[ai/config/save]', err?.message);
    return res.status(500).json({ error: 'Yapay zeka ayarları kaydedilemedi.' });
  }
});

app.delete('/api/ai/config', requireAdmin, async (_req, res) => {
  try {
    await sbDelete('settings', 'key=eq.gemini');
    aiConfigCache = null;
    const after = await getGeminiConfig(true);
    return res.json({ ok: true, configured: Boolean(after.apiKey), maskedKey: maskApiKey(after.apiKey), model: after.model, source: after.source });
  } catch (err) {
    console.error('[ai/config/delete]', err?.message);
    return res.status(500).json({ error: 'Yapay zeka anahtarı kaldırılamadı.' });
  }
});

app.post('/api/ai/study', requireApprovedUser, express.json({ limit: '4mb' }), async (req, res) => {
  const cfg = await getGeminiConfig();
  if (!cfg.apiKey) {
    return res.status(503).json({ code: 'AI_NOT_CONFIGURED', error: 'Yapay Zeka Asistanı henüz yönetici tarafından etkinleştirilmedi.' });
  }
  const rate = checkAiRateLimit(req.user.uid, req.user.isAdmin);
  if (!rate.allowed) {
    return res.status(429).json({ error: `Saatlik yapay zeka kullanım sınırına ulaştın. Yaklaşık ${rate.retryAfterMin} dakika sonra tekrar dene.` });
  }
  const mode = typeof req.body?.mode === 'string' ? req.body.mode : '';
  if (!AI_ALLOWED_MODES.has(mode)) return res.status(400).json({ error: 'Geçersiz çalışma asistanı modu.' });

  const docTitle = String(req.body?.docTitle || 'Ders Notu').trim().slice(0, 200);
  const courseName = String(req.body?.courseName || 'Genel').trim().slice(0, 80);
  const pageLabel = String(req.body?.pageLabel || '').trim().slice(0, 60);
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 32000) : '';
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 800) : '';

  const rawImages = Array.isArray(req.body?.images) ? req.body.images.slice(0, 3) : [];
  const images = [];
  for (const img of rawImages) {
    if (!img || typeof img.data !== 'string' || !AI_IMAGE_MIMES.has(img.mimeType)) continue;
    const cleanB64 = img.data.replace(/^data:image\/[a-z]+;base64,/i, '').trim();
    if (!cleanB64 || cleanB64.length > 1400000) continue;
    images.push({ mimeType: img.mimeType, data: cleanB64 });
  }
  if (mode === 'chat' && !question) return res.status(400).json({ error: 'Lütfen bir soru yaz.' });
  if (!text && !images.length) return res.status(400).json({ error: 'Analiz edilecek sayfa metni veya görseli bulunamadı.' });

  const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
  const history = rawHistory
    .filter((h) => h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string' && h.text.trim())
    .map((h) => ({ role: h.role, parts: [{ text: h.text.trim().slice(0, 1200) }] }));

  const headerContext = [`Ders: ${courseName}`, `Belge: ${docTitle}`, pageLabel ? `Kapsam: ${pageLabel}` : ''].filter(Boolean).join(' | ');
  const contextParts = [];
  let contextIntro = `${headerContext}\n`;
  contextIntro += text ? `\n--- BELGE METNİ ---\n${text}\n--- BELGE SONU ---\n` : '\n(Bu sayfa görsel / el yazısı notudur; ekteki sayfa görüntüsünü dikkatlice oku.)\n';
  contextParts.push({ text: contextIntro });
  for (const img of images) contextParts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });

  const systemInstruction = 'Sen "Ders Notlarım" uygulamasının Türkçe Yapay Zeka Çalışma Asistanısın. Lise ve üniversite öğrencilerine açık olan ders notu veya kitap içeriğine dayanarak net, doğru, sınav odaklı, samimi ve anlaşılır yanıtlar ver. Verilen notta olmayan bilgileri uydurma; gerekiyorsa temel konu bilgisini kısaca belirt. Yanıtların her zaman Türkçe olsun.';

  try {
    if (mode === 'quiz') {
      const prompt = 'Bu ders notu/sayfası içeriğinden öğrencinin konuyu pekiştirmesi için tam 5 adet çoktan seçmeli (4 şıklı) sınav sorusu hazırla. Sorular nottaki gerçek kavram, formül ve bilgilere dayansın; her soru için doğru şıkkın 0-3 arası indeksini ve 1-2 cümlelik net bir açıklama yaz.';
      const raw = await callGeminiApi({
        apiKey: cfg.apiKey,
        model: cfg.model,
        systemInstruction,
        contents: [{ role: 'user', parts: [...contextParts, { text: prompt }] }],
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 2500,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              questions: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    q: { type: 'STRING' },
                    options: { type: 'ARRAY', items: { type: 'STRING' } },
                    correctIndex: { type: 'INTEGER' },
                    explanation: { type: 'STRING' },
                  },
                  required: ['q', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });
      const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
      const questions = (Array.isArray(parsed?.questions) ? parsed.questions : [])
        .filter((item) => item && typeof item.q === 'string' && Array.isArray(item.options) && item.options.length >= 2)
        .slice(0, 6)
        .map((item) => ({
          q: item.q.trim(),
          options: item.options.slice(0, 4).map((o) => String(o || '').trim()),
          correctIndex: Math.max(0, Math.min(item.options.length - 1, Number(item.correctIndex) || 0)),
          explanation: String(item.explanation || '').trim(),
        }));
      if (!questions.length) return res.status(502).json({ error: 'Test soruları oluşturulamadı, tekrar dene.' });
      return res.json({ ok: true, mode, model: cfg.model, quiz: questions, remaining: rate.remaining });
    }

    if (mode === 'flashcards') {
      const prompt = 'Bu ders notu/sayfasındaki en önemli kavram, tanım, formül veya kurallardan 6 adet kısa çalışma bilgi kartı (flashcard) oluştur. "front" yüzü kısa bir soru veya kavram adı, "back" yüzü ise akılda kalıcı, net bir cevap olsun.';
      const raw = await callGeminiApi({
        apiKey: cfg.apiKey,
        model: cfg.model,
        systemInstruction,
        contents: [{ role: 'user', parts: [...contextParts, { text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 2048,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              cards: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: { front: { type: 'STRING' }, back: { type: 'STRING' } },
                  required: ['front', 'back'],
                },
              },
            },
            required: ['cards'],
          },
        },
      });
      const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
      const cards = (Array.isArray(parsed?.cards) ? parsed.cards : [])
        .filter((c) => c && typeof c.front === 'string' && typeof c.back === 'string' && c.front.trim() && c.back.trim())
        .slice(0, 8)
        .map((c) => ({ front: c.front.trim(), back: c.back.trim() }));
      if (!cards.length) return res.status(502).json({ error: 'Bilgi kartları oluşturulamadı, tekrar dene.' });
      return res.json({ ok: true, mode, model: cfg.model, flashcards: cards, remaining: rate.remaining });
    }

    let contents;
    if (mode === 'summary') {
      contents = [{ role: 'user', parts: [...contextParts, { text: 'Bu ders notunu sınav öncesi hızlı tekrar için özetle:\n1. **Ana Fikir** (2-3 cümle)\n2. **Önemli Maddeler & Formüller** (kısa madde işaretleri)\n3. **Sınavda Dikkat Edilecek Noktalar** (2-3 kritik uyarı)' }] }];
    } else if (mode === 'explain') {
      contents = [{ role: 'user', parts: [...contextParts, { text: 'Bu ders notundaki konuyu sıfırdan öğrenen bir öğrenciye anlatır gibi çok sade, adım adım ve günlük hayattan somut 1-2 örnekle açıkla. Karmaşık terimleri parantez içinde basitçe tanımla.' }] }];
    } else {
      contents = [
        { role: 'user', parts: [...contextParts, { text: 'Yukarıdaki ders notu içeriğini temel alarak bundan sonraki sorularıma yardımcı ol.' }] },
        { role: 'model', parts: [{ text: 'Anladım, bu not içeriğini inceledim. Sorunu sorabilirsin!' }] },
        ...history,
        { role: 'user', parts: [{ text: question }] },
      ];
    }
    const answer = await callGeminiApi({
      apiKey: cfg.apiKey,
      model: cfg.model,
      systemInstruction,
      contents,
      generationConfig: { temperature: 0.45, maxOutputTokens: 2048 },
    });
    return res.json({ ok: true, mode, model: cfg.model, text: answer, remaining: rate.remaining });
  } catch (err) {
    console.error(`[ai/study ${mode}]`, err?.message);
    return res.status(err.status || 500).json({ error: err.message || 'Yapay zeka yanıtı alınamadı.' });
  }
});

// ---- Yönetici Bakım & Yetim Dosya Tarayıcısı (Supabase Storage) ----
async function scanSupabaseOrphans() {
  const [bookRows, noteRows, bookFiles, noteFiles] = await Promise.all([
    sbSelect('books', 'select=id,storage_path'),
    sbSelect('notes', 'select=id,storage_path,image_paths'),
    sbStorageList('books').catch(() => []),
    sbStorageList('notes').catch(() => []),
  ]);

  const validBookPaths = new Set(bookRows.map((b) => b.storage_path).filter(Boolean));
  const validNotePaths = new Set();
  for (const n of noteRows) {
    if (n.storage_path) validNotePaths.add(n.storage_path);
    if (Array.isArray(n.image_paths)) n.image_paths.forEach((p) => validNotePaths.add(p));
  }

  const orphanBookPaths = [];
  let orphanBookBytes = 0;
  for (const f of Array.isArray(bookFiles) ? bookFiles : []) {
    if (!f?.name || f.id === null) continue;
    const p = `books/${f.name}`;
    if (!validBookPaths.has(p)) {
      orphanBookPaths.push(p);
      orphanBookBytes += Number(f.metadata?.size || 0);
    }
  }

  const orphanNotePaths = [];
  for (const f of Array.isArray(noteFiles) ? noteFiles : []) {
    if (!f?.name || f.id === null) continue;
    const p = `notes/${f.name}`;
    if (!validNotePaths.has(p)) orphanNotePaths.push(p);
  }

  return {
    booksCount: bookRows.length,
    notesCount: noteRows.length,
    totalBookChunks: Array.isArray(bookFiles) ? bookFiles.length : 0,
    totalNoteChunks: Array.isArray(noteFiles) ? noteFiles.length : 0,
    orphanBookChunksCount: orphanBookPaths.length,
    orphanBookGroupsCount: orphanBookPaths.length,
    orphanBookBytes,
    orphanNoteChunksCount: orphanNotePaths.length,
    orphanNoteGroupsCount: orphanNotePaths.length,
    activeUploadsCount: uploadSessions.size,
    orphanBookPaths,
    orphanNotePaths,
  };
}

app.get('/api/admin/maintenance/scan', requireAdmin, async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const s = await scanSupabaseOrphans();
    return res.json({
      ok: true,
      booksCount: s.booksCount,
      notesCount: s.notesCount,
      totalBookChunks: s.totalBookChunks,
      totalNoteChunks: s.totalNoteChunks,
      orphanBookChunksCount: s.orphanBookChunksCount,
      orphanBookGroupsCount: s.orphanBookGroupsCount,
      orphanBookBytes: s.orphanBookBytes,
      orphanNoteChunksCount: s.orphanNoteChunksCount,
      orphanNoteGroupsCount: s.orphanNoteGroupsCount,
      activeUploadsCount: s.activeUploadsCount,
    });
  } catch (err) {
    console.error('[admin/maintenance/scan]', err?.message);
    return res.status(500).json({ error: 'Depolama taraması yapılamadı.' });
  }
});

app.post('/api/admin/maintenance/cleanup', requireAdmin, express.json({ limit: '8kb' }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const target = ['books', 'notes', 'all'].includes(req.body?.target) ? req.body.target : 'all';
  try {
    const s = await scanSupabaseOrphans();
    const toDelete = [];
    let deletedBookChunks = 0;
    let deletedNoteChunks = 0;
    if (target === 'books' || target === 'all') {
      toDelete.push(...s.orphanBookPaths);
      deletedBookChunks = s.orphanBookPaths.length;
    }
    if (target === 'notes' || target === 'all') {
      toDelete.push(...s.orphanNotePaths);
      deletedNoteChunks = s.orphanNotePaths.length;
    }
    if (toDelete.length) await sbStorageDelete(toDelete);
    return res.json({
      ok: true,
      deletedBookChunks,
      deletedNoteChunks,
      freedBytes: (target === 'books' || target === 'all') ? s.orphanBookBytes : 0,
    });
  } catch (err) {
    console.error('[admin/maintenance/cleanup]', err?.message);
    return res.status(500).json({ error: 'Yetim dosyalar temizlenemedi.' });
  }
});

// API 404 & hata yakalayıcı
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'İstenen API uç noktası bulunamadı.' });
});

app.use((err, req, res, next) => {
  if (!req.path.startsWith('/api')) return next(err);
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Gönderilen dosya boyutu sınırı aştı.' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Geçersiz JSON isteği.' });
  }
  console.error('[api error]', err?.message || err);
  return res.status(500).json({ error: 'Beklenmeyen sunucu hatası.' });
});

app.get('/firebase-applet-config.json', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.sendFile(path.join(__dirname, 'firebase-applet-config.json'));
});

// Statik metin varlıkları için RAM'de önceden gzip sıkıştırma + sürümlü (?v=) dosyalar için kalıcı önbellek
const PUBLIC_DIR = path.join(__dirname, 'public');
const STATIC_GZIP_MIMES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
};
const staticGzipCache = new Map();

function servePreGzippedPublic(req, res, next, overrideRelPath = '') {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const rel = overrideRelPath || (req.path === '/' ? '/index.html' : req.path);
  const ext = path.extname(rel).toLowerCase();
  const mime = STATIC_GZIP_MIMES[ext];
  if (!mime) return next();
  const abs = path.resolve(PUBLIC_DIR, rel.replace(/^\/+/, ''));
  if (!abs.startsWith(PUBLIC_DIR + path.sep)) return next();

  let entry = staticGzipCache.get(abs);
  if (!entry) {
    try {
      if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return next();
      const rawBuf = fs.readFileSync(abs);
      const gzBuf = zlib.gzipSync(rawBuf, { level: 6 });
      entry = { rawBuf, gzBuf, mime };
      staticGzipCache.set(abs, entry);
    } catch {
      return next();
    }
  }

  const isVersioned = Boolean(req.query && req.query.v) && ext !== '.html' && !rel.endsWith('/sw.js');
  res.set('Content-Type', entry.mime);
  res.set('Vary', 'Accept-Encoding');
  res.set('Cache-Control', isVersioned ? 'public, max-age=31536000, immutable' : 'no-cache');

  const wantsGzip = /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
  const out = wantsGzip ? entry.gzBuf : entry.rawBuf;
  if (wantsGzip) res.set('Content-Encoding', 'gzip');
  res.set('Content-Length', String(out.length));
  if (req.method === 'HEAD') return res.end();
  return res.send(out);
}

app.use((req, res, next) => servePreGzippedPublic(req, res, next));

app.use(express.static(PUBLIC_DIR, {
  setHeaders: (res, filePath) => {
    const isIcon = /\.(png|ico|webp|jpg)$/i.test(filePath);
    res.set('Cache-Control', isIcon ? 'public, max-age=604800' : 'no-cache');
  },
}));

app.get('*', (req, res, next) => servePreGzippedPublic(req, res, next, '/index.html'));

app.listen(PORT, HOST, () => {
  console.log(`Sunucu çalışıyor (Supabase): http://localhost:${PORT}`);
});
