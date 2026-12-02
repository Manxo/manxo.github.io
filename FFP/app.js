/* FFP YP Attendance Portal. Data comes from the backend in this fixed shape:
   { role:'yp'|'admin', user:{name,email,code,trade,mcp},
     yps:[{email,code,name,trade,mcp}], attendance:[{code,date:'yyyy-mm-dd',session:'AM'|'PM'}] } */

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const short = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekday = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const n = x => x.toLocaleString('en-GB');
const DEMO = CONFIG.SCRIPT_URL.startsWith('https://script.google.com/macros/s/AKfycbyaq4pErBIXpHinWr07aTA-W_Z0m8Qb5kvNuKSEKBwBaaP9VS_zAfSCCTaqy1V4I-__GQ/exec');
const S = { data: null, idx: null, email: '', updated: 0, period: CONFIG.PERIODS[0], from: '', to: '', tab: '', sub: 'yp', mcp: '', yp: '', c: null, q: '' };

/* ---------- data helpers ---------- */
async function fetchData(email, refresh) {
  if (DEMO) return demoData(email);
  const r = await fetch(CONFIG.SCRIPT_URL + '?email=' + encodeURIComponent(email) + (refresh ? '&refresh=1' : ''));
  return r.json();
}
function applyData(d, email) {
  S.data = d; S.email = email || S.email; S.updated = d.updated || Date.now();
  S.idx = new Set(d.attendance.map(a => `${a.code}|${a.date}|${a.session}`));
}
const stamp = () => `<span class="stamp" id="stamp">Updated ${new Date(S.updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>`;

// Re-fetch from the sheet (the server skips its cache, at most once every 30 seconds).
async function doRefresh(btn) {
  btn.disabled = true; btn.textContent = '↻ Refreshing…';
  try {
    const d = await fetchData(S.email, true);
    if (d.error) throw new Error(d.error);
    applyData(d);
  } catch (x) { alert('Could not refresh: ' + (x.message || 'check your connection and try again.')); }
  S.data.role === 'admin' ? renderAdmin() : renderYP();
  btn.disabled = false; btn.textContent = '↻ Refresh';
}
const has = (code, date, s) => S.idx.has(`${code}|${date}|${s}`);
// The selected period, narrowed by the optional From / To dates.
function range() {
  return { start: S.from && S.from > S.period.start ? S.from : S.period.start,
           end: S.to && S.to < S.period.end ? S.to : S.period.end };
}
// Text for the "Attendance Period" label: the period itself, or the From/To range when dates are set.
function rangeText() {
  if (!S.from && !S.to) return S.period.label;
  if (S.from && S.to && S.from > S.to) return 'Check your dates';
  const r = range();
  return `${fmt(r.start)} – ${fmt(r.end)}`;
}
function updatePeriodLabel() {
  const el = $('#period-label');
  if (el) el.textContent = CONFIG.PERIODS.length > 1 && !S.from && !S.to ? '' : rangeText();
}
const inPeriod = a => { const r = range(); return a.date >= r.start && a.date <= r.end; };

// Days in the selected period up to today, each flagged scheduled (on) or not.
function days() {
  const today = new Date().toISOString().slice(0, 10), out = [];
  const r = range();
  for (let ms = Date.parse(r.start); ms <= Date.parse(r.end); ms += 864e5) {
    const d = new Date(ms), date = d.toISOString().slice(0, 10);
    if (date > today) break;
    out.push({ date, on: !CONFIG.NOT_SCHEDULED_WEEKDAYS.includes(d.getUTCDay()) });
  }
  return out;
}

const periodSel = () => `<select id="period" aria-label="Select period">${CONFIG.PERIODS.map((p, i) =>
  `<option value="${i}" ${p === S.period ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select>`;

const adminSelects = () => {
  const mcps = [...new Set(S.data.yps.map(y => y.mcp))].sort();
  const list = S.data.yps.filter(y => !S.mcp || y.mcp === S.mcp).sort((a, b) => a.name.localeCompare(b.name));
  return `<label>MCP<select id="f-mcp"><option value="">All MCPs</option>${mcps.map(m => `<option ${m === S.mcp ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
  <label>YP<select id="f-yp"><option value="">All YPs</option>${list.map(y => `<option value="${esc(y.code)}" ${y.code === S.yp ? 'selected' : ''}>${esc(y.name)} (${esc(y.code)})</option>`).join('')}</select></label>`;
};
const filterBar = (withSearch, admin) => `<div class="card filters">
  ${withSearch ? `<input class="search" id="q" type="search" placeholder="Search…" value="${esc(S.q)}" aria-label="Search">` : ''}
  ${admin ? adminSelects() : ''}
  <label class="half">From<input type="date" id="f-from" value="${S.from}" min="${S.period.start}" max="${S.period.end}"></label>
  <label class="half">To<input type="date" id="f-to" value="${S.to}" min="${S.period.start}" max="${S.period.end}"></label>
  <button class="btn" data-action="clear-dates">${admin ? 'Clear filters' : 'Clear dates'}</button>
  <span class="hint" id="range-note">${S.from && S.to && S.from > S.to ? '“From” is after “To”, so nothing matches.' : ''}</span></div>`;

/* ---------- login ---------- */
$('#demo-hint').hidden = !DEMO;

async function login(email) {
  const d = await fetchData(email);
  if (d.error) throw new Error(d.error);
  applyData(d, email);
  S.tab = d.role === 'admin' ? 'dashboard' : 'records';
  S.q = ''; S.sub = 'yp'; S.mcp = S.yp = '';
  try { sessionStorage.setItem('ffp_email', email); } catch {}
  show();
}

$('#login-form').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('#email').value.trim().toLowerCase(), btn = $('#login-btn'), err = $('#login-err');
  err.textContent = '';
  if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Enter a valid email address.'; return; }
  btn.disabled = true; btn.textContent = 'Checking…';
  try { await login(email); }
  catch (x) { err.textContent = x.message || 'Something went wrong. Try again.'; }
  finally { btn.disabled = false; btn.textContent = 'Check Attendance'; }
});

function signOut() {
  try { sessionStorage.removeItem('ffp_email'); } catch {}
  S.data = null; S.from = S.to = ''; S.mcp = S.yp = ''; S.sub = 'yp';
  document.body.classList.remove('nav-open'); $('#email').value = '';
  $('#yp-main').innerHTML = ''; $('#admin-main').innerHTML = '';
  ['#yp', '#admin'].forEach(s => $(s).hidden = true);
  $('#login').hidden = false;
}

function show() {
  const admin = S.data.role === 'admin';
  $('#login').hidden = true; $('#yp').hidden = admin; $('#admin').hidden = !admin;
  admin ? renderAdmin() : renderYP();
  window.scrollTo(0, 0);
}

/* ---------- YP portal ---------- */
const chip = (kind, text) => `<span class="chip ${kind}">${text}</span>`;
const UP = chip('ok', '✔ Uploaded'), NO = chip('warn', '◔ Not Uploaded');

function recordsTable(code, dys) {
  const rows = [...dys].reverse().map(d => {
    const cell = s => !d.on ? chip('mute', 'Not Scheduled' + (new Date(d.date + 'T00:00:00Z').getUTCDay() === 0 ? ' (Sunday)' : ''))
      : has(code, d.date, s) ? UP : NO;
    return `<tr><td>${fmt(d.date)}</td><td class="c">${cell('AM')}</td><td class="c">${cell('PM')}</td></tr>`;
  }).join('');
  return `<div class="tbl fit"><table><thead><tr><th>Date</th><th class="c">${CONFIG.SESSIONS.AM}</th><th class="c">${CONFIG.SESSIONS.PM}</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="3" class="empty">No days in this range yet.</td></tr>'}</tbody></table></div>`;
}

function summaryTable(code, dys) {
  const sc = dys.filter(d => d.on), exp = sc.length * 2;
  const am = sc.filter(d => has(code, d.date, 'AM')).length, pm = sc.filter(d => has(code, d.date, 'PM')).length;
  const row = (l, up, tot) => `<tr><td>${l}</td><td class="r">${up}</td><td class="r">${tot - up}</td><td class="r">${pct(up, tot)}%</td></tr>`;
  return `<div class="tbl fit"><table><thead><tr><th>Session</th><th class="r">Uploaded</th><th class="r">Missing</th><th class="r">Rate</th></tr></thead>
    <tbody>${row(CONFIG.SESSIONS.AM, am, sc.length)}${row(CONFIG.SESSIONS.PM, pm, sc.length)}${row('Overall', am + pm, exp)}</tbody></table></div>
    <p class="hint">${dys.length - sc.length} day(s) in this range had no attendance expected.</p>`;
}

function renderYPData() {
  const u = S.data.user, dys = days(), sc = dys.filter(d => d.on), exp = sc.length * 2;
  const am = sc.filter(d => has(u.code, d.date, 'AM')).length;
  const pm = sc.filter(d => has(u.code, d.date, 'PM')).length;
  $('#yp-data').innerHTML = `
    <section class="tiles">
      <div class="tile t-green"><span class="ico">☑</span><div><div class="big">${am}</div><div class="lbl">${CONFIG.SESSIONS.AM}</div></div></div>
      <div class="tile t-orange"><span class="ico">☑</span><div><div class="big">${pm}</div><div class="lbl">${CONFIG.SESSIONS.PM}</div></div></div>
      <div class="tile t-grey"><span class="ico">◎</span><div><div class="big">${am + pm}</div><div class="lbl">Total Uploaded Records</div></div></div>
      <div class="tile t-pink"><span class="ico" style="color:var(--orange)">%</span><div><div class="big">${pct(am + pm, exp)}%</div><div class="lbl">Attendance Rate (of ${exp} expected)</div></div></div>
    </section>
    <div class="tabs" role="tablist">
      <button class="${S.tab === 'records' ? 'on' : ''}" data-tab="records">Attendance Records</button>
      <button class="${S.tab === 'summary' ? 'on' : ''}" data-tab="summary">Summary</button>
    </div>
    ${S.tab === 'records' ? `<section class="card">${recordsTable(u.code, dys)}</section>
      <section class="legend"><b>Legend:</b>
        <div>${UP} Attendance received</div><div>${NO} No attendance record found</div>
        <div>${chip('mute', '— Not Scheduled')} No attendance expected</div></section>`
    : `<section class="card">${summaryTable(u.code, dys)}</section>`}`;
}

function renderYP() {
  const u = S.data.user;
  $('#yp-main').innerHTML = `
    <section class="card profile">
      <div class="who"><div class="avatar" aria-hidden="true">☺</div>
        <div><h2>Hello, ${esc(u.name)}</h2><div class="muted">YP Code: ${esc(u.code)}</div></div></div>
      <div class="kv"><span>Trade</span><b>${esc(u.trade)}</b></div>
      <div class="kv"><span>MCP Code</span><b>${esc(u.mcp)}</b></div>
      <div class="kv"><span>Attendance Period</span>${CONFIG.PERIODS.length > 1 ? periodSel() : ''}<b id="period-label"></b></div>
      <div>${stamp()}</div>
    </section>
    ${filterBar(false)}<div id="yp-data"></div>`;
  updatePeriodLabel();
  renderYPData();
}

/* ---------- admin dashboard ---------- */
const TITLES = { dashboard: ['MERL Attendance Dashboard', 'Overview of YP attendance submissions'],
  records: ['Attendance Records', 'Uploads for the current filters'] };
const NAV = [['dashboard', 'Dashboard'], ['records', 'Attendance Records']];

// Everything the admin pages show comes from here: the YPs matching the MCP/YP filters,
// and their de-duplicated uploads on scheduled days inside the date range.
function adminCalc() {
  const sc = days().filter(d => d.on), dset = new Set(sc.map(d => d.date));
  const yps = S.data.yps.filter(y => (!S.mcp || y.mcp === S.mcp) && (!S.yp || y.code === S.yp));
  const codes = new Set(yps.map(y => y.code)), seen = new Set(), A = [], byDate = {}, per = {};
  S.data.attendance.forEach(a => {
    const k = `${a.code}|${a.date}|${a.session}`;
    if (!codes.has(a.code) || !dset.has(a.date) || seen.has(k)) return;
    seen.add(k); A.push(a); byDate[a.date] = (byDate[a.date] || 0) + 1;
    const p = per[a.code] ||= { am: 0, pm: 0 }; a.session === 'AM' ? p.am++ : p.pm++;
  });
  return { sc, A, byDate, per, yps, exp: sc.length * 2 };
}

// Same four numbers a YP sees, summed over a list of YPs.
function agg(c, list) {
  let am = 0, pm = 0;
  list.forEach(y => { const p = c.per[y.code]; if (p) { am += p.am; pm += p.pm; } });
  const exp = list.length * c.exp, up = am + pm;
  return { am, pm, up, exp, miss: exp - up, rate: pct(up, exp) };
}
function groupMcp(c) {
  const g = {};
  c.yps.forEach(y => (g[y.mcp] ||= []).push(y));
  return Object.entries(g).map(([mcp, list]) => ({ mcp, yps: list.length, ...agg(c, list) }));
}
const hit = r => !S.q || Object.values(r).join(' ').toLowerCase().includes(S.q.toLowerCase());
const ypRows = c => c.yps.map(y => ({ ...y, ...agg(c, [y]) })).filter(hit).sort((a, b) => a.name.localeCompare(b.name));
const mcpRows = c => groupMcp(c).filter(hit).sort((a, b) => a.mcp.localeCompare(b.mcp));

const YP_COLS = [['Name', r => esc(r.name)], ['YP Code', r => esc(r.code)], ['Trade', r => esc(r.trade)], ['MCP', r => esc(r.mcp)],
  [CONFIG.SESSIONS.AM, r => r.am, 'r'], [CONFIG.SESSIONS.PM, r => r.pm, 'r'], ['Uploaded', r => r.up, 'r'], ['Missing', r => r.miss, 'r'], ['Rate', r => r.rate + '%', 'r']];
const MCP_COLS = [['MCP', r => esc(r.mcp)], ['YPs', r => r.yps, 'r'], [CONFIG.SESSIONS.AM, r => r.am, 'r'], [CONFIG.SESSIONS.PM, r => r.pm, 'r'],
  ['Uploaded', r => r.up, 'r'], ['Missing', r => r.miss, 'r'], ['Rate', r => r.rate + '%', 'r']];
const REC_COLS = [['Date', r => fmt(r.date)], ['YP Code', r => esc(r.code)], ['Name', r => esc(r.name)], ['Session', r => esc(r.session)]];

const tableHTML = (cols, rows) => rows.length ? `<div class="tbl wide"><table><thead><tr>${cols.map(c => `<th class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c[2] || ''}">${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${cols.length > 3 ? '<p class="swipe">Swipe sideways to see more columns →</p>' : ''}` : '<p class="empty">No matching records.</p>';
const limited = (cols, rows) => tableHTML(cols, rows.slice(0, 300)) + (rows.length > 300 ? `<p class="hint">Showing 300 of ${n(rows.length)}. Use search or the filters to narrow down.</p>` : '');

function renderAdmin() {
  $('#nav').innerHTML = NAV.map(([k, l]) => `<button class="nav ${S.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('');
  const [t, sub] = TITLES[S.tab];
  $('#admin-main').innerHTML = `<div class="head"><div><h1>${t}</h1><div class="muted">${sub}</div></div>
    <div class="head-actions">${stamp()}<button class="btn" data-action="refresh">↻ Refresh</button></div></div>
    ${S.tab === 'dashboard' ? `<div class="tabs" role="tablist">
      <button class="${S.sub === 'yp' ? 'on' : ''}" data-sub="yp">YPs</button>
      <button class="${S.sub === 'mcp' ? 'on' : ''}" data-sub="mcp">MCPs</button></div>` : ''}
    ${filterBar(true, true)}<div id="admin-data"></div>`;
  renderAdminData();
  document.body.classList.remove('nav-open');
}

function renderAdminData() {
  S.c = adminCalc();
  $('#admin-data').innerHTML = S.tab === 'dashboard' ? dashboardHTML(S.c) : '<section class="card" id="list"></section>';
  drawAdminList();
}

function metricsHTML(c, t) {
  const mcps = new Set(c.yps.map(y => y.mcp)).size;
  return `<section class="metrics">
    <div class="card kpi"><div class="big">${n(c.yps.length)}</div><div class="muted">Total YPs</div></div>
    <div class="card kpi"><div class="big">${n(mcps)}</div><div class="muted">MCPs</div></div>
    <div class="tile t-green"><span class="ico">☑</span><div><div class="big">${n(t.am)}</div><div class="lbl">${CONFIG.SESSIONS.AM}</div></div></div>
    <div class="tile t-orange"><span class="ico">☑</span><div><div class="big">${n(t.pm)}</div><div class="lbl">${CONFIG.SESSIONS.PM}</div></div></div>
    <div class="tile t-grey"><span class="ico">◎</span><div><div class="big">${n(t.up)}</div><div class="lbl">Total Uploaded Records</div></div></div>
    <div class="tile t-pink"><span class="ico" style="color:var(--orange)">%</span><div><div class="big">${t.rate}%</div><div class="lbl">Attendance Rate (of ${n(t.exp)} expected)</div></div></div>
  </section>`;
}

function trendChart(c) {
  const { sc, byDate, yps } = c, narrow = window.innerWidth < 600, W = narrow ? 340 : 600, H = narrow ? 210 : 230, L = 40, R = 26, T = 10, B = 28, k = sc.length;
  if (!k) return '<p class="empty">No days in this range yet.</p>';
  const X = i => L + (k > 1 ? i * (W - L - R) / (k - 1) : 0);
  const Y = v => T + (100 - v) / 100 * (H - T - B);
  const line = sc.map((d, i) => [X(i), Y(Math.min(100, pct(byDate[d.date] || 0, yps.length * 2)))].join(',')).join(' ');
  const grid = [0, 20, 40, 60, 80, 100].map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e3e6ea"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="#66707a">${v}%</text>`).join('');
  const step = Math.max(1, Math.ceil(k / (narrow ? 5 : 8)));
  const xl = sc.map((d, i) => i % step ? '' : `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#66707a">${short(d.date)}</text>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily upload rate">${grid}
    <polygon points="${L},${Y(0)} ${line} ${X(k - 1)},${Y(0)}" fill="#f26b0f" opacity=".15"/>
    <polyline points="${line}" fill="none" stroke="#f26b0f" stroke-width="2.5"/>${xl}</svg>`;
}

function dashboardHTML(c) {
  const t = agg(c, c.yps), amP = pct(t.am, t.up);
  const side = S.sub === 'yp'
    ? `<div class="card panel"><h3>Attendance by Schedule</h3><div class="donut-wrap">
        <div class="donut" style="background:conic-gradient(var(--orange) 0 ${amP}%,#fbc79a 0)"><div><span><b>${n(t.up)}</b>Records</span></div></div>
        <div class="key"><div><i style="background:var(--orange)"></i>${CONFIG.SESSIONS.AM}<br>${n(t.am)} (${amP}%)</div>
          <div><i style="background:#fbc79a"></i>${CONFIG.SESSIONS.PM}<br>${n(t.pm)} (${t.up ? 100 - amP : 0}%)</div></div></div></div>`
    : `<div class="card panel"><h3>Lowest attendance rate by MCP</h3>${[...groupMcp(c)].sort((a, b) => a.rate - b.rate).slice(0, 8)
        .map(m => `<div class="rbar"><span>${esc(m.mcp)}</span><i style="width:${m.rate}%"></i><b>${m.rate}%</b></div>`).join('') || '<p class="empty">No data.</p>'}</div>`;
  return `${metricsHTML(c, t)}
    <section class="panels"><div class="card panel"><h3>Attendance Upload Trend</h3>${trendChart(c)}</div>${side}</section>
    <section class="card" id="list"></section><div class="stack" id="detail"></div>`;
}

// Fills the table(s) under the charts; re-run on every search keystroke without redrawing the charts.
function drawAdminList() {
  const c = S.c;
  let html = '', detail = '';
  if (S.tab === 'records') {
    const name = {}; c.yps.forEach(y => name[y.code] = y.name);
    html = limited(REC_COLS, c.A.map(a => ({ date: a.date, code: a.code, name: name[a.code] || '', session: CONFIG.SESSIONS[a.session] || a.session }))
      .filter(hit).sort((a, b) => b.date.localeCompare(a.date)));
  } else if (S.sub === 'yp') {
    html = '<h3>YP details</h3>' + limited(YP_COLS, ypRows(c));
    if (S.yp && c.yps[0]) {   // one YP picked: show exactly what that YP sees
      const y = c.yps[0], dys = days();
      detail = `<div class="panels2"><section class="card"><h3>${esc(y.name)}: attendance records</h3>${recordsTable(y.code, dys)}</section>
        <section class="card"><h3>Summary</h3>${summaryTable(y.code, dys)}</section></div>`;
    }
  } else {
    html = '<h3>MCP details</h3>' + limited(MCP_COLS, mcpRows(c));
    if (S.mcp) detail = `<section class="card"><h3>YPs under ${esc(S.mcp)}</h3>${limited(YP_COLS, ypRows(c))}</section>`;
  }
  $('#list').innerHTML = html;
  const d = $('#detail'); if (d) d.innerHTML = detail;
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action],[data-tab],[data-sub]');
  if (!el) return;
  if (el.dataset.action === 'signout') return signOut();
  if (el.dataset.action === 'refresh') return doRefresh(el);
  if (el.dataset.action === 'clear-dates') { S.from = S.to = ''; if (S.data.role === 'admin') S.mcp = S.yp = S.q = ''; return S.data.role === 'admin' ? renderAdmin() : renderYP(); }
  if (el.dataset.action === 'menu') return document.body.classList.toggle('nav-open');
  if (el.dataset.sub) { S.sub = el.dataset.sub; S.q = ''; return renderAdmin(); }
  if (el.dataset.tab) { S.tab = el.dataset.tab; S.q = ''; S.data.role === 'admin' ? renderAdmin() : renderYP(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'period') {
    S.period = CONFIG.PERIODS[+e.target.value]; S.from = S.to = '';
    return S.data.role === 'admin' ? renderAdmin() : renderYP();
  }
  if (e.target.id === 'f-mcp' || e.target.id === 'f-yp') {
    if (e.target.id === 'f-mcp') { S.mcp = e.target.value; if (S.yp && !S.data.yps.some(y => y.code === S.yp && (!S.mcp || y.mcp === S.mcp))) S.yp = ''; }
    else S.yp = e.target.value;
    return renderAdmin();
  }
  if (e.target.id === 'f-from' || e.target.id === 'f-to') {
    // Only the data below re-renders, so the date boxes keep focus while typing.
    S.from = $('#f-from').value; S.to = $('#f-to').value;
    $('#range-note').textContent = S.from && S.to && S.from > S.to ? '“From” is after “To”, so nothing matches.' : '';
    S.data.role === 'admin' ? renderAdminData() : (updatePeriodLabel(), renderYPData());
  }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; drawAdminList(); } });

let wasNarrow = window.innerWidth < 600;
window.addEventListener('resize', () => {
  const now = window.innerWidth < 600;
  if (now !== wasNarrow) { wasNarrow = now; if (S.data && S.data.role === 'admin' && S.tab === 'dashboard') renderAdminData(); }
});

// Stay signed in across page refreshes within the same browser tab.
try { const saved = sessionStorage.getItem('ffp_email'); if (saved) login(saved).catch(signOut); } catch {}
