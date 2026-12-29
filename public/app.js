// Ders Notlarım — istemci uygulaması (Firebase Auth + Supabase REST/Storage API)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

// ---- Sabitler ----
const ADMIN_EMAIL = 'dingazemir7@gmail.com';
const USERNAME_DOMAIN = 'dersnotlarim.app';
const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;
const CHUNK_SIZE = 700 * 1024;
const MAX_CHUNKS = 40;
const CHUNKS_PER_BATCH = 8;
const COLORS = ['#3B82F6', '#10B981', '#8B5CF6', '#EC4899', '#F59E0B', '#EF4444', '#06B6D4', '#6366F1'];

// 127.0.0.1 -> localhost (Firebase Auth yalnızca localhost'u tanır)
const standaloneUrl = new URL(window.location.href);
if (standaloneUrl.hostname === '127.0.0.1') {
  standaloneUrl.hostname = 'localhost';
  window.location.replace(standaloneUrl.toString());
}

const firebaseConfig = await (await fetch('/firebase-applet-config.json')).json();
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

function wrapCreatedAt(item) {
  if (!item || typeof item !== 'object') return item;
  const ms = Number(item.createdAtMs) || Date.now();
  return {
    ...item,
    createdAtMs: ms,
    createdAt: { toMillis: () => ms, toDate: () => new Date(ms) },
  };
}

async function apiJsonFetch(url, options = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Oturum doğrulanamadı. Lütfen yeniden giriş yap.');
  const run = async (forceRefresh) => {
    const token = await user.getIdToken(forceRefresh);
    const headers = { ...(options.headers || {}), Authorization: `Bearer ${token}` };
    if (options.json !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    return fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
    });
  };
  let resp = await run(false);
  if (resp.status === 401) resp = await run(true);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data?.error || `Sunucu hatası (HTTP ${resp.status}).`);
    err.status = resp.status;
    err.code = data?.code || '';
    throw err;
  }
  return data;
}

// ---- Lucide SVG İkonlar ----
const ICONS = {
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  fileText: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  searchX: '<path d="m13.5 8.5-5 5"/><path d="m8.5 8.5 5 5"/><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  chevronUp: '<path d="m18 15-6-6-6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  calendarGrid: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M9 4v16"/><path d="M15 4v16"/>',
  sparkle: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
};
function svgIcon(name, cls = 'icon') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', cls);
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] || '';
  return s;
}

// ---- Hata yönetimi ----
const OperationType = { CREATE: 'create', UPDATE: 'update', DELETE: 'delete', LIST: 'list', GET: 'get', WRITE: 'write' };
function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid, email: u?.email, emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous, tenantId: u?.tenantId,
      providerInfo: u?.providerData?.map((p) => ({ providerId: p.providerId, email: p.email })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
function isQuotaError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || err || '');
  return code === 'resource-exhausted' || code === 'RESOURCE_EXHAUSTED' || /quota|RESOURCE_EXHAUSTED/i.test(msg);
}
function handleQuotaSnapshotFallback() {
  if (!state.user?.uid) return false;
  const hydrated = (state.courses.length || state.notes.length || state.books.length)
    ? true
    : tryHydrateOfflineSnapshot(state.user.uid);
  if (hydrated) {
    showBanner('Günlük veritabanı kotası doldu — kayıtlı listen, önbellekteki notların ve Google Drive PDF’leri açılmaya devam eder. Yeni yükleme yarın 11:00’de açılır.');
    renderUser();
    renderAnnouncement();
    renderCourses();
    renderNotes();
    renderBooks();
    return true;
  }
  return false;
}
function friendlyError(err) {
  let msg = err?.message || String(err);
  try { msg = JSON.parse(msg).error; } catch { /* düz mesaj */ }
  if (/insufficient permissions|permission/i.test(msg)) return 'Bu işlem için yetkin yok.';
  if (/quota|RESOURCE_EXHAUSTED/i.test(msg)) return 'Günlük ücretsiz kullanım sınırına ulaşıldı. Yarın tekrar dene.';
  return msg;
}
function friendlyAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/email-already-in-use') return 'Bu kullanıcı adı zaten alınmış.';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(code)) return 'Kullanıcı adı veya şifre hatalı.';
  if (code === 'auth/weak-password') return 'Şifre en az 6 karakter olmalı.';
  if (code === 'auth/too-many-requests') return 'Çok fazla deneme yaptın. Biraz bekleyip tekrar dene.';
  if (code === 'auth/operation-not-allowed') return 'Kullanıcı adı/şifre girişi henüz aktif değil (yönetici giriş ayarlarından Email/Password seçeneğini açmalı).';
  return err?.message || 'Giriş/kayıt sırasında hata oluştu.';
}

// ---- Durum ----
const state = {
  authReady: false,
  user: null,
  isAdmin: false,
  profile: null,
  profileLoaded: false,
  coursesLoaded: false,
  notesLoaded: false,
  booksLoaded: false,
  users: [],
  courses: [],
  notes: [],
  books: [],
  recordings: [],
  announcement: null,
  selectedCourse: 'all',
  searchQuery: '',
  sortBy: 'newest',
  tagFilter: 'all',
  studyFilter: 'all',
  pdfCache: new Map(),
  imagePagesCache: new Map(),
  thumbCache: new Map(),
};
const canReadNotes = () => state.isAdmin || !!state.profile?.approved;
const canUploadNotes = () => canReadNotes();
const canDeleteNote = (n) => state.isAdmin || (canReadNotes() && !!state.user && n.ownerId === state.user.uid);
const canUploadBooks = () => canReadNotes();
const canManageBook = (b) => state.isAdmin || (canReadNotes() && !!state.user && b.ownerId === state.user.uid);
const isImageNote = (n) => n?.kind === 'images';
const isPdfFile = (f) => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
const isImageFile = (f) => f && (/^image\/(png|jpeg|webp)$/i.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name));
function detectImageMime(bytes) {
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
  return 'image/png';
}

// ---- DOM ----
const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...children) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'style') n.setAttribute('style', v);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const c of children) if (c != null) n.append(c);
  return n;
};

function toast(msg, ms = 3000) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}
function showBanner(html) {
  const b = $('banner');
  b.innerHTML = html;
  b.classList.remove('hidden');
}
function hideBanner() { $('banner').classList.add('hidden'); }

const fmtSize = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const getCreatedMs = (item) => {
  const ts = item?.createdAt;
  if (ts?.toMillis) return ts.toMillis();
  if (ts?.toDate) return ts.toDate().getTime();
  if (typeof ts === 'number') return ts;
  if (typeof item?.createdAtMs === 'number') return item.createdAtMs;
  return 0;
};
const NEW_BADGE_MS = 3 * 24 * 60 * 60 * 1000;
const isNewItem = (item) => {
  const ms = getCreatedMs(item);
  if (!ms) return false;
  const age = Date.now() - ms;
  return age >= -60000 && age <= NEW_BADGE_MS;
};
const fmtDate = (ts) => {
  const d = ts?.toDate ? ts.toDate() : (ts?.toMillis ? new Date(ts.toMillis()) : (typeof ts === 'number' ? new Date(ts) : null));
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
};
function getCurrentUploaderName() {
  if (state.isAdmin) return 'Yönetici';
  const uname = String(state.profile?.username || '').trim();
  if (uname) return `@${uname}`.slice(0, 40);
  if (state.user) return `@${deriveSafeUsername(state.user)}`.slice(0, 40);
  return 'Üye';
}
const courseById = (id) => state.courses.find((c) => c.id === id);
const normalizeUsername = (raw) => raw.trim().toLowerCase();
const usernameToEmail = (u) => `${u}@${USERNAME_DOMAIN}`;
const emailToUsername = (email) => (email && email.endsWith(`@${USERNAME_DOMAIN}`) ? email.slice(0, -(USERNAME_DOMAIN.length + 1)) : '');

// ---- Tema (Aydınlık / Karanlık) ----
function applyTheme(theme, persist = false) {
  document.documentElement.dataset.theme = theme;
  if (persist) {
    try { localStorage.setItem('theme', theme); } catch { /* yoksay */ }
  }
  const btn = $('themeBtn');
  if (btn) btn.setAttribute('aria-label', theme === 'dark' ? 'Aydınlık temaya geç' : 'Karanlık temaya geç');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B0F17' : '#2563EB');
}
$('themeBtn').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next, true);
});
if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let saved = null;
    try { saved = localStorage.getItem('theme'); } catch { /* yoksay */ }
    if (!saved) applyTheme(e.matches ? 'dark' : 'light', false);
  });
}

// ---- Giriş / Kayıt ----
let authMode = 'login';
function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === 'signup';
  $('tabLogin').classList.toggle('active', !isSignup);
  $('tabLogin').setAttribute('aria-selected', String(!isSignup));
  $('tabSignup').classList.toggle('active', isSignup);
  $('tabSignup').setAttribute('aria-selected', String(isSignup));
  $('authModalTitle').textContent = isSignup ? 'Kayıt Ol' : 'Giriş Yap';
  $('authSubmit').textContent = isSignup ? 'Kayıt Ol' : 'Giriş Yap';
  $('authDisplayNameField').classList.toggle('hidden', !isSignup);
  $('authHint').classList.toggle('hidden', !isSignup);
  $('authPassword').setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
  $('authError').classList.add('hidden');
}
function openAuthModal(mode = 'login') {
  setAuthMode(mode);
  $('authForm').reset();
  $('authError').classList.add('hidden');
  $('authSubmit').disabled = false;
  openModal('authModal');
  setTimeout(() => $('authUsername').focus(), 40);
}

async function signIn() {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    hideBanner();
    closeModal('authModal');
  } catch (err) {
    const code = err?.code || '';
    if (window.self !== window.top || ['auth/popup-blocked', 'auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/unauthorized-domain'].includes(code)) {
      showBanner(`Giriş penceresi açılamadı. <a href="${standaloneUrl.toString()}" target="_blank" rel="noopener noreferrer">Tarayıcıda açıp giriş yap</a>`);
    } else {
      toast('Giriş yapılamadı: ' + (err?.message || code));
    }
  }
}

function renderUser() {
  const box = $('userBox');
  box.innerHTML = '';
  if (state.user) {
    if (state.user.photoURL) box.append(el('img', { src: state.user.photoURL, alt: '', referrerpolicy: 'no-referrer' }));
    const label = state.isAdmin
      ? (state.user.displayName || state.user.email)
      : (state.profile?.displayName || (state.profile?.username ? `@${state.profile.username}` : emailToUsername(state.user.email) || state.user.email));
    box.append(el('span', { class: 'name' }, label));
    box.append(el('button', { class: 'btn small ghost', type: 'button', title: 'Çıkış yap', onclick: () => signOut(auth) },
      svgIcon('logOut', 'icon icon-sm'), el('span', { class: 'btn-label' }, 'Çıkış')));
  } else {
    box.append(el('button', { class: 'btn small ghost', type: 'button', onclick: () => openAuthModal('login') }, 'Giriş Yap'));
    box.append(el('button', { class: 'btn small primary', type: 'button', onclick: () => openAuthModal('signup') }, 'Kayıt Ol'));
  }
  $('uploadBtn').classList.toggle('hidden', !canUploadNotes());
  $('cmdPaletteBtn')?.classList.toggle('hidden', !canReadNotes());
  for (const id of ['addCourseBtn', 'usersBtn']) $(id).classList.toggle('hidden', !state.isAdmin);
  renderPendingBadge();
  renderCourseActions();
}

function renderPendingBadge() {
  const badge = $('pendingBadge');
  if (!badge) return;
  const count = state.users.filter((u) => !u.approved).length;
  badge.textContent = String(count);
  badge.classList.toggle('hidden', !(state.isAdmin && count > 0));
}

// ---- Canlı veri (yalnızca onaylı üye veya yönetici bağlanır) ----
let unsubCourses = null;
let unsubNotes = null;
let unsubAnnouncement = null;
let unsubProfile = null;
let unsubUsers = null;

function detachNoteListeners() {
  unsubCourses?.();
  unsubCourses = null;
  unsubNotes?.();
  unsubNotes = null;
  unsubAnnouncement?.();
  unsubAnnouncement = null;
  state.announcement = null;
  state.coursesLoaded = false;
  state.notesLoaded = false;
  if (typeof renderAnnouncement === 'function') renderAnnouncement();
}
function detachProfileListener() {
  unsubProfile?.();
  unsubProfile = null;
}
function detachUsersListener() {
  unsubUsers?.();
  unsubUsers = null;
}

// ---- Kalıcı Tarayıcı Önbelleği (IndexedDB) ----
let cacheDbPromise = null;
function openCacheDb() {
  if (cacheDbPromise) return cacheDbPromise;
  if (!('indexedDB' in window)) return Promise.resolve(null);
  cacheDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open('ders-notlari-cache-v1', 2);
      req.onupgradeneeded = (ev) => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains('thumbs')) idb.createObjectStore('thumbs');
        else if (ev.oldVersion < 2) req.transaction.objectStore('thumbs').clear();
        if (!idb.objectStoreNames.contains('files')) idb.createObjectStore('files');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return cacheDbPromise;
}
async function cacheGet(store, key) {
  const idb = await openCacheDb();
  if (!idb) return undefined;
  return new Promise((resolve) => {
    try {
      const req = idb.transaction(store, 'readonly').objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch { resolve(undefined); }
  });
}
async function cacheSet(store, key, val) {
  const idb = await openCacheDb();
  if (!idb) return;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(store, 'readwrite');
      tx.objectStore(store).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}
async function cacheDelete(store, key) {
  const idb = await openCacheDb();
  if (!idb) return;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}
async function cacheClearAll() {
  const idb = await openCacheDb();
  if (!idb) return;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(['thumbs', 'files'], 'readwrite');
      tx.objectStore('thumbs').clear();
      tx.objectStore('files').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}

async function cacheListKeys(store) {
  const idb = await openCacheDb();
  if (!idb) return [];
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAllKeys();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}

function preloadPdfJs() {
  const start = () => { loadPdfJs().catch(() => {}); };
  if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 1500 });
  else setTimeout(start, 350);
}

let lastDataVersion = 0;
let dataSyncInFlight = false;

async function refreshAppData(force = false) {
  if (!auth.currentUser || !canReadNotes()) return;
  if (dataSyncInFlight && !force) return;
  dataSyncInFlight = true;
  try {
    const qs = !force && lastDataVersion ? `?since=${encodeURIComponent(lastDataVersion)}` : '';
    const data = await apiJsonFetch(`/api/data${qs}`);
    if (data?.unchanged) return;
    lastDataVersion = Number(data?.version || 0);
    state.coursesLoaded = true;
    state.notesLoaded = true;
    state.booksLoaded = true;
    state.courses = (Array.isArray(data?.courses) ? data.courses : [])
      .map(wrapCreatedAt)
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    if (state.selectedCourse !== 'all' && !courseById(state.selectedCourse)) state.selectedCourse = 'all';
    state.notes = (Array.isArray(data?.notes) ? data.notes : []).map(wrapCreatedAt);
    state.books = (Array.isArray(data?.books) ? data.books : [])
      .map(wrapCreatedAt)
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    state.recordings = (Array.isArray(data?.recordings) ? data.recordings : [])
      .map(wrapCreatedAt)
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    state.announcement = data?.announcement || null;
    saveOfflineSnapshot();
    renderAnnouncement();
    renderCourses();
    renderNotes();
    renderBooks();
  } catch (err) {
    if (!navigator.onLine && handleQuotaSnapshotFallback()) return;
    if (err?.status === 403) {
      state.profile = state.profile ? { ...state.profile, approved: false } : null;
      renderUser(); renderCourses(); renderNotes(); renderBooks();
      return;
    }
    if (!state.coursesLoaded) {
      showBanner('Veriler yüklenemedi: ' + friendlyError(err));
    }
  } finally {
    dataSyncInFlight = false;
  }
}

function attachNoteListeners() {
  if (unsubCourses) return;
  lastDataVersion = 0;
  refreshAppData(true);
  const timer = setInterval(() => {
    if (!document.hidden && navigator.onLine) refreshAppData(false);
  }, 30000);
  const onVis = () => {
    if (!document.hidden && navigator.onLine) refreshAppData(false);
  };
  document.addEventListener('visibilitychange', onVis);
  unsubCourses = () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVis);
  };
  unsubNotes = () => {};
  unsubAnnouncement = () => {};
}

let signupInProgress = false;
const ensuredProfileUids = new Set();

function deriveSafeUsername(user) {
  const trMap = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
  const fromDomain = emailToUsername(user.email || '');
  const raw = fromDomain || (user.email ? user.email.split('@')[0] : '') || user.displayName || user.uid;
  let clean = raw
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (ch) => trMap[ch] || '')
    .replace(/[^a-z0-9._-]+/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 30);
  if (clean.length < 3) {
    clean = `uye_${user.uid.slice(0, 8).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  }
  return clean.slice(0, 30);
}

async function ensureUserProfile(user, customUsername = '', customDisplayName = '') {
  if (!user || state.isAdmin || ensuredProfileUids.has(user.uid)) return;
  ensuredProfileUids.add(user.uid);
  const username = customUsername || deriveSafeUsername(user);
  const displayName = (customDisplayName || user.displayName || username).trim().slice(0, 80) || username;
  try {
    await apiJsonFetch('/api/me/ensure', { method: 'POST', json: { username, displayName } });
  } catch (err) {
    ensuredProfileUids.delete(user.uid);
    showBanner('Onay talebi gönderilemedi: ' + friendlyError(err));
  }
}

async function refreshUsersList() {
  if (!state.isAdmin || !auth.currentUser) return;
  try {
    const data = await apiJsonFetch('/api/admin/users');
    state.users = (Array.isArray(data?.users) ? data.users : [])
      .map(wrapCreatedAt)
      .sort((a, b) => Number(a.approved) - Number(b.approved) || (b.createdAtMs || 0) - (a.createdAtMs || 0));
    renderPendingBadge();
    if (!$('usersModal')?.classList.contains('hidden')) {
      renderUsersPanel();
    }
  } catch (err) {
    showBanner('Üyeler yüklenemedi: ' + friendlyError(err));
  }
}

function attachUsersListener() {
  detachUsersListener();
  refreshUsersList();
  const timer = setInterval(() => {
    if (!document.hidden && navigator.onLine && state.isAdmin) refreshUsersList();
  }, 60000);
  unsubUsers = () => clearInterval(timer);
}

function attachProfileListener(user) {
  detachProfileListener();
  state.profileLoaded = false;
  let stopped = false;
  let lastSig = '';
  const poll = async () => {
    if (stopped || !auth.currentUser || auth.currentUser.uid !== user.uid) return;
    try {
      const data = await apiJsonFetch('/api/me');
      if (stopped) return;
      const nextProfile = data?.profile ? wrapCreatedAt(data.profile) : null;
      const sig = `${Boolean(nextProfile?.approved)}|${Boolean(nextProfile?.blocked)}|${nextProfile?.username || ''}|${nextProfile?.displayName || ''}`;
      const changed = !state.profileLoaded || sig !== lastSig;
      lastSig = sig;
      state.profileLoaded = true;
      state.profile = nextProfile;
      if (!changed) return;
      if (canReadNotes()) {
        hideBanner();
        attachNoteListeners();
      } else {
        detachNoteListeners();
        detachBooksListener();
        state.courses = [];
        state.notes = [];
        state.books = [];
        state.recordings = [];
        state.selectedCourse = 'all';
        state.pdfCache.clear();
        state.imagePagesCache.clear();
        state.thumbCache.clear();
        cacheClearAll();
        clearOfflineSnapshot();
      }
      renderUser();
      renderAnnouncement();
      renderCourses();
      renderNotes();
      renderBooks();
    } catch (err) {
      if (stopped) return;
      if (!navigator.onLine && tryHydrateOfflineSnapshot(user.uid)) {
        renderUser(); renderAnnouncement(); renderCourses(); renderNotes(); renderBooks();
        return;
      }
      if (!state.profileLoaded) {
        showBanner('Hesap durumu okunamadı: ' + friendlyError(err));
      }
    }
  };
  poll();
  const timer = setInterval(() => {
    if (!document.hidden && navigator.onLine) poll();
  }, 60000);
  unsubProfile = () => {
    stopped = true;
    clearInterval(timer);
  };
}

onAuthStateChanged(auth, (user) => {
  state.authReady = true;
  state.user = user;
  state.isAdmin = !!user && user.email === ADMIN_EMAIL && user.emailVerified;
  detachNoteListeners();
  detachBooksListener();
  detachProfileListener();
  detachUsersListener();
  state.profile = null;
  state.profileLoaded = false;
  state.users = [];
  state.courses = [];
  state.notes = [];
  state.books = [];
  state.recordings = [];
  state.announcement = null;
  if (typeof closeAudioPlayer === 'function') closeAudioPlayer();
  if (typeof resetAiAuthState === 'function') resetAiAuthState();
  state.selectedCourse = 'all';
  state.searchQuery = '';
  state.tagFilter = 'all';
  state.studyFilter = 'all';
  if ($('searchInput')) $('searchInput').value = '';
  if ($('studyFilterSelect')) $('studyFilterSelect').value = 'all';
  $('searchClear')?.classList.add('hidden');
  state.pdfCache.clear();
  state.imagePagesCache.clear();
  state.thumbCache.clear();
  if (user) {
    hideBanner();
    refreshOfflineCachedKeys();
    // Anında açılış: kayıtlı anlık görüntüyü hemen çiz, canlı veriyi arka planda eşitle
    tryHydrateOfflineSnapshot(user.uid);
    if (state.isAdmin) {
      state.profileLoaded = true;
      attachNoteListeners();
      attachUsersListener();
    } else {
      attachProfileListener(user);
    }
  } else {
    cacheClearAll();
    clearOfflineSnapshot();
  }
  renderUser();
  renderAnnouncement();
  renderCourses();
  renderNotes();
  renderBooks();
});

// ---- Kenar menü ----
function selectCourse(id) {
  state.selectedCourse = id;
  renderCourses();
  renderNotes();
  renderBooks();
  closeSidebar();
}
$('brandLink').addEventListener('click', (e) => {
  e.preventDefault();
  selectCourse('all');
});

function buildCourseProgressNodes(courseId) {
  const prog = getCourseStudyProgress(courseId);
  if (!prog.total) return { pctNode: null, barNode: null };
  const pctNode = prog.done > 0 ? el('span', { class: 'course-pct' }, `%${prog.pct}`) : null;
  const barNode = el('div', { class: 'course-prog-track', title: `${prog.done}/${prog.total} çalışıldı (%${prog.pct})` },
    el('div', { class: 'course-prog-fill', style: `width:${prog.pct}%` }));
  return { pctNode, barNode };
}

function renderCourses() {
  const allSlot = $('allNotesSlot');
  const list = $('courseList');
  allSlot.innerHTML = '';
  list.innerHTML = '';

  const isLoading = !state.authReady
    || (state.user && !state.isAdmin && !state.profileLoaded)
    || (canReadNotes() && !state.coursesLoaded);

  if (isLoading) {
    for (let i = 0; i < 4; i++) list.append(el('div', { class: 'skel skel-row' }));
    renderCourseActions();
    return;
  }
  if (!state.user) {
    list.append(el('div', { class: 'muted pad small' }, 'Dersleri görmek için giriş yap.'));
    renderCourseActions();
    return;
  }
  if (!canReadNotes()) {
    list.append(el('div', { class: 'muted pad small' }, 'Yönetici onayı bekleniyor.'));
    renderCourseActions();
    return;
  }

  const allProg = buildCourseProgressNodes('all');
  allSlot.append(el('button', {
    type: 'button',
    class: `course-item ${state.selectedCourse === 'all' ? 'active' : ''}`,
    style: '--course-color: var(--accent-primary)',
    onclick: () => selectCourse('all'),
  },
  svgIcon('layers', 'icon icon-sm'),
  el('div', { class: 'course-item-main' },
    el('div', { class: 'course-item-row' },
      el('span', { class: 'course-name' }, 'Tüm Notlar'),
      allProg.pctNode,
      el('span', { class: 'course-count' }, String(state.notes.length))),
    allProg.barNode)));

  const countFor = (id) => state.notes.filter((n) => n.courseId === id).length;
  const buildCourseBtn = (c) => {
    const cProg = buildCourseProgressNodes(c.id);
    return el('button', {
      type: 'button',
      class: `course-item ${state.selectedCourse === c.id ? 'active' : ''}`,
      style: `--course-color: ${c.color}`,
      onclick: () => selectCourse(c.id),
    },
    el('span', { class: 'course-dot' }),
    el('div', { class: 'course-item-main' },
      el('div', { class: 'course-item-row' },
        el('span', { class: 'course-name' }, c.name),
        cProg.pctNode,
        el('span', { class: 'course-count' }, String(countFor(c.id)))),
      cProg.barNode));
  };

  const todayIds = typeof getTodayCourseIds === 'function' ? new Set(getTodayCourseIds()) : new Set();
  const todayCourses = state.courses.filter((c) => todayIds.has(c.id));
  const otherCourses = state.courses.filter((c) => !todayIds.has(c.id));

  if (todayCourses.length) {
    const dayInfo = typeof getTodayDayInfo === 'function' ? getTodayDayInfo() : { full: 'Bugün' };
    list.append(el('div', { class: 'sidebar-section-label is-today' },
      el('span', {}, 'Bugünün Dersleri'),
      el('span', { class: 'today-pill' }, dayInfo.full)));
    for (const c of todayCourses) list.append(buildCourseBtn(c));
    if (otherCourses.length) {
      list.append(el('div', { class: 'sidebar-section-label' }, 'Diğer Dersler'));
      for (const c of otherCourses) list.append(buildCourseBtn(c));
    }
  } else {
    for (const c of state.courses) list.append(buildCourseBtn(c));
  }

  if (!state.courses.length) {
    list.append(el('div', { class: 'muted pad small' }, state.isAdmin ? 'Henüz ders yok. “+ Ders” ile ekle.' : 'Henüz ders eklenmedi.'));
  }
  renderCourseActions();
}

function renderCourseActions() {
  const c = courseById(state.selectedCourse);
  $('courseTitle').textContent = c ? c.name : 'Tüm Notlar';
  const count = c ? state.notes.filter((n) => n.courseId === c.id).length : state.notes.length;
  const meta = $('courseMeta');
  const progPill = $('courseProgressPill');
  if (canReadNotes() && state.notesLoaded) {
    meta.textContent = `${count} not`;
    meta.classList.remove('hidden');
    const prog = getCourseStudyProgress(c ? c.id : 'all');
    if (progPill && prog.total > 0) {
      progPill.textContent = `%${prog.pct} tamamlandı (${prog.done}/${prog.total})`;
      progPill.classList.remove('hidden');
    } else {
      progPill?.classList.add('hidden');
    }
  } else {
    meta.classList.add('hidden');
    progPill?.classList.add('hidden');
  }
  $('courseActions').classList.toggle('hidden', !(state.isAdmin && c));
  $('downloadZipBtn')?.classList.toggle('hidden', !(canReadNotes() && state.notesLoaded && count > 0));
  $('notesToolbar').classList.toggle('hidden', !(canReadNotes() && state.notesLoaded));
  $('smartFiltersBar')?.classList.toggle('hidden', !(canReadNotes() && state.notesLoaded));
  const showCourseTools = canReadNotes() && state.courses.length > 0;
  $('sidebarAddExamBtn')?.classList.toggle('hidden', !showCourseTools);
  $('sidebarScheduleBtn')?.classList.toggle('hidden', !showCourseTools);
  $('sidebarAnnouncementBtn')?.classList.toggle('hidden', !state.isAdmin);
  $('sidebarAiSettingsBtn')?.classList.toggle('hidden', !state.isAdmin);
  $('sidebarMaintenanceBtn')?.classList.toggle('hidden', !state.isAdmin);
  $('aiSettingsFromDrawerBtn')?.classList.toggle('hidden', !state.isAdmin);
  $('studyRoomBtn')?.classList.toggle('hidden', !canReadNotes());
  updateSidebarFooterVisibility();
  if (typeof updateMobileBottomNavVisibility === 'function') updateMobileBottomNavVisibility();
  if (typeof syncStudyRoomPollingState === 'function') syncStudyRoomPollingState();
  if (canReadNotes() && state.notesLoaded && state.booksLoaded && typeof scheduleAutoCachePrune === 'function') {
    scheduleAutoCachePrune();
  }

  const dz = $('dropZone');
  if (dz) dz.style.setProperty('--drop-color', c ? c.color : 'var(--accent-primary)');

  const input = $('searchInput');
  if (input) input.placeholder = c ? `${c.name} içinde ara…` : 'Tüm notlarda ara…';
}

// ---- Arama ve Sıralama ----
$('searchInput').addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  $('searchClear').classList.toggle('hidden', !state.searchQuery);
  renderNotes();
});
$('searchClear').addEventListener('click', () => {
  state.searchQuery = '';
  $('searchInput').value = '';
  $('searchClear').classList.add('hidden');
  $('searchInput').focus();
  renderNotes();
});
$('sortSelect').addEventListener('change', (e) => {
  state.sortBy = e.target.value;
  renderNotes();
});
$('studyFilterSelect')?.addEventListener('change', (e) => {
  state.studyFilter = e.target.value;
  renderNotes();
});

function getFilteredSortedNotes() {
  let list = state.selectedCourse === 'all'
    ? [...state.notes]
    : state.notes.filter((n) => n.courseId === state.selectedCourse);
  const q = state.searchQuery.trim().toLocaleLowerCase('tr');
  if (q) {
    list = list.filter((n) => {
      const cName = courseById(n.courseId)?.name || '';
      const tagText = getDocTags(`note:${n.id}`).map((t) => `#${t} ${getTagLabel(t)}`).join(' ').toLocaleLowerCase('tr');
      return n.title.toLocaleLowerCase('tr').includes(q)
        || (n.fileName || '').toLocaleLowerCase('tr').includes(q)
        || cName.toLocaleLowerCase('tr').includes(q)
        || tagText.includes(q);
    });
  }
  if (state.tagFilter && state.tagFilter !== 'all') {
    list = list.filter((n) => getDocTags(`note:${n.id}`).includes(state.tagFilter));
  }
  if (state.studyFilter && state.studyFilter !== 'all') {
    list = list.filter((n) => {
      const st = getStudyStatus(`note:${n.id}`);
      if (state.studyFilter === 'done') return st === 'done';
      if (state.studyFilter === 'review') return st === 'review';
      if (state.studyFilter === 'todo') return !st;
      return true;
    });
  }
  if (state.sortBy === 'newest') {
    list.sort((a, b) => (b.createdAt?.toMillis?.() ?? Date.now()) - (a.createdAt?.toMillis?.() ?? Date.now()));
  } else if (state.sortBy === 'oldest') {
    list.sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
  } else if (state.sortBy === 'az') {
    list.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
  } else if (state.sortBy === 'za') {
    list.sort((a, b) => b.title.localeCompare(a.title, 'tr'));
  }
  return list;
}

// ---- PDF & Fotoğraf İlk Sayfa Küçük Önizleme (Thumbnail — IndexedDB + 3 paralel işçi) ----
const THUMB_CONCURRENCY = 3;
const thumbQueue = [];
let thumbWorkers = 0;
let viewerActive = false;

const thumbObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const slot = entry.target;
    thumbObserver.unobserve(slot);
    const noteId = slot.dataset.noteId;
    const note = state.notes.find((n) => n.id === noteId);
    if (note) enqueueThumb(note, slot);
  }
}, { rootMargin: '180px' });

async function enqueueThumb(note, slot) {
  if (note.thumb) {
    state.thumbCache.set(note.id, note.thumb);
    mountThumb(slot, note.thumb);
    return;
  }
  if (state.thumbCache.has(note.id)) {
    mountThumb(slot, state.thumbCache.get(note.id));
    return;
  }
  const cached = await cacheGet('thumbs', note.id);
  if (cached) {
    state.thumbCache.set(note.id, cached);
    mountThumb(slot, cached);
    return;
  }
  if (!slot.isConnected) return;
  thumbQueue.push({ note, slot });
  drainThumbQueue();
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

function mountThumb(slot, dataUrl) {
  if (!slot) return;
  const badge = slot.querySelector('.thumb-badge');
  const newBadge = slot.querySelector('.new-badge');
  const driveBadge = slot.querySelector('.note-drive-badge');
  const img = document.createElement('img');
  img.src = dataUrl;
  img.alt = '';
  img.decoding = 'async';
  img.style.cssText = 'width:100%;height:100%;object-fit:cover;object-position:top center;display:block;';
  slot.innerHTML = '';
  slot.append(img);
  if (newBadge) slot.append(newBadge);
  if (driveBadge) slot.append(driveBadge);
  if (badge) slot.append(badge);
}

function mountThumbByNoteId(noteId, fallbackSlot, dataUrl) {
  const liveSlot = fallbackSlot?.isConnected
    ? fallbackSlot
    : document.querySelector(`.note-thumb[data-note-id="${CSS.escape(noteId)}"]`);
  if (liveSlot) mountThumb(liveSlot, dataUrl);
}

async function generateThumbForNote(note) {
  if (isImageNote(note)) {
    let firstBlob = state.imagePagesCache.get(note.id)?.[0];
    if (!firstBlob) {
      const cachedFiles = await cacheGet('files', note.id);
      if (Array.isArray(cachedFiles) && cachedFiles[0]) {
        firstBlob = cachedFiles[0];
      } else {
        // Sadece kapak üretmek için ağdan/Firestore'dan kota harcama
        return null;
      }
    }
    return createImageThumbFromBlob(firstBlob);
  }
  // PDF notları: yalnızca cihazda zaten önbellekte varsa kapak üret (kota sızıntısını önle)
  const localBlob = state.pdfCache.get(note.id) || await cacheGet('files', note.id);
  if (!(localBlob instanceof Blob)) return null;
  const lib = await loadPdfJs();
  return createPdfThumbFromBytes(new Uint8Array(await localBlob.arrayBuffer()), lib);
}

function drainThumbQueue() {
  if (viewerActive) return;
  while (thumbWorkers < THUMB_CONCURRENCY && thumbQueue.length && !viewerActive) {
    thumbWorkers++;
    (async () => {
      try {
        while (thumbQueue.length && !viewerActive) {
          const { note, slot } = thumbQueue.shift();
          const live = slot?.isConnected
            ? slot
            : document.querySelector(`.note-thumb[data-note-id="${CSS.escape(note.id)}"]`);
          if (!live) continue;
          if (state.thumbCache.has(note.id)) {
            mountThumb(live, state.thumbCache.get(note.id));
            continue;
          }
          try {
            const dataUrl = await generateThumbForNote(note);
            if (dataUrl) {
              state.thumbCache.set(note.id, dataUrl);
              cacheSet('thumbs', note.id, dataUrl);
              mountThumbByNoteId(note.id, live, dataUrl);
            }
          } catch {
            /* Şık fallback önizleme kartı kalır */
          }
        }
      } finally {
        thumbWorkers--;
      }
    })();
  }
}

async function createPdfThumbFromBytes(uint8, libArg, forFirestore = false) {
  const lib = libArg || await loadPdfJs();
  const docPdf = await lib.getDocument({ data: uint8.slice() }).promise;
  try {
    const page = await docPdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const renderAt = async (targetW, q) => {
      const scale = Math.min(targetW / base.width, 2.2);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      try {
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        return canvas.toDataURL('image/jpeg', q);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
    try {
      if (!forFirestore) return await renderAt(600, 0.86);
      for (const [w, q] of [[480, 0.78], [380, 0.72], [300, 0.65]]) {
        const url = await renderAt(w, q);
        if (url.length <= 44000) return url;
      }
      return await renderAt(240, 0.55);
    } finally {
      page.cleanup?.();
    }
  } finally {
    docPdf.destroy?.();
  }
}

async function createImageThumbFromBlob(blob, forFirestore = false) {
  const bmp = await createImageBitmap(blob);
  try {
    const renderAt = (maxSide, q) => {
      const ratio = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * ratio));
      canvas.height = Math.max(1, Math.round(bmp.height * ratio));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', q);
    };
    if (!forFirestore) return renderAt(640, 0.86);
    for (const [s, q] of [[480, 0.78], [380, 0.72], [300, 0.65]]) {
      const url = renderAt(s, q);
      if (url.length <= 44000) return url;
    }
    return renderAt(240, 0.55);
  } finally {
    bmp.close?.();
  }
}

// ---- Not kartları ----
function renderSkeletons(grid) {
  for (let i = 0; i < 6; i++) {
    grid.append(el('div', { class: 'skeleton-card', 'aria-hidden': 'true' },
      el('div', { class: 'skel skel-thumb' }),
      el('div', { class: 'skel-body' },
        el('div', { class: 'skel skel-pill' }),
        el('div', { class: 'skel skel-title' }),
        el('div', { class: 'skel skel-meta' }))));
  }
}

async function blobToJpegInfo(blob) {
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0);
  bmp.close?.();
  const jpgBlob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
  return { bytes: new Uint8Array(await jpgBlob.arrayBuffer()), w: canvas.width, h: canvas.height };
}

async function buildPdfFromImages(blobs) {
  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const offsets = [0];
  const pushStr = (s) => { const b = enc.encode(s); chunks.push(b); offset += b.length; };
  const pushBytes = (b) => { chunks.push(b); offset += b.length; };
  const startObj = (id) => { offsets[id] = offset; pushStr(`${id} 0 obj\n`); };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
  const n = blobs.length;
  const pageIds = [];
  const infos = [];
  for (const b of blobs) infos.push(await blobToJpegInfo(b));

  // 1: Catalog, 2: Pages, per page i: pageObj = 3+3i, contentObj = 4+3i, imgObj = 5+3i
  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  for (let i = 0; i < n; i++) pageIds.push(`${3 + i * 3} 0 R`);
  startObj(2);
  pushStr(`<< /Type /Pages /Kids [${pageIds.join(' ')}] /Count ${n} >>\nendobj\n`);

  for (let i = 0; i < n; i++) {
    const { bytes, w, h } = infos[i];
    const pw = 595.28;
    const ph = +(pw * (h / w)).toFixed(2);
    const pageId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const imgId = 5 + i * 3;
    const streamStr = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;

    startObj(pageId);
    pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`);
    startObj(contentId);
    pushStr(`<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream\nendobj\n`);
    startObj(imgId);
    pushStr(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`);
    pushBytes(bytes);
    pushStr('\nendstream\nendobj\n');
  }

  const xrefPos = offset;
  const totalObjs = 2 + n * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= totalObjs; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}

async function getDownloadableNoteFile(note) {
  if (!isImageNote(note)) {
    const blob = await fetchPdfBlob(note);
    return { blob, fileName: note.fileName || `${note.title}.pdf` };
  }
  const pages = await fetchImagePages(note);
  if (pages.length === 1) {
    const ext = pages[0].type === 'image/jpeg' ? 'jpg' : (pages[0].type === 'image/webp' ? 'webp' : 'png');
    return { blob: pages[0], fileName: note.fileName || `${note.title}.${ext}` };
  }
  const pdfBlob = await buildPdfFromImages(pages);
  return { blob: pdfBlob, fileName: `${note.title}.pdf` };
}

async function downloadNoteDirect(note, btn) {
  if (btn) btn.disabled = true;
  try {
    toast('Not indiriliyor…', 1800);
    const { blob, fileName } = await getDownloadableNoteFile(note);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    toast('İndirilemedi: ' + friendlyError(err), 4000);
  } finally {
    if (btn) btn.disabled = false;
  }
}

function renderNotes() {
  thumbObserver.disconnect();
  renderExams();
  renderContinueReading();
  renderTagFilterChips();
  const grid = $('noteGrid');
  grid.innerHTML = '';

  const isLoading = !state.authReady
    || (state.user && !state.isAdmin && !state.profileLoaded)
    || (canReadNotes() && !state.notesLoaded);

  if (isLoading) {
    renderSkeletons(grid);
    return;
  }
  if (!state.user) {
    grid.append(el('div', { class: 'empty' },
      el('div', { class: 'empty-icon' }, svgIcon('lock', 'icon icon-lg')),
      el('h2', {}, 'Ders Notlarım Arşivi'),
      el('p', {}, 'Notları görmek için giriş yap, yönetici onayı gerekir.'),
      el('div', { class: 'empty-actions' },
        el('button', { class: 'btn primary', type: 'button', onclick: () => openAuthModal('signup') }, 'Kayıt Ol'),
        el('button', { class: 'btn', type: 'button', onclick: () => openAuthModal('login') }, 'Giriş Yap'))));
    return;
  }
  if (!canReadNotes()) {
    const uname = state.profile?.username || emailToUsername(state.user.email);
    grid.append(el('div', { class: 'empty' },
      el('div', { class: 'empty-icon' }, svgIcon('clock', 'icon icon-lg')),
      el('h2', {}, 'Yönetici Onayı Bekleniyor'),
      el('p', {}, uname
        ? `“@${uname}” hesabın oluşturuldu. Yönetici yetki verdiğinde ders notları burada otomatik açılacak.`
        : 'Hesabın yönetici tarafından onaylandığında ders notları burada otomatik açılacak.')));
    return;
  }

  const notes = getFilteredSortedNotes();
  const hasActiveFilter = Boolean(state.searchQuery.trim() || state.tagFilter !== 'all' || state.studyFilter !== 'all');
  if (!notes.length) {
    if (hasActiveFilter) {
      grid.append(el('div', { class: 'empty' },
        el('div', { class: 'empty-icon' }, svgIcon('searchX', 'icon icon-lg')),
        el('h2', {}, 'Sonuç bulunamadı'),
        el('p', {}, 'Seçili arama veya etiket/çalışma filtresiyle eşleşen bir not yok.'),
        el('div', { class: 'empty-actions' },
          el('button', {
            class: 'btn', type: 'button',
            onclick: () => {
              state.searchQuery = '';
              state.tagFilter = 'all';
              state.studyFilter = 'all';
              $('searchInput').value = '';
              if ($('studyFilterSelect')) $('studyFilterSelect').value = 'all';
              $('searchClear').classList.add('hidden');
              renderNotes();
            },
          }, 'Filtreleri Temizle'))));
      return;
    }
    grid.append(el('div', { class: 'empty' },
      el('div', { class: 'empty-icon' }, svgIcon('fileText', 'icon icon-lg')),
      el('h2', {}, 'Henüz not yok'),
      el('p', {}, canUploadNotes() ? 'Bu alana ilk PDF veya PNG ders notunu hemen yükleyebilirsin.' : 'Bu derste henüz paylaşılmış bir not bulunmuyor.'),
      canUploadNotes() && state.courses.length ? el('div', { class: 'empty-actions' },
        el('button', { class: 'btn primary', type: 'button', onclick: () => openUpload() },
          svgIcon('upload', 'icon icon-sm'), el('span', {}, 'Not Yükle'))) : null));
    return;
  }

  for (const n of notes) {
    const c = courseById(n.courseId);
    const color = c?.color || '#6366F1';
    const imgNote = isImageNote(n);
    const docKey = `note:${n.id}`;
    const thumbBadge = imgNote
      ? el('span', { class: 'thumb-badge' },
        svgIcon('image', 'icon icon-sm'),
        n.chunkCount > 1 ? `${n.chunkCount} sayfa` : 'Fotoğraf')
      : null;

    const thumb = el('div', { class: 'note-thumb', 'data-note-id': n.id },
      el('div', { class: 'note-thumb-fallback', 'aria-hidden': 'true' },
        el('span', { class: 'doc-accent' }),
        el('span', { class: 'doc-line' }),
        el('span', { class: 'doc-line' }),
        el('span', { class: 'doc-line short' }),
        el('span', { class: 'doc-pdf' }, imgNote ? 'PNG' : (n.source === 'drive' ? 'Drive PDF' : 'PDF'))),
      isNewItem(n) ? el('span', { class: 'new-badge', title: 'Son 3 günde eklendi' }, 'Yeni') : null,
      n.source === 'drive' ? el('span', { class: 'note-drive-badge', title: 'Google Drive üzerinden açılır (0 kota)' }, 'Drive') : null,
      thumbBadge);

    const hasThumb = Boolean(n.thumb || state.thumbCache.has(n.id));
    if (n.thumb) {
      state.thumbCache.set(n.id, n.thumb);
      mountThumb(thumb, n.thumb);
    } else if (state.thumbCache.has(n.id)) {
      mountThumb(thumb, state.thumbCache.get(n.id));
    }

    const dlBtn = el('button', {
      class: 'card-action-btn', type: 'button', title: 'Notu indir', 'aria-label': `${n.title} indir`,
      onclick: (e) => { e.stopPropagation(); downloadNoteDirect(n, dlBtn); },
    }, svgIcon('download', 'icon icon-sm'));

    const actions = el('div', { class: 'note-card-actions' }, dlBtn);
    if (canDeleteNote(n)) {
      actions.append(el('button', {
        class: 'card-action-btn danger', type: 'button', title: 'Notu sil', 'aria-label': `${n.title} sil`,
        onclick: (e) => { e.stopPropagation(); deleteNote(n); },
      }, svgIcon('trash', 'icon icon-sm')));
    }

    const st = getStudyStatus(docKey);
    const studyBtn = el('button', {
      type: 'button',
      class: `study-pill${st ? ` ${st}` : ''}`,
      title: 'Çalışma durumunu değiştir (Çalıştım / Tekrar Et)',
      'aria-label': `${n.title} çalışma durumu`,
      onclick: (e) => {
        e.stopPropagation();
        cycleStudyStatus(docKey, studyBtn);
      },
    }, studyStatusLabel(st));

    const tipsBtn = el('button', {
      type: 'button',
      class: 'note-tip-btn',
      title: 'Bu not için sınıf ipuçlarını gör veya ekle',
      'aria-label': `${n.title} sınıf ipuçları`,
      onclick: (e) => {
        e.stopPropagation();
        openTipsModal(n);
      },
    }, svgIcon('message', 'icon icon-sm'), el('span', {}, 'İpuçları'));

    const noteTags = getDocTags(docKey);
    const studyRow = el('div', { class: 'note-study-row' }, studyBtn, tipsBtn);
    if (!navigator.onLine && isDocCachedOffline(n.id, false)) {
      studyRow.append(el('span', { class: 'offline-ready-dot', title: 'İnternet olmadan açılabilir' }, '● Çevrimdışı hazır'));
    }
    for (const tagId of noteTags) {
      studyRow.append(el('button', {
        type: 'button',
        class: 'note-tag-badge',
        title: `${getTagLabel(tagId)} etiketine göre süz`,
        onclick: (e) => {
          e.stopPropagation();
          state.tagFilter = state.tagFilter === tagId ? 'all' : tagId;
          renderNotes();
        },
      }, getTagLabel(tagId)));
    }
    const tagBtn = el('button', {
      type: 'button',
      class: 'tag-add-btn',
      title: 'Etiket ekle / düzenle',
      'aria-label': `${n.title} etiketleri`,
      onclick: (e) => {
        e.stopPropagation();
        openTagPopover(docKey, n.title, tagBtn);
      },
    }, '+ #');
    studyRow.append(tagBtn);

    const metaItems = [
      el('span', {}, fmtDate(n.createdAt)),
      el('span', { class: 'dot' }, '·'),
      el('span', {}, fmtSize(n.sizeBytes)),
    ];
    if (n.uploaderName) {
      metaItems.push(
        el('span', { class: 'dot' }, '·'),
        el('span', { class: 'uploader-chip', title: `Yükleyen: ${n.uploaderName}` }, n.uploaderName),
      );
    }

    const card = el('article', {
      class: 'note-card',
      style: `--course-color: ${color}`,
      tabindex: '0',
      onclick: () => openViewer(n),
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openViewer(n); } },
    },
    thumb,
    el('div', { class: 'note-body' },
      c ? el('span', { class: 'course-badge', style: `--course-color: ${color}` }, c.name) : null,
      el('h3', { class: 'note-title' }, n.title),
      studyRow,
      el('div', { class: 'note-footer' },
        el('div', { class: 'note-meta' }, ...metaItems),
        actions)));

    grid.append(card);
    if (!hasThumb) thumbObserver.observe(thumb);
  }
}

// ---- PDF & Fotoğraf görüntüleyici ----
let pdfjsLib = null;
let pdfjsPromise = null;
let currentPdf = null;
let currentImages = [];
let currentViewerDownloadUrl = null;
let pageObserver = null;
let zoom = 1;
const inFlightPdf = new Map();
const inFlightImages = new Map();

// Mobil / tablet (iPad dahil) tespiti — düşük RAM ve sıkı GPU canvas sınırları için
function isMobileOrTabletDevice() {
  const ua = navigator.userAgent || '';
  const isIPadOS = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
  const isTouchUA = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
  const isCoarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  return isIPadOS || isTouchUA || isCoarse || window.innerWidth <= 1024;
}

// WebKit / Safari IOSurface GPU dokusunu anında serbest bırakmak için canvas sıfırlama
function releaseCanvasMemory(canvas) {
  if (!canvas) return;
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch { /* ignore */ }
}

function releaseAllCanvasesIn(rootEl) {
  if (!rootEl) return;
  rootEl.querySelectorAll('canvas').forEach((c) => releaseCanvasMemory(c));
}

// RAM'de sınırsız büyük PDF birikmesini önle (büyük kitaplar zaten IndexedDB'den milisaniyede okunur)
const MAX_MEM_PDF_BYTES = 6 * 1024 * 1024;
const MAX_MEM_PDF_COUNT = 3;
function putBoundedPdfCache(cacheKey, blob) {
  if (!(blob instanceof Blob) || blob.size > MAX_MEM_PDF_BYTES) return;
  if (state.pdfCache.has(cacheKey)) state.pdfCache.delete(cacheKey);
  state.pdfCache.set(cacheKey, blob);
  while (state.pdfCache.size > MAX_MEM_PDF_COUNT) {
    const oldestKey = state.pdfCache.keys().next().value;
    state.pdfCache.delete(oldestKey);
  }
}

function loadPdfJs() {
  if (pdfjsLib) return Promise.resolve(pdfjsLib);
  if (!pdfjsPromise) {
    pdfjsPromise = import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs')
      .then((lib) => {
        lib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs';
        pdfjsLib = lib;
        return lib;
      })
      .catch((err) => {
        pdfjsPromise = null;
        throw err;
      });
  }
  return pdfjsPromise;
}

async function compressPdfBytesIfSmaller(uint8) {
  if (!(uint8 instanceof Uint8Array) || uint8.length < 2048 || typeof CompressionStream !== 'function') {
    return { bytes: uint8, compressed: false };
  }
  try {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    writer.write(uint8);
    writer.close();
    const ab = await new Response(cs.readable).arrayBuffer();
    const gz = new Uint8Array(ab);
    // Sadece en az %5 küçültüyorsa sıkıştırılmış halini kullan
    if (gz.length > 0 && gz.length < uint8.length * 0.95) {
      return { bytes: gz, compressed: true };
    }
  } catch { /* fallback to raw */ }
  return { bytes: uint8, compressed: false };
}

async function decompressBytesIfGzip(uint8) {
  if (!(uint8 instanceof Uint8Array) || uint8.length < 2 || uint8[0] !== 0x1f || uint8[1] !== 0x8b) {
    return uint8;
  }
  if (typeof DecompressionStream !== 'function') return uint8;
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  writer.write(uint8);
  writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

async function fetchPdfBlobFromServer(kind, id, driveFileId = '') {
  const user = auth.currentUser;
  if (!user) throw new Error('Oturum doğrulanamadı.');
  const qs = driveFileId ? `?driveFileId=${encodeURIComponent(driveFileId)}` : '';
  const doFetch = async (forceRefresh) => {
    const token = await user.getIdToken(forceRefresh);
    return fetch(`/api/files/${kind}/${encodeURIComponent(id)}${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  };
  let resp = await doFetch(false);
  if (resp.status === 401) resp = await doFetch(true);
  if (!resp.ok) {
    const errData = await resp.json().catch(() => ({}));
    const err = new Error(errData?.error || `Dosya indirilemedi (HTTP ${resp.status}).`);
    err.status = resp.status;
    err.code = errData?.code || '';
    throw err;
  }
  const ab = await resp.arrayBuffer();
  return new Blob([ab], { type: 'application/pdf' });
}

async function fetchPdfBlob(note) {
  const chunkCol = note._chunkCol || 'noteChunks';
  const isBook = chunkCol === 'bookChunks';
  const cacheKey = isBook ? `${chunkCol}:${note.id}` : note.id;
  if (state.pdfCache.has(cacheKey)) return state.pdfCache.get(cacheKey);
  if (inFlightPdf.has(cacheKey)) return inFlightPdf.get(cacheKey);
  const p = (async () => {
    const cached = await cacheGet('files', cacheKey);
    if (cached instanceof Blob) {
      putBoundedPdfCache(cacheKey, cached);
      return cached;
    }

    // Cloud Run sunucu önbelleği + Supabase Storage / Google Drive proxy
    const driveId = note.source === 'drive' && note.driveFileId ? String(note.driveFileId) : '';
    const serverBlob = await fetchPdfBlobFromServer(isBook ? 'book' : 'note', note.id, driveId);
    putBoundedPdfCache(cacheKey, serverBlob);
    if (serverBlob.size <= 55 * 1024 * 1024) cacheSet('files', cacheKey, serverBlob);
    return serverBlob;
  })();
  inFlightPdf.set(cacheKey, p);
  try {
    return await p;
  } finally {
    inFlightPdf.delete(cacheKey);
  }
}

async function fetchImagePages(note) {
  if (state.imagePagesCache.has(note.id)) return state.imagePagesCache.get(note.id);
  if (inFlightImages.has(note.id)) return inFlightImages.get(note.id);
  const pageCount = Math.max(0, Number(note.pageCount || note.chunkCount || 0));
  const p = (async () => {
    const cached = await cacheGet('files', note.id);
    if (Array.isArray(cached) && cached.length === pageCount && pageCount > 0) {
      state.imagePagesCache.set(note.id, cached);
      return cached;
    }
    const user = auth.currentUser;
    if (!user) throw new Error('Oturum doğrulanamadı.');
    const token = await user.getIdToken();
    const blobs = await Promise.all(Array.from({ length: pageCount }, async (_, i) => {
      const resp = await fetch(`/api/files/note-image/${encodeURIComponent(note.id)}/${i}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error(`Notun ${i + 1}. sayfası indirilemedi.`);
      const ab = await resp.arrayBuffer();
      const u8 = new Uint8Array(ab);
      return new Blob([u8], { type: detectImageMime(u8) });
    }));
    state.imagePagesCache.set(note.id, blobs);
    cacheSet('files', note.id, blobs);
    return blobs;
  })();
  inFlightImages.set(note.id, p);
  try {
    return await p;
  } finally {
    inFlightImages.delete(note.id);
  }
}

// ---- Süper Okuyucu Modu (Okuma Modu, Kaldığın Yer, Yer İmleri, Pomodoro, PDF Arama, Sayfa Şeridi) ----
const READER_MODE_KEY = 'dn_reader_mode_v1';
const READING_PROG_KEY = 'dn_reading_progress_v1';
const BOOKMARKS_KEY = 'dn_bookmarks_v1';
const POMO_STATS_KEY = 'dn_pomo_stats_v1';

let currentViewerDoc = null;       // { docKey, id, isBook, kind, title, courseId, totalPages, currentPage }
let viewerPageWraps = [];          // .viewer-page-wrap elemanları (1-index -> i = p - 1)
let drawPageRef = null;            // (p) => Promise<void>
let railObserver = null;
let railRendered = new Set();
let viewerScrollRaf = 0;
let saveProgTimer = null;
let resumePillTimer = null;

// PDF metin arama durumu
let pdfSearchToken = 0;
let pdfTextCache = new Map();      // pageNum -> { vpW, vpH, items: [{ str, lower, x, y, w, h }] }
let pdfSearchMatches = [];         // [{ page, leftPct, topPct, widthPct, heightPct }]
let pdfSearchActiveIdx = -1;
let pdfSearchTimer = null;
let pdfLibRef = null;

// Yer imi balon hedef sayfası
let bmTargetPage = 1;

function safeLsGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function safeLsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* sessiz */ }
}

function formatRelativeTimeTr(ts) {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Az önce';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} dk önce`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} sa önce`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Dün';
  return `${days} gün önce`;
}

// 1. Okuma Modu (Normal / Sepya / Gece)
const READ_MODES = ['normal', 'sepia', 'night'];
const READ_MODE_LABELS = { normal: 'Normal (Açık)', sepia: 'Sepya / Kâğıt', night: 'Gece Modu' };
let currentReadMode = (() => {
  try {
    const v = localStorage.getItem(READER_MODE_KEY);
    return READ_MODES.includes(v) ? v : 'normal';
  } catch {
    return 'normal';
  }
})();

function applyReadMode(mode, announce = false) {
  if (!READ_MODES.includes(mode)) mode = 'normal';
  currentReadMode = mode;
  try { localStorage.setItem(READER_MODE_KEY, mode); } catch { /* sessiz */ }
  const viewer = $('viewer');
  if (viewer) viewer.dataset.readMode = mode;
  document.querySelectorAll('.read-mode-opt').forEach((btn) => {
    btn.setAttribute('aria-checked', String(btn.dataset.readMode === mode));
  });
  const mobBtn = $('readModeMobile');
  if (mobBtn) {
    mobBtn.title = `Okuma modu: ${READ_MODE_LABELS[mode]}`;
    mobBtn.classList.toggle('active', mode !== 'normal');
  }
  if (announce) toast(`Okuma modu: ${READ_MODE_LABELS[mode]}`, 2000);
}
applyReadMode(currentReadMode, false);

document.querySelectorAll('.read-mode-opt').forEach((btn) => {
  btn.addEventListener('click', () => applyReadMode(btn.dataset.readMode, false));
});
$('readModeMobile')?.addEventListener('click', () => {
  const next = READ_MODES[(READ_MODES.indexOf(currentReadMode) + 1) % READ_MODES.length];
  applyReadMode(next, true);
});

// 2. Kaldığın Sayfayı Hatırlama & Ana Sayfa "Kaldığın Yerden Devam Et" Şeridi
function loadReadingProgress() {
  const data = safeLsGet(READING_PROG_KEY, {});
  return data && typeof data === 'object' ? data : {};
}

function saveReadingProgressNow() {
  if (!currentViewerDoc || !currentViewerDoc.totalPages) return;
  const all = loadReadingProgress();
  all[currentViewerDoc.docKey] = {
    docKey: currentViewerDoc.docKey,
    id: currentViewerDoc.id,
    isBook: currentViewerDoc.isBook,
    title: currentViewerDoc.title,
    courseId: currentViewerDoc.courseId,
    page: Math.max(1, Math.min(currentViewerDoc.totalPages, currentViewerDoc.currentPage || 1)),
    totalPages: currentViewerDoc.totalPages,
    updatedAt: Date.now(),
  };
  const entries = Object.values(all).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 24);
  const trimmed = {};
  for (const e of entries) trimmed[e.docKey] = e;
  safeLsSet(READING_PROG_KEY, trimmed);
}

function scheduleSaveReadingProgress() {
  clearTimeout(saveProgTimer);
  saveProgTimer = setTimeout(saveReadingProgressNow, 350);
}

function removeReadingProgress(docKey) {
  const all = loadReadingProgress();
  delete all[docKey];
  safeLsSet(READING_PROG_KEY, all);
  renderContinueReading();
}

function clearReadingProgress() {
  safeLsSet(READING_PROG_KEY, {});
  renderContinueReading();
}

$('continueClearBtn')?.addEventListener('click', () => {
  clearReadingProgress();
  toast('Okuma geçmişi temizlendi');
});

function renderContinueReading() {
  const sec = $('continueSection');
  const list = $('continueList');
  if (!sec || !list) return;

  if (!canReadNotes()) {
    sec.classList.add('hidden');
    list.innerHTML = '';
    return;
  }

  const all = loadReadingProgress();
  const selectedCourse = state.selectedCourse;
  const resolved = [];

  for (const entry of Object.values(all)) {
    const liveItem = entry.isBook
      ? state.books.find((b) => b.id === entry.id)
      : state.notes.find((n) => n.id === entry.id);
    if (!liveItem) continue;
    if (selectedCourse && selectedCourse !== 'all' && liveItem.courseId !== selectedCourse) continue;
    resolved.push({ entry, liveItem });
  }

  resolved.sort((a, b) => (b.entry.updatedAt || 0) - (a.entry.updatedAt || 0));
  const top = resolved.slice(0, 4);

  if (!top.length) {
    sec.classList.add('hidden');
    list.innerHTML = '';
    return;
  }

  sec.classList.remove('hidden');
  list.innerHTML = '';

  top.forEach(({ entry, liveItem }, idx) => {
    const c = courseById(liveItem.courseId);
    const color = c?.color || '#3B5BDB';
    const pct = Math.max(4, Math.min(100, Math.round((entry.page / Math.max(1, entry.totalPages)) * 100)));
    const openDoc = () => {
      if (entry.isBook) openViewer({ ...liveItem, kind: 'pdf', _chunkCol: 'bookChunks' });
      else openViewer(liveItem);
    };

    const card = el('article', {
      class: 'continue-card',
      style: `--course-color:${color};--i:${idx}`,
      tabindex: '0',
      role: 'button',
      'aria-label': `${liveItem.title}, Sayfa ${entry.page} / ${entry.totalPages} — devam et`,
      onclick: openDoc,
      onkeydown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openDoc();
        }
      },
    },
    el('div', { class: 'continue-card-top' },
      el('div', { class: 'continue-meta-left' },
        el('span', { class: 'continue-kind' }, entry.isBook ? 'Kitap' : 'Not'),
        el('span', { class: 'continue-course' }, c?.name || 'Genel')),
      el('button', {
        class: 'continue-dismiss', type: 'button', title: 'Geçmişten kaldır', 'aria-label': `${liveItem.title} geçmişten kaldır`,
        onclick: (e) => { e.stopPropagation(); removeReadingProgress(entry.docKey); },
      }, svgIcon('x', 'icon icon-sm'))),
    el('div', { class: 'continue-title' }, liveItem.title),
    el('div', { class: 'continue-bar' },
      el('div', { class: 'continue-bar-fill', style: `width:${pct}%` })),
    el('div', { class: 'continue-foot' },
      el('span', {}, `Sayfa ${entry.page} / ${entry.totalPages}`),
      el('span', {}, formatRelativeTimeTr(entry.updatedAt || Date.now()))));
    list.append(card);
  });
}

function showResumePill(pageNum) {
  const pill = $('viewerResumePill');
  const txt = $('viewerResumeText');
  if (!pill || !txt) return;
  clearTimeout(resumePillTimer);
  txt.textContent = `Sayfa ${pageNum}’ten devam edildi`;
  pill.classList.add('open');
  resumePillTimer = setTimeout(() => pill.classList.remove('open'), 4800);
}

function hideResumePill() {
  clearTimeout(resumePillTimer);
  $('viewerResumePill')?.classList.remove('open');
}

$('viewerResumeTopBtn')?.addEventListener('click', () => {
  hideResumePill();
  scrollToPage(1, true);
});

// 3. Sayfa Yer İmleri & Yıldızlama
function loadAllBookmarks() {
  const data = safeLsGet(BOOKMARKS_KEY, {});
  return data && typeof data === 'object' ? data : {};
}

function getDocBookmarks(docKey) {
  if (!docKey) return [];
  const list = loadAllBookmarks()[docKey];
  return Array.isArray(list) ? list.slice().sort((a, b) => a.page - b.page) : [];
}

function saveDocBookmarks(docKey, list) {
  const all = loadAllBookmarks();
  if (list.length) all[docKey] = list.slice().sort((a, b) => a.page - b.page);
  else delete all[docKey];
  safeLsSet(BOOKMARKS_KEY, all);
}

function isPageBookmarked(docKey, page) {
  return getDocBookmarks(docKey).some((b) => b.page === page);
}

function pulseStarElement(elm) {
  if (!elm) return;
  elm.classList.remove('star-pop');
  void elm.offsetWidth;
  elm.classList.add('star-pop');
}

function refreshBookmarkUI() {
  if (!currentViewerDoc) return;
  const list = getDocBookmarks(currentViewerDoc.docKey);
  const bmSet = new Set(list.map((b) => b.page));

  // Topbar yıldız durumu (aktif sayfa)
  const starBtn = $('viewerBmStar');
  const curIsBm = bmSet.has(currentViewerDoc.currentPage);
  if (starBtn) {
    starBtn.classList.toggle('bookmarked', curIsBm);
    starBtn.setAttribute('aria-pressed', String(curIsBm));
    starBtn.title = curIsBm ? 'Bu sayfadaki yer imini düzenle (B)' : 'Bu sayfayı yıldızla (B)';
  }

  // Topbar yer imi sayacı
  const countBadge = $('viewerBmCount');
  if (countBadge) {
    countBadge.textContent = String(list.length);
    countBadge.classList.toggle('hidden', list.length === 0);
  }

  // Sayfa köşesi yer imi butonları
  viewerPageWraps.forEach((wrap, idx) => {
    const p = idx + 1;
    const btn = wrap.querySelector('.page-bm-btn');
    if (btn) btn.classList.toggle('active', bmSet.has(p));
  });

  // Sol sayfa şeridi yıldızları
  document.querySelectorAll('#viewerThumbList .rail-thumb').forEach((item) => {
    const p = Number(item.dataset.page);
    const starEl = item.querySelector('.rail-thumb-star');
    if (starEl) starEl.classList.toggle('hidden', !bmSet.has(p));
  });

  // Sağ yer imleri çekmecesi listesi
  const bmListEl = $('viewerBmList');
  if (bmListEl) {
    bmListEl.innerHTML = '';
    if (!list.length) {
      bmListEl.append(el('div', { class: 'bm-empty' }, 'Henüz yer imi eklemedin. Önemli sayfaları yıldızlayıp buradan tek tıkla dönebilirsin.'));
    } else {
      for (const bm of list) {
        const row = el('div', {
          class: 'bm-item',
          role: 'button',
          tabindex: '0',
          onclick: () => {
            scrollToPage(bm.page, true, { pulse: true });
            if (window.innerWidth <= 860) toggleBmDrawer(false);
          },
          onkeydown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              scrollToPage(bm.page, true, { pulse: true });
            }
          },
        },
        el('span', { class: 'bm-item-page' }, `S. ${bm.page}`),
        el('span', { class: 'bm-item-label', title: bm.label }, bm.label),
        el('button', {
          class: 'bm-item-del', type: 'button', title: 'Yer imini sil', 'aria-label': `Sayfa ${bm.page} yer imini sil`,
          onclick: (e) => {
            e.stopPropagation();
            const next = getDocBookmarks(currentViewerDoc.docKey).filter((x) => x.page !== bm.page);
            saveDocBookmarks(currentViewerDoc.docKey, next);
            refreshBookmarkUI();
            toast(`Sayfa ${bm.page} yer imi kaldırıldı`, 2000);
          },
        }, svgIcon('trash', 'icon icon-sm')));
        bmListEl.append(row);
      }
    }
  }
}

function closeFloatingViewerPopovers(except = '') {
  if (except !== 'bm') {
    $('bmPopover')?.classList.remove('open');
    $('bmPopover')?.setAttribute('aria-hidden', 'true');
  }
  if (except !== 'pomo') {
    $('pomoPopover')?.classList.remove('open');
    $('pomoPopover')?.setAttribute('aria-hidden', 'true');
    $('pomoToggle')?.setAttribute('aria-expanded', 'false');
  }
  if (except !== 'search') {
    $('viewerSearchBar')?.classList.remove('open');
    $('viewerSearchBar')?.setAttribute('aria-hidden', 'true');
    $('viewerSearchToggle')?.classList.remove('active');
    $('viewerSearchToggle')?.setAttribute('aria-pressed', 'false');
  }
}

function openBmPopover(page) {
  if (!currentViewerDoc || !currentViewerDoc.totalPages) return;
  closeFloatingViewerPopovers('bm');
  bmTargetPage = Math.max(1, Math.min(currentViewerDoc.totalPages, page || currentViewerDoc.currentPage || 1));
  const existing = getDocBookmarks(currentViewerDoc.docKey).find((b) => b.page === bmTargetPage);
  $('bmPopoverTitle').textContent = existing ? `Sayfa ${bmTargetPage} yer imini düzenle` : `Sayfa ${bmTargetPage} için yer imi`;
  $('bmLabelInput').value = existing ? existing.label : '';
  $('bmRemoveBtn').classList.toggle('hidden', !existing);
  const pop = $('bmPopover');
  pop.classList.add('open');
  pop.setAttribute('aria-hidden', 'false');
  setTimeout(() => { $('bmLabelInput').focus(); $('bmLabelInput').select(); }, 30);
}

function closeBmPopover() {
  $('bmPopover')?.classList.remove('open');
  $('bmPopover')?.setAttribute('aria-hidden', 'true');
}

function toggleBmDrawer(force) {
  const drawer = $('viewerBmDrawer');
  const btn = $('viewerBmDrawerToggle');
  if (!drawer) return;
  const open = typeof force === 'boolean' ? force : !drawer.classList.contains('open');
  if (open) {
    closeFloatingViewerPopovers();
    if (typeof toggleAiDrawer === 'function') toggleAiDrawer(false);
    refreshBookmarkUI();
  }
  drawer.classList.toggle('open', open);
  btn?.classList.toggle('active', open);
  btn?.setAttribute('aria-pressed', String(open));
}

$('viewerBmStar')?.addEventListener('click', () => {
  if ($('bmPopover')?.classList.contains('open')) closeBmPopover();
  else openBmPopover(currentViewerDoc?.currentPage || 1);
});
$('bmPopoverClose')?.addEventListener('click', closeBmPopover);
$('viewerBmDrawerToggle')?.addEventListener('click', () => toggleBmDrawer());
$('bmDrawerAddCurrent')?.addEventListener('click', () => openBmPopover(currentViewerDoc?.currentPage || 1));

$('bmPopover')?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!currentViewerDoc) return;
  const label = ($('bmLabelInput').value.trim() || `Sayfa ${bmTargetPage}`).slice(0, 80);
  const list = getDocBookmarks(currentViewerDoc.docKey).filter((b) => b.page !== bmTargetPage);
  list.push({ page: bmTargetPage, label, createdAt: Date.now() });
  saveDocBookmarks(currentViewerDoc.docKey, list);
  closeBmPopover();
  refreshBookmarkUI();
  pulseStarElement($('viewerBmStar'));
  pulseStarElement(viewerPageWraps[bmTargetPage - 1]?.querySelector('.page-bm-btn'));
  toast(`Sayfa ${bmTargetPage} yer imlerine eklendi ★`, 2200);
});

$('bmRemoveBtn')?.addEventListener('click', () => {
  if (!currentViewerDoc) return;
  const list = getDocBookmarks(currentViewerDoc.docKey).filter((b) => b.page !== bmTargetPage);
  saveDocBookmarks(currentViewerDoc.docKey, list);
  closeBmPopover();
  refreshBookmarkUI();
  toast(`Sayfa ${bmTargetPage} yer imi kaldırıldı`, 2000);
});

// 4. Gömülü Odak Sayacı (Pomodoro)
const POMO_CIRCUMFERENCE = 2 * Math.PI * 52;
const pomo = {
  mode: 'focus', // 'focus' | 'short' | 'long'
  focusMinutes: 25,
  totalSec: 25 * 60,
  remainingSec: 25 * 60,
  running: false,
  timerId: null,
  soundOn: true,
};

function getTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getTodayPomoCount() {
  const s = safeLsGet(POMO_STATS_KEY, { date: '', count: 0 });
  return s && s.date === getTodayIso() ? Number(s.count) || 0 : 0;
}

function incrementTodayPomoCount() {
  const next = getTodayPomoCount() + 1;
  safeLsSet(POMO_STATS_KEY, { date: getTodayIso(), count: next });
  return next;
}

function formatPomoClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function playPomoChime() {
  if (!pomo.soundOn) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5 yumuşak akor
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.14, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    });
    setTimeout(() => ctx.close?.(), 1500);
  } catch { /* ses izni yoksa sessiz geç */ }
}

function renderPomoUI() {
  const formatted = formatPomoClock(pomo.remainingSec);
  const isBreak = pomo.mode !== 'focus';
  const ratio = pomo.totalSec > 0 ? (pomo.remainingSec / pomo.totalSec) : 0;
  const offset = POMO_CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, ratio)));

  if ($('pomoMiniTime')) $('pomoMiniTime').textContent = formatted;
  if ($('pomoTimeDisplay')) $('pomoTimeDisplay').textContent = formatted;
  if ($('pomoRingFg')) $('pomoRingFg').style.strokeDashoffset = String(offset);

  const pill = $('pomoToggle');
  if (pill) {
    pill.classList.toggle('running', pomo.running);
    pill.classList.toggle('break', isBreak);
  }
  const pop = $('pomoPopover');
  if (pop) pop.classList.toggle('break', isBreak);

  if ($('pomoStartBtn')) {
    $('pomoStartBtn').textContent = pomo.running ? 'Duraklat' : (pomo.remainingSec < pomo.totalSec ? 'Devam Et' : 'Başlat');
  }
  if ($('pomoStateLabel')) {
    $('pomoStateLabel').textContent = pomo.running
      ? (isBreak ? 'Mola sürüyor' : 'Odaklanılıyor…')
      : (pomo.remainingSec < pomo.totalSec ? 'Duraklatıldı' : 'Hazır');
  }
  if ($('pomoPresets')) {
    $('pomoPresets').classList.toggle('hidden', isBreak);
  }
  document.querySelectorAll('.pomo-mode-btn').forEach((b) => {
    const active = b.dataset.pomoMode === pomo.mode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.pomo-preset').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.pomoMin) === pomo.focusMinutes);
  });
  if ($('pomoSoundBtn')) {
    $('pomoSoundBtn').classList.toggle('pomo-sound-off', !pomo.soundOn);
  }
  if ($('pomoStats')) {
    $('pomoStats').textContent = `Bugün tamamlanan: ${getTodayPomoCount()} oturum`;
  }
  if (typeof syncStudyRoomMyClockUI === 'function') syncStudyRoomMyClockUI();
}

function stopPomoTick() {
  if (pomo.timerId) {
    clearInterval(pomo.timerId);
    pomo.timerId = null;
  }
  pomo.running = false;
}

function setPomoMode(mode) {
  stopPomoTick();
  pomo.mode = mode;
  const mins = mode === 'focus' ? pomo.focusMinutes : (mode === 'short' ? 5 : 15);
  pomo.totalSec = mins * 60;
  pomo.remainingSec = pomo.totalSec;
  renderPomoUI();
  if (typeof pushStudyRoomHeartbeat === 'function') pushStudyRoomHeartbeat();
}

function togglePomoRunning() {
  if (pomo.running) {
    stopPomoTick();
    renderPomoUI();
    if (typeof pushStudyRoomHeartbeat === 'function') pushStudyRoomHeartbeat();
    return;
  }
  pomo.running = true;
  if (typeof pushStudyRoomHeartbeat === 'function') pushStudyRoomHeartbeat();
  pomo.timerId = setInterval(() => {
    if (pomo.remainingSec > 1) {
      pomo.remainingSec--;
      renderPomoUI();
      return;
    }
    pomo.remainingSec = 0;
    stopPomoTick();
    playPomoChime();
    if (pomo.mode === 'focus') {
      const done = incrementTodayPomoCount();
      toast(`Odak oturumu tamamlandı! (#${done}) Kısa mola zamanı.`, 5000);
      setPomoMode('short');
    } else {
      toast('Mola bitti, çalışmaya dönmeye hazırsın!', 5000);
      setPomoMode('focus');
    }
  }, 1000);
  renderPomoUI();
}

$('pomoToggle')?.addEventListener('click', () => {
  const pop = $('pomoPopover');
  if (!pop) return;
  const willOpen = !pop.classList.contains('open');
  if (willOpen) {
    closeFloatingViewerPopovers('pomo');
    renderPomoUI();
  }
  pop.classList.toggle('open', willOpen);
  pop.setAttribute('aria-hidden', String(!willOpen));
  $('pomoToggle').setAttribute('aria-expanded', String(willOpen));
});
$('pomoClose')?.addEventListener('click', () => closeFloatingViewerPopovers());
$('pomoStartBtn')?.addEventListener('click', togglePomoRunning);
$('pomoResetBtn')?.addEventListener('click', () => setPomoMode(pomo.mode));
$('pomoSoundBtn')?.addEventListener('click', () => {
  pomo.soundOn = !pomo.soundOn;
  renderPomoUI();
  toast(pomo.soundOn ? 'Sayaç sesi açıldı' : 'Sayaç sesi kapatıldı', 1800);
});
document.querySelectorAll('.pomo-mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => setPomoMode(btn.dataset.pomoMode));
});
document.querySelectorAll('.pomo-preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    pomo.focusMinutes = Number(btn.dataset.pomoMin) || 25;
    setPomoMode('focus');
  });
});
renderPomoUI();

// 5. Yan Sayfa Önizleme Şeridi (Thumbnail Rail — yalnızca açıldığında kurulur, bellek dostu JPEG)
let railBuiltSession = -1;
let railPendingTotal = 0;

function toggleThumbRail(force) {
  const rail = $('viewerThumbRail');
  const btn = $('viewerRailToggle');
  if (!rail) return;
  const open = typeof force === 'boolean' ? force : !rail.classList.contains('open');
  rail.classList.toggle('open', open);
  btn?.classList.toggle('active', open);
  btn?.setAttribute('aria-pressed', String(open));
  if (open) {
    if (railBuiltSession !== viewerSession && railPendingTotal > 0) {
      buildThumbRail(viewerSession, railPendingTotal);
    }
    syncActiveRailThumb(currentViewerDoc?.currentPage || 1, true);
  }
}
$('viewerRailToggle')?.addEventListener('click', () => toggleThumbRail());

function syncActiveRailThumb(pageNum, centerInRail = false) {
  const list = $('viewerThumbList');
  if (!list || !list.childElementCount) return;
  const prevAct = list.querySelector('.rail-thumb.active');
  if (prevAct && Number(prevAct.dataset.page) === pageNum) {
    if (centerInRail && $('viewerThumbRail')?.classList.contains('open')) {
      prevAct.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    return;
  }
  prevAct?.classList.remove('active');
  const activeBtn = list.children[pageNum - 1] || null;
  if (activeBtn) {
    activeBtn.classList.add('active');
    if (centerInRail && $('viewerThumbRail')?.classList.contains('open')) {
      activeBtn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
}

function buildThumbRail(session, totalPages) {
  railObserver?.disconnect();
  railObserver = null;
  railRendered = new Set();
  railBuiltSession = session;
  const list = $('viewerThumbList');
  const totalEl = $('viewerRailTotal');
  if (!list) return;
  releaseAllCanvasesIn(list);
  list.innerHTML = '';
  if (totalEl) totalEl.textContent = String(totalPages);
  if (!totalPages) return;

  const bmSet = new Set(getDocBookmarks(currentViewerDoc?.docKey).map((b) => b.page));
  const frag = document.createDocumentFragment();

  for (let p = 1; p <= totalPages; p++) {
    const box = el('div', { class: 'rail-thumb-box' },
      el('span', { class: `rail-thumb-star${bmSet.has(p) ? '' : ' hidden'}`, 'aria-hidden': 'true' }, '★'));
    const btn = el('button', {
      type: 'button',
      class: `rail-thumb${p === (currentViewerDoc?.currentPage || 1) ? ' active' : ''}`,
      'data-page': String(p),
      'aria-label': `Sayfa ${p}`,
      onclick: () => {
        scrollToPage(p, true, { pulse: true });
        if (window.innerWidth <= 860) toggleThumbRail(false);
      },
    }, box, el('span', {}, String(p)));
    frag.append(btn);
  }
  list.append(frag);

  // Seri küçük resim kuyruğu — canvas tutmadan hafif JPEG <img> üretir
  const railQueue = [];
  let railRunning = false;
  const thumbW = isMobileOrTabletDevice() ? 104 : 132;

  const pumpRailQueue = async () => {
    if (railRunning) return;
    railRunning = true;
    try {
      while (railQueue.length && session === viewerSession) {
        if (!$('viewerThumbRail')?.classList.contains('open')) {
          railQueue.length = 0;
          break;
        }
        const { p, btn } = railQueue.shift();
        if (railRendered.has(p)) continue;
        railRendered.add(p);
        const box = btn.querySelector('.rail-thumb-box');
        const star = box?.querySelector('.rail-thumb-star');
        if (!box) continue;
        try {
          if (currentImages.length) {
            const item = currentImages[p - 1];
            if (!item) continue;
            const img = el('img', { src: item.url, alt: `Sayfa ${p}`, decoding: 'async', loading: 'lazy' });
            box.prepend(img);
          } else if (currentPdf) {
            const page = await currentPdf.getPage(p);
            if (session !== viewerSession) {
              page.cleanup?.();
              break;
            }
            const base = page.getViewport({ scale: 1 });
            const scale = thumbW / Math.max(1, base.width);
            const vp = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.floor(vp.width));
            canvas.height = Math.max(1, Math.floor(vp.height));
            let dataUrl = '';
            try {
              const ctx = canvas.getContext('2d');
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: ctx, viewport: vp }).promise;
              dataUrl = canvas.toDataURL('image/jpeg', 0.65);
            } finally {
              releaseCanvasMemory(canvas);
              page.cleanup?.();
            }
            if (session !== viewerSession) break;
            if (dataUrl) {
              const img = el('img', { src: dataUrl, alt: `Sayfa ${p}`, decoding: 'async' });
              box.innerHTML = '';
              box.append(img);
              if (star) box.append(star);
            }
          }
          railObserver?.unobserve(btn);
        } catch {
          railRendered.delete(p);
        }
        await new Promise((r) => setTimeout(r, 0));
      }
    } finally {
      railRunning = false;
    }
  };

  railObserver = new IntersectionObserver((entries) => {
    if (!$('viewerThumbRail')?.classList.contains('open')) return;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const btn = entry.target;
      const p = Number(btn.dataset.page);
      if (railRendered.has(p)) {
        railObserver?.unobserve(btn);
        continue;
      }
      if (!railQueue.some((q) => q.p === p)) {
        railQueue.push({ p, btn });
      }
    }
    if (railQueue.length) pumpRailQueue();
  }, { root: list, rootMargin: '180px 0px' });

  list.querySelectorAll('.rail-thumb').forEach((btn) => railObserver.observe(btn));
}

// 6. PDF İçi Metin Arama (Ctrl+F + Sayfa Üstü Vurgular)
function clearSearchHighlights() {
  viewerPageWraps.forEach((wrap) => {
    const hl = wrap.querySelector('.viewer-page-highlights');
    if (hl) hl.innerHTML = '';
  });
}

function renderSearchHighlights() {
  clearSearchHighlights();
  if (!pdfSearchMatches.length) return;
  const byPage = new Map();
  pdfSearchMatches.forEach((m, idx) => {
    if (!byPage.has(m.page)) byPage.set(m.page, []);
    byPage.get(m.page).push({ ...m, idx });
  });
  for (const [page, hits] of byPage) {
    const wrap = viewerPageWraps[page - 1];
    const hl = wrap?.querySelector('.viewer-page-highlights');
    if (!hl) continue;
    for (const h of hits) {
      const box = el('div', {
        class: `pdf-hit${h.idx === pdfSearchActiveIdx ? ' active' : ''}`,
        style: `left:${h.leftPct.toFixed(3)}%;top:${h.topPct.toFixed(3)}%;width:${h.widthPct.toFixed(3)}%;height:${h.heightPct.toFixed(3)}%;`,
      });
      hl.append(box);
    }
  }
}

function updateSearchNavUI(customMsg = '') {
  const countEl = $('viewerSearchCount');
  const prevBtn = $('viewerSearchPrev');
  const nextBtn = $('viewerSearchNext');
  if (customMsg) {
    if (countEl) countEl.textContent = customMsg;
    if (prevBtn) prevBtn.disabled = true;
    if (nextBtn) nextBtn.disabled = true;
    return;
  }
  const total = pdfSearchMatches.length;
  if (countEl) {
    countEl.textContent = total ? `${pdfSearchActiveIdx + 1} / ${total}` : '';
  }
  if (prevBtn) prevBtn.disabled = total === 0;
  if (nextBtn) nextBtn.disabled = total === 0;
}

function goToSearchMatch(idx) {
  if (!pdfSearchMatches.length) return;
  const total = pdfSearchMatches.length;
  pdfSearchActiveIdx = ((idx % total) + total) % total;
  const match = pdfSearchMatches[pdfSearchActiveIdx];
  updateSearchNavUI();
  renderSearchHighlights();
  scrollToPage(match.page, true, { topRatio: match.topPct / 100 });
}

async function getPageTextEntry(pageNum, session) {
  if (pdfTextCache.has(pageNum)) return pdfTextCache.get(pageNum);
  if (!currentPdf || session !== viewerSession) return null;
  const page = await currentPdf.getPage(pageNum);
  try {
    if (session !== viewerSession) return null;
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    if (session !== viewerSession) return null;
    const utilTransform = pdfLibRef?.Util?.transform;

    const items = [];
    for (const it of content.items || []) {
      const str = typeof it.str === 'string' ? it.str : '';
      if (!str) continue;
      const tx = utilTransform ? utilTransform(vp.transform, it.transform) : [
        it.transform[0], it.transform[1], it.transform[2], it.transform[3],
        it.transform[4], vp.height - it.transform[5],
      ];
      const x = tx[4];
      const y = tx[5];
      const h = Math.hypot(tx[2], tx[3]) || Math.abs(it.height) || 12;
      const w = Math.max(4, Math.abs(it.width || 0));
      items.push({ str, lower: str.toLocaleLowerCase('tr'), x, y, w, h });
    }
    const entry = { vpW: vp.width, vpH: vp.height, items };
    pdfTextCache.set(pageNum, entry);
    return entry;
  } finally {
    page.cleanup?.();
  }
}

async function runPdfSearch(rawQuery) {
  const token = ++pdfSearchToken;
  const session = viewerSession;
  const q = rawQuery.trim().toLocaleLowerCase('tr');
  pdfSearchMatches = [];
  pdfSearchActiveIdx = -1;
  clearSearchHighlights();

  if (!q) {
    updateSearchNavUI('');
    return;
  }
  if (currentImages.length) {
    updateSearchNavUI('Yalnızca PDF’de');
    return;
  }
  if (!currentPdf) {
    updateSearchNavUI('');
    return;
  }

  updateSearchNavUI('Aranıyor…');
  let totalTextItems = 0;
  const matches = [];
  const totalPages = currentPdf.numPages;

  for (let p = 1; p <= totalPages; p++) {
    if (token !== pdfSearchToken || session !== viewerSession) return;
    const entry = await getPageTextEntry(p, session);
    if (!entry || token !== pdfSearchToken || session !== viewerSession) return;
    totalTextItems += entry.items.length;

    for (const it of entry.items) {
      if (!it.lower) continue;
      let pos = 0;
      while ((pos = it.lower.indexOf(q, pos)) !== -1) {
        const len = Math.max(1, it.str.length);
        const subX = it.x + (it.w * (pos / len));
        const subW = Math.max(10, it.w * (q.length / len));
        const subTop = it.y - it.h * 0.92;
        const subH = it.h * 1.18;
        matches.push({
          page: p,
          leftPct: Math.max(0, Math.min(98, (subX / entry.vpW) * 100)),
          topPct: Math.max(0, Math.min(98, (subTop / entry.vpH) * 100)),
          widthPct: Math.max(1, Math.min(100, (subW / entry.vpW) * 100)),
          heightPct: Math.max(1, Math.min(20, (subH / entry.vpH) * 100)),
        });
        pos += Math.max(1, q.length);
      }
    }
    // Büyük kitaplarda arayüzü akıcı tutmak için her 6 sayfada bir nefes ver
    if (p % 6 === 0) await new Promise((r) => setTimeout(r, 0));
  }

  if (token !== pdfSearchToken || session !== viewerSession) return;
  pdfSearchMatches = matches;

  if (!matches.length) {
    updateSearchNavUI(totalTextItems === 0 ? 'Metin katmanı yok' : 'Eşleşme yok');
    return;
  }
  goToSearchMatch(0);
}

function openViewerSearch() {
  closeFloatingViewerPopovers('search');
  const bar = $('viewerSearchBar');
  const btn = $('viewerSearchToggle');
  if (!bar) return;
  bar.classList.add('open');
  bar.setAttribute('aria-hidden', 'false');
  btn?.classList.add('active');
  btn?.setAttribute('aria-pressed', 'true');
  setTimeout(() => { $('viewerSearchInput')?.focus(); $('viewerSearchInput')?.select(); }, 30);
}

function closeViewerSearch() {
  pdfSearchToken++;
  clearTimeout(pdfSearchTimer);
  pdfSearchMatches = [];
  pdfSearchActiveIdx = -1;
  clearSearchHighlights();
  if ($('viewerSearchInput')) $('viewerSearchInput').value = '';
  updateSearchNavUI('');
  $('viewerSearchBar')?.classList.remove('open');
  $('viewerSearchBar')?.setAttribute('aria-hidden', 'true');
  $('viewerSearchToggle')?.classList.remove('active');
  $('viewerSearchToggle')?.setAttribute('aria-pressed', 'false');
}

$('viewerSearchToggle')?.addEventListener('click', () => {
  if ($('viewerSearchBar')?.classList.contains('open')) closeViewerSearch();
  else openViewerSearch();
});
$('viewerSearchClose')?.addEventListener('click', closeViewerSearch);
$('viewerSearchPrev')?.addEventListener('click', () => goToSearchMatch(pdfSearchActiveIdx - 1));
$('viewerSearchNext')?.addEventListener('click', () => goToSearchMatch(pdfSearchActiveIdx + 1));
$('viewerSearchInput')?.addEventListener('input', (e) => {
  clearTimeout(pdfSearchTimer);
  const val = e.target.value;
  pdfSearchTimer = setTimeout(() => runPdfSearch(val), 220);
});
$('viewerSearchInput')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    if (pdfSearchMatches.length) goToSearchMatch(pdfSearchActiveIdx + (e.shiftKey ? -1 : 1));
    else runPdfSearch($('viewerSearchInput').value);
  }
});

// ---- Sayfa Takibi & Kaydırma ----
function updatePageIndicatorUI() {
  const pill = $('viewerPageIndicator');
  if (!pill) return;
  if (!currentViewerDoc || !currentViewerDoc.totalPages) {
    pill.classList.add('hidden');
    return;
  }
  pill.textContent = `${currentViewerDoc.currentPage} / ${currentViewerDoc.totalPages}`;
  pill.classList.remove('hidden');
  if (typeof updateAiContextBadge === 'function') updateAiContextBadge();
  if (typeof updateQaPageContext === 'function') updateQaPageContext();
}

let activePdfRenderTasks = new Map();
let viewerWindowStart = 1;
let viewerWindowEnd = 1;
let updateViewerWindowRef = null;
let lastViewerBodyWidth = 0;

function isPageInActiveWindow(pageNum) {
  return pageNum >= viewerWindowStart && pageNum <= viewerWindowEnd;
}

function cancelAllPdfRenderTasks() {
  for (const task of activePdfRenderTasks.values()) {
    try { task?.cancel?.(); } catch { /* ignore */ }
  }
  activePdfRenderTasks.clear();
}

function scrollToPage(pageNum, smooth = true, opts = {}) {
  if (!viewerPageWraps.length) return;
  const clamped = Math.max(1, Math.min(viewerPageWraps.length, pageNum));
  const wrap = viewerPageWraps[clamped - 1];
  const body = $('viewerBody');
  if (!wrap || !body) return;

  let targetTop = wrap.offsetTop - 16;
  if (typeof opts.topRatio === 'number') {
    targetTop = Math.max(0, wrap.offsetTop + wrap.offsetHeight * opts.topRatio - body.clientHeight * 0.35);
  }
  body.scrollTo({ top: Math.max(0, targetTop), behavior: smooth ? 'smooth' : 'auto' });

  if (currentViewerDoc) {
    currentViewerDoc.currentPage = clamped;
    updatePageIndicatorUI();
    syncActiveRailThumb(clamped, true);
    refreshBookmarkUI();
    scheduleSaveReadingProgress();
  }
  updateViewerWindowRef?.(clamped);

  if (opts.pulse) {
    wrap.classList.remove('page-pulse');
    void wrap.offsetWidth;
    wrap.classList.add('page-pulse');
  }
}

function detectCurrentVisiblePage() {
  if (!currentViewerDoc || !viewerPageWraps.length) return;
  const body = $('viewerBody');
  if (!body) return;
  const mid = body.scrollTop + body.clientHeight * 0.38;

  // O(log N) ikili arama — 500+ sayfalık kitaplarda bile kaydırma 60fps kalır
  let lo = 0;
  let hi = viewerPageWraps.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    const w = viewerPageWraps[m];
    if (w.offsetTop + w.offsetHeight < mid) lo = m + 1;
    else hi = m;
  }
  let bestPage = lo + 1;
  let bestDist = Infinity;
  const from = Math.max(0, lo - 1);
  const to = Math.min(viewerPageWraps.length - 1, lo + 1);
  for (let i = from; i <= to; i++) {
    const w = viewerPageWraps[i];
    const center = w.offsetTop + w.offsetHeight * 0.5;
    const dist = Math.abs(center - mid);
    if (dist < bestDist) {
      bestDist = dist;
      bestPage = i + 1;
    }
  }

  if (bestPage !== currentViewerDoc.currentPage) {
    currentViewerDoc.currentPage = bestPage;
    updatePageIndicatorUI();
    syncActiveRailThumb(bestPage, true);
    refreshBookmarkUI();
    scheduleSaveReadingProgress();
    updateViewerWindowRef?.(bestPage);
  }
}

$('viewerBody')?.addEventListener('scroll', () => {
  if (!viewerActive || viewerScrollRaf) return;
  viewerScrollRaf = requestAnimationFrame(() => {
    viewerScrollRaf = 0;
    detectCurrentVisiblePage();
  });
}, { passive: true });

$('viewerBody')?.addEventListener('click', () => {
  if ($('bmPopover')?.classList.contains('open')) closeBmPopover();
  if ($('pomoPopover')?.classList.contains('open')) closeFloatingViewerPopovers();
});

function setViewerZoomLabels() {
  const pct = `${Math.round(zoom * 100)}%`;
  $('zoomLabel').textContent = pct;
  $('zoomLabelMobile').textContent = pct;
}

function clearViewerMedia() {
  cancelAllPdfRenderTasks();
  pageObserver?.disconnect();
  pageObserver = null;
  railObserver?.disconnect();
  railObserver = null;
  railRendered = new Set();
  railBuiltSession = -1;
  railPendingTotal = 0;
  drawPageRef = null;
  updateViewerWindowRef = null;
  viewerWindowStart = 1;
  viewerWindowEnd = 1;
  lastViewerBodyWidth = 0;
  releaseAllCanvasesIn($('pages'));
  releaseAllCanvasesIn($('viewerThumbList'));
  if ($('pages')) $('pages').innerHTML = '';
  if ($('viewerThumbList')) $('viewerThumbList').innerHTML = '';
  viewerPageWraps = [];
  pdfTextCache = new Map();
  pdfSearchMatches = [];
  pdfSearchActiveIdx = -1;
  pdfSearchToken++;
  clearTimeout(pdfSearchTimer);
  clearTimeout(saveProgTimer);
  hideResumePill();
  currentPdf?.destroy?.();
  currentPdf = null;
  for (const item of currentImages) URL.revokeObjectURL(item.url);
  currentImages = [];
  if (currentViewerDownloadUrl) {
    URL.revokeObjectURL(currentViewerDownloadUrl);
    currentViewerDownloadUrl = null;
  }
}

let viewerSession = 0;

async function openViewer(note) {
  const session = ++viewerSession;
  viewerActive = true;
  clearViewerMedia();
  closeViewerSearch();
  closeFloatingViewerPopovers();
  toggleBmDrawer(false);
  toggleThumbRail(false);
  if (typeof toggleAiDrawer === 'function') toggleAiDrawer(false);
  if (typeof toggleQaDrawer === 'function') toggleQaDrawer(false);
  if (typeof toggleDrawMode === 'function') toggleDrawMode(false);

  const isBook = note._chunkCol === 'bookChunks';
  const docKey = isBook ? `book:${note.id}` : `note:${note.id}`;
  currentViewerDoc = {
    docKey,
    id: note.id,
    isBook,
    kind: isImageNote(note) ? 'images' : 'pdf',
    title: note.title,
    courseId: note.courseId,
    totalPages: 0,
    currentPage: 1,
  };
  if (typeof resetAiDrawerForDoc === 'function') resetAiDrawerForDoc();
  if (typeof resetQaDrawerForDoc === 'function') resetQaDrawerForDoc();
  if (typeof loadAnnotationsForCurrentDoc === 'function') loadAnnotationsForCurrentDoc(docKey);
  if (typeof pushStudyRoomHeartbeat === 'function') pushStudyRoomHeartbeat();

  const viewer = $('viewer');
  applyReadMode(currentReadMode, false);
  viewer.classList.remove('hidden');
  requestAnimationFrame(() => { if (session === viewerSession) viewer.classList.add('open'); });
  document.body.style.overflow = 'hidden';

  $('viewerTitle').textContent = note.title;
  const c = courseById(note.courseId);
  const badge = $('viewerBadge');
  if (c) {
    badge.textContent = c.name;
    badge.style.setProperty('--course-color', c.color);
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  $('pages').innerHTML = '';
  $('viewerThumbList').innerHTML = '';
  $('viewerPageIndicator')?.classList.add('hidden');
  $('viewerStatus').textContent = isBook ? 'Kitap yükleniyor…' : 'Not yükleniyor…';
  $('viewerStatus').classList.remove('hidden');
  for (const id of ['viewerDownload', 'viewerDownloadMobile']) $(id).removeAttribute('href');
  zoom = 1;
  setViewerZoomLabels();
  refreshBookmarkUI();

  try {
    if (isImageNote(note)) {
      const blobs = await fetchImagePages(note);
      if (session !== viewerSession) return;
      currentImages = blobs.map((b) => ({ blob: b, url: URL.createObjectURL(b) }));
      currentViewerDoc.totalPages = currentImages.length;
      railPendingTotal = currentImages.length;
      if ($('viewerRailTotal')) $('viewerRailTotal').textContent = String(currentImages.length);
      await renderPages({ isInitialOpen: true, session });
      const { blob: dlBlob, fileName } = await getDownloadableNoteFile(note);
      if (session !== viewerSession) return;
      currentViewerDownloadUrl = URL.createObjectURL(dlBlob);
      for (const id of ['viewerDownload', 'viewerDownloadMobile']) {
        $(id).href = currentViewerDownloadUrl;
        $(id).download = fileName;
      }
    } else {
      const [blob, lib] = await Promise.all([fetchPdfBlob(note), loadPdfJs()]);
      if (session !== viewerSession) return;
      pdfLibRef = lib;
      currentViewerDownloadUrl = URL.createObjectURL(blob);
      const fname = note.fileName || `${note.title}.pdf`;
      for (const id of ['viewerDownload', 'viewerDownloadMobile']) {
        $(id).href = currentViewerDownloadUrl;
        $(id).download = fname;
      }
      // Sıfır kopya (object URL) ile aç — büyük PDF'lerde RAM kullanımını yarıya indirir
      let pdf = null;
      try {
        pdf = await lib.getDocument({
          url: currentViewerDownloadUrl,
          cMapPacked: true,
          disableAutoFetch: false,
          disableStream: false,
        }).promise;
      } catch {
        if (session !== viewerSession) return;
        pdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      }
      if (session !== viewerSession) {
        pdf.destroy?.();
        return;
      }
      currentPdf = pdf;
      currentViewerDoc.totalPages = pdf.numPages;
      railPendingTotal = pdf.numPages;
      if ($('viewerRailTotal')) $('viewerRailTotal').textContent = String(pdf.numPages);
      await renderPages({ isInitialOpen: true, session });

      // Kapak resmi yoksa zaten açılmış PDF'in 1. sayfasından sıfır ek kota ile yerel kapak üret
      const thumbKey = isBook ? `book:${note.id}` : note.id;
      if (!note.thumb && !state.thumbCache.has(thumbKey)) {
        (async () => {
          try {
            const p1 = await pdf.getPage(1);
            if (session !== viewerSession) { p1.cleanup?.(); return; }
            const base = p1.getViewport({ scale: 1 });
            const scale = Math.min(480 / Math.max(1, base.width), 1.8);
            const vp = p1.getViewport({ scale });
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.floor(vp.width));
            c.height = Math.max(1, Math.floor(vp.height));
            let url = '';
            try {
              const ctx = c.getContext('2d', { alpha: false });
              ctx.fillStyle = '#FFFFFF';
              ctx.fillRect(0, 0, c.width, c.height);
              await p1.render({ canvasContext: ctx, viewport: vp }).promise;
              url = c.toDataURL('image/jpeg', 0.78);
            } finally {
              releaseCanvasMemory(c);
              p1.cleanup?.();
            }
            if (url) {
              state.thumbCache.set(thumbKey, url);
              cacheSet('thumbs', thumbKey, url);
              if (isBook) {
                const liveCover = document.querySelector(`.book-cover[data-book-id="${CSS.escape(note.id)}"]`);
                if (liveCover) mountBookCover(liveCover, url);
              } else {
                mountThumbByNoteId(note.id, null, url);
              }
            }
          } catch { /* ignore */ }
        })();
      }
    }
  } catch (err) {
    if (session === viewerSession) {
      $('viewerStatus').textContent = (isBook ? 'Kitap açılamadı: ' : 'Not açılamadı: ') + friendlyError(err);
    }
  }
}

let renderToken = 0;
async function renderPages(opts = {}) {
  if (!currentPdf && !currentImages.length) return;
  const token = ++renderToken;
  cancelAllPdfRenderTasks();
  pageObserver?.disconnect();
  pageObserver = null;
  drawPageRef = null;
  updateViewerWindowRef = null;

  const pages = $('pages');
  releaseAllCanvasesIn(pages);
  pages.innerHTML = '';
  viewerPageWraps = [];
  $('viewerStatus').classList.add('hidden');
  setViewerZoomLabels();

  const bodyEl = $('viewerBody');
  const bodyW = bodyEl?.clientWidth || window.innerWidth;
  lastViewerBodyWidth = bodyW;
  const avail = Math.min(Math.max(240, bodyW - 28), 1000);
  const totalPages = currentImages.length || currentPdf.numPages;
  if (currentViewerDoc) currentViewerDoc.totalPages = totalPages;

  const isCompact = isMobileOrTabletDevice();
  const windowRadius = isCompact ? 3 : 5;

  let targetPage = opts.preservePage || (currentViewerDoc?.currentPage || 1);
  if (opts.isInitialOpen && currentViewerDoc) {
    const saved = loadReadingProgress()[currentViewerDoc.docKey];
    targetPage = saved && saved.page > 1 && saved.page <= totalPages ? saved.page : 1;
  }
  targetPage = Math.max(1, Math.min(totalPages, targetPage));

  const bmSet = new Set(getDocBookmarks(currentViewerDoc?.docKey).map((b) => b.page));
  const frag = document.createDocumentFragment();

  const createPageWrap = (p, mediaEl, widthPx, heightPx) => {
    const bmBtn = el('button', {
      type: 'button',
      class: `page-bm-btn${bmSet.has(p) ? ' active' : ''}`,
      title: `Sayfa ${p} yer imi`,
      'aria-label': `Sayfa ${p} yer imi`,
      onclick: (e) => {
        e.stopPropagation();
        openBmPopover(p);
      },
    }, svgIcon('star', 'icon icon-sm'));
    const children = [];
    if (mediaEl) children.push(mediaEl);
    children.push(
      el('div', { class: 'viewer-page-highlights' }),
      bmBtn,
      el('span', { class: 'page-num-pill' }, `${p} / ${totalPages}`),
    );
    const wrap = el('div', { class: 'viewer-page-wrap', 'data-page': String(p) }, ...children);
    if (widthPx && heightPx) {
      wrap.style.width = `${widthPx}px`;
      wrap.style.height = `${heightPx}px`;
    }
    frag.append(wrap);
    viewerPageWraps.push(wrap);
    return wrap;
  };

  if (currentImages.length) {
    const w = Math.floor(avail * zoom);
    viewerWindowStart = Math.max(1, targetPage - windowRadius);
    viewerWindowEnd = Math.min(totalPages, targetPage + windowRadius);

    for (const [i, item] of currentImages.entries()) {
      const pageNum = i + 1;
      const img = el('img', {
        class: 'viewer-page-media',
        src: item.url,
        alt: `Sayfa ${pageNum}`,
        loading: Math.abs(pageNum - targetPage) <= 2 ? 'eager' : 'lazy',
        decoding: 'async',
        style: `width:${w}px;height:auto;`,
      });
      img.addEventListener('load', () => {
        if (typeof syncDrawCanvasForPage === 'function' && isPageInActiveWindow(pageNum)) {
          syncDrawCanvasForPage(pageNum);
        }
      });
      const wrap = createPageWrap(pageNum, img);
      wrap.classList.add('is-rendered');
    }
    pages.append(frag);

    updateViewerWindowRef = (centerPage) => {
      const nextStart = Math.max(1, centerPage - windowRadius);
      const nextEnd = Math.min(totalPages, centerPage + windowRadius);
      if (nextStart === viewerWindowStart && nextEnd === viewerWindowEnd) return;
      viewerWindowStart = nextStart;
      viewerWindowEnd = nextEnd;
      if (typeof syncAllDrawCanvases === 'function') syncAllDrawCanvases();
    };

    finishRenderRestore(opts, targetPage, totalPages);
    if (typeof syncAllDrawCanvases === 'function') requestAnimationFrame(syncAllDrawCanvases);
    return;
  }

  // ---- Sanallaştırılmış (Sliding-Window) PDF Motoru ----
  // Tablette aynı anda en fazla 7 sayfa (mevcut ± 3) GPU belleğinde tutulur; uzak sayfalar serbest bırakılır.
  const firstPage = await currentPdf.getPage(1);
  if (token !== renderToken) {
    firstPage.cleanup?.();
    return;
  }
  const firstBase = firstPage.getViewport({ scale: 1 });
  const defaultRatio = firstBase.height / Math.max(1, firstBase.width);
  const estW = Math.floor(avail * zoom);
  const estH = Math.floor(estW * defaultRatio);

  for (let p = 1; p <= totalPages; p++) {
    createPageWrap(p, null, estW, estH);
  }
  pages.append(frag);

  const maxConcurrency = isCompact ? 1 : 2;
  const maxDpr = isCompact
    ? Math.min(window.devicePixelRatio || 1, 1.5)
    : Math.min(window.devicePixelRatio || 1, 2);
  const maxCanvasPixels = isCompact ? 2_400_000 : 4_500_000;

  const renderedPages = new Set();
  const inFlightPages = new Set();
  const renderQueue = [];
  let activeRenders = 0;
  let cachedFirstPage = firstPage;

  const evictPage = (p) => {
    const task = activePdfRenderTasks.get(p);
    if (task) {
      try { task.cancel(); } catch { /* ignore */ }
      activePdfRenderTasks.delete(p);
    }
    renderedPages.delete(p);
    inFlightPages.delete(p);
    const wrap = viewerPageWraps[p - 1];
    if (!wrap) return;
    const mediaCanvas = wrap.querySelector('canvas.viewer-page-media');
    if (mediaCanvas) {
      releaseCanvasMemory(mediaCanvas);
      mediaCanvas.remove();
    }
    wrap.classList.remove('is-rendered');
    if (typeof releaseDrawCanvasForPage === 'function') releaseDrawCanvasForPage(p);
  };

  const renderSinglePage = async (p) => {
    if (token !== renderToken || !currentPdf) return;
    if (p < viewerWindowStart || p > viewerWindowEnd) return;
    if (renderedPages.has(p) || inFlightPages.has(p)) return;
    inFlightPages.add(p);

    let page = null;
    try {
      if (p === 1 && cachedFirstPage) {
        page = cachedFirstPage;
        cachedFirstPage = null;
      } else {
        page = await currentPdf.getPage(p);
      }
      if (token !== renderToken || p < viewerWindowStart || p > viewerWindowEnd) return;

      const wrap = viewerPageWraps[p - 1];
      if (!wrap) return;

      const base = page.getViewport({ scale: 1 });
      const cssScale = (avail / Math.max(1, base.width)) * zoom;
      const cssW = Math.max(1, Math.floor(base.width * cssScale));
      const cssH = Math.max(1, Math.floor(base.height * cssScale));

      // Piksel bütçesi: yüksek zoomda bile tek sayfa iPad GPU sınırını aşmasın
      const budgetDpr = Math.sqrt(maxCanvasPixels / Math.max(1, cssW * cssH));
      const effDpr = Math.max(0.75, Math.min(maxDpr, budgetDpr));
      const vp = page.getViewport({ scale: cssScale * effDpr });
      const pxW = Math.max(1, Math.floor(vp.width));
      const pxH = Math.max(1, Math.floor(vp.height));

      wrap.style.width = `${cssW}px`;
      wrap.style.height = `${cssH}px`;

      let canvas = wrap.querySelector('canvas.viewer-page-media');
      if (!canvas) {
        canvas = el('canvas', { class: 'viewer-page-media', 'data-page': String(p) });
        wrap.prepend(canvas);
      }
      canvas.width = pxW;
      canvas.height = pxH;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;

      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, pxW, pxH);

      const renderTask = page.render({ canvasContext: ctx, viewport: vp });
      activePdfRenderTasks.set(p, renderTask);
      await renderTask.promise;
      activePdfRenderTasks.delete(p);

      if (token !== renderToken || p < viewerWindowStart || p > viewerWindowEnd) {
        evictPage(p);
        return;
      }

      renderedPages.add(p);
      wrap.classList.add('is-rendered');
      if (typeof syncDrawCanvasForPage === 'function') syncDrawCanvasForPage(p);
    } catch (err) {
      activePdfRenderTasks.delete(p);
      if (err?.name !== 'RenderingCancelledException') {
        const wrap = viewerPageWraps[p - 1];
        const stale = wrap?.querySelector('canvas.viewer-page-media');
        if (stale) {
          releaseCanvasMemory(stale);
          stale.remove();
        }
        wrap?.classList.remove('is-rendered');
      }
    } finally {
      inFlightPages.delete(p);
      page?.cleanup?.();
    }
  };

  const pumpRenderQueue = () => {
    if (token !== renderToken || !currentPdf) return;
    while (activeRenders < maxConcurrency && renderQueue.length) {
      // Kuyruktan mevcut sayfaya en yakın sayfayı seç
      const cur = currentViewerDoc?.currentPage || targetPage;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < renderQueue.length; i++) {
        const d = Math.abs(renderQueue[i] - cur);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const nextP = renderQueue.splice(bestIdx, 1)[0];
      if (nextP < viewerWindowStart || nextP > viewerWindowEnd) continue;
      if (renderedPages.has(nextP) || inFlightPages.has(nextP)) continue;
      activeRenders++;
      renderSinglePage(nextP).finally(() => {
        activeRenders--;
        if (token === renderToken) {
          setTimeout(pumpRenderQueue, 0);
        }
      });
    }
  };

  const updateWindow = (centerPage) => {
    if (token !== renderToken || !currentPdf) return;
    const clamped = Math.max(1, Math.min(totalPages, centerPage));
    const start = Math.max(1, clamped - windowRadius);
    const end = Math.min(totalPages, clamped + windowRadius);
    viewerWindowStart = start;
    viewerWindowEnd = end;

    // Pencere dışına çıkan sayfaların GPU belleğini anında boşalt
    for (const p of [...renderedPages]) {
      if (p < start || p > end) evictPage(p);
    }
    for (const p of [...activePdfRenderTasks.keys()]) {
      if (p < start || p > end) evictPage(p);
    }
    for (let i = renderQueue.length - 1; i >= 0; i--) {
      if (renderQueue[i] < start || renderQueue[i] > end) renderQueue.splice(i, 1);
    }

    // Merkezden dışa doğru sırayla kuyruğa ekle
    const ordered = [clamped];
    for (let d = 1; d <= windowRadius; d++) {
      if (clamped + d <= end) ordered.push(clamped + d);
      if (clamped - d >= start) ordered.push(clamped - d);
    }
    for (const p of ordered) {
      if (!renderedPages.has(p) && !inFlightPages.has(p) && !renderQueue.includes(p)) {
        renderQueue.push(p);
      }
    }
    pumpRenderQueue();

    if (typeof syncAllDrawCanvases === 'function') syncAllDrawCanvases();
  };

  drawPageRef = (p) => updateWindow(p);
  updateViewerWindowRef = updateWindow;

  finishRenderRestore(opts, targetPage, totalPages);
  updateWindow(targetPage);
  if (pdfSearchMatches.length) renderSearchHighlights();
}

function finishRenderRestore(opts, preservePage, totalPages) {
  if (!currentViewerDoc) return;
  if (opts.isInitialOpen) {
    currentViewerDoc.currentPage = preservePage;
    updatePageIndicatorUI();
    refreshBookmarkUI();
    if (preservePage > 1) {
      requestAnimationFrame(() => {
        scrollToPage(preservePage, false);
        showResumePill(preservePage);
      });
    } else {
      $('viewerBody').scrollTop = 0;
      saveReadingProgressNow();
    }
  } else if (preservePage > 1 && preservePage <= totalPages) {
    requestAnimationFrame(() => scrollToPage(preservePage, false));
  } else {
    updatePageIndicatorUI();
  }
}

function closeViewer() {
  saveReadingProgressNow();
  if (typeof flushAnnotationsNow === 'function') flushAnnotationsNow();
  if (typeof toggleDrawMode === 'function') toggleDrawMode(false);
  viewerSession++;
  viewerActive = false;
  closeViewerSearch();
  closeFloatingViewerPopovers();
  toggleBmDrawer(false);
  toggleThumbRail(false);
  if (typeof toggleAiDrawer === 'function') toggleAiDrawer(false);
  if (typeof toggleQaDrawer === 'function') toggleQaDrawer(false);
  const viewer = $('viewer');
  viewer.classList.remove('open');
  setTimeout(() => { if (!viewer.classList.contains('open')) viewer.classList.add('hidden'); }, 220);
  document.body.style.overflow = '';
  renderToken++;
  clearViewerMedia();
  currentViewerDoc = null;
  if (typeof pushStudyRoomHeartbeat === 'function') pushStudyRoomHeartbeat();
  renderContinueReading();
  drainThumbQueue();
}
$('viewerClose').addEventListener('click', closeViewer);
const stepZoom = (delta) => {
  const keepPage = currentViewerDoc?.currentPage || 1;
  zoom = Math.max(0.5, Math.min(3, zoom + delta));
  renderPages({ preservePage: keepPage });
};
$('zoomIn').addEventListener('click', () => stepZoom(0.25));
$('zoomOut').addEventListener('click', () => stepZoom(-0.25));
$('zoomInMobile').addEventListener('click', () => stepZoom(0.25));
$('zoomOutMobile').addEventListener('click', () => stepZoom(-0.25));

let resizeT;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (!viewerActive || (!currentPdf && !currentImages.length)) return;
    // Mobil/tablette adres çubuğu veya klavye sadece yüksekliği değiştirir; genişlik değişmediyse PDF'i baştan çizme
    const curW = $('viewerBody')?.clientWidth || 0;
    if (!curW || Math.abs(curW - lastViewerBodyWidth) <= 16) return;
    renderPages({ preservePage: currentViewerDoc?.currentPage || 1 });
  }, 260);
});

// ---- Modallar (akıcı 220ms geçiş) ----
function openModal(id) {
  const m = $(id);
  m.classList.remove('hidden');
  requestAnimationFrame(() => m.classList.add('open'));
}
function closeModal(id) {
  if (id === 'bookModal' && typeof handleBookModalClose === 'function') {
    handleBookModalClose();
  }
  const m = $(id);
  m.classList.remove('open');
  setTimeout(() => { if (!m.classList.contains('open')) m.classList.add('hidden'); }, 220);
}
document.querySelectorAll('.modal').forEach((m) => {
  m.addEventListener('click', (e) => {
    if (m.id === 'bookModal' && e.target === m && isBookUploading) return;
    if (e.target === m || e.target.closest('[data-close]')) closeModal(m.id);
  });
});
document.addEventListener('keydown', (e) => {
  const cmdOpen = $('cmdPalette')?.classList.contains('open');
  const viewerOpen = $('viewer')?.classList.contains('open');
  const tag = (document.activeElement?.tagName || '').toLowerCase();
  const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    if (canReadNotes()) {
      e.preventDefault();
      if (cmdOpen) closeCmdPalette();
      else openCmdPalette();
    }
    return;
  }

  if (cmdOpen) {
    if (e.key === 'Escape') { e.preventDefault(); closeCmdPalette(); }
    return;
  }

  if (viewerOpen && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    openViewerSearch();
    return;
  }
  if (viewerOpen && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isTyping) {
    if (typeof drawModeActive !== 'undefined' && drawModeActive) {
      e.preventDefault();
      undoDrawAction();
      return;
    }
  }
  if (viewerOpen && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key.toLowerCase() === 'd') {
      e.preventDefault();
      if (typeof toggleDrawMode === 'function') toggleDrawMode();
      return;
    }
    if (e.key.toLowerCase() === 'b') {
      e.preventDefault();
      openBmPopover(currentViewerDoc?.currentPage || 1);
      return;
    }
    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      stepZoom(0.25);
      return;
    }
    if (e.key === '-') {
      e.preventDefault();
      stepZoom(-0.25);
      return;
    }
  }
  if (e.key !== 'Escape') return;
  if ($('aiSettingsModal')?.classList.contains('open')) { closeModal('aiSettingsModal'); return; }
  if ($('tagPopover')?.classList.contains('open')) { closeTagPopover(); return; }
  if (viewerOpen) {
    if ($('bmPopover')?.classList.contains('open')) { closeBmPopover(); return; }
    if ($('pomoPopover')?.classList.contains('open')) { closeFloatingViewerPopovers(); return; }
    if ($('viewerSearchBar')?.classList.contains('open')) { closeViewerSearch(); return; }
    if ($('viewerAiDrawer')?.classList.contains('open')) { toggleAiDrawer(false); return; }
    if ($('viewerBmDrawer')?.classList.contains('open')) { toggleBmDrawer(false); return; }
    if ($('viewerThumbRail')?.classList.contains('open')) { toggleThumbRail(false); return; }
    if (typeof drawModeActive !== 'undefined' && drawModeActive) { toggleDrawMode(false); return; }
    closeViewer();
    return;
  }
  document.querySelectorAll('.modal.open').forEach((m) => {
    if (m.id === 'bookModal' && isBookUploading) return;
    closeModal(m.id);
  });
  if ($('sidebar').classList.contains('open')) closeSidebar();
});

async function requireAdmin() {
  if (!auth.currentUser) await signIn();
  if (!state.isAdmin) {
    toast('Bu işlem sadece site sahibine açık.');
    return false;
  }
  return true;
}

// ---- Ders ekle / düzenle / sil ----
let editingCourseId = null;
let pickedColor = COLORS[0];
function renderColorPicker() {
  const cp = $('colorPicker');
  cp.innerHTML = '';
  for (const c of COLORS) {
    cp.append(el('button', {
      type: 'button',
      role: 'radio',
      'aria-checked': String(c === pickedColor),
      class: `color-swatch ${c === pickedColor ? 'selected' : ''}`,
      style: `--swatch-color:${c}`,
      'aria-label': c,
      onclick: () => { pickedColor = c; renderColorPicker(); },
    }));
  }
}
$('addCourseBtn').addEventListener('click', async () => {
  if (!(await requireAdmin())) return;
  editingCourseId = null;
  pickedColor = COLORS[state.courses.length % COLORS.length];
  $('courseModalTitle').textContent = 'Yeni Ders';
  $('courseName').value = '';
  renderColorPicker();
  openModal('courseModal');
  setTimeout(() => $('courseName').focus(), 40);
});
$('renameCourseBtn').addEventListener('click', async () => {
  const c = courseById(state.selectedCourse);
  if (!c || !(await requireAdmin())) return;
  editingCourseId = c.id;
  pickedColor = c.color;
  $('courseModalTitle').textContent = 'Dersi Düzenle';
  $('courseName').value = c.name;
  renderColorPicker();
  openModal('courseModal');
  setTimeout(() => $('courseName').focus(), 40);
});
$('courseForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!(await requireAdmin())) return;
  const name = $('courseName').value.trim().slice(0, 80);
  if (!name) return;
  try {
    if (editingCourseId) {
      await apiJsonFetch(`/api/courses/${encodeURIComponent(editingCourseId)}`, {
        method: 'PATCH',
        json: { name, color: pickedColor },
      });
      toast('Ders güncellendi');
    } else {
      const res = await apiJsonFetch('/api/courses', {
        method: 'POST',
        json: { name, color: pickedColor },
      });
      if (res?.course?.id) state.selectedCourse = res.course.id;
      toast('Ders eklendi');
    }
    await refreshAppData(true);
    closeModal('courseModal');
  } catch (err) {
    toast('Kaydedilemedi: ' + friendlyError(err), 5000);
  }
});
$('deleteCourseBtn').addEventListener('click', async () => {
  const c = courseById(state.selectedCourse);
  if (!c || !(await requireAdmin())) return;
  const count = state.notes.filter((n) => n.courseId === c.id).length;
  if (count > 0) { toast('Önce bu dersteki notları sil.', 4000); return; }
  if (!confirm(`“${c.name}” dersi silinsin mi?`)) return;
  try {
    await apiJsonFetch(`/api/courses/${encodeURIComponent(c.id)}`, { method: 'DELETE' });
    state.selectedCourse = 'all';
    await refreshAppData(true);
    toast('Ders silindi');
  } catch (err) {
    toast('Silinemedi: ' + friendlyError(err), 5000);
  }
});

// ---- Not silme (yönetici hepsini, onaylı üye kendi notunu silebilir) ----
async function deleteNote(n) {
  if (!canDeleteNote(n)) {
    toast('Yalnızca kendi yüklediğin notları silebilirsin.');
    return;
  }
  if (!confirm(`“${n.title}” notu silinsin mi?`)) return;
  try {
    await apiJsonFetch(`/api/notes/${encodeURIComponent(n.id)}`, { method: 'DELETE' });
    state.pdfCache.delete(n.id);
    state.imagePagesCache.delete(n.id);
    state.thumbCache.delete(n.id);
    cacheDelete('files', n.id);
    cacheDelete('thumbs', n.id);
    await refreshAppData(true);
    toast('Not silindi');
  } catch (err) {
    toast('Silinemedi: ' + friendlyError(err), 5000);
  }
}

// ---- Yükleme (onaylı üyeler ve yönetici — PDF veya çoklu PNG/Fotoğraf) ----
const titleFromFile = (name) => name.replace(/\.(pdf|png|jpe?g|webp)$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 150) || 'Not';
let pendingUploadFiles = [];
let uploadPreviewUrls = [];

function clearUploadPreviewUrls() {
  for (const u of uploadPreviewUrls) URL.revokeObjectURL(u);
  uploadPreviewUrls = [];
}

function requireUploadPermission() {
  if (!auth.currentUser) {
    openAuthModal('login');
    return false;
  }
  if (!canUploadNotes()) {
    toast('Not yükleyebilmek için yönetici onayı gerekiyor.', 4000);
    return false;
  }
  return true;
}

function fillCourseSelect() {
  const sel = $('uploadCourse');
  sel.innerHTML = '';
  for (const c of state.courses) sel.append(el('option', { value: c.id }, c.name));
  if (courseById(state.selectedCourse)) sel.value = state.selectedCourse;
}

function renderUploadTitles() {
  clearUploadPreviewUrls();
  const box = $('uploadTitles');
  box.innerHTML = '';
  const files = pendingUploadFiles;
  if (!files.length) return;

  const hasPdf = files.some(isPdfFile);
  const hasImg = files.some(isImageFile);
  if (hasPdf && hasImg) {
    box.append(el('p', { class: 'form-error' }, 'Lütfen PDF ve fotoğraf (PNG/JPG) dosyalarını ayrı ayrı yükle.'));
    return;
  }
  if (!hasPdf && !hasImg) {
    box.append(el('p', { class: 'form-error' }, 'Yalnızca PDF veya PNG/JPG/WebP dosyaları desteklenir.'));
    return;
  }

  if (hasPdf) {
    for (const [i, f] of files.entries()) {
      box.append(el('label', {}, `${f.name} (${fmtSize(f.size)}) — başlık:`,
        el('input', { type: 'text', maxlength: '150', 'data-idx': String(i), value: titleFromFile(f.name) })));
    }
    return;
  }

  // Çoklu PNG/Fotoğraf -> tek not olarak grupla
  const existingTitle = $('imageNoteTitle')?.value;
  const defaultTitle = existingTitle || (files.length > 1 ? `${titleFromFile(files[0].name)} (${files.length} sayfa)` : titleFromFile(files[0].name));
  box.append(el('label', {}, files.length > 1 ? `Tek not başlığı (${files.length} fotoğraf birleştirilecek):` : 'Not başlığı:',
    el('input', { id: 'imageNoteTitle', type: 'text', maxlength: '150', required: 'true', value: defaultTitle.slice(0, 150) })));

  const list = el('div', { class: 'upload-img-list' });
  files.forEach((f, i) => {
    const previewUrl = URL.createObjectURL(f);
    uploadPreviewUrls.push(previewUrl);
    list.append(el('div', { class: 'upload-img-item' },
      el('img', { src: previewUrl, alt: '' }),
      el('div', { class: 'upload-img-meta' },
        el('div', { class: 'upload-img-name' }, `${i + 1}. ${f.name}`),
        el('div', { class: 'muted small' }, fmtSize(f.size))),
      el('div', { class: 'upload-img-order' },
        el('button', {
          type: 'button', title: 'Yukarı taşı', 'aria-label': 'Yukarı taşı',
          ...(i === 0 ? { disabled: 'true' } : {}),
          onclick: () => {
            [pendingUploadFiles[i - 1], pendingUploadFiles[i]] = [pendingUploadFiles[i], pendingUploadFiles[i - 1]];
            renderUploadTitles();
          },
        }, svgIcon('chevronUp', 'icon icon-sm')),
        el('button', {
          type: 'button', title: 'Aşağı taşı', 'aria-label': 'Aşağı taşı',
          ...(i === files.length - 1 ? { disabled: 'true' } : {}),
          onclick: () => {
            [pendingUploadFiles[i + 1], pendingUploadFiles[i]] = [pendingUploadFiles[i], pendingUploadFiles[i + 1]];
            renderUploadTitles();
          },
        }, svgIcon('chevronDown', 'icon icon-sm')),
        el('button', {
          type: 'button', title: 'Kaldır', 'aria-label': 'Kaldır',
          onclick: () => {
            pendingUploadFiles.splice(i, 1);
            renderUploadTitles();
          },
        }, svgIcon('x', 'icon icon-sm')))));
  });
  box.append(list);
}

$('uploadFiles').addEventListener('change', () => {
  pendingUploadFiles = [...$('uploadFiles').files];
  renderUploadTitles();
});

let uploadSourceMode = 'file'; // 'file' | 'drive'
let selectedUploadDriveCoverDataUrl = null;

function resetUploadDriveCoverPicker() {
  selectedUploadDriveCoverDataUrl = null;
  if ($('uploadDriveCoverInput')) $('uploadDriveCoverInput').value = '';
  $('uploadDriveCoverPreviewWrap')?.classList.add('hidden');
  if ($('uploadDriveCoverPreviewImg')) $('uploadDriveCoverPreviewImg').removeAttribute('src');
}

function setUploadSourceMode(mode) {
  uploadSourceMode = mode === 'drive' ? 'drive' : 'file';
  const isDrive = uploadSourceMode === 'drive';
  $('uploadModeFileBtn')?.classList.toggle('active', !isDrive);
  $('uploadModeFileBtn')?.setAttribute('aria-selected', String(!isDrive));
  $('uploadModeDriveBtn')?.classList.toggle('active', isDrive);
  $('uploadModeDriveBtn')?.setAttribute('aria-selected', String(isDrive));
  $('uploadFileFields')?.classList.toggle('hidden', isDrive);
  $('uploadDriveFields')?.classList.toggle('hidden', !isDrive);
  if ($('uploadFiles')) $('uploadFiles').required = !isDrive;
  if ($('uploadDriveTitleInput')) $('uploadDriveTitleInput').required = isDrive;
  if ($('uploadDriveUrlInput')) $('uploadDriveUrlInput').required = isDrive;
  if ($('uploadSubmit')) $('uploadSubmit').textContent = isDrive ? 'Drive’dan Ekle' : 'Yükle';
}

$('uploadModeFileBtn')?.addEventListener('click', () => setUploadSourceMode('file'));
$('uploadModeDriveBtn')?.addEventListener('click', () => setUploadSourceMode('drive'));
$('uploadDriveCoverClearBtn')?.addEventListener('click', resetUploadDriveCoverPicker);
$('uploadDriveCoverInput')?.addEventListener('change', async () => {
  const f = $('uploadDriveCoverInput').files?.[0];
  if (!f) {
    resetUploadDriveCoverPicker();
    return;
  }
  try {
    const dataUrl = await createCoverThumbFromImageFile(f);
    selectedUploadDriveCoverDataUrl = dataUrl;
    if ($('uploadDriveCoverPreviewImg')) $('uploadDriveCoverPreviewImg').src = dataUrl;
    if ($('uploadDriveCoverPreviewInfo')) {
      const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
      $('uploadDriveCoverPreviewInfo').textContent = `${f.name} · ~${kb} KB`;
    }
    $('uploadDriveCoverPreviewWrap')?.classList.remove('hidden');
  } catch (err) {
    resetUploadDriveCoverPicker();
    toast(err?.message || 'Kapak fotoğrafı okunamadı.', 4000);
  }
});

function openUpload(files) {
  if (!requireUploadPermission()) return;
  if (!state.courses.length) {
    toast(state.isAdmin ? 'Önce bir ders ekle (“+ Ders”).' : 'Henüz ders oluşturulmamış.', 4000);
    return;
  }
  fillCourseSelect();
  const input = $('uploadFiles');
  resetUploadDriveCoverPicker();
  if ($('uploadDriveTitleInput')) $('uploadDriveTitleInput').value = '';
  if ($('uploadDriveUrlInput')) $('uploadDriveUrlInput').value = '';
  if (files?.length) {
    setUploadSourceMode('file');
    pendingUploadFiles = [...files];
    try {
      const dt = new DataTransfer();
      pendingUploadFiles.forEach((f) => dt.items.add(f));
      input.files = dt.files;
    } catch { /* bazı mobil tarayıcılarda DataTransfer kısıtlı olabilir */ }
  } else {
    setUploadSourceMode('file');
    pendingUploadFiles = [];
    input.value = '';
  }
  renderUploadTitles();
  resetModalTagPicker('uploadTagPicker');
  $('uploadProgress').classList.add('hidden');
  $('uploadSubmit').disabled = false;
  openModal('uploadModal');
}
$('uploadBtn').addEventListener('click', () => openUpload());
$('dropZone').addEventListener('click', () => openUpload());
$('dropZone').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openUpload(); } });

function setProgress(frac, text) {
  const p = $('uploadProgress');
  p.classList.remove('hidden');
  p.querySelector('.progress-bar').style.width = `${Math.round(frac * 100)}%`;
  p.querySelector('.progress-text').textContent = text;
}

async function prepareImageBytes(file) {
  const raw = new Uint8Array(await file.arrayBuffer());
  // Küçük (<= 240 KB) görselleri olduğu gibi koru; büyük telefon fotoğraflarını akıllı sıkıştır (kota tasarrufu!)
  if (raw.length > 0 && raw.length <= 240 * 1024) return raw;

  const bmp = await createImageBitmap(file);
  const attempts = [
    { maxSide: 1800, mime: 'image/webp', q: 0.82 },
    { maxSide: 1650, mime: 'image/jpeg', q: 0.80 },
    { maxSide: 1450, mime: 'image/jpeg', q: 0.74 },
    { maxSide: 1200, mime: 'image/jpeg', q: 0.66 },
  ];
  try {
    for (const { maxSide, mime, q } of attempts) {
      const ratio = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * ratio));
      canvas.height = Math.max(1, Math.round(bmp.height * ratio));
      try {
        const ctx = canvas.getContext('2d');
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((res) => canvas.toBlob(res, mime, q));
        if (blob && blob.size <= CHUNK_SIZE) {
          const out = new Uint8Array(await blob.arrayBuffer());
          return (raw.length <= CHUNK_SIZE && raw.length < out.length) ? raw : out;
        }
      } finally {
        releaseCanvasMemory(canvas);
      }
    }
  } finally {
    bmp.close?.();
  }
  if (raw.length > 0 && raw.length <= CHUNK_SIZE) return raw;
  throw new Error(`${file.name} çok büyük ve sıkıştırılamadı.`);
}

function uint8ToBase64(u8) {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < u8.length; i += step) {
    bin += String.fromCharCode(...u8.subarray(i, i + step));
  }
  return btoa(bin);
}

async function uploadOnePdf(file, title, courseId, idx, total) {
  const rawBuf = new Uint8Array(await file.arrayBuffer());
  const thumbPromise = createPdfThumbFromBytes(rawBuf, null, true).catch(() => null);
  let uploadBuf = rawBuf;
  if (rawBuf.length <= 8 * 1024 * 1024) {
    setProgress(idx / total, `${idx + 1}/${total}: ${file.name} sıkıştırılıyor…`);
    const comp = await compressPdfBytesIfSmaller(rawBuf);
    uploadBuf = comp.bytes;
  }
  const pickedTags = getModalPickedTags('uploadTagPicker');
  // HTTP 431 önlemi: X-Note-Meta başlığına asla kapak (thumb) koyma — sadece hafif metin alanları
  const metaObj = {
    title,
    courseId,
    fileName: file.name.slice(0, 200),
    tags: pickedTags,
  };
  const metaB64 = btoa(unescape(encodeURIComponent(JSON.stringify(metaObj))));
  setProgress((idx + 0.5) / total, `${idx + 1}/${total}: ${file.name} yükleniyor…`);
  const res = await apiJsonFetch('/api/notes/pdf', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-Note-Meta': metaB64,
    },
    body: uploadBuf,
  });
  const noteId = res?.note?.id;
  const thumb = await thumbPromise;
  if (noteId) {
    if (pickedTags.length) setDocTags(`note:${noteId}`, pickedTags);
    const pdfBlob = new Blob([rawBuf], { type: 'application/pdf' });
    putBoundedPdfCache(noteId, pdfBlob);
    cacheSet('files', noteId, pdfBlob);
    if (thumb && thumb.length <= 44000) {
      state.thumbCache.set(noteId, thumb);
      cacheSet('thumbs', noteId, thumb);
      await apiJsonFetch(`/api/notes/${encodeURIComponent(noteId)}/thumb`, {
        method: 'PATCH',
        json: { thumb },
      }).catch(() => {});
    }
  }
  setProgress((idx + 1) / total, `${idx + 1}/${total}: ${file.name} tamamlandı`);
  await refreshAppData(true);
}

async function uploadImagesAsOneNote(files, title, courseId) {
  const prepared = [];
  for (let i = 0; i < files.length; i++) {
    setProgress((i / files.length) * 0.45, `Fotoğraf hazırlanıyor (${i + 1}/${files.length})…`);
    const bytes = await prepareImageBytes(files[i]);
    prepared.push(bytes);
  }
  const blobs = prepared.map((u8) => new Blob([u8], { type: detectImageMime(u8) }));
  const thumb = await createImageThumbFromBlob(blobs[0], true).catch(() => null);
  const pickedImgTags = getModalPickedTags('uploadTagPicker');
  setProgress(0.65, `Sayfalar yükleniyor (${prepared.length} sayfa)…`);
  const res = await apiJsonFetch('/api/notes/images', {
    method: 'POST',
    json: {
      title,
      courseId,
      tags: pickedImgTags,
      thumb: (thumb && thumb.length <= 44000) ? thumb : null,
      pages: prepared.map(uint8ToBase64),
    },
  });
  const noteId = res?.note?.id;
  if (noteId) {
    if (pickedImgTags.length) setDocTags(`note:${noteId}`, pickedImgTags);
    state.imagePagesCache.set(noteId, blobs);
    cacheSet('files', noteId, blobs);
    if (thumb) {
      state.thumbCache.set(noteId, thumb);
      cacheSet('thumbs', noteId, thumb);
    }
  }
  setProgress(1, 'Tamamlandı');
  await refreshAppData(true);
}

$('uploadForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!requireUploadPermission()) return;
  const courseId = $('uploadCourse').value;
  if (!courseId) return;

  // ---- Mod: Google Drive Linki ile 0 Kotalı Not Ekleme ----
  if (uploadSourceMode === 'drive') {
    const title = ($('uploadDriveTitleInput')?.value || '').trim().slice(0, 150);
    const driveUrl = ($('uploadDriveUrlInput')?.value || '').trim();
    if (!title || !driveUrl) {
      toast('Not başlığı ve Google Drive linkini girmelisin.', 4000);
      return;
    }
    $('uploadSubmit').disabled = true;
    setProgress(0.35, 'Google Drive PDF doğrulanıyor…');
    try {
      const payload = { title, courseId, driveUrl };
      if (selectedUploadDriveCoverDataUrl && selectedUploadDriveCoverDataUrl.length <= 45000) {
        payload.thumb = selectedUploadDriveCoverDataUrl;
      }
      const res = await bookApiFetch('/api/notes/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        timeoutMs: 35000,
      });
      const pickedTags = getModalPickedTags('uploadTagPicker');
      if (pickedTags.length && res.noteId) setDocTags(`note:${res.noteId}`, pickedTags);
      if (selectedUploadDriveCoverDataUrl && res.noteId) {
        state.thumbCache.set(res.noteId, selectedUploadDriveCoverDataUrl);
        cacheSet('thumbs', res.noteId, selectedUploadDriveCoverDataUrl);
      }
      resetUploadDriveCoverPicker();
      setProgress(1, 'Eklendi!');
      toast('Not Google Drive’dan eklendi!');
      state.selectedCourse = courseId;
      await refreshAppData(true);
      setTimeout(() => closeModal('uploadModal'), 450);
    } catch (err) {
      toast('Not eklenemedi: ' + (err?.message || friendlyError(err)), 5500);
      $('uploadSubmit').disabled = false;
    }
    return;
  }

  const files = pendingUploadFiles.length ? [...pendingUploadFiles] : [...$('uploadFiles').files];
  if (!files.length) return;

  const allPdf = files.every(isPdfFile);
  const allImg = files.every(isImageFile);
  if (!allPdf && !allImg) {
    toast('Lütfen yalnızca PDF veya yalnızca PNG/JPG fotoğraf dosyaları seç.', 4500);
    return;
  }

  if (allPdf) {
    for (const f of files) {
      if (f.size === 0 || Math.ceil(f.size / CHUNK_SIZE) > MAX_CHUNKS) {
        toast(`${f.name} çok büyük (en fazla 28 MB).`, 4000);
        return;
      }
    }
  } else if (files.length > MAX_CHUNKS) {
    toast(`Tek notta en fazla ${MAX_CHUNKS} fotoğraf yükleyebilirsin.`, 4500);
    return;
  }

  $('uploadSubmit').disabled = true;
  try {
    if (allPdf) {
      const titles = [...document.querySelectorAll('#uploadTitles input')].map((i, k) => i.value.trim().slice(0, 150) || titleFromFile(files[k].name));
      for (const [i, f] of files.entries()) await uploadOnePdf(f, titles[i], courseId, i, files.length);
      setProgress(1, 'Tamamlandı!');
      toast(files.length > 1 ? `${files.length} PDF not yüklendi` : 'PDF not yüklendi');
    } else {
      const title = ($('imageNoteTitle')?.value.trim() || titleFromFile(files[0].name)).slice(0, 150);
      await uploadImagesAsOneNote(files, title, courseId);
      setProgress(1, 'Tamamlandı!');
      toast(files.length > 1 ? `${files.length} fotoğraf tek not olarak yüklendi` : 'Fotoğraf not yüklendi');
    }
    state.selectedCourse = courseId;
    pendingUploadFiles = [];
    clearUploadPreviewUrls();
    renderCourses();
    renderNotes();
    setTimeout(() => closeModal('uploadModal'), 500);
  } catch (err) {
    toast('Yükleme başarısız: ' + friendlyError(err), 6000);
    $('uploadSubmit').disabled = false;
  }
});

// Sürükle-bırak (yalnızca dosya pencereye sürüklendiğinde buzlu cam katmanı görünür)
let dragDepth = 0;
function showDropOverlay() {
  const dz = $('dropZone');
  if (!dz) return;
  dz.classList.remove('hidden');
  requestAnimationFrame(() => dz.classList.add('drag-active'));
}
function hideDropOverlay() {
  dragDepth = 0;
  const dz = $('dropZone');
  if (!dz) return;
  dz.classList.remove('drag-active');
  dz.classList.add('hidden');
}
window.addEventListener('dragenter', (e) => {
  if (!canUploadNotes() || !state.courses.length || !e.dataTransfer?.types?.includes('Files')) return;
  dragDepth++;
  showDropOverlay();
});
window.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) hideDropOverlay();
});
window.addEventListener('dragover', (e) => {
  if (canUploadNotes() && state.courses.length) e.preventDefault();
});
window.addEventListener('drop', (e) => {
  if (!canUploadNotes()) return;
  e.preventDefault();
  hideDropOverlay();
  const dropped = [...(e.dataTransfer?.files || [])].filter((f) => isPdfFile(f) || isImageFile(f));
  if (dropped.length) openUpload(dropped);
});
window.addEventListener('blur', hideDropOverlay);

// ---- Giriş / Kayıt formu ----
$('tabLogin').addEventListener('click', () => setAuthMode('login'));
$('tabSignup').addEventListener('click', () => setAuthMode('signup'));
$('adminGoogleBtn').addEventListener('click', signIn);

function showAuthError(msg) {
  const e = $('authError');
  e.textContent = msg;
  e.classList.remove('hidden');
}

$('authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('authError').classList.add('hidden');
  const username = normalizeUsername($('authUsername').value);
  const password = $('authPassword').value;
  if (!USERNAME_RE.test(username)) {
    showAuthError('Kullanıcı adı 3–30 karakter olmalı; yalnızca küçük harf, rakam, nokta (.), alt çizgi (_) ve tire (-) içerebilir.');
    return;
  }
  if (password.length < 6) {
    showAuthError('Şifre en az 6 karakter olmalı.');
    return;
  }
  const email = usernameToEmail(username);
  $('authSubmit').disabled = true;
  if (authMode === 'signup') signupInProgress = true;
  try {
    if (authMode === 'signup') {
      const displayName = ($('authDisplayName').value.trim() || username).slice(0, 80);
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      ensuredProfileUids.add(cred.user.uid);
      await apiJsonFetch('/api/me/ensure', { method: 'POST', json: { username, displayName } });
      closeModal('authModal');
      toast('Kaydın alındı! Yönetici onaylayınca notları görebilirsin.', 4500);
    } else {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await apiJsonFetch('/api/me/ensure', { method: 'POST', json: { username, displayName: username } }).catch(() => {});
      closeModal('authModal');
      toast('Hoş geldin!');
    }
  } catch (err) {
    showAuthError(friendlyAuthError(err));
  } finally {
    signupInProgress = false;
    $('authSubmit').disabled = false;
  }
});

// ---- Yönetici üye onay paneli ----
async function setUserApproved(u, approved) {
  if (!(await requireAdmin())) return;
  try {
    await apiJsonFetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
      method: 'PATCH',
      json: { approved },
    });
    await refreshUsersList();
    toast(approved ? `@${u.username} onaylandı` : `@${u.username} yetkisi kaldırıldı`);
  } catch (err) {
    toast('Güncellenemedi: ' + friendlyError(err), 5000);
  }
}

async function deleteUserRecord(u, isReject = false) {
  if (!(await requireAdmin())) return;
  const msg = isReject
    ? `“@${u.username}” başvurusu reddedilip silinsin mi?`
    : `“@${u.username}” kaydı silinsin mi? (Notları görme yetkisi de kalkar)`;
  if (!confirm(msg)) return;
  try {
    await apiJsonFetch(`/api/admin/users/${encodeURIComponent(u.id)}`, { method: 'DELETE' });
    await refreshUsersList();
    toast(isReject ? 'Başvuru reddedildi' : 'Üye kaydı silindi');
  } catch (err) {
    toast('Silinemedi: ' + friendlyError(err), 5000);
  }
}

function renderUserRow(u) {
  return el('div', { class: 'user-row' },
    el('div', { class: 'user-row-info' },
      el('div', { class: 'user-row-name' },
        el('span', {}, u.displayName || u.username),
        el('span', { class: `pill ${u.approved ? 'approved' : 'pending'}` }, u.approved ? 'Yetkili' : 'Onay bekliyor')),
      el('div', { class: 'user-row-meta' }, `@${u.username}${u.createdAt ? ' · ' + fmtDate(u.createdAt) : ''}`)),
    el('div', { class: 'user-row-actions' },
      u.approved
        ? el('button', { class: 'btn small ghost', type: 'button', onclick: () => setUserApproved(u, false) },
          svgIcon('ban', 'icon icon-sm'), el('span', {}, 'Yetkiyi Kaldır'))
        : el('button', { class: 'btn small primary', type: 'button', onclick: () => setUserApproved(u, true) },
          svgIcon('check', 'icon icon-sm'), el('span', {}, 'Onayla')),
      u.approved
        ? el('button', { class: 'btn small ghost danger', type: 'button', title: 'Kaydı sil', 'aria-label': 'Kaydı sil', onclick: () => deleteUserRecord(u, false) },
          svgIcon('trash', 'icon icon-sm'))
        : el('button', { class: 'btn small ghost danger', type: 'button', onclick: () => deleteUserRecord(u, true) },
          svgIcon('x', 'icon icon-sm'), el('span', {}, 'Reddet'))));
}

function renderUsersPanel() {
  const list = $('usersList');
  if (!list) return;
  list.innerHTML = '';
  if (!state.users.length) {
    list.append(el('div', { class: 'muted pad small', style: 'text-align:center' }, 'Henüz kayıt olan üye yok.'));
    return;
  }
  const pending = state.users.filter((u) => !u.approved);
  const approved = state.users.filter((u) => u.approved);
  if (pending.length) {
    list.append(el('div', { class: 'users-section-title' }, `Onay Bekleyenler (${pending.length})`));
    for (const u of pending) list.append(renderUserRow(u));
  }
  if (approved.length) {
    list.append(el('div', { class: 'users-section-title' }, `Yetkili Üyeler (${approved.length})`));
    for (const u of approved) list.append(renderUserRow(u));
  }
}

$('usersBtn').addEventListener('click', async () => {
  if (!(await requireAdmin())) return;
  renderUsersPanel();
  openModal('usersModal');
  refreshUsersList();
});

// ---- Mobil çekmece ----
function openSidebar() {
  $('sidebar').classList.add('open');
  $('sidebarBackdrop').classList.add('open');
  $('menuBtn').setAttribute('aria-expanded', 'true');
  if (typeof setMobileNavActive === 'function') setMobileNavActive('courses');
}
function closeSidebar() {
  $('sidebar').classList.remove('open');
  $('sidebarBackdrop').classList.remove('open');
  $('menuBtn').setAttribute('aria-expanded', 'false');
  if (typeof syncMobileNavFromScroll === 'function') syncMobileNavFromScroll();
}
$('menuBtn').addEventListener('click', openSidebar);
$('sidebarCloseBtn').addEventListener('click', closeSidebar);
$('sidebarBackdrop').addEventListener('click', closeSidebar);

// ---- Kitaplar Bölümü ----
let unsubBooks = null;
let editingBookId = null;

function detachBooksListener() {
  unsubBooks?.();
  unsubBooks = null;
  state.booksLoaded = false;
}

function attachBooksListener() {
  // Kitaplar /api/data üzerinden dersler ve notlarla birlikte senkronize edilir.
  unsubBooks = () => {};
}

const bookThumbObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const cover = entry.target;
    bookThumbObserver.unobserve(cover);
    const bookId = cover.dataset.bookId;
    const book = state.books.find((b) => b.id === bookId);
    if (book) loadBookCover(book, cover);
  }
}, { rootMargin: '200px' });

function mountBookCover(cover, dataUrl) {
  if (!cover) return;
  const adminActions = cover.querySelector('.book-admin-actions');
  const newBadge = cover.querySelector('.new-badge');
  const driveBadge = cover.querySelector('.book-drive-badge');
  const img = document.createElement('img');
  img.src = dataUrl;
  img.alt = '';
  img.decoding = 'async';
  cover.innerHTML = '';
  cover.append(img);
  if (newBadge) cover.append(newBadge);
  if (driveBadge) cover.append(driveBadge);
  if (adminActions) cover.append(adminActions);
}

async function loadBookCover(book, cover) {
  const thumbKey = `book:${book.id}`;
  if (book.thumb) {
    state.thumbCache.set(thumbKey, book.thumb);
    mountBookCover(cover, book.thumb);
    return;
  }
  if (state.thumbCache.has(thumbKey)) {
    mountBookCover(cover, state.thumbCache.get(thumbKey));
    return;
  }
  const cached = await cacheGet('thumbs', thumbKey);
  if (cached) {
    state.thumbCache.set(thumbKey, cached);
    mountBookCover(cover, cached);
  }
  // Not: Kapak için tüm kitabı ağdan/Firestore'dan gizlice indirmiyoruz (kota koruması!).
  // Kitap ilk kez açıldığında kapağı otomatik yerel önbelleğe kaydedilir.
}

function updateShelfArrows() {
  const shelf = $('booksShelf');
  const prev = $('booksPrev');
  const next = $('booksNext');
  if (!shelf || !prev || !next) return;
  const overflow = shelf.scrollWidth > shelf.clientWidth + 8;
  prev.classList.toggle('hidden', !overflow || shelf.scrollLeft <= 4);
  next.classList.toggle('hidden', !overflow || shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 4);
}

function openBookInViewer(book, cardEl, isTouch) {
  const open = () => openViewer({ ...book, kind: 'pdf', _chunkCol: 'bookChunks' });
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (isTouch && cardEl && !reducedMotion) {
    cardEl.classList.add('book-lift');
    setTimeout(() => {
      cardEl.classList.remove('book-lift');
      open();
    }, 220);
  } else {
    open();
  }
}

function renderBooks() {
  bookThumbObserver.disconnect();
  renderContinueReading();
  if (typeof renderRecordings === 'function') renderRecordings();
  const sec = $('booksSection');
  const shelf = $('booksShelf');
  const countPill = $('booksCount');
  const addBtn = $('addBookBtn');
  if (!sec || !shelf) return;

  // Giriş yapmamış veya onaysız ziyaretçi kitapları hiç görmez
  if (!canReadNotes()) {
    sec.classList.add('hidden');
    shelf.innerHTML = '';
    return;
  }

  sec.classList.remove('hidden');
  addBtn.classList.toggle('hidden', !canUploadBooks());
  shelf.innerHTML = '';

  const selectedCourse = courseById(state.selectedCourse);
  const heading = $('booksHeading');
  if (heading) heading.textContent = selectedCourse ? `${selectedCourse.name} Kitapları` : 'Kitaplar';

  if (!state.booksLoaded) {
    countPill.classList.add('hidden');
    for (let i = 0; i < 4; i++) {
      shelf.append(el('div', { class: 'book-card-wrap', style: `--i:${i}` },
        el('div', { class: 'skel', style: 'width:100%;aspect-ratio:3/4.15;border-radius:10px' })));
    }
    updateShelfArrows();
    return;
  }

  const visibleBooks = selectedCourse
    ? state.books.filter((b) => b.courseId === selectedCourse.id)
    : state.books;

  countPill.textContent = `${visibleBooks.length} kitap`;
  countPill.classList.remove('hidden');

  if (!visibleBooks.length) {
    shelf.append(el('div', { class: 'books-empty' },
      selectedCourse ? `${selectedCourse.name} dersine henüz kitap eklenmedi` : 'Henüz kitap eklenmedi'));
    updateShelfArrows();
    return;
  }

  const isCoarse = window.matchMedia && window.matchMedia('(hover: none)').matches;

  visibleBooks.forEach((b, idx) => {
    const c = courseById(b.courseId);
    const color = c?.color || '#3B5BDB';
    const courseName = c?.name || 'Genel';
    const thumbKey = `book:${b.id}`;

    const adminActions = canManageBook(b)
      ? el('div', { class: 'book-admin-actions' },
        el('button', {
          class: 'book-admin-btn', type: 'button', title: 'Kitabı yeniden adlandır', 'aria-label': `${b.title} yeniden adlandır`,
          onclick: (e) => { e.stopPropagation(); openRenameBookModal(b); },
        }, svgIcon('pencil', 'icon icon-sm')),
        el('button', {
          class: 'book-admin-btn danger', type: 'button', title: 'Kitabı sil', 'aria-label': `${b.title} sil`,
          onclick: (e) => { e.stopPropagation(); deleteBook(b); },
        }, svgIcon('trash', 'icon icon-sm')))
      : null;

    const cover = el('div', { class: 'book-cover', 'data-book-id': b.id },
      el('div', { class: 'book-cover-fallback', 'aria-hidden': 'true' },
        el('span', { class: 'book-cover-course' }, courseName),
        el('span', { class: 'book-cover-title' }, b.title),
        el('span', { class: 'book-cover-pdf' }, b.source === 'drive' ? 'Drive PDF' : 'PDF')),
      isNewItem(b) ? el('span', { class: 'new-badge', title: 'Son 3 günde eklendi' }, 'Yeni') : null,
      b.source === 'drive' ? el('span', { class: 'book-drive-badge', title: 'Google Drive üzerinden açılır (0 kota)' }, 'Drive') : null,
      adminActions);

    const hasThumb = Boolean(b.thumb || state.thumbCache.has(thumbKey));
    if (b.thumb) {
      state.thumbCache.set(thumbKey, b.thumb);
      mountBookCover(cover, b.thumb);
    } else if (state.thumbCache.has(thumbKey)) {
      mountBookCover(cover, state.thumbCache.get(thumbKey));
    }

    let lastPointerType = '';
    const bookKey = `book:${b.id}`;
    const bSt = getStudyStatus(bookKey);
    const bookStudyBtn = el('button', {
      type: 'button',
      class: `book-study-dot${bSt ? ` ${bSt}` : ''}`,
      title: 'Kitap çalışma durumunu değiştir (Çalıştım / Tekrar Et)',
      'aria-label': `${b.title} çalışma durumu`,
      onpointerdown: (e) => { e.stopPropagation(); },
      onclick: (e) => {
        e.stopPropagation();
        cycleStudyStatus(bookKey, bookStudyBtn);
      },
    }, bSt === 'done' ? '✓' : (bSt === 'review' ? '↻' : '○'));

    const card = el('article', {
      class: 'book-card',
      style: `--course-color:${color}`,
      tabindex: '0',
      role: 'button',
      'aria-label': `${b.title} — ${courseName} kitabını aç`,
      onpointerdown: (e) => { lastPointerType = e.pointerType || ''; },
      onclick: (e) => {
        if (e.target.closest('.book-study-dot, .book-admin-btn')) return;
        openBookInViewer(b, card, lastPointerType === 'touch' || isCoarse);
      },
      onkeydown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openBookInViewer(b, card, false);
        }
      },
    },
    cover,
    el('div', { class: 'book-info' },
      el('div', { class: 'book-study-row' },
        el('span', { class: 'book-course-label' }, courseName),
        bookStudyBtn),
      el('h3', { class: 'book-title' }, b.title),
      b.uploaderName ? el('span', { class: 'book-uploader', title: `Yükleyen: ${b.uploaderName}` }, b.uploaderName) : null));

    const wrap = el('div', { class: 'book-card-wrap', style: `--i:${Math.min(idx, 12)}` }, card);
    shelf.append(wrap);
    if (!hasThumb) bookThumbObserver.observe(cover);
  });

  requestAnimationFrame(updateShelfArrows);
}

$('booksShelf')?.addEventListener('scroll', updateShelfArrows, { passive: true });
window.addEventListener('resize', updateShelfArrows);
$('booksPrev')?.addEventListener('click', () => {
  const s = $('booksShelf');
  s.scrollBy({ left: -Math.max(260, s.clientWidth * 0.7), behavior: 'smooth' });
});
$('booksNext')?.addEventListener('click', () => {
  const s = $('booksShelf');
  s.scrollBy({ left: Math.max(260, s.clientWidth * 0.7), behavior: 'smooth' });
});

// ---- Yönetici: Kitap Ekle / Yeniden Adlandır / Sil ----
function fillBookCourseSelect() {
  const sel = $('bookCourse');
  sel.innerHTML = '';
  for (const c of state.courses) sel.append(el('option', { value: c.id }, c.name));
  if (courseById(state.selectedCourse)) sel.value = state.selectedCourse;
}

let isBookUploading = false;
let activeBookAbort = null;
let pendingBookUpload = null; // { fingerprint, bookId, chunkSize, chunkCount, thumb }

function cleanupBookUploadOnServer(bookId, chunkCount = 0) {
  if (!bookId || !auth.currentUser) return;
  const qs = chunkCount > 0 ? `?chunkCount=${encodeURIComponent(chunkCount)}` : '';
  auth.currentUser.getIdToken().then((token) => {
    fetch(`/api/books/${encodeURIComponent(bookId)}${qs}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
      keepalive: true,
    }).catch(() => {});
  }).catch(() => {});
}

function handleBookModalClose() {
  if (activeBookAbort) {
    activeBookAbort.abort();
    activeBookAbort = null;
  }
  if (pendingBookUpload) {
    const { bookId: orphanId, chunkCount } = pendingBookUpload;
    pendingBookUpload = null;
    cleanupBookUploadOnServer(orphanId, chunkCount);
  }
}

let bookSourceMode = 'drive'; // 'drive' | 'file'

function setBookSourceMode(mode) {
  bookSourceMode = mode === 'file' ? 'file' : 'drive';
  const isDrive = bookSourceMode === 'drive';
  $('bookModeDriveBtn')?.classList.toggle('active', isDrive);
  $('bookModeDriveBtn')?.setAttribute('aria-selected', String(isDrive));
  $('bookModeFileBtn')?.classList.toggle('active', !isDrive);
  $('bookModeFileBtn')?.setAttribute('aria-selected', String(!isDrive));
  $('bookDriveFields')?.classList.toggle('hidden', !isDrive);
  $('bookFileFields')?.classList.toggle('hidden', isDrive);
  const driveInput = $('bookDriveUrlInput');
  const fileInput = $('bookFileInput');
  if (driveInput) driveInput.required = isDrive;
  if (fileInput) fileInput.required = !isDrive;
  $('bookError')?.classList.add('hidden');
  if (!isBookUploading && $('bookSubmit')) {
    $('bookSubmit').textContent = isDrive ? 'Drive’dan Ekle' : 'Kitabı Ekle';
  }
}

$('bookModeDriveBtn')?.addEventListener('click', () => {
  if (!isBookUploading) setBookSourceMode('drive');
});
$('bookModeFileBtn')?.addEventListener('click', () => {
  if (!isBookUploading) setBookSourceMode('file');
});

let selectedDriveCoverDataUrl = null;

async function createCoverThumbFromImageFile(file) {
  if (!file || !isImageFile(file)) {
    throw new Error('Lütfen geçerli bir PNG, JPG veya WebP görseli seç.');
  }
  const bmp = await createImageBitmap(file);
  try {
    const renderVariant = (maxW, mime, q) => {
      const ratio = Math.min(1, maxW / Math.max(1, bmp.width));
      const w = Math.max(1, Math.round(bmp.width * ratio));
      const h = Math.max(1, Math.round(bmp.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      try {
        const ctx = canvas.getContext('2d');
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(bmp, 0, 0, w, h);
        return typeof q === 'number' ? canvas.toDataURL(mime, q) : canvas.toDataURL(mime);
      } finally {
        releaseCanvasMemory(canvas);
      }
    };

    // Küçük PNG'leri önce kayıpsız PNG olarak dene; sığmazsa yüksek kaliteli WebP / JPEG'e düşür
    const pngSmall = renderVariant(360, 'image/png');
    if (pngSmall && pngSmall.length <= 44000) return pngSmall;

    for (const [w, mime, q] of [
      [480, 'image/webp', 0.84],
      [480, 'image/jpeg', 0.84],
      [400, 'image/jpeg', 0.78],
      [340, 'image/jpeg', 0.72],
      [260, 'image/jpeg', 0.64],
    ]) {
      const url = renderVariant(w, mime, q);
      if (url && /^data:image\/(jpeg|webp|png);base64,/.test(url) && url.length <= 44000) {
        return url;
      }
    }
    return renderVariant(220, 'image/jpeg', 0.55);
  } finally {
    bmp.close?.();
  }
}

function resetDriveCoverPicker() {
  selectedDriveCoverDataUrl = null;
  if ($('bookCoverInput')) $('bookCoverInput').value = '';
  $('bookCoverPreviewWrap')?.classList.add('hidden');
  if ($('bookCoverPreviewImg')) $('bookCoverPreviewImg').removeAttribute('src');
}

$('bookCoverInput')?.addEventListener('change', async () => {
  const f = $('bookCoverInput').files?.[0];
  $('bookError')?.classList.add('hidden');
  if (!f) {
    resetDriveCoverPicker();
    return;
  }
  try {
    const dataUrl = await createCoverThumbFromImageFile(f);
    selectedDriveCoverDataUrl = dataUrl;
    if ($('bookCoverPreviewImg')) $('bookCoverPreviewImg').src = dataUrl;
    if ($('bookCoverPreviewInfo')) {
      const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
      $('bookCoverPreviewInfo').textContent = `${f.name} · ~${kb} KB`;
    }
    $('bookCoverPreviewWrap')?.classList.remove('hidden');
  } catch (err) {
    resetDriveCoverPicker();
    showBookError(err?.message || 'Kapak fotoğrafı okunamadı.');
  }
});

$('bookCoverClearBtn')?.addEventListener('click', resetDriveCoverPicker);

$('addBookBtn')?.addEventListener('click', () => {
  if (!canUploadBooks()) {
    toast('Kitap eklemek için onaylı üye olmalısın.', 4000);
    return;
  }
  if (!state.courses.length) {
    toast(state.isAdmin ? 'Önce bir ders ekle (“+ Ders”).' : 'Henüz hiç ders eklenmemiş.', 4000);
    return;
  }
  handleBookModalClose();
  fillBookCourseSelect();
  $('bookForm').reset();
  fillBookCourseSelect();
  resetDriveCoverPicker();
  setBookSourceMode('drive');
  resetModalTagPicker('bookTagPicker');
  $('bookProgress').classList.add('hidden');
  $('bookError')?.classList.add('hidden');
  $('bookSubmit').disabled = false;
  openModal('bookModal');
  setTimeout(() => $('bookTitleInput').focus(), 40);
});

$('bookFileInput')?.addEventListener('change', () => {
  const f = $('bookFileInput').files?.[0];
  if (pendingBookUpload) {
    cleanupBookUploadOnServer(pendingBookUpload.bookId, pendingBookUpload.chunkCount);
    pendingBookUpload = null;
  }
  $('bookError')?.classList.add('hidden');
  $('bookSubmit').textContent = 'Kitabı Ekle';
  if (f && !$('bookTitleInput').value.trim()) {
    $('bookTitleInput').value = titleFromFile(f.name);
  }
});

function setBookProgress(frac, text) {
  const p = $('bookProgress');
  p.classList.remove('hidden');
  p.querySelector('.progress-bar').style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`;
  p.querySelector('.progress-text').textContent = text;
}

async function createPdfThumbFromFile(file, timeoutMs = 6000) {
  const objUrl = URL.createObjectURL(file);
  let docPdf = null;
  try {
    const task = (async () => {
      const lib = await loadPdfJs();
      docPdf = await lib.getDocument({ url: objUrl, disableAutoFetch: true, disableStream: true }).promise;
      const page = await docPdf.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const renderAt = async (targetW, q) => {
        const scale = Math.min(targetW / base.width, 2.0);
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        try {
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          return canvas.toDataURL('image/jpeg', q);
        } finally {
          releaseCanvasMemory(canvas);
        }
      };
      try {
        for (const [w, q] of [[480, 0.78], [380, 0.72], [300, 0.65]]) {
          const url = await renderAt(w, q);
          if (url.length <= 44000) return url;
        }
        return await renderAt(240, 0.55);
      } finally {
        page.cleanup?.();
      }
    })();
    const timer = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs));
    return await Promise.race([task, timer]);
  } catch {
    return null;
  } finally {
    docPdf?.destroy?.();
    URL.revokeObjectURL(objUrl);
  }
}

function showBookError(msg) {
  const elErr = $('bookError');
  if (!elErr) return;
  elErr.textContent = msg;
  elErr.classList.remove('hidden');
}

function sleepMs(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error('İptal edildi'), { name: 'AbortError' }));
      return;
    }
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(Object.assign(new Error('İptal edildi'), { name: 'AbortError' }));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function bookApiFetch(url, { method = 'GET', headers = {}, body = undefined, timeoutMs = 45000, signal = null } = {}) {
  const attempt = async (forceRefresh) => {
    const token = await auth.currentUser.getIdToken(forceRefresh);
    const reqCtrl = new AbortController();
    let timedOut = false;
    const onParentAbort = () => reqCtrl.abort();
    if (signal) {
      if (signal.aborted) reqCtrl.abort();
      else signal.addEventListener('abort', onParentAbort, { once: true });
    }
    const timer = setTimeout(() => {
      timedOut = true;
      reqCtrl.abort();
    }, timeoutMs);

    try {
      const resp = await fetch(url, {
        method,
        headers: { ...headers, Authorization: `Bearer ${token}` },
        body,
        signal: reqCtrl.signal,
      });
      const data = await resp.json().catch(() => ({}));
      return { resp, data };
    } catch (err) {
      if (timedOut) {
        const te = new Error(`Sunucu isteği zaman aşımına uğradı (${Math.round(timeoutMs / 1000)} sn).`);
        te.retryable = true;
        throw te;
      }
      if (signal?.aborted || err?.name === 'AbortError') {
        const ae = new Error('Yükleme iptal edildi.');
        ae.name = 'AbortError';
        throw ae;
      }
      const ne = new Error('Ağ bağlantısı kesildi.');
      ne.retryable = true;
      throw ne;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onParentAbort);
    }
  };

  let { resp, data } = await attempt(false);
  if (resp.status === 401 && !signal?.aborted) {
    ({ resp, data } = await attempt(true));
  }
  if (!resp.ok) {
    const err = new Error(data?.error || `Sunucu hatası (${resp.status})`);
    err.status = resp.status;
    err.code = data?.code || '';
    err.missingIndices = data?.missingIndices;
    err.retryable = resp.status >= 500 && resp.status !== 507 && err.code !== 'RESOURCE_EXHAUSTED';
    if (resp.status === 429) err.retryable = true;
    throw err;
  }
  return data;
}

$('bookForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (isBookUploading) return;
  $('bookError')?.classList.add('hidden');
  if (!canUploadBooks()) {
    showBookError('Kitap eklemek için onaylı üye olmalısın.');
    return;
  }
  const courseId = $('bookCourse').value;

  // ---- Mod 1: Google Drive Linki ile 0 Kotalı Kitap Ekleme ----
  if (bookSourceMode === 'drive') {
    const title = $('bookTitleInput').value.trim().slice(0, 150);
    const driveUrl = ($('bookDriveUrlInput')?.value || '').trim();
    if (!courseId || !title) {
      showBookError('Ders ve kitap adını girmelisin.');
      return;
    }
    if (!driveUrl) {
      showBookError('Google Drive paylaşım linkini yapıştır.');
      return;
    }
    isBookUploading = true;
    const uploadCtrl = new AbortController();
    activeBookAbort = uploadCtrl;
    $('bookSubmit').disabled = true;
    setBookProgress(0.35, 'Google Drive PDF doğrulanıyor…');
    try {
      const drivePayload = { title, courseId, driveUrl };
      if (selectedDriveCoverDataUrl && selectedDriveCoverDataUrl.length <= 45000) {
        drivePayload.thumb = selectedDriveCoverDataUrl;
      }
      const res = await bookApiFetch('/api/books/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(drivePayload),
        timeoutMs: 35000,
        signal: uploadCtrl.signal,
      });
      const pickedBookTags = getModalPickedTags('bookTagPicker');
      if (pickedBookTags.length && res.bookId) setDocTags(`book:${res.bookId}`, pickedBookTags);
      if (selectedDriveCoverDataUrl && res.bookId) {
        state.thumbCache.set(`book:${res.bookId}`, selectedDriveCoverDataUrl);
        cacheSet('thumbs', `book:${res.bookId}`, selectedDriveCoverDataUrl);
      }
      resetDriveCoverPicker();
      setBookProgress(1, 'Eklendi!');
      toast('Kitap Google Drive’dan eklendi!');
      await refreshAppData(true);
      activeBookAbort = null;
      isBookUploading = false;
      setTimeout(() => closeModal('bookModal'), 450);
    } catch (err) {
      activeBookAbort = null;
      isBookUploading = false;
      if (err?.name !== 'AbortError') {
        const msg = err?.message || friendlyError(err);
        showBookError(msg);
        toast('Kitap eklenemedi: ' + msg, 5500);
      }
      $('bookSubmit').disabled = false;
      $('bookSubmit').textContent = 'Drive’dan Ekle';
    } finally {
      if (activeBookAbort === uploadCtrl) activeBookAbort = null;
      isBookUploading = false;
    }
    return;
  }

  // ---- Mod 2: Cihazdan PDF Yükleme (otomatik gzip sıkıştırma + devam ettirilebilir parça yükleme) ----
  const file = $('bookFileInput').files?.[0];
  const title = ($('bookTitleInput').value.trim() || (file ? titleFromFile(file.name) : '')).slice(0, 150);
  if (!courseId || !file || !title) return;
  if (!isPdfFile(file)) {
    showBookError('Yalnızca PDF dosyası yükleyebilirsin.');
    return;
  }
  if (file.size === 0 || file.size > 157286400) {
    showBookError('Dosya en fazla 150 MB olabilir.');
    return;
  }

  const safeFileName = /\.pdf$/i.test(file.name) ? file.name.slice(0, 200) : `${file.name.slice(0, 196)}.pdf`;
  const fingerprint = `${courseId}|${safeFileName}|${file.size}|${file.lastModified}`;

  isBookUploading = true;
  const uploadCtrl = new AbortController();
  activeBookAbort = uploadCtrl;
  $('bookSubmit').disabled = true;

  try {
    let bookId;
    let chunkSize;
    let chunkCount;
    let uploadedSet = new Set();
    let thumb = null;
    let uploadBlob = file;

    // Aynı dosya yarıda kaldıysa sunucudan durumunu sorup kaldığı yerden devam et
    if (pendingBookUpload && pendingBookUpload.fingerprint === fingerprint) {
      uploadBlob = pendingBookUpload.uploadBlob || file;
      setBookProgress(0.02, 'Yükleme durumu kontrol ediliyor…');
      const st = await bookApiFetch(`/api/books/${encodeURIComponent(pendingBookUpload.bookId)}/status?chunkCount=${encodeURIComponent(pendingBookUpload.chunkCount)}`, {
        timeoutMs: 25000,
        signal: uploadCtrl.signal,
      });
      if (st.finalized) {
        pendingBookUpload = null;
        setBookProgress(1, 'Tamamlandı!');
        toast('Kitap eklendi');
        setTimeout(() => closeModal('bookModal'), 400);
        return;
      }
      bookId = pendingBookUpload.bookId;
      chunkSize = pendingBookUpload.chunkSize;
      chunkCount = pendingBookUpload.chunkCount;
      thumb = pendingBookUpload.thumb || null;
      uploadedSet = new Set(st.uploadedIndices || []);
    } else {
      if (pendingBookUpload) {
        cleanupBookUploadOnServer(pendingBookUpload.bookId, pendingBookUpload.chunkCount);
        pendingBookUpload = null;
      }
      // 55 MB ve altı PDF'leri yüklemeden önce tarayıcıda gzip ile sıkıştır (kota tasarrufu!)
      if (file.size <= 55 * 1024 * 1024 && typeof CompressionStream === 'function') {
        setBookProgress(0.01, 'PDF sıkıştırılıyor (kota tasarrufu)…');
        const rawBytes = new Uint8Array(await file.arrayBuffer());
        const { bytes: packed, compressed } = await compressPdfBytesIfSmaller(rawBytes);
        if (compressed) {
          uploadBlob = new Blob([packed], { type: 'application/octet-stream' });
        }
      }
      setBookProgress(0.02, 'Yükleme başlatılıyor…');
      const initRes = await bookApiFetch('/api/books/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, courseId, fileName: safeFileName, sizeBytes: uploadBlob.size }),
        timeoutMs: 25000,
        signal: uploadCtrl.signal,
      });
      bookId = initRes.bookId;
      chunkSize = initRes.chunkSize;
      chunkCount = initRes.chunkCount;
      pendingBookUpload = { fingerprint, bookId, chunkSize, chunkCount, thumb: null, uploadBlob };
    }

    const totalMb = (uploadBlob.size / (1024 * 1024)).toFixed(1);

    if (!thumb && file.size <= 25 * 1024 * 1024) {
      setBookProgress(0.02, 'Kapak hazırlanıyor…');
      thumb = await createPdfThumbFromFile(file, 4000);
      if (pendingBookUpload && pendingBookUpload.bookId === bookId) {
        pendingBookUpload.thumb = thumb;
      }
    }

    let completedCount = uploadedSet.size;
    let uploadedBytes = 0;
    for (const idx of uploadedSet) {
      const s = idx * chunkSize;
      uploadedBytes += Math.max(0, Math.min(uploadBlob.size, s + chunkSize) - s);
    }

    const updateChunkProgress = (extraNote = '') => {
      const frac = Math.max(0.03, Math.min(0.96, completedCount / chunkCount));
      const pct = Math.round((completedCount / chunkCount) * 100);
      const doneMb = (uploadedBytes / (1024 * 1024)).toFixed(1);
      const suffix = extraNote ? ` (${extraNote})` : '';
      setBookProgress(frac, `Kitap yükleniyor: ${completedCount}/${chunkCount} (%${pct}) — ${doneMb}/${totalMb} MB${suffix}`);
    };

    const uploadSingleChunk = async (idx) => {
      const start = idx * chunkSize;
      const end = Math.min(uploadBlob.size, start + chunkSize);
      const sliceBlob = uploadBlob.slice(start, end);
      const maxAttempts = 5;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (uploadCtrl.signal.aborted) {
          throw Object.assign(new Error('Yükleme iptal edildi.'), { name: 'AbortError' });
        }
        try {
          await bookApiFetch(`/api/books/${encodeURIComponent(bookId)}/chunks/${idx}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: sliceBlob,
            timeoutMs: 45000,
            signal: uploadCtrl.signal,
          });
          if (!uploadedSet.has(idx)) {
            uploadedSet.add(idx);
            completedCount++;
            uploadedBytes += (end - start);
          }
          updateChunkProgress();
          return;
        } catch (err) {
          if (err?.name === 'AbortError' || !err?.retryable || attempt === maxAttempts) {
            throw err;
          }
          const delay = Math.min(10000, 1000 * (2 ** (attempt - 1)));
          updateChunkProgress(`parça ${idx + 1} tekrar deneniyor…`);
          await sleepMs(delay, uploadCtrl.signal);
        }
      }
    };

    const uploadIndices = async (indices) => {
      if (!indices.length) return;
      updateChunkProgress();
      // İlk parça (0) önce gönderilir; PDF başlığı geçersizse boşa bant genişliği harcanmaz
      const rest = [...indices];
      const zeroPos = rest.indexOf(0);
      if (zeroPos !== -1) {
        rest.splice(zeroPos, 1);
        await uploadSingleChunk(0);
      }
      if (!rest.length) return;

      const CONCURRENCY = 3;
      let cursor = 0;
      let firstErr = null;
      const worker = async () => {
        while (cursor < rest.length && !firstErr && !uploadCtrl.signal.aborted) {
          const idx = rest[cursor++];
          try {
            await uploadSingleChunk(idx);
          } catch (err) {
            if (!firstErr) firstErr = err;
            return;
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, rest.length) }, () => worker()));
      if (firstErr) throw firstErr;
    };

    const remaining = [];
    for (let i = 0; i < chunkCount; i++) {
      if (!uploadedSet.has(i)) remaining.push(i);
    }
    await uploadIndices(remaining);

    const finalizePayload = {
      title,
      courseId,
      fileName: safeFileName,
      sizeBytes: uploadBlob.size,
      chunkCount,
    };
    if (thumb && thumb.length <= 44000) finalizePayload.thumb = thumb;

    setBookProgress(0.98, 'Kitap kaydediliyor…');
    try {
      await bookApiFetch(`/api/books/${encodeURIComponent(bookId)}/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(finalizePayload),
        timeoutMs: 30000,
        signal: uploadCtrl.signal,
      });
    } catch (finErr) {
      if (finErr?.status === 409 && Array.isArray(finErr.missingIndices) && finErr.missingIndices.length) {
        await uploadIndices(finErr.missingIndices);
        setBookProgress(0.98, 'Kitap kaydediliyor…');
        await bookApiFetch(`/api/books/${encodeURIComponent(bookId)}/finalize`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(finalizePayload),
          timeoutMs: 30000,
          signal: uploadCtrl.signal,
        });
      } else {
        throw finErr;
      }
    }

    pendingBookUpload = null;
    const pickedBookTags = getModalPickedTags('bookTagPicker');
    if (pickedBookTags.length) setDocTags(`book:${bookId}`, pickedBookTags);
    putBoundedPdfCache(`bookChunks:${bookId}`, file);
    if (file.size <= 50 * 1024 * 1024) {
      cacheSet('files', `bookChunks:${bookId}`, file);
    }
    if (thumb) {
      state.thumbCache.set(`book:${bookId}`, thumb);
      cacheSet('thumbs', `book:${bookId}`, thumb);
    }

    setBookProgress(1, 'Tamamlandı!');
    toast('Kitap eklendi');
    await refreshAppData(true);
    activeBookAbort = null;
    isBookUploading = false;
    setTimeout(() => closeModal('bookModal'), 450);
  } catch (err) {
    activeBookAbort = null;
    isBookUploading = false;
    if (err?.name === 'AbortError') {
      toast('Kitap yükleme iptal edildi.');
      $('bookSubmit').disabled = false;
      $('bookSubmit').textContent = 'Kitabı Ekle';
      return;
    }
    const isFatal = err?.status === 400 || err?.status === 403 || err?.status === 507 || err?.code === 'RESOURCE_EXHAUSTED';
    if (isFatal && pendingBookUpload) {
      cleanupBookUploadOnServer(pendingBookUpload.bookId, pendingBookUpload.chunkCount);
      pendingBookUpload = null;
    }
    const baseMsg = err?.message || friendlyError(err);
    const fullMsg = (!isFatal && pendingBookUpload)
      ? `Kitap yüklenemedi: ${baseMsg} Tekrar basarsan kaldığı yerden devam eder.`
      : `Kitap yüklenemedi: ${baseMsg}`;
    showBookError(fullMsg);
    toast(fullMsg, 6000);
    $('bookSubmit').disabled = false;
    $('bookSubmit').textContent = (!isFatal && pendingBookUpload) ? 'Kaldığı Yerden Devam Et' : 'Kitabı Ekle';
  } finally {
    if (activeBookAbort === uploadCtrl) activeBookAbort = null;
    isBookUploading = false;
  }
});

let editBookCoverAction = 'keep'; // 'keep' | 'set' | 'remove'
let editBookCoverDataUrl = null;

function openRenameBookModal(book) {
  if (!canManageBook(book)) return;
  editingBookId = book.id;
  editBookCoverAction = 'keep';
  editBookCoverDataUrl = null;
  $('bookRenameInput').value = book.title;
  if ($('bookEditCoverInput')) $('bookEditCoverInput').value = '';
  const existingThumb = book.thumb || state.thumbCache.get(`book:${book.id}`) || '';
  if (existingThumb) {
    if ($('bookEditCoverPreviewImg')) $('bookEditCoverPreviewImg').src = existingThumb;
    if ($('bookEditCoverPreviewInfo')) $('bookEditCoverPreviewInfo').textContent = 'Mevcut kapak fotoğrafı';
    $('bookEditCoverPreviewWrap')?.classList.remove('hidden');
  } else {
    $('bookEditCoverPreviewWrap')?.classList.add('hidden');
    if ($('bookEditCoverPreviewImg')) $('bookEditCoverPreviewImg').removeAttribute('src');
  }
  openModal('bookRenameModal');
  setTimeout(() => $('bookRenameInput').focus(), 40);
}

$('bookEditCoverInput')?.addEventListener('change', async () => {
  const f = $('bookEditCoverInput').files?.[0];
  if (!f) return;
  try {
    const dataUrl = await createCoverThumbFromImageFile(f);
    editBookCoverAction = 'set';
    editBookCoverDataUrl = dataUrl;
    if ($('bookEditCoverPreviewImg')) $('bookEditCoverPreviewImg').src = dataUrl;
    if ($('bookEditCoverPreviewInfo')) {
      const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
      $('bookEditCoverPreviewInfo').textContent = `${f.name} · ~${kb} KB`;
    }
    $('bookEditCoverPreviewWrap')?.classList.remove('hidden');
  } catch (err) {
    if ($('bookEditCoverInput')) $('bookEditCoverInput').value = '';
    toast(err?.message || 'Kapak fotoğrafı okunamadı.', 4000);
  }
});

$('bookEditCoverClearBtn')?.addEventListener('click', () => {
  editBookCoverAction = 'remove';
  editBookCoverDataUrl = null;
  if ($('bookEditCoverInput')) $('bookEditCoverInput').value = '';
  $('bookEditCoverPreviewWrap')?.classList.add('hidden');
  if ($('bookEditCoverPreviewImg')) $('bookEditCoverPreviewImg').removeAttribute('src');
});

$('bookRenameForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const targetBook = state.books.find((b) => b.id === editingBookId);
  if (!editingBookId || !targetBook || !canManageBook(targetBook)) return;
  const title = $('bookRenameInput').value.trim().slice(0, 150);
  if (!title) return;
  const submitBtn = $('bookRenameSubmit');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const payload = { title };
    if (editBookCoverAction === 'set' && editBookCoverDataUrl) {
      payload.thumb = editBookCoverDataUrl;
    } else if (editBookCoverAction === 'remove') {
      payload.thumb = null;
    }
    const id = editingBookId;
    await bookApiFetch(`/api/books/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      timeoutMs: 20000,
    });
    if (editBookCoverAction === 'set' && editBookCoverDataUrl) {
      state.thumbCache.set(`book:${id}`, editBookCoverDataUrl);
      cacheSet('thumbs', `book:${id}`, editBookCoverDataUrl);
    } else if (editBookCoverAction === 'remove') {
      state.thumbCache.delete(`book:${id}`);
      cacheDelete('thumbs', `book:${id}`);
    }
    toast(editBookCoverAction === 'keep' ? 'Kitap adı güncellendi' : 'Kitap ve kapak fotoğrafı güncellendi');
    editingBookId = null;
    await refreshAppData(true);
    closeModal('bookRenameModal');
  } catch (err) {
    toast('Güncellenemedi: ' + (err?.message || friendlyError(err)), 5000);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

async function deleteBook(book) {
  if (!canManageBook(book)) {
    toast('Yalnızca kendi eklediğin kitapları silebilirsin.');
    return;
  }
  if (!confirm(`“${book.title}” kitabı silinsin mi?`)) return;
  try {
    await bookApiFetch(`/api/books/${encodeURIComponent(book.id)}?chunkCount=${encodeURIComponent(book.chunkCount || 0)}`, {
      method: 'DELETE',
      timeoutMs: 30000,
    });
    state.pdfCache.delete(`bookChunks:${book.id}`);
    state.thumbCache.delete(`book:${book.id}`);
    cacheDelete('files', `bookChunks:${book.id}`);
    cacheDelete('thumbs', `book:${book.id}`);
    await refreshAppData(true);
    toast('Kitap silindi');
  } catch (err) {
    toast('Silinemedi: ' + (err?.message || friendlyError(err)), 5000);
  }
}

// ---- Paket 2: Çalışma Takibi, Etiketler, Sınav Geri Sayımı & Hızlı Komut Paleti (Ctrl+K) ----
const STUDY_STATUS_KEY = 'dn_study_status_v1';
const TAGS_KEY = 'dn_tags_v1';
const EXAMS_KEY = 'dn_exams_v1';
const STUDY_TAGS = [
  { id: 'vize', label: '#vize' },
  { id: 'final', label: '#final' },
  { id: 'ozet', label: '#özet' },
  { id: 'cikmis', label: '#çıkmış' },
  { id: 'cozumlu', label: '#çözümlü' },
];

// 1. Çalışma Takibi (Çalıştım / Tekrar Et) + Ders İlerleme Hesabı
function loadStudyStatusMap() {
  const m = safeLsGet(STUDY_STATUS_KEY, {});
  return m && typeof m === 'object' ? m : {};
}

function getStudyStatus(docKey) {
  const v = loadStudyStatusMap()[docKey];
  return v === 'done' || v === 'review' ? v : '';
}

function studyStatusLabel(st) {
  if (st === 'done') return 'Çalıştım ✓';
  if (st === 'review') return 'Tekrar Et ↻';
  return '○ İşaretle';
}

function cycleStudyStatus(docKey, btnEl) {
  const map = loadStudyStatusMap();
  const cur = map[docKey] || '';
  const next = cur === '' ? 'done' : (cur === 'done' ? 'review' : '');
  if (next) map[docKey] = next;
  else delete map[docKey];
  safeLsSet(STUDY_STATUS_KEY, map);
  if (btnEl) {
    btnEl.classList.remove('pill-pop');
    void btnEl.offsetWidth;
    btnEl.classList.add('pill-pop');
  }
  renderCourses();
  renderNotes();
  renderBooks();
}

function getCourseStudyProgress(courseId) {
  const notes = courseId === 'all' ? state.notes : state.notes.filter((n) => n.courseId === courseId);
  const books = courseId === 'all' ? state.books : state.books.filter((b) => b.courseId === courseId);
  const total = notes.length + books.length;
  if (!total) return { done: 0, review: 0, total: 0, pct: 0 };
  const map = loadStudyStatusMap();
  let done = 0;
  let review = 0;
  for (const n of notes) {
    const s = map[`note:${n.id}`];
    if (s === 'done') done++;
    else if (s === 'review') review++;
  }
  for (const b of books) {
    const s = map[`book:${b.id}`];
    if (s === 'done') done++;
    else if (s === 'review') review++;
  }
  return { done, review, total, pct: Math.round((done / total) * 100) };
}

// 2. Konu Etiketleri & Sınav Rozetleri (#vize, #final, #özet, #çıkmış, #çözümlü)
function getTagLabel(tagId) {
  return STUDY_TAGS.find((t) => t.id === tagId)?.label || `#${tagId}`;
}

function loadTagsMap() {
  const m = safeLsGet(TAGS_KEY, {});
  return m && typeof m === 'object' ? m : {};
}

function getDocTags(docKey) {
  const list = loadTagsMap()[docKey];
  return Array.isArray(list) ? list.filter((id) => STUDY_TAGS.some((t) => t.id === id)) : [];
}

function setDocTags(docKey, tags) {
  const map = loadTagsMap();
  const clean = [...new Set(tags)].filter((id) => STUDY_TAGS.some((t) => t.id === id));
  if (clean.length) map[docKey] = clean;
  else delete map[docKey];
  safeLsSet(TAGS_KEY, map);
}

function toggleDocTag(docKey, tagId) {
  const cur = getDocTags(docKey);
  const next = cur.includes(tagId) ? cur.filter((t) => t !== tagId) : [...cur, tagId];
  setDocTags(docKey, next);
  return next;
}

function renderTagFilterChips() {
  const box = $('tagFilterChips');
  if (!box) return;
  box.innerHTML = '';
  const allChip = el('button', {
    type: 'button',
    class: `tag-chip${state.tagFilter === 'all' ? ' active' : ''}`,
    onclick: () => { state.tagFilter = 'all'; renderNotes(); },
  }, 'Tümü');
  box.append(allChip);

  for (const t of STUDY_TAGS) {
    box.append(el('button', {
      type: 'button',
      class: `tag-chip${state.tagFilter === t.id ? ' active' : ''}`,
      onclick: () => {
        state.tagFilter = state.tagFilter === t.id ? 'all' : t.id;
        renderNotes();
      },
    }, t.label));
  }
}

function initModalTagPicker(containerId) {
  const box = $(containerId);
  if (!box) return;
  box.innerHTML = '';
  for (const t of STUDY_TAGS) {
    const chip = el('button', {
      type: 'button',
      class: 'tag-chip',
      'data-tag-id': t.id,
      'aria-pressed': 'false',
      onclick: () => {
        const active = chip.classList.toggle('active');
        chip.setAttribute('aria-pressed', String(active));
      },
    }, t.label);
    box.append(chip);
  }
}

function resetModalTagPicker(containerId) {
  const box = $(containerId);
  if (!box) return;
  if (!box.children.length) initModalTagPicker(containerId);
  box.querySelectorAll('.tag-chip').forEach((c) => {
    c.classList.remove('active');
    c.setAttribute('aria-pressed', 'false');
  });
}

function getModalPickedTags(containerId) {
  const box = $(containerId);
  if (!box) return [];
  return [...box.querySelectorAll('.tag-chip.active')].map((c) => c.dataset.tagId).filter(Boolean);
}

initModalTagPicker('uploadTagPicker');
initModalTagPicker('bookTagPicker');

// Yüzer Kart Etiket Seçici
let tagPopoverDocKey = null;

function openTagPopover(docKey, title, anchorEl) {
  const pop = $('tagPopover');
  const chipsBox = $('tagPopoverChips');
  if (!pop || !chipsBox) return;
  tagPopoverDocKey = docKey;
  $('tagPopoverTitle').textContent = `${title.slice(0, 26)}${title.length > 26 ? '…' : ''} — Etiketler`;
  const renderChips = () => {
    const current = getDocTags(docKey);
    chipsBox.innerHTML = '';
    for (const t of STUDY_TAGS) {
      const isOn = current.includes(t.id);
      chipsBox.append(el('button', {
        type: 'button',
        class: `tag-chip${isOn ? ' active' : ''}`,
        'aria-pressed': String(isOn),
        onclick: (e) => {
          e.stopPropagation();
          toggleDocTag(docKey, t.id);
          renderChips();
          renderNotes();
        },
      }, t.label));
    }
  };
  renderChips();

  pop.classList.remove('hidden');
  const rect = anchorEl?.getBoundingClientRect?.();
  const popW = Math.min(280, window.innerWidth - 24);
  if (rect && window.innerWidth > 640) {
    const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left));
    const top = Math.min(window.innerHeight - 150, rect.bottom + 8);
    pop.style.left = `${left}px`;
    pop.style.top = `${Math.max(68, top)}px`;
  } else {
    pop.style.left = `${Math.max(12, Math.round((window.innerWidth - popW) / 2))}px`;
    pop.style.top = '110px';
  }
  requestAnimationFrame(() => pop.classList.add('open'));
}

function closeTagPopover() {
  const pop = $('tagPopover');
  if (!pop) return;
  tagPopoverDocKey = null;
  pop.classList.remove('open');
  setTimeout(() => { if (!pop.classList.contains('open')) pop.classList.add('hidden'); }, 200);
}

$('tagPopoverClose')?.addEventListener('click', closeTagPopover);
document.addEventListener('click', (e) => {
  const pop = $('tagPopover');
  if (pop?.classList.contains('open') && !pop.contains(e.target) && !e.target.closest('.tag-add-btn')) {
    closeTagPopover();
  }
});

// 3. Sınav Geri Sayım Şeridi (kişisel, sıfır DB kotası)
let selectedExamType = 'Vize';

function loadExams() {
  const arr = safeLsGet(EXAMS_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

function saveExams(arr) {
  safeLsSet(EXAMS_KEY, arr.slice(0, 20));
}

function daysUntilIsoDate(isoDate) {
  const [y, m, d] = String(isoDate || '').split('-').map(Number);
  if (!y || !m || !d) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(y, m - 1, d);
  return Math.round((target - today) / 86400000);
}

function formatExamShortDate(isoDate) {
  const [y, m, d] = String(isoDate || '').split('-').map(Number);
  if (!y || !m || !d) return isoDate || '';
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d));
}

function renderExams() {
  const sec = $('examsSection');
  const list = $('examsList');
  if (!sec || !list) return;

  if (!canReadNotes()) {
    sec.classList.add('hidden');
    list.innerHTML = '';
    return;
  }

  const exams = loadExams()
    .filter((ex) => courseById(ex.courseId))
    .map((ex) => ({ ...ex, days: daysUntilIsoDate(ex.date) }))
    .sort((a, b) => {
      const aPast = a.days < 0 ? 1 : 0;
      const bPast = b.days < 0 ? 1 : 0;
      return aPast - bPast || a.days - b.days;
    });

  if (!exams.length) {
    sec.classList.add('hidden');
    list.innerHTML = '';
    return;
  }

  sec.classList.remove('hidden');
  list.innerHTML = '';

  exams.forEach((ex, idx) => {
    const c = courseById(ex.courseId);
    const color = c?.color || '#3B5BDB';
    let badgeText = `${ex.days} gün kaldı`;
    let badgeCls = '';
    if (ex.days < 0) { badgeText = 'Geçti'; badgeCls = ' past'; }
    else if (ex.days === 0) { badgeText = 'Bugün!'; badgeCls = ' urgent'; }
    else if (ex.days === 1) { badgeText = 'Yarın!'; badgeCls = ' urgent'; }
    else if (ex.days <= 3) { badgeCls = ' urgent'; }
    else if (ex.days <= 7) { badgeCls = ' soon'; }

    const jump = () => {
      selectCourse(ex.courseId);
      toast(`${c.name} dersine geçildi`, 1800);
    };

    const card = el('article', {
      class: 'exam-card',
      style: `--course-color:${color};--i:${idx}`,
      tabindex: '0',
      role: 'button',
      'aria-label': `${c.name} ${ex.type} — ${badgeText}`,
      onclick: jump,
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jump(); } },
    },
    el('div', { class: 'exam-card-top' },
      el('span', { class: 'exam-course-title' }, `${c.name} · ${ex.type}`),
      el('button', {
        class: 'continue-dismiss', type: 'button', title: 'Sınavı kaldır', 'aria-label': `${c.name} sınavını kaldır`,
        onclick: (e) => {
          e.stopPropagation();
          saveExams(loadExams().filter((x) => x.id !== ex.id));
          renderExams();
          toast('Sınav kaldırıldı', 1800);
        },
      }, svgIcon('x', 'icon icon-sm'))),
    ex.note ? el('div', { class: 'exam-sub' }, ex.note) : null,
    el('div', { class: 'exam-foot' },
      el('span', { class: `exam-days-badge${badgeCls}` }, badgeText),
      el('span', { class: 'exam-date-txt' }, formatExamShortDate(ex.date))));
    list.append(card);
  });
}

function openExamModal() {
  if (!canReadNotes()) return;
  if (!state.courses.length) {
    toast(state.isAdmin ? 'Önce bir ders ekle (“+ Ders”).' : 'Henüz hiç ders eklenmemiş.', 3500);
    return;
  }
  const sel = $('examCourseSelect');
  sel.innerHTML = '';
  for (const c of state.courses) sel.append(el('option', { value: c.id }, c.name));
  if (courseById(state.selectedCourse)) sel.value = state.selectedCourse;

  selectedExamType = 'Vize';
  document.querySelectorAll('#examTypeChips .tag-chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.examType === selectedExamType);
  });
  $('examNoteInput').value = '';
  const defDate = new Date(Date.now() + 7 * 86400000);
  $('examDateInput').value = `${defDate.getFullYear()}-${String(defDate.getMonth() + 1).padStart(2, '0')}-${String(defDate.getDate()).padStart(2, '0')}`;
  closeSidebar();
  openModal('examModal');
  setTimeout(() => $('examDateInput').focus(), 40);
}

$('addExamBtn')?.addEventListener('click', openExamModal);
$('sidebarAddExamBtn')?.addEventListener('click', openExamModal);
document.querySelectorAll('#examTypeChips .tag-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedExamType = btn.dataset.examType || 'Sınav';
    document.querySelectorAll('#examTypeChips .tag-chip').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
  });
});

$('examForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const courseId = $('examCourseSelect').value;
  const date = $('examDateInput').value;
  const note = $('examNoteInput').value.trim().slice(0, 60);
  if (!courseId || !date) return;
  const exams = loadExams();
  exams.push({
    id: `ex_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    courseId,
    type: selectedExamType,
    note,
    date,
  });
  saveExams(exams);
  renderExams();
  closeModal('examModal');
  toast('Sınav geri sayımı eklendi');
});

// 4. Hızlı Komut Paleti (Ctrl+K / ⌘K)
let cmdItems = [];
let cmdActiveIdx = 0;

function openCmdPalette() {
  if (!canReadNotes()) return;
  const overlay = $('cmdPalette');
  if (!overlay) return;
  closeTagPopover();
  overlay.classList.remove('hidden');
  requestAnimationFrame(() => overlay.classList.add('open'));
  const input = $('cmdInput');
  input.value = '';
  cmdActiveIdx = 0;
  renderCmdResults('');
  setTimeout(() => input.focus(), 30);
}

function closeCmdPalette() {
  const overlay = $('cmdPalette');
  if (!overlay) return;
  overlay.classList.remove('open');
  setTimeout(() => { if (!overlay.classList.contains('open')) overlay.classList.add('hidden'); }, 200);
}

function buildCmdItems(rawQuery) {
  const q = rawQuery.trim().toLocaleLowerCase('tr');
  const groups = [];

  const match = (...fields) => !q || fields.some((f) => String(f || '').toLocaleLowerCase('tr').includes(q));

  // Dersler
  const courseHits = [];
  if (match('Tüm Notlar', 'hepsi')) {
    courseHits.push({
      group: 'Dersler',
      icon: 'layers',
      color: '#3B5BDB',
      title: 'Tüm Notlar',
      sub: `${state.notes.length} not · ${state.books.length} kitap`,
      badge: 'Ders',
      run: () => { if ($('viewer')?.classList.contains('open')) closeViewer(); selectCourse('all'); },
    });
  }
  for (const c of state.courses) {
    if (!match(c.name)) continue;
    const p = getCourseStudyProgress(c.id);
    courseHits.push({
      group: 'Dersler',
      icon: 'layers',
      color: c.color,
      title: c.name,
      sub: p.total ? `%${p.pct} tamamlandı (${p.done}/${p.total})` : 'Henüz içerik yok',
      badge: 'Ders',
      run: () => { if ($('viewer')?.classList.contains('open')) closeViewer(); selectCourse(c.id); },
    });
  }
  if (courseHits.length) groups.push({ label: 'Dersler', items: courseHits.slice(0, 6) });

  // Notlar
  const noteHits = [];
  for (const n of state.notes) {
    const c = courseById(n.courseId);
    const tags = getDocTags(`note:${n.id}`).map(getTagLabel).join(' ');
    const st = getStudyStatus(`note:${n.id}`);
    const stLabel = st === 'done' ? 'Çalıştım' : (st === 'review' ? 'Tekrar Et' : '');
    if (!match(n.title, c?.name, tags, stLabel, n.uploaderName)) continue;
    noteHits.push({
      group: 'Notlar',
      icon: isImageNote(n) ? 'image' : 'fileText',
      color: c?.color || '#3B5BDB',
      title: n.title,
      sub: [c?.name || 'Genel', n.uploaderName, tags, stLabel].filter(Boolean).join(' · '),
      badge: isImageNote(n) ? 'PNG' : 'PDF',
      run: () => openViewer(n),
    });
  }
  if (noteHits.length) groups.push({ label: 'Notlar', items: noteHits.slice(0, 8) });

  // Kitaplar
  const bookHits = [];
  for (const b of state.books) {
    const c = courseById(b.courseId);
    const tags = getDocTags(`book:${b.id}`).map(getTagLabel).join(' ');
    if (!match(b.title, c?.name, tags, b.uploaderName, 'kitap')) continue;
    bookHits.push({
      group: 'Kitaplar',
      icon: 'fileText',
      color: c?.color || '#3B5BDB',
      title: b.title,
      sub: [c?.name || 'Genel', b.uploaderName, tags].filter(Boolean).join(' · '),
      badge: 'Kitap',
      run: () => openViewer({ ...b, kind: 'pdf', _chunkCol: 'bookChunks' }),
    });
  }
  if (bookHits.length) groups.push({ label: 'Kitaplar', items: bookHits.slice(0, 6) });

  // Hızlı Eylemler
  const actions = [
    {
      title: 'Yeni Sınav Geri Sayımı Ekle',
      sub: 'Vize / Final / Quiz tarihi ekle',
      keys: 'sınav takvim vize final geri sayım',
      icon: 'clock',
      badge: 'Eylem',
      run: () => { if ($('viewer')?.classList.contains('open')) closeViewer(); openExamModal(); },
    },
    {
      title: 'Sadece “Tekrar Et” Notlarını Göster',
      sub: 'Tekrar işaretli notları süz',
      keys: 'tekrar et çalış filtre',
      icon: 'check',
      badge: 'Filtre',
      run: () => {
        if ($('viewer')?.classList.contains('open')) closeViewer();
        state.studyFilter = 'review';
        if ($('studyFilterSelect')) $('studyFilterSelect').value = 'review';
        renderNotes();
      },
    },
    {
      title: 'Temayı Değiştir (Açık / Koyu)',
      sub: 'Arayüz temasını anında değiştir',
      keys: 'tema koyu karanlık aydınlık dark light',
      icon: 'star',
      badge: 'Eylem',
      run: () => $('themeBtn')?.click(),
    },
  ];
  if (state.isAdmin) {
    actions.push({
      title: 'Depolama & Bakım Merkezi',
      sub: 'Cihaz önbelleği ve sunucu yetim parçalarını yönet',
      keys: 'depolama bakım önbellek temizle yetim parça cache storage optimize',
      icon: 'layers',
      badge: 'Yönetici',
      run: () => { if ($('viewer')?.classList.contains('open')) closeViewer(); openMaintenanceModal(); },
    });
  }
  if (canReadNotes() && state.courses.length) {
    actions.push({
      title: 'Haftalık Ders Programını Düzenle',
      sub: 'Bugünün dersleri sol menüde en üstte görünsün',
      keys: 'ders programı takvim hafta bugün pazartesi salı çarşamba perşembe cuma',
      icon: 'calendarGrid',
      badge: 'Program',
      run: () => { if ($('viewer')?.classList.contains('open')) closeViewer(); openScheduleModal(); },
    });
  }
  if (state.isAdmin) {
    actions.push({
      title: 'Sınıf Duyurusu Yayınla / Düzenle',
      sub: state.announcement?.text ? `Mevcut: ${state.announcement.text}` : 'Üst banda sabit sınıf duyurusu ekle',
      keys: 'duyuru ilan sabit mesaj bildirim sınıf',
      icon: 'megaphone',
      badge: 'Yönetici',
      run: () => { if ($('viewer')?.classList.contains('open')) closeViewer(); openAnnouncementModal(); },
    });
    actions.push({
      title: 'Yapay Zeka (Gemini) Ayarları',
      sub: 'Çalışma asistanı API anahtarı ve model seçimi',
      keys: 'yapay zeka ai gemini asistan anahtar api ayar',
      icon: 'sparkle',
      badge: 'Yönetici',
      run: () => openAiSettingsModal(),
    });
  }
  if ($('viewer')?.classList.contains('open') && canReadNotes()) {
    actions.push({
      title: 'Yapay Zeka Çalışma Asistanını Aç',
      sub: 'Açık notu özetle, test sorusu veya bilgi kartı üret',
      keys: 'yapay zeka ai gemini asistan özet test soru flashcard anlat',
      icon: 'sparkle',
      badge: 'AI',
      run: () => toggleAiDrawer(true),
    });
    actions.push({
      title: 'PDF Kalem / Fosforlu Vurgulayıcıyı Aç',
      sub: 'Sayfa üzerine çizim yap veya önemli yerleri vurgula (D)',
      keys: 'kalem fosforlu çiz vurgula silgi not al pen highlighter',
      icon: 'pencil',
      badge: 'Kalem',
      run: () => toggleDrawMode(true),
    });
  }
  if (canUploadNotes() && state.courses.length) {
    actions.push({
      title: 'Yeni Not Yükle',
      sub: 'PDF veya çoklu PNG not ekle',
      keys: 'not yükle pdf png',
      icon: 'upload',
      badge: 'Eylem',
      run: () => { if ($('viewer')?.classList.contains('open')) closeViewer(); openUpload(); },
    });
  }
  if (canUploadBooks() && state.courses.length) {
    actions.push({
      title: 'Yeni Kitap Ekle',
      sub: 'Ders kitabı PDF yükle',
      keys: 'kitap ekle pdf yükle',
      icon: 'upload',
      badge: 'Eylem',
      run: () => { if ($('viewer')?.classList.contains('open')) closeViewer(); $('addBookBtn')?.click(); },
    });
  }
  const zipNotesCount = state.selectedCourse === 'all'
    ? state.notes.length
    : state.notes.filter((n) => n.courseId === state.selectedCourse).length;
  if (canReadNotes() && zipNotesCount > 0) {
    const activeCourse = courseById(state.selectedCourse);
    actions.push({
      title: activeCourse ? `${activeCourse.name} Arşivini İndir (.zip)` : 'Tüm Notları Arşiv İndir (.zip)',
      sub: `${zipNotesCount} notu tek .zip dosyasında paketle`,
      keys: 'zip arşiv paket toplu indir yedek',
      icon: 'download',
      badge: 'ZIP',
      run: () => { if ($('viewer')?.classList.contains('open')) closeViewer(); downloadCourseZip(); },
    });
  }

  const actionHits = actions.filter((a) => match(a.title, a.sub, a.keys));
  if (actionHits.length) groups.push({ label: 'Hızlı Eylemler', items: actionHits });

  return groups;
}

function renderCmdResults(rawQuery) {
  const box = $('cmdResults');
  if (!box) return;
  box.innerHTML = '';
  const groups = buildCmdItems(rawQuery);
  cmdItems = [];

  if (!groups.length) {
    box.append(el('div', { class: 'cmd-empty' }, 'Eşleşen ders, not, kitap veya eylem bulunamadı.'));
    return;
  }

  for (const g of groups) {
    box.append(el('div', { class: 'cmd-group-label' }, g.label));
    for (const item of g.items) {
      const idx = cmdItems.length;
      cmdItems.push(item);
      const row = el('button', {
        type: 'button',
        class: `cmd-item${idx === cmdActiveIdx ? ' active' : ''}`,
        role: 'option',
        'aria-selected': String(idx === cmdActiveIdx),
        'data-cmd-idx': String(idx),
        onmouseenter: () => setCmdActive(idx, false),
        onclick: () => executeCmdItem(idx),
      },
      el('span', { class: 'cmd-item-icon', style: `--item-color:${item.color || 'var(--accent-primary)'}` }, svgIcon(item.icon || 'fileText', 'icon icon-sm')),
      el('span', { class: 'cmd-item-body' },
        el('span', { class: 'cmd-item-title' }, item.title),
        item.sub ? el('span', { class: 'cmd-item-sub' }, item.sub) : null),
      item.badge ? el('span', { class: 'cmd-item-badge' }, item.badge) : null);
      box.append(row);
    }
  }
  if (cmdActiveIdx >= cmdItems.length) cmdActiveIdx = 0;
  setCmdActive(cmdActiveIdx, false);
}

function setCmdActive(idx, scroll = true) {
  if (!cmdItems.length) return;
  cmdActiveIdx = ((idx % cmdItems.length) + cmdItems.length) % cmdItems.length;
  const rows = $('cmdResults')?.querySelectorAll('.cmd-item') || [];
  rows.forEach((r, i) => {
    const active = i === cmdActiveIdx;
    r.classList.toggle('active', active);
    r.setAttribute('aria-selected', String(active));
    if (active && scroll) r.scrollIntoView({ block: 'nearest' });
  });
}

function executeCmdItem(idx) {
  const item = cmdItems[idx];
  if (!item) return;
  closeCmdPalette();
  item.run();
}

$('cmdPaletteBtn')?.addEventListener('click', openCmdPalette);
$('cmdPalette')?.addEventListener('click', (e) => {
  if (e.target === $('cmdPalette')) closeCmdPalette();
});
$('cmdInput')?.addEventListener('input', (e) => {
  cmdActiveIdx = 0;
  renderCmdResults(e.target.value);
});
$('cmdInput')?.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); setCmdActive(cmdActiveIdx + 1, true); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setCmdActive(cmdActiveIdx - 1, true); }
  else if (e.key === 'Enter') { e.preventDefault(); executeCmdItem(cmdActiveIdx); }
});

// ---- Paket 3: PWA (Kurulum + Çevrimdışı Mod) & Tek Tıkla Ders Arşivi (.zip) ----
const OFFLINE_SNAPSHOT_KEY = 'dn_offline_snapshot_v1';
let deferredInstallPrompt = null;
let cachedOfflineKeys = new Set();

function isStandalonePwa() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isIosSafariBrowser() {
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);
  return isIos && isSafari;
}

function updateSidebarFooterVisibility() {
  const footer = $('sidebarFooter');
  if (!footer) return;
  const anyVisible = ['sidebarScheduleBtn', 'sidebarAnnouncementBtn', 'sidebarAiSettingsBtn', 'sidebarAddExamBtn', 'sidebarMaintenanceBtn', 'installPwaBtn']
    .some((id) => {
      const btn = $(id);
      return btn && !btn.classList.contains('hidden');
    });
  footer.classList.toggle('hidden', !anyVisible);
}

function refreshInstallButton() {
  const btn = $('installPwaBtn');
  if (!btn) return;
  const canShow = !isStandalonePwa() && (Boolean(deferredInstallPrompt) || isIosSafariBrowser());
  btn.classList.toggle('hidden', !canShow);
  updateSidebarFooterVisibility();
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  refreshInstallButton();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  refreshInstallButton();
  toast('Ders Notlarım ana ekrana eklendi!');
});

$('installPwaBtn')?.addEventListener('click', async () => {
  if (deferredInstallPrompt) {
    const promptEvt = deferredInstallPrompt;
    deferredInstallPrompt = null;
    refreshInstallButton();
    try {
      await promptEvt.prompt();
      const choice = await promptEvt.userChoice;
      if (choice?.outcome === 'accepted') toast('Uygulama kuruluyor…');
    } catch { /* kullanıcı iptal etti */ }
    return;
  }
  if (isIosSafariBrowser()) {
    closeSidebar();
    openModal('iosInstallModal');
  }
});

// Service Worker kaydı
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// Çevrimdışı anlık görüntü (yalnızca onaylı oturum sahibi için, çıkışta/iptalde anında silinir)
function clearOfflineSnapshot() {
  try { localStorage.removeItem(OFFLINE_SNAPSHOT_KEY); } catch { /* sessiz */ }
  cachedOfflineKeys = new Set();
}

function saveOfflineSnapshot() {
  if (!canReadNotes() || !state.user?.uid) return;
  if (!state.coursesLoaded && !state.notesLoaded && !state.booksLoaded) return;
  const strip = (item) => {
    const { thumb: _t, ...rest } = item;
    if (rest.createdAt?.toMillis) rest.createdAtMs = rest.createdAt.toMillis();
    delete rest.createdAt;
    return rest;
  };
  safeLsSet(OFFLINE_SNAPSHOT_KEY, {
    uid: state.user.uid,
    isAdmin: state.isAdmin,
    savedAt: Date.now(),
    announcement: state.announcement?.text || '',
    courses: state.courses.map(strip),
    notes: state.notes.map(strip),
    books: state.books.map(strip),
    recordings: (state.recordings || []).map(strip),
  });
}

function tryHydrateOfflineSnapshot(uid) {
  if (!uid) return false;
  const snap = safeLsGet(OFFLINE_SNAPSHOT_KEY, null);
  if (!snap || snap.uid !== uid) return false;
  const restoreTs = (arr) => (Array.isArray(arr) ? arr.map((item) => ({
    ...item,
    createdAt: item.createdAtMs
      ? { toMillis: () => item.createdAtMs, toDate: () => new Date(item.createdAtMs) }
      : null,
  })) : []);
  if (!state.isAdmin && !state.profile) {
    state.profile = { uid, approved: true, displayName: state.user?.displayName || '' };
    state.profileLoaded = true;
  }
  state.courses = restoreTs(snap.courses);
  state.notes = restoreTs(snap.notes);
  state.books = restoreTs(snap.books);
  state.recordings = restoreTs(snap.recordings);
  state.announcement = snap.announcement ? { text: snap.announcement } : null;
  state.coursesLoaded = true;
  state.notesLoaded = true;
  state.booksLoaded = true;
  return true;
}

async function refreshOfflineCachedKeys() {
  const keys = await cacheListKeys('files');
  cachedOfflineKeys = new Set(keys.map(String));
  if (!navigator.onLine) updateOfflineBanner();
}

function isDocCachedOffline(id, isBook = false) {
  const k = isBook ? `bookChunks:${id}` : id;
  return state.pdfCache.has(k) || state.imagePagesCache.has(k) || cachedOfflineKeys.has(k);
}

function updateOfflineBanner() {
  const bar = $('offlineBanner');
  const txt = $('offlineBannerText');
  if (!bar) return;
  const offline = !navigator.onLine;
  bar.classList.toggle('hidden', !offline);
  if (offline && txt) {
    const readyCount = cachedOfflineKeys.size + state.pdfCache.size;
    txt.textContent = readyCount > 0
      ? 'Çevrimdışı mod — daha önce açtığın önbellekteki not ve kitapları okumaya devam edebilirsin.'
      : 'Çevrimdışı mod — internet bağlantısı yok. Daha önce açtığın dosyalar önbellekten açılır.';
  }
}

window.addEventListener('offline', async () => {
  await refreshOfflineCachedKeys();
  if (state.user && !state.courses.length) {
    tryHydrateOfflineSnapshot(state.user.uid);
  }
  updateOfflineBanner();
  renderCourses();
  renderNotes();
  renderBooks();
});

window.addEventListener('online', () => {
  updateOfflineBanner();
  toast('İnternet bağlantısı geri geldi', 2200);
  renderNotes();
});

// ---- Saf JS Standart ZIP Oluşturucu (Store + IEEE CRC32 + UTF-8 Türkçe Dosya Adları) ----
const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32Bytes(u8) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = CRC32_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function buildZipBlob(entries) {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F);

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
    const crc = crc32Bytes(data);
    const size = data.length;

    const lh = new ArrayBuffer(30);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034B50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 dosya adı bayrağı
    lv.setUint16(8, 0, true);      // Store (sıkıştırmasız — PDF/PNG zaten sıkıştırılmış)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);

    localParts.push(new Uint8Array(lh), nameBytes, data);

    const ch = new ArrayBuffer(46);
    const cv = new DataView(ch);
    cv.setUint32(0, 0x02014B50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);

    centralParts.push(new Uint8Array(ch), nameBytes);
    offset += 30 + nameBytes.length + size;
  }

  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;

  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], { type: 'application/zip' });
}

function sanitizeZipSegment(name, fallback = 'dosya') {
  const clean = String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return clean || fallback;
}

let zipExportAbort = false;
let zipExportRunning = false;

function setZipProgress(frac, text) {
  const box = $('zipProgress');
  if (!box) return;
  box.querySelector('.progress-bar').style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`;
  box.querySelector('.progress-text').textContent = text;
}

$('zipCancelBtn')?.addEventListener('click', () => {
  zipExportAbort = true;
  closeModal('zipModal');
});

async function downloadCourseZip() {
  if (!canReadNotes() || zipExportRunning) return;
  const selectedCourse = courseById(state.selectedCourse);
  const notes = selectedCourse
    ? state.notes.filter((n) => n.courseId === selectedCourse.id)
    : [...state.notes];

  if (!notes.length) {
    toast('Arşivlenecek not bulunamadı.');
    return;
  }

  zipExportRunning = true;
  zipExportAbort = false;
  const archiveTitle = selectedCourse ? selectedCourse.name : 'Tum-Ders-Notlari';
  $('zipModalTitle').textContent = selectedCourse ? `${selectedCourse.name} Arşivi (.zip)` : 'Tüm Notlar Arşivi (.zip)';
  $('zipModalSub').textContent = `${notes.length} not tarayıcında .zip paketine birleştiriliyor…`;
  setZipProgress(0.02, `Hazırlanıyor (0/${notes.length})…`);
  openModal('zipModal');

  const entries = [];
  const usedNames = new Set();
  let skipped = 0;

  try {
    for (let i = 0; i < notes.length; i++) {
      if (zipExportAbort) {
        toast('Arşiv indirme iptal edildi.');
        return;
      }
      const n = notes[i];
      setZipProgress(Math.max(0.04, (i / notes.length) * 0.9), `İndiriliyor (${i + 1}/${notes.length}): ${n.title}`);
      try {
        const { blob, fileName } = await getDownloadableNoteFile(n);
        if (zipExportAbort) return;
        const data = new Uint8Array(await blob.arrayBuffer());
        const rawBase = sanitizeZipSegment(fileName || `${n.title}.pdf`, `not-${i + 1}.pdf`);
        const extMatch = rawBase.match(/(\.[a-z0-9]{2,5})$/i);
        const ext = extMatch ? extMatch[1] : '.pdf';
        const stem = extMatch ? rawBase.slice(0, -ext.length) : rawBase;
        const folderPrefix = selectedCourse ? '' : `${sanitizeZipSegment(courseById(n.courseId)?.name || 'Genel', 'Genel')}/`;

        let candidate = `${folderPrefix}${stem}${ext}`;
        let dup = 2;
        while (usedNames.has(candidate.toLocaleLowerCase('tr'))) {
          candidate = `${folderPrefix}${stem} (${dup++})${ext}`;
        }
        usedNames.add(candidate.toLocaleLowerCase('tr'));
        entries.push({ name: candidate, data });
      } catch {
        skipped++;
      }
    }

    if (zipExportAbort) return;
    if (!entries.length) {
      closeModal('zipModal');
      toast(navigator.onLine ? 'Notlar indirilemedi, tekrar dene.' : 'Çevrimdışı modda önbellekte indirilebilir not yok.', 4500);
      return;
    }

    setZipProgress(0.95, 'ZIP dosyası oluşturuluyor…');
    const zipBlob = buildZipBlob(entries);
    const zipFileName = `${sanitizeZipSegment(archiveTitle, 'Ders-Notlari')}.zip`;
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = zipFileName;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);

    setZipProgress(1, 'İndirme başladı!');
    setTimeout(() => closeModal('zipModal'), 400);
    toast(skipped > 0
      ? `${entries.length} not .zip olarak indirildi (${skipped} not atlandı).`
      : `${entries.length} not .zip arşivi olarak indirildi!`, 4000);
  } catch (err) {
    closeModal('zipModal');
    toast('Arşiv oluşturulamadı: ' + friendlyError(err), 5000);
  } finally {
    zipExportRunning = false;
  }
}

$('downloadZipBtn')?.addEventListener('click', downloadCourseZip);

// ---- Paket 4: Sınıf Duyurusu, Not Altı İpuçları & Haftalık Ders Programı ----

// 4.1 Sabit Sınıf Duyurusu Bandı (settings/announcement)
function renderAnnouncement() {
  const bar = $('announcementBar');
  const txt = $('announcementText');
  const editBtn = $('announcementEditBtn');
  if (!bar || !txt) return;
  const text = String(state.announcement?.text || '').trim();
  if (!canReadNotes() || !text) {
    bar.classList.add('hidden');
    txt.textContent = '';
    editBtn?.classList.add('hidden');
    return;
  }
  txt.textContent = text;
  bar.classList.remove('hidden');
  editBtn?.classList.toggle('hidden', !state.isAdmin);
}

function updateAnnouncementCounter() {
  const input = $('announcementInput');
  const counter = $('announcementCharCount');
  if (input && counter) counter.textContent = `${input.value.length}/240`;
}

function openAnnouncementModal() {
  if (!state.isAdmin) return;
  closeSidebar();
  const existing = String(state.announcement?.text || '').trim();
  const input = $('announcementInput');
  if (input) input.value = existing;
  updateAnnouncementCounter();
  $('announcementDeleteBtn')?.classList.toggle('hidden', !existing);
  const submitBtn = $('announcementSubmitBtn');
  if (submitBtn) submitBtn.textContent = existing ? 'Güncelle' : 'Yayınla';
  openModal('announcementModal');
  setTimeout(() => input?.focus(), 40);
}

$('announcementEditBtn')?.addEventListener('click', openAnnouncementModal);
$('sidebarAnnouncementBtn')?.addEventListener('click', openAnnouncementModal);
$('announcementInput')?.addEventListener('input', updateAnnouncementCounter);

$('announcementForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.isAdmin || !auth.currentUser) return;
  const text = ($('announcementInput')?.value || '').trim();
  if (!text || text.length > 240) {
    toast('Duyuru 1 ile 240 karakter arasında olmalı.');
    return;
  }
  const btn = $('announcementSubmitBtn');
  if (btn) btn.disabled = true;
  try {
    await apiJsonFetch('/api/admin/announcement', { method: 'PUT', json: { text } });
    state.announcement = { text, updatedBy: auth.currentUser.uid };
    saveOfflineSnapshot();
    renderAnnouncement();
    closeModal('announcementModal');
    toast('Sınıf duyurusu yayınlandı.');
  } catch (err) {
    toast('Duyuru kaydedilemedi: ' + friendlyError(err), 4000);
  } finally {
    if (btn) btn.disabled = false;
  }
});

$('announcementDeleteBtn')?.addEventListener('click', async () => {
  if (!state.isAdmin || !auth.currentUser) return;
  const btn = $('announcementDeleteBtn');
  if (btn) btn.disabled = true;
  try {
    await apiJsonFetch('/api/admin/announcement', { method: 'DELETE' });
    state.announcement = null;
    saveOfflineSnapshot();
    renderAnnouncement();
    closeModal('announcementModal');
    toast('Duyuru kaldırıldı.');
  } catch (err) {
    toast('Duyuru kaldırılamadı: ' + friendlyError(err), 4000);
  } finally {
    if (btn) btn.disabled = false;
  }
});

// 4.2 Not Altı Mini İpuçları (Supabase /api/notes/:noteId/tips)
let activeTipsNote = null;
let activeTips = [];
let tipsLoadSeq = 0;

function fmtTipTime(tip) {
  const ms = getCreatedMs(tip);
  if (!ms) return 'az önce';
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'az önce';
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} sa önce`;
  return fmtDate(ms);
}

function renderTipsList() {
  const box = $('tipsList');
  if (!box) return;
  box.innerHTML = '';
  if (!activeTips.length) {
    box.append(el('div', { class: 'tip-empty' }, 'Henüz ipucu eklenmedi. İlk sınıf notunu veya düzeltmesini sen paylaşabilirsin!'));
    return;
  }
  const sorted = [...activeTips].sort((a, b) => getCreatedMs(b) - getCreatedMs(a));
  for (const tip of sorted) {
    const canDel = state.isAdmin || (canReadNotes() && !!state.user && tip.ownerId === state.user.uid);
    const meta = el('div', { class: 'tip-item-meta' }, el('span', {}, fmtTipTime(tip)));
    if (canDel) {
      meta.append(el('button', {
        type: 'button',
        class: 'tip-del-btn',
        title: 'İpucunu sil',
        onclick: () => deleteNoteTip(tip),
      }, 'Sil'));
    }
    box.append(el('div', { class: 'tip-item' },
      el('div', { class: 'tip-item-head' },
        el('span', { class: 'tip-author' }, tip.authorName || 'Üye'),
        meta),
      el('p', { class: 'tip-text' }, tip.text || '')));
  }
}

async function openTipsModal(note) {
  if (!canReadNotes() || !note?.id) return;
  activeTipsNote = note;
  activeTips = [];
  const seq = ++tipsLoadSeq;
  const titleEl = $('tipsModalTitle');
  if (titleEl) titleEl.textContent = `Sınıf İpuçları — ${note.title}`;
  const input = $('tipInput');
  if (input) input.value = '';
  const list = $('tipsList');
  if (list) {
    list.innerHTML = '';
    list.append(el('div', { class: 'tip-empty' }, 'İpuçları yükleniyor…'));
  }
  openModal('tipsModal');

  if (!navigator.onLine) {
    if (list) {
      list.innerHTML = '';
      list.append(el('div', { class: 'tip-empty' }, 'İpuçlarını görmek ve paylaşmak için internet bağlantısı gerekir.'));
    }
    return;
  }

  try {
    const data = await apiJsonFetch(`/api/notes/${encodeURIComponent(note.id)}/tips`);
    if (seq !== tipsLoadSeq) return;
    activeTips = Array.isArray(data?.tips) ? data.tips : [];
    renderTipsList();
  } catch (err) {
    if (seq !== tipsLoadSeq) return;
    if (list) {
      list.innerHTML = '';
      list.append(el('div', { class: 'tip-empty' }, 'İpuçları şu an yüklenemedi: ' + friendlyError(err)));
    }
  }
}

async function deleteNoteTip(tip) {
  if (!activeTipsNote?.id || !tip?.id || !canReadNotes()) return;
  try {
    await apiJsonFetch(`/api/notes/${encodeURIComponent(activeTipsNote.id)}/tips/${encodeURIComponent(tip.id)}`, {
      method: 'DELETE',
    });
    activeTips = activeTips.filter((t) => t.id !== tip.id);
    renderTipsList();
    toast('İpucu silindi.');
  } catch (err) {
    toast('İpucu silinemedi: ' + friendlyError(err), 4000);
  }
}

$('tipForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!canReadNotes() || !activeTipsNote?.id || !auth.currentUser) return;
  const input = $('tipInput');
  const text = (input?.value || '').trim();
  if (!text || text.length > 240) {
    toast('İpucu 1 ile 240 karakter arasında olmalı.');
    return;
  }
  if (!navigator.onLine) {
    toast('Çevrimdışı modda yeni ipucu eklenemez.');
    return;
  }
  const btn = $('tipSubmitBtn');
  if (btn) btn.disabled = true;
  try {
    const data = await apiJsonFetch(`/api/notes/${encodeURIComponent(activeTipsNote.id)}/tips`, {
      method: 'POST',
      json: { text },
    });
    if (data?.tip) activeTips.unshift(data.tip);
    if (input) input.value = '';
    renderTipsList();
    toast('İpucu paylaşıldı!');
  } catch (err) {
    toast('İpucu eklenemedi: ' + friendlyError(err), 4000);
  } finally {
    if (btn) btn.disabled = false;
  }
});

// 4.3 Haftalık Ders Programı Modu (kişisel localStorage — sıfır DB kotası)
const SCHEDULE_KEY = 'dn_schedule_v1';
const WEEKDAYS = [
  { id: '1', short: 'Pzt', full: 'Pazartesi' },
  { id: '2', short: 'Sal', full: 'Salı' },
  { id: '3', short: 'Çar', full: 'Çarşamba' },
  { id: '4', short: 'Per', full: 'Perşembe' },
  { id: '5', short: 'Cum', full: 'Cuma' },
  { id: '6', short: 'Cmt', full: 'Cumartesi' },
  { id: '7', short: 'Paz', full: 'Pazar' },
];
let scheduleActiveDay = getTodayWeekday();

function getTodayWeekday() {
  const d = new Date().getDay(); // 0=Pazar..6=Cumartesi
  return String(d === 0 ? 7 : d);
}
function getTodayDayInfo() {
  const id = getTodayWeekday();
  return WEEKDAYS.find((w) => w.id === id) || WEEKDAYS[0];
}
function loadSchedule() {
  const raw = safeLsGet(SCHEDULE_KEY, {});
  return raw && typeof raw === 'object' ? raw : {};
}
function saveSchedule(map) {
  safeLsSet(SCHEDULE_KEY, map);
}
function getTodayCourseIds() {
  const map = loadSchedule();
  const list = map[getTodayWeekday()];
  return Array.isArray(list) ? list : [];
}

function toggleScheduleCourse(dayId, courseId) {
  const map = loadSchedule();
  const cur = Array.isArray(map[dayId]) ? [...map[dayId]] : [];
  const idx = cur.indexOf(courseId);
  if (idx >= 0) cur.splice(idx, 1);
  else cur.push(courseId);
  if (cur.length) map[dayId] = cur;
  else delete map[dayId];
  saveSchedule(map);
  renderScheduleModal();
  renderCourses();
}

function renderScheduleModal() {
  const tabs = $('scheduleDayTabs');
  const box = $('scheduleCoursesBox');
  const hint = $('scheduleDayHint');
  if (!tabs || !box) return;
  const map = loadSchedule();
  const todayId = getTodayWeekday();

  tabs.innerHTML = '';
  for (const w of WEEKDAYS) {
    const hasCourses = Array.isArray(map[w.id]) && map[w.id].some((id) => courseById(id));
    tabs.append(el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': String(scheduleActiveDay === w.id),
      class: `schedule-day-btn${scheduleActiveDay === w.id ? ' active' : ''}${w.id === todayId ? ' is-today' : ''}`,
      title: w.id === todayId ? `${w.full} (Bugün)` : w.full,
      onclick: () => {
        scheduleActiveDay = w.id;
        renderScheduleModal();
      },
    },
    el('span', {}, w.short),
    hasCourses ? el('span', { class: 'schedule-day-dot', 'aria-hidden': 'true' }) : null));
  }

  const activeInfo = WEEKDAYS.find((w) => w.id === scheduleActiveDay) || WEEKDAYS[0];
  const selectedIds = new Set(Array.isArray(map[scheduleActiveDay]) ? map[scheduleActiveDay] : []);
  if (hint) {
    const suffix = scheduleActiveDay === todayId ? ' (Bugün)' : '';
    hint.textContent = `${activeInfo.full}${suffix} günü hangi derslerin var?`;
  }

  box.innerHTML = '';
  if (!state.courses.length) {
    box.append(el('div', { class: 'tip-empty', style: 'width:100%' }, 'Henüz ders bulunmuyor.'));
    return;
  }
  for (const c of state.courses) {
    const isSelected = selectedIds.has(c.id);
    box.append(el('button', {
      type: 'button',
      class: `schedule-chip${isSelected ? ' selected' : ''}`,
      style: `--chip-color:${c.color}`,
      'aria-pressed': String(isSelected),
      onclick: () => toggleScheduleCourse(scheduleActiveDay, c.id),
    },
    el('span', { class: 'schedule-chip-dot', 'aria-hidden': 'true' }),
    el('span', {}, c.name),
    isSelected ? el('span', { 'aria-hidden': 'true' }, '✓') : null));
  }
}

function openScheduleModal() {
  if (!canReadNotes()) return;
  closeSidebar();
  scheduleActiveDay = getTodayWeekday();
  renderScheduleModal();
  openModal('scheduleModal');
}

$('sidebarScheduleBtn')?.addEventListener('click', openScheduleModal);
$('scheduleClearDayBtn')?.addEventListener('click', () => {
  const map = loadSchedule();
  delete map[scheduleActiveDay];
  saveSchedule(map);
  renderScheduleModal();
  renderCourses();
  toast('Seçili günün dersleri temizlendi.');
});

// ---- Paket 5: Yapay Zeka Çalışma Asistanı (Gemini) ----
let aiScope = 'page'; // 'page' | 'doc'
let aiBusy = false;
let aiStatusCache = null; // { configured: boolean, model: string } | null
let aiChatHistory = []; // [{ role: 'user'|'model', text: string }]
let aiRenderedDocKey = null;

function resetAiAuthState() {
  aiStatusCache = null;
  aiChatHistory = [];
  aiRenderedDocKey = null;
  toggleAiDrawer(false);
}

async function aiApiFetch(url, options = {}) {
  const token = typeof auth.currentUser?.getIdToken === 'function'
    ? await auth.currentUser.getIdToken()
    : (typeof state.user?.getIdToken === 'function' ? await state.user.getIdToken() : '');
  if (!token) {
    throw new Error('Oturum doğrulanamadı. Lütfen yeniden giriş yap.');
  }
  const headers = {
    ...(options.headers || {}),
    Authorization: `Bearer ${token}`,
  };
  const resp = await fetch(url, { ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data.error || `İstek başarısız (HTTP ${resp.status}).`);
    err.status = resp.status;
    err.code = data.code || '';
    throw err;
  }
  return data;
}

async function refreshAiStatus(force = false) {
  if (!canReadNotes()) return { configured: false, model: 'gemini-3.5-flash-lite' };
  if (!force && aiStatusCache) return aiStatusCache;
  if (!navigator.onLine) return aiStatusCache || { configured: false, model: 'gemini-3.5-flash-lite', offline: true };
  try {
    const data = await aiApiFetch('/api/ai/status');
    aiStatusCache = { configured: Boolean(data.configured), model: data.model || 'gemini-3.5-flash-lite' };
    return aiStatusCache;
  } catch {
    return aiStatusCache || { configured: false, model: 'gemini-3.5-flash-lite' };
  }
}

function updateAiContextBadge() {
  const badge = $('aiContextBadge');
  if (!badge) return;
  if (!currentViewerDoc) {
    badge.textContent = '';
    return;
  }
  const cur = currentViewerDoc.currentPage || 1;
  const tot = currentViewerDoc.totalPages || 1;
  if (aiScope === 'page') {
    badge.textContent = currentViewerDoc.kind === 'images' ? `Fotoğraf ${cur}/${tot}` : `Sayfa ${cur}/${tot}`;
  } else {
    badge.textContent = currentViewerDoc.kind === 'images' ? `En fazla 3 sayfa` : `Tüm belge (${tot} s.)`;
  }
}

function setAiScope(scope) {
  aiScope = scope === 'doc' ? 'doc' : 'page';
  const pageBtn = $('aiScopePageBtn');
  const docBtn = $('aiScopeDocBtn');
  pageBtn?.classList.toggle('active', aiScope === 'page');
  pageBtn?.setAttribute('aria-selected', String(aiScope === 'page'));
  docBtn?.classList.toggle('active', aiScope === 'doc');
  docBtn?.setAttribute('aria-selected', String(aiScope === 'doc'));
  updateAiContextBadge();
}

function setAiBusy(busy) {
  aiBusy = busy;
  document.querySelectorAll('#aiQuickActions .ai-quick-btn').forEach((b) => { b.disabled = busy; });
  const sendBtn = $('aiChatSendBtn');
  const input = $('aiChatInput');
  if (sendBtn) sendBtn.disabled = busy;
  if (input) input.disabled = busy;
}

function renderAiWelcome(status) {
  const box = $('aiMessages');
  if (!box) return;
  box.innerHTML = '';
  const welcome = el('div', { class: 'ai-welcome-box' });
  if (status && !status.configured && !status.offline) {
    welcome.append(
      el('strong', {}, 'Yapay Zeka Asistanı Henüz Etkinleştirilmedi'),
      el('span', {}, state.isAdmin
        ? 'Ücretsiz Gemini API anahtarını bağlayarak özet, 5’li test, bilgi kartları ve soru-cevap özelliklerini tüm sınıf için açabilirsin.'
        : 'Yapay Zeka Çalışma Asistanı henüz yönetici tarafından etkinleştirilmedi.'),
    );
    if (state.isAdmin) {
      welcome.append(el('button', {
        type: 'button',
        class: 'btn small primary',
        onclick: () => openAiSettingsModal(),
      }, 'Gemini Anahtarını Bağla'));
    }
  } else {
    welcome.append(
      el('strong', {}, 'Açık notu birlikte çalışalım!'),
      el('span', {}, 'Yukarıdan tek tıkla özet, 5 soruluk mini test, çevrilebilir bilgi kartı veya sade anlatım isteyebilir; aşağıdan el yazısı dahil sayfa hakkında istediğini sorabilirsin.'),
    );
  }
  box.append(welcome);
}

function resetAiDrawerForDoc() {
  aiChatHistory = [];
  aiRenderedDocKey = currentViewerDoc?.docKey || null;
  setAiScope('page');
  renderAiWelcome(aiStatusCache);
}

async function toggleAiDrawer(force) {
  const drawer = $('viewerAiDrawer');
  const btn = $('viewerAiToggle');
  if (!drawer) return;
  const open = typeof force === 'boolean' ? force : !drawer.classList.contains('open');
  if (open) {
    if (!canReadNotes()) return;
    closeFloatingViewerPopovers();
    toggleBmDrawer(false);
    $('aiSettingsFromDrawerBtn')?.classList.toggle('hidden', !state.isAdmin);
    updateAiContextBadge();
    if (aiRenderedDocKey !== currentViewerDoc?.docKey) {
      resetAiDrawerForDoc();
    }
  }
  drawer.classList.toggle('open', open);
  drawer.setAttribute('aria-hidden', String(!open));
  btn?.classList.toggle('active', open);
  btn?.setAttribute('aria-pressed', String(open));
  if (open) {
    const st = await refreshAiStatus();
    if (!aiChatHistory.length && $('aiMessages')?.querySelector('.ai-welcome-box')) {
      renderAiWelcome(st);
    }
  }
}

// Güvenli DOM-tabanlı Markdown renderlayıcı (innerHTML yok — XSS sıfır)
function appendInlineMarkdown(parent, text) {
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) parent.append(document.createTextNode(text.slice(last, m.index)));
    const token = m[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parent.append(el('strong', {}, token.slice(2, -2)));
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parent.append(el('code', {}, token.slice(1, -1)));
    }
    last = regex.lastIndex;
  }
  if (last < text.length) parent.append(document.createTextNode(text.slice(last)));
}

function renderAiMarkdown(mdText) {
  const wrap = el('div', { class: 'ai-md' });
  const lines = String(mdText || '').replace(/\r\n/g, '\n').split('\n');
  let listEl = null;
  let listType = '';

  const flushList = () => {
    if (listEl) {
      wrap.append(listEl);
      listEl = null;
      listType = '';
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const h = el('h4', {});
      appendInlineMarkdown(h, headingMatch[1]);
      wrap.append(h);
      continue;
    }
    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== 'ul') {
        flushList();
        listEl = el('ul', {});
        listType = 'ul';
      }
      const li = el('li', {});
      appendInlineMarkdown(li, ulMatch[1]);
      listEl.append(li);
      continue;
    }
    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (listType !== 'ol') {
        flushList();
        listEl = el('ol', {});
        listType = 'ol';
      }
      const li = el('li', {});
      appendInlineMarkdown(li, olMatch[1]);
      listEl.append(li);
      continue;
    }
    flushList();
    const p = el('p', {});
    appendInlineMarkdown(p, line);
    wrap.append(p);
  }
  flushList();
  return wrap;
}

// İnteraktif 5 Soruluk Mini Quiz Kartları
function renderAiQuizCard(questions) {
  const wrap = el('div', { class: 'ai-quiz-wrap' });
  let answered = 0;
  let correct = 0;
  const scoreTxt = el('span', {}, `Skor: 0 / ${questions.length}`);
  const progTxt = el('span', {}, `0 / ${questions.length} çözüldü`);
  wrap.append(el('div', { class: 'ai-quiz-score' }, scoreTxt, progTxt));

  const letters = ['A', 'B', 'C', 'D'];
  questions.forEach((item, qIdx) => {
    const card = el('div', { class: 'ai-quiz-card' });
    card.append(el('div', { class: 'ai-quiz-q' }, `${qIdx + 1}. ${item.q}`));
    const optsBox = el('div', { class: 'ai-quiz-opts' });
    const expBox = el('div', { class: 'ai-quiz-exp hidden' }, item.explanation || '');
    let locked = false;

    const btns = item.options.map((optText, oIdx) => {
      const b = el('button', {
        type: 'button',
        class: 'ai-quiz-opt',
        onclick: () => {
          if (locked) return;
          locked = true;
          answered++;
          if (oIdx === item.correctIndex) {
            correct++;
            b.classList.add('correct');
          } else {
            b.classList.add('wrong');
            if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('correct');
          }
          btns.forEach((x) => { x.disabled = true; });
          if (item.explanation) expBox.classList.remove('hidden');
          scoreTxt.textContent = `Skor: ${correct} / ${questions.length}`;
          progTxt.textContent = `${answered} / ${questions.length} çözüldü`;
        },
      }, el('strong', {}, `${letters[oIdx] || oIdx + 1})`), el('span', {}, optText));
      optsBox.append(b);
      return b;
    });

    card.append(optsBox, expBox);
    wrap.append(card);
  });

  return wrap;
}

// 3D Çevrilebilir Bilgi Kartları (Flashcard Destesi)
function renderAiFlashcardDeck(cards) {
  let idx = 0;
  let flipped = false;
  const deck = el('div', { class: 'ai-fc-deck' });
  const frontText = el('div', { class: 'ai-fc-text' });
  const backText = el('div', { class: 'ai-fc-text' });
  const counter = el('span', { class: 'ai-fc-counter' });

  const cardBtn = el('button', {
    type: 'button',
    class: 'ai-fc-card',
    'aria-label': 'Kartı çevir',
    onclick: () => {
      flipped = !flipped;
      cardBtn.classList.toggle('flipped', flipped);
    },
  },
  el('div', { class: 'ai-fc-face ai-fc-front' },
    el('span', { class: 'ai-fc-label' }, 'Soru / Kavram'),
    frontText,
    el('span', { class: 'ai-fc-hint' }, 'Cevabı görmek için dokun')),
  el('div', { class: 'ai-fc-face ai-fc-back' },
    el('span', { class: 'ai-fc-label' }, 'Cevap'),
    backText,
    el('span', { class: 'ai-fc-hint' }, 'Ön yüze dönmek için dokun')));

  const updateCard = () => {
    const c = cards[idx] || { front: '', back: '' };
    flipped = false;
    cardBtn.classList.remove('flipped');
    frontText.textContent = c.front;
    backText.textContent = c.back;
    counter.textContent = `${idx + 1} / ${cards.length}`;
  };

  const prevBtn = el('button', {
    type: 'button',
    class: 'btn small viewer-dl',
    onclick: () => { idx = (idx - 1 + cards.length) % cards.length; updateCard(); },
  }, '← Önceki');
  const nextBtn = el('button', {
    type: 'button',
    class: 'btn small viewer-dl',
    onclick: () => { idx = (idx + 1) % cards.length; updateCard(); },
  }, 'Sonraki →');

  updateCard();
  deck.append(
    el('div', { class: 'ai-fc-stage' }, cardBtn),
    el('div', { class: 'ai-fc-nav' }, prevBtn, counter, nextBtn),
  );
  return deck;
}

// PDF veya Fotoğraf sayfasını sıkıştırılmış JPEG base64'e dönüştür (el yazısı/görsel okuma)
async function renderPdfPageToJpegBase64(pageNum) {
  if (!currentPdf) return null;
  const page = await currentPdf.getPage(pageNum);
  const canvas = document.createElement('canvas');
  try {
    const baseVp = page.getViewport({ scale: 1 });
    const targetWidth = Math.min(1280, Math.max(760, baseVp.width * 1.5));
    const scale = targetWidth / baseVp.width;
    const vp = page.getViewport({ scale });
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    return { mimeType: 'image/jpeg', data: dataUrl.split(',')[1] };
  } finally {
    releaseCanvasMemory(canvas);
    page.cleanup?.();
  }
}

async function compressImageBlobToJpegBase64(blob) {
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  try {
    const maxDim = 1280;
    const ratio = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * ratio));
    const h = Math.max(1, Math.round(bmp.height * ratio));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    return { mimeType: 'image/jpeg', data: dataUrl.split(',')[1] };
  } finally {
    releaseCanvasMemory(canvas);
    bmp.close?.();
  }
}

async function extractViewerAiContext(scope) {
  if (!currentViewerDoc) throw new Error('Açık bir ders notu bulunamadı.');
  const curPage = Math.max(1, currentViewerDoc.currentPage || 1);
  const totalPages = Math.max(1, currentViewerDoc.totalPages || 1);
  const courseName = courseById(currentViewerDoc.courseId)?.name || 'Genel';

  // Fotoğraf / PNG notları: doğrudan görsel gönder
  if (currentViewerDoc.kind === 'images' && currentImages.length) {
    const indices = scope === 'page'
      ? [Math.min(currentImages.length - 1, curPage - 1)]
      : [curPage - 2, curPage - 1, curPage]
        .filter((i) => i >= 0 && i < currentImages.length)
        .slice(0, 3);
    const images = [];
    for (const i of indices) {
      const encoded = await compressImageBlobToJpegBase64(currentImages[i].blob);
      if (encoded) images.push(encoded);
    }
    const pageLabel = indices.length === 1
      ? `Sayfa ${indices[0] + 1}/${totalPages} (Görsel)`
      : `Sayfa ${indices[0] + 1}–${indices[indices.length - 1] + 1}/${totalPages} (Görsel)`;
    return { docTitle: currentViewerDoc.title, courseName, pageLabel, text: '', images, usedVision: true };
  }

  // PDF notları ve kitapları: önce seçilebilir metni çek, el yazısı/taramaysa görsel ekle
  if (!currentPdf) throw new Error('PDF henüz yüklenmedi, lütfen bir saniye bekle.');

  if (scope === 'page') {
    const page = await currentPdf.getPage(curPage);
    const tc = await page.getTextContent();
    const pageText = (tc.items || []).map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
    if (pageText.length >= 40) {
      return {
        docTitle: currentViewerDoc.title,
        courseName,
        pageLabel: `Sayfa ${curPage}/${totalPages}`,
        text: `[Sayfa ${curPage}]\n${pageText.slice(0, 28000)}`,
        images: [],
        usedVision: false,
      };
    }
    const img = await renderPdfPageToJpegBase64(curPage);
    return {
      docTitle: currentViewerDoc.title,
      courseName,
      pageLabel: `Sayfa ${curPage}/${totalPages} (Görsel okuma)`,
      text: pageText,
      images: img ? [img] : [],
      usedVision: true,
    };
  }

  // scope === 'doc'
  const maxPages = Math.min(totalPages, 25);
  const chunks = [];
  let totalChars = 0;
  for (let p = 1; p <= maxPages && totalChars < 28000; p++) {
    const page = await currentPdf.getPage(p);
    const tc = await page.getTextContent();
    const str = (tc.items || []).map((it) => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
    if (str) {
      const block = `[Sayfa ${p}]\n${str}`;
      chunks.push(block);
      totalChars += block.length;
    }
  }
  const combined = chunks.join('\n\n').slice(0, 28000);
  if (combined.length >= 60) {
    return {
      docTitle: currentViewerDoc.title,
      courseName,
      pageLabel: totalPages > maxPages ? `İlk ${maxPages}/${totalPages} sayfa` : `Tüm belge (${totalPages} sayfa)`,
      text: combined,
      images: [],
      usedVision: false,
    };
  }

  // Tamamen el yazısı / taranmış PDF: aktif sayfanın etrafından en fazla 3 sayfa görseli gönder
  const pagesToSnap = [curPage - 1, curPage, curPage + 1]
    .filter((p) => p >= 1 && p <= totalPages)
    .slice(0, 3);
  const images = [];
  for (const p of pagesToSnap) {
    const img = await renderPdfPageToJpegBase64(p);
    if (img) images.push(img);
  }
  return {
    docTitle: currentViewerDoc.title,
    courseName,
    pageLabel: `Sayfa ${pagesToSnap[0]}–${pagesToSnap[pagesToSnap.length - 1]}/${totalPages} (Görsel okuma)`,
    text: combined,
    images,
    usedVision: true,
  };
}

function appendAiMessage(node) {
  const box = $('aiMessages');
  if (!box) return;
  box.querySelector('.ai-welcome-box')?.remove();
  box.append(node);
  box.scrollTop = box.scrollHeight;
}

const AI_MODE_LABELS = {
  summary: '📝 Bu bölümün sınav odaklı özetini çıkar',
  quiz: '🧠 Bu bölümden 5 test sorusu hazırla',
  flashcards: '🃏 Bu bölümden bilgi kartları oluştur',
  explain: '💡 Bu konuyu sıfırdan basitçe anlat',
};

async function runAiStudy(mode, question = '') {
  if (aiBusy || !canReadNotes() || !currentViewerDoc) return;
  if (!navigator.onLine) {
    toast('Yapay Zeka Asistanı için internet bağlantısı gerekir.');
    return;
  }

  const userLabel = mode === 'chat' ? question : (AI_MODE_LABELS[mode] || 'Analiz et');
  appendAiMessage(el('div', { class: 'ai-msg user' }, userLabel));

  const loadingMsg = el('div', { class: 'ai-msg assistant' },
    el('div', { class: 'ai-loading' },
      el('span', { class: 'ai-dots', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')),
      el('span', {}, 'Not inceleniyor, yanıt hazırlanıyor…')));
  appendAiMessage(loadingMsg);
  setAiBusy(true);

  try {
    const ctx = await extractViewerAiContext(aiScope);
    const payload = {
      mode,
      docTitle: ctx.docTitle,
      courseName: ctx.courseName,
      pageLabel: ctx.pageLabel,
      text: ctx.text,
      images: ctx.images,
      question: mode === 'chat' ? question : '',
      history: mode === 'chat' ? aiChatHistory.slice(-6) : [],
    };
    const res = await aiApiFetch('/api/ai/study', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    aiStatusCache = { configured: true, model: res.model || 'gemini-3.5-flash-lite' };
    loadingMsg.innerHTML = '';

    const metaLeft = ctx.usedVision ? `${ctx.pageLabel}` : ctx.pageLabel;
    loadingMsg.append(el('div', { class: 'ai-msg-meta' },
      el('span', {}, `✨ Gemini · ${metaLeft}`),
      typeof res.remaining === 'number' ? el('span', { title: 'Saatlik kalan istek hakkın' }, `${res.remaining} hak`) : null));

    if (mode === 'quiz' && Array.isArray(res.quiz)) {
      loadingMsg.append(renderAiQuizCard(res.quiz));
    } else if (mode === 'flashcards' && Array.isArray(res.flashcards)) {
      loadingMsg.append(renderAiFlashcardDeck(res.flashcards));
    } else {
      const answerText = res.text || '';
      loadingMsg.append(renderAiMarkdown(answerText));
      aiChatHistory.push({ role: 'user', text: userLabel });
      aiChatHistory.push({ role: 'model', text: answerText.slice(0, 1200) });
      if (aiChatHistory.length > 10) aiChatHistory = aiChatHistory.slice(-10);
    }

    const box = $('aiMessages');
    if (box) box.scrollTop = box.scrollHeight;
  } catch (err) {
    loadingMsg.innerHTML = '';
    loadingMsg.classList.add('error');
    loadingMsg.append(document.createTextNode(err.message || 'Yapay zeka yanıtı alınamadı.'));
    if (err.code === 'AI_NOT_CONFIGURED' && state.isAdmin) {
      aiStatusCache = { configured: false, model: 'gemini-3.5-flash-lite' };
      loadingMsg.append(el('div', { style: 'margin-top:8px' },
        el('button', {
          type: 'button',
          class: 'btn small primary',
          onclick: () => openAiSettingsModal(),
        }, 'Gemini Anahtarını Bağla')));
    }
  } finally {
    setAiBusy(false);
  }
}

$('viewerAiToggle')?.addEventListener('click', () => toggleAiDrawer());
$('aiDrawerClose')?.addEventListener('click', () => toggleAiDrawer(false));
$('aiClearBtn')?.addEventListener('click', () => {
  aiChatHistory = [];
  renderAiWelcome(aiStatusCache);
});
$('aiScopePageBtn')?.addEventListener('click', () => setAiScope('page'));
$('aiScopeDocBtn')?.addEventListener('click', () => setAiScope('doc'));
document.querySelectorAll('#aiQuickActions .ai-quick-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.aiMode;
    if (mode) runAiStudy(mode);
  });
});
$('aiChatForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('aiChatInput');
  const q = (input?.value || '').trim();
  if (!q || aiBusy) return;
  if (input) input.value = '';
  runAiStudy('chat', q);
});

// Yönetici Yapay Zeka Ayarları Modalı
function renderAiSettingsStatus(cfg) {
  const pill = $('aiSettingsStatus');
  const delBtn = $('aiSettingsDeleteBtn');
  const keyInput = $('aiApiKeyInput');
  const modelSel = $('aiModelSelect');
  if (!pill) return;
  if (cfg?.configured) {
    pill.classList.add('ready');
    pill.textContent = `● Aktif · Anahtar: ${cfg.maskedKey || 'Kayıtlı'} (${cfg.model || 'gemini-3.5-flash-lite'})`;
    if (keyInput) keyInput.placeholder = 'Değiştirmek için yeni anahtar gir (boş bırakırsan mevcut korunur)';
    delBtn?.classList.toggle('hidden', cfg.source !== 'supabase');
  } else {
    pill.classList.remove('ready');
    pill.textContent = '○ Henüz Gemini API anahtarı bağlanmadı';
    if (keyInput) keyInput.placeholder = 'AIza…';
    delBtn?.classList.add('hidden');
  }
  if (modelSel && cfg?.model) modelSel.value = cfg.model;
}

async function openAiSettingsModal() {
  if (!state.isAdmin) return;
  closeSidebar();
  const errEl = $('aiSettingsError');
  errEl?.classList.add('hidden');
  const keyInput = $('aiApiKeyInput');
  if (keyInput) keyInput.value = '';
  const pill = $('aiSettingsStatus');
  if (pill) {
    pill.classList.remove('ready');
    pill.textContent = 'Durum kontrol ediliyor…';
  }
  $('aiSettingsDeleteBtn')?.classList.add('hidden');
  openModal('aiSettingsModal');

  try {
    const cfg = await aiApiFetch('/api/ai/config');
    renderAiSettingsStatus(cfg);
    aiStatusCache = { configured: Boolean(cfg.configured), model: cfg.model || 'gemini-3.5-flash-lite' };
  } catch (err) {
    if (pill) pill.textContent = 'Durum okunamadı';
    if (errEl) {
      errEl.textContent = err.message || 'Ayarlar yüklenemedi.';
      errEl.classList.remove('hidden');
    }
  }
}

$('sidebarAiSettingsBtn')?.addEventListener('click', openAiSettingsModal);
$('aiSettingsFromDrawerBtn')?.addEventListener('click', openAiSettingsModal);

$('aiSettingsForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.isAdmin) return;
  const errEl = $('aiSettingsError');
  errEl?.classList.add('hidden');
  const apiKey = ($('aiApiKeyInput')?.value || '').trim();
  const model = $('aiModelSelect')?.value || 'gemini-3.5-flash-lite';
  const btn = $('aiSettingsSubmitBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Doğrulanıyor…';
  }
  try {
    const res = await aiApiFetch('/api/ai/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, model }),
    });
    aiStatusCache = { configured: Boolean(res.configured), model: res.model || model };
    renderAiSettingsStatus(res);
    if ($('aiApiKeyInput')) $('aiApiKeyInput').value = '';
    if ($('aiMessages')?.querySelector('.ai-welcome-box')) renderAiWelcome(aiStatusCache);
    closeModal('aiSettingsModal');
    toast('Gemini Çalışma Asistanı aktifleştirildi!');
  } catch (err) {
    if (errEl) {
      errEl.textContent = err.message || 'Kaydedilemedi.';
      errEl.classList.remove('hidden');
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Test Et & Kaydet';
    }
  }
});

$('aiSettingsDeleteBtn')?.addEventListener('click', async () => {
  if (!state.isAdmin) return;
  const btn = $('aiSettingsDeleteBtn');
  if (btn) btn.disabled = true;
  try {
    const res = await aiApiFetch('/api/ai/config', { method: 'DELETE' });
    aiStatusCache = { configured: Boolean(res.configured), model: res.model || 'gemini-3.5-flash-lite' };
    renderAiSettingsStatus(res);
    if ($('aiMessages')?.querySelector('.ai-welcome-box')) renderAiWelcome(aiStatusCache);
    toast('Kayıtlı Gemini anahtarı kaldırıldı.');
  } catch (err) {
    toast('Anahtar kaldırılamadı: ' + (err.message || 'Hata'), 4000);
  } finally {
    if (btn) btn.disabled = false;
  }
});

// ---- PDF & Fotoğraf Üzerinde Kalem / Fosforlu Vurgulayıcı (Kişisel IndexedDB — Sıfır Kota) ----
let drawModeActive = false;
let drawTool = 'pen'; // 'pen' | 'highlighter' | 'eraser'
let drawColor = '#EF4444';
let drawSizeKey = 'md'; // 'sm' | 'md' | 'lg'
let currentDocAnnotations = {}; // { [pageStr]: Array<{ tool, color, widthNorm, pts: [x,y][] }> }
let drawDocKeyLoaded = null;
let drawUndoStack = [];
let drawSaveTimer = null;
let annotDbPromise = null;

const DRAW_PEN_WIDTHS = { sm: 0.0024, md: 0.0044, lg: 0.0076 };
const DRAW_HL_WIDTHS = { sm: 0.015, md: 0.024, lg: 0.036 };
const DRAW_ERASER_RADII = { sm: 0.014, md: 0.026, lg: 0.044 };
const DRAW_BAR_POS_KEY = 'dn_draw_bar_pos_v1';

let drawBarCollapsed = false;
let drawActiveFadeTimer = null;

function openAnnotationsDb() {
  if (annotDbPromise) return annotDbPromise;
  if (!('indexedDB' in window)) return Promise.resolve(null);
  annotDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open('ders-notlari-annotations-v1', 1);
      req.onupgradeneeded = () => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains('docs')) idb.createObjectStore('docs');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return annotDbPromise;
}

async function annotDbGet(docKey) {
  const idb = await openAnnotationsDb();
  if (!idb || !docKey) return null;
  return new Promise((resolve) => {
    try {
      const req = idb.transaction('docs', 'readonly').objectStore('docs').get(docKey);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

async function annotDbSet(docKey, pagesObj) {
  const idb = await openAnnotationsDb();
  if (!idb || !docKey) return;
  const hasAny = Object.values(pagesObj || {}).some((arr) => Array.isArray(arr) && arr.length > 0);
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction('docs', 'readwrite');
      const store = tx.objectStore('docs');
      if (hasAny) store.put({ pages: pagesObj, updatedAt: Date.now() }, docKey);
      else store.delete(docKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}

function scheduleAnnotationsSave() {
  if (!drawDocKeyLoaded) return;
  clearTimeout(drawSaveTimer);
  const key = drawDocKeyLoaded;
  drawSaveTimer = setTimeout(() => {
    annotDbSet(key, currentDocAnnotations);
  }, 260);
}

function flushAnnotationsNow() {
  if (!drawDocKeyLoaded) return;
  clearTimeout(drawSaveTimer);
  annotDbSet(drawDocKeyLoaded, currentDocAnnotations);
}

async function loadAnnotationsForCurrentDoc(docKey) {
  drawDocKeyLoaded = docKey || null;
  currentDocAnnotations = {};
  drawUndoStack = [];
  updateDrawUndoUI();
  if (!docKey) return;
  const saved = await annotDbGet(docKey);
  if (drawDocKeyLoaded !== docKey) return;
  if (saved?.pages && typeof saved.pages === 'object') {
    currentDocAnnotations = saved.pages;
    requestAnimationFrame(syncAllDrawCanvases);
  }
}

function updateDrawUndoUI() {
  const btn = $('drawUndoBtn');
  if (btn) btn.disabled = drawUndoStack.length === 0;
}

function pushDrawUndo(entry) {
  drawUndoStack.push(entry);
  if (drawUndoStack.length > 40) drawUndoStack.shift();
  updateDrawUndoUI();
}

function setViewerActivelyDrawing(active) {
  const viewer = $('viewer');
  if (!viewer) return;
  clearTimeout(drawActiveFadeTimer);
  if (active) {
    viewer.classList.add('is-drawing');
  } else {
    drawActiveFadeTimer = setTimeout(() => {
      viewer.classList.remove('is-drawing');
    }, 180);
  }
}

function clampDrawBarToStage() {
  const bar = $('viewerDrawBar');
  const stage = document.querySelector('.viewer-stage');
  if (!bar || !stage || !bar.classList.contains('positioned')) return;
  const stageW = stage.clientWidth;
  const stageH = stage.clientHeight;
  if (stageW < 40 || stageH < 40) return;
  const barW = bar.offsetWidth || 120;
  const barH = bar.offsetHeight || 44;
  const curLeft = parseFloat(bar.style.left) || 8;
  const curTop = parseFloat(bar.style.top) || 12;
  const clampedLeft = Math.max(8, Math.min(Math.max(8, stageW - barW - 8), curLeft));
  const clampedTop = Math.max(8, Math.min(Math.max(8, stageH - barH - 8), curTop));
  bar.style.left = `${Math.round(clampedLeft)}px`;
  bar.style.top = `${Math.round(clampedTop)}px`;
}

function applySavedDrawBarPosition() {
  const bar = $('viewerDrawBar');
  if (!bar) return;
  try {
    const raw = localStorage.getItem(DRAW_BAR_POS_KEY);
    if (!raw) return;
    const pos = JSON.parse(raw);
    if (typeof pos?.x === 'number' && typeof pos?.y === 'number') {
      bar.classList.add('positioned');
      bar.style.left = `${Math.round(pos.x)}px`;
      bar.style.top = `${Math.round(pos.y)}px`;
      requestAnimationFrame(clampDrawBarToStage);
    }
  } catch { /* ignore */ }
}

function updateDrawToolbarUI() {
  const viewer = $('viewer');
  const bar = $('viewerDrawBar');
  const toggleBtn = $('viewerDrawToggle');
  const collapseBtn = $('drawCollapseBtn');
  const swatch = $('drawActiveSwatch');

  viewer?.classList.toggle('draw-mode', drawModeActive);
  viewer?.classList.toggle('draw-eraser', drawModeActive && drawTool === 'eraser');
  bar?.classList.toggle('open', drawModeActive);
  bar?.classList.toggle('collapsed', drawBarCollapsed);
  bar?.setAttribute('aria-hidden', String(!drawModeActive));
  toggleBtn?.classList.toggle('active', drawModeActive);
  toggleBtn?.setAttribute('aria-pressed', String(drawModeActive));
  collapseBtn?.setAttribute('aria-expanded', String(!drawBarCollapsed));
  if (swatch) {
    swatch.style.setProperty('--dc', drawTool === 'eraser' ? '#E2E8F0' : drawColor);
  }

  document.querySelectorAll('#viewerDrawBar .draw-tool-btn').forEach((b) => {
    const act = b.dataset.drawTool === drawTool;
    b.classList.toggle('active', act);
    b.setAttribute('aria-pressed', String(act));
  });
  document.querySelectorAll('#drawColorGroup .draw-color-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.drawColor === drawColor);
  });
  document.querySelectorAll('#drawSizeGroup .draw-size-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.drawSize === drawSizeKey);
  });
  updateDrawUndoUI();
}

function toggleDrawMode(force) {
  const next = typeof force === 'boolean' ? force : !drawModeActive;
  if (next && !currentViewerDoc) return;
  drawModeActive = next;
  if (drawModeActive) {
    closeFloatingViewerPopovers();
    closeViewerSearch();
    syncAllDrawCanvases();
    applySavedDrawBarPosition();
    requestAnimationFrame(clampDrawBarToStage);
  } else {
    clearTimeout(drawActiveFadeTimer);
    $('viewer')?.classList.remove('is-drawing');
    syncAllDrawCanvases();
  }
  updateDrawToolbarUI();
}

function getPageDrawCanvas(pageNum, createIfMissing = false) {
  const wrap = viewerPageWraps[pageNum - 1];
  if (!wrap) return null;
  let canvas = wrap.querySelector('.viewer-draw-canvas');
  if (!canvas && createIfMissing) {
    canvas = el('canvas', { class: 'viewer-draw-canvas', 'data-page': String(pageNum) });
    attachDrawCanvasEvents(canvas, pageNum);
    const bmBtn = wrap.querySelector('.page-bm-btn');
    if (bmBtn) wrap.insertBefore(canvas, bmBtn);
    else wrap.append(canvas);
  }
  return canvas;
}

function releaseDrawCanvasForPage(pageNum) {
  const wrap = viewerPageWraps[pageNum - 1];
  const canvas = wrap?.querySelector('.viewer-draw-canvas');
  if (!canvas) return;
  releaseCanvasMemory(canvas);
  canvas.remove();
}

function renderStrokeOnCtx(ctx, stroke, w, h) {
  const pts = stroke?.pts;
  if (!pts || !pts.length) return;
  const lineWidth = Math.max(1.5, (stroke.widthNorm || 0.004) * w);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke.color || '#EF4444';
  ctx.fillStyle = stroke.color || '#EF4444';
  if (stroke.tool === 'highlighter') {
    ctx.globalAlpha = 0.36;
  } else {
    ctx.globalAlpha = 0.94;
  }

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0][0] * w, pts[0][1] * h, lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = ((pts[i][0] + pts[i + 1][0]) * 0.5) * w;
    const midY = ((pts[i][1] + pts[i + 1][1]) * 0.5) * h;
    ctx.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0] * w, last[1] * h);
  ctx.stroke();
  ctx.restore();
}

function syncDrawCanvasForPage(pageNum, activeStroke = null) {
  const wrap = viewerPageWraps[pageNum - 1];
  if (!wrap) return;

  if (!isPageInActiveWindow(pageNum)) {
    releaseDrawCanvasForPage(pageNum);
    return;
  }

  const strokes = currentDocAnnotations[String(pageNum)] || [];
  const needsCanvas = drawModeActive || strokes.length > 0 || Boolean(activeStroke);
  if (!needsCanvas) {
    releaseDrawCanvasForPage(pageNum);
    return;
  }

  const cssW = Math.round(wrap.clientWidth);
  const cssH = Math.round(wrap.clientHeight);
  if (cssW < 10 || cssH < 10) return;

  const canvas = getPageDrawCanvas(pageNum, true);
  if (!canvas) return;

  const isCompact = isMobileOrTabletDevice();
  const maxDpr = isCompact
    ? Math.min(window.devicePixelRatio || 1, 1.5)
    : Math.min(window.devicePixelRatio || 1, 2);
  const maxPixels = isCompact ? 2_200_000 : 4_200_000;
  const budgetDpr = Math.sqrt(maxPixels / Math.max(1, cssW * cssH));
  const effDpr = Math.max(0.75, Math.min(maxDpr, budgetDpr));

  const targetW = Math.max(1, Math.round(cssW * effDpr));
  const targetH = Math.max(1, Math.round(cssH * effDpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(effDpr, 0, 0, effDpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  for (const s of strokes) {
    renderStrokeOnCtx(ctx, s, cssW, cssH);
  }
  if (activeStroke) {
    renderStrokeOnCtx(ctx, activeStroke, cssW, cssH);
  }
}

function syncAllDrawCanvases() {
  if (!viewerPageWraps.length) return;
  // Aktif pencere dışındaki çizim canvas'larını anında serbest bırak
  document.querySelectorAll('#pages .viewer-draw-canvas').forEach((c) => {
    const p = Number(c.dataset.page);
    if (!isPageInActiveWindow(p)) releaseDrawCanvasForPage(p);
  });
  const start = Math.max(1, viewerWindowStart);
  const end = Math.min(viewerPageWraps.length, viewerWindowEnd);
  for (let p = start; p <= end; p++) {
    syncDrawCanvasForPage(p);
  }
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - ax) ** 2 + (py - ay) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

function eraseAreaAtSegment(pageNum, x0, y0, x1, y1, aspectRatio) {
  const key = String(pageNum);
  const strokes = currentDocAnnotations[key];
  if (!strokes || !strokes.length) return false;

  const baseRadius = DRAW_ERASER_RADII[drawSizeKey] || DRAW_ERASER_RADII.md;
  const ax = x0;
  const ay = y0 * aspectRatio;
  const bx = x1;
  const by = y1 * aspectRatio;
  const step = Math.max(0.004, baseRadius * 0.42);

  let modified = false;
  const nextStrokes = [];

  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    const pts = s.pts || [];
    if (!pts.length) continue;

    const hitR = baseRadius + (s.widthNorm || 0.004) * 0.35;
    const hitRSq = hitR * hitR;

    const minEx = Math.min(ax, bx) - hitR;
    const maxEx = Math.max(ax, bx) + hitR;
    const minEy = Math.min(ay, by) - hitR;
    const maxEy = Math.max(ay, by) + hitR;

    let sMinX = Infinity, sMaxX = -Infinity, sMinY = Infinity, sMaxY = -Infinity;
    for (let j = 0; j < pts.length; j++) {
      const px = pts[j][0];
      const py = pts[j][1] * aspectRatio;
      if (px < sMinX) sMinX = px;
      if (px > sMaxX) sMaxX = px;
      if (py < sMinY) sMinY = py;
      if (py > sMaxY) sMaxY = py;
    }
    if (sMaxX < minEx || sMinX > maxEx || sMaxY < minEy || sMinY > maxEy) {
      nextStrokes.push(s);
      continue;
    }

    if (pts.length === 1) {
      if (pointToSegmentDistSq(pts[0][0], pts[0][1] * aspectRatio, ax, ay, bx, by) <= hitRSq) {
        modified = true;
      } else {
        nextStrokes.push(s);
      }
      continue;
    }

    // Uzun düz segmentleri alt noktalara böl ki silgi çizginin ortasından temizce kesebilsin
    const dense = [pts[0]];
    for (let j = 0; j < pts.length - 1; j++) {
      const p0 = pts[j];
      const p1 = pts[j + 1];
      const dx = p1[0] - p0[0];
      const dy = (p1[1] - p0[1]) * aspectRatio;
      const dist = Math.hypot(dx, dy);
      if (dist > step) {
        const segs = Math.min(80, Math.ceil(dist / step));
        for (let k = 1; k < segs; k++) {
          const t = k / segs;
          dense.push([
            Math.round((p0[0] + (p1[0] - p0[0]) * t) * 10000) / 10000,
            Math.round((p0[1] + (p1[1] - p0[1]) * t) * 10000) / 10000,
          ]);
        }
      }
      dense.push(p1);
    }

    let strokeTouched = false;
    const runs = [];
    let currentRun = [];

    for (let j = 0; j < dense.length; j++) {
      const p = dense[j];
      const hit = pointToSegmentDistSq(p[0], p[1] * aspectRatio, ax, ay, bx, by) <= hitRSq;
      if (hit) {
        strokeTouched = true;
        if (currentRun.length >= 2) runs.push(currentRun);
        currentRun = [];
      } else {
        currentRun.push(p);
      }
    }
    if (currentRun.length >= 2) runs.push(currentRun);

    if (!strokeTouched) {
      nextStrokes.push(s);
    } else {
      modified = true;
      for (const run of runs) {
        nextStrokes.push({
          tool: s.tool,
          color: s.color,
          widthNorm: s.widthNorm,
          pts: run,
        });
      }
    }
  }

  if (modified) {
    currentDocAnnotations[key] = nextStrokes;
    syncDrawCanvasForPage(pageNum);
  }
  return modified;
}

function attachDrawCanvasEvents(canvas, pageNum) {
  let activePointerId = null;
  let activeStroke = null;
  let lastPt = null;
  let eraseBeforeSnapshot = null;
  let eraseDidModify = false;

  const getNormPt = (e) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000, ratio: rect.height / rect.width };
  };

  const isAllowedDrawPointer = (e) => e.pointerType === 'mouse' || e.pointerType === 'pen';

  const hasStylusTouch = (e) => {
    const list = e.changedTouches || e.touches;
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      if (list[i].touchType === 'stylus') return true;
    }
    return false;
  };

  // Tablette parmakla normal kaydırmaya izin ver, sadece kalem (Apple Pencil / S-Pen) ile kaymayı engelle
  canvas.addEventListener('touchstart', (e) => {
    if (!drawModeActive) return;
    if (activePointerId !== null || hasStylusTouch(e)) {
      e.preventDefault();
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    if (!drawModeActive) return;
    if (activePointerId !== null || hasStylusTouch(e)) {
      e.preventDefault();
    }
  }, { passive: false });

  canvas.addEventListener('pointerdown', (e) => {
    if (!drawModeActive) return;
    if (!isAllowedDrawPointer(e)) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    activePointerId = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    setViewerActivelyDrawing(true);

    const pt = getNormPt(e);
    if (!pt) return;
    if (drawTool === 'eraser') {
      const existing = currentDocAnnotations[String(pageNum)] || [];
      eraseBeforeSnapshot = existing.map((s) => ({
        tool: s.tool,
        color: s.color,
        widthNorm: s.widthNorm,
        pts: (s.pts || []).map((p) => [p[0], p[1]]),
      }));
      eraseDidModify = eraseAreaAtSegment(pageNum, pt.x, pt.y, pt.x, pt.y, pt.ratio);
      lastPt = pt;
      return;
    }

    const widthNorm = drawTool === 'highlighter'
      ? (DRAW_HL_WIDTHS[drawSizeKey] || DRAW_HL_WIDTHS.md)
      : (DRAW_PEN_WIDTHS[drawSizeKey] || DRAW_PEN_WIDTHS.md);
    activeStroke = {
      tool: drawTool,
      color: drawColor,
      widthNorm,
      pts: [[pt.x, pt.y]],
    };
    lastPt = pt;
    syncDrawCanvasForPage(pageNum, activeStroke);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawModeActive || activePointerId !== e.pointerId) return;
    e.preventDefault();
    const pt = getNormPt(e);
    if (!pt) return;

    if (drawTool === 'eraser') {
      const prev = lastPt || pt;
      if (eraseAreaAtSegment(pageNum, prev.x, prev.y, pt.x, pt.y, pt.ratio)) {
        eraseDidModify = true;
      }
      lastPt = pt;
      return;
    }
    if (!activeStroke) return;
    const dx = pt.x - (lastPt?.x ?? 0);
    const dy = pt.y - (lastPt?.y ?? 0);
    if (dx * dx + dy * dy < 0.000003) return;
    activeStroke.pts.push([pt.x, pt.y]);
    lastPt = pt;
    syncDrawCanvasForPage(pageNum, activeStroke);
  });

  const finishStroke = (e) => {
    if (activePointerId !== e.pointerId) return;
    activePointerId = null;
    setViewerActivelyDrawing(false);

    if (eraseBeforeSnapshot !== null) {
      if (eraseDidModify) {
        pushDrawUndo({ type: 'clear', page: pageNum, strokes: eraseBeforeSnapshot });
        scheduleAnnotationsSave();
      }
      eraseBeforeSnapshot = null;
      eraseDidModify = false;
      lastPt = null;
      return;
    }

    if (activeStroke && activeStroke.pts.length) {
      const key = String(pageNum);
      if (!Array.isArray(currentDocAnnotations[key])) currentDocAnnotations[key] = [];
      currentDocAnnotations[key].push(activeStroke);
      pushDrawUndo({ type: 'add', page: pageNum, stroke: activeStroke });
      scheduleAnnotationsSave();
    }
    activeStroke = null;
    lastPt = null;
    syncDrawCanvasForPage(pageNum);
  };

  canvas.addEventListener('pointerup', finishStroke);
  canvas.addEventListener('pointercancel', finishStroke);
}

function undoDrawAction() {
  const action = drawUndoStack.pop();
  updateDrawUndoUI();
  if (!action) return;
  const key = String(action.page);
  if (!Array.isArray(currentDocAnnotations[key])) currentDocAnnotations[key] = [];

  if (action.type === 'add') {
    const arr = currentDocAnnotations[key];
    const idx = arr.lastIndexOf(action.stroke);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.pop();
  } else if (action.type === 'erase') {
    const arr = currentDocAnnotations[key];
    const insertAt = Math.min(action.index, arr.length);
    arr.splice(insertAt, 0, action.stroke);
  } else if (action.type === 'clear') {
    currentDocAnnotations[key] = [...action.strokes];
  }

  syncDrawCanvasForPage(action.page);
  scheduleAnnotationsSave();
}

function clearCurrentPageDrawings() {
  const pageNum = currentViewerDoc?.currentPage || 1;
  const key = String(pageNum);
  const existing = currentDocAnnotations[key];
  if (!existing || !existing.length) {
    toast(`Sayfa ${pageNum} üzerinde temizlenecek çizim yok.`);
    return;
  }
  pushDrawUndo({ type: 'clear', page: pageNum, strokes: [...existing] });
  currentDocAnnotations[key] = [];
  syncDrawCanvasForPage(pageNum);
  scheduleAnnotationsSave();
  toast(`Sayfa ${pageNum} çizimleri temizlendi (Geri Al ile kurtarabilirsin).`);
}

function initDrawBarDrag() {
  const bar = $('viewerDrawBar');
  const handle = $('drawDragHandle');
  if (!bar || !handle) return;

  let dragPointerId = null;
  let offsetX = 0;
  let offsetY = 0;

  handle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const stage = document.querySelector('.viewer-stage');
    if (!stage) return;
    e.preventDefault();
    e.stopPropagation();
    dragPointerId = e.pointerId;
    handle.setPointerCapture?.(e.pointerId);

    const stageRect = stage.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const initLeft = barRect.left - stageRect.left;
    const initTop = barRect.top - stageRect.top;

    bar.classList.add('positioned', 'dragging');
    bar.style.left = `${Math.round(initLeft)}px`;
    bar.style.top = `${Math.round(initTop)}px`;

    offsetX = e.clientX - barRect.left;
    offsetY = e.clientY - barRect.top;
  });

  handle.addEventListener('pointermove', (e) => {
    if (dragPointerId !== e.pointerId) return;
    const stage = document.querySelector('.viewer-stage');
    if (!stage) return;
    e.preventDefault();
    const stageRect = stage.getBoundingClientRect();
    const maxLeft = Math.max(8, stage.clientWidth - (bar.offsetWidth || 120) - 8);
    const maxTop = Math.max(8, stage.clientHeight - (bar.offsetHeight || 44) - 8);
    const nextLeft = Math.max(8, Math.min(maxLeft, e.clientX - stageRect.left - offsetX));
    const nextTop = Math.max(8, Math.min(maxTop, e.clientY - stageRect.top - offsetY));
    bar.style.left = `${Math.round(nextLeft)}px`;
    bar.style.top = `${Math.round(nextTop)}px`;
  });

  const endDrag = (e) => {
    if (dragPointerId !== e.pointerId) return;
    dragPointerId = null;
    bar.classList.remove('dragging');
    try {
      const x = Math.round(parseFloat(bar.style.left) || 8);
      const y = Math.round(parseFloat(bar.style.top) || 12);
      localStorage.setItem(DRAW_BAR_POS_KEY, JSON.stringify({ x, y }));
    } catch { /* ignore */ }
  };

  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);
}

initDrawBarDrag();
window.addEventListener('resize', clampDrawBarToStage);

$('drawCollapseBtn')?.addEventListener('click', () => {
  drawBarCollapsed = !drawBarCollapsed;
  updateDrawToolbarUI();
  requestAnimationFrame(clampDrawBarToStage);
});

$('viewerDrawToggle')?.addEventListener('click', () => toggleDrawMode());
$('drawCloseBtn')?.addEventListener('click', () => toggleDrawMode(false));
$('drawUndoBtn')?.addEventListener('click', undoDrawAction);
$('drawClearPageBtn')?.addEventListener('click', clearCurrentPageDrawings);

document.querySelectorAll('#viewerDrawBar .draw-tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextTool = btn.dataset.drawTool || 'pen';
    drawTool = nextTool;
    if (drawTool === 'highlighter' && drawColor === '#111827') {
      drawColor = '#FACC15';
    }
    updateDrawToolbarUI();
  });
});

document.querySelectorAll('#drawColorGroup .draw-color-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    drawColor = btn.dataset.drawColor || '#EF4444';
    if (drawTool === 'eraser') drawTool = 'pen';
    updateDrawToolbarUI();
  });
});

document.querySelectorAll('#drawSizeGroup .draw-size-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    drawSizeKey = btn.dataset.drawSize || 'md';
    updateDrawToolbarUI();
  });
});

// ---- Paket 4: Depolama & Sistem Bakımı (Cihaz Önbelleği + Yönetici Yetim Parça Temizleyici) ----
let autoPruneScheduled = false;
let lastOrphanScan = null;

function formatMaintBytes(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function estimateCachedItemBytes(val) {
  if (!val) return 0;
  if (val instanceof Blob) return val.size;
  if (Array.isArray(val)) return val.reduce((acc, it) => acc + estimateCachedItemBytes(it), 0);
  if (typeof val === 'string') return val.length * 2;
  if (val instanceof ArrayBuffer) return val.byteLength;
  if (ArrayBuffer.isView(val)) return val.byteLength;
  return 0;
}

async function readStoreEntries(idb, storeName) {
  if (!idb || !idb.objectStoreNames.contains(storeName)) return [];
  return new Promise((resolve) => {
    try {
      const entries = [];
      const tx = idb.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          entries.push({ key: String(cursor.key), bytes: estimateCachedItemBytes(cursor.value) });
          cursor.continue();
        } else {
          resolve(entries);
        }
      };
      req.onerror = () => resolve(entries);
    } catch {
      resolve([]);
    }
  });
}

async function inspectDeviceCacheStats() {
  const cacheDb = await openCacheDb();
  const annotDb = await openAnnotationsDb();
  const [files, thumbs, annots] = await Promise.all([
    readStoreEntries(cacheDb, 'files'),
    readStoreEntries(cacheDb, 'thumbs'),
    readStoreEntries(annotDb, 'docs'),
  ]);

  const filesBytes = files.reduce((s, e) => s + e.bytes, 0);
  const thumbsBytes = thumbs.reduce((s, e) => s + e.bytes, 0);
  let quotaEstimate = null;
  try {
    if (navigator.storage?.estimate) {
      quotaEstimate = await navigator.storage.estimate();
    }
  } catch { /* ignore */ }

  return {
    filesCount: files.length,
    filesBytes,
    thumbsCount: thumbs.length,
    thumbsBytes,
    annotsCount: annots.length,
    quotaEstimate,
  };
}

async function refreshMaintenanceDeviceUI() {
  const filesEl = $('maintFilesStat');
  const thumbsEl = $('maintThumbsStat');
  const annotEl = $('maintAnnotStat');
  const badgeEl = $('maintQuotaBadge');
  const barWrap = $('maintQuotaBarWrap');
  const barFill = $('maintQuotaBarFill');
  if (!filesEl) return;

  try {
    const st = await inspectDeviceCacheStats();
    filesEl.textContent = st.filesCount ? `${st.filesCount} dosya · ${formatMaintBytes(st.filesBytes)}` : '0 dosya';
    thumbsEl.textContent = st.thumbsCount ? `${st.thumbsCount} kapak · ${formatMaintBytes(st.thumbsBytes)}` : '0 kapak';
    annotEl.textContent = st.annotsCount ? `${st.annotsCount} belgede kayıtlı` : 'Henüz yok';

    const totalAppBytes = st.filesBytes + st.thumbsBytes;
    if (badgeEl) {
      badgeEl.textContent = `Toplam ${formatMaintBytes(totalAppBytes)}`;
    }
    if (st.quotaEstimate?.quota && barWrap && barFill) {
      const used = Math.max(totalAppBytes, st.quotaEstimate.usage || 0);
      const pct = Math.min(100, Math.max(2, Math.round((used / st.quotaEstimate.quota) * 100)));
      barWrap.classList.remove('hidden');
      barFill.style.width = `${pct}%`;
    } else {
      barWrap?.classList.add('hidden');
    }
  } catch {
    if (badgeEl) badgeEl.textContent = 'Okunamadı';
  }
}

async function pruneStaleDeviceCache({ silent = false } = {}) {
  if (!state.notesLoaded || !state.booksLoaded) {
    if (!silent) toast('Not ve kitap listesi henüz yüklenmedi, birkaç saniye sonra tekrar dene.');
    return { removedFiles: 0, removedThumbs: 0, freedBytes: 0 };
  }

  const validNoteIds = new Set(state.notes.map((n) => n.id));
  const validBookIds = new Set(state.books.map((b) => b.id));

  const isKeyAlive = (key) => {
    if (key.startsWith('bookChunks:')) return validBookIds.has(key.slice('bookChunks:'.length));
    if (key.startsWith('book:')) return validBookIds.has(key.slice('book:'.length));
    return validNoteIds.has(key) || validBookIds.has(key);
  };

  const cacheDb = await openCacheDb();
  if (!cacheDb) return { removedFiles: 0, removedThumbs: 0, freedBytes: 0 };

  const [files, thumbs] = await Promise.all([
    readStoreEntries(cacheDb, 'files'),
    readStoreEntries(cacheDb, 'thumbs'),
  ]);

  let removedFiles = 0;
  let removedThumbs = 0;
  let freedBytes = 0;

  for (const item of files) {
    if (!isKeyAlive(item.key)) {
      await cacheDelete('files', item.key);
      state.pdfCache.delete(item.key);
      state.imagePagesCache.delete(item.key);
      removedFiles++;
      freedBytes += item.bytes;
    }
  }
  for (const item of thumbs) {
    if (!isKeyAlive(item.key)) {
      await cacheDelete('thumbs', item.key);
      state.thumbCache.delete(item.key);
      removedThumbs++;
      freedBytes += item.bytes;
    }
  }

  // Mobil/tablette önbellek aşırı şiştiyse (220 MB üstü) en büyük kullanılmayan dosyaları buda
  if (isMobileOrTabletDevice()) {
    const aliveFiles = files.filter((f) => isKeyAlive(f.key));
    let totalAliveBytes = aliveFiles.reduce((s, e) => s + e.bytes, 0);
    const SOFT_LIMIT = 220 * 1024 * 1024;
    if (totalAliveBytes > SOFT_LIMIT) {
      const sorted = [...aliveFiles].sort((a, b) => b.bytes - a.bytes);
      for (const item of sorted) {
        if (totalAliveBytes <= SOFT_LIMIT * 0.7) break;
        if (currentViewerDoc && (item.key === currentViewerDoc.id || item.key === `bookChunks:${currentViewerDoc.id}`)) continue;
        await cacheDelete('files', item.key);
        state.pdfCache.delete(item.key);
        removedFiles++;
        freedBytes += item.bytes;
        totalAliveBytes -= item.bytes;
      }
    }
  }

  if (!silent) {
    await refreshMaintenanceDeviceUI();
    if (removedFiles + removedThumbs === 0) {
      toast('Cihaz önbelleği zaten tertemiz, gereksiz dosya bulunamadı.');
    } else {
      toast(`${removedFiles} dosya ve ${removedThumbs} eski kapak temizlendi (${formatMaintBytes(freedBytes)} açıldı).`);
    }
  }
  return { removedFiles, removedThumbs, freedBytes };
}

function scheduleAutoCachePrune() {
  if (autoPruneScheduled) return;
  autoPruneScheduled = true;
  const run = () => { pruneStaleDeviceCache({ silent: true }).catch(() => {}); };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 5000 });
  } else {
    setTimeout(run, 3500);
  }
}

function renderAdminScanSummary(data) {
  const box = $('maintScanSummary');
  const cleanBtn = $('maintCleanupBtn');
  if (!box) return;
  lastOrphanScan = data;
  const totalOrphans = (data.orphanBookChunksCount || 0) + (data.orphanNoteChunksCount || 0);
  box.classList.toggle('has-orphans', totalOrphans > 0);
  box.classList.toggle('is-clean', totalOrphans === 0);
  if (cleanBtn) cleanBtn.disabled = totalOrphans === 0;

  if (totalOrphans === 0) {
    box.innerHTML = `<strong>Supabase temiz ✓</strong><br>Aktif ${data.booksCount} kitap (${data.totalBookChunks} dosya) ve ${data.notesCount} not (${data.totalNoteChunks} dosya) kontrol edildi. Yetim dosya bulunamadı.`;
    return;
  }

  const parts = [];
  if (data.orphanBookChunksCount > 0) {
    parts.push(`<strong>${data.orphanBookChunksCount}</strong> yetim kitap dosyası (~${formatMaintBytes(data.orphanBookBytes)})`);
  }
  if (data.orphanNoteChunksCount > 0) {
    parts.push(`<strong>${data.orphanNoteChunksCount}</strong> yetim not dosyası`);
  }
  const activeTxt = data.activeUploadsCount > 0 ? `<br><small>${data.activeUploadsCount} aktif yükleme oturumu korundu.</small>` : '';
  box.innerHTML = `Temizlenebilir yetim kayıt bulundu: ${parts.join(' ve ')}.${activeTxt}`;
}

async function runAdminOrphanScan() {
  if (!state.isAdmin) return;
  const scanBtn = $('maintScanBtn');
  const cleanBtn = $('maintCleanupBtn');
  const box = $('maintScanSummary');
  if (scanBtn) scanBtn.disabled = true;
  if (cleanBtn) cleanBtn.disabled = true;
  if (box) {
    box.classList.remove('has-orphans', 'is-clean');
    box.textContent = 'Supabase Storage dosyaları taranıyor…';
  }
  try {
    const res = await aiApiFetch('/api/admin/maintenance/scan');
    renderAdminScanSummary(res);
  } catch (err) {
    if (box) box.textContent = 'Tarama hatası: ' + (err.message || 'Sunucuya ulaşılamadı.');
    toast('Tarama yapılamadı: ' + (err.message || 'Hata'), 4000);
  } finally {
    if (scanBtn) scanBtn.disabled = false;
  }
}

async function runAdminOrphanCleanup() {
  if (!state.isAdmin || !lastOrphanScan) return;
  const totalOrphans = (lastOrphanScan.orphanBookChunksCount || 0) + (lastOrphanScan.orphanNoteChunksCount || 0);
  if (!totalOrphans) return;
  if (!window.confirm(`${totalOrphans} adet yetim kitap/not dosyası Supabase Storage'dan kalıcı olarak temizlenecek. Mevcut kayıtlı kitap ve notlara dokunulmaz. Devam edilsin mi?`)) {
    return;
  }
  const cleanBtn = $('maintCleanupBtn');
  const scanBtn = $('maintScanBtn');
  const box = $('maintScanSummary');
  if (cleanBtn) cleanBtn.disabled = true;
  if (scanBtn) scanBtn.disabled = true;
  if (box) box.textContent = 'Yetim dosyalar temizleniyor…';
  try {
    const res = await aiApiFetch('/api/admin/maintenance/cleanup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: 'all' }),
    });
    const totalDel = (res.deletedBookChunks || 0) + (res.deletedNoteChunks || 0);
    toast(`${totalDel} yetim dosya temizlendi${res.freedBytes ? ` (${formatMaintBytes(res.freedBytes)} yer açıldı)` : ''}!`);
    lastOrphanScan = null;
    if (box) {
      box.classList.remove('has-orphans');
      box.classList.add('is-clean');
      box.innerHTML = `<strong>Temizlik tamamlandı ✓</strong><br>${totalDel} yetim dosya Supabase Storage'dan başarıyla silindi.`;
    }
    if (scanBtn) scanBtn.disabled = false;
  } catch (err) {
    if (box) box.textContent = 'Temizleme hatası: ' + (err.message || 'İşlem başarısız.');
    toast('Temizleme başarısız: ' + (err.message || 'Hata'), 4000);
    if (scanBtn) scanBtn.disabled = false;
  }
}

function openMaintenanceModal() {
  if (!state.isAdmin) return;
  closeSidebar();
  const adminSec = $('maintAdminSection');
  adminSec?.classList.remove('hidden');
  openModal('maintenanceModal');
  refreshMaintenanceDeviceUI();
  if (state.isAdmin && !lastOrphanScan) {
    const box = $('maintScanSummary');
    if (box) {
      box.classList.remove('has-orphans', 'is-clean');
      box.textContent = 'Tarama yapmak için "Yetim Parçaları Tara" butonuna bas.';
    }
    if ($('maintCleanupBtn')) $('maintCleanupBtn').disabled = true;
  }
}

$('sidebarMaintenanceBtn')?.addEventListener('click', openMaintenanceModal);
$('maintPruneBtn')?.addEventListener('click', () => pruneStaleDeviceCache({ silent: false }));
$('maintClearCacheBtn')?.addEventListener('click', async () => {
  if (!window.confirm('Bu cihazda çevrimdışı kaydedilmiş PDF ve kapak önbelleği silinecek (kalem çizimlerin ve yer imlerin korunur). Devam edilsin mi?')) {
    return;
  }
  await cacheClearAll();
  state.pdfCache.clear();
  state.imagePagesCache.clear();
  state.thumbCache.clear();
  await refreshMaintenanceDeviceUI();
  toast('Cihaz dosya önbelleği temizlendi.');
});
$('maintScanBtn')?.addEventListener('click', runAdminOrphanScan);
$('maintCleanupBtn')?.addEventListener('click', runAdminOrphanCleanup);

// ---- iPhone & Mobil Akıllı Alt Gezinme Çubuğu ----
let lastMobNavScrollY = window.scrollY || 0;
let mobNavScrollRaf = 0;

function updateMobileBottomNavVisibility() {
  const nav = $('mobileBottomNav');
  if (!nav) return;
  const visible = canReadNotes();
  nav.classList.toggle('hidden', !visible);
  document.body.classList.toggle('has-mobile-nav', visible);
  const uploadNavBtn = $('mobNavUploadBtn');
  if (uploadNavBtn) {
    uploadNavBtn.style.opacity = canUploadNotes() ? '' : '0.45';
  }
  if (visible) syncMobileNavFromScroll();
}

function setMobileNavActive(tab) {
  document.querySelectorAll('#mobileBottomNav .mob-nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mobNav === tab);
  });
}

function syncMobileNavFromScroll() {
  if ($('sidebar')?.classList.contains('open')) {
    setMobileNavActive('courses');
    return;
  }
  const booksSec = $('booksSection');
  if (booksSec && !booksSec.classList.contains('hidden')) {
    const rect = booksSec.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.55) {
      setMobileNavActive('books');
      return;
    }
  }
  setMobileNavActive('notes');
}

function handleMobileNavScroll() {
  mobNavScrollRaf = 0;
  const nav = $('mobileBottomNav');
  if (!nav || nav.classList.contains('hidden')) return;
  if (window.innerWidth > 860) return;

  const curY = Math.max(0, window.scrollY || window.pageYOffset || 0);
  const delta = curY - lastMobNavScrollY;
  const nearBottom = (window.innerHeight + curY) >= (document.documentElement.scrollHeight - 36);

  if (curY < 64 || delta < -6 || nearBottom) {
    nav.classList.remove('nav-hidden');
  } else if (delta > 12 && curY > 96) {
    nav.classList.add('nav-hidden');
  }
  lastMobNavScrollY = curY;
  syncMobileNavFromScroll();
}

window.addEventListener('scroll', () => {
  if (mobNavScrollRaf || viewerActive) return;
  mobNavScrollRaf = requestAnimationFrame(handleMobileNavScroll);
}, { passive: true });

document.querySelectorAll('#mobileBottomNav .mob-nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.mobNav;
    const nav = $('mobileBottomNav');
    nav?.classList.remove('nav-hidden');

    if (tab === 'notes') {
      closeSidebar();
      if (state.selectedCourse !== 'all') selectCourse('all');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setMobileNavActive('notes');
    } else if (tab === 'books') {
      closeSidebar();
      const booksSec = $('booksSection');
      if (booksSec && !booksSec.classList.contains('hidden')) {
        booksSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setMobileNavActive('books');
      } else {
        toast('Henüz görüntülenecek kitap bulunmuyor.');
      }
    } else if (tab === 'upload') {
      closeSidebar();
      if (!canUploadNotes()) {
        toast('Not yüklemek için onaylı üye olmalısın.');
        return;
      }
      if (!state.courses.length) {
        toast('Önce bir ders eklenmeli.');
        return;
      }
      openUpload();
    } else if (tab === 'search') {
      closeSidebar();
      openCmdPalette();
    } else if (tab === 'courses') {
      if ($('sidebar')?.classList.contains('open')) closeSidebar();
      else openSidebar();
    }
  });
});

// ---- Sayfa Bazlı Soru-Cevap Çekmecesi (Notlar & Kitaplar) ----
let qaFilterMode = 'page'; // 'page' | 'all'
let qaItems = [];
let qaLoadedDocKey = null;
let qaLoading = false;

function getCurrentQaDocInfo() {
  if (!currentViewerDoc) return null;
  return {
    kind: currentViewerDoc.isBook ? 'book' : 'note',
    id: currentViewerDoc.id,
    docKey: currentViewerDoc.docKey,
    page: Math.max(1, currentViewerDoc.currentPage || 1),
  };
}

function updateQaBadgeCount() {
  const badge = $('viewerQaCount');
  if (!badge) return;
  const info = getCurrentQaDocInfo();
  if (!info || qaLoadedDocKey !== info.docKey || !qaItems.length) {
    badge.classList.add('hidden');
    badge.textContent = '0';
    return;
  }
  const pageCount = qaItems.filter((q) => q.page === info.page).length;
  const shown = pageCount > 0 ? pageCount : qaItems.length;
  badge.textContent = String(shown);
  badge.classList.remove('hidden');
}

function updateQaPageContext() {
  const info = getCurrentQaDocInfo();
  if (!info) return;
  if ($('qaPageBadge')) $('qaPageBadge').textContent = `Sayfa ${info.page}`;
  if ($('qaInput')) $('qaInput').placeholder = `Sayfa ${info.page} hakkında soru sor…`;
  updateQaBadgeCount();
  if ($('viewerQaDrawer')?.classList.contains('open') && qaFilterMode === 'page') {
    renderDocQa();
  }
}

function resetQaDrawerForDoc() {
  qaItems = [];
  qaLoadedDocKey = null;
  qaLoading = false;
  if ($('qaList')) $('qaList').innerHTML = '';
  if ($('qaInput')) $('qaInput').value = '';
  updateQaPageContext();
}

function setQaFilterMode(mode) {
  qaFilterMode = mode === 'all' ? 'all' : 'page';
  const isPage = qaFilterMode === 'page';
  $('qaFilterPageBtn')?.classList.toggle('active', isPage);
  $('qaFilterPageBtn')?.setAttribute('aria-selected', String(isPage));
  $('qaFilterAllBtn')?.classList.toggle('active', !isPage);
  $('qaFilterAllBtn')?.setAttribute('aria-selected', String(!isPage));
  renderDocQa();
}

function toggleQaDrawer(force) {
  const drawer = $('viewerQaDrawer');
  const btn = $('viewerQaToggle');
  if (!drawer) return;
  const open = typeof force === 'boolean' ? force : !drawer.classList.contains('open');
  if (open) {
    if (!currentViewerDoc) return;
    closeFloatingViewerPopovers();
    toggleBmDrawer(false);
    if (typeof toggleAiDrawer === 'function') toggleAiDrawer(false);
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    btn?.classList.add('active');
    btn?.setAttribute('aria-pressed', 'true');
    updateQaPageContext();
    loadDocQa(false);
  } else {
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    btn?.classList.remove('active');
    btn?.setAttribute('aria-pressed', 'false');
  }
}

async function loadDocQa(forceRefresh = false) {
  const info = getCurrentQaDocInfo();
  if (!info || !canReadNotes()) return;
  if (!forceRefresh && qaLoadedDocKey === info.docKey && !qaLoading) {
    renderDocQa();
    return;
  }
  qaLoading = true;
  const list = $('qaList');
  if (list && !qaItems.length) {
    list.innerHTML = '<div class="qa-empty">Sorular yükleniyor…</div>';
  }
  try {
    const res = await bookApiFetch(`/api/qa/${info.kind}/${encodeURIComponent(info.id)}`, { timeoutMs: 20000 });
    if (getCurrentQaDocInfo()?.docKey !== info.docKey) return;
    qaItems = Array.isArray(res.items) ? res.items : [];
    qaLoadedDocKey = info.docKey;
    updateQaBadgeCount();
    renderDocQa();
  } catch (err) {
    if (list) list.innerHTML = `<div class="qa-empty">Sorular yüklenemedi: ${escapeHtml(err?.message || 'Hata')}</div>`;
  } finally {
    qaLoading = false;
  }
}

function renderDocQa() {
  const list = $('qaList');
  const info = getCurrentQaDocInfo();
  if (!list || !info) return;
  list.innerHTML = '';

  const filtered = qaFilterMode === 'page'
    ? qaItems.filter((q) => q.page === info.page)
    : qaItems;

  if (!filtered.length) {
    const emptyMsg = qaFilterMode === 'page'
      ? `Sayfa ${info.page} için henüz soru sorulmamış. Takıldığın yeri aşağıdan sor, arkadaşların cevaplasın!`
      : 'Bu belgede henüz soru yok. İlk soruyu aşağıdan sorabilirsin!';
    list.append(el('div', { class: 'qa-empty' }, emptyMsg));
    return;
  }

  const myUid = auth.currentUser?.uid || '';
  for (const q of filtered) {
    const canDelQ = state.isAdmin || (myUid && q.ownerId === myUid);
    const pageChip = el('button', {
      type: 'button',
      class: 'qa-page-chip',
      title: `Sayfa ${q.page}’e git`,
      onclick: () => scrollToPage(q.page, true, { pulse: true }),
    }, `Sayfa ${q.page}`);

    const head = el('div', { class: 'qa-card-head' },
      el('div', { class: 'qa-card-meta' },
        pageChip,
        el('span', { class: 'qa-author' }, q.authorName || 'Üye'),
        el('span', {}, `· ${formatRelativeTimeTr(q.createdAtMs)}`)),
      canDelQ ? el('button', {
        type: 'button',
        class: 'qa-del-btn',
        title: 'Soruyu sil',
        onclick: async () => {
          if (!window.confirm('Bu soru silinsin mi?')) return;
          try {
            await bookApiFetch(`/api/qa/${info.kind}/${encodeURIComponent(info.id)}/${encodeURIComponent(q.id)}`, { method: 'DELETE', timeoutMs: 15000 });
            qaItems = qaItems.filter((x) => x.id !== q.id);
            updateQaBadgeCount();
            renderDocQa();
          } catch (err) {
            toast('Silinemedi: ' + (err?.message || 'Hata'), 4000);
          }
        },
      }, 'Sil') : null);

    const repliesWrap = el('div', { class: 'qa-replies' });
    for (const r of (q.replies || [])) {
      const canDelR = state.isAdmin || (myUid && r.ownerId === myUid);
      repliesWrap.append(el('div', { class: 'qa-reply-item' },
        el('div', { class: 'qa-reply-head' },
          el('span', {}, `${r.authorName || 'Üye'} · ${formatRelativeTimeTr(r.createdAtMs)}`),
          canDelR ? el('button', {
            type: 'button',
            class: 'qa-del-btn',
            title: 'Cevabı sil',
            onclick: async () => {
              try {
                await bookApiFetch(`/api/qa/${info.kind}/${encodeURIComponent(info.id)}/${encodeURIComponent(q.id)}/replies/${encodeURIComponent(r.id)}`, { method: 'DELETE', timeoutMs: 15000 });
                q.replies = (q.replies || []).filter((x) => x.id !== r.id);
                renderDocQa();
              } catch (err) {
                toast('Cevap silinemedi: ' + (err?.message || 'Hata'), 4000);
              }
            },
          }, 'Sil') : null),
        el('div', {}, r.text)));
    }

    const replyInput = el('input', {
      type: 'text',
      maxlength: '400',
      placeholder: 'Cevap yaz…',
      autocomplete: 'off',
      'aria-label': 'Cevap yaz',
    });
    const replyBtn = el('button', { type: 'submit' }, 'Yanıtla');
    const replyForm = el('form', {
      class: 'qa-reply-form',
      onsubmit: async (e) => {
        e.preventDefault();
        const text = replyInput.value.trim();
        if (!text) return;
        replyBtn.disabled = true;
        try {
          const res = await bookApiFetch(`/api/qa/${info.kind}/${encodeURIComponent(info.id)}/${encodeURIComponent(q.id)}/replies`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
            timeoutMs: 15000,
          });
          if (res.reply) {
            q.replies = [...(q.replies || []), res.reply];
            renderDocQa();
          }
        } catch (err) {
          toast('Cevap eklenemedi: ' + (err?.message || 'Hata'), 4000);
          replyBtn.disabled = false;
        }
      },
    }, replyInput, replyBtn);

    const card = el('article', { class: 'qa-card' },
      head,
      el('div', { class: 'qa-text' }, q.text),
      (q.replies && q.replies.length) ? repliesWrap : null,
      replyForm);
    list.append(card);
  }
}

$('viewerQaToggle')?.addEventListener('click', () => toggleQaDrawer());
$('qaDrawerClose')?.addEventListener('click', () => toggleQaDrawer(false));
$('qaRefreshBtn')?.addEventListener('click', () => loadDocQa(true));
$('qaFilterPageBtn')?.addEventListener('click', () => setQaFilterMode('page'));
$('qaFilterAllBtn')?.addEventListener('click', () => setQaFilterMode('all'));

$('qaForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const info = getCurrentQaDocInfo();
  const input = $('qaInput');
  const btn = $('qaSubmitBtn');
  if (!info || !input) return;
  const text = input.value.trim();
  if (text.length < 2) {
    toast('Lütfen en az 2 karakterlik bir soru yaz.');
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const res = await bookApiFetch(`/api/qa/${info.kind}/${encodeURIComponent(info.id)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: info.page, text }),
      timeoutMs: 15000,
    });
    if (res.item) {
      qaItems.unshift(res.item);
      qaLoadedDocKey = info.docKey;
      input.value = '';
      updateQaBadgeCount();
      renderDocQa();
      toast(`Sayfa ${info.page} için sorun eklendi!`);
    }
  } catch (err) {
    toast('Soru gönderilemedi: ' + (err?.message || 'Hata'), 4500);
  } finally {
    if (btn) btn.disabled = false;
  }
});

// ---- Canlı Ortak Çalışma Odası & Eşzamanlı Pomodoro (0 Firestore Kotası) ----
const STUDY_SHARE_KEY = 'dn_study_share_v1';
let studyRoomPollTimer = null;
let studyRoomHeartbeatTimer = null;
let studyRoomLearners = [];
let studyRoomSelectedCourseId = '';

function isStudyShareEnabled() {
  try {
    return localStorage.getItem(STUDY_SHARE_KEY) !== '0';
  } catch {
    return true;
  }
}

function renderStudyRoomBadge(learners) {
  studyRoomLearners = Array.isArray(learners) ? learners : [];
  const count = studyRoomLearners.length;
  const pill = $('studyRoomBtn');
  const countEl = $('studyRoomCount');
  if (countEl) countEl.textContent = String(count);
  if (pill) pill.classList.toggle('has-active', count > 0);
  if ($('studyRoomModal')?.classList.contains('open')) {
    renderStudyRoomList();
  }
}

function syncStudyRoomMyClockUI() {
  const clockEl = $('studyMyClock');
  const statusEl = $('studyMyStatus');
  const startBtn = $('studyRoomStartBtn');
  const stopBtn = $('studyRoomStopBtn');
  if (!clockEl) return;

  clockEl.textContent = formatPomoClock(pomo.remainingSec);
  document.querySelectorAll('#studyRoomModal .study-preset-btn').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.studyMin) === pomo.focusMinutes);
  });
  if (startBtn) {
    startBtn.textContent = pomo.running ? 'Duraklat' : (pomo.remainingSec < pomo.totalSec ? 'Devam Et' : 'Başlat');
  }
  if (stopBtn) {
    stopBtn.classList.toggle('hidden', !pomo.running && pomo.remainingSec === pomo.totalSec);
  }
  if (statusEl) {
    if (pomo.running) {
      const modeLbl = pomo.mode === 'focus' ? 'Odak seansı aktif' : 'Mola sürüyor';
      statusEl.textContent = `${modeLbl} — arkadaşların çalışma odasından sayacına senkron katılabilir.`;
    } else {
      statusEl.textContent = 'Seans başlatınca arkadaşların seni canlı görebilir ve sayacına senkron katılabilir.';
    }
  }
}

function fillStudyRoomCourseSelect() {
  const sel = $('studyRoomCourseSelect');
  if (!sel) return;
  const cur = studyRoomSelectedCourseId || currentViewerDoc?.courseId || (state.selectedCourse !== 'all' ? state.selectedCourse : '') || (state.courses[0]?.id || '');
  sel.innerHTML = '';
  sel.append(el('option', { value: '' }, 'Genel Çalışma'));
  for (const c of state.courses) {
    sel.append(el('option', { value: c.id }, c.name));
  }
  sel.value = cur;
}

function getStudyRoomPayload() {
  const cid = currentViewerDoc?.courseId || studyRoomSelectedCourseId || (state.selectedCourse !== 'all' ? state.selectedCourse : '');
  const course = courseById(cid);
  return {
    courseId: cid || '',
    courseName: course?.name || 'Genel',
    docTitle: currentViewerDoc?.title || '',
    mode: pomo.running ? pomo.mode : 'reading',
    pomoRunning: Boolean(pomo.running),
    remainingSec: pomo.running ? pomo.remainingSec : 0,
    totalSec: pomo.totalSec || 1500,
  };
}

async function fetchStudyRoomActive() {
  if (!canReadNotes() || !auth.currentUser || document.hidden) return;
  try {
    const res = await bookApiFetch('/api/study-room/active', { timeoutMs: 12000 });
    renderStudyRoomBadge(res.learners || []);
  } catch { /* sessiz */ }
}

async function pushStudyRoomHeartbeat() {
  if (!canReadNotes() || !auth.currentUser) return;
  const shouldShare = isStudyShareEnabled() && (pomo.running || viewerActive);
  if (!shouldShare) {
    try {
      const res = await bookApiFetch('/api/study-room/leave', { method: 'POST', timeoutMs: 10000 });
      renderStudyRoomBadge(res.learners || []);
    } catch { /* sessiz */ }
    return;
  }
  try {
    const res = await bookApiFetch('/api/study-room/heartbeat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(getStudyRoomPayload()),
      timeoutMs: 12000,
    });
    renderStudyRoomBadge(res.learners || []);
  } catch { /* sessiz */ }
}

function syncStudyRoomPollingState() {
  if (!canReadNotes()) {
    clearInterval(studyRoomPollTimer);
    clearInterval(studyRoomHeartbeatTimer);
    studyRoomPollTimer = null;
    studyRoomHeartbeatTimer = null;
    renderStudyRoomBadge([]);
    return;
  }
  if (!studyRoomPollTimer) {
    fetchStudyRoomActive();
    studyRoomPollTimer = setInterval(() => {
      if (!document.hidden) fetchStudyRoomActive();
    }, 45000);
  }
  if (!studyRoomHeartbeatTimer) {
    studyRoomHeartbeatTimer = setInterval(() => {
      if (pomo.running || viewerActive) pushStudyRoomHeartbeat();
    }, 45000);
  }
}

function joinSyncedPomodoro(learner) {
  if (!learner || !learner.pomoRunning || !learner.remainingSec) return;
  stopPomoTick();
  pomo.mode = ['focus', 'short', 'long'].includes(learner.mode) ? learner.mode : 'focus';
  pomo.totalSec = Math.max(60, Number(learner.pomoTotalSec) || 1500);
  pomo.remainingSec = Math.max(5, Number(learner.remainingSec) || 60);
  if (learner.courseId) {
    studyRoomSelectedCourseId = learner.courseId;
    if ($('studyRoomCourseSelect')) $('studyRoomCourseSelect').value = learner.courseId;
  }
  renderPomoUI();
  togglePomoRunning();
  toast(`${learner.name} ile ortak Pomodoro’ya katıldın (${formatPomoClock(pomo.remainingSec)})!`);
}

function renderStudyRoomList() {
  const list = $('studyRoomList');
  if (!list) return;
  list.innerHTML = '';
  if (!studyRoomLearners.length) {
    list.append(el('div', { class: 'study-room-empty' }, 'Şu an aktif seans görünmüyor. Yukarıdan Pomodoro başlatarak ilk sen olabilirsin!'));
    return;
  }
  const myUid = auth.currentUser?.uid || '';
  for (const m of studyRoomLearners) {
    const isMe = myUid && m.uid === myUid;
    const detail = m.docTitle ? `${m.courseName} · ${m.docTitle}` : m.courseName;
    const modeLabel = m.pomoRunning
      ? (m.mode === 'focus' ? 'Odaklanıyor' : 'Molada')
      : 'Not okuyor';
    const right = el('div', { class: 'study-learner-right' });
    if (m.pomoRunning && m.remainingSec > 0) {
      right.append(el('span', { class: 'study-learner-time' }, formatPomoClock(m.remainingSec)));
      if (!isMe) {
        right.append(el('button', {
          type: 'button',
          class: 'btn small ghost',
          onclick: () => joinSyncedPomodoro(m),
        }, 'Senkron Katıl'));
      }
    } else {
      right.append(el('span', { class: 'muted small' }, modeLabel));
    }

    list.append(el('div', { class: 'study-learner-row' },
      el('div', { class: 'study-learner-main' },
        el('div', { class: 'study-learner-name' },
          el('span', { class: 'study-live-dot', 'aria-hidden': 'true' }),
          el('span', {}, isMe ? `${m.name} (Sen)` : m.name)),
        el('div', { class: 'study-learner-meta' }, detail)),
      right));
  }
}

function openStudyRoomModal() {
  if (!canReadNotes()) return;
  fillStudyRoomCourseSelect();
  if ($('studyShareToggle')) $('studyShareToggle').checked = isStudyShareEnabled();
  syncStudyRoomMyClockUI();
  openModal('studyRoomModal');
  fetchStudyRoomActive().then(renderStudyRoomList);
}

$('studyRoomBtn')?.addEventListener('click', openStudyRoomModal);
$('studyRoomRefreshBtn')?.addEventListener('click', () => fetchStudyRoomActive().then(renderStudyRoomList));
$('studyRoomCourseSelect')?.addEventListener('change', (e) => {
  studyRoomSelectedCourseId = e.target.value || '';
  if (pomo.running) pushStudyRoomHeartbeat();
});
$('studyShareToggle')?.addEventListener('change', (e) => {
  try { localStorage.setItem(STUDY_SHARE_KEY, e.target.checked ? '1' : '0'); } catch { /* ignore */ }
  pushStudyRoomHeartbeat();
});
document.querySelectorAll('#studyRoomModal .study-preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    pomo.focusMinutes = Number(btn.dataset.studyMin) || 25;
    setPomoMode('focus');
  });
});
$('studyRoomStartBtn')?.addEventListener('click', () => togglePomoRunning());
$('studyRoomStopBtn')?.addEventListener('click', () => {
  setPomoMode('focus');
  toast('Pomodoro seansı sıfırlandı.');
});

window.addEventListener('pagehide', () => {
  if (!auth.currentUser || !canReadNotes()) return;
  auth.currentUser.getIdToken().then((token) => {
    fetch('/api/study-room/leave', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      keepalive: true,
    }).catch(() => {});
  }).catch(() => {});
});

refreshInstallButton();
updateOfflineBanner();

renderUser();
renderAnnouncement();
renderCourses();
renderNotes();
renderBooks();
updateMobileBottomNavVisibility();
syncStudyRoomPollingState();

// ---- Ders Ses Kayıtları (Liste + Parçalı Yükleme + Mikrofon Kaydı + Drive + Sabit Mini Oynatıcı) ----
const AUDIO_POS_KEY = 'dn_audio_pos_v1';
const AUDIO_SPEEDS = [1, 1.25, 1.5, 2, 0.75];
const AUDIO_CHUNK_BYTES = 700 * 1024;
const MAX_AUDIO_UPLOAD_BYTES = 50 * 1024 * 1024;

let recSourceMode = 'file'; // 'file' | 'mic' | 'drive'
let recSelectedFile = null;
let recSelectedDurationSec = 0;
let recIsUploading = false;

let mediaRecorder = null;
let micStream = null;
let micChunks = [];
let micRecordedBlob = null;
let micRecordedExt = '.webm';
let micTimerId = null;
let micStartedAt = 0;
let micElapsedSec = 0;
let micPreviewUrl = '';

let activeRecording = null;
let activeSpeedIdx = 0;
let audioPosSaveTick = 0;

function fmtAudioDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

function canManageRecording(rec) {
  if (state.isAdmin) return true;
  if (!canReadNotes() || !state.user || !rec) return false;
  return Boolean(rec.ownerId && rec.ownerId === state.user.uid);
}

function getSavedAudioPos(recId) {
  const map = safeLsGet(AUDIO_POS_KEY, {});
  return Number(map?.[recId] || 0);
}

function saveAudioPos(recId, sec) {
  if (!recId) return;
  const map = safeLsGet(AUDIO_POS_KEY, {});
  if (sec <= 2) delete map[recId];
  else map[recId] = Math.floor(sec);
  safeLsSet(AUDIO_POS_KEY, map);
}

function detectAudioFileDuration(file) {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const a = document.createElement('audio');
      a.preload = 'metadata';
      const done = (val) => {
        URL.revokeObjectURL(url);
        resolve(Number.isFinite(val) && val > 0 ? Math.round(val) : 0);
      };
      a.onloadedmetadata = () => done(a.duration);
      a.onerror = () => done(0);
      setTimeout(() => done(0), 3500);
      a.src = url;
    } catch {
      resolve(0);
    }
  });
}

function renderRecordings() {
  const sec = $('recordingsSection');
  const list = $('recordingsList');
  const countPill = $('recordingsCount');
  const addBtn = $('addRecordingBtn');
  if (!sec || !list) return;

  if (!canReadNotes()) {
    sec.classList.add('hidden');
    list.innerHTML = '';
    return;
  }

  sec.classList.remove('hidden');
  addBtn?.classList.toggle('hidden', !canUploadBooks());
  list.innerHTML = '';

  const selectedCourse = courseById(state.selectedCourse);
  const heading = $('recordingsHeading');
  if (heading) heading.textContent = selectedCourse ? `${selectedCourse.name} Ses Kayıtları` : 'Ses Kayıtları';

  const q = (state.searchQuery || '').trim().toLocaleLowerCase('tr');
  const visible = (state.recordings || []).filter((r) => {
    if (selectedCourse && r.courseId !== selectedCourse.id) return false;
    if (q) {
      const cName = courseById(r.courseId)?.name || '';
      const hay = `${r.title} ${cName} ${r.uploaderName || ''}`.toLocaleLowerCase('tr');
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (countPill) {
    countPill.textContent = `${visible.length} kayıt`;
    countPill.classList.remove('hidden');
  }

  if (!visible.length) {
    list.append(el('div', { class: 'rec-empty' },
      selectedCourse
        ? `${selectedCourse.name} dersine henüz ses kaydı eklenmedi.`
        : 'Henüz ders ses kaydı eklenmedi. Yukarıdaki “Ses Kaydı Ekle” butonuyla dosya yükleyebilir veya mikrofondan kaydedebilirsin.'));
    return;
  }

  const audioEl = $('globalAudioEl');
  for (const rec of visible) {
    const c = courseById(rec.courseId);
    const isThisActive = activeRecording?.id === rec.id;
    const isPlaying = isThisActive && audioEl && !audioEl.paused;

    const playBtn = el('button', {
      type: 'button',
      class: 'rec-play-btn',
      title: isPlaying ? 'Duraklat' : 'Dinle',
      'aria-label': isPlaying ? `${rec.title} duraklat` : `${rec.title} dinle`,
      onclick: () => togglePlayRecording(rec),
    });
    playBtn.innerHTML = isPlaying
      ? '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>'
      : '<svg viewBox="0 0 24 24"><polygon points="6 3 20 12 6 21 6 3"/></svg>';

    const metaParts = [];
    if (c && !selectedCourse) {
      metaParts.push(el('span', { class: 'course-badge', style: `--c:${c.color}` }, c.name));
    }
    if (rec.durationSec > 0) metaParts.push(el('span', {}, fmtAudioDuration(rec.durationSec)));
    if (rec.sizeBytes > 0) metaParts.push(el('span', {}, fmtSize(rec.sizeBytes)));
    if (rec.source === 'drive') metaParts.push(el('span', { class: 'rec-drive-pill' }, 'Drive'));
    if (rec.uploaderName) metaParts.push(el('span', {}, rec.uploaderName));

    const actions = el('div', { class: 'rec-card-actions' });
    const dlBtn = el('button', {
      type: 'button',
      class: 'icon-btn',
      title: 'İndir',
      'aria-label': 'Ses kaydını indir',
      onclick: () => downloadRecording(rec),
    }, svgIcon('download', 'icon icon-sm'));
    actions.append(dlBtn);

    if (canManageRecording(rec)) {
      actions.append(
        el('button', {
          type: 'button',
          class: 'icon-btn',
          title: 'Yeniden adlandır',
          'aria-label': 'Ses kaydını yeniden adlandır',
          onclick: () => renameRecording(rec),
        }, svgIcon('pencil', 'icon icon-sm')),
        el('button', {
          type: 'button',
          class: 'icon-btn',
          title: 'Sil',
          'aria-label': 'Ses kaydını sil',
          onclick: () => deleteRecording(rec),
        }, svgIcon('trash', 'icon icon-sm')),
      );
    }

    list.append(el('article', { class: `rec-card${isThisActive ? ' is-playing' : ''}` },
      playBtn,
      el('div', { class: 'rec-card-body' },
        el('div', { class: 'rec-card-title', title: rec.title }, rec.title),
        el('div', { class: 'rec-card-meta' }, ...metaParts)),
      actions));
  }
}

function updateAudioPlayerIcons() {
  const audioEl = $('globalAudioEl');
  const playing = Boolean(audioEl && !audioEl.paused && !audioEl.ended);
  $('apPlayIcon')?.classList.toggle('hidden', playing);
  $('apPauseIcon')?.classList.toggle('hidden', !playing);
  renderRecordings();
}

async function togglePlayRecording(rec) {
  const audioEl = $('globalAudioEl');
  const bar = $('audioPlayerBar');
  if (!audioEl || !bar || !rec) return;

  if (activeRecording?.id === rec.id) {
    if (audioEl.paused) {
      audioEl.play().catch((err) => toast('Oynatılamadı: ' + (err?.message || 'Hata'), 4000));
    } else {
      audioEl.pause();
    }
    return;
  }

  try {
    activeRecording = rec;
    $('apTitle').textContent = rec.title;
    const c = courseById(rec.courseId);
    $('apCourse').textContent = [c?.name, rec.uploaderName].filter(Boolean).join(' · ');
    $('apCurTime').textContent = '00:00';
    $('apDurTime').textContent = rec.durationSec ? fmtAudioDuration(rec.durationSec) : '--:--';
    $('apSeekRange').value = '0';
    bar.classList.remove('hidden');
    document.body.classList.add('has-audio-player');
    renderRecordings();

    const tokRes = await apiJsonFetch(`/api/files/recording/${encodeURIComponent(rec.id)}/stream-token`, { method: 'POST' });
    const streamUrl = `/api/files/recording/${encodeURIComponent(rec.id)}?st=${encodeURIComponent(tokRes.token)}`;
    audioEl.src = streamUrl;
    audioEl.playbackRate = AUDIO_SPEEDS[activeSpeedIdx] || 1;
    const savedPos = getSavedAudioPos(rec.id);
    audioEl.onloadedmetadata = () => {
      if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
        $('apDurTime').textContent = fmtAudioDuration(audioEl.duration);
        $('apSeekRange').max = String(Math.floor(audioEl.duration));
        if (savedPos > 2 && savedPos < audioEl.duration - 3) {
          audioEl.currentTime = savedPos;
        }
      }
    };
    await audioEl.play();
    updateAudioPlayerIcons();
  } catch (err) {
    toast('Ses kaydı açılamadı: ' + friendlyError(err), 5000);
    updateAudioPlayerIcons();
  }
}

async function downloadRecording(rec) {
  if (!rec) return;
  try {
    const tokRes = await apiJsonFetch(`/api/files/recording/${encodeURIComponent(rec.id)}/stream-token`, { method: 'POST' });
    const url = `/api/files/recording/${encodeURIComponent(rec.id)}?st=${encodeURIComponent(tokRes.token)}&download=1`;
    const a = document.createElement('a');
    a.href = url;
    a.download = rec.fileName || `${rec.title}.mp3`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (err) {
    toast('İndirilemedi: ' + friendlyError(err), 4000);
  }
}

async function renameRecording(rec) {
  if (!canManageRecording(rec)) return;
  const nextTitle = window.prompt('Yeni ses kaydı başlığı:', rec.title || '');
  if (nextTitle === null) return;
  const clean = nextTitle.trim().slice(0, 150);
  if (!clean || clean === rec.title) return;
  try {
    await apiJsonFetch(`/api/recordings/${encodeURIComponent(rec.id)}`, {
      method: 'PATCH',
      json: { title: clean },
    });
    if (activeRecording?.id === rec.id) {
      activeRecording.title = clean;
      if ($('apTitle')) $('apTitle').textContent = clean;
    }
    await refreshAppData(true);
    toast('Ses kaydı adı güncellendi');
  } catch (err) {
    toast('Güncellenemedi: ' + friendlyError(err), 4500);
  }
}

async function deleteRecording(rec) {
  if (!canManageRecording(rec)) return;
  if (!window.confirm(`“${rec.title}” ses kaydı silinsin mi?`)) return;
  try {
    await apiJsonFetch(`/api/recordings/${encodeURIComponent(rec.id)}`, { method: 'DELETE' });
    if (activeRecording?.id === rec.id) closeAudioPlayer();
    saveAudioPos(rec.id, 0);
    await refreshAppData(true);
    toast('Ses kaydı silindi');
  } catch (err) {
    toast('Silinemedi: ' + friendlyError(err), 4500);
  }
}

function closeAudioPlayer() {
  const audioEl = $('globalAudioEl');
  const bar = $('audioPlayerBar');
  if (audioEl) {
    if (activeRecording && audioEl.currentTime > 2) saveAudioPos(activeRecording.id, audioEl.currentTime);
    audioEl.pause();
    audioEl.removeAttribute('src');
    audioEl.load();
  }
  activeRecording = null;
  bar?.classList.add('hidden');
  document.body.classList.remove('has-audio-player');
  renderRecordings();
}

// Mini oynatıcı olayları
(() => {
  const audioEl = $('globalAudioEl');
  if (!audioEl) return;
  audioEl.addEventListener('play', updateAudioPlayerIcons);
  audioEl.addEventListener('pause', updateAudioPlayerIcons);
  audioEl.addEventListener('ended', () => {
    if (activeRecording) saveAudioPos(activeRecording.id, 0);
    updateAudioPlayerIcons();
  });
  audioEl.addEventListener('timeupdate', () => {
    if (!Number.isFinite(audioEl.currentTime)) return;
    $('apCurTime').textContent = fmtAudioDuration(audioEl.currentTime);
    if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
      $('apSeekRange').max = String(Math.floor(audioEl.duration));
      $('apSeekRange').value = String(audioEl.currentTime);
      $('apDurTime').textContent = fmtAudioDuration(audioEl.duration);
    }
    const now = Date.now();
    if (activeRecording && now - audioPosSaveTick > 4000) {
      audioPosSaveTick = now;
      saveAudioPos(activeRecording.id, audioEl.currentTime);
    }
  });
  audioEl.addEventListener('error', () => {
    if (activeRecording) toast('Ses dosyası oynatılırken hata oluştu.', 4000);
  });

  $('apPlayPauseBtn')?.addEventListener('click', () => {
    if (!activeRecording) return;
    if (audioEl.paused) audioEl.play().catch(() => {});
    else audioEl.pause();
  });
  $('apBack15Btn')?.addEventListener('click', () => {
    audioEl.currentTime = Math.max(0, (audioEl.currentTime || 0) - 15);
  });
  $('apFwd15Btn')?.addEventListener('click', () => {
    const max = Number.isFinite(audioEl.duration) ? audioEl.duration : (audioEl.currentTime || 0) + 15;
    audioEl.currentTime = Math.min(max, (audioEl.currentTime || 0) + 15);
  });
  $('apSeekRange')?.addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (Number.isFinite(v)) audioEl.currentTime = v;
  });
  $('apSpeedBtn')?.addEventListener('click', () => {
    activeSpeedIdx = (activeSpeedIdx + 1) % AUDIO_SPEEDS.length;
    const rate = AUDIO_SPEEDS[activeSpeedIdx];
    audioEl.playbackRate = rate;
    $('apSpeedBtn').textContent = `${rate}x`;
  });
  $('apDownloadBtn')?.addEventListener('click', () => {
    if (activeRecording) downloadRecording(activeRecording);
  });
  $('apCloseBtn')?.addEventListener('click', closeAudioPlayer);
})();

// ---- Ses Kaydı Ekle Modalı (Dosya + Mikrofon + Google Drive) ----
function stopMicStream() {
  if (micTimerId) { clearInterval(micTimerId); micTimerId = null; }
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    try { mediaRecorder.stop(); } catch { /* ignore */ }
  }
  if (micStream) {
    micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }
}

function resetMicRecorderUI() {
  stopMicStream();
  micChunks = [];
  micRecordedBlob = null;
  micElapsedSec = 0;
  if (micPreviewUrl) { URL.revokeObjectURL(micPreviewUrl); micPreviewUrl = ''; }
  $('recMicDot')?.classList.remove('live');
  if ($('recMicTimer')) $('recMicTimer').textContent = '00:00';
  if ($('recMicStatus')) $('recMicStatus').textContent = 'Kayda hazır';
  $('recMicStartBtn')?.classList.remove('hidden');
  $('recMicStopBtn')?.classList.add('hidden');
  $('recMicResetBtn')?.classList.add('hidden');
  const prev = $('recMicPreview');
  if (prev) { prev.classList.add('hidden'); prev.removeAttribute('src'); prev.load(); }
}

function setRecSourceMode(mode) {
  recSourceMode = mode;
  $('recSourceFileTab')?.classList.toggle('active', mode === 'file');
  $('recSourceMicTab')?.classList.toggle('active', mode === 'mic');
  $('recSourceDriveTab')?.classList.toggle('active', mode === 'drive');
  $('recSourceFileTab')?.setAttribute('aria-selected', String(mode === 'file'));
  $('recSourceMicTab')?.setAttribute('aria-selected', String(mode === 'mic'));
  $('recSourceDriveTab')?.setAttribute('aria-selected', String(mode === 'drive'));
  $('recFilePanel')?.classList.toggle('hidden', mode !== 'file');
  $('recMicPanel')?.classList.toggle('hidden', mode !== 'mic');
  $('recDrivePanel')?.classList.toggle('hidden', mode !== 'drive');
  $('recFormError')?.classList.add('hidden');
  if (mode !== 'mic') stopMicStream();
}

function setRecProgress(ratio, text) {
  const wrap = $('recProgressWrap');
  const fill = $('recProgressFill');
  const txt = $('recProgressText');
  if (wrap) wrap.classList.remove('hidden');
  if (fill) fill.style.width = `${Math.max(0, Math.min(100, Math.round(ratio * 100)))}%`;
  if (txt) txt.textContent = text || '';
}

function showRecError(msg) {
  const elErr = $('recFormError');
  if (!elErr) return;
  elErr.textContent = msg;
  elErr.classList.remove('hidden');
}

function openRecordingModal() {
  if (!canUploadBooks()) {
    toast('Ses kaydı eklemek için onaylı üye olmalısın.', 4000);
    return;
  }
  if (!state.courses.length) {
    toast('Önce en az bir ders eklenmeli.', 4000);
    return;
  }
  const sel = $('recCourseSelect');
  sel.innerHTML = '';
  for (const c of state.courses) sel.append(el('option', { value: c.id }, c.name));
  if (state.selectedCourse !== 'all' && courseById(state.selectedCourse)) {
    sel.value = state.selectedCourse;
  }
  $('recTitleInput').value = '';
  $('recFileInput').value = '';
  $('recDriveUrlInput').value = '';
  $('recFileMeta')?.classList.add('hidden');
  $('recFormError')?.classList.add('hidden');
  $('recProgressWrap')?.classList.add('hidden');
  $('recSubmitBtn').disabled = false;
  recSelectedFile = null;
  recSelectedDurationSec = 0;
  resetMicRecorderUI();
  setRecSourceMode('file');
  openModal('recordingModal');
}

$('addRecordingBtn')?.addEventListener('click', openRecordingModal);
$('recSourceFileTab')?.addEventListener('click', () => setRecSourceMode('file'));
$('recSourceMicTab')?.addEventListener('click', () => setRecSourceMode('mic'));
$('recSourceDriveTab')?.addEventListener('click', () => setRecSourceMode('drive'));

$('recFileInput')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0] || null;
  recSelectedFile = file;
  recSelectedDurationSec = 0;
  const metaEl = $('recFileMeta');
  $('recFormError')?.classList.add('hidden');
  if (!file) { metaEl?.classList.add('hidden'); return; }
  if (!$('recTitleInput').value.trim()) {
    $('recTitleInput').value = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 150);
  }
  const dur = await detectAudioFileDuration(file);
  recSelectedDurationSec = dur;
  if (metaEl) {
    metaEl.textContent = `${file.name} · ${fmtSize(file.size)}${dur ? ` · ${fmtAudioDuration(dur)}` : ''}`;
    metaEl.classList.remove('hidden');
  }
});

$('recMicStartBtn')?.addEventListener('click', async () => {
  $('recFormError')?.classList.add('hidden');
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    showRecError('Bu tarayıcı mikrofon kaydını desteklemiyor. Ses Dosyası sekmesinden yükleyebilirsin.');
    return;
  }
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const preferred = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    const chosenMime = preferred.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
    micRecordedExt = chosenMime.includes('mp4') ? '.m4a' : (chosenMime.includes('ogg') ? '.ogg' : '.webm');
    micChunks = [];
    micRecordedBlob = null;
    mediaRecorder = chosenMime ? new MediaRecorder(micStream, { mimeType: chosenMime }) : new MediaRecorder(micStream);
    mediaRecorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) micChunks.push(ev.data); };
    mediaRecorder.onstop = () => {
      micRecordedBlob = new Blob(micChunks, { type: chosenMime || 'audio/webm' });
      if (micPreviewUrl) URL.revokeObjectURL(micPreviewUrl);
      micPreviewUrl = URL.createObjectURL(micRecordedBlob);
      const prev = $('recMicPreview');
      if (prev) { prev.src = micPreviewUrl; prev.classList.remove('hidden'); }
      $('recMicDot')?.classList.remove('live');
      if ($('recMicStatus')) $('recMicStatus').textContent = `Kayıt hazır (${fmtSize(micRecordedBlob.size)})`;
      $('recMicStartBtn')?.classList.add('hidden');
      $('recMicStopBtn')?.classList.add('hidden');
      $('recMicResetBtn')?.classList.remove('hidden');
      if (!$('recTitleInput').value.trim()) {
        const d = new Date();
        $('recTitleInput').value = `Ders Kaydı ${d.toLocaleDateString('tr-TR')}`;
      }
      if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; }
    };
    mediaRecorder.start(500);
    micStartedAt = Date.now();
    micElapsedSec = 0;
    $('recMicDot')?.classList.add('live');
    if ($('recMicStatus')) $('recMicStatus').textContent = 'Kaydediliyor…';
    $('recMicStartBtn')?.classList.add('hidden');
    $('recMicStopBtn')?.classList.remove('hidden');
    $('recMicResetBtn')?.classList.add('hidden');
    $('recMicPreview')?.classList.add('hidden');
    micTimerId = setInterval(() => {
      micElapsedSec = Math.floor((Date.now() - micStartedAt) / 1000);
      if ($('recMicTimer')) $('recMicTimer').textContent = fmtAudioDuration(micElapsedSec);
    }, 300);
  } catch (err) {
    showRecError('Mikrofon izni alınamadı: ' + (err?.message || 'İzin reddedildi'));
  }
});

$('recMicStopBtn')?.addEventListener('click', () => {
  if (micTimerId) { clearInterval(micTimerId); micTimerId = null; }
  if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop();
});

$('recMicResetBtn')?.addEventListener('click', resetMicRecorderUI);

async function uploadAudioBlobChunked({ blob, fileName, title, courseId, durationSec }) {
  if (blob.size > MAX_AUDIO_UPLOAD_BYTES) {
    throw new Error('Ses dosyası 50 MB sınırını aşıyor. Daha uzun kayıtlar için Google Drive sekmesini kullan.');
  }
  setRecProgress(0.03, 'Yükleme başlatılıyor…');
  const initRes = await apiJsonFetch('/api/recordings/init', {
    method: 'POST',
    json: { title, courseId, fileName, sizeBytes: blob.size, durationSec },
  });
  const { recId, chunkSize, chunkCount } = initRes;
  const user = auth.currentUser;
  const buf = new Uint8Array(await blob.arrayBuffer());
  for (let i = 0; i < chunkCount; i++) {
    const start = i * chunkSize;
    const end = Math.min(buf.length, start + chunkSize);
    const slice = buf.subarray(start, end);
    const token = await user.getIdToken();
    const resp = await fetch(`/api/recordings/${encodeURIComponent(recId)}/chunks/${i}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
      body: slice,
    });
    if (!resp.ok) {
      const ed = await resp.json().catch(() => ({}));
      throw new Error(ed?.error || `Parça ${i + 1} yüklenemedi.`);
    }
    setRecProgress(0.05 + ((i + 1) / chunkCount) * 0.88, `Yükleniyor… %${Math.round(((i + 1) / chunkCount) * 100)}`);
  }
  setRecProgress(0.96, 'Kaydediliyor…');
  await apiJsonFetch(`/api/recordings/${encodeURIComponent(recId)}/finalize`, {
    method: 'POST',
    json: { title, courseId, fileName, sizeBytes: blob.size, durationSec },
  });
  setRecProgress(1, 'Tamamlandı!');
}

$('recordingForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (recIsUploading) return;
  $('recFormError')?.classList.add('hidden');
  const courseId = $('recCourseSelect').value;
  const title = $('recTitleInput').value.trim().slice(0, 150);
  if (!courseId) { showRecError('Lütfen bir ders seç.'); return; }
  if (!title) { showRecError('Lütfen ses kaydı için bir başlık yaz.'); return; }

  recIsUploading = true;
  $('recSubmitBtn').disabled = true;
  try {
    if (recSourceMode === 'drive') {
      const driveUrl = $('recDriveUrlInput').value.trim();
      if (!driveUrl) { showRecError('Lütfen Google Drive paylaşım linkini yapıştır.'); return; }
      setRecProgress(0.35, 'Google Drive linki doğrulanıyor…');
      await apiJsonFetch('/api/recordings/drive', {
        method: 'POST',
        json: { title, courseId, driveUrl, durationSec: 0 },
      });
      setRecProgress(1, 'Eklendi!');
      toast('Ses kaydı Google Drive’dan eklendi!');
    } else if (recSourceMode === 'mic') {
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        showRecError('Önce kaydı durdur, sonra ekle.');
        return;
      }
      if (!micRecordedBlob || !micRecordedBlob.size) {
        showRecError('Önce “Kaydı Başlat” ile ses kaydı al.');
        return;
      }
      const safeFile = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'kayit'}${micRecordedExt}`;
      await uploadAudioBlobChunked({
        blob: micRecordedBlob,
        fileName: safeFile,
        title,
        courseId,
        durationSec: micElapsedSec,
      });
      toast('Mikrofon ses kaydı eklendi!');
    } else {
      const file = recSelectedFile || $('recFileInput')?.files?.[0];
      if (!file) { showRecError('Lütfen bir ses dosyası seç.'); return; }
      await uploadAudioBlobChunked({
        blob: file,
        fileName: file.name.slice(0, 200),
        title,
        courseId,
        durationSec: recSelectedDurationSec,
      });
      toast('Ses kaydı yüklendi!');
    }
    resetMicRecorderUI();
    await refreshAppData(true);
    setTimeout(() => closeModal('recordingModal'), 350);
  } catch (err) {
    showRecError(err?.message || friendlyError(err));
  } finally {
    recIsUploading = false;
    $('recSubmitBtn').disabled = false;
  }
});
