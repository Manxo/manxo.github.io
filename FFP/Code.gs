/**
 * FFP attendance backend. Paste into Extensions > Apps Script on your Google Sheet,
 * then Deploy > New deployment > Web app (Execute as: Me, Access: Anyone).
 *
 * TO USE YOUR OWN DATASET: change only the three blocks below (TABS, COLUMNS, SESSION_VALUES).
 * The front end never sees your column names, so nothing else needs editing.
 */

// 1. Tab names in your spreadsheet
const TABS = {
  yps: 'YPs',               // one row per young person
  attendance: 'Attendance', // one row per uploaded attendance record
};

// 2. Column headers, written exactly as they appear in row 1 of each tab.
//    Left side = fixed field name used by the app. Right side = YOUR header.
const COLUMNS = {
  yps: {
    email: 'Email',
    code: 'YP Code',
    name: 'Name',
    trade: 'Trade',
    mcp: 'MCP Code',
  },
  attendance: {
    code: 'YP Code',   // must match the YP code in the YPs tab
    date: 'Date',      // real dates or yyyy-mm-dd text
    session: 'Session' // see SESSION_VALUES below
  },
};

// 3. What your Session column contains (case-insensitive). Add your own wording here.
const SESSION_VALUES = {
  AM: ['am', 'resumption', 'resumption (am)'],
  PM: ['pm', 'close of business', 'close of business (pm)', 'cob'],
};

// Emails that can see everyone's data (the MERL admin dashboard).
const ADMIN_EMAILS = ['admin@example.org'];

/* ------------------------------------------------------------------ */

// How long data is cached on Google's side (seconds). Sheet edits can take this long to appear
// unless someone presses Refresh. Apps Script allows at most 21600 (6 hours).
const CACHE_SECONDS = 600;
// Refresh will not rebuild the cache more often than this, so repeated clicks cannot hammer the sheet.
const MIN_REFRESH_SECONDS = 30;

function doGet(e) {
  try {
    const email = String((e.parameter && e.parameter.email) || '').trim().toLowerCase();
    if (!email) throw new Error('Enter your email address.');

    const ds = getDataset(String(e.parameter.refresh || '') === '1');
    const me = ds.yps.find(y => String(y.email).trim().toLowerCase() === email);
    const isAdmin = ADMIN_EMAILS.map(a => a.toLowerCase()).includes(email);
    if (!me && !isAdmin) throw new Error('We could not find that email. Check the spelling or contact your MCP.');

    if (isAdmin) {
      return json({ role: 'admin', updated: ds.updated, user: { name: me ? me.name : 'Admin', email }, yps: ds.yps, attendance: ds.attendance });
    }
    // A young person only ever receives their own records.
    return json({ role: 'yp', updated: ds.updated, user: me, yps: [me], attendance: ds.attendance.filter(a => a.code === String(me.code).trim()) });
  } catch (err) {
    return json({ error: String(err.message || err) });
  }
}

// Returns { updated, yps, attendance }. Served from cache when fresh; rebuilt from the sheet otherwise.
function getDataset(forceRefresh) {
  const cache = CacheService.getScriptCache();
  const cached = getChunked(cache);
  if (cached && !(forceRefresh && Date.now() - cached.updated >= MIN_REFRESH_SECONDS * 1000)) return cached;

  const fresh = {
    updated: Date.now(),
    yps: readTab(TABS.yps, COLUMNS.yps),
    attendance: readTab(TABS.attendance, COLUMNS.attendance)
      .map(a => ({ code: String(a.code).trim(), date: toIsoDate(a.date), session: toSession(a.session) }))
      .filter(a => a.code && a.date && a.session),
  };
  putChunked(cache, fresh);
  return fresh;
}

// The cache holds at most ~100 KB per entry, so large datasets are stored in small pieces.
const CHUNK = 30000;
function putChunked(cache, obj) {
  const s = JSON.stringify(obj), n = Math.ceil(s.length / CHUNK), items = { ds_n: String(n) };
  for (let i = 0; i < n; i++) items['ds_' + i] = s.substr(i * CHUNK, CHUNK);
  try { cache.putAll(items, CACHE_SECONDS); } catch (err) { /* too big to cache: just skip caching */ }
}
function getChunked(cache) {
  const n = parseInt(cache.get('ds_n') || '0', 10);
  if (!n) return null;
  const keys = Array.from({ length: n }, (_, i) => 'ds_' + i), got = cache.getAll(keys);
  if (keys.some(k => got[k] == null)) return null;
  try { return JSON.parse(keys.map(k => got[k]).join('')); } catch (err) { return null; }
}

// Reads a tab and returns objects keyed by the fixed field names in the map.
function readTab(tabName, map) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tabName);
  if (!sheet) throw new Error('Tab "' + tabName + '" not found.');
  const [head, ...rows] = sheet.getDataRange().getValues();
  const pos = {};
  Object.keys(map).forEach(field => {
    const i = head.findIndex(h => String(h).trim().toLowerCase() === map[field].toLowerCase());
    if (i < 0) throw new Error('Column "' + map[field] + '" not found in tab "' + tabName + '".');
    pos[field] = i;
  });
  return rows
    .filter(r => r.some(c => c !== ''))
    .map(r => Object.fromEntries(Object.keys(pos).map(f => [f, r[pos[f]] instanceof Date ? r[pos[f]] : String(r[pos[f]]).trim()])));
}

function toIsoDate(v) {
  const d = v instanceof Date ? v : new Date(v);
  return isNaN(d) ? '' : Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function toSession(v) {
  const s = String(v).trim().toLowerCase();
  return Object.keys(SESSION_VALUES).find(k => SESSION_VALUES[k].includes(s)) || '';
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
