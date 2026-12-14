// Astra Reviews: dashboard κλινικής (κριτικές + reactivation). Vanilla JS + Supabase.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const INIT_HASH = location.hash; // πριν το διαβάσει/σβήσει το supabase-js (invite / recovery)
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dm = (d) => (d ? new Date(d).toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: '2-digit' }) : '–');
const dt = (d) => (d ? new Date(d).toLocaleString('el-GR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
const stars = (n) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '');
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }

const state = { user: null, clinics: [], clinic: null, tab: 'reviews' };

// ---------- Βοηθητικά ----------
export function normPhone(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return '';
  const plus = s.startsWith('+');
  s = s.replace(/\D/g, '');
  if (!s) return '';
  if (plus) return '+' + s;
  if (s.startsWith('00')) return '+' + s.slice(2);
  if (s.length === 10 && /^(69|2)/.test(s)) return '+30' + s;
  if (s.length === 12 && s.startsWith('30')) return '+' + s;
  return '';
}
const isMobile = (p) => /^\+3069\d{8}$/.test(p) || (/^\+\d{10,15}$/.test(p) && !p.startsWith('+30'));

export function parseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
  if (typeof v === 'number' && v > 20000 && v < 80000) { // Excel serial
    const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000); return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
function token() { const b = crypto.getRandomValues(new Uint8Array(9)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_'); }
function fill(tpl, contact, link) {
  return tpl.replaceAll('{όνομα}', (contact.name || '').split(' ')[0] || '').replaceAll('{κλινική}', state.clinic.name).replaceAll('{link}', link)
    .replace(/\s+,/g, ',').replace(/ {2,}/g, ' ').trim();
}
function smsParts(text) { const gsm = /^[\x20-\x7E\n€]*$/.test(text); const per = gsm ? 160 : 70; const multi = gsm ? 153 : 67; return text.length <= per ? 1 : Math.ceil(text.length / multi); }
const linkFor = (t) => `${location.origin}/stars/r/?t=${t}`;

async function fetchAll(q) { // σελιδοποίηση πάνω από 1000 γραμμές
  const out = []; for (let from = 0; ; from += 1000) { const { data, error } = await q().range(from, from + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } return out;
}

// ---------- Auth ----------
async function boot() {
  if (SUPABASE_URL.includes('YOUR-PROJECT')) { document.body.innerHTML = '<div class="login"><div class="card"><h2>Astra Stars</h2><p class="soft">Ετοιμάζεται. Σύντομα κοντά σας.</p></div></div>'; return; }
  const { data: { session } } = await sb.auth.getSession();
  const needPw = /type=(invite|recovery)/.test(INIT_HASH) || sessionStorage.getItem('rv_setpw') === '1';
  if (session && needPw) { sessionStorage.setItem('rv_setpw', '1'); history.replaceState(null, '', location.pathname); return showSetPassword(); }
  if (!session) { $('login').classList.remove('hide'); return; }
  state.user = session.user;
  const { data: clinics, error } = await sb.from('clinics').select('*').order('name');
  if (error) { toast(error.message); return; }
  state.clinics = clinics || [];
  if (!state.clinics.length) { $('login').classList.remove('hide'); $('loginMsg').textContent = 'Ο λογαριασμός δεν είναι συνδεδεμένος με κλινική.'; return; }
  const saved = localStorage.getItem('rv_clinic');
  state.clinic = state.clinics.find((c) => c.id === saved) || state.clinics[0];
  if (state.clinics.length > 1) {
    const sel = $('clinicSel'); sel.classList.remove('hide');
    sel.innerHTML = state.clinics.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    sel.value = state.clinic.id;
    sel.onchange = () => { state.clinic = state.clinics.find((c) => c.id === sel.value); localStorage.setItem('rv_clinic', sel.value); render(); };
  }
  $('login').classList.add('hide'); $('app').classList.remove('hide');
  render();
}
$('loginBtn').onclick = async () => {
  $('loginMsg').textContent = '';
  const { error } = await sb.auth.signInWithPassword({ email: $('em').value.trim(), password: $('pw').value });
  if (error) { $('loginMsg').textContent = 'Λάθος email ή κωδικός.'; return; }
  boot();
};
function showSetPassword() {
  $('app').classList.add('hide'); const box = $('login'); box.classList.remove('hide');
  box.innerHTML = `<div class="card"><h2>Ορίστε τον κωδικό σας</h2><label for="np">Νέος κωδικός (τουλάχιστον 8 χαρακτήρες)</label><input id="np" type="password" autocomplete="new-password">
    <div style="margin-top:14px"><button class="pri" id="npBtn" style="width:100%">Αποθήκευση</button></div><p class="soft small" id="npMsg"></p></div>`;
  $('npBtn').onclick = async () => {
    const v = $('np').value; if (v.length < 8) { $('npMsg').textContent = 'Τουλάχιστον 8 χαρακτήρες.'; return; }
    const { error } = await sb.auth.updateUser({ password: v });
    if (error) { $('npMsg').textContent = error.message; return; }
    sessionStorage.removeItem('rv_setpw'); location.reload();
  };
}
$('forgot').onclick = async (e) => {
  e.preventDefault(); const em = $('em').value.trim(); if (!em) { $('loginMsg').textContent = 'Γράψτε πρώτα το email σας.'; return; }
  await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + '/stars/' });
  $('loginMsg').textContent = 'Αν υπάρχει λογαριασμός, στείλαμε email για νέο κωδικό.';
};
$('pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('loginBtn').click(); });
$('logout').onclick = async () => { await sb.auth.signOut(); location.reload(); };
$('tabs').onclick = (e) => { const b = e.target.closest('button[data-t]'); if (!b) return; state.tab = b.dataset.t; [...$('tabs').children].forEach((x) => x.classList.toggle('on', x === b)); render(); };

function render() {
  $('clinicName').textContent = state.clinic.name + (state.clinic.sms_mode === 'test' ? ' · δοκιμαστική λειτουργία' : '');
  ({ reviews: viewReviews, contacts: viewContacts, reactivation: viewReactivation, settings: viewSettings })[state.tab]();
}

// ---------- Αποστολή (δημιουργία μηνυμάτων) ----------
async function queueMessages(kind, contacts, template, campaignId = null) {
  const c = state.clinic; const test = c.sms_mode === 'test';
  const delay = kind === 'review' ? c.review_delay_minutes : 0;
  const sendAfter = new Date(Date.now() + delay * 60000).toISOString();
  const rows = contacts.filter((k) => !k.opted_out && isMobile(k.phone)).map((k) => {
    const t = token();
    return { clinic_id: c.id, contact_id: k.id, campaign_id: campaignId, kind, token: t, body: fill(template, k, linkFor(t)),
      status: test ? 'test' : 'queued', send_after: sendAfter, sent_at: test ? new Date().toISOString() : null };
  });
  for (let i = 0; i < rows.length; i += 500) { const { error } = await sb.from('messages').insert(rows.slice(i, i + 500)); if (error) throw error; }
  return rows.length;
}

// ---------- Αποστολή από το κινητό της κλινικής (δωρεάν) ----------
// Ανοίγει το SMS ή το WhatsApp της συσκευής με το μήνυμα έτοιμο· η υποδοχή πατάει «αποστολή».
function openPhone(via) { return via === 'wa' ? window.open('', '_blank') : null; } // ανοίγει αμέσως (μέσα στο κλικ) για να μην το μπλοκάρει ο browser
async function sendFromPhone(via, contact, template, win) {
  const c = state.clinic; const t = token(); const body = fill(template, contact, linkFor(t)); const now = new Date().toISOString();
  const { error } = await sb.from('messages').insert({ clinic_id: c.id, contact_id: contact.id, kind: 'review', token: t, body, status: 'sent', send_after: now, sent_at: now });
  if (error) { if (win) win.close(); throw error; }
  const digits = contact.phone.replace(/\D/g, '');
  if (via === 'wa') { const u = `https://wa.me/${digits}?text=${encodeURIComponent(body)}`; if (win) win.location.href = u; else location.href = u; }
  else location.href = `sms:${contact.phone}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(body)}`;
}
async function contactFor(name, phone) {
  const c = state.clinic;
  const { data: ex } = await sb.from('contacts').select('*').eq('clinic_id', c.id).eq('phone', phone).maybeSingle();
  let contact;
  if (ex) { contact = ex; if (name && !ex.name) { await sb.from('contacts').update({ name }).eq('id', ex.id); contact.name = name; } }
  else { const { data, error } = await sb.from('contacts').insert({ clinic_id: c.id, name, phone, source: 'manual', last_visit: new Date().toISOString().slice(0, 10) }).select().single(); if (error) throw error; contact = data; }
  if (!contact.opted_out) await sb.from('contacts').update({ last_visit: new Date().toISOString().slice(0, 10) }).eq('id', contact.id);
  return contact;
}

// ---------- Κριτικές ----------
async function viewReviews() {
  const c = state.clinic;
  $('view').innerHTML = `
  <div class="kpis" id="kp"></div>
  <div class="card">
    <h2>Νέο αίτημα κριτικής</h2>
    <p class="soft small" style="margin-top:0">Μόνο για όποιον θέλετε εσείς. Πατήστε <b>SMS</b> ή <b>WhatsApp</b>: ανοίγει το κινητό σας με το μήνυμα έτοιμο και πατάτε αποστολή. Χωρίς χρέωση.</p>
    <div class="row">
      <input id="rvName" placeholder="Όνομα" autocomplete="off">
      <input id="rvPhone" placeholder="Κινητό" inputmode="tel" autocomplete="off">
      <button class="pri fit" id="rvSms">SMS</button>
      <button class="pri fit" id="rvWa">WhatsApp</button>
    </div>
    <p class="small" style="margin:8px 0 0"><a href="#" id="rvSend">Ή αυτόματο SMS ${c.review_delay_minutes >= 60 ? Math.round(c.review_delay_minutes / 60) + ' ώρες' : c.review_delay_minutes + ' λεπτά'} αργότερα${c.sms_mode === 'test' ? ' (δοκιμή: δεν στέλνεται)' : ''}</a></p>
    <div id="rvSug" class="small soft" style="margin-top:6px"></div>
  </div>
  <div class="card"><h2>Αιτήματα</h2><div class="tablewrap" id="rvList">Φόρτωση…</div></div>`;

  const nameEl = $('rvName'), phoneEl = $('rvPhone');
  let pick = null;
  nameEl.oninput = async () => {
    pick = null; const q = nameEl.value.trim(); if (q.length < 2) { $('rvSug').innerHTML = ''; return; }
    const { data } = await sb.from('contacts').select('id,name,phone,opted_out').eq('clinic_id', c.id).ilike('name', `%${q}%`).limit(6);
    $('rvSug').innerHTML = (data || []).map((k) => `<button class="ghost" data-id="${k.id}" data-n="${esc(k.name)}" data-p="${esc(k.phone)}">${esc(k.name)} · ${esc(k.phone)}${k.opted_out ? ' (δεν θέλει SMS)' : ''}</button>`).join('');
  };
  $('rvSug').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; pick = b.dataset.id; nameEl.value = b.dataset.n; phoneEl.value = b.dataset.p; $('rvSug').innerHTML = ''; };
  const go = async (via) => {
    const phone = normPhone(phoneEl.value); const name = nameEl.value.trim();
    if (!isMobile(phone)) { toast('Το κινητό δεν είναι σωστό.'); return; }
    const win = via === 'wa' ? openPhone('wa') : null;
    try {
      const contact = await contactFor(name, phone);
      if (contact.opted_out) { if (win) win.close(); toast('Αυτός ο πελάτης έχει ζητήσει να μην παίρνει μηνύματα.'); return; }
      if (via === 'auto') {
        const n = await queueMessages('review', [contact], c.review_template);
        toast(n ? (c.sms_mode === 'test' ? 'Δημιουργήθηκε (δοκιμή, δεν στάλθηκε SMS).' : 'Θα σταλεί σε λίγο.') : 'Δεν στάλθηκε.');
      } else await sendFromPhone(via, contact, c.review_template, win);
      nameEl.value = ''; phoneEl.value = ''; pick = null; loadReviewList();
    } catch (e) { if (win) win.close(); toast(e.message); }
  };
  $('rvSms').onclick = () => go('sms');
  $('rvWa').onclick = () => go('wa');
  $('rvSend').onclick = (e) => { e.preventDefault(); go('auto'); };
  loadReviewList();
}

async function loadReviewList() {
  const c = state.clinic;
  const { data, error } = await sb.from('messages').select('id,token,status,created_at,send_after,opened_at,rating,comment,rated_at,google_clicked_at,body,contacts(name,phone)')
    .eq('clinic_id', c.id).eq('kind', 'review').order('created_at', { ascending: false }).limit(300);
  if (error) { $('rvList').textContent = error.message; return; }
  const all = data || [];
  const rated = all.filter((m) => m.rating);
  const avg = rated.length ? (rated.reduce((a, m) => a + m.rating, 0) / rated.length).toFixed(1) : '–';
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '–');
  $('kp').innerHTML = [
    [all.length, 'αιτήματα'], [pct(all.filter((m) => m.opened_at).length, all.length), 'άνοιξαν'],
    [rated.length, 'βαθμολόγησαν'], [avg, 'μέσος όρος ★'], [all.filter((m) => m.google_clicked_at).length, 'πήγαν στη Google'],
    [rated.filter((m) => m.rating <= 3).length, 'παράπονα (1–3★)'],
  ].map(([v, l]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join('');
  if (!all.length) { $('rvList').innerHTML = '<p class="soft">Δεν έχει σταλεί ακόμα κανένα αίτημα.</p>'; return; }
  const st = (m) => m.status === 'test' ? '<span class="chip">δοκιμή</span>' : m.status === 'queued' ? `<span class="chip">φεύγει ${dt(m.send_after)}</span>` : m.status === 'sent' ? `<span class="chip ok">στάλθηκε ${dt(m.created_at)}</span>` : `<span class="chip bad">${m.status}</span>`;
  $('rvList').innerHTML = `<table><tr><th>Πελάτης</th><th>Κατάσταση</th><th>Βαθμός</th><th>Σχόλιο</th><th class="m-hide">Google</th></tr>
  ${all.map((m) => `<tr class="${m.rating && m.rating <= 3 ? 'bad-row' : ''}"><td>${esc(m.contacts?.name || '')}<div class="soft small">${esc(m.contacts?.phone || '')} · ${dm(m.created_at)}</div></td>
    <td>${st(m)}${m.opened_at ? '<div class="small soft">άνοιξε ' + dt(m.opened_at) + '</div>' : ''}${m.status === 'test' ? `<div class="small"><a href="${linkFor(m.token)}" target="_blank" rel="noopener">άνοιγμα σελίδας</a></div>` : ''}</td>
    <td class="stars">${stars(m.rating)}</td><td>${esc(m.comment)}</td><td class="m-hide">${m.google_clicked_at ? '✓' : ''}</td></tr>`).join('')}</table>`;
}

// ---------- Πελάτες ----------
async function viewContacts() {
  $('view').innerHTML = `
  <div class="card">
    <h2>Εισαγωγή λίστας</h2>
    <p class="soft small" style="margin-top:0">Excel ή CSV από το πρόγραμμα της κλινικής (π.χ. Treatwell, ημερολόγιο). Χρειάζεται τουλάχιστον στήλη με κινητό. Οι υπάρχοντες πελάτες ενημερώνονται, δεν διπλασιάζονται.</p>
    <input type="file" id="file" accept=".csv,.xlsx,.xls,.txt">
    <div id="map" style="margin-top:12px"></div>
  </div>
  <div class="card">
    <div class="row"><h2 style="margin:0">Πελάτες <span class="soft" id="cnt"></span></h2><input id="q" placeholder="Αναζήτηση ονόματος ή τηλεφώνου" class="fit" style="max-width:320px"></div>
    <div class="tablewrap" id="list" style="margin-top:10px">Φόρτωση…</div>
  </div>`;
  $('file').onchange = onFile;
  let timer; $('q').oninput = () => { clearTimeout(timer); timer = setTimeout(loadContacts, 250); };
  loadContacts();
}

async function loadContacts() {
  const c = state.clinic; const q = $('q')?.value.trim() || '';
  let query = sb.from('contacts').select('*', { count: 'exact' }).eq('clinic_id', c.id).order('last_visit', { ascending: false, nullsFirst: false }).limit(200);
  if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q.replace(/\D/g, '') || q}%`);
  const { data, count, error } = await query;
  if (error) { $('list').textContent = error.message; return; }
  $('cnt').textContent = `(${count ?? 0})`;
  if (!data.length) { $('list').innerHTML = '<p class="soft">Κανένας πελάτης ακόμα. Ανεβάστε λίστα παραπάνω.</p>'; return; }
  $('list').innerHTML = `<table><tr><th>Όνομα</th><th>Κινητό</th><th>Τελευταία επίσκεψη</th><th class="m-hide">Πηγή</th><th></th></tr>
  ${data.map((k) => `<tr><td>${esc(k.name)}</td><td>${esc(k.phone)}</td><td>${dm(k.last_visit)}</td><td class="m-hide"><span class="chip">${esc(k.source)}</span></td>
   <td>${k.opted_out ? '<span class="chip bad">δεν θέλει SMS</span>' : `<span class="soft small">Ζήτα κριτική:</span> <button class="ghost" data-rv="${k.id}" data-via="sms">SMS</button> <button class="ghost" data-rv="${k.id}" data-via="wa">WhatsApp</button>`}</td></tr>`).join('')}</table>
  ${count > 200 ? '<p class="soft small">Εμφανίζονται οι 200 πιο πρόσφατοι. Χρησιμοποιήστε την αναζήτηση.</p>' : ''}`;
  $('list').onclick = async (e) => {
    const b = e.target.closest('button[data-rv]'); if (!b) return;
    const k = data.find((x) => x.id === b.dataset.rv);
    if (!isMobile(k.phone)) { toast('Το τηλέφωνο δεν είναι κινητό.'); return; }
    const win = b.dataset.via === 'wa' ? openPhone('wa') : null;
    try { await sendFromPhone(b.dataset.via, k, state.clinic.review_template, win); } catch (err) { if (win) win.close(); toast(err.message); }
  };
}

const GUESS = {
  name: /^(name|full ?name|client|customer|πελάτ|όνομα|ονοματεπ|ονοματ)/i,
  first: /^(first|όνομα$)/i, last: /^(last|surname|επώνυμ)/i,
  phone: /(mobile|phone|tel|κινητ|τηλ)/i, email: /(e-?mail)/i,
  last_visit: /(last ?visit|last ?appointment|τελευτ|ημερομην|date|ραντεβ)/i,
};
async function onFile(e) {
  const f = e.target.files[0]; if (!f) return;
  const XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
  const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: true });
  if (!rows.length) { toast('Το αρχείο είναι άδειο.'); return; }
  const cols = Object.keys(rows[0]);
  const guess = (k) => cols.find((c) => GUESS[k].test(c.trim())) || '';
  const phoneGuess = guess('phone') || cols.find((c) => rows.slice(0, 20).filter((r) => isMobile(normPhone(r[c]))).length >= 3) || '';
  const fields = [['name', 'Ονοματεπώνυμο'], ['first', 'ή Όνομα'], ['last', 'και Επώνυμο'], ['phone', 'Κινητό *'], ['email', 'Email'], ['last_visit', 'Τελευταία επίσκεψη']];
  const pre = { name: guess('name'), first: '', last: guess('last'), phone: phoneGuess, email: guess('email'), last_visit: guess('last_visit') };
  if (pre.name && pre.last && pre.name !== pre.last) { pre.first = pre.name; pre.name = ''; }
  $('map').innerHTML = `<p class="small"><b>${rows.length}</b> γραμμές στο «${esc(f.name)}». Ελέγξτε ποια στήλη είναι τι:</p>
   <div class="row">${fields.map(([k, l]) => `<div><label>${l}</label><select data-f="${k}"><option value="">—</option>${cols.map((c) => `<option ${pre[k] === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>`).join('')}</div>
   <div id="prev" class="muted-box" style="margin-top:10px"></div>
   <div style="margin-top:10px"><button class="pri" id="doImp">Εισαγωγή</button></div>`;
  const map = () => Object.fromEntries([...$('map').querySelectorAll('select')].map((s) => [s.dataset.f, s.value]));
  const build = () => {
    const m = map(); const out = new Map(); let bad = 0;
    for (const r of rows) {
      const phone = normPhone(r[m.phone]); if (!isMobile(phone)) { bad++; continue; }
      const name = (m.name ? String(r[m.name]) : [m.first && r[m.first], m.last && r[m.last]].filter(Boolean).join(' ')).trim();
      const lv = m.last_visit ? parseDate(r[m.last_visit]) : null;
      const prev = out.get(phone);
      out.set(phone, { name: name || prev?.name || '', phone, email: m.email ? String(r[m.email]).trim() : prev?.email || '', last_visit: [lv, prev?.last_visit].filter(Boolean).sort().pop() || null });
    }
    return { list: [...out.values()], bad };
  };
  const preview = () => { const { list, bad } = build(); $('prev').textContent = `${list.length} πελάτες με κινητό` + (bad ? ` · ${bad} γραμμές χωρίς σωστό κινητό (παραλείπονται)` : '') + (list[0] ? `\nπ.χ. ${list[0].name} · ${list[0].phone} · ${list[0].last_visit || 'χωρίς ημερομηνία'}` : ''); };
  $('map').onchange = preview; preview();
  $('doImp').onclick = async () => {
    const { list } = build(); if (!list.length) return; $('doImp').disabled = true; $('doImp').textContent = 'Εισαγωγή…';
    try {
      const c = state.clinic;
      const existing = await fetchAll(() => sb.from('contacts').select('id,phone,name,email,last_visit').eq('clinic_id', c.id));
      const byPhone = new Map(existing.map((x) => [x.phone, x]));
      const src = /treatwell/i.test(f.name) ? 'treatwell' : 'csv';
      let added = 0, updated = 0; const ins = [], upd = [];
      for (const k of list) {
        const ex = byPhone.get(k.phone);
        if (!ex) { ins.push({ clinic_id: c.id, ...k, source: src }); added++; continue; }
        const lv = [k.last_visit, ex.last_visit].filter(Boolean).sort().pop() || null;
        if (lv !== ex.last_visit || (!ex.name && k.name) || (!ex.email && k.email)) { upd.push({ id: ex.id, clinic_id: c.id, phone: ex.phone, name: ex.name || k.name, email: ex.email || k.email, last_visit: lv }); updated++; }
      }
      for (let i = 0; i < ins.length; i += 500) { const { error } = await sb.from('contacts').insert(ins.slice(i, i + 500)); if (error) throw error; }
      for (let i = 0; i < upd.length; i += 500) { const { error } = await sb.from('contacts').upsert(upd.slice(i, i + 500)); if (error) throw error; }
      await sb.from('imports').insert({ clinic_id: c.id, filename: f.name, rows_total: rows.length, rows_added: added, rows_updated: updated });
      toast(`Έγινε: ${added} νέοι, ${updated} ενημερώθηκαν.`); $('map').innerHTML = ''; $('file').value = ''; loadContacts();
    } catch (err) { toast(err.message); $('doImp').disabled = false; $('doImp').textContent = 'Εισαγωγή'; }
  };
}

// ---------- Reactivation ----------
async function viewReactivation() {
  const c = state.clinic;
  $('view').innerHTML = `
  <div class="card">
    <h2>Νέα καμπάνια reactivation</h2>
    <p class="soft small" style="margin-top:0">SMS σε πελάτες που έχουν καιρό να έρθουν. Όσοι έχουν ζητήσει να μην παίρνουν SMS εξαιρούνται πάντα.</p>
    <div class="row">
      <div><label>Δεν έχουν έρθει τους τελευταίους</label><select id="mo">${[2, 3, 4, 6, 9, 12, 18, 24].map((m) => `<option value="${m}" ${m === 6 ? 'selected' : ''}>${m} μήνες</option>`).join('')}</select></div>
      <div><label>Αλλά ήρθαν μέσα στους τελευταίους</label><select id="max"><option value="0">χωρίς όριο</option>${[12, 24, 36].map((m) => `<option value="${m}" ${m === 24 ? 'selected' : ''}>${m} μήνες</option>`).join('')}</select></div>
      <div><label>Να μην έχουν πάρει reactivation SMS τις τελευταίες</label><select id="cool">${[30, 60, 90].map((d) => `<option value="${d}" ${d === 60 ? 'selected' : ''}>${d} μέρες</option>`).join('')}</select></div>
    </div>
    <label>Όνομα καμπάνιας</label><input id="cname" value="Reactivation ${new Date().toLocaleDateString('el-GR', { month: 'long', year: 'numeric' })}">
    <label>Μήνυμα ({όνομα}, {κλινική}, {link})</label><textarea id="tpl">${esc(c.reactivation_template)}</textarea>
    <div id="rprev" class="muted-box" style="margin-top:10px">…</div>
    <div style="margin-top:10px" class="row"><button class="pri fit" id="go" disabled>Δημιουργία</button><span class="soft small" id="rinfo"></span></div>
  </div>
  <div class="card"><h2>Καμπάνιες</h2><div class="tablewrap" id="camps">Φόρτωση…</div></div>`;
  let targets = [];
  const refresh = async () => {
    const mo = +$('mo').value, max = +$('max').value, cool = +$('cool').value;
    const before = new Date(); before.setMonth(before.getMonth() - mo);
    let q = () => { let x = sb.from('contacts').select('id,name,phone,last_visit,opted_out').eq('clinic_id', c.id).eq('opted_out', false).lte('last_visit', before.toISOString().slice(0, 10));
      if (max) { const after = new Date(); after.setMonth(after.getMonth() - max); x = x.gte('last_visit', after.toISOString().slice(0, 10)); } return x; };
    const list = await fetchAll(q);
    const since = new Date(Date.now() - cool * 86400000).toISOString();
    const recent = await fetchAll(() => sb.from('messages').select('contact_id').eq('clinic_id', c.id).eq('kind', 'reactivation').gte('created_at', since));
    const skip = new Set(recent.map((r) => r.contact_id));
    targets = list.filter((k) => !skip.has(k.id) && isMobile(k.phone));
    const sample = targets[0] || { name: 'Μαρία Παπαδοπούλου' };
    const txt = fill($('tpl').value, sample, linkFor('ΧΧΧΧΧΧ'));
    $('rprev').textContent = `${txt}\n\n— ${txt.length} χαρακτήρες · ${smsParts(txt)} SMS ανά πελάτη`;
    $('rinfo').textContent = `${targets.length} πελάτες` + (skip.size ? ` (εξαιρέθηκαν ${skip.size} που πήραν πρόσφατα)` : '') + ` · ~${targets.length * smsParts(txt)} SMS`;
    $('go').disabled = !targets.length;
  };
  ['mo', 'max', 'cool'].forEach((id) => ($(id).onchange = refresh)); let t; $('tpl').oninput = () => { clearTimeout(t); t = setTimeout(refresh, 300); };
  $('go').onclick = async () => {
    if (!confirmInline(`Δημιουργία καμπάνιας για ${targets.length} πελάτες;`)) return;
    $('go').disabled = true;
    try {
      const { data: camp, error } = await sb.from('campaigns').insert({ clinic_id: c.id, kind: 'reactivation', name: $('cname').value.trim(), template: $('tpl').value }).select().single();
      if (error) throw error;
      const n = await queueMessages('reactivation', targets, $('tpl').value, camp.id);
      toast(c.sms_mode === 'test' ? `Δημιουργήθηκαν ${n} μηνύματα (δοκιμή, δεν στάλθηκαν).` : `${n} μηνύματα μπήκαν για αποστολή.`);
      viewReactivation();
    } catch (err) { toast(err.message); $('go').disabled = false; }
  };
  refresh(); loadCampaigns();
}
function confirmInline(msg) { const b = $('go'); if (b.dataset.armed) { delete b.dataset.armed; b.textContent = 'Δημιουργία'; return true; } b.dataset.armed = '1'; b.textContent = 'Πάτα ξανά για επιβεβαίωση'; $('rinfo').textContent = msg; setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; b.textContent = 'Δημιουργία'; } }, 6000); return false; }

async function loadCampaigns() {
  const c = state.clinic;
  const { data: camps } = await sb.from('campaigns').select('id,name,created_at').eq('clinic_id', c.id).eq('kind', 'reactivation').order('created_at', { ascending: false });
  if (!camps?.length) { $('camps').innerHTML = '<p class="soft">Καμία καμπάνια ακόμα.</p>'; return; }
  const msgs = await fetchAll(() => sb.from('messages').select('campaign_id,status,opened_at,booking_clicked_at').eq('clinic_id', c.id).eq('kind', 'reactivation'));
  $('camps').innerHTML = `<table><tr><th>Καμπάνια</th><th>Μηνύματα</th><th>Άνοιξαν</th><th>Πάτησαν «ραντεβού»</th></tr>${camps.map((k) => {
    const m = msgs.filter((x) => x.campaign_id === k.id);
    return `<tr><td>${esc(k.name)}<div class="soft small">${dm(k.created_at)}</div></td><td>${m.length}${m.some((x) => x.status === 'test') ? ' <span class="chip">δοκιμή</span>' : ''}</td><td>${m.filter((x) => x.opened_at).length}</td><td>${m.filter((x) => x.booking_clicked_at).length}</td></tr>`;
  }).join('')}</table>`;
}

// ---------- Ρυθμίσεις ----------
function viewSettings() {
  const c = state.clinic;
  const f = (k, l, type = 'text', hint = '') => `<label>${l}</label><input id="s_${k}" type="${type}" value="${esc(c[k])}">${hint ? `<div class="soft small">${hint}</div>` : ''}`;
  $('view').innerHTML = `<div class="card"><h2>Ρυθμίσεις κλινικής</h2>
    ${f('name', 'Όνομα κλινικής')}
    ${f('sender_name', 'Όνομα αποστολέα SMS', 'text', 'Έως 11 λατινικοί χαρακτήρες, π.χ. EPDermaCare. Εγκρίνεται από τον πάροχο SMS.')}
    ${f('google_review_url', 'Link κριτικής Google', 'url', 'Google Business Profile → «Ζητήστε κριτικές» → αντιγραφή link.')}
    ${f('booking_url', 'Link για ραντεβού (reactivation)', 'url', 'Σελίδα κρατήσεων ή tel:+30210…')}
    ${f('phone', 'Τηλέφωνο κλινικής', 'tel')}
    ${f('review_delay_minutes', 'Πόσα λεπτά μετά το αίτημα να φεύγει το SMS κριτικής', 'number')}
    <label>Μήνυμα κριτικής ({όνομα}, {κλινική}, {link})</label><textarea id="s_review_template">${esc(c.review_template)}</textarea>
    <label>Μήνυμα reactivation (προεπιλογή)</label><textarea id="s_reactivation_template">${esc(c.reactivation_template)}</textarea>
    <p class="small">Λειτουργία SMS: <b>${c.sms_mode === 'test' ? 'δοκιμαστική: δεν στέλνεται κανένα SMS' : 'κανονική'}</b></p>
    <button class="pri" id="save">Αποθήκευση</button></div>`;
  $('save').onclick = async () => {
    const keys = ['name', 'sender_name', 'google_review_url', 'booking_url', 'phone', 'review_template', 'reactivation_template'];
    const upd = Object.fromEntries(keys.map((k) => [k, $('s_' + k).value.trim()]));
    upd.review_delay_minutes = Math.max(0, parseInt($('s_review_delay_minutes').value, 10) || 0);
    if (!/^[A-Za-z0-9 .\-]{0,11}$/.test(upd.sender_name)) { toast('Ο αποστολέας: έως 11 λατινικοί χαρακτήρες.'); return; }
    const { error } = await sb.from('clinics').update(upd).eq('id', c.id);
    if (error) { toast(error.message); return; }
    Object.assign(c, upd); toast('Αποθηκεύτηκε.'); render();
  };
}

boot();
