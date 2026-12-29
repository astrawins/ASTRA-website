// Astra Stars: dashboard κλινικής (κριτικές + reactivation). Vanilla JS + Supabase.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { applyTheme, cleanTheme } from './theme.js';

const INIT_HASH = location.hash; // πριν το διαβάσει/σβήσει το supabase-js (invite / recovery)
const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dm = (d) => (d ? new Date(d).toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: '2-digit' }) : '–');
const dt = (d) => (d ? new Date(d).toLocaleString('el-GR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
const nf1 = (n) => n.toLocaleString('el-GR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function ago(d) {
  if (!d) return '–';
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'μόλις τώρα';
  if (s < 3600) return `πριν ${Math.floor(s / 60)}′`;
  if (s < 86400) return `πριν ${Math.floor(s / 3600)} ώρ.`;
  const days = Math.floor(s / 86400);
  if (days < 30) return days === 1 ? 'χθες' : `πριν ${days} μέρες`;
  const mo = Math.floor(days / 30.4);
  if (mo < 12) return mo === 1 ? 'πριν 1 μήνα' : `πριν ${mo} μήνες`;
  const y = Math.floor(mo / 12); return y === 1 ? 'πριν 1 χρόνο' : `πριν ${y} χρόνια`;
}

// ---------- Εικονίδια (ένα σύνολο, ίδιο πάχος) ----------
const STAR = 'M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.9l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z';
const P = {
  overview: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  reviews: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/><path d="M9.5 10.5h5M9.5 13.5h3"/>',
  contacts: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.7.7 2.8 2.4 3 5.2"/>',
  reactivation: '<path d="M20 11a8 8 0 0 0-14.5-4.6L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.5 4.6L20 16"/><path d="M20 20.5V16h-4.5"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  sms: '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-4.5 3.5V17.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z"/><path d="M7.5 11.5h.01M12 11.5h.01M16.5 11.5h.01"/>',
  wa: '<path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.4z"/><path d="M9 8.5c0 3.6 2.9 6.5 6.5 6.5l1-1.6-2-1-1 1c-1.2-.5-2.4-1.7-2.9-2.9l1-1-1-2z"/>',
  phone: '<path d="M5 3.5h3.2l1.6 4.3-2.3 1.4a11 11 0 0 0 5.3 5.3l1.4-2.3 4.3 1.6V17a2.5 2.5 0 0 1-2.7 2.5C9.9 19 5 14.1 4.5 6.2A2.5 2.5 0 0 1 5 3.5z"/>',
  chev: '<path d="M9.5 6l6 6-6 6"/>',
  check: '<path d="M4.5 12.5l4.5 4.5L19.5 6.5"/>',
  receipt: '<path d="M6 3.5h12v17l-2.5-1.5-2 1.5-1.5-1.5-1.5 1.5-2-1.5L6 20.5z"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  folder: '<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  alert: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/>',
  upload: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  admin: '<path d="M12 3.5 19.5 6v5.5c0 4.4-3.1 8.1-7.5 9-4.4-.9-7.5-4.6-7.5-9V6z"/><path d="m9 12 2 2 4-4"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  tasks: '<path d="M4 6.5l1.5 1.5L8 5.5M4 12.5l1.5 1.5L8 11.5M4 18.5l1.5 1.5L8 17.5M11.5 7h8.5M11.5 13h8.5M11.5 19h8.5"/>',
  team: '<circle cx="8.5" cy="8.5" r="3"/><circle cx="16.8" cy="9.5" r="2.4"/><path d="M2.5 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5M15.5 14.6c3 0 5 1.6 6 4.4"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  rx: '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="m9.2 9.2 5.6 5.6"/>',
  bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8Z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  spark: '<path d="M12 3.5l1.8 4.7 4.7 1.8-4.7 1.8L12 16.5l-1.8-4.7-4.7-1.8 4.7-1.8L12 3.5Z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z"/>',
  ledger: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6M20 16v-9"/>',
  leads: '<path d="M3.5 5h17l-6.5 7.5v6l-4 2v-8z"/>',
  form: '<rect x="5" y="4.5" width="14" height="16" rx="2"/><path d="M9 3h6v3H9zM9 11h6M9 15h4"/>',
  logout: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M10 16.5 5.5 12 10 7.5M5.5 12H15"/>',
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 20.5h1M20.5 14v1"/>',
  print: '<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="7.5" rx="1.5"/><path d="M7 14h10v6.5H7z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  share: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.6-5.5 3.7-8.8.9 1.6 2 2.6 3.3 3 .3-2 .9-4 2.3-5.5.5 3.4 3.7 6 3.7 10.9 0 3.9-2.7 6.6-6.5 6.6z"/>',
  install: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7.5v7M9 11.5l3 3 3-3M10.5 18.5h3"/>',
  gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7M12 8.5v12M12 8.5c-1.5-3.5-5.5-4-5.5-1.5S9.5 8.5 12 8.5zM12 8.5c1.5-3.5 5.5-4 5.5-1.5S14.5 8.5 12 8.5z"/>',
  google: '<path d="M20 12.2c0-.6 0-1.1-.1-1.7H12v3.3h4.5a3.9 3.9 0 0 1-1.7 2.5v2h2.7c1.6-1.4 2.5-3.6 2.5-6.1z"/><path d="M12 20.5c2.3 0 4.2-.8 5.5-2.1l-2.7-2a5 5 0 0 1-7.5-2.7H4.6v2.1A8.5 8.5 0 0 0 12 20.5z"/><path d="M7.3 13.7a5 5 0 0 1 0-3.4V8.2H4.6a8.5 8.5 0 0 0 0 7.6z"/><path d="M12 6.9c1.3 0 2.4.4 3.3 1.3l2.4-2.4A8.5 8.5 0 0 0 4.6 8.2l2.7 2.1A5 5 0 0 1 12 6.9z"/>',
};
const ic = (k, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
const starSvg = (cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true"><path d="${STAR}"/></svg>`;
const miniStars = (n) => `<span class="mini-stars" aria-label="${n} από 5">${[1, 2, 3, 4, 5].map((i) => starSvg(i <= n ? 'on' : '')).join('')}</span>`;
function toast(msg, icon = 'check') { document.querySelectorAll('.toast').forEach((t) => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.innerHTML = ic(icon) + `<span>${esc(msg)}</span>`; document.body.appendChild(t); setTimeout(() => t.remove(), 2800); }

// Αστερόσκονη του ουρανού: λίγα, σταθερά (seeded) τετράκτινα αστέρια
function starField(el, n = 14) {
  let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  el.innerHTML = Array.from({ length: n }, () => {
    const s = 4 + rnd() * 9, x = rnd() * 100, y = rnd() * 100, d = -rnd() * 26, o = 0.18 + rnd() * 0.5;
    return `<svg viewBox="0 0 24 24" style="left:${x}%;top:${y}%;width:${s}px;height:${s}px;opacity:${o};animation-delay:${d}s"><path d="M12 0c.9 6.6 4.5 10.2 12 12-7.5 1.8-11.1 5.4-12 12-.9-6.6-4.5-10.2-12-12C7.5 10.2 11.1 6.6 12 0z"/></svg>`;
  }).join('');
}

const TABS = [
  ['astats', 'Στατιστικά', 'overview'], ['overview', 'Σύνοψη', 'overview'], ['reviews', 'Κριτικές', 'reviews'], ['google', 'Google', 'google'], ['contacts', 'Πελάτες', 'contacts'], ['calendar', 'Ραντεβού', 'calendar'], ['forms', 'Φόρμες', 'form'], ['tasks', 'Εργασίες', 'tasks'], ['team', 'Ομάδα', 'team'], ['leads', 'Leads', 'leads'], ['consulting', 'Συμβουλευτική', 'compass'], ['prescriptions', 'Συνταγές', 'rx'], ['automations', 'Αυτοματισμοί', 'bolt'], ['ergani', 'ΕΡΓΑΝΗ', 'clock'], ['assistant', 'Βοηθός AI', 'spark'],
  ['reactivation', 'Επαναφορά', 'reactivation'], ['email', 'Email', 'mail'], ['receipts', 'Αποδείξεις', 'receipt'], ['accounting', 'Λογιστήριο', 'ledger'], ['addons', 'Πρόσθετα', 'grid'], ['settings', 'Ρυθμίσεις', 'settings'],
];
// Μέσα στο Astra HQ (καρτέλα «astra stars») η σελίδα φορτώνει ως /stars/?embed=1: χωρίς πλαϊνή στήλη, λογότυπο και αποσύνδεση
const EMBED = new URLSearchParams(location.search).get('embed') === '1';
document.documentElement.classList.toggle('embed', EMBED);
const state = { user: null, clinics: [], clinic: null, tab: localStorage.getItem('rv_tab') || 'overview', period: 30, reviews: null, filter: 'all', q: '' };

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
const prettyPhone = (p) => (p && p.startsWith('+30') ? p.slice(3).replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3') : p || '');

export function parseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000); return d.toISOString().slice(0, 10); }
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
    .replace(/\s+,/g, ',').replace(/\s+!/g, '!').replace(/ {2,}/g, ' ').trim();
}
function smsParts(text) { const gsm = /^[\x20-\x7E\n€]*$/.test(text); const per = gsm ? 160 : 70; const multi = gsm ? 153 : 67; return text.length <= per ? 1 : Math.ceil(text.length / multi); }
const linkFor = (t) => `${location.origin}/stars/r/?t=${t}`;
const walkinUrl = () => `${location.origin}/stars/r/?c=${state.clinic.id}`;
const initials = (name) => (name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '·';

async function fetchAll(q) { // σελιδοποίηση πάνω από 1000 γραμμές
  const out = []; for (let from = 0; ; from += 1000) { const { data, error } = await q().range(from, from + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break; } return out;
}
function logoHtml(c, cls = 'clinic-logo') {
  return `<span class="${cls}" style="background:${esc(c.brand_color || '#241B14')}">${c.logo_data ? `<img src="${esc(c.logo_data)}" alt="">` : esc(initials(c.name))}</span>`;
}

// Προεπισκόπηση σε κινητό
function phoneMock(text, c = state.clinic) {
  const html = esc(text).replace(/(https?:\/\/\S+)/g, '<a>$1</a>');
  const parts = smsParts(text);
  return `<div class="phone"><div class="scr">
    <div class="ph-top">${logoHtml(c)}<b>${esc(c.sender_name || c.name)}</b></div>
    <div class="ph-body"><div class="when">Τώρα</div><div class="bubble">${html}</div></div>
    <div class="meta2">${text.length} χαρακτήρες · ${parts} SMS${parts > 1 ? ' (αν φύγει από πάροχο)' : ''}</div>
  </div></div>`;
}

// ---------- Auth ----------
async function boot() {
  if (SUPABASE_URL.includes('YOUR-PROJECT')) { $('login').classList.remove('hide'); $('loginInner').innerHTML = '<h1>Ετοιμάζεται.</h1><p class="lede">Σύντομα κοντά σας.</p>'; return; }
  const { data: { session } } = await sb.auth.getSession();
  const needPw = /type=(invite|recovery)/.test(INIT_HASH) || sessionStorage.getItem('rv_setpw') === '1';
  if (session && needPw) { sessionStorage.setItem('rv_setpw', '1'); history.replaceState(null, '', location.pathname); return showSetPassword(); }
  if (!session) return location.hash === '#login' ? showLogin() : showLanding();
  state.user = session.user;
  const { data: clinics, error } = await sb.from('clinics').select('*').order('name');
  if (error) { toast(error.message, 'alert'); return; }
  state.clinics = noRetired(clinics || []);
  const { data: adm } = await sb.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
  state.isAdmin = !!adm && !BASIC;
  const { data: mine } = await sb.from('clinic_users').select('clinic_id').eq('user_id', session.user.id);
  state.mine = new Set((mine || []).map((x) => x.clinic_id));
  // Ο λογαριασμός της Astra ανοίγει στις κλινικές-πελάτες· οι υπόλοιπες ενότητες φαίνονται μόνο όταν ανοίξει μια κλινική
  if (state.isAdmin && !TABS.some((t) => t[0] === 'admin')) { TABS.unshift(['admin', 'Κλινικές', 'admin']); state.tab = 'admin'; }
  if (!state.clinics.length) { showLogin(); $('loginMsg').textContent = 'Ο λογαριασμός δεν είναι συνδεδεμένος με κλινική.'; return; }
  const saved = localStorage.getItem('rv_clinic');
  state.clinic = state.clinics.find((c) => c.id === saved) || state.clinics[0];
  if (state.isAdmin && SETUP_TRY) { const t = state.clinics.find((c) => /^ΔΟΚΙΜΗ/.test(c.name)); if (t) { state.clinic = t; state.tab = 'overview'; } }
  if (state.clinics.length > 1) {
    const sel = $('clinicSel'); sel.classList.remove('hide'); $('clinicName').classList.add('hide');
    sel.innerHTML = state.clinics.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    sel.value = state.clinic.id;
    sel.onchange = () => { state.clinic = state.clinics.find((c) => c.id === sel.value); state.reviews = null; state.patient = null; localStorage.setItem('rv_clinic', sel.value); render(); };
  }
  $('login').classList.add('hide'); $('app').classList.remove('hide');
  starField($('field'));
  $('logout').innerHTML = ic('logout');
  $('fab').innerHTML = ic('plus') + '<span>Ζήτα κριτική</span>';
  $('fab').onclick = () => openComposer();
  buildNav();
  const onTab = (e) => { const b = e.target.closest('button[data-t]'); if (!b) return; state.patient = null; state.tab = b.dataset.t; localStorage.setItem('rv_tab', state.tab); render(); scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); };
  $('nav').onclick = onTab; $('tabbar').onclick = onTab;
  const back = sessionStorage.getItem('rv_g_back'); if (back && sessionStorage.getItem('rv_g_result')) { state.tab = back; sessionStorage.removeItem('rv_g_back'); }
  render();
  googleReturn();
}
function showLogin() { $('landing').classList.add('hide'); $('login').classList.remove('hide'); starField($('loginField'), 22); }
function googleReturn() {
  const r = sessionStorage.getItem('rv_g_result'); if (!r) return;
  sessionStorage.removeItem('rv_g_result');
  const j = JSON.parse(r);
  if (j.error) return toast(j.error, 'alert');
  if (j.linked) toast(`Συνδέθηκε με τη Google: ${j.linked}.`, 'google');
  else if (j.master) toast(`Ο λογαριασμός ${j.email} συνδέθηκε${j.count ? ` · βλέπει ${j.count} προφίλ` : ''}.${j.note ? ' ' + j.note : ''}`, 'google');
  else if (j.clinic_id) { toast(j.count ? 'Διαλέξτε ποιο προφίλ είναι της κλινικής.' : (j.note || 'Δεν βρέθηκε προφίλ σε αυτόν τον λογαριασμό Google.'), j.count ? 'google' : 'alert'); if (j.count) openGbpPicker(state.clinic, render); }
}
function showLanding() {
  $('landing').classList.remove('hide'); $('login').classList.add('hide');
  document.title = 'Astra Stars · Περισσότερες κριτικές για την κλινική σας';
  $('lpLogin').onclick = () => { history.replaceState(null, '', '#login'); showLogin(); setTimeout(() => $('em').focus(), 50); };
  $('demoForm').onsubmit = async (e) => {
    e.preventDefault();
    const v = (id) => $(id).value.trim(), msg = $('dfMsg');
    const row = { name: v('dfName'), business: v('dfBiz'), phone: v('dfPhone'), email: v('dfEmail'), note: v('dfNote') };
    if (row.name.length < 2) { msg.textContent = 'Γράψτε το όνομά σας.'; $('dfName').focus(); return; }
    if (row.phone.replace(/\D/g, '').length < 10) { msg.textContent = 'Γράψτε ένα τηλέφωνο για να σας καλέσουμε.'; $('dfPhone').focus(); return; }
    $('dfGo').disabled = true; $('dfGo').textContent = 'Αποστολή…';
    const { error } = await sb.from('demo_requests').insert(row);
    if (error) { $('dfGo').disabled = false; $('dfGo').textContent = 'Στείλτε μου'; msg.textContent = 'Κάτι πήγε στραβά. Γράψτε μας στο info@astramarketing.gr.'; return; }
    $('demoForm').innerHTML = `<div class="lp-done">${starSvg()}<h3>Ευχαριστούμε, ${esc(row.name.split(' ')[0])}!</h3><p>Λάβαμε το αίτημά σας και θα σας καλέσουμε στο ${esc(row.phone)} για να κανονίσουμε την παρουσίαση.</p></div>`;
  };
}
$('loginBtn').onclick = async () => {
  $('loginMsg').textContent = ''; $('loginBtn').disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email: $('em').value.trim(), password: $('pw').value });
  $('loginBtn').disabled = false;
  if (error) { $('loginMsg').textContent = 'Λάθος email ή κωδικός. Δοκιμάστε ξανά ή πατήστε «Ξέχασα τον κωδικό».'; return; }
  boot();
};
function showSetPassword() {
  $('app').classList.add('hide'); showLogin();
  $('loginInner').innerHTML = `<h1>Ορίστε τον κωδικό σας.</h1><p class="lede">Τουλάχιστον 8 χαρακτήρες. Θα τον χρησιμοποιείτε για να μπαίνετε.</p>
    <label for="np">Νέος κωδικός</label><input id="np" type="password" autocomplete="new-password">
    <button class="gold" id="npBtn">Αποθήκευση και είσοδος</button><p class="login-msg" id="npMsg" role="status"></p>`;
  $('npBtn').onclick = async () => {
    const v = $('np').value; if (v.length < 8) { $('npMsg').textContent = 'Χρειάζονται τουλάχιστον 8 χαρακτήρες.'; return; }
    const { error } = await sb.auth.updateUser({ password: v });
    if (error) { $('npMsg').textContent = error.message; return; }
    sessionStorage.removeItem('rv_setpw'); location.reload();
  };
}
$('forgot').onclick = async (e) => {
  e.preventDefault(); const em = $('em').value.trim(); if (!em) { $('loginMsg').textContent = 'Γράψτε πρώτα το email σας και πατήστε ξανά.'; return; }
  await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + '/stars/' });
  $('loginMsg').textContent = 'Αν υπάρχει λογαριασμός, σας στείλαμε email για νέο κωδικό.';
};
$('pw').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('loginBtn').click(); });
$('logout').onclick = async () => { await sb.auth.signOut(); location.reload(); };

let navLast = '';
// Πρόσθετα που αποσύρθηκαν (οδηγία 24/12/2026): δεν φαίνονται πουθενά, ο κώδικας και τα δεδομένα τους μένουν.
const RETIRED = ['consulting', 'ergani', 'automations', 'assistant', 'leads'];
// Προεπισκόπηση βασικού πακέτου: ?plan=basic δείχνει την κλινική όπως τη βλέπει πελάτης χωρίς πρόσθετα. Μόνο στην οθόνη, δεν αλλάζει τίποτα στη βάση.
const BASIC = /[?&]plan=basic\b/.test(location.search);
const SETUP_TRY = /[?&]setup=1\b/.test(location.search);
const noRetired = (list) => { for (const c of list || []) { for (const k of RETIRED) { if (c.addons) delete c.addons[k]; if (c.addon_requests) delete c.addon_requests[k]; } if (BASIC) { c.addons = {}; c.addon_requests = {}; } } return list; };
// Η Astra δεν βλέπει προσωπικά δεδομένα κλινικών-πελατών (GDPR): σε κλινική όπου δεν είναι μέλος ανοίγει μόνο στατιστικά, Google και ρυθμίσεις.
// Το ίδιο το επιβάλλει η βάση (migration 030: my_clinic χωρίς εξαίρεση για admin)· εδώ απλώς δεν δείχνουμε άδειες καρτέλες.
const ASTRA_TABS = ['admin', 'astats', 'google', 'settings'];
const locked = () => !!state.isAdmin && !!state.clinic && !state.mine?.has(state.clinic.id);
function buildNav() {
  const on = state.clinic?.addons || {}, lk = locked();
  const html = TABS.filter(([k]) => lk ? ASTRA_TABS.includes(k) : k !== 'astats' && !RETIRED.includes(k) && (!(k in ADDONS) || on[k])).map(([k, l, i]) => `<button data-t="${k}">${ic(i)}${l}</button>`).join('');
  if (html === navLast) return; navLast = html;
  $('nav').innerHTML = `<span class="rail-brand"><svg viewBox="0 0 24 24"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.9l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z"/></svg>astra stars</span>` + html; $('tabbar').innerHTML = html;
}
function render() {
  const c = state.clinic;
  if (RETIRED.includes(state.tab)) state.tab = 'overview';
  if (locked() && !ASTRA_TABS.includes(state.tab)) state.tab = 'astats';
  if (!locked() && state.tab === 'astats') state.tab = 'overview';
  if ((state.tab in ADDONS) && !c.addons?.[state.tab]) state.tab = 'addons';
  buildNav();
  document.documentElement.style.setProperty('--brand', c.brand_color || '#241B14');
  applyTheme(state.tab === 'admin' ? null : c);
  if (!setupShown && state.tab !== 'admin' && (state.isAdmin ? /[?&]setup=1/.test(location.search) : needsSetup(c))) { setupShown = true; setTimeout(() => openSetup(state.clinic), 700); }
  $('clinicLogo').outerHTML = logoHtml(c).replace('class="clinic-logo"', 'class="clinic-logo" id="clinicLogo"');
  $('clinicName').textContent = c.name;
  $('testPill').classList.toggle('hide', c.sms_mode !== 'test');
  document.querySelectorAll('#nav button, #tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.t === state.tab));
  $('fab').classList.toggle('hide', state.tab === 'settings' || state.tab === 'admin' || locked()); // στις ρυθμίσεις κάτω δεξιά είναι η «Αποθήκευση»
  if (state.tab === 'admin' && !state.isAdmin) state.tab = 'overview';
  $('app').classList.toggle('home', state.tab === 'admin');
  if (state.tab !== 'admin' && !locked()) autoTick();
  ({ overview: viewOverview, reviews: viewReviews, contacts: viewContacts, reactivation: viewReactivation, settings: viewSettings, admin: viewAdmin, astats: viewAstats, google: viewGoogle, email: viewEmail, receipts: viewReceipts, calendar: viewCalendar, forms: viewForms, tasks: viewTasks, team: viewTeam, leads: viewLeads, accounting: viewAccounting, consulting: viewConsulting, prescriptions: viewPrescriptions, automations: viewAutomations, ergani: viewErgani, assistant: viewAssistant, addons: viewAddons })[state.tab]();
  live();
}

// ---------- Ζωντανά: νέα κριτική τη στιγμή που γράφεται ----------
let audio;
function chime(good) {
  try {
    audio ||= new AudioContext(); const t = audio.currentTime;
    (good ? [880, 1318.5] : [523.25, 659.25]).forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.12); g.gain.linearRampToValueAtTime(0.12, t + i * 0.12 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.6);
      o.connect(g).connect(audio.destination); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.65);
    });
  } catch {}
}
function live() {
  if (state.liveFor === state.clinic.id) return;
  if (state.ch) sb.removeChannel(state.ch);
  state.liveFor = state.clinic.id;
  state.ch = sb.channel('stars-' + state.clinic.id).on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `clinic_id=eq.${state.clinic.id}` }, (p) => {
    const n = p.new; if (!n || n.kind !== 'review') return;
    const fresh = (d) => d && Date.now() - new Date(d) < 90000;
    if (n.rating && fresh(n.rated_at)) {
      chime(n.rating >= 4);
      toast(n.rating >= 4 ? `Νέα κριτική: ${n.rating} αστέρια!` : `Νέο παράπονο: ${n.rating} ${n.rating === 1 ? 'αστέρι' : 'αστέρια'}. Δείτε το τώρα.`, n.rating >= 4 ? 'reviews' : 'alert');
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification(n.rating >= 4 ? `★ ${n.rating} · νέα κριτική` : `Παράπονο · ${n.rating}★`, { body: n.comment || state.clinic.name, icon: '/stars/icon-192.png', tag: n.id });
    } else if (fresh(n.opened_at) && !n.rating) toast('Κάποιος μόλις άνοιξε το αίτημα κριτικής.', 'reviews');
    state.reviews = null;
    if (['overview', 'reviews'].includes(state.tab) && !$('sheet').open && document.activeElement?.tagName !== 'INPUT') render();
  }).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'google_reviews', filter: `clinic_id=eq.${state.clinic.id}` }, (p) => {
    const n = p.new; if (!n || Date.now() - new Date(n.created_at) > 3 * 864e5) return; // όχι για τις παλιές κατά τον πρώτο συγχρονισμό
    chime((n.rating || 0) >= 4);
    toast((n.rating || 0) >= 4 ? `Νέα κριτική στη Google: ${n.rating} αστέρια!` : `Νέα κριτική ${n.rating}★ στη Google. Απαντήστε σύντομα.`, (n.rating || 0) >= 4 ? 'google' : 'alert');
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification(`Google · ${n.rating}★ από ${n.reviewer_name}`, { body: n.comment || state.clinic.name, icon: '/stars/icon-192.png', tag: n.id });
    if (state.tab === 'google' && !$('sheet').open && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) viewGoogle();
  }).subscribe();
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'n' && e.key !== 'ν') return;
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || $('sheet').open || $('app').classList.contains('hide')) return;
  e.preventDefault(); openComposer();
});
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('installBtn')?.classList.remove('hide'); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/stars/sw.js', { scope: '/stars/' }).catch(() => {});

// ---------- Στόχος εβδομάδας & θέματα ----------
function weekStart(d = new Date(), back = 0) { const x = new Date(d); const wd = (x.getDay() + 6) % 7; x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - wd - back * 7); return x; }
function goalBlock(all) {
  const goal = Math.max(1, state.clinic.weekly_goal || 10);
  const asked = (from, to) => all.filter((m) => (isSent(m) || m.channel === 'qr') && new Date(m.created_at) >= from && new Date(m.created_at) < to).length;
  const ws = weekStart(), now = asked(ws, new Date(Date.now() + 864e5));
  let streak = 0; for (let w = 1; w < 52; w++) { const f = weekStart(new Date(), w), t = weekStart(new Date(), w - 1); if (asked(f, t) >= goal) streak++; else break; }
  if (now >= goal) streak++;
  const left = Math.max(0, goal - now), pct = Math.min(100, (100 * now) / goal);
  const dayLeft = 7 - ((new Date().getDay() + 6) % 7);
  return `<section class="panel goal">
    <div class="goal-top">
      <div><span class="label">Στόχος εβδομάδας</span><h2 class="goal-h"><b class="num">${now}</b><span> / ${goal} αιτήματα</span></h2></div>
      ${streak ? `<span class="streak">${ic('flame')}${streak} ${streak === 1 ? 'εβδομάδα' : 'εβδομάδες'} στη σειρά</span>` : ''}
    </div>
    <div class="goal-track"><i style="width:${pct}%"></i>${[...Array(goal > 20 ? 0 : goal - 1)].map((_, i) => `<s style="left:${((i + 1) * 100) / goal}%"></s>`).join('')}</div>
    <p class="soft small" style="margin-top:10px">${left ? `Λείπουν <b>${left}</b> για τον στόχο · ${dayLeft === 1 ? 'τελευταία μέρα της εβδομάδας' : `${dayLeft} μέρες ακόμα`}. Κάθε πελάτης που φεύγει ευχαριστημένος είναι μια ευκαιρία.` : 'Ο στόχος της εβδομάδας πιάστηκε. Μπράβο σε όλη την ομάδα!'}</p>
  </section>`;
}
const deacc = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const THEMES = [
  ['Προσωπικό', ['ευγεν', 'προσωπικ', 'χαμογελ', 'φιλικ', 'εξυπηρετ', 'κοπελ', 'ομαδα', 'υποδοχ']],
  ['Γιατρός', ['γιατρ', 'ιατρ', 'δοκτορ']],
  ['Αποτέλεσμα', ['αποτελεσμ', 'διαφορα', 'τελει', 'ικανοποι']],
  ['Πόνος', ['πονο', 'πονα', 'ανωδυν', 'ενοχλ', 'τσιμπ']],
  ['Αναμονή', ['αναμον', 'περιμεν', 'καθυστερ', 'αργησ', 'περιμεν']],
  ['Τιμή', ['τιμη', 'τιμες', 'ακριβ', 'φθην', 'κοστ', 'λεφτα']],
  ['Χώρος', ['καθαρ', 'χωρος', 'χωρο', 'ατμοσφαιρ', 'ησυχ', 'πεντακαθαρ']],
  ['Εμπιστοσύνη', ['επαγγελματ', 'σοβαρ', 'εμπιστ', 'ασφαλ', 'ενημερω', 'εξηγ']],
];
function themesBlock(all) {
  const cm = all.filter((m) => m.rating && m.comment);
  const rows = THEMES.map(([name, keys]) => { const hit = cm.filter((m) => keys.some((k) => deacc(m.comment).includes(k))); return { name, n: hit.length, avg: hit.length ? hit.reduce((a, m) => a + m.rating, 0) / hit.length : 0 }; }).filter((r) => r.n).sort((a, b) => b.n - a.n);
  const body = rows.length ? `<div class="themes">${rows.map((r) => `<div class="theme ${r.avg <= 3 ? 'bad' : r.avg >= 4.3 ? 'good' : ''}"><span>${r.name}</span><span class="t-bar"><i style="width:${(r.avg / 5) * 100}%"></i></span><b class="num">${nf1(r.avg)}★</b><span class="faint small num">${r.n} ${r.n === 1 ? 'σχόλιο' : 'σχόλια'}</span></div>`).join('')}</div><p class="hint" style="margin-top:12px">Τα θέματα βγαίνουν αυτόματα από λέξεις στα σχόλια. Πράσινο: σας επαινούν. Κόκκινο: εκεί υπάρχει παράπονο.</p>`
    : `<div class="empty">${starSvg()}<b>Μόλις μαζευτούν σχόλια, εδώ θα φανεί τι επαινούν και τι τους ενοχλεί.</b><p>Προσωπικό, αναμονή, πόνος, τιμή, αποτέλεσμα.</p></div>`;
  return `<section class="panel"><div class="panel-head"><h2>Τι σχολιάζουν</h2></div>${body}</section>`;
}
function redeemBlock(all) {
  const issued = all.filter((m) => m.reward_code), used = issued.filter((m) => m.reward_redeemed_at);
  return `<section class="panel"><div class="panel-head"><h2>${ic('gift')}Εξαργύρωση δώρου</h2><span class="chip gold">${issued.length} δώρα · ${used.length} εξαργυρώθηκαν</span></div>
    <p class="soft" style="margin:4px 0 14px">Όταν ο πελάτης έρθει ξανά και δείξει τον κωδικό του, γράψτε τον εδώ.</p>
    <div class="redeem"><input id="rcode" placeholder="π.χ. K7MQ2X" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="pri" id="rbtn">Έλεγχος</button></div>
    <div id="rres"></div></section>`;
}
function wireRedeem() {
  const inp = $('rcode'); if (!inp) return;
  const go = async () => {
    const code = inp.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); const out = $('rres');
    if (code.length < 4) { out.innerHTML = ''; return; }
    const { data, error } = await sb.from('messages').select('id,reward_code,reward_until,reward_redeemed_at,rating,rated_at,contacts(name,phone)').eq('clinic_id', state.clinic.id).eq('reward_code', code).maybeSingle();
    if (error) { toast(error.message, 'alert'); return; }
    if (!data) { out.innerHTML = `<div class="rcard bad">${ic('alert')}<div><b>Δεν βρέθηκε ο κωδικός ${esc(code)}.</b><p>Ελέγξτε ότι γράφτηκε σωστά.</p></div></div>`; return; }
    const who = data.contacts?.name || 'Πελάτης στο γκισέ', exp = data.reward_until && new Date(data.reward_until + 'T23:59:59') < new Date();
    const until = data.reward_until ? new Date(data.reward_until).toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    if (data.reward_redeemed_at) { out.innerHTML = `<div class="rcard bad">${ic('alert')}<div><b>Ο κωδικός έχει ήδη χρησιμοποιηθεί</b><p>${esc(who)} · στις ${new Date(data.reward_redeemed_at).toLocaleDateString('el-GR')}</p></div></div>`; return; }
    out.innerHTML = `<div class="rcard ${exp ? 'bad' : 'ok'}">${ic(exp ? 'alert' : 'gift')}<div><b>${exp ? 'Ο κωδικός έληξε' : 'Ισχύει'}: ${esc(state.clinic.reward_text)}</b><p>${esc(who)} · ${miniStars(data.rating)} · ${until ? (exp ? 'έληξε ' : 'έως ') + until : ''}</p></div>${exp ? '' : '<button class="gold sm" id="rok">Εξαργύρωση</button>'}</div>`;
    const ok = $('rok'); if (ok) ok.onclick = async () => {
      ok.disabled = true;
      const now = new Date().toISOString();
      const { error: e2 } = await sb.from('messages').update({ reward_redeemed_at: now }).eq('id', data.id).is('reward_redeemed_at', null);
      if (e2) { toast(e2.message, 'alert'); ok.disabled = false; return; }
      const m = state.reviews?.find((x) => x.id === data.id); if (m) m.reward_redeemed_at = now;
      toast('Το δώρο εξαργυρώθηκε.', 'gift'); $('sheet').close(); render();
    };
  };
  $('rbtn').onclick = go; inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
}
const needsReminder = (m) => !m.rating && !m.google_clicked_at && !m.reminded_at && m.contacts?.phone && (m.status === 'sent') && Date.now() - new Date(m.sent_at || m.created_at) > 864e5 && Date.now() - new Date(m.sent_at || m.created_at) < 14 * 864e5;
function skyHead(title, sub) { $('skyBody').innerHTML = `<div class="page-head"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>`; }

// ---------- Δεδομένα κριτικών ----------
async function loadReviews(force = false) {
  if (state.reviews && !force) return state.reviews;
  state.reviews = await fetchAll(() => sb.from('messages')
    .select('id,token,status,channel,created_at,sent_at,opened_at,rating,comment,rated_at,google_clicked_at,handled_at,reminded_at,reward_code,reward_until,reward_redeemed_at,delivered_at,fail_reason,body,contact_id,contacts(name,phone)')
    .eq('clinic_id', state.clinic.id).eq('kind', 'review').order('created_at', { ascending: false }));
  return state.reviews;
}
const isSent = (m) => m.status === 'sent' || m.status === 'test';
function inPeriod(list, days, offset = 0) {
  if (!days) return offset ? [] : list;
  const to = Date.now() - offset * days * 86400000, from = to - days * 86400000;
  return list.filter((m) => { const t = +new Date(m.rated_at || m.created_at); return t > from && t <= to; });
}

// ---------- Σύνοψη ----------
async function viewOverview() {
  const c = state.clinic, days = state.period;
  const h = new Date().getHours(), hello = h < 12 ? 'Καλημέρα' : h < 18 ? 'Καλό απόγευμα' : 'Καλησπέρα';
  $('skyBody').innerHTML = `<div class="ov-head">
    <div><p class="ov-date">${new Date().toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1 class="ov-title">${hello}.</h1></div>
    <div class="ov-tools">
      <div class="seg" id="periods">${[[7, '7 μέρες'], [30, '30 μέρες'], [90, '3 μήνες'], [365, 'Έτος'], [0, 'Όλα']].map(([d, l]) => `<button data-d="${d}" class="${d === days ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${c.reward_enabled ? `<button class="ghost" id="oRedeem">${ic('gift')}<span>Εξαργύρωση</span></button>` : ''}
      <button class="ghost" id="oQr">${ic('qr')}<span>QR γκισέ</span></button>
    </div>
  </div>`;
  $('periods').onclick = (e) => { const b = e.target.closest('button[data-d]'); if (!b) return; state.period = +b.dataset.d; viewOverview(); };
  $('oQr').onclick = openQrSheet;
  $('oRedeem') && ($('oRedeem').onclick = openRedeemSheet);
  $('view').innerHTML = `<div class="bento"><div class="tile t-rate"><div class="skel" style="height:260px"></div></div><div class="tile t-goal"><div class="skel" style="height:260px"></div></div></div>`;
  let all;
  try { all = await loadReviews(); } catch (e) { $('view').innerHTML = `<div class="panel">${esc(e.message)}</div>`; return; }
  if (state.tab !== 'overview') return;

  const cur = inPeriod(all, days), prev = inPeriod(all, days, 1);
  const rated = cur.filter((m) => m.rating), prevRated = prev.filter((m) => m.rating);
  const avg = rated.length ? rated.reduce((a, m) => a + m.rating, 0) / rated.length : 0;
  // Από 29/12/2026 το link κριτικής ανοίγει κατευθείαν τη Google: χωρίς δικές μας βαθμολογίες η Σύνοψη δείχνει τη βαθμολογία της Google.
  const direct = !!state.clinic.google_review_url && !rated.length, gAvg = Number(state.clinic.gbp_rating) || 0;
  const showAvg = direct ? gAvg : avg, hasNum = direct ? gAvg > 0 : rated.length > 0;
  const pavg = prevRated.length ? prevRated.reduce((a, m) => a + m.rating, 0) / prevRated.length : 0;
  const dist = [5, 4, 3, 2, 1].map((s) => [s, rated.filter((m) => m.rating === s).length]);
  const maxd = Math.max(1, ...dist.map((d) => d[1]));
  const pLabel = { 7: 'τελευταίες 7 μέρες', 30: 'τελευταίες 30 μέρες', 90: 'τελευταίοι 3 μήνες', 365: 'τελευταίο έτος', 0: 'από την αρχή' }[days];
  const delta = rated.length && prevRated.length ? avg - pavg : null;
  const reqs = cur.filter((m) => m.channel !== 'qr' && isSent(m));
  const opened = reqs.filter((m) => m.opened_at), ratedReq = reqs.filter((m) => m.rating), g = cur.filter((m) => m.google_clicked_at);
  const qr = cur.filter((m) => m.channel === 'qr');
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '–');
  const open = all.filter((m) => m.rating && m.rating <= 3 && !m.handled_at);
  const remind = all.filter(needsReminder);
  const praise = all.filter((m) => m.rating >= 4 && m.comment).slice(0, 3);

  // Στόχος εβδομάδας
  const goal = Math.max(1, c.weekly_goal || 10);
  const asked = (from, to) => all.filter((m) => (isSent(m) || m.channel === 'qr') && new Date(m.created_at) >= from && new Date(m.created_at) < to).length;
  const wNow = asked(weekStart(), new Date(Date.now() + 864e5));
  let streak = 0; for (let w = 1; w < 52; w++) { if (asked(weekStart(new Date(), w), weekStart(new Date(), w - 1)) >= goal) streak++; else break; }
  if (wNow >= goal) streak++;
  const gp = Math.min(1, wNow / goal), R = 54, C = 2 * Math.PI * R;
  const dayLeft = 7 - ((new Date().getDay() + 6) % 7);

  const steps = [
    ['brand', 'Λογότυπο και χρώμα', 'Για να αναγνωρίζει ο πελάτης την κλινική σας.', !!c.logo_data, () => { state.tab = 'settings'; render(); }],
    ['google', 'Link κριτικής Google', 'Για να καταλήγουν οι ευχαριστημένοι στη Google.', !!c.google_review_url, () => { state.tab = 'settings'; render(); }],
    ['qr', 'Αφίσα QR στο γκισέ', 'Κριτικές χωρίς μήνυμα, από όποιον περιμένει.', localStorage.getItem('rv_poster_' + c.id) === '1', openQrSheet],
    ['first', 'Το πρώτο αίτημα κριτικής', 'Στείλτε το σε έναν πελάτη που μόλις έφυγε ευχαριστημένος.', all.length > 0, () => openComposer()],
  ];
  const left = steps.filter((x) => !x[3]).length;
  const onboard = left && !/DEMO/.test(c.name) && localStorage.getItem('rv_onb_' + c.id) !== 'x' ? `<section class="tile t-onb">
    <div class="tile-head"><h2>Ξεκινήστε σε ${steps.length} βήματα</h2><span class="tile-lab">${steps.length - left} από ${steps.length}</span><button class="quiet sm" id="onbX" aria-label="Απόκρυψη">${ic('x')}</button></div>
    <div class="onb">${steps.map(([k, t, d, done], i) => `<button class="onb-step ${done ? 'done' : ''}" data-k="${k}"><span class="onb-n">${done ? ic('check') : i + 1}</span><span><b>${t}</b><small>${d}</small></span></button>`).join('')}</div>
  </section>` : '';

  $('view').innerHTML = `${onboard}<div class="bento">
    <section class="tile t-rate">
      <div class="tile-lab">${direct ? 'Βαθμολογία στη Google' : `Μέση βαθμολογία · ${pLabel}`}</div>
      <div class="big"><b class="num" id="avgNum" ${hasNum ? '' : 'style="opacity:.25"'}>${hasNum ? nf1(reduced ? showAvg : 0) : '0,0'}</b><span class="outof">/5</span></div>
      <div class="starrow lg" aria-label="${hasNum ? nf1(showAvg) : 'Καμία'} στα 5"><span class="base" style="display:flex;gap:6px">${[1, 2, 3, 4, 5].map(() => starSvg()).join('')}</span><span class="fillr" id="fillr" style="width:0">${[1, 2, 3, 4, 5].map(() => starSvg()).join('')}</span></div>
      <p class="rate-meta">${direct ? (gAvg ? `<b>${(c.gbp_count || 0).toLocaleString('el-GR')}</b> κριτικές στη Google` : 'Συνδέστε το Google για να φαίνεται εδώ η βαθμολογία σας') : rated.length ? `<b>${rated.length}</b> ${rated.length === 1 ? 'βαθμολογία' : 'βαθμολογίες'}` : 'Καμία βαθμολογία ακόμα'}${delta != null ? ` <span class="delta ${delta > 0.05 ? 'up' : delta < -0.05 ? 'down' : ''}">${delta > 0.05 ? '▲' : delta < -0.05 ? '▼' : '='} ${nf1(Math.abs(delta))}</span>` : ''}</p>
      ${c.gbp_location && c.gbp_rating ? `<button class="g-line" id="gLine" ${direct ? 'style="display:none"' : ''}>${ic('google')}<span>Στη Google: <b>${nf1(Number(c.gbp_rating))}★</b> · ${(c.gbp_count || 0).toLocaleString('el-GR')} κριτικές</span>${ic('chev')}</button>` : ''}
      <div class="dist" ${direct ? 'style="display:none"' : ''}>${dist.map(([s, n]) => `<div class="r ${s <= 2 ? 'low' : ''}"><span>${s}</span><span class="track"><i data-w="${(100 * n) / maxd}"></i></span><b class="num">${n}</b></div>`).join('')}</div>
    </section>

    <section class="tile t-goal">
      <div class="goal-row">
        <svg class="ring" viewBox="0 0 128 128" aria-hidden="true"><circle cx="64" cy="64" r="${R}" class="ring-bg"/><circle cx="64" cy="64" r="${R}" class="ring-fg" id="ringFg" style="stroke-dasharray:${C};stroke-dashoffset:${C}" data-off="${C * (1 - gp)}"/></svg>
        <div class="ring-num"><b class="num">${wNow}</b><span>από ${goal}</span></div>
        <div class="goal-txt">
          <div class="tile-lab">Στόχος εβδομάδας</div>
          <h2>${wNow >= goal ? 'Ο στόχος πιάστηκε!' : `Λείπουν ${goal - wNow} αιτήματα`}</h2>
          <p class="soft">${wNow >= goal ? 'Μπράβο σε όλη την ομάδα.' : dayLeft === 1 ? 'Σήμερα είναι η τελευταία μέρα της εβδομάδας.' : `Έχετε ${dayLeft} μέρες ακόμα.`}</p>
          ${streak ? `<span class="streak">${ic('flame')}${streak} ${streak === 1 ? 'εβδομάδα' : 'εβδομάδες'} στη σειρά</span>` : ''}
        </div>
      </div>
      <div class="flow">
        <div><b class="num">${reqs.length + qr.length}</b><span>Αιτήματα${qr.length ? ` <em>${qr.length} QR</em>` : ''}</span></div>
        <i>${ic('chev')}</i>
        <div><b class="num">${opened.length + qr.length}</b><span>Άνοιξαν <em>${pct(opened.length + qr.length, reqs.length + qr.length)}</em></span></div>
        ${direct ? '' : `        <i>${ic('chev')}</i>
        <div><b class="num">${ratedReq.length + qr.filter((m) => m.rating).length}</b><span>Βαθμολόγησαν <em>${pct(ratedReq.length + qr.filter((m) => m.rating).length, reqs.length + qr.length)}</em></span></div>`}
        <i>${ic('chev')}</i>
        <div><b class="num">${g.length}</b><span>Google <em>${pct(g.length, direct ? reqs.length + qr.length : rated.length)}</em></span></div>
      </div>
      ${remind.length ? `<button class="nudge" id="nudge">${ic('bell')}<span><b>${remind.length}</b> ${remind.length === 1 ? 'πελάτης δεν απάντησε' : 'πελάτες δεν απάντησαν'} · στείλτε υπενθύμιση</span>${ic('chev')}</button>` : ''}
    </section>

    <section class="tile t-attn ${open.length ? 'hot' : ''}">
      <div class="tile-head"><h2>Χρειάζονται προσοχή</h2>${open.length ? `<span class="count">${open.length}</span>` : ''}</div>
      <div class="feed" id="alarms">${open.length ? open.slice(0, 4).map(reviewItem).join('') : `<div class="calm">${ic('check')}<b>Κανένα ανοιχτό παράπονο.</b><p>Όποιος βάλει 1–3 αστέρια εμφανίζεται εδώ, για να τον πάρετε τηλέφωνο πριν γράψει αλλού.</p></div>`}</div>
      ${open.length > 4 ? `<button class="quiet sm" id="allAlarms">Όλα τα παράπονα (${open.length})</button>` : ''}
    </section>

    <section class="tile t-chart">
      <div class="tile-head"><h2>Ρυθμός</h2><div class="legend"><span><i style="background:#E9DDCC"></i>Αιτήματα</span><span><i style="background:var(--gold)"></i>Μέσος όρος</span></div></div>
      ${chartSvg(all, days)}
    </section>

    <section class="tile t-voice">
      <div class="voice-grid">
        <div>
          <div class="tile-head"><h2>Τι λένε</h2></div>
          <div id="praise">${praise.length ? praise.map((m) => `<figure class="say-card"><div class="mini-stars-wrap">${miniStars(m.rating)}</div><blockquote>${esc(m.comment)}</blockquote><figcaption><span>${esc(m.contacts?.name?.split(' ')[0] || (m.channel === 'qr' ? 'Πελάτης στο γκισέ' : 'Πελάτης'))} · ${ago(m.rated_at)}</span><button class="quiet sm story" data-story="${m.id}">${ic('share')}Story</button></figcaption></figure>`).join('') : `<div class="calm">${starSvg()}<b>Τα καλά λόγια θα μαζεύονται εδώ.</b><p>Πατήστε «Ζήτα κριτική» μόλις φύγει ένας ευχαριστημένος πελάτης.</p></div>`}</div>
        </div>
        <div>${themesInner(all)}</div>
      </div>
    </section>
  </div>`;

  wireItems($('alarms'));
  $('gLine') && ($('gLine').onclick = () => { state.tab = 'google'; localStorage.setItem('rv_tab', 'google'); render(); });
  $('onbX') && ($('onbX').onclick = () => { localStorage.setItem('rv_onb_' + c.id, 'x'); viewOverview(); });
  document.querySelectorAll('.onb-step').forEach((b) => (b.onclick = () => steps.find((x) => x[0] === b.dataset.k)[4]()));
  $('allAlarms') && ($('allAlarms').onclick = () => { state.filter = 'open'; state.tab = 'reviews'; render(); });
  $('praise').onclick = (e) => { const b = e.target.closest('[data-story]'); if (b) makeStory(all.find((m) => m.id === b.dataset.story), b); };
  $('nudge') && ($('nudge').onclick = () => { state.filter = 'remind'; state.tab = 'reviews'; render(); });

  // Η μία «στιγμή» κίνησης: ο αριθμός μετράει, τα αστέρια γεμίζουν, ο δακτύλιος κλείνει
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('fillr') && ($('fillr').style.width = `${(showAvg / 5) * 100}%`);
    $('ringFg') && ($('ringFg').style.strokeDashoffset = $('ringFg').dataset.off);
    document.querySelectorAll('.dist i').forEach((i) => (i.style.width = i.dataset.w + '%'));
    if (!reduced && hasNum) {
      const t0 = performance.now(), el = $('avgNum');
      const step = (t) => { const k = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(2, -10 * k); el.textContent = nf1(showAvg * (k === 1 ? 1 : e)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }
  }));
}

function themesInner(all) {
  const cm = all.filter((m) => m.rating && m.comment);
  const rows = THEMES.map(([name, keys]) => { const hit = cm.filter((m) => keys.some((k) => deacc(m.comment).includes(k))); return { name, n: hit.length, avg: hit.length ? hit.reduce((a, m) => a + m.rating, 0) / hit.length : 0 }; }).filter((r) => r.n).sort((a, b) => b.n - a.n).slice(0, 6);
  return `<div class="tile-head"><h2>Τι σχολιάζουν</h2></div>${rows.length ? `<div class="themes">${rows.map((r) => `<div class="theme ${r.avg <= 3 ? 'bad' : r.avg >= 4.3 ? 'good' : ''}"><span>${r.name}</span><span class="t-bar"><i style="width:${(r.avg / 5) * 100}%"></i></span><b class="num">${nf1(r.avg)}</b></div>`).join('')}</div><p class="hint" style="margin-top:12px">Από λέξεις στα σχόλια. Πράσινο: επαινούν. Κόκκινο: εκεί είναι το παράπονο.</p>`
    : `<div class="calm">${ic('reviews')}<b>Εδώ θα φανεί τι επαινούν και τι τους ενοχλεί.</b><p>Προσωπικό, αναμονή, πόνος, τιμή, αποτέλεσμα.</p></div>`}`;
}

function sheetShell(title, sub, body) {
  const d = $('sheet');
  d.innerHTML = `<div class="sheet-in one" style="position:relative"><div>
    <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h2>${title}</h2><button class="quiet icon-btn" id="shX" aria-label="Κλείσιμο">${ic('x')}</button></div>
    ${sub ? `<p class="soft" style="margin-top:6px">${sub}</p>` : ''}${body}</div></div>`;
  $('shX').onclick = () => d.close();
  d.onclick = (e) => { if (e.target === d) d.close(); };
  d.showModal();
}
function openQrSheet() {
  sheetShell('QR για το γκισέ', state.clinic.google_review_url ? 'Ο πελάτης σκανάρει με την κάμερα και ανοίγει κατευθείαν η κριτική σας στη Google. Χωρίς SMS, χωρίς κόστος.' : 'Ο πελάτης σκανάρει με την κάμερα, βάζει αστέρια και σχόλιο. Χωρίς SMS, χωρίς κόστος.',
    `<div class="qr-sheet"><div class="qr-box" id="qrMini"></div><div class="row" style="justify-content:center"><button class="pri" id="qrPrint">${ic('print')}Αφίσα για εκτύπωση</button><button class="ghost" id="qrCopy">${ic('link')}Αντιγραφή link</button></div></div>`);
  renderQr($('qrMini'));
  $('qrPrint').onclick = printPoster;
  $('qrCopy').onclick = async () => { await navigator.clipboard.writeText(walkinUrl()); toast('Το link αντιγράφηκε.'); };
}
async function openRedeemSheet() {
  const all = await loadReviews();
  const issued = all.filter((m) => m.reward_code), used = issued.filter((m) => m.reward_redeemed_at);
  sheetShell(`Εξαργύρωση δώρου`, `Γράψτε τον κωδικό που σας δείχνει ο πελάτης. Μέχρι τώρα: ${issued.length} δώρα, ${used.length} εξαργυρώθηκαν.`,
    `<div class="redeem" style="margin-top:18px"><input id="rcode" placeholder="π.χ. K7MQ2X" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="pri" id="rbtn">Έλεγχος</button></div><div id="rres"></div>`);
  wireRedeem();
  setTimeout(() => $('rcode')?.focus(), 60);
}

function chartSvg(all, days) {
  const now = new Date(); now.setHours(23, 59, 59, 999);
  let buckets = [];
  if (days && days <= 30) {
    for (let i = days - 1; i >= 0; i--) { const e = new Date(now - i * 86400000), s = new Date(+e - 86400000); buckets.push({ s, e, l: e.getDate() + '/' + (e.getMonth() + 1) }); }
  } else if (days === 90) {
    for (let i = 12; i >= 0; i--) { const e = new Date(now - i * 7 * 86400000), s = new Date(+e - 7 * 86400000); buckets.push({ s, e, l: e.getDate() + '/' + (e.getMonth() + 1) }); }
  } else {
    const first = all.length ? new Date(all[all.length - 1].created_at) : now;
    const months = days === 365 ? 12 : Math.max(1, Math.min(24, (now.getFullYear() - first.getFullYear()) * 12 + now.getMonth() - first.getMonth() + 1));
    for (let i = months - 1; i >= 0; i--) { const s = new Date(now.getFullYear(), now.getMonth() - i, 1), e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1); buckets.push({ s, e, l: s.toLocaleDateString('el-GR', { month: 'short' }) }); }
  }
  buckets = buckets.map((b) => {
    const req = all.filter((m) => { const t = new Date(m.created_at); return t >= b.s && t < b.e; }).length;
    const rs = all.filter((m) => m.rating && new Date(m.rated_at) >= b.s && new Date(m.rated_at) < b.e);
    return { ...b, req, avg: rs.length ? rs.reduce((a, m) => a + m.rating, 0) / rs.length : null, n: rs.length };
  });
  if (!buckets.some((b) => b.req || b.n)) return `<div class="empty">${starSvg()}<b>Δεν υπάρχουν ακόμα δεδομένα.</b><p>Μόλις στείλετε αιτήματα, εδώ θα φαίνεται ο ρυθμός ανά μέρα.</p></div>`;
  const W = 1000, H = 200, padB = 24, padT = 10, n = buckets.length, gap = n > 20 ? 4 : 10, bw = (W - gap * (n - 1)) / n;
  const maxR = Math.max(1, ...buckets.map((b) => b.req));
  const y = (v) => padT + (H - padB - padT) * (1 - v / maxR);
  const ya = (a) => padT + (H - padB - padT) * (1 - (a - 1) / 4);
  const pts = buckets.map((b, i) => (b.avg ? [i * (bw + gap) + bw / 2, ya(b.avg)] : null));
  const line = pts.filter(Boolean).map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const every = Math.ceil(n / 8);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Αιτήματα και μέσος όρος ανά διάστημα">
    ${buckets.map((b, i) => `<g><title>${b.l}: ${b.req} αιτήματα${b.avg ? ` · ${nf1(b.avg)}★ από ${b.n}` : ''}</title>
      <rect x="${i * (bw + gap)}" y="${padT}" width="${bw}" height="${H - padB - padT}" fill="transparent"/>
      <rect class="bar-r ${i === n - 1 ? 'hot' : ''}" x="${i * (bw + gap)}" y="${y(b.req)}" width="${bw}" height="${Math.max(0, H - padB - y(b.req))}" rx="${Math.min(6, bw / 3)}"/>
      ${(i % every === 0 && n - 1 - i >= every / 2) || i === n - 1 ? `<text x="${i * (bw + gap) + bw / 2}" y="${H - 6}" text-anchor="middle">${b.l}</text>` : ''}</g>`).join('')}
    ${line ? `<path class="line" d="${line}" vector-effect="non-scaling-stroke"/>` : ''}
    ${pts.map((p) => (p ? `<circle class="dot" cx="${p[0]}" cy="${p[1]}" r="4" vector-effect="non-scaling-stroke"/>` : '')).join('')}
  </svg>`;
}

function reviewItem(m) {
  const name = m.contacts?.name || (m.channel === 'qr' ? 'Πελάτης στο γκισέ' : 'Χωρίς όνομα');
  const phone = m.contacts?.phone || '';
  const alarm = m.rating && m.rating <= 3 && !m.handled_at;
  const chan = { qr: ['qr', 'QR'], sms: ['sms', 'SMS κινητού'], whatsapp: ['wa', 'WhatsApp'], auto: ['sms', 'Αυτόματο SMS'] }[m.channel] || ['sms', ''];
  const status = m.rating ? miniStars(m.rating) : m.opened_at ? '<span class="chip gold">Το άνοιξε</span>' : m.status === 'queued' ? `<span class="chip">Φεύγει ${dt(m.sent_at || m.created_at)}</span>` : m.status === 'test' ? '<span class="chip">Δοκιμή</span>' : m.status === 'failed' ? `<span class="chip bad" title="${esc(m.fail_reason || '')}">Δεν παραδόθηκε</span>` : m.status === 'sending' ? '<span class="chip">Φεύγει τώρα</span>' : m.delivered_at ? '<span class="chip ok">Παραδόθηκε</span>' : '<span class="chip">Στάλθηκε</span>';
  return `<div class="item ${alarm ? 'alarm' : ''}" data-id="${m.id}">
    <span class="ava ${m.channel === 'qr' ? 'qr' : ''}">${m.channel === 'qr' ? ic('qr') : esc(initials(name))}</span>
    <div>
      <div class="who">${esc(name)} ${status} ${m.handled_at ? '<span class="chip ok">' + ic('check') + 'Λύθηκε</span>' : ''} ${m.google_clicked_at ? '<span class="chip gold">' + ic('google') + 'Google</span>' : ''} ${m.reward_code ? `<span class="chip ${m.reward_redeemed_at ? 'ok' : ''}" title="Κωδικός δώρου">${ic('gift')}${esc(m.reward_code)}${m.reward_redeemed_at ? ' · εξαργυρώθηκε' : ''}</span>` : ''}</div>
      <div class="meta"><span>${ic(chan[0])}</span><span>${chan[1]}</span><span>·</span><span>${ago(m.rated_at || m.created_at)}</span>${phone ? `<span>·</span><span>${esc(prettyPhone(phone))}</span>` : ''}</div>
      ${m.comment ? `<p class="say">${esc(m.comment)}</p>` : ''}
    </div>
    <div class="acts">
      ${alarm && phone ? `<a class="btn ghost sm" href="tel:${esc(phone)}">${ic('phone')}Κλήση</a>` : ''}
      ${alarm && phone ? `<button class="ghost sm" data-act="reply">${ic(m.channel === 'whatsapp' ? 'wa' : 'sms')}Απάντηση</button>` : ''}
      ${alarm ? `<button class="ghost sm" data-act="handled">${ic('check')}Λύθηκε</button>` : ''}
      ${needsReminder(m) ? `<button class="ghost sm" data-act="remind">${ic('bell')}Υπενθύμιση</button>` : ''}
      ${m.rating >= 4 && m.comment ? `<button class="quiet sm" data-act="story">${ic('share')}Story</button>` : ''}
      ${m.status === 'test' && !m.rating ? `<a class="btn quiet sm" href="${linkFor(m.token)}" target="_blank" rel="noopener">${ic('link')}Σελίδα</a>` : ''}
    </div>
  </div>`;
}
function wireItems(root) {
  if (!root) return;
  root.onclick = async (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const id = b.closest('.item').dataset.id;
    const m0 = state.reviews?.find((x) => x.id === id);
    if (b.dataset.act === 'story') { makeStory(m0, b); return; }
    if (b.dataset.act === 'reply' || b.dataset.act === 'remind') {
      const via = m0.channel === 'whatsapp' ? 'wa' : 'sms', win = openPhone(via), first = (m0.contacts?.name || '').split(' ')[0], c = state.clinic;
      const body = b.dataset.act === 'reply'
        ? `Καλησπέρα${first ? ' ' + first : ''}, από την ${c.name}. Ευχαριστούμε που μας είπατε ειλικρινά πώς ήταν η επίσκεψή σας και λυπούμαστε που δεν ήταν όπως την περιμένατε. Θα θέλαμε να το συζητήσουμε: πότε σας βολεύει να σας καλέσουμε;`
        : `Καλησπέρα${first ? ' ' + first : ''}! Μια μικρή υπενθύμιση από την ${c.name}: θα μας λέγατε πώς σας φάνηκε η επίσκεψή σας; Παίρνει 10 δευτερόλεπτα. ${linkFor(m0.token)}`;
      if (b.dataset.act === 'remind') { const { error } = await sb.from('messages').update({ reminded_at: new Date().toISOString() }).eq('id', id); if (error) { if (win) win.close(); toast(error.message, 'alert'); return; } m0.reminded_at = new Date().toISOString(); b.remove(); }
      launch(via, m0.contacts.phone, body, win); return;
    }
    b.disabled = true;
    if (b.dataset.act === 'handled') {
      const { error } = await sb.from('messages').update({ handled_at: new Date().toISOString() }).eq('id', id);
      if (error) { toast(error.message, 'alert'); b.disabled = false; return; }
      const m = state.reviews?.find((x) => x.id === id); if (m) m.handled_at = new Date().toISOString();
      toast('Σημειώθηκε ως λυμένο.'); render();
    }
  };
}

// ---------- Κριτικές ----------
async function viewReviews() {
  skyHead('Κριτικές', state.clinic?.google_review_url ? 'Κάθε αίτημα που στείλατε: ποιος το άνοιξε και ποιος πήγε στη Google.' : 'Κάθε αίτημα, κάθε βαθμός, κάθε σχόλιο. Τα παράπονα έρχονται πρώτα σε εσάς.');
  $('view').innerHTML = `<section class="panel"><div class="skel" style="height:280px"></div></section>`;
  let all; try { all = await loadReviews(); } catch (e) { $('view').innerHTML = `<div class="panel">${esc(e.message)}</div>`; return; }
  if (state.tab !== 'reviews') return;
  const F = {
    all: ['Όλες', () => true], open: ['Ανοιχτά παράπονα', (m) => m.rating && m.rating <= 3 && !m.handled_at],
    low: ['1–3 ★', (m) => m.rating && m.rating <= 3], top: ['5 ★', (m) => m.rating === 5],
    wait: ['Χωρίς απάντηση', (m) => !m.rating], remind: ['Για υπενθύμιση', needsReminder], qr: ['Από QR', (m) => m.channel === 'qr'],
  };
  // Άμεση ροή προς Google (29/12/2026): χωρίς δικές μας βαθμολογίες τα φίλτρα αστεριών δεν έχουν νόημα.
  if (state.clinic.google_review_url && !all.some((m) => m.rating)) {
    for (const k of ['open', 'low', 'top', 'wait', 'qr']) delete F[k];
    F.g = ['Πήγαν στη Google', (m) => !!m.google_clicked_at]; F.nog = ['Δεν το άνοιξαν', (m) => !m.opened_at && !m.google_clicked_at];
    const rm = F.remind; delete F.remind; F.remind = rm;
    if (!F[state.filter]) state.filter = 'all';
  }
  $('view').innerHTML = `<section class="panel">
    <div class="toolbar">
      <div class="chips" id="chips">${Object.entries(F).map(([k, [l, f]]) => `<button data-f="${k}" class="${state.filter === k ? 'on' : ''}">${l} <span class="n">${all.filter(f).length}</span></button>`).join('')}</div>
      <div class="search">${ic('search')}<input id="q" placeholder="Όνομα, τηλέφωνο ή λέξη" value="${esc(state.q)}"></div>
      <button class="ghost sm" id="csv" title="Λήψη σε Excel (CSV)">${ic('download')}<span class="m-hide">CSV</span></button>
    </div>
    <div class="feed" id="rvFeed"></div>
  </section>`;
  const draw = () => {
    const q = state.q.toLowerCase(), f = F[state.filter][1];
    const list = all.filter(f).filter((m) => !q || [m.contacts?.name, m.contacts?.phone, m.comment].some((x) => (x || '').toLowerCase().includes(q)));
    $('rvFeed').innerHTML = list.length ? list.slice(0, 300).map(reviewItem).join('') + (list.length > 300 ? '<p class="hint">Εμφανίζονται οι 300 πιο πρόσφατες. Χρησιμοποιήστε την αναζήτηση.</p>' : '')
      : `<div class="empty">${starSvg()}<b>${all.length ? 'Τίποτα σε αυτό το φίλτρο.' : 'Δεν έχει σταλεί ακόμα κανένα αίτημα.'}</b><p>${all.length ? 'Δοκιμάστε άλλο φίλτρο ή αναζήτηση.' : 'Πατήστε «Ζήτα κριτική» κάτω δεξιά. Ανοίγει το κινητό σας με το μήνυμα έτοιμο.'}</p></div>`;
  };
  $('chips').onclick = (e) => { const b = e.target.closest('button[data-f]'); if (!b) return; state.filter = b.dataset.f; [...$('chips').children].forEach((x) => x.classList.toggle('on', x === b)); draw(); };
  let t; $('q').oninput = () => { clearTimeout(t); t = setTimeout(() => { state.q = $('q').value.trim(); draw(); }, 180); };
  $('csv').onclick = () => {
    const rows = [['Ημερομηνία', 'Όνομα', 'Κινητό', 'Κανάλι', 'Αστέρια', 'Σχόλιο', 'Google', 'Λύθηκε']].concat(all.map((m) => [
      new Date(m.created_at).toLocaleString('el-GR'), m.contacts?.name || '', m.contacts?.phone || '', m.channel, m.rating || '', m.comment || '', m.google_clicked_at ? 'ναι' : '', m.handled_at ? 'ναι' : '']));
    const csv = '﻿' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `kritikes-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  wireItems($('rvFeed'));
  draw();
}

// ---------- Αποστολή ----------
// Χειροκίνητη αποστολή από το κινητό της κλινικής: ανοίγει SMS/WhatsApp με το μήνυμα έτοιμο. Δωρεάν.
function openPhone(via) { return via === 'wa' ? window.open('', '_blank') : null; } // μέσα στο κλικ, για να μην το μπλοκάρει ο browser
function launch(via, phone, body, win) {
  if (via === 'wa') { const u = `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(body)}`; if (win) win.location.href = u; else location.href = u; }
  else location.href = `sms:${phone}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(body)}`;
}
async function sendFromPhone(via, contact, template, win) {
  const c = state.clinic; const t = token(); const body = fill(template, contact, linkFor(t)); const now = new Date().toISOString();
  const { error } = await sb.from('messages').insert({ clinic_id: c.id, contact_id: contact.id, kind: 'review', channel: via === 'wa' ? 'whatsapp' : 'sms', token: t, body, status: 'sent', send_after: now, sent_at: now });
  if (error) { if (win) win.close(); throw error; }
  state.reviews = null;
  launch(via, contact.phone, body, win);
}
async function queueMessages(kind, contacts, template, campaignId = null) {
  const c = state.clinic; const test = c.sms_mode === 'test';
  const delay = kind === 'review' ? c.review_delay_minutes : 0;
  const sendAfter = new Date(Date.now() + delay * 60000).toISOString();
  const rows = contacts.filter((k) => !k.opted_out && isMobile(k.phone)).map((k) => {
    const t = token();
    return { clinic_id: c.id, contact_id: k.id, campaign_id: campaignId, kind, channel: 'auto', token: t, body: fill(template, k, linkFor(t)),
      status: test ? 'test' : 'queued', send_after: sendAfter, sent_at: test ? new Date().toISOString() : null };
  });
  for (let i = 0; i < rows.length; i += 500) { const { error } = await sb.from('messages').insert(rows.slice(i, i + 500)); if (error) throw error; }
  state.reviews = null;
  if (!test && rows.length) smsCall({ action: 'run' }).catch(() => {});
  return rows.length;
}
async function contactFor(name, phone) {
  const c = state.clinic; const today = new Date().toISOString().slice(0, 10);
  const { data: ex } = await sb.from('contacts').select('*').eq('clinic_id', c.id).eq('phone', phone).maybeSingle();
  let contact;
  if (ex) { contact = ex; if (name && !ex.name) { await sb.from('contacts').update({ name }).eq('id', ex.id); contact.name = name; } }
  else { const { data, error } = await sb.from('contacts').insert({ clinic_id: c.id, name, phone, source: 'manual', last_visit: today }).select().single(); if (error) throw error; contact = data; }
  if (!contact.opted_out) await sb.from('contacts').update({ last_visit: today }).eq('id', contact.id);
  return contact;
}

// Φύλλο «Ζήτα κριτική»
function openComposer(pre = {}) {
  const c = state.clinic, d = $('sheet');
  d.innerHTML = `<div class="sheet-in" style="position:relative">
    <div>
      <div class="row" style="justify-content:space-between;flex-wrap:nowrap"><h2>Ζήτα κριτική</h2><button class="quiet icon-btn" id="shX" aria-label="Κλείσιμο">${ic('x')}</button></div>
      <p class="soft" style="margin-top:6px">Μόνο για όποιον θέλετε εσείς. Ανοίγει το κινητό σας με το μήνυμα έτοιμο και πατάτε αποστολή.</p>
      <label for="shName">Όνομα</label><input id="shName" autocomplete="off" placeholder="π.χ. Μαρία Παπαδοπούλου" value="${esc(pre.name || '')}">
      <div class="sug" id="shSug"></div>
      <label for="shPhone">Κινητό</label><input id="shPhone" inputmode="tel" autocomplete="off" placeholder="69Χ ΧΧΧ ΧΧΧΧ" value="${esc(prettyPhone(pre.phone || ''))}">
      <div class="send-row"><button class="pri" id="shSms">${ic('sms')}SMS</button><button class="wa" id="shWa">${ic('wa')}WhatsApp</button></div>
      <p class="hint" style="margin-top:14px"><a href="#" id="shAuto">Ή αυτόματο SMS ${c.review_delay_minutes >= 60 ? Math.round(c.review_delay_minutes / 60) + ' ώρες' : c.review_delay_minutes + ' λεπτά'} αργότερα${c.sms_mode === 'test' ? ' (δοκιμή: δεν στέλνεται)' : ''}</a></p>
    </div>
    <div class="phone-col" id="shPrev"></div>
  </div>`;
  const prev = () => { $('shPrev').innerHTML = phoneMock(fill(c.review_template, { name: $('shName').value.trim() || 'Μαρία' }, linkFor('a1B2c3D4'))); };
  prev();
  let t;
  $('shName').oninput = () => {
    prev(); clearTimeout(t); const q = $('shName').value.trim();
    if (q.length < 2) { $('shSug').innerHTML = ''; return; }
    t = setTimeout(async () => {
      const { data } = await sb.from('contacts').select('id,name,phone,opted_out').eq('clinic_id', c.id).ilike('name', `%${q}%`).limit(5);
      $('shSug').innerHTML = (data || []).map((k) => `<button data-n="${esc(k.name)}" data-p="${esc(k.phone)}"><b>${esc(k.name)}</b>&nbsp;· ${esc(prettyPhone(k.phone))}${k.opted_out ? ' · δεν θέλει μηνύματα' : ''}</button>`).join('');
    }, 200);
  };
  $('shSug').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $('shName').value = b.dataset.n; $('shPhone').value = prettyPhone(b.dataset.p); $('shSug').innerHTML = ''; prev(); };
  const go = async (via) => {
    const phone = normPhone($('shPhone').value), name = $('shName').value.trim();
    if (!isMobile(phone)) { toast('Το κινητό δεν φαίνεται σωστό. Γράψτε 10 ψηφία, π.χ. 69…', 'alert'); $('shPhone').focus(); return; }
    const win = via === 'wa' ? openPhone('wa') : null;
    try {
      const contact = await contactFor(name, phone);
      if (contact.opted_out) { if (win) win.close(); toast('Ο πελάτης έχει ζητήσει να μην παίρνει μηνύματα.', 'alert'); return; }
      if (via === 'auto') { const n = await queueMessages('review', [contact], c.review_template); toast(n ? (c.sms_mode === 'test' ? 'Δημιουργήθηκε δοκιμαστικά. Δεν στάλθηκε SMS.' : 'Θα σταλεί αυτόματα.') : 'Δεν στάλθηκε.'); }
      else { await sendFromPhone(via, contact, c.review_template, win); toast('Ανοίξαμε το μήνυμα. Πατήστε αποστολή.'); }
      d.close(); if (['overview', 'reviews'].includes(state.tab)) render();
    } catch (e) { if (win) win.close(); toast(e.message, 'alert'); }
  };
  $('shSms').onclick = () => go('sms'); $('shWa').onclick = () => go('wa');
  $('shAuto').onclick = (e) => { e.preventDefault(); go('auto'); };
  $('shX').onclick = () => d.close();
  d.onclick = (e) => { if (e.target === d) d.close(); };
  d.showModal(); if (!pre.phone) setTimeout(() => $('shName').focus(), 50);
}

// ---------- Πελάτες ----------
async function viewContacts() {
  if (state.patient && state.clinic.addons?.records) return viewPatient(state.patient);
  state.patient = null;
  skyHead('Πελάτες', 'Ανεβάστε τη λίστα από το πρόγραμμα της κλινικής. Από εδώ ζητάτε κριτικές και φτιάχνετε καμπάνιες επαναφοράς.');
  $('view').innerHTML = `
  <section class="panel">
    <label class="drop" id="drop">${ic('upload')}<b>Σύρετε εδώ το Excel ή το CSV</b><span class="soft small">ή πατήστε για επιλογή · Treatwell, ημερολόγιο, οποιοδήποτε πρόγραμμα. Χρειάζεται στήλη με κινητό.</span><input type="file" id="file" accept=".csv,.xlsx,.xls,.txt"></label>
    <div id="map"></div>
  </section>
  <section class="panel">
    <div class="panel-head"><h2>Όλοι οι πελάτες <span class="faint num" id="cnt"></span></h2><div class="search">${ic('search')}<input id="q" placeholder="Όνομα ή τηλέφωνο"></div></div>
    <div class="tablewrap" id="list"><div class="skel" style="height:200px"></div></div>
  </section>`;
  $('file').onchange = (e) => onFile(e.target.files[0]);
  const dz = $('drop');
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
  dz.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) onFile(f); });
  let timer; $('q').oninput = () => { clearTimeout(timer); timer = setTimeout(loadContacts, 250); };
  loadContacts();
}

async function loadContacts() {
  const c = state.clinic; const q = $('q')?.value.trim() || '';
  let query = sb.from('contacts').select('*', { count: 'exact' }).eq('clinic_id', c.id).order('last_visit', { ascending: false, nullsFirst: false }).limit(200);
  if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q.replace(/\D/g, '') || q}%`);
  const { data, count, error } = await query;
  if (error) { $('list').textContent = error.message; return; }
  $('cnt').textContent = count ? `· ${count.toLocaleString('el-GR')}` : '';
  if (!data.length) { $('list').innerHTML = `<div class="empty">${starSvg()}<b>${q ? 'Κανένας πελάτης με αυτό.' : 'Η λίστα είναι άδεια.'}</b><p>${q ? 'Δοκιμάστε άλλη αναζήτηση.' : 'Ανεβάστε το αρχείο πελατών σας παραπάνω, ή απλώς ζητήστε την πρώτη κριτική: ο πελάτης μπαίνει μόνος του εδώ.'}</p></div>`; return; }
  $('list').innerHTML = `<table><tr><th>Πελάτης</th><th>Τελευταία επίσκεψη</th><th class="m-hide">Πηγή</th><th style="text-align:right">Ζήτα κριτική</th></tr>
  ${data.map((k) => `<tr><td>${c.addons?.records ? `<button class="quiet pt-link" data-pt="${k.id}">${esc(k.name || '—')}</button>` : c.addons?.receipts && c.addons?.receipts_plus ? `<button class="quiet pt-link" data-rcs="${k.id}">${esc(k.name || '—')}</button>` : `<b style="font-weight:600">${esc(k.name || '—')}</b>`}<div class="faint small num">${esc(prettyPhone(k.phone))}</div></td><td>${k.last_visit ? ago(k.last_visit) : '–'}<div class="faint small">${dm(k.last_visit)}</div></td>
   <td class="m-hide"><span class="chip">${esc({ manual: 'Χειροκίνητα', csv: 'Αρχείο', treatwell: 'Treatwell', calendar: 'Ημερολόγιο', receipt: 'Απόδειξη', lead: 'Lead' }[k.source] || k.source)}</span></td>
   <td style="text-align:right">${k.opted_out ? '<span class="chip bad">Δεν θέλει μηνύματα</span>' : `<div class="row" style="justify-content:flex-end;flex-wrap:nowrap;gap:6px"><button class="ghost sm" data-rv="${k.id}" data-via="sms" aria-label="SMS">${ic('sms')}<span class="m-hide">SMS</span></button><button class="ghost sm" data-rv="${k.id}" data-via="wa" aria-label="WhatsApp">${ic('wa')}<span class="m-hide">WhatsApp</span></button></div>`}</td></tr>`).join('')}</table>
  ${count > 200 ? '<p class="hint">Εμφανίζονται οι 200 πιο πρόσφατοι. Χρησιμοποιήστε την αναζήτηση.</p>' : ''}`;
  $('list').onclick = async (e) => {
    const p = e.target.closest('button[data-pt]'); if (p) return openPatient(p.dataset.pt);
    const rs = e.target.closest('button[data-rcs]'); if (rs) return openContactReceipts(rs.dataset.rcs);
    const b = e.target.closest('button[data-rv]'); if (!b) return;
    const k = data.find((x) => x.id === b.dataset.rv);
    if (!isMobile(k.phone)) { toast('Το τηλέφωνο δεν είναι κινητό.', 'alert'); return; }
    const win = b.dataset.via === 'wa' ? openPhone('wa') : null;
    try { await sendFromPhone(b.dataset.via, k, state.clinic.review_template, win); toast('Ανοίξαμε το μήνυμα. Πατήστε αποστολή.'); } catch (err) { if (win) win.close(); toast(err.message, 'alert'); }
  };
}

const GUESS = {
  name: /^(name|full ?name|client|customer|πελάτ|όνομα|ονοματεπ|ονοματ)/i,
  first: /^(first|όνομα$)/i, last: /^(last|surname|επώνυμ)/i,
  phone: /(mobile|phone|tel|κινητ|τηλ)/i, email: /(e-?mail)/i,
  last_visit: /(last ?visit|last ?appointment|τελευτ|ημερομην|date|ραντεβ)/i,
};
async function onFile(f) {
  if (!f) return;
  $('map').innerHTML = '<div class="skel" style="height:120px;margin-top:16px"></div>';
  const XLSX = await import('https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs');
  const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: true });
  if (!rows.length) { $('map').innerHTML = ''; toast('Το αρχείο είναι άδειο.', 'alert'); return; }
  const cols = Object.keys(rows[0]);
  const guess = (k) => cols.find((c) => GUESS[k].test(c.trim())) || '';
  const phoneGuess = guess('phone') || cols.find((c) => rows.slice(0, 20).filter((r) => isMobile(normPhone(r[c]))).length >= 3) || '';
  const fields = [['name', 'Ονοματεπώνυμο'], ['first', 'ή Όνομα'], ['last', 'και Επώνυμο'], ['phone', 'Κινητό *'], ['email', 'Email'], ['last_visit', 'Τελευταία επίσκεψη']];
  const pre = { name: guess('name'), first: '', last: guess('last'), phone: phoneGuess, email: guess('email'), last_visit: guess('last_visit') };
  if (pre.name && pre.last && pre.name !== pre.last) { pre.first = pre.name; pre.name = ''; }
  $('map').innerHTML = `<div style="margin-top:18px"><h3>«${esc(f.name)}» · ${rows.length.toLocaleString('el-GR')} γραμμές</h3><p class="soft small" style="margin-top:4px">Βρήκαμε μόνοι μας τις στήλες. Ελέγξτε ότι είναι σωστές.</p>
   <div class="grid2">${fields.map(([k, l]) => `<div><label>${l}</label><select data-f="${k}"><option value="">—</option>${cols.map((c) => `<option ${pre[k] === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>`).join('')}</div>
   <div id="prev" class="note" style="margin-top:14px"></div>
   <div class="row" style="margin-top:14px"><button class="pri" id="doImp">${ic('upload')}Εισαγωγή</button><button class="quiet" id="cancelImp">Ακύρωση</button></div></div>`;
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
  const preview = () => { const { list, bad } = build(); $('prev').textContent = `${list.length.toLocaleString('el-GR')} πελάτες με κινητό` + (bad ? ` · ${bad} γραμμές χωρίς σωστό κινητό (παραλείπονται)` : '') + (list[0] ? `\nπ.χ. ${list[0].name || '—'} · ${prettyPhone(list[0].phone)} · ${list[0].last_visit ? dm(list[0].last_visit) : 'χωρίς ημερομηνία'}` : ''); $('doImp').disabled = !list.length; };
  $('map').onchange = preview; preview();
  $('cancelImp').onclick = () => { $('map').innerHTML = ''; $('file').value = ''; };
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
    } catch (err) { toast(err.message, 'alert'); $('doImp').disabled = false; $('doImp').innerHTML = ic('upload') + 'Εισαγωγή'; }
  };
}

// ---------- Reactivation ----------
async function viewReactivation() {
  const c = state.clinic;
  skyHead('Επαναφορά πελατών', 'Όσοι έχουν καιρό να έρθουν, παίρνουν ένα μήνυμα με link για ραντεβού. Όσοι έχουν ζητήσει να μην παίρνουν μηνύματα εξαιρούνται πάντα.');
  if (!c.addons?.reactivation) return lockedAddon('reactivation');
  $('view').innerHTML = `<section class="panel"><div class="skel" style="height:240px"></div></section>`;
  const contacts = await fetchAll(() => sb.from('contacts').select('id,name,phone,last_visit,opted_out').eq('clinic_id', c.id).eq('opted_out', false));
  if (state.tab !== 'reactivation') return;
  const monthsAgo = (m) => { const d = new Date(); d.setMonth(d.getMonth() - m); return d.toISOString().slice(0, 10); };
  const SEG = [[3, 6, '3–6 μήνες'], [6, 12, '6–12 μήνες'], [12, 24, '1–2 χρόνια'], [24, 0, 'πάνω από 2 χρόνια']];
  const segCount = (mo, max) => contacts.filter((k) => k.last_visit && k.last_visit <= monthsAgo(mo) && (!max || k.last_visit >= monthsAgo(max)) && isMobile(k.phone)).length;
  let sel = { mo: 6, max: 12 };
  $('view').innerHTML = `
  <div class="split form">
    <section class="panel">
      <div class="panel-head"><h2>Ποιους θα καλέσουμε πίσω;</h2></div>
      <div class="segs" id="segs">${SEG.map(([mo, max, l]) => `<button class="rseg ${mo === sel.mo && max === sel.max ? 'on' : ''}" data-mo="${mo}" data-max="${max}"><b class="num">${segCount(mo, max).toLocaleString('el-GR')}</b><span>πελάτες · λείπουν ${l}</span></button>`).join('')}</div>
      <details class="adv"><summary>Δικό μου διάστημα</summary>
        <div class="grid2">
          <div><label>Δεν έχουν έρθει τους τελευταίους</label><select id="mo">${[2, 3, 4, 6, 9, 12, 18, 24].map((m) => `<option value="${m}" ${m === 6 ? 'selected' : ''}>${m} μήνες</option>`).join('')}</select></div>
          <div><label>Αλλά ήρθαν μέσα στους τελευταίους</label><select id="max"><option value="0">χωρίς όριο</option>${[6, 12, 24, 36].map((m) => `<option value="${m}" ${m === 12 ? 'selected' : ''}>${m} μήνες</option>`).join('')}</select></div>
        </div>
      </details>
      <div><label>Χωρίς μήνυμα επαναφοράς τις τελευταίες</label><select id="cool">${[30, 60, 90].map((d) => `<option value="${d}" ${d === 60 ? 'selected' : ''}>${d} μέρες</option>`).join('')}</select></div>
      <label for="cname">Όνομα καμπάνιας</label><input id="cname" value="Επαναφορά ${new Date().toLocaleDateString('el-GR', { month: 'long', year: 'numeric' })}">
      <label for="tpl">Μήνυμα</label><textarea id="tpl">${esc(c.reactivation_template)}</textarea>
      <p class="hint">Μπαίνουν αυτόματα: {όνομα}, {κλινική}, {link}</p>
      <div class="row" style="margin-top:18px"><button class="gold" id="go" disabled>${ic('reactivation')}Δημιουργία καμπάνιας</button><span class="soft small" id="rinfo"></span></div>
    </section>
    <div class="sticky" id="rprev"></div>
  </div>
  <section class="panel"><div class="panel-head"><h2>Καμπάνιες</h2></div><div id="camps"><div class="skel" style="height:80px"></div></div></section>`;
  let targets = [];
  const refresh = async () => {
    const mo = +$('mo').value, max = +$('max').value, cool = +$('cool').value;
    const list = contacts.filter((k) => k.last_visit && k.last_visit <= monthsAgo(mo) && (!max || k.last_visit >= monthsAgo(max)));
    const since = new Date(Date.now() - cool * 86400000).toISOString();
    const recent = await fetchAll(() => sb.from('messages').select('contact_id').eq('clinic_id', c.id).eq('kind', 'reactivation').gte('created_at', since));
    const skip = new Set(recent.map((r) => r.contact_id));
    targets = list.filter((k) => !skip.has(k.id) && isMobile(k.phone));
    const txt = fill($('tpl').value, targets[0] || { name: 'Μαρία' }, linkFor('a1B2c3D4'));
    $('rprev').innerHTML = phoneMock(txt);
    $('rinfo').textContent = `${targets.length.toLocaleString('el-GR')} πελάτες` + (skip.size ? ` · εξαιρέθηκαν ${skip.size} που πήραν πρόσφατα` : '');
    $('go').disabled = !targets.length;
  };
  $('segs').onclick = (e) => { const b = e.target.closest('.rseg'); if (!b) return; [...$('segs').children].forEach((x) => x.classList.toggle('on', x === b)); $('mo').value = b.dataset.mo; $('max').value = b.dataset.max; refresh(); };
  ['mo', 'max'].forEach((id) => ($(id).onchange = () => { [...$('segs').children].forEach((x) => x.classList.remove('on')); refresh(); }));
  $('cool').onchange = refresh;
  let t; $('tpl').oninput = () => { clearTimeout(t); t = setTimeout(refresh, 250); };
  $('go').onclick = async () => {
    const b = $('go');
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.innerHTML = `Πατήστε ξανά: ${targets.length} πελάτες`; setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; b.innerHTML = ic('reactivation') + 'Δημιουργία καμπάνιας'; } }, 5000); return; }
    delete b.dataset.armed; b.disabled = true;
    try {
      const { data: camp, error } = await sb.from('campaigns').insert({ clinic_id: c.id, kind: 'reactivation', name: $('cname').value.trim(), template: $('tpl').value }).select().single();
      if (error) throw error;
      const n = await queueMessages('reactivation', targets, $('tpl').value, camp.id);
      toast(c.sms_mode === 'test' ? `Η καμπάνια έτοιμη: ${n} μηνύματα. Στείλτε τα από το κινητό παρακάτω.` : `${n} μηνύματα μπήκαν για αποστολή.`);
      viewReactivation();
    } catch (err) { toast(err.message, 'alert'); b.disabled = false; }
  };
  refresh(); loadCampaigns();
}

async function loadCampaigns() {
  const c = state.clinic;
  const { data: camps } = await sb.from('campaigns').select('id,name,created_at').eq('clinic_id', c.id).eq('kind', 'reactivation').order('created_at', { ascending: false });
  if (!camps?.length) { $('camps').innerHTML = `<div class="empty">${starSvg()}<b>Καμία καμπάνια ακόμα.</b><p>Διαλέξτε ποιους θέλετε να ξαναδείτε και πατήστε «Δημιουργία καμπάνιας».</p></div>`; return; }
  const msgs = await fetchAll(() => sb.from('messages').select('id,campaign_id,status,channel,body,opened_at,booking_clicked_at,contacts(name,phone)').eq('clinic_id', c.id).eq('kind', 'reactivation'));
  $('camps').innerHTML = camps.map((k) => {
    const m = msgs.filter((x) => x.campaign_id === k.id);
    const sent = m.filter((x) => x.status === 'sent').length, pend = m.filter((x) => x.status === 'test' || x.status === 'queued');
    return `<div class="camp" data-c="${k.id}">
      <div class="camp-head"><h3>${esc(k.name)}</h3><span class="faint small">${dm(k.created_at)}</span>${pend.length && c.sms_mode === 'test' ? `<button class="ghost sm" data-open="${k.id}">${ic('sms')}Αποστολή από το κινητό</button>` : ''}</div>
      <div class="camp-stats"><span><b class="num">${m.length}</b> πελάτες</span><span><b class="num">${sent}</b> στάλθηκαν</span><span><b class="num">${m.filter((x) => x.opened_at).length}</b> άνοιξαν</span><span><b class="num">${m.filter((x) => x.booking_clicked_at).length}</b> πάτησαν «ραντεβού»</span></div>
      <div class="progress"><i style="width:${m.length ? (100 * sent) / m.length : 0}%"></i></div>
      <div class="recips hide" id="rc_${k.id}">${m.map((x) => `<div class="recip ${x.status === 'sent' ? 'done' : ''}" data-m="${x.id}"><span>${esc(x.contacts?.name || '—')} · <span class="num">${esc(prettyPhone(x.contacts?.phone))}</span></span>
        ${x.status === 'sent' ? `<span class="chip ok">${ic('check')}Στάλθηκε</span>` : x.status === 'cancelled' ? '<span class="chip">Ακυρώθηκε</span>' : `<button class="ghost sm" data-via="sms">${ic('sms')}</button><button class="ghost sm" data-via="wa">${ic('wa')}</button>`}</div>`).join('')}</div>
    </div>`;
  }).join('');
  $('camps').onclick = async (e) => {
    const o = e.target.closest('button[data-open]'); if (o) { $('rc_' + o.dataset.open).classList.toggle('hide'); return; }
    const b = e.target.closest('.recip button[data-via]'); if (!b) return;
    const row = b.closest('.recip'), m = msgs.find((x) => x.id === row.dataset.m);
    const win = b.dataset.via === 'wa' ? openPhone('wa') : null;
    const { error } = await sb.from('messages').update({ status: 'sent', sent_at: new Date().toISOString(), channel: b.dataset.via === 'wa' ? 'whatsapp' : 'sms' }).eq('id', m.id);
    if (error) { if (win) win.close(); toast(error.message, 'alert'); return; }
    m.status = 'sent'; row.classList.add('done'); row.querySelectorAll('button').forEach((x) => x.remove()); row.insertAdjacentHTML('beforeend', `<span class="chip ok">${ic('check')}Στάλθηκε</span>`);
    launch(b.dataset.via, m.contacts?.phone || '', m.body, win);
  };
}

// ---------- Email marketing ----------
const EMAIL_RE = /^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i;
const EMAIL_TPL = [
  { k: 'holidays', l: 'Ευχές γιορτών', subject: 'Χρόνια πολλά από την {κλινική}', pre: 'Ευχαριστούμε που ήσασταν μαζί μας φέτος.', title: 'Καλές γιορτές!',
    body: 'Γεια σας {όνομα},\n\nΣας ευχαριστούμε που μας εμπιστευτήκατε φέτος. Σας ευχόμαστε υγεία, χαρά και μια υπέροχη νέα χρονιά.\n\nΣας περιμένουμε και το 2027!', btn: 'Κλείστε ραντεβού' },
  { k: 'new', l: 'Νέα θεραπεία', subject: 'Κάτι νέο στην {κλινική}', pre: 'Μια νέα θεραπεία που αξίζει να γνωρίσετε.', title: 'Νέα θεραπεία στην κλινική μας',
    body: 'Γεια σας {όνομα},\n\nΘέλαμε να είστε από τους πρώτους που θα το μάθουν: ξεκινάμε [όνομα θεραπείας].\n\n[Τι κάνει, σε 1–2 προτάσεις, και για ποιον είναι.]\n\nΑν θέλετε να μάθετε αν σας ταιριάζει, κλείστε ένα ραντεβού.', btn: 'Κλείστε ραντεβού' },
  { k: 'back', l: 'Σας έχουμε χάσει', subject: '{όνομα}, έχουμε καιρό να σας δούμε', pre: 'Το επόμενο ραντεβού σας είναι ένα πάτημα μακριά.', title: 'Έχουμε καιρό να σας δούμε',
    body: 'Γεια σας {όνομα},\n\nΈχει περάσει καιρός από την τελευταία σας επίσκεψη στην {κλινική} και θα χαρούμε πολύ να σας ξαναδούμε.\n\nΚλείστε το επόμενο ραντεβού σας όποτε σας βολεύει.', btn: 'Κλείστε ραντεβού' },
  { k: 'news', l: 'Ενημέρωση', subject: 'Νέα από την {κλινική}', pre: 'Τι νέο υπάρχει αυτόν τον μήνα.', title: 'Τα νέα μας',
    body: 'Γεια σας {όνομα},\n\n[Γράψτε εδώ τα νέα σας: ωράριο γιορτών, νέο μέλος της ομάδας, συμβουλή για την εποχή.]', btn: 'Μάθετε περισσότερα' },
];

function emailHtml(d, c = state.clinic) {
  const brand = c.brand_color || '#241B14', from = c.email_from_name || c.name;
  const p = (s) => esc(s).replaceAll('{κλινική}', esc(c.name));
  const paras = String(d.body || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
    .map((x) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#3A2E24">${p(x).replace(/\n/g, '<br>')}</p>`).join('');
  const btn = d.btn && d.url ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 6px"><tr><td style="border-radius:12px;background:${esc(brand)}">
      <a href="{click}" style="display:inline-block;padding:15px 28px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${p(d.btn)}</a></td></tr></table>` : '';
  return `<!DOCTYPE html><html lang="el"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${p(d.subject)}</title></head>
<body style="margin:0;padding:0;background:#F4EEE6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden">${p(d.pre)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4EEE6"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td style="background:${esc(brand)};padding:22px 32px"><span style="font-size:19px;font-weight:700;color:#ffffff;letter-spacing:-.01em">${esc(from)}</span></td></tr>
<tr><td style="padding:34px 32px 30px">
${d.title ? `<h1 style="margin:0 0 20px;font-size:27px;line-height:1.2;color:#1E1610;font-weight:700;letter-spacing:-.02em">${p(d.title)}</h1>` : ''}
${paras}${btn}
</td></tr>
<tr><td style="padding:20px 32px 26px;border-top:1px solid #EFE6DA;font-size:12.5px;line-height:1.6;color:#8A7A69">
<b style="color:#5A4936">${esc(c.name)}</b>${c.email_footer ? '<br>' + esc(c.email_footer).replace(/\n/g, '<br>') : c.phone ? ' · ' + esc(c.phone) : ''}<br>
Λαμβάνετε αυτό το email επειδή είστε πελάτης μας. <a href="{unsub}" style="color:#8A7A69">Δεν θέλω άλλα email</a>
</td></tr></table></td></tr></table></body></html>`;
}

async function viewEmail() {
  const c = state.clinic;
  skyHead('Email', 'Ενημερωτικά email στους πελάτες σας: ευχές, νέες θεραπείες, επαναφορά. Όποιος δεν θέλει, διαγράφεται με ένα πάτημα.');
  if (!c.addons?.email) return lockedAddon('email');
  $('view').innerHTML = `<section class="panel"><div class="skel" style="height:260px"></div></section>`;
  const contacts = await fetchAll(() => sb.from('contacts').select('id,name,email,last_visit,email_opted_out').eq('clinic_id', c.id).neq('email', ''));
  if (state.tab !== 'email') return;
  const seen = new Set();
  const pool = contacts.filter((k) => !k.email_opted_out && EMAIL_RE.test(k.email.trim()) && !seen.has(k.email.trim().toLowerCase()) && seen.add(k.email.trim().toLowerCase()));
  const mAgo = (m) => { const d = new Date(); d.setMonth(d.getMonth() - m); return d.toISOString().slice(0, 10); };
  const AUD = [
    ['all', 'Όλοι', () => true],
    ['recent', 'Ήρθαν τους τελευταίους 3 μήνες', (k) => k.last_visit && k.last_visit >= mAgo(3)],
    ['lapsed', 'Λείπουν 3–12 μήνες', (k) => k.last_visit && k.last_visit < mAgo(3) && k.last_visit >= mAgo(12)],
    ['lost', 'Λείπουν πάνω από 1 χρόνο', (k) => k.last_visit && k.last_visit < mAgo(12)],
  ];
  let aud = 'all', tpl = EMAIL_TPL[0], view = 'mobile';
  const optedOut = contacts.filter((k) => k.email_opted_out).length;
  $('view').innerHTML = `
  <div class="split form email-split">
    <section class="panel">
      <div class="panel-head"><h2>Νέο email</h2></div>
      <label>Ξεκινήστε από</label>
      <div class="chips" id="etpl">${EMAIL_TPL.map((t, i) => `<button data-i="${i}" class="${i === 0 ? 'on' : ''}">${t.l}</button>`).join('')}</div>
      <label>Ποιοι θα το λάβουν</label>
      <div class="segs" id="eaud">${AUD.map(([k, l, f]) => `<button class="rseg ${k === aud ? 'on' : ''}" data-k="${k}"><b class="num">${pool.filter(f).length.toLocaleString('el-GR')}</b><span>${l}</span></button>`).join('')}</div>
      <p class="hint">${pool.length ? `Μετράνε μόνο όσοι έχουν email στους Πελάτες.` : `Κανένας πελάτης δεν έχει email ακόμα. Ανεβάστε το πελατολόγιο με στήλη email στην καρτέλα Πελάτες.`}${optedOut ? ` ${optedOut} έχουν ζητήσει να μην παίρνουν email και εξαιρούνται πάντα.` : ''}</p>
      <label for="esub">Θέμα</label><input id="esub" maxlength="120">
      <label for="epre">Κείμενο προεπισκόπησης</label><input id="epre" maxlength="140">
      <p class="hint">Η γκρι γραμμή που φαίνεται δίπλα στο θέμα, στα εισερχόμενα.</p>
      <label for="etit">Τίτλος</label><input id="etit" maxlength="90">
      <label for="ebody">Κείμενο</label><textarea id="ebody" style="min-height:190px"></textarea>
      <p class="hint">Κενή γραμμή = νέα παράγραφος. Μπαίνουν αυτόματα: {όνομα}, {κλινική}</p>
      <div class="grid2">
        <div><label for="ebtn">Κουμπί</label><input id="ebtn" maxlength="40"></div>
        <div><label for="eurl">Το κουμπί ανοίγει</label><input id="eurl" type="url" placeholder="https://… ή tel:+30…" value="${esc(c.booking_url || (c.phone ? 'tel:' + c.phone.replace(/[^\d+]/g, '') : ''))}"></div>
      </div>
      <div class="row" style="margin-top:20px;gap:10px;flex-wrap:wrap">
        <button class="gold" id="esend" disabled>${ic('mail')}Αποστολή</button>
        <button class="ghost" id="etest">${ic('mail')}Δοκιμή στο email μου</button>
        <span class="soft small" id="einfo"></span>
      </div>
    </section>
    <div class="sticky">
      <div class="seg email-view" id="evw"><button data-v="mobile" class="on">Κινητό</button><button data-v="desktop">Υπολογιστής</button></div>
      <div class="inbox-row" id="einbox"></div>
      <div class="email-frame mobile" id="eframe"><iframe id="eprev" title="Προεπισκόπηση email" sandbox=""></iframe></div>
    </div>
  </div>
  <section class="panel"><div class="panel-head"><h2>Σταλμένα email</h2></div><div id="ecamps"><div class="skel" style="height:80px"></div></div></section>`;
  const draft = () => ({ subject: $('esub').value.trim(), pre: $('epre').value.trim(), title: $('etit').value.trim(), body: $('ebody').value, btn: $('ebtn').value.trim(), url: $('eurl').value.trim() });
  const targets = () => pool.filter(AUD.find((a) => a[0] === aud)[2]);
  const subjFill = (s) => s.replaceAll('{κλινική}', c.name).replaceAll('{όνομα}', 'Μαρία');
  const refresh = () => {
    const d = draft();
    $('eprev').srcdoc = emailHtml(d).replaceAll('{όνομα}', 'Μαρία');
    $('einbox').innerHTML = `${logoHtml(c)}<div><b>${esc(c.email_from_name || c.name)}</b><span>${esc(subjFill(d.subject) || 'Χωρίς θέμα')}</span><small>${esc(d.pre)}</small></div>`;
    const n = targets().length;
    $('esend').disabled = !n || !d.subject || !d.body.trim();
    $('esend').innerHTML = `${ic('mail')}Αποστολή σε ${n.toLocaleString('el-GR')}`;
    $('einfo').textContent = !d.subject ? 'Γράψτε θέμα.' : '';
  };
  const useTpl = (t) => { tpl = t; $('esub').value = t.subject; $('epre').value = t.pre; $('etit').value = t.title; $('ebody').value = t.body; $('ebtn').value = t.btn; refresh(); };
  useTpl(tpl);
  $('etpl').onclick = (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; [...$('etpl').children].forEach((x) => x.classList.toggle('on', x === b)); useTpl(EMAIL_TPL[+b.dataset.i]); };
  $('eaud').onclick = (e) => { const b = e.target.closest('.rseg'); if (!b) return; aud = b.dataset.k; [...$('eaud').children].forEach((x) => x.classList.toggle('on', x === b)); refresh(); };
  $('evw').onclick = (e) => { const b = e.target.closest('button[data-v]'); if (!b) return; view = b.dataset.v; [...$('evw').children].forEach((x) => x.classList.toggle('on', x === b)); $('eframe').className = 'email-frame ' + view; };
  let t; ['esub', 'epre', 'etit', 'ebody', 'ebtn', 'eurl'].forEach((id) => ($(id).oninput = () => { clearTimeout(t); t = setTimeout(refresh, 200); }));
  const finalHtml = () => { const d = draft(); return emailHtml(d).replaceAll('{κλινική}', esc(c.name)); };
  $('etest').onclick = async () => {
    const d = draft(); if (!d.subject) return toast('Γράψτε θέμα.', 'alert');
    $('etest').disabled = true;
    try {
      const data = await emailCall({ action: 'test', clinic_id: c.id, subject: d.subject.replaceAll('{κλινική}', c.name), html: finalHtml() });
      if (data.error) throw new Error(data.error);
      toast(`Η δοκιμή στάλθηκε στο ${data.to}.`, 'mail');
    } catch (err) { toast(err.message, 'alert'); }
    $('etest').disabled = false;
  };
  $('esend').onclick = async () => {
    const b = $('esend'), list = targets(), d = draft();
    if (d.url && !/^(https:\/\/|tel:|mailto:)/.test(d.url)) return toast('Το link του κουμπιού πρέπει να ξεκινά με https://, tel: ή mailto:', 'alert');
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.innerHTML = `Πατήστε ξανά: ${list.length} email`; setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; refresh(); } }, 5000); return; }
    delete b.dataset.armed; b.disabled = true;
    try {
      const { data: camp, error } = await sb.from('email_campaigns').insert({ clinic_id: c.id, name: d.title || d.subject, subject: d.subject.replaceAll('{κλινική}', c.name), preheader: d.pre, html: finalHtml(), button_url: d.url, audience: AUD.find((a) => a[0] === aud)[1], status: 'queued' }).select().single();
      if (error) throw error;
      const rows = list.map((k) => ({ campaign_id: camp.id, clinic_id: c.id, contact_id: k.id, email: k.email.trim(), name: k.name || '' }));
      for (let i = 0; i < rows.length; i += 500) { const { error: e2 } = await sb.from('email_sends').insert(rows.slice(i, i + 500)); if (e2) throw e2; }
      emailCall({ action: 'run' }).catch(() => {});
      toast(`${rows.length} email μπήκαν για αποστολή. Φεύγουν σταδιακά, 09:00–21:00.`, 'mail');
      viewEmail();
    } catch (err) { toast(err.message, 'alert'); b.disabled = false; refresh(); }
  };
  loadEmailCampaigns();
}

async function loadEmailCampaigns() {
  const c = state.clinic;
  const { data: camps } = await sb.from('email_campaigns').select('id,name,subject,audience,status,created_at').eq('clinic_id', c.id).order('created_at', { ascending: false }).limit(30);
  if (!camps?.length) { $('ecamps').innerHTML = `<div class="empty">${starSvg()}<b>Κανένα email ακόμα.</b><p>Διαλέξτε πρότυπο, γράψτε το μήνυμά σας και πατήστε «Δοκιμή στο email μου» για να το δείτε όπως θα το δει ο πελάτης.</p></div>`; return; }
  const sends = await fetchAll(() => sb.from('email_sends').select('campaign_id,status,opened_at,clicked_at,unsubscribed_at,bounced_at').in('campaign_id', camps.map((x) => x.id)));
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—');
  $('ecamps').innerHTML = camps.map((k) => {
    const s = sends.filter((x) => x.campaign_id === k.id), sent = s.filter((x) => x.status === 'sent'), q = s.filter((x) => x.status === 'queued').length;
    const op = sent.filter((x) => x.opened_at).length, cl = sent.filter((x) => x.clicked_at).length, un = s.filter((x) => x.unsubscribed_at).length, fail = s.filter((x) => x.status === 'failed' || x.bounced_at).length;
    return `<div class="camp">
      <div class="camp-head"><h3>${esc(k.subject)}</h3><span class="faint small">${dm(k.created_at)} · ${esc(k.audience)}</span>${q ? `<span class="chip gold">Σε αποστολή · ${q} μένουν</span>` : '<span class="chip ok">' + ic('check') + 'Στάλθηκε</span>'}${q ? `<button class="quiet sm" data-stop="${k.id}">Διακοπή</button>` : ''}</div>
      <div class="camp-stats"><span><b class="num">${s.length}</b> παραλήπτες</span><span><b class="num">${sent.length}</b> στάλθηκαν</span><span><b class="num">${pct(op, sent.length)}</b> άνοιξαν</span><span><b class="num">${cl}</b> πάτησαν το κουμπί</span>${un ? `<span><b class="num">${un}</b> διαγράφηκαν</span>` : ''}${fail ? `<span><b class="num">${fail}</b> απέτυχαν</span>` : ''}</div>
      <div class="progress"><i style="width:${s.length ? (100 * sent.length) / s.length : 0}%"></i></div>
    </div>`;
  }).join('');
  $('ecamps').onclick = async (e) => {
    const b = e.target.closest('button[data-stop]'); if (!b) return;
    await sb.from('email_campaigns').update({ status: 'cancelled' }).eq('id', b.dataset.stop);
    await sb.from('email_sends').update({ status: 'cancelled' }).eq('campaign_id', b.dataset.stop).eq('status', 'queued');
    toast('Η αποστολή σταμάτησε.'); loadEmailCampaigns();
  };
}

// ---------- QR ----------
let QR;
async function qrSvg(text) { QR ||= (await import('https://esm.sh/qrcode@1.5.4')).default; return QR.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#19130E', light: '#FFFFFF' } }); }
async function renderQr(el) { if (!el) return; try { el.innerHTML = await qrSvg(walkinUrl()); } catch { el.innerHTML = '<p class="hint">Δεν φόρτωσε το QR.</p>'; } }
async function printPoster(...a) { localStorage.setItem('rv_poster_' + state.clinic.id, '1'); return printPosterInner(...a); }
async function printPosterInner() {
  const c = state.clinic, svg = await qrSvg(walkinUrl());
  const w = window.open('', '_blank'); if (!w) { toast('Ο browser μπλόκαρε το νέο παράθυρο.', 'alert'); return; }
  w.document.write(`<!DOCTYPE html><html lang="el"><head><meta charset="utf-8"><title>${esc(c.name)} · Αφίσα κριτικών</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Commissioner:wght@400..750&display=swap">
  <style>@page{size:A5;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Commissioner,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .p{width:148mm;height:210mm;background:#19130E;color:#FBF4EA;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:16mm 14mm 12mm;text-align:center;position:relative;overflow:hidden}
  .logo{width:22mm;height:22mm;border-radius:6mm;background:${esc(c.brand_color)};display:grid;place-items:center;font-weight:700;font-size:9mm;overflow:hidden;color:#fff}.logo img{width:100%;height:100%;object-fit:cover}
  h1{font-size:15mm;line-height:.98;letter-spacing:-.04em;font-weight:700;margin:8mm 0 4mm}p{font-size:4.6mm;opacity:.75;margin:0;line-height:1.4}
  .st{display:flex;gap:2.4mm;justify-content:center;margin:6mm 0}.st svg{width:9mm;height:9mm;fill:#EDB04A}
  .q{background:#fff;border-radius:6mm;padding:5mm;width:70mm}.q svg{display:block;width:100%;height:auto}
  .f{font-size:3.4mm;opacity:.55;letter-spacing:.04em}</style></head><body onload="setTimeout(()=>print(),400)"><div class="p">
  <div style="display:flex;flex-direction:column;align-items:center">${c.logo_data ? `<div class="logo"><img src="${esc(c.logo_data)}"></div>` : `<div class="logo">${esc(initials(c.name))}</div>`}
  <h1>Πώς ήταν<br>η επίσκεψή σας;</h1><p>Σκανάρετε με την κάμερα του κινητού.<br>Χρειάζονται μόνο 10 δευτερόλεπτα.</p></div>
  <div class="st">${[1, 2, 3, 4, 5].map(() => `<svg viewBox="0 0 24 24"><path d="${STAR}"/></svg>`).join('')}</div>
  <div class="q">${svg}</div><div class="f">${esc(c.name)}</div></div></body></html>`);
  w.document.close();
}

// ---------- Κριτική σε εικόνα για Instagram story ----------
function wrapLines(x, text, maxW) {
  const words = text.split(/\s+/); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}
async function makeStory(m, btn) {
  if (!m) return;
  const c = state.clinic, W = 1080, H = 1920, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  if (btn) btn.disabled = true;
  await Promise.all([document.fonts.load('700 80px Commissioner'), document.fonts.load('500 40px Commissioner')]);
  const g = x.createRadialGradient(W * 0.5, -200, 100, W * 0.5, 300, 1700);
  g.addColorStop(0, c.brand_color || '#3B2B1D'); g.addColorStop(0.55, '#1C150F'); g.addColorStop(1, '#0F0B07');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  let seed = 3; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const spark = (cx, cy, s, a) => { x.globalAlpha = a; x.beginPath(); x.moveTo(cx, cy - s); x.quadraticCurveTo(cx + s * 0.08, cy - s * 0.08, cx + s, cy); x.quadraticCurveTo(cx + s * 0.08, cy + s * 0.08, cx, cy + s); x.quadraticCurveTo(cx - s * 0.08, cy + s * 0.08, cx - s, cy); x.quadraticCurveTo(cx - s * 0.08, cy - s * 0.08, cx, cy - s); x.fill(); x.globalAlpha = 1; };
  x.fillStyle = '#FBF4EA'; for (let i = 0; i < 34; i++) spark(rnd() * W, rnd() * H, 4 + rnd() * 12, 0.15 + rnd() * 0.45);
  const star = (cx, cy, R) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? R * 0.46 : R; x.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } x.closePath(); x.fill(); };
  // κεφαλίδα κλινικής (όλα τα κείμενα μέσα στην ασφαλή ζώνη του story: y 270–1250)
  const top = 280;
  x.fillStyle = c.brand_color || '#241B14'; x.beginPath(); x.roundRect(90, top, 110, 110, 30); x.fill();
  if (c.logo_data) { const im = new Image(); im.src = c.logo_data; await im.decode().catch(() => {}); x.save(); x.beginPath(); x.roundRect(90, top, 110, 110, 30); x.clip(); x.drawImage(im, 90, top, 110, 110); x.restore(); }
  else { x.fillStyle = '#fff'; x.font = '700 44px Commissioner'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(initials(c.name), 145, top + 57); }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#FBF4EA'; x.font = '600 42px Commissioner'; x.fillText(c.name, 230, top + 70);
  // αστέρια
  x.fillStyle = '#EDB04A'; x.shadowColor = 'rgba(237,176,74,.55)'; x.shadowBlur = 40;
  for (let i = 0; i < 5; i++) { x.globalAlpha = i < m.rating ? 1 : 0.18; star(90 + 52 + i * 128, 520, 52); }
  x.globalAlpha = 1; x.shadowBlur = 0;
  // το σχόλιο
  let size = 92, lines;
  const MAXH = 520;
  for (; size >= 46; size -= 4) { x.font = `700 ${size}px Commissioner`; lines = wrapLines(x, `«${m.comment.trim()}»`, W - 180); if (lines.length * size * 1.12 <= MAXH) break; }
  if (lines.length * size * 1.12 > MAXH) { lines = lines.slice(0, Math.floor(MAXH / (size * 1.12))); lines[lines.length - 1] = lines[lines.length - 1].replace(/\s*\S*$/, '…»'); }
  x.fillStyle = '#FBF4EA'; let y = 640;
  for (const l of lines) { x.fillText(l, 90, y + size * 0.85); y += size * 1.12; }
  const nm = (m.contacts?.name || '').trim().split(/\s+/); const who = nm[0] ? nm[0] + (nm[1] ? ' ' + nm[1][0] + '.' : '') : 'Πελάτης μας';
  x.font = '500 40px Commissioner'; x.fillStyle = 'rgba(251,244,234,.72)'; x.fillText(`— ${who} · πραγματική κριτική`, 90, Math.min(y + 70, 1240));
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const file = new File([blob], `kritiki-${who.replace(/[\s.]+/g, '-')}.png`, { type: 'image/png' });
  if (btn) btn.disabled = false;
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Η εικόνα κατέβηκε. Ανεβάστε τη στο story.', 'share');
}

// ---------- Astra: κλινικές, πρόσβαση, αιτήματα παρουσίασης (μόνο διαχειριστές) ----------
async function adminCall(body) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/stars-admin`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'Κάτι πήγε στραβά.');
  return j;
}
async function emailCall(body) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/stars-email`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.error) j.error = 'Η υπηρεσία email δεν απάντησε (' + r.status + ').';
  return j;
}
async function smsCall(body) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/stars-send`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.error) j.error = 'Η υπηρεσία αποστολής δεν απάντησε (' + r.status + ').';
  return j;
}
const eur = (n) => (n || 0).toLocaleString('el-GR', { style: 'currency', currency: 'EUR' });
// Χρεώσεις SMS: τι έστειλε η κλινική και τι θα πληρώσει την 1η του μήνα μαζί με τη συνδρομή
async function smsBillPanel(c) {
  const el = $('smsBill'); if (!el) return;
  if (locked()) { el.innerHTML = `<h2>Χρεώσεις SMS</h2><p class="soft" style="margin-top:8px">Τα σύνολα του μήνα είναι στην καρτέλα «Στατιστικά». Η αναλυτική λίστα φαίνεται μόνο στην κλινική.</p>`; return; }
  el.innerHTML = `<h2>Χρεώσεις SMS</h2><div class="skel" style="height:90px;margin-top:14px"></div>`;
  const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0); const p0 = new Date(m0.getFullYear(), m0.getMonth() - 1, 1);
  let msgs;
  try { msgs = await fetchAll(() => sb.from('messages').select('segments,charge,sent_at').eq('clinic_id', c.id).eq('channel', 'auto').eq('status', 'sent').gte('sent_at', p0.toISOString())); } catch { el.remove(); return; }
  if (!$('smsBill') || state.clinic?.id !== c.id) return;
  const price = Number(c.sms_price ?? 0.1), cap = c.sms_monthly_cap || 0;
  const sum = (a, z) => { const x = msgs.filter((m) => { const d = new Date(m.sent_at); return d >= a && d < z; }); return { n: x.length, eur: x.reduce((t, m) => t + (m.charge != null ? Number(m.charge) : (m.segments || 1) * price), 0) }; };
  const cur = sum(m0, new Date(8.64e15)), prv = sum(p0, m0);
  const mon = (d) => ['Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος', 'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος'][d.getMonth()];
  el.innerHTML = `<div class="panel-head"><h2>Χρεώσεις SMS</h2></div>
    <p class="soft" style="margin:6px 0 14px">Τα αυτόματα SMS με το όνομα της κλινικής χρεώνονται την 1η κάθε μήνα, μαζί με το μηνιαίο πάγιο. Όσα στέλνετε από το κινητό σας δεν χρεώνονται.</p>
    <div class="sms-stats">
      <div><b>${eur(cur.eur)}</b><small>${mon(m0)}, μέχρι σήμερα · ${cur.n} SMS</small></div>
      <div><b>${eur(prv.eur)}</b><small>${mon(p0)} · ${prv.n} SMS</small></div>
      <div><b>${eur(price)}</b><small>Ανά τμήμα SMS</small></div>
      <div><b>${Math.max(0, cap - cur.n)}</b><small>SMS ακόμα αυτόν τον μήνα · όριο ${cap}</small></div>
    </div>
    <p class="hint" style="margin-top:12px">Ένα μήνυμα με link πιάνει συνήθως 2–3 τμήματα. Το όριο του μήνα σάς προστατεύει από απρόβλεπτη χρέωση· αλλάζει αν το ζητήσετε από την Astra. Ποσά χωρίς ΦΠΑ.</p>`;
}
function openSmsSheet(c, after) {
  sheetShell('Αυτόματα SMS', `Για την ${esc(c.name)}. Τα SMS φεύγουν από τον λογαριασμό της Astra στον πάροχο, με το όνομα της κλινικής ως αποστολέα.`,
    `<label class="switch big"><input type="checkbox" id="smLive" ${c.sms_mode === 'live' ? 'checked' : ''}>Αυτόματα SMS ενεργά</label>
    <label for="smSender">Όνομα αποστολέα (έως 11 λατινικοί χαρακτήρες)</label><input id="smSender" maxlength="11" value="${esc(c.sender_name || '')}" placeholder="π.χ. ANTIAGERS" autocapitalize="characters">
    <p class="hint">Το όνομα πρέπει πρώτα να εγκριθεί από τον πάροχο (Yuboto → Senders). Μέχρι τότε μπορεί να εμφανίζεται αριθμός.</p>
    ${c.sender_requested && c.sender_requested !== c.sender_name ? `<div class="rcard"><div><b>Η κλινική ζήτησε «${esc(c.sender_requested)}»</b><p>${esc(c.sender_note || 'Υποβάλλεται αυτόματα στο Yuboto μέσα σε μισή ώρα.')} Μόλις εγκριθεί, ενεργοποιείται μόνο του. Με το κουμπί το ενεργοποιείτε εσείς με το χέρι.</p></div><button class="gold sm" id="smUse">Εγκρίθηκε</button></div>` : ''}
    <label for="smCap">Μέγιστα SMS τον μήνα</label><input id="smCap" type="number" inputmode="numeric" min="0" step="50" value="${c.sms_monthly_cap ?? 500}">
    <p class="hint">Ασφάλεια για τον λογαριασμό: πάνω από αυτό η ουρά περιμένει τον επόμενο μήνα.</p>
    <label for="smPrice">Τιμή ανά τμήμα SMS (€, χωρίς ΦΠΑ)</label><input id="smPrice" type="number" inputmode="decimal" min="0" step="0.005" value="${c.sms_price ?? 0.1}">
    <button class="gold" id="smSave" style="width:100%;margin-top:20px;min-height:50px">Αποθήκευση</button>`);
  if ($('smUse')) $('smUse').onclick = () => { $('smSender').value = c.sender_requested; $('smLive').checked = true; };
  $('smSave').onclick = async () => {
    const sender = $('smSender').value.replace(/[^A-Za-z0-9 .\-&]/g, '').trim().slice(0, 11);
    if ($('smLive').checked && !sender) return toast('Γράψτε όνομα αποστολέα.', 'alert');
    const upd = { sms_mode: $('smLive').checked ? 'live' : 'test', sender_name: sender, sms_monthly_cap: Math.max(0, parseInt($('smCap').value, 10) || 0), sms_price: Math.max(0, Number(String($('smPrice').value).replace(',', '.')) || 0) };
    if (c.sender_requested !== undefined && sender && sender === c.sender_requested) upd.sender_requested = '';
    const { error } = await sb.from('clinics').update(upd).eq('id', c.id);
    if (error) return toast(error.message, 'alert');
    Object.assign(c, upd); const sc = state.clinics.find((x) => x.id === c.id); if (sc) Object.assign(sc, upd);
    if (state.clinic?.id === c.id) Object.assign(state.clinic, upd);
    $('sheet').close(); toast('Αποθηκεύτηκε.'); after && after();
  };
}
async function viewAstats() {
  const c = state.clinic;
  skyHead('Στατιστικά', 'Τι βλέπει η Astra για αυτή την κλινική: αριθμούς και βαθμολογίες, χωρίς ονόματα, τηλέφωνα ή μηνύματα.');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const since = new Date(Date.now() - 90 * 864e5).toISOString();
  const [rows, rv] = await Promise.all([
    fetchAll(() => sb.rpc('admin_message_stats', { since })).catch(() => []),
    sb.rpc('admin_reviews', { c: c.id, lim: 60 }).then((r) => r.data || []),
  ]);
  if (state.tab !== 'astats' || state.clinic.id !== c.id) return;
  const all = rows.filter((x) => x.clinic_id === c.id), d30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const box = (list) => { const q = list.filter((x) => x.kind === 'review'), r = q.filter((x) => x.rating); return { n: q.length, open: q.filter((x) => x.opened).length, r: r.length, avg: r.length ? r.reduce((a, x) => a + x.rating, 0) / r.length : 0, g: q.filter((x) => x.google_clicked).length }; };
  const a = box(all.filter((x) => x.created_at >= d30)), b = box(all);
  const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
  const sms = all.filter((x) => x.channel === 'auto' && (x.status === 'sent' || x.status === 'failed') && new Date(x.sent_at || x.created_at) >= m0);
  const parts = sms.reduce((t, x) => t + (x.segments || 1), 0), charge = sms.reduce((t, x) => t + (Number(x.charge) || 0), 0);
  const dist = [5, 4, 3, 2, 1].map((n) => [n, b.r ? all.filter((x) => x.rating === n).length : 0]);
  const tile = (lb, v, d) => `<div class="tile"><span class="lb">${lb}</span><b class="v">${v}</b><span class="d">${d}</span></div>`;
  $('view').innerHTML = `
  <div class="tiles">${tile('Αιτήματα κριτικής', a.n, `30 μέρες · ${b.n} σε 90`)}${tile('Βαθμολόγησαν', a.r, a.n ? `${Math.round(a.r / a.n * 100)}% όσων το έλαβαν` : 'κανένα αίτημα ακόμα')}${tile('Μέση βαθμολογία', a.r ? nf1(a.avg) : '–', b.r ? `90 μέρες: ${nf1(b.avg)}` : 'χωρίς βαθμολογίες')}${tile('Πήγαν στη Google', a.g, `30 μέρες · ${b.g} σε 90`)}</div>
  <div class="split" style="align-items:start">
    <section class="panel"><div class="panel-head"><h2>Βαθμολογίες και σχόλια</h2><span class="count">${rv.length}</span></div>
      ${rv.length ? `<div class="feed">${rv.map((x) => `<div class="item" style="grid-template-columns:minmax(0,1fr)"><div><div class="who">${miniStars(x.rating)} ${x.google_clicked ? '<span class="chip ok">πήγε στη Google</span>' : ''}</div><div class="meta">${dt(x.rated_at)}</div>${x.comment ? `<p class="say">${esc(x.comment)}</p>` : ''}</div></div>`).join('')}</div>` : '<p class="soft" style="padding:8px 0">Καμία βαθμολογία ακόμα.</p>'}
    </section>
    <div style="display:grid;gap:18px">
      <section class="panel"><h2>Κατανομή · 90 μέρες</h2><div style="display:grid;gap:8px;margin-top:14px">${dist.map(([n, k]) => `<div style="display:grid;grid-template-columns:18px minmax(0,1fr) 28px;gap:10px;align-items:center;font-size:14px"><span>${n}</span><span style="height:8px;border-radius:99px;background:var(--line);overflow:hidden"><i style="display:block;height:100%;width:${b.r ? Math.round(k / b.r * 100) : 0}%;background:var(--gold)"></i></span><span class="faint" style="text-align:right">${k}</span></div>`).join('')}</div></section>
      <section class="panel"><h2>Αυτόματα SMS · αυτόν τον μήνα</h2><p class="soft" style="margin-top:8px">${sms.length} μηνύματα · ${parts} τμήματα · χρέωση ${eur(charge)}</p></section>
      <section class="panel"><h2>${ic('lock')} Τι δεν βλέπει η Astra</h2><p class="soft" style="margin-top:8px">Πελάτες, τηλέφωνα, κείμενα μηνυμάτων, ραντεβού, αποδείξεις και καρτέλες ασθενών. Τα βλέπουν μόνο οι χρήστες της κλινικής. Το κλείδωμα γίνεται στη βάση δεδομένων, όχι μόνο στην οθόνη.</p></section>
    </div>
  </div>`;
}
async function smsPanel(clinics, allMsgs) {
  const el = $('smsPanel'); if (!el) return;
  const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
  const monthMsgs = allMsgs.filter((m) => new Date(m.sent_at || m.created_at) >= m0);
  const sent = monthMsgs.filter((m) => m.channel === 'auto' && (m.status === 'sent' || m.status === 'failed'));
  const parts = sent.reduce((a, m) => a + (m.segments || 1), 0), cost = sent.reduce((a, m) => a + (Number(m.cost) || 0), 0);
  const deliv = sent.filter((m) => m.delivered_at).length, failed = sent.filter((m) => m.status === 'failed').length;
  const queued = monthMsgs.filter((m) => m.status === 'queued').length;
  const live = clinics.filter((c) => c.sms_mode === 'live');
  el.innerHTML = `<div class="panel-head"><h2>Πάροχος SMS · Yuboto</h2><span class="tile-lab" id="smsConn">Έλεγχος…</span></div>
    <div class="sms-stats">
      <div><b id="smsBal">–</b><small>Υπόλοιπο λογαριασμού</small></div>
      <div><b>${sent.length}</b><small>SMS αυτόν τον μήνα · ${parts} τμήματα</small></div>
      <div><b>${sent.length ? Math.round((deliv / sent.length) * 100) + '%' : '–'}</b><small>Παραδόθηκαν${failed ? ` · ${failed} απέτυχαν` : ''}</small></div>
      <div><b>${cost ? eur(cost) : '–'}</b><small>Κόστος μήνα${queued ? ` · ${queued} στην ουρά` : ''}</small></div>
    </div>
    <p class="hint">${live.length ? `Αυτόματα SMS ενεργά σε: ${live.map((c) => esc(c.name)).join(', ')}.` : 'Καμία κλινική δεν έχει ακόμα αυτόματα SMS. Ενεργοποιούνται από το κουμπί «SMS» κάθε κλινικής.'} Φεύγουν μόνο 09:00–21:00.</p>
    <details class="sms-test"><summary>Δοκιμαστικό SMS</summary>
      <div class="grid2"><div><label for="stPhone">Κινητό</label><input id="stPhone" type="tel" inputmode="tel" placeholder="69…"></div><div><label for="stSender">Αποστολέας</label><input id="stSender" maxlength="11" value="ASTRA"></div></div>
      <button class="ghost" id="stGo" style="margin-top:12px">${ic('sms')}Στείλε δοκιμή</button></details>
    <div class="bill">
      <div class="panel-head" style="margin-top:18px"><h3>Χρέωση SMS ανά κλινική (τιμολογείται την 1η, μαζί με το πάγιο των 50 €)</h3>
        <div class="row"><div class="seg" id="billMonth"><button data-m="0" class="on">Αυτός ο μήνας</button><button data-m="-1">Προηγούμενος</button></div><button class="ghost sm" id="billCsv">${ic('download')}Excel</button></div></div>
      <div class="bill-set"><label>Κόστος Yuboto ανά τμήμα <input id="billCost" type="number" step="0.005" min="0"></label><label>Χρεώνουμε ανά τμήμα <input id="billPrice" type="number" step="0.005" min="0"></label></div>
      <div id="billTable"></div>
      <p class="hint">Τμήμα = ένα SMS στον πάροχο (ένα ελληνικό μήνυμα με link πιάνει συνήθως 2–3). Όπου ο πάροχος δεν έδωσε κόστος, υπολογίζεται με το «Κόστος Yuboto ανά τμήμα». Ποσά χωρίς ΦΠΑ.</p>
    </div>`;
  const billCost = $('billCost'), billPrice = $('billPrice');
  billCost.value = localStorage.getItem('rv_bill_cost') || '0.045'; billPrice.value = localStorage.getItem('rv_bill_price2') || '0.10';
  let billOff = 0;
  const billRows = () => {
    const a = new Date(m0.getFullYear(), m0.getMonth() + billOff, 1), b = new Date(m0.getFullYear(), m0.getMonth() + billOff + 1, 1);
    const uc = Number(billCost.value) || 0, up = Number(billPrice.value) || 0;
    const ms = allMsgs.filter((m) => m.channel === 'auto' && (m.status === 'sent' || m.status === 'failed') && (d => d >= a && d < b)(new Date(m.sent_at || m.created_at)));
    const rows = clinics.map((c) => {
      const x = ms.filter((m) => m.clinic_id === c.id), pt = x.reduce((t, m) => t + (m.segments || 1), 0);
      const cost = x.reduce((t, m) => t + (m.cost != null ? Number(m.cost) : (m.segments || 1) * uc), 0);
      return { c, n: x.length, pt, cost, charge: x.reduce((t, m) => t + (m.charge != null ? Number(m.charge) : (m.segments || 1) * up), 0) };
    }).filter((r) => r.n || r.c.sms_mode === 'live');
    return { rows, label: a.toLocaleDateString('el-GR', { month: 'long', year: 'numeric' }) };
  };
  const drawBill = () => {
    localStorage.setItem('rv_bill_cost', billCost.value); localStorage.setItem('rv_bill_price2', billPrice.value);
    const { rows } = billRows();
    if (!rows.length) { $('billTable').innerHTML = `<p class="hint" style="margin:6px 0 0">Καμία κλινική δεν έστειλε αυτόματα SMS αυτόν τον μήνα.</p>`; return; }
    const T = rows.reduce((t, r) => ({ n: t.n + r.n, pt: t.pt + r.pt, cost: t.cost + r.cost, charge: t.charge + r.charge }), { n: 0, pt: 0, cost: 0, charge: 0 });
    $('billTable').innerHTML = `<div class="tbl-wrap"><table class="tbl bill-t"><thead><tr><th>Κλινική</th><th>SMS</th><th>Τμήματα</th><th>Κόστος μας</th><th>Προς χρέωση</th><th>Κέρδος</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${esc(r.c.name)}${r.c.sms_monthly_cap ? `<small> · όριο ${r.c.sms_monthly_cap}</small>` : ''}</td><td>${r.n}</td><td>${r.pt}</td><td>${eur(r.cost)}</td><td><b>${eur(r.charge)}</b></td><td>${eur(r.charge - r.cost)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td>Σύνολο</td><td>${T.n}</td><td>${T.pt}</td><td>${eur(T.cost)}</td><td><b>${eur(T.charge)}</b></td><td>${eur(T.charge - T.cost)}</td></tr></tfoot></table></div>`;
  };
  billCost.oninput = billPrice.oninput = drawBill;
  $('billMonth').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; billOff = Number(b.dataset.m); [...$('billMonth').children].forEach((x) => x.classList.toggle('on', x === b)); drawBill(); };
  $('billCsv').onclick = () => {
    const { rows, label } = billRows(); const f = (n) => n.toFixed(2).replace('.', ',');
    const csv = '\ufeff' + ['Κλινική;SMS;Τμήματα;Κόστος μας €;Προς χρέωση €;Κέρδος €', ...rows.map((r) => [r.c.name.replace(/;/g, ','), r.n, r.pt, f(r.cost), f(r.charge), f(r.charge - r.cost)].join(';'))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `sms-xrewsi-${label.replace(/\s+/g, '-')}.csv`; a.click();
  };
  drawBill();
  const b = await smsCall({ action: 'balance' });
  if (!$('smsConn')) return;
  if (b.connected) { $('smsConn').textContent = 'Συνδεδεμένο'; $('smsConn').className = 'chip ok'; $('smsBal').textContent = b.type && /money|euro/i.test(b.type) ? eur(b.balance) : (b.balance ?? 0).toLocaleString('el-GR') + (b.type ? ' ' + (/credit/i.test(b.type) ? 'μονάδες' : b.type) : ''); }
  else { $('smsConn').textContent = 'Δεν έχει συνδεθεί'; $('smsConn').className = 'chip bad'; $('smsBal').textContent = '–'; $('smsConn').title = b.error || ''; }
  $('stGo').onclick = async () => {
    const phone = $('stPhone').value.trim(); if (phone.replace(/\D/g, '').length < 10) return toast('Γράψτε σωστό κινητό.', 'alert');
    $('stGo').disabled = true;
    const r = await smsCall({ action: 'test', phone, sender: $('stSender').value });
    $('stGo').disabled = false;
    toast(r.ok ? 'Στάλθηκε! Ελέγξτε το κινητό.' : (r.error || 'Δεν στάλθηκε.'), r.ok ? undefined : 'alert');
  };
}
function showAccessSent(name, email) {
  sheetShell('Το link πρόσβασης στάλθηκε', `Πήγε κατευθείαν στο ${esc(email)}. Η Astra δεν το βλέπει: μόνο ο παραλήπτης μπορεί να ορίσει κωδικό και να μπει στην ${esc(name)}.`,
    `<p class="soft">Ισχύει για μία χρήση και για περιορισμένο χρόνο. Αν δεν το βρίσκει, να κοιτάξει και στα ανεπιθύμητα· αλλιώς στείλτε νέο από το «Link πρόσβασης».</p>
    <button class="gold" id="alOk" style="width:100%;margin-top:20px;min-height:50px">Εντάξει</button>`);
  $('alOk').onclick = () => $('sheet').close();
}
function openNewClinic(pre = {}) {
  sheetShell('Νέα κλινική', 'Δημιουργεί τον λογαριασμό και στέλνει το link πρόσβασης κατευθείαν στο email του υπεύθυνου. Η Astra δεν βλέπει το link.',
    `<label for="ncName">Όνομα κλινικής</label><input id="ncName" value="${esc(pre.business || '')}" placeholder="π.χ. Healthy Derma Κηφισιά">
    <label for="ncEmail">Email υπεύθυνου</label><input id="ncEmail" type="email" inputmode="email" autocomplete="off" value="${esc(pre.email || '')}" placeholder="name@clinic.gr">
    <button class="gold" id="ncGo" style="width:100%;margin-top:22px;min-height:50px">Δημιουργία και αποστολή link</button>`);
  $('ncGo').onclick = async () => {
    const name = $('ncName').value.trim(), email = $('ncEmail').value.trim();
    if (!name) return toast('Γράψτε το όνομα της κλινικής.', 'alert');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Γράψτε σωστό email.', 'alert');
    $('ncGo').disabled = true; $('ncGo').textContent = 'Δημιουργία…';
    try {
      const j = await adminCall({ action: 'create', name, email });
      const { data } = await sb.from('clinics').select('*').order('name'); state.clinics = noRetired(data || state.clinics);
      if (pre.id) await sb.from('demo_requests').update({ handled: true }).eq('id', pre.id);
      showAccessSent(name, email); viewAdmin();
    } catch (e) { toast(e.message, 'alert'); $('ncGo').disabled = false; $('ncGo').textContent = 'Δημιουργία και αποστολή link'; }
  };
}
function openAccess(c) {
  sheetShell('Link πρόσβασης', `Για νέο μέλος της ${esc(c.name)} ή για κάποιον που ξέχασε τον κωδικό του.`,
    `<label for="acEmail">Email</label><input id="acEmail" type="email" inputmode="email" autocomplete="off" placeholder="name@clinic.gr">
    <div class="segs" style="margin-top:14px"><label class="switch"><input type="checkbox" id="acStaff">Προσωπικό (όχι υπεύθυνος)</label></div>
    <button class="gold" id="acGo" style="width:100%;margin-top:20px;min-height:50px">Στείλε link με email</button>`);
  $('acGo').onclick = async () => {
    const email = $('acEmail').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Γράψτε σωστό email.', 'alert');
    $('acGo').disabled = true;
    try { const j = await adminCall({ action: 'invite', clinic_id: c.id, email, role: $('acStaff').checked ? 'staff' : 'owner' }); showAccessSent(c.name, email); }
    catch (e) { toast(e.message, 'alert'); $('acGo').disabled = false; }
  };
}
async function viewAdmin() {
  skyHead('Κλινικές', 'Μόνο για την Astra: νέοι πελάτες, links πρόσβασης και στατιστικά. Πελάτες, μηνύματα, ραντεβού και αποδείξεις κάθε κλινικής τα βλέπει μόνο η ίδια.');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const prevMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() - 1, 1).toISOString();
  const [{ data: clinics }, rows, { data: reqs }, { data: members }] = await Promise.all([
    sb.from('clinics').select('id,name,brand_color,logo_data,created_at,google_review_url,sms_mode,sender_name,sender_requested,sender_note,sms_monthly_cap,sms_price,gbp_title,gbp_location,gbp_error,addons,addon_requests').order('created_at', { ascending: false }),
    fetchAll(() => sb.rpc('admin_message_stats', { since: since < prevMonth ? since : prevMonth })).catch(() => []),
    sb.from('demo_requests').select('*').order('created_at', { ascending: false }).limit(50),
    sb.from('clinic_users').select('clinic_id,role'),
  ]);
  const msgs = rows.filter((x) => x.created_at >= since), monthMsgs = rows.filter((x) => x.created_at >= prevMonth);
  if (state.tab !== 'admin') return;
  const st = (id) => { const m = msgs.filter((x) => x.clinic_id === id && x.kind === 'review'), r = m.filter((x) => x.rating); return { n: m.length, r: r.length, avg: r.length ? r.reduce((a, x) => a + x.rating, 0) / r.length : 0 }; };
  const open = (reqs || []).filter((x) => !x.handled);
  $('view').innerHTML = `
  ${open.length ? `<section class="panel"><div class="panel-head"><h2>Αιτήματα παρουσίασης</h2><span class="count" style="background:var(--gold);color:var(--night)">${open.length}</span></div>
    <div class="feed" id="reqs">${open.map((x) => `<div class="item" data-id="${x.id}"><span class="ava">${esc(initials(x.name))}</span><div><div class="who">${esc(x.name)}${x.business ? ` <span class="chip">${esc(x.business)}</span>` : ''}</div>
      <div class="meta"><a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>${x.email ? ` · <a href="mailto:${esc(x.email)}">${esc(x.email)}</a>` : ''} · ${ago(x.created_at)}</div>${x.note ? `<p class="say">${esc(x.note)}</p>` : ''}</div>
      <div class="acts"><button class="gold sm" data-act="make">${ic('plus')}Λογαριασμός</button><button class="ghost sm" data-act="done">${ic('check')}Έγινε</button></div></div>`).join('')}</div></section>` : ''}
  <section class="panel" id="smsPanel"></section>
  <section class="panel">
    <div class="panel-head"><h2>Κλινικές (${clinics.length})</h2><div class="row"><button class="ghost sm" id="sndRun">${ic('bell')}Έλεγχος αποστολέων</button><button class="ghost sm" id="gMaster">${ic('google')}Λογαριασμός Google της Astra</button><button class="gold sm" id="newClinic">${ic('plus')}Νέα κλινική</button></div></div>
    <div class="feed" id="cls">${clinics.map((c) => { const s0 = st(c.id), mem = (members || []).filter((m) => m.clinic_id === c.id).length; return `<div class="item" data-id="${c.id}">${logoHtml(c, 'ava')}<div>
      <div class="who">${esc(c.name)} ${!c.google_review_url ? '<span class="chip bad">χωρίς link Google</span>' : ''} ${mem ? `<span class="chip">${mem} ${mem === 1 ? 'χρήστης' : 'χρήστες'}</span>` : '<span class="chip bad">χωρίς χρήστη</span>'} ${c.sms_mode === 'live' ? `<span class="chip ok">SMS · ${esc(c.sender_name)}</span>` : ''} ${Object.keys(ADDONS).map((k) => c.addon_requests?.[k] && !c.addons?.[k] ? `<span class="chip bad">Ζητά: ${ADDONS[k].name}</span>` : c.addons?.[k] ? `<span class="chip gold">${ADDONS[k].name}</span>` : '').join(' ')} ${c.sender_requested && c.sender_requested !== c.sender_name ? `<span class="chip bad">Αποστολέας «${esc(c.sender_requested)}»: ${esc(c.sender_note || 'θα υποβληθεί αυτόματα')}</span>` : ''} ${c.gbp_location ? `<span class="chip ${c.gbp_error ? 'bad' : 'ok'}">Google · ${esc(c.gbp_title)}</span>` : ''}</div>
      <div class="meta">30 μέρες: ${s0.n} αιτήματα · ${s0.r} βαθμολογίες${s0.r ? ` · ${nf1(s0.avg)}★` : ''} · από ${new Date(c.created_at).toLocaleDateString('el-GR')}</div></div>
      <div class="acts"><button class="ghost sm" data-act="open">Άνοιγμα</button><button class="ghost sm" data-act="google">${ic('google')}Google</button><button class="ghost sm" data-act="sms">${ic('sms')}SMS</button><button class="ghost sm" data-act="addons">${ic('lock')}Πρόσθετα</button><button class="ghost sm" data-act="access">${ic('link')}Link πρόσβασης</button></div></div>`; }).join('')}</div>
  </section>
  <p class="hint" style="text-align:center">Για παρουσίαση σε πελάτη: ανοίξτε την «Κλινική Αισθητικής DEMO». Όλα τα δεδομένα της είναι πλασματικά.</p>`;
  $('newClinic').onclick = () => openNewClinic();
  $('gMaster').onclick = () => startGoogle(null);
  $('sndRun').onclick = async () => {
    $('sndRun').disabled = true; let j = {}; try { j = await smsCall({ action: 'senders' }); } catch (e) { j = { error: e.message }; } $('sndRun').disabled = false;
    if (j.error) return toast(j.error, 'alert');
    toast(`Yuboto: ${(j.senders || []).map((x) => x.name + ' ' + x.status).join(' · ') || 'καμία αίτηση'}${j.submitted?.length ? ' | Υποβλήθηκαν: ' + j.submitted.join(', ') : ''}${j.approved?.length ? ' | Ενεργοποιήθηκαν: ' + j.approved.join(', ') : ''}`);
    if (j.submitted?.length || j.approved?.length) render();
  };
  smsPanel(clinics, monthMsgs);
  $('cls').onclick = (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const c = clinics.find((x) => x.id === b.closest('.item').dataset.id);
    if (b.dataset.act === 'access') return openAccess(c);
    if (b.dataset.act === 'sms') return openSmsSheet(c, viewAdmin);
    if (b.dataset.act === 'addons') return openAddonsSheet(c, viewAdmin);
    if (b.dataset.act === 'google') return openGbpPicker(c, viewAdmin);
    state.clinic = state.clinics.find((x) => x.id === c.id) || state.clinic; localStorage.setItem('rv_clinic', state.clinic.id); state.reviews = null; state.patient = null;
    if ($('clinicSel')) $('clinicSel').value = state.clinic.id;
    state.tab = 'overview'; render(); scrollTo(0, 0);
  };
  $('reqs') && ($('reqs').onclick = async (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const x = open.find((y) => y.id === b.closest('.item').dataset.id);
    if (b.dataset.act === 'make') return openNewClinic(x);
    await sb.from('demo_requests').update({ handled: true }).eq('id', x.id); viewAdmin();
  });
}

// ---------- Google Business Profile ----------
async function gCall(body) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/stars-google`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'Η σύνδεση με τη Google δεν απάντησε (' + r.status + ').');
  return j;
}
async function startGoogle(clinicId) {
  try { const { url } = await gCall({ action: 'auth_url', clinic_id: clinicId }); sessionStorage.setItem('rv_g_back', state.tab); location.href = url; }
  catch (e) { toast(e.message, 'alert'); }
}
function gbpStatusHtml(c) {
  if (!c.gbp_location) return `<div class="gbp-row">${ic('google')}<div><b>Google Business Profile</b><small>Συνδέστε το προφίλ σας για να βλέπετε τις κριτικές της Google εδώ, με ειδοποίηση, και να απαντάτε χωρίς να ανοίξετε τη Google.</small></div></div>
    <button class="pri sm" id="gbpConnect">${ic('google')}Σύνδεση με Google</button>`;
  return `<div class="gbp-row">${ic('google')}<div><b>${esc(c.gbp_title || 'Συνδεδεμένο')}</b><small>${c.gbp_error ? `<span class="bad-t">${esc(c.gbp_error)}</span>` : c.gbp_synced_at ? 'Τελευταίος συγχρονισμός ' + ago(c.gbp_synced_at) : 'Συγχρονίζεται…'}</small></div></div>
    <div class="row"><button class="ghost sm" id="gbpSync">Συγχρονισμός τώρα</button><button class="quiet sm" id="gbpOff">Αποσύνδεση</button></div>`;
}
function wireGbpBox(c) {
  $('gbpConnect') && ($('gbpConnect').onclick = () => startGoogle(c.id));
  $('gbpSync') && ($('gbpSync').onclick = async (e) => { e.target.disabled = true; try { await gCall({ action: 'sync', clinic_id: c.id }); toast('Ενημερώθηκε.'); await refreshClinic(); } catch (er) { toast(er.message, 'alert'); } e.target.disabled = false; });
  $('gbpOff') && ($('gbpOff').onclick = async () => {
    if (!confirmInline('gbpOff', 'Σίγουρα; Πατήστε ξανά')) return;
    try { await gCall({ action: 'unlink', clinic_id: c.id }); await refreshClinic(); toast('Αποσυνδέθηκε.'); render(); } catch (er) { toast(er.message, 'alert'); }
  });
}
function confirmInline(id, label) { const b = $(id); if (b.dataset.sure) return true; b.dataset.sure = '1'; b.textContent = label; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Αποσύνδεση'; } }, 4000); return false; }
async function refreshClinic() {
  const { data } = await sb.from('clinics').select('*').eq('id', state.clinic.id).single();
  if (data) { Object.assign(state.clinic, data); const sc = state.clinics.find((x) => x.id === data.id); if (sc) Object.assign(sc, data); }
}
function openGbpPicker(c, after) {
  sheetShell('Προφίλ Google', `Ποιο προφίλ της Google ανήκει στην ${esc(c.name)};`, `<div id="gpList"><div class="skel" style="height:120px;margin-top:14px"></div></div>`);
  gCall({ action: 'locations', clinic_id: c.id }).then((j) => {
    const L = j.locations || [];
    $('gpList').innerHTML = L.length ? `<div class="pick-list">${L.map((l, i) => `<button class="pick" data-i="${i}"><b>${esc(l.title)}</b><small>${esc(l.address || l.account)} · μέσω ${esc(l.google_email)}</small></button>`).join('')}</div>`
      : `<p class="soft" style="margin-top:14px">${j.connections ? 'Δεν βρέθηκε κανένα προφίλ.' : 'Δεν υπάρχει ακόμα σύνδεση με Google.'} ${state.isAdmin ? 'Συνδέστε τον λογαριασμό της Astra από την καρτέλα Astra, και ζητήστε από την κλινική να προσθέσει το info@astramarketing.gr ως Διαχειριστή στο Business Profile της.' : ''}</p>`;
    if (j.errors?.length) $('gpList').insertAdjacentHTML('beforeend', `<p class="hint bad-t">${j.errors.map(esc).join('<br>')}</p>`);
    $('gpList').onclick = async (e) => {
      const b = e.target.closest('.pick'); if (!b) return; const l = L[+b.dataset.i];
      b.disabled = true; b.querySelector('small').textContent = 'Σύνδεση και εισαγωγή κριτικών…';
      try { const r = await gCall({ action: 'link', clinic_id: c.id, location: l.location, connection_id: l.connection_id }); $('sheet').close(); toast(`Συνδέθηκε: ${r.title} · ${r.synced} κριτικές.`, 'google'); if (state.clinic.id === c.id) await refreshClinic(); after && after(); }
      catch (er) { toast(er.message, 'alert'); b.disabled = false; }
    };
  }).catch((e) => { $('gpList').innerHTML = `<p class="soft bad-t" style="margin-top:14px">${esc(e.message)}</p>`; });
}
const firstName = (n) => (n || '').trim().split(/\s+/)[0] || '';
function suggestReply(r) {
  const n = firstName(r.reviewer_name), hi = n && !/Ανώνυμος/.test(r.reviewer_name) ? `${n}, ` : '', k = state.clinic.name, t = deacc(r.comment || '');
  const pick = (a) => a[(r.id || '').length % a.length];
  if ((r.rating || 0) >= 4) {
    const extra = /προσωπικ|κοπελ|ευγεν|εξυπηρετ/.test(t) ? ' Θα το μεταφέρουμε στην ομάδα μας, θα χαρούν πολύ!' : /αποτελεσμ/.test(t) ? ' Χαιρόμαστε πολύ που είστε ικανοποιημένη/ος με το αποτέλεσμα.' : /πον|ανωδυν/.test(t) ? ' Χαιρόμαστε που η θεραπεία ήταν άνετη για εσάς.' : '';
    return pick([`${hi}σας ευχαριστούμε θερμά για τα καλά σας λόγια!${extra} Σας περιμένουμε ξανά στην ${k}.`, `Ευχαριστούμε πολύ${n ? ', ' + n : ''}!${extra} Ήταν χαρά μας να σας εξυπηρετήσουμε και ανυπομονούμε να σας ξαναδούμε.`]);
  }
  if ((r.rating || 0) === 3) return `${hi}σας ευχαριστούμε για την κριτική σας. Θα θέλαμε πολύ να μάθουμε τι θα κάνει την επόμενη επίσκεψή σας καλύτερη. Καλέστε μας${state.clinic.phone ? ' στο ' + state.clinic.phone : ''} ή γράψτε μας, η γνώμη σας μάς βοηθά.`;
  return `${hi}λυπούμαστε πολύ που η εμπειρία σας δεν ήταν αυτή που αξίζετε. Θα θέλαμε να το συζητήσουμε προσωπικά και να το διορθώσουμε. Παρακαλούμε καλέστε μας${state.clinic.phone ? ' στο ' + state.clinic.phone : ''} ή στείλτε μας μήνυμα.`;
}
function gReviewItem(r) {
  const photo = r.reviewer_photo ? `<img class="ava" src="${esc(r.reviewer_photo)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : `<span class="ava">${esc(initials(r.reviewer_name))}</span>`;
  return `<div class="item g-item ${!r.reply && (r.rating || 0) <= 3 ? 'alarm' : ''}" data-id="${esc(r.id)}">${photo}<div>
    <div class="who">${esc(r.reviewer_name)} ${miniStars(r.rating || 0)} ${r.reply ? '<span class="chip ok">Απαντήθηκε</span>' : '<span class="chip gold">Χωρίς απάντηση</span>'}</div>
    <div class="meta">${ago(r.created_at)}${r.updated_at && r.created_at && new Date(r.updated_at) - new Date(r.created_at) > 3600e3 ? ' · επεξεργάστηκε' : ''}</div>
    ${r.comment ? `<p class="say">${esc(r.comment)}</p>` : '<p class="say faint">Μόνο αστέρια, χωρίς σχόλιο.</p>'}
    ${r.reply ? `<div class="g-reply"><span class="tile-lab">Η απάντησή σας · ${ago(r.reply_at)}</span><p>${esc(r.reply)}</p><div class="row"><button class="quiet sm" data-act="edit">Επεξεργασία</button><button class="quiet sm" data-act="del">Διαγραφή</button></div></div>`
      : `<div class="g-compose"><textarea rows="3" placeholder="Γράψτε την απάντησή σας. Θα φαίνεται δημόσια στη Google."></textarea><div class="row"><button class="ghost sm" data-act="suggest">${ic('flame')}Πρόταση απάντησης</button><button class="gold sm" data-act="post">Δημοσίευση στη Google</button></div></div>`}
  </div></div>`;
}
async function viewGoogle() {
  const c = state.clinic;
  skyHead('Google', 'Οι κριτικές σας στη Google, τη στιγμή που γράφονται, και η απάντηση με ένα πάτημα.');
  if (!c.gbp_location) {
    $('view').innerHTML = `<section class="panel g-empty">
      <div class="g-badge">${ic('google')}</div>
      <h2>Συνδέστε το Google Business Profile</h2>
      <p class="soft">Όλες οι κριτικές της Google εδώ, με ήχο και ειδοποίηση για κάθε νέα. Απαντάτε από το Astra Stars, με έτοιμη πρόταση απάντησης, και η απάντηση εμφανίζεται δημόσια με το όνομα της κλινικής.</p>
      <div class="row" style="justify-content:center;margin-top:18px"><button class="gold" id="gConn">${ic('google')}Σύνδεση με Google</button>${state.isAdmin ? `<button class="ghost" id="gPick">Επιλογή από τον λογαριασμό Astra</button>` : ''}</div>
      <p class="hint" style="margin-top:14px">Συνδεθείτε με τον λογαριασμό Google που διαχειρίζεται το προφίλ της κλινικής. Δεν βλέπουμε ποτέ τον κωδικό σας.</p></section>`;
    $('gConn').onclick = () => startGoogle(c.id);
    $('gPick') && ($('gPick').onclick = () => openGbpPicker(c, render));
    return;
  }
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:240px"></div></div>`;
  const rows = await fetchAll(() => sb.from('google_reviews').select('*').eq('clinic_id', c.id).order('created_at', { ascending: false }));
  if (state.tab !== 'google') return;
  const unanswered = rows.filter((r) => !r.reply), since = rows.filter((r) => new Date(r.created_at) >= new Date(c.created_at));
  const f = state.gFilter || (unanswered.length ? 'open' : 'all');
  const list = rows.filter((r) => f === 'open' ? !r.reply : f === 'low' ? (r.rating || 0) <= 3 : f === 'five' ? r.rating === 5 : true);
  $('view').innerHTML = `
  <div class="g-stats">
    <div class="g-stat main">${ic('google')}<b>${c.gbp_rating ? nf1(Number(c.gbp_rating)) : '–'}</b><small>${esc(c.gbp_title)}</small></div>
    <div class="g-stat"><b>${(c.gbp_count ?? rows.length).toLocaleString('el-GR')}</b><small>κριτικές στη Google</small></div>
    <div class="g-stat ${unanswered.length ? 'warn' : ''}"><b>${unanswered.length}</b><small>χωρίς απάντηση</small></div>
    <div class="g-stat"><b>+${since.length}</b><small>από τότε που ξεκινήσατε με το Astra Stars</small></div>
  </div>
  <section class="panel">
    <div class="panel-head"><div class="seg" id="gSeg">${[['open', 'Χωρίς απάντηση'], ['all', 'Όλες'], ['low', '1–3★'], ['five', '5★']].map(([k, l]) => `<button data-f="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span class="faint small">${c.gbp_error ? `<span class="bad-t">${esc(c.gbp_error)}</span>` : 'Ενημερώθηκε ' + (c.gbp_synced_at ? ago(c.gbp_synced_at) : '–')}</span></div>
    <div class="feed" id="gFeed">${list.length ? list.slice(0, 120).map(gReviewItem).join('') : `<p class="soft" style="padding:20px 0">${f === 'open' ? 'Όλες οι κριτικές έχουν απάντηση. Μπράβο!' : 'Καμία κριτική εδώ.'}</p>`}</div>
  </section>`;
  $('gSeg').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; state.gFilter = b.dataset.f; viewGoogle(); };
  $('gFeed').onclick = async (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const it = b.closest('.item'), r = rows.find((x) => x.id === it.dataset.id);
    if (b.dataset.act === 'suggest') { const ta = it.querySelector('textarea'); ta.value = suggestReply(r); ta.focus(); return; }
    if (b.dataset.act === 'edit') { it.querySelector('.g-reply').outerHTML = `<div class="g-compose"><textarea rows="3">${esc(r.reply)}</textarea><div class="row"><button class="gold sm" data-act="post">Ενημέρωση στη Google</button></div></div>`; return; }
    if (b.dataset.act === 'del') {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Σίγουρα;'; return; }
      b.disabled = true; try { await gCall({ action: 'unreply', review_id: r.id }); toast('Η απάντηση διαγράφηκε.'); viewGoogle(); } catch (er) { toast(er.message, 'alert'); b.disabled = false; }
      return;
    }
    if (b.dataset.act === 'post') {
      const text = it.querySelector('textarea').value.trim(); if (text.length < 2) return toast('Γράψτε την απάντηση.', 'alert');
      b.disabled = true; b.textContent = 'Δημοσίευση…';
      try { await gCall({ action: 'reply', review_id: r.id, comment: text }); toast('Δημοσιεύτηκε στη Google.', 'google'); viewGoogle(); }
      catch (er) { toast(er.message, 'alert'); b.disabled = false; b.textContent = 'Δημοσίευση στη Google'; }
    }
  };
}

// ---------- Ρυθμίσεις ----------
const SWATCHES = ['#241B14', '#1F3A5F', '#2E6A48', '#7A2E3B', '#5B3F8C', '#0F6E74', '#B05A2A', '#8A6A3A'];
// ---------- Αποδείξεις με myDATA (πρόσθετο με επιπλέον χρέωση: το ανοίγει η Astra ανά κλινική) ----------
const ADDONS = {
  reactivation: { name: 'Επαναφορά πελατών', icon: 'reactivation', sub: 'Καμπάνιες SMS σε όσους έχουν καιρό να έρθουν, με link για ραντεβού και μέτρηση για το ποιοι άνοιξαν και ποιοι πάτησαν.' },
  email: { name: 'Email', icon: 'mail', sub: 'Ενημερωτικά email στους πελάτες σας: ευχές, νέες θεραπείες, επαναφορά. Με έτοιμα πρότυπα, μέτρηση ανοιγμάτων και διαγραφή με ένα πάτημα.' },
  calendar: { name: 'Ραντεβού & Υπηρεσίες', icon: 'calendar', sub: 'Ημερολόγιο ραντεβού και υπηρεσίες με τιμές. Μόλις τελειώσει η επίσκεψη, απόδειξη και αίτημα κριτικής από το ίδιο σημείο.' },
  records: { name: 'Καρτέλα ασθενή', icon: 'folder', tab: 'contacts', sub: 'Ιστορικό ανά πελάτη: στοιχεία, αλλεργίες, σημειώσεις επίσκεψης (SOAP) με υπογραφή, συγκαταθέσεις και χρονολόγιο.' },
  forms: { name: 'Φόρμες', icon: 'form', sub: 'Ιστορικό πρώτης επίσκεψης, φύλλο επίσκεψης και επανέλεγχος με τα δικά σας πεδία. Κάθε συμπλήρωση μένει στην καρτέλα του πελάτη.' },
  tasks: { name: 'Εργασίες', icon: 'tasks', sub: 'Μία λίστα με ό,τι περιμένει ενέργεια: δικές σας εργασίες με προθεσμία και ανάθεση, μαζί με κριτικές, ραντεβού, σημειώσεις και αποδείξεις που ζητούν προσοχή.' },
  leads: { name: 'Leads', icon: 'leads', sub: 'Όσοι ενδιαφέρθηκαν και δεν έχουν κλείσει ακόμα: στάδια επικοινωνίας, υπενθύμιση για το επόμενο τηλέφωνο, μετατροπή σε πελάτη και ραντεβού.' },
  team: { name: 'Ομάδα', icon: 'team', sub: 'Το προσωπικό της κλινικής: θέσεις, υπηρεσίες ανά μέλος και ανάθεση ραντεβού και εργασιών στον καθένα.' },
  consulting: { name: 'Συμβουλευτική ειδικότητας', icon: 'compass', sub: 'Περιπτώσεις ανά πελάτη με έτοιμα πεδία για 6 ειδικότητες: επισκέψεις, ερωτηματολόγια με ενδεικτικό σκορ, στόχοι, πρόοδος και σημεία προσοχής.' },
  prescriptions: { name: 'Συνταγογράφηση', icon: 'rx', sub: 'Προσχέδια συνταγών και παραπεμπτικών με αναζήτηση ICD-10, φαρμάκων και εξετάσεων, πρότυπα και ιστορικό ανά πελάτη. Η έκδοση γίνεται από εσάς στην ΗΔΙΚΑ.' },
  automations: { name: 'Αυτοματισμοί', icon: 'bolt', sub: 'Κανόνες που δουλεύουν μόνοι τους: εργασία όταν κάποιος δεν έρθει, αίτημα κριτικής μετά το ραντεβού, υπενθύμιση για επανέλεγχο.' },
  ergani: { name: 'ΕΡΓΑΝΗ', icon: 'clock', sub: 'Κάρτα εργασίας και ωράριο προσωπικού: ποιοι χτυπούν, έναρξη και λήξη βάρδιας, αποκλίσεις από το δηλωμένο. Προετοιμασία, χωρίς υποβολή στο ΕΡΓΑΝΗ.' },
  assistant: { name: 'Βοηθός AI', icon: 'spark', sub: 'Ρωτάτε με απλά λόγια για την εικόνα της κλινικής: κριτικές, ραντεβού, εργασίες, leads, έσοδα και έξοδα. Βλέπει μόνο συγκεντρωτικούς αριθμούς, όχι στοιχεία πελατών.' },
  accounting: { name: 'Λογιστήριο', icon: 'ledger', sub: 'Έξοδα με κατηγορίες, έσοδα, αποτέλεσμα και ΦΠΑ ανά μήνα, και ένα αρχείο έτοιμο για τον λογιστή.' },
  receipts: { name: 'Αποδείξεις & myDATA', icon: 'receipt', sub: 'Απόδειξη σε 10 δευτερόλεπτα, διαβίβαση στην ΑΑΔΕ, εκτύπωση για τον πελάτη και αίτημα κριτικής με το ίδιο πάτημα.' },
  receipts_plus: { name: 'Αποδείξεις Plus', icon: 'mail', tab: 'receipts', sub: 'Η απόδειξη φεύγει μόνη της στο email του πελάτη. Νέος πελάτης αποκτά αυτόματα καρτέλα, και κάθε απόδειξη μένει στο ιστορικό του. Θέλει το πρόσθετο «Αποδείξεις & myDATA».' },
};
for (const k of RETIRED) delete ADDONS[k];
const PAY = { cash: 'Μετρητά', card: 'Κάρτα', transfer: 'Έμβασμα', iris: 'IRIS' };
async function mdCall(body) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/stars-mydata`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ clinicId: state.clinic.id, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.error) j.error = 'Η υπηρεσία αποδείξεων δεν απάντησε (' + r.status + ').';
  return j;
}
function lockedAddon(key) {
  const c = state.clinic, a = ADDONS[key], asked = c.addon_requests?.[key];
  $('view').innerHTML = `<section class="panel"><div class="empty">${ic('lock')}<b>${a.name}: πρόσθετη λειτουργία</b><p>${a.sub}</p>
    <p>Δεν περιλαμβάνεται στο βασικό πακέτο. Ενεργοποιείται από την Astra με επιπλέον μηνιαία χρέωση.</p>
    ${asked ? `<span class="chip gold">Το ζητήσατε ${ago(asked)}. Θα επικοινωνήσουμε μαζί σας.</span>` : `<button class="gold" id="adAsk" style="margin-top:8px">${ic('lock')}Θέλω να το ενεργοποιήσω</button>`}</div></section>`;
  if ($('adAsk')) $('adAsk').onclick = async () => { if (await askAddon(key)) lockedAddon(key); };
}
async function askAddon(key) {
  const c = state.clinic, req = { ...(c.addon_requests || {}), [key]: new Date().toISOString() };
  const { error } = await sb.from('clinics').update({ addon_requests: req }).eq('id', c.id);
  if (error) { toast(error.message, 'alert'); return false; }
  c.addon_requests = req; toast('Το αίτημα στάλθηκε στην Astra.'); return true;
}
async function viewReceipts() {
  const c = state.clinic;
  skyHead('Αποδείξεις', 'Κόβετε απόδειξη, φεύγει στο myDATA της ΑΑΔΕ και ζητάτε κριτική με το ίδιο πάτημα.');
  if (!c.addons?.receipts) return lockedAddon('receipts');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const [{ data: cfg }, { data: rows }] = await Promise.all([
    sb.from('clinic_mydata').select('*').eq('clinic_id', c.id).maybeSingle(),
    sb.from('receipts').select('*').eq('clinic_id', c.id).order('issued_at', { ascending: false }).limit(300),
  ]);
  if (state.tab !== 'receipts' || state.clinic.id !== c.id) return;
  if (!cfg || !cfg.key_last4) return receiptSetup(cfg, true);
  const list = (rows || []).filter((r) => r.env === cfg.env);
  const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
  const month = list.filter((r) => r.status === 'issued' && new Date(r.issued_at) >= m0);
  const failed = list.filter((r) => r.status === 'issued' && r.mydata_status !== 'sent').length;
  const chip = (r) => r.status === 'void' ? '<span class="chip">Ακυρωμένη</span>' : r.mydata_status === 'sent' ? '<span class="chip ok">myDATA</span>' : '<span class="chip bad">Δεν διαβιβάστηκε</span>';
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const today = month.filter((r) => new Date(r.issued_at) >= d0), sum = (a) => a.reduce((t, r) => t + Number(r.gross), 0);
  $('view').innerHTML = `<div class="tiles">
    <div class="tile"><span class="lb">Εισπράξεις μήνα</span><b class="v">${eur(sum(month))}</b><span class="d">${month.length} ${month.length === 1 ? 'απόδειξη' : 'αποδείξεις'}</span></div>
    <div class="tile"><span class="lb">Σήμερα</span><b class="v">${eur(sum(today))}</b><span class="d">${today.length} ${today.length === 1 ? 'απόδειξη' : 'αποδείξεις'}</span></div>
    <div class="tile"><span class="lb">Μέση απόδειξη</span><b class="v">${eur(month.length ? sum(month) / month.length : 0)}</b><span class="d">αυτόν τον μήνα</span></div>
    <div class="tile ${failed ? 'warn' : ''}"><span class="lb">Χωρίς διαβίβαση</span><b class="v">${failed}</b><span class="d">${failed ? 'ανοίξτε τις και πατήστε «Διαβίβαση ξανά»' : 'όλες στο myDATA'}</span></div></div>
  <section class="panel">
    <div class="panel-head"><h2>Παραστατικά</h2>
      <div class="row">${cfg.env === 'sandbox' ? '<span class="chip gold">Δοκιμαστικό: χωρίς φορολογική ισχύ</span>' : ''}${failed ? `<span class="chip bad">${failed} χωρίς διαβίβαση</span>` : ''}
      ${c.addons?.receipts_plus ? `<button class="ghost sm" id="rcMail">${ic('mail')}Email αποστολής</button>` : ''}<button class="ghost sm" id="rcSet">${ic('settings')}Στοιχεία</button><button class="gold sm" id="rcNew">${ic('plus')}Νέα απόδειξη</button></div></div>
    ${list.length ? `<div class="feed" id="rcList">${list.map((r) => `<div class="item" data-id="${r.id}" style="cursor:pointer"><span class="ava">${ic('receipt')}</span><div>
      <div class="who">${esc(r.customer_name || r.counterpart_name || 'Πελάτης')} <span class="chip">${esc(r.number)}</span> ${chip(r)}</div>
      <div class="meta">${new Date(r.issued_at).toLocaleString('el-GR', { dateStyle: 'short', timeStyle: 'short' })} · ${esc(r.description)} · ${PAY[r.payment_method] || ''}</div></div>
      <div class="acts"><b>${eur(Number(r.gross))}</b></div></div>`).join('')}</div>`
    : `<div class="empty">${ic('receipt')}<b>Καμία απόδειξη ακόμα.</b><p>Πατήστε «Νέα απόδειξη» μόλις πληρώσει ο πελάτης.</p></div>`}</section>`;
  $('rcNew').onclick = () => openReceipt(cfg);
  $('rcSet').onclick = () => receiptSetup(cfg, false);
  if ($('rcMail')) $('rcMail').onclick = openMailSender;
  if ($('rcList')) $('rcList').onclick = (e) => { const it = e.target.closest('.item'); if (it) openReceiptView(list.find((r) => r.id === it.dataset.id)); };
}
function receiptSetup(cfg, inline) {
  const v = cfg || {}, rate = Number(v.default_vat_rate ?? 0);
  const body = `<p class="hint">Τα κλειδιά τα βγάζετε εσείς με τους κωδικούς Taxisnet: aade.gr → myDATA → «Εγγραφή στο myDATA REST API». Το κλειδί αποθηκεύεται κρυφά και δεν εμφανίζεται ξανά.</p>
    <div class="grid2"><div><label for="mdName">Επωνυμία</label><input id="mdName" value="${esc(v.legal_name || '')}"></div>
    <div><label for="mdVat">ΑΦΜ</label><input id="mdVat" inputmode="numeric" maxlength="9" value="${esc(v.issuer_vat || '')}"></div>
    <div><label for="mdAddr">Διεύθυνση</label><input id="mdAddr" value="${esc(v.address || '')}"></div>
    <div><label for="mdProf">Επάγγελμα (φαίνεται στην απόδειξη)</label><input id="mdProf" placeholder="π.χ. Ιατρός Δερματολόγος" value="${esc(v.profession || '')}"></div>
    <div><label for="mdDoy">ΔΟΥ</label><input id="mdDoy" value="${esc(v.tax_office || '')}"></div>
    <div><label for="mdSeries">Σειρά αποδείξεων</label><input id="mdSeries" maxlength="6" value="${esc(v.series || 'A')}"></div>
    <div><label for="mdRate">ΦΠΑ υπηρεσιών</label><select id="mdRate">${[[0, '0% · ιατρικές πράξεις (άρθρο 22)'], [24, '24%'], [13, '13%'], [6, '6%']].map(([r, l]) => `<option value="${r}" ${r === rate ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div><label for="mdEnv">Περιβάλλον</label><select id="mdEnv"><option value="sandbox" ${v.env !== 'production' ? 'selected' : ''}>Δοκιμαστικό (χωρίς φορολογική ισχύ)</option><option value="production" ${v.env === 'production' ? 'selected' : ''}>Παραγωγή (πραγματικές αποδείξεις)</option></select></div>
    <div><label for="mdUser">ΑΑΔΕ όνομα χρήστη (user id)</label><input id="mdUser" autocomplete="off" value="${esc(v.aade_user_id || '')}"></div>
    <div><label for="mdKey">Κλειδί συνδρομής (subscription key)</label><input id="mdKey" type="password" autocomplete="new-password" placeholder="${v.key_last4 ? '••••••••' + esc(v.key_last4) + ' (αφήστε κενό για να μείνει)' : ''}"></div></div>
    <div class="row" style="margin-top:18px"><button class="gold" id="mdSave">Αποθήκευση και έλεγχος σύνδεσης</button>${v.status ? `<span class="chip ${v.status === 'error' ? 'bad' : 'ok'}">${v.status === 'error' ? 'Η ΑΑΔΕ απέρριψε τα κλειδιά' : 'Η σύνδεση με την ΑΑΔΕ δουλεύει'}</span>` : ''}</div>`;
  if (inline) $('view').innerHTML = `<section class="panel"><div class="panel-head"><h2>Στοιχεία για το myDATA</h2></div>${body}</section>`;
  else sheetShell('Στοιχεία για το myDATA', '', body);
  $('mdSave').onclick = async () => {
    const b = $('mdSave'); b.disabled = true;
    const settings = { legal_name: $('mdName').value, issuer_vat: $('mdVat').value, address: $('mdAddr').value, profession: $('mdProf').value, tax_office: $('mdDoy').value, series: $('mdSeries').value, default_vat_rate: Number($('mdRate').value), env: $('mdEnv').value, aade_user_id: $('mdUser').value, exemption_category: 7 };
    if (settings.env === 'production' && v.env !== 'production' && !confirmLive()) { b.disabled = false; return; }
    let j = await mdCall({ action: 'save', settings, subscription_key: $('mdKey').value.trim() });
    if (j.ok) j = await mdCall({ action: 'check' });
    b.disabled = false;
    if (!j.ok) { toast(j.error || 'Δεν αποθηκεύτηκε.', 'alert'); if (!inline) return; }
    else toast('Η σύνδεση με την ΑΑΔΕ δουλεύει.');
    if ($('sheet').open) $('sheet').close();
    viewReceipts();
  };
}
// Η «Παραγωγή» βγάζει πραγματικά φορολογικά στοιχεία: ζητάμε δεύτερο πάτημα αντί για διάλογο του browser
let liveArmed = 0;
function confirmLive() {
  if (Date.now() - liveArmed < 8000) return true;
  liveArmed = Date.now(); toast('Στην Παραγωγή κάθε απόδειξη έχει φορολογική ισχύ. Πατήστε ξανά «Αποθήκευση» για επιβεβαίωση.', 'alert'); return false;
}
function openReceipt(cfg, pre = {}) {
  const c = state.clinic, plus = !!c.addons?.receipts_plus; let picked = pre.contact || null;
  sheetShell('Νέα απόδειξη', cfg.env === 'sandbox' ? 'Δοκιμαστικό περιβάλλον: η απόδειξη δεν έχει φορολογική ισχύ.' : 'Διαβιβάζεται αμέσως στο myDATA.',
    `<label for="rcName">Πελάτης</label><input id="rcName" autocomplete="off" placeholder="π.χ. Μαρία Παπαδοπούλου" value="${esc(pre.name || '')}"><div class="sug" id="rcSug"></div>
    ${plus ? `<div class="grid2"><div><label for="rcPhone">Κινητό</label><input id="rcPhone" type="tel" inputmode="tel" autocomplete="off" placeholder="π.χ. 6912345678" value="${esc(prettyPhone(picked?.phone || ''))}"></div>
    <div><label for="rcEmail">Email (για να του σταλεί η απόδειξη)</label><input id="rcEmail" type="email" autocomplete="off" placeholder="π.χ. maria@gmail.com" value="${esc(picked?.email || '')}"></div></div>
    <p class="hint" id="rcWho"></p>` : `<p class="hint">${ic('lock')} Αυτόματο email στον πελάτη και καρτέλα πελάτη: πρόσθετο «Αποδείξεις Plus».</p>`}
    <div class="grid2"><div><label for="rcAmt">Ποσό που πλήρωσε (€, με ΦΠΑ)</label><input id="rcAmt" inputmode="decimal" placeholder="π.χ. 50" value="${pre.amount ?? ''}"></div>
    <div><label for="rcPay">Τρόπος πληρωμής</label><select id="rcPay">${Object.entries(PAY).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div></div>
    <label for="rcDesc">Περιγραφή</label><input id="rcDesc" value="${esc(pre.description || localStorage.getItem('rv_rc_desc_' + c.id) || 'Παροχή υπηρεσιών')}">
    <p class="hint" style="margin-top:12px">Για πελάτη-ιδιώτη. Τιμολόγιο σε επιχείρηση (με ΑΦΜ) κόβεται από το timologio της ΑΑΔΕ: από 1/2/2027 δεν γίνεται δεκτό από άλλο πρόγραμμα.</p>
    <label class="switch" style="margin-top:14px"><input type="checkbox" id="rcRev" checked>Ζήτα και κριτική με αυτόματο SMS</label>
    <p class="hint" id="rcRevHint">Διαλέξτε πελάτη από τη λίστα για να σταλεί αίτημα κριτικής.</p>
    <button class="gold" id="rcGo" style="width:100%;margin-top:18px;min-height:50px">${ic('receipt')}Έκδοση απόδειξης</button>`);
  const who = () => {
    if (!plus) return;
    const ph = normPhone($('rcPhone').value), em = $('rcEmail').value.trim();
    $('rcWho').textContent = (picked ? 'Η απόδειξη θα μπει στην καρτέλα του πελάτη.' : ph ? 'Αν το κινητό δεν υπάρχει στους πελάτες, θα ανοίξει νέα καρτέλα· αλλιώς η απόδειξη μπαίνει στην υπάρχουσα.' : 'Χωρίς κινητό η απόδειξη δεν μπαίνει σε καρτέλα πελάτη.') + (em ? ' Θα του σταλεί και με email.' : '');
  };
  if (plus) $('rcPhone').oninput = () => { if (picked && normPhone($('rcPhone').value) !== picked.phone) { picked = null; hint(); } who(); }; if (plus) $('rcEmail').oninput = who;
  const hint = () => { $('rcRevHint').textContent = picked ? (picked.opted_out ? 'Ο πελάτης δεν θέλει μηνύματα: δεν θα σταλεί αίτημα.' : `Θα σταλεί στο ${prettyPhone(picked.phone)}${c.sms_mode === 'test' ? ' (δοκιμή: δεν στέλνεται πραγματικά)' : ''}.`) : 'Διαλέξτε πελάτη από τη λίστα για να σταλεί αίτημα κριτικής.'; };
  hint(); who();
  let t;
  $('rcName').oninput = () => {
    if (picked) { picked = null; if (plus) $('rcPhone').value = ''; } hint(); who(); clearTimeout(t); const q = $('rcName').value.trim();
    if (q.length < 2) { $('rcSug').innerHTML = ''; return; }
    t = setTimeout(async () => {
      const { data } = await sb.from('contacts').select('id,name,phone,email,opted_out').eq('clinic_id', c.id).ilike('name', `%${q}%`).limit(5);
      $('rcSug').innerHTML = (data || []).map((k) => `<button data-id="${k.id}"><b>${esc(k.name)}</b>&nbsp;· ${esc(prettyPhone(k.phone))}</button>`).join('');
      $('rcSug').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; picked = data.find((k) => k.id === b.dataset.id); $('rcName').value = picked.name; if (plus) { $('rcPhone').value = prettyPhone(picked.phone); if (picked.email) $('rcEmail').value = picked.email; } $('rcSug').innerHTML = ''; hint(); who(); };
    }, 200);
  };
  $('rcGo').onclick = async () => {
    const amount = Number(String($('rcAmt').value).replace(',', '.')), description = $('rcDesc').value.trim();
    if (!(amount > 0)) { toast('Γράψτε το ποσό.', 'alert'); $('rcAmt').focus(); return; }
    if (!description) { toast('Γράψτε περιγραφή.', 'alert'); return; }
    const name = $('rcName').value.trim(), rawPhone = plus ? $('rcPhone').value.trim() : '', phone = normPhone(rawPhone), email = plus ? $('rcEmail').value.trim().toLowerCase() : '';
    if (rawPhone && !phone) { toast('Το κινητό δεν είναι σωστό.', 'alert'); $('rcPhone').focus(); return; }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast('Το email δεν είναι σωστό.', 'alert'); $('rcEmail').focus(); return; }
    const b = $('rcGo'); b.disabled = true;
    // Καρτέλα πελάτη: υπάρχουσα (από τη λίστα ή από το κινητό) ή νέα
    let isNew = false;
    try {
      if (!picked && phone) {
        const { data: ex } = await sb.from('contacts').select('id,name,phone,email,opted_out').eq('clinic_id', c.id).eq('phone', phone).maybeSingle();
        if (ex) picked = ex;
        else {
          if (!name) { b.disabled = false; toast('Γράψτε το όνομα του πελάτη για να ανοίξει η καρτέλα του.', 'alert'); $('rcName').focus(); return; }
          const { data, error } = await sb.from('contacts').insert({ clinic_id: c.id, name, phone, email, source: 'receipt' }).select('id,name,phone,email,opted_out').single();
          if (error) throw error; picked = data; isNew = true;
        }
      }
      if (picked && plus) {
        const upd = { last_visit: new Date().toISOString().slice(0, 10) };
        if (email && email !== (picked.email || '').toLowerCase()) { upd.email = email; picked.email = email; }
        if (name && !picked.name) { upd.name = name; picked.name = name; }
        await sb.from('contacts').update(upd).eq('id', picked.id);
      }
    } catch (e) { b.disabled = false; return toast('Δεν αποθηκεύτηκε ο πελάτης: ' + (e.message || e), 'alert'); }
    const j = await mdCall({ action: 'issue', kind: 'receipt', amount, description, payment_method: $('rcPay').value, customer_name: name || picked?.name || '', contact_id: picked?.id || null, email }).catch((e) => ({ error: e.message }));
    b.disabled = false;
    if (!j.receipt) return toast(j.error || 'Η απόδειξη δεν εκδόθηκε.', 'alert');
    if (!pre.description) localStorage.setItem('rv_rc_desc_' + c.id, description);
    if (pre.onDone) { try { await pre.onDone(j.receipt); } catch {} }
    let asked = 0;
    if (j.ok && $('rcRev').checked && picked && !picked.opted_out) { try { asked = await queueMessages('review', [picked], c.review_template); } catch {} }
    $('sheet').close();
    const extra = `${isNew ? ' Άνοιξε νέα καρτέλα πελάτη.' : ''}${j.emailed ? ' Στάλθηκε με email.' : j.email_error ? ' Το email ΔΕΝ στάλθηκε: ' + j.email_error : ''}`;
    toast(j.ok ? `Εκδόθηκε η ${j.receipt.number} και διαβιβάστηκε στο myDATA.${asked ? ' Μπήκε και αίτημα κριτικής.' : ''}${extra}` : `Η ${j.receipt.number} εκδόθηκε αλλά ΔΕΝ διαβιβάστηκε: ${j.error}`, j.ok ? 'check' : 'alert');
    render();
  };
}
// Από ποιο email φεύγουν οι αποδείξεις: η κλινική δηλώνει το δικό της και το επιβεβαιώνει με κωδικό που της έρχεται στο email
async function openMailSender() {
  sheetShell('Email αποστολής', 'Από ποια διεύθυνση φεύγουν οι αποδείξεις προς τους πελάτες σας.', `<div id="msBody"><div class="skel" style="height:120px"></div></div>`);
  const st = await mdCall({ action: 'sender_status' }).catch((e) => ({ error: e.message }));
  if (!$('sheet').open) return;
  if (!st.ok) { $('msBody').innerHTML = `<p class="hint" style="color:var(--red)">${esc(st.error || 'Δεν φόρτωσε.')}</p>`; return; }
  const draw = (s) => {
    $('msBody').innerHTML = `
    <p>${s.verified ? `<span class="chip ok">Επιβεβαιωμένο</span> Οι αποδείξεις φεύγουν από το <b>${esc(s.email)}</b>.` : `<span class="chip gold">Δεν έχει επιβεβαιωθεί</span> Οι αποδείξεις φεύγουν από το ${esc(st.fallback)} με το όνομα της κλινικής σας${s.email ? `, και οι απαντήσεις έρχονται στο ${esc(s.email)}` : ''}.`}</p>
    <label for="msEmail" style="margin-top:14px">Το email σας</label>
    <div class="row" style="flex-wrap:nowrap"><input id="msEmail" type="email" value="${esc(s.email || st.login || '')}" style="flex:1;min-width:0"><button class="ghost" id="msStart">${s.pending ? 'Νέος κωδικός' : 'Στείλε κωδικό'}</button></div>
    <p class="hint">Θα σας έρθει email με 6ψήφιο κωδικό από το Brevo, την υπηρεσία που στέλνει τα email. Κοιτάξτε και στα ανεπιθύμητα.</p>
    ${s.pending ? `<label for="msOtp" style="margin-top:14px">Κωδικός 6 ψηφίων</label><div class="row" style="flex-wrap:nowrap"><input id="msOtp" inputmode="numeric" maxlength="6" autocomplete="one-time-code" style="flex:1;min-width:0"><button class="gold" id="msVerify">Επιβεβαίωση</button></div>` : ''}`;
    $('msStart').onclick = async () => {
      const email = $('msEmail').value.trim().toLowerCase(); if (!EMAIL_RE.test(email)) { toast('Γράψτε σωστό email.', 'alert'); return; }
      const b = $('msStart'); b.disabled = true; const j = await mdCall({ action: 'sender_start', email }).catch((e) => ({ error: e.message })); b.disabled = false;
      if (!j.ok) return toast(j.error || 'Δεν στάλθηκε ο κωδικός.', 'alert');
      state.clinic.email_reply_to = j.email; toast(j.verified ? 'Το email είναι ήδη επιβεβαιωμένο.' : 'Στάλθηκε κωδικός στο ' + j.email + '.'); draw(j); if ($('msOtp')) $('msOtp').focus();
    };
    if ($('msVerify')) $('msVerify').onclick = async () => {
      const b = $('msVerify'); b.disabled = true; const j = await mdCall({ action: 'sender_verify', otp: $('msOtp').value }).catch((e) => ({ error: e.message })); b.disabled = false;
      if (!j.ok) return toast(j.error || 'Δεν επιβεβαιώθηκε.', 'alert');
      toast('Έτοιμο: οι αποδείξεις φεύγουν πλέον από το email σας.'); draw(j);
    };
  };
  draw(st);
}
// Οι αποδείξεις ενός πελάτη, όταν η κλινική δεν έχει το πρόσθετο «Καρτέλα ασθενή»
async function openContactReceipts(id) {
  const c = state.clinic;
  const [{ data: k }, { data: R }] = await Promise.all([
    sb.from('contacts').select('id,name,phone,email').eq('id', id).eq('clinic_id', c.id).maybeSingle(),
    sb.from('receipts').select('*').eq('contact_id', id).order('issued_at', { ascending: false }).limit(200),
  ]);
  if (!k) return;
  const L = R || [], paid = L.filter((r) => r.status === 'issued').reduce((t, r) => t + Number(r.gross), 0);
  sheetShell(esc(k.name || 'Πελάτης'), `${esc(prettyPhone(k.phone))}${k.email ? ' · ' + esc(k.email) : ''}`,
    `<p class="hint">${L.length ? `${L.length} ${L.length === 1 ? 'απόδειξη' : 'αποδείξεις'} · σύνολο ${eur(paid)}` : 'Καμία απόδειξη ακόμα για αυτόν τον πελάτη.'}</p>
    <div class="feed" id="crList">${L.map((r) => `<div class="item" data-id="${r.id}" style="cursor:pointer;grid-template-columns:minmax(0,1fr) auto"><div><div class="who">${esc(r.number)} ${r.status === 'void' ? '<span class="chip">Ακυρωμένη</span>' : ''}</div><div class="meta">${new Date(r.issued_at).toLocaleDateString('el-GR')} · ${esc(r.description)}</div></div><div class="acts"><b>${eur(Number(r.gross))}</b></div></div>`).join('')}</div>`);
  $('crList').onclick = (e) => { const it = e.target.closest('.item'); if (it) openReceiptView(L.find((r) => r.id === it.dataset.id)); };
}
// Απόδειξη για τον πελάτη: σελίδα Α4 έτοιμη για εκτύπωση ή «Αποθήκευση ως PDF» από το παράθυρο εκτύπωσης του browser.
async function printReceipt(r) {
  const c = state.clinic, w = window.open('', '_blank'); if (!w) return toast('Ο browser μπλόκαρε το νέο παράθυρο.', 'alert');
  const { data: cfg } = await sb.from('clinic_mydata').select('legal_name,issuer_vat,profession,address,tax_office').eq('clinic_id', c.id).maybeSingle();
  const m = cfg || {}, sent = r.mydata_status === 'sent', isVoid = r.status === 'void', inv = r.kind === 'invoice';
  let qr = ''; if (sent && r.qr_url) { try { qr = await qrSvg(r.qr_url); } catch { qr = ''; } }
  const stamp = isVoid ? 'ΑΚΥΡΩΜΕΝΟ' : r.env === 'sandbox' ? 'ΔΟΚΙΜΑΣΤΙΚΟ' : !sent ? 'ΔΕΝ ΕΧΕΙ ΔΙΑΒΙΒΑΣΤΕΙ' : '';
  const note = isVoid ? 'Το παραστατικό έχει ακυρωθεί.' : r.env === 'sandbox' ? 'Δοκιμαστικό παραστατικό, χωρίς φορολογική ισχύ.' : !sent ? 'Το παραστατικό δεν έχει διαβιβαστεί ακόμα στο myDATA.' : '';
  const dt = new Date(r.issued_at).toLocaleString('el-GR', { dateStyle: 'long', timeStyle: 'short' });
  const title = `${inv ? 'Τιμολόγιο' : 'Απόδειξη'} ${r.number}`;
  w.document.write(`<!DOCTYPE html><html lang="el"><head><meta charset="utf-8"><title>${esc(title)}</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Commissioner:wght@400..700&display=swap">
  <style>@page{size:A4;margin:16mm}*{box-sizing:border-box}body{margin:0;font-family:Commissioner,Arial,sans-serif;color:#1a1a1a;font-size:11pt;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .pg{max-width:178mm;margin:0 auto;padding:10mm 0;position:relative}
  .top{display:flex;justify-content:space-between;gap:10mm;align-items:flex-start;padding-bottom:7mm;border-bottom:.4mm solid #1a1a1a}
  .who{display:flex;gap:5mm;align-items:flex-start}.lg{width:20mm;height:20mm;object-fit:contain;flex:none}
  h1{font-size:15pt;margin:0 0 1mm;font-weight:700}.sm{font-size:9.5pt;color:#555}
  .doc{text-align:right}.doc b{display:block;font-size:10pt;letter-spacing:.08em}.doc .no{font-size:17pt;font-weight:700;margin-top:1mm}
  .to{margin:7mm 0 5mm}.to span{display:block;font-size:9pt;color:#777;letter-spacing:.06em}
  table{width:100%;border-collapse:collapse;margin-top:2mm}th{font-size:9pt;color:#777;text-align:left;font-weight:500;padding:2.5mm 0;border-bottom:.2mm solid #bbb}td{padding:3.5mm 0;border-bottom:.2mm solid #e2e2e2;vertical-align:top}th.r,td.r{text-align:right;white-space:nowrap;padding-left:6mm}
  .sum{margin:5mm 0 0 auto;width:74mm}.sum div{display:flex;justify-content:space-between;padding:1.4mm 0}.sum .t{border-top:.4mm solid #1a1a1a;margin-top:1.5mm;padding-top:2.5mm;font-size:14pt;font-weight:700}
  .aade{display:flex;gap:6mm;align-items:center;margin-top:10mm;padding-top:6mm;border-top:.2mm solid #bbb;font-size:9.5pt;color:#444}.aade svg{width:30mm;height:30mm;flex:none}.aade b{color:#1a1a1a}
  .note{margin-top:6mm;font-size:9.5pt;color:#a3261f}
  .stamp{position:absolute;left:50%;top:92mm;transform:translate(-50%,-50%) rotate(-18deg);font-size:34pt;font-weight:700;letter-spacing:.08em;color:rgba(163,38,31,.16);border:1.4mm solid rgba(163,38,31,.16);padding:3mm 8mm;white-space:nowrap;pointer-events:none}
  .bar{position:fixed;top:0;left:0;right:0;background:#1a1a1a;color:#fff;padding:10px 16px;display:flex;gap:12px;align-items:center;justify-content:center;font-size:14px}.bar button{font:inherit;padding:8px 16px;border-radius:99px;border:0;background:#EDB04A;color:#1a1a1a;font-weight:600;cursor:pointer}
  @media screen{body{background:#eee;padding-top:56px}.pg{background:#fff;padding:16mm;margin:8mm auto;box-shadow:0 2px 14px rgba(0,0,0,.12)}}@media print{.bar{display:none}}</style></head><body>
  <div class="bar"><span>Στο παράθυρο εκτύπωσης διαλέξτε «Αποθήκευση ως PDF» για να τη στείλετε στον πελάτη.</span><button onclick="print()">Εκτύπωση / PDF</button></div>
  <div class="pg">${stamp ? `<div class="stamp">${stamp}</div>` : ''}
    <div class="top"><div class="who">${c.logo_data ? `<img class="lg" src="${esc(c.logo_data)}" alt="">` : ''}<div><h1>${esc(m.legal_name || c.name)}</h1>
      <div class="sm">${[m.profession, m.address, c.phone ? 'Τηλ. ' + c.phone : ''].filter(Boolean).map(esc).join(' · ')}</div>
      <div class="sm">${[m.issuer_vat ? 'ΑΦΜ ' + m.issuer_vat : '', m.tax_office ? 'ΔΟΥ ' + m.tax_office : ''].filter(Boolean).map(esc).join(' · ')}</div></div></div>
      <div class="doc"><b>${inv ? 'ΤΙΜΟΛΟΓΙΟ ΠΑΡΟΧΗΣ ΥΠΗΡΕΣΙΩΝ' : 'ΑΠΟΔΕΙΞΗ ΠΑΡΟΧΗΣ ΥΠΗΡΕΣΙΩΝ'}</b><div class="no">${esc(r.number)}</div><div class="sm">${esc(dt)}</div></div></div>
    <div class="to"><span>${inv ? 'ΛΗΠΤΗΣ' : 'ΠΕΛΑΤΗΣ'}</span><b>${esc(r.customer_name || r.counterpart_name || 'Πελάτης λιανικής')}</b>${r.counterpart_vat ? `<div class="sm">ΑΦΜ ${esc(r.counterpart_vat)}</div>` : ''}</div>
    <table><thead><tr><th>Περιγραφή</th><th class="r">Καθαρή αξία</th><th class="r">ΦΠΑ</th><th class="r">Σύνολο</th></tr></thead>
      <tbody><tr><td>${esc(r.description)}</td><td class="r">${eur(Number(r.net))}</td><td class="r">${Number(r.vat_rate)}%</td><td class="r">${eur(Number(r.gross))}</td></tr></tbody></table>
    <div class="sum"><div><span>Καθαρή αξία</span><span>${eur(Number(r.net))}</span></div><div><span>ΦΠΑ ${Number(r.vat_rate)}%${Number(r.vat_rate) === 0 ? ' (απαλλαγή)' : ''}</span><span>${eur(Number(r.vat))}</span></div>
      <div class="t"><span>Πληρωτέο</span><span>${eur(Number(r.gross))}</span></div><div class="sm"><span>Τρόπος πληρωμής</span><span>${esc(PAY[r.payment_method] || '')}</span></div></div>
    ${sent ? `<div class="aade">${qr}<div><div><b>ΜΑΡΚ</b> ${esc(r.mark)}</div>${r.uid ? `<div style="word-break:break-all"><b>UID</b> ${esc(r.uid)}</div>` : ''}<div>Διαβιβάστηκε στην ψηφιακή πλατφόρμα myDATA της ΑΑΔΕ.${qr ? ' Σαρώστε τον κωδικό για έλεγχο του παραστατικού.' : ''}</div></div></div>` : ''}
    ${note ? `<p class="note">${note}</p>` : ''}
  </div></body></html>`);
  w.document.close();
}
function openReceiptView(r) {
  if (!r) return;
  const sent = r.mydata_status === 'sent', live = r.status === 'issued';
  sheetShell(`${r.kind === 'invoice' ? 'Τιμολόγιο' : 'Απόδειξη'} ${esc(r.number)}`, `${new Date(r.issued_at).toLocaleString('el-GR', { dateStyle: 'long', timeStyle: 'short' })}${r.env === 'sandbox' ? ' · δοκιμαστικό' : ''}`,
    `<div class="rcard" style="background:var(--t-wash, #FBF6EE)"><div><b>${esc(r.customer_name || r.counterpart_name || 'Πελάτης')}</b><p>${esc(r.description)} · ${PAY[r.payment_method] || ''}${r.counterpart_vat ? ' · ΑΦΜ ' + esc(r.counterpart_vat) : ''}</p>
      <p>Καθαρό ${eur(Number(r.net))} · ΦΠΑ ${Number(r.vat_rate)}% ${eur(Number(r.vat))}</p></div><b style="font-size:20px">${eur(Number(r.gross))}</b></div>
    ${r.status === 'void' ? `<p class="hint">Ακυρωμένη${r.cancel_mark ? ' στο myDATA (ΜΑΡΚ ακύρωσης ' + esc(r.cancel_mark) + ')' : ''}.</p>` : sent ? `<p class="hint">ΜΑΡΚ ${esc(r.mark)}${r.qr_url ? ` · <a href="${esc(r.qr_url)}" target="_blank" rel="noopener">Προβολή στην ΑΑΔΕ</a>` : ''}</p>` : `<p class="hint" style="color:var(--red)">Δεν διαβιβάστηκε: ${esc(r.mydata_error || 'άγνωστο σφάλμα')}</p>`}
    ${live && sent && state.clinic.addons?.receipts_plus ? `<label for="rvEmail" style="margin-top:14px">Αποστολή στον πελάτη με email</label><div class="row" style="flex-wrap:nowrap"><input id="rvEmail" type="email" placeholder="email πελάτη" value="${esc(r.emailed_to || '')}" style="flex:1;min-width:0"><button class="ghost" id="rvSend">${r.emailed_at ? 'Αποστολή ξανά' : 'Αποστολή'}</button></div>
    <p class="hint" id="rvMailed">${r.emailed_at ? `Στάλθηκε στο ${esc(r.emailed_to)} · ${new Date(r.emailed_at).toLocaleString('el-GR', { dateStyle: 'short', timeStyle: 'short' })}` : 'Δεν έχει σταλεί με email.'}</p>` : ''}
    <div class="row" style="margin-top:16px"><button class="${live && sent ? 'gold' : 'ghost'}" id="rvPdf">${ic('receipt')}Απόδειξη για τον πελάτη (PDF)</button>${live && !sent ? `<button class="gold" id="rvRetry">Διαβίβαση ξανά</button>` : ''}${live ? `<button class="ghost" id="rvVoid">Ακύρωση</button>` : ''}</div>`);
  $('rvPdf').onclick = () => printReceipt(r);
  if ($('rvSend')) {
    if (!r.emailed_to && r.contact_id) sb.from('contacts').select('email').eq('id', r.contact_id).maybeSingle().then(({ data }) => { if (data?.email && $('rvEmail') && !$('rvEmail').value) $('rvEmail').value = data.email; });
    $('rvSend').onclick = async () => {
      const email = $('rvEmail').value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { toast('Γράψτε σωστό email.', 'alert'); $('rvEmail').focus(); return; }
      const b = $('rvSend'); b.disabled = true; const j = await mdCall({ action: 'email', receiptId: r.id, email }).catch((e) => ({ error: e.message })); b.disabled = false;
      if (!j.ok) return toast(j.error || 'Το email δεν στάλθηκε.', 'alert');
      Object.assign(r, j.receipt || {}); if (r.contact_id) sb.from('contacts').update({ email }).eq('id', r.contact_id).eq('email', '').then(() => {});
      $('rvMailed').textContent = `Στάλθηκε στο ${email} · μόλις τώρα`; b.textContent = 'Αποστολή ξανά'; toast('Η απόδειξη στάλθηκε με email.');
    };
  }
  const run = async (action, okMsg, btn) => {
    btn.disabled = true; const j = await mdCall({ action, receiptId: r.id }).catch((e) => ({ error: e.message })); btn.disabled = false;
    if (!j.ok) return toast(j.error || 'Δεν ολοκληρώθηκε.', 'alert');
    $('sheet').close(); toast(okMsg); viewReceipts();
  };
  if ($('rvRetry')) $('rvRetry').onclick = () => run('retry', 'Διαβιβάστηκε στο myDATA.', $('rvRetry'));
  if ($('rvVoid')) { let armed = 0; $('rvVoid').onclick = () => { if (Date.now() - armed > 6000) { armed = Date.now(); $('rvVoid').textContent = 'Πατήστε ξανά για ακύρωση'; return; } run('cancel', 'Ακυρώθηκε.', $('rvVoid')); }; }
}
// Astra: άνοιγμα/κλείσιμο πρόσθετων ανά κλινική
function openAddonsSheet(c, after) {
  sheetShell('Πρόσθετα', `Για την ${esc(c.name)}. Ό,τι είναι κλειστό, η κλινική το βλέπει κλειδωμένο με κουμπί «Θέλω να το ενεργοποιήσω».`,
    Object.entries(ADDONS).map(([k, a]) => `<label class="switch big"><input type="checkbox" data-k="${k}" ${c.addons?.[k] ? 'checked' : ''}>${a.name}</label><p class="hint">${a.sub}${c.addon_requests?.[k] ? ` <b>Το ζήτησε ${ago(c.addon_requests[k])}.</b>` : ''}</p>`).join('')
    + `<button class="gold" id="adSave" style="width:100%;margin-top:20px;min-height:50px">Αποθήκευση</button>`);
  $('adSave').onclick = async () => {
    const addons = { ...(c.addons || {}) }, req = { ...(c.addon_requests || {}) };
    $('sheet').querySelectorAll('input[data-k]').forEach((i) => { addons[i.dataset.k] = i.checked; if (i.checked) delete req[i.dataset.k]; });
    const { error } = await sb.from('clinics').update({ addons, addon_requests: req }).eq('id', c.id);
    if (error) return toast(error.message, 'alert');
    for (const x of [c, state.clinics.find((y) => y.id === c.id)]) if (x) Object.assign(x, { addons, addon_requests: req });
    $('sheet').close(); toast('Αποθηκεύτηκε.'); after && after();
  };
}

// ---------- Πρόσθετα: κατάλογος (ό,τι είναι κλειστό φαίνεται εδώ, κλειδωμένο) ----------
function viewAddons() {
  const c = state.clinic;
  skyHead('Πρόσθετα', 'Επιπλέον λειτουργίες για την κλινική σας. Ενεργοποιούνται από την Astra με επιπλέον μηνιαία χρέωση.');
  $('view').innerHTML = `<div class="addon-grid" id="adGrid">${Object.entries(ADDONS).map(([k, a]) => { const on = c.addons?.[k], asked = c.addon_requests?.[k]; return `<section class="panel addon">
    <span class="addon-ic ${on ? 'on' : ''}">${ic(on ? a.icon : 'lock')}</span><h2>${a.name}</h2><p class="soft">${a.sub}</p>
    ${on ? `<div class="row"><span class="chip ok">Ενεργό</span><button class="ghost sm" data-open="${k}">Άνοιγμα</button></div>` : asked ? `<span class="chip gold">Το ζητήσατε ${ago(asked)}. Θα επικοινωνήσουμε μαζί σας.</span>` : `<button class="gold" data-ask="${k}">${ic('lock')}Θέλω να το ενεργοποιήσω</button>`}</section>`; }).join('')}</div>`;
  $('adGrid').onclick = async (e) => {
    const o = e.target.closest('[data-open]'), a = e.target.closest('[data-ask]');
    if (o) { state.tab = ADDONS[o.dataset.open].tab || o.dataset.open; localStorage.setItem('rv_tab', state.tab); return render(); }
    if (a && await askAddon(a.dataset.ask)) viewAddons();
  };
}

// ---------- Ραντεβού & Υπηρεσίες (πρόσθετο· μεταφορά από το ClinicBrain Medical OS) ----------
const AST = { pending: ['Εκκρεμεί', 'gold'], confirmed: ['Επιβεβαιωμένο', 'ok'], completed: ['Ολοκληρώθηκε', 'done'], no_show: ['Δεν ήρθε', 'bad'], cancelled: ['Ακυρώθηκε', 'off'] };
const dISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hm = (d) => { const x = new Date(d); return `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };
const apName = (a) => a.contacts?.name || a.customer_name || 'Πελάτης';
const cal = { date: dISO(new Date()), mode: 'day', who: '', services: [], appts: [], members: [] };
const apWho = (a) => cal.members.find((m) => m.id === a.member_id);
const CAL_PX = 1.4; // ύψος ενός λεπτού στο πρόγραμμα
const CAL_COLORS = ['#B7791F', '#2E6A48', '#1F5A8A', '#8C3B5E', '#5B3F8C', '#0F6E74', '#B05A2A', '#6B7A2A', '#A23B3B', '#4A5568'];
const CAL_DAYS = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'];
const HEX6 = /^#[0-9a-f]{6}$/i;
const toMin = (t) => Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5));
const mmOf = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const dayMin = (d) => { const x = new Date(d); return x.getHours() * 60 + x.getMinutes(); };
// Χρώμα υπηρεσίας: το δικό της, αλλιώς σταθερό από την παλέτα με τη σειρά της λίστας
const svcColor = (id) => { const k = cal.services.findIndex((x) => x.id === id); if (k < 0) return '#8A7A6A'; return HEX6.test(cal.services[k].color || '') ? cal.services[k].color : CAL_COLORS[k % CAL_COLORS.length]; };
// Όσοι δέχονται ραντεβού: ενεργά μέλη εκτός υποδοχής
const calDocs = () => cal.members.filter((m) => m.active && m.role !== 'receptionist');
// Ωράριο μιας ημέρας: undefined = δεν έχει οριστεί (όλες οι ώρες ελεύθερες), [] = δεν εργάζεται, αλλιώς διαστήματα σε λεπτά.
// Μέλος χωρίς δικό του ωράριο ακολουθεί της κλινικής.
function calAvail(m, d) {
  const h = (m && m.hours) || state.clinic.cal_hours; if (!h || typeof h !== 'object') return undefined;
  const v = h[(new Date(d).getDay() + 6) % 7 + 1];
  return (Array.isArray(v) ? v : []).filter((x) => Array.isArray(x) && x.length === 2).map((x) => [toMin(x[0]), toMin(x[1])]).filter(([a, b]) => b > a);
}
const inAvail = (av, a, b) => av === undefined || av.some(([x, y]) => x <= a && b <= y);
const availText = (av) => av === undefined ? '' : av.length ? av.map(([a, b]) => `${mmOf(a)}–${mmOf(b)}`).join(', ') : 'Δεν εργάζεται';
// Ραντεβού που πέφτουν το ένα πάνω στο άλλο μπαίνουν δίπλα δίπλα: επιστρέφει id → [θέση, πόσες θέσεις]
function calLanes(list) {
  const out = new Map(), end = (a) => Math.max(+new Date(a.end_at), +new Date(a.start_at) + 20 * 60000);
  let group = [], gEnd = 0;
  const flush = () => { const ends = []; for (const a of group) { let l = ends.findIndex((e) => e <= +new Date(a.start_at)); if (l < 0) l = ends.length; ends[l] = end(a); out.set(a.id, [l, 1]); } for (const a of group) out.get(a.id)[1] = ends.length; group = []; gEnd = 0; };
  for (const a of [...list].sort((x, y) => new Date(x.start_at) - new Date(y.start_at))) { if (group.length && +new Date(a.start_at) >= gEnd) flush(); group.push(a); gEnd = Math.max(gEnd, end(a)); }
  flush(); return out;
}
async function viewCalendar() {
  const c = state.clinic;
  skyHead('Ραντεβού', 'Το ημερολόγιο της κλινικής. Μόλις τελειώσει η επίσκεψη, κόβετε απόδειξη και ζητάτε κριτική από το ίδιο σημείο.');
  if (!c.addons?.calendar) return lockedAddon('calendar');
  const base = new Date(cal.date + 'T00:00'), from = new Date(base);
  if (cal.mode === 'week') from.setDate(base.getDate() - ((base.getDay() + 6) % 7));
  const to = new Date(from); to.setDate(from.getDate() + (cal.mode === 'week' ? 7 : 1));
  const [{ data: sv }, { data: ap, error }, { data: tm }] = await Promise.all([
    sb.from('services').select('*').eq('clinic_id', c.id).order('name'),
    sb.from('appointments').select('*, contacts(id,name,phone,opted_out)').eq('clinic_id', c.id).gte('start_at', from.toISOString()).lt('start_at', to.toISOString()).order('start_at'),
    sb.from('team_members').select('*').eq('clinic_id', c.id).order('name'),
  ]);
  if (state.tab !== 'calendar' || state.clinic.id !== c.id) return;
  if (error) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσαν τα ραντεβού: ${esc(error.message)}</p></section>`; return; }
  cal.services = sv || []; cal.appts = ap || []; cal.members = tm || [];
  const docs = calDocs(), isDoc = (id) => docs.some((m) => m.id === id);
  if (cal.who && cal.who !== 'none' && !isDoc(cal.who)) cal.who = '';
  const live = cal.appts.filter((a) => a.status !== 'cancelled'), gone = cal.appts.filter((a) => a.status === 'cancelled');
  const mine = (a) => !cal.who || (cal.who === 'none' ? !isDoc(a.member_id) : a.member_id === cal.who);
  const on = live.filter(mine), n = (st) => on.filter((a) => a.status === st).length;
  const money = on.filter((a) => a.status !== 'no_show').reduce((t, a) => t + (Number(a.price) || 0), 0);
  const last = new Date(to); last.setDate(to.getDate() - 1);
  const label = cal.mode === 'day' ? base.toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' }) : `${from.toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })} – ${last.toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}`;
  const per = cal.mode === 'day' ? 'της ημέρας' : 'της εβδομάδας';
  // Στήλες: ημέρα = μία ανά γιατρό, εβδομάδα = μία ανά ημέρα
  const today = dISO(new Date()), one = docs.find((m) => m.id === cal.who) || null;
  let cols;
  if (cal.mode === 'day') {
    const un = on.filter((a) => !isDoc(a.member_id));
    const ms = one ? [one] : cal.who === 'none' ? [] : docs;
    cols = ms.map((m) => { const list = on.filter((a) => a.member_id === m.id), av = calAvail(m, base); return { iso: cal.date, who: m.id, list, av, dots: false,
      head: `<div class="cal-head"><span class="ava" style="background:${esc(m.color)}">${esc(initials(m.name))}</span><div><b>${esc(m.name)}</b><small>${[list.length ? `${list.length} ραντεβού` : '', availText(av)].filter(Boolean).join(' · ') || (m.title ? esc(m.title) : 'Κανένα ραντεβού')}</small></div></div>` }; });
    if (!ms.length || (un.length && !one)) { const av = calAvail(null, base); cols.push({ iso: cal.date, who: '', list: un, av, dots: false,
      head: `<div class="cal-head"><span class="ava">${ic('calendar')}</span><div><b>${docs.length ? 'Χωρίς ανάθεση' : 'Ραντεβού'}</b><small>${[un.length ? `${un.length} ραντεβού` : '', availText(av)].filter(Boolean).join(' · ') || 'Κανένα ραντεβού'}</small></div></div>` }); }
  } else {
    cols = Array.from({ length: 7 }, (_, k) => { const d = new Date(from); d.setDate(from.getDate() + k); const iso = dISO(d), list = on.filter((a) => dISO(new Date(a.start_at)) === iso), av = calAvail(one, d);
      return { iso, who: one?.id || '', list, av, dots: !one && docs.length > 0,
        head: `<button class="cal-head day ${iso === today ? 'today' : ''}" data-day="${iso}"><div><b>${d.toLocaleDateString('el-GR', { weekday: 'short' })} ${d.getDate()}/${d.getMonth() + 1}</b><small>${av !== undefined && !av.length ? 'Κλειστά' : list.length ? `${list.length} ραντεβού` : '–'}</small></div></button>` }; });
  }
  const avs = cols.map((x) => x.av).filter((v) => v && v.length).flat();
  const h0 = Math.min(avs.length ? Math.floor(Math.min(...avs.map((v) => v[0])) / 60) : 8, ...on.map((a) => new Date(a.start_at).getHours()));
  const h1 = Math.max(avs.length ? Math.ceil(Math.max(...avs.map((v) => v[1])) / 60) : 21, ...on.map((a) => Math.ceil(dayMin(a.end_at) / 60) || 24));
  const used = [...new Set(on.map((a) => a.service_id).filter(Boolean))].map((id) => cal.services.find((x) => x.id === id)).filter(Boolean);
  $('view').innerHTML = `<div class="tiles">
    <div class="tile"><span class="lb">Ραντεβού</span><b class="v">${on.length}</b><span class="d">${per}</span></div>
    <div class="tile"><span class="lb">Αναμενόμενα έσοδα</span><b class="v">${eur(money)}</b><span class="d">από τις τιμές των ραντεβού</span></div>
    <div class="tile"><span class="lb">Ολοκληρώθηκαν</span><b class="v">${n('completed')}</b><span class="d">από ${on.length}</span></div>
    <div class="tile ${n('no_show') ? 'warn' : ''}"><span class="lb">Δεν ήρθαν</span><b class="v">${n('no_show')}</b><span class="d">${per}</span></div></div>
  <section class="panel">
    <div class="panel-head"><div class="row" style="flex:1;min-width:220px"><button class="ghost sm" id="clPrev" aria-label="Προηγούμενο">‹</button><button class="ghost sm" id="clToday">Σήμερα</button><button class="ghost sm" id="clNext" aria-label="Επόμενο">›</button><h2 style="flex:none;min-width:0">${label}</h2></div>
      <div class="row"><div class="seg" id="clMode"><button data-m="day" class="${cal.mode === 'day' ? 'on' : ''}">Ημέρα</button><button data-m="week" class="${cal.mode === 'week' ? 'on' : ''}">Εβδομάδα</button></div>
      <button class="ghost sm" id="clStaff">${ic('team')}Γιατροί &amp; ωράριο</button><button class="ghost sm" id="clSvc">${ic('settings')}Υπηρεσίες</button><button class="gold sm" id="clNew">${ic('plus')}Νέο ραντεβού</button></div></div>
    ${docs.length ? `<div class="cal-who" id="clWho"><button data-w="" class="${cal.who ? '' : 'on'}">Όλοι</button>${docs.map((m) => `<button data-w="${m.id}" class="${cal.who === m.id ? 'on' : ''}"><i style="background:${esc(m.color)}"></i>${esc(m.name)}</button>`).join('')}${live.some((a) => !isDoc(a.member_id)) || cal.who === 'none' ? `<button data-w="none" class="${cal.who === 'none' ? 'on' : ''}">Χωρίς ανάθεση</button>` : ''}</div>` : ''}
    <div id="clBody"><div class="cal-board" style="--cols:${cols.length};--cw:${cal.mode === 'week' ? 116 : 170}px"><span class="cal-corner"></span>${cols.map((x) => x.head).join('')}
      <div class="cal-hours">${Array.from({ length: h1 - h0 }, (_, k) => `<span>${String(h0 + k).padStart(2, '0')}:00</span>`).join('')}</div>${cols.map((x) => calCol(x, h0, h1)).join('')}</div>
      ${on.length ? '' : `<p class="hint" style="text-align:center;margin-top:12px">Κανένα ραντεβού ${cal.mode === 'day' ? 'αυτή τη μέρα' : 'αυτή την εβδομάδα'}. Πατήστε πάνω στην ώρα για να βάλετε ένα.</p>`}
      <div class="cal-legend">${used.map((x) => `<span><i style="background:${svcColor(x.id)}"></i>${esc(x.name)}</span>`).join('')}<span><i class="lg-pend"></i>Περιμένει επιβεβαίωση</span><span><i class="lg-done"></i>Ολοκληρώθηκε</span>${cols.some((x) => x.av !== undefined) ? '<span><i class="lg-off"></i>Εκτός ωραρίου</span>' : ''}</div>
      ${gone.filter(mine).length ? `<div class="cal-gone"><span>Ακυρωμένα</span>${gone.filter(mine).map((a) => `<button class="cal-chip off" data-ap="${a.id}"><b>${cal.mode === 'week' ? new Date(a.start_at).toLocaleDateString('el-GR', { weekday: 'short' }) + ' ' : ''}${hm(a.start_at)}</b> ${esc(apName(a))}</button>`).join('')}</div>` : ''}</div></section>`;
  const step = (k) => { const d = new Date(cal.date + 'T00:00'); d.setDate(d.getDate() + k * (cal.mode === 'week' ? 7 : 1)); cal.date = dISO(d); viewCalendar(); };
  $('clPrev').onclick = () => step(-1); $('clNext').onclick = () => step(1);
  $('clToday').onclick = () => { cal.date = dISO(new Date()); viewCalendar(); };
  $('clMode').onclick = (e) => { const b = e.target.closest('button'); if (b) { cal.mode = b.dataset.m; viewCalendar(); } };
  if ($('clWho')) $('clWho').onclick = (e) => { const b = e.target.closest('button'); if (b) { cal.who = b.dataset.w; viewCalendar(); } };
  $('clSvc').onclick = openServices; $('clStaff').onclick = openCalStaff; $('clNew').onclick = () => openApptForm(null, { date: cal.date, member: one?.id });
  $('clBody').onclick = (e) => {
    const a = e.target.closest('[data-ap]'); if (a) return openApptView(cal.appts.find((x) => x.id === a.dataset.ap));
    const h = e.target.closest('.cal-head[data-day]'); if (h) { cal.date = h.dataset.day; cal.mode = 'day'; return viewCalendar(); }
    const g = e.target.closest('.cal-grid'); if (!g) return;
    const min = Math.min(23 * 60 + 45, Math.max(0, Math.round((e.clientY - g.getBoundingClientRect().top) / CAL_PX / 15) * 15) + Number(g.dataset.h0) * 60);
    openApptForm(null, { date: g.dataset.day, time: mmOf(min), member: g.dataset.who || undefined });
  };
}
// Μία στήλη του προγράμματος: γκρι ζώνες εκτός ωραρίου, γραμμή «τώρα», ραντεβού δίπλα δίπλα όταν συμπίπτουν
function calCol(x, h0, h1) {
  const lo = h0 * 60, hi = h1 * 60, lanes = calLanes(x.list);
  let offs = '';
  if (x.av !== undefined) { let t = lo; for (const [a, b] of [...x.av].sort((p, q) => p[0] - q[0]).concat([[hi, hi]])) { const e = Math.min(Math.max(a, lo), hi); if (e > t) offs += `<i class="cal-off" style="top:${(t - lo) * CAL_PX}px;height:${(e - t) * CAL_PX}px"></i>`; t = Math.max(t, Math.min(b, hi)); } }
  const nowMin = x.iso === dISO(new Date()) ? dayMin(new Date()) - lo : -1;
  return `<div class="cal-grid" data-day="${x.iso}" data-who="${x.who}" data-h0="${h0}" style="height:${(hi - lo) * CAL_PX}px">${offs}${nowMin >= 0 && nowMin <= hi - lo ? `<i class="cal-now" style="top:${nowMin * CAL_PX}px"></i>` : ''}
    ${x.list.map((a) => { const top = (dayMin(a.start_at) - lo) * CAL_PX, dur = Math.max(26, (new Date(a.end_at) - new Date(a.start_at)) / 60000 * CAL_PX), [l, k] = lanes.get(a.id), w = apWho(a);
      return `<button class="cal-ap st-${a.status}${dur < 40 ? ' short' : ''}" data-ap="${a.id}" title="${esc(`${hm(a.start_at)}–${hm(a.end_at)} ${apName(a)}${a.title ? ' · ' + a.title : ''}${w ? ' · ' + w.name : ''}`)}" style="--c:${svcColor(a.service_id)};top:${top}px;height:${dur - 2}px;left:calc(${l / k * 100}% + 2px);width:calc(${100 / k}% - 5px)"><b>${x.dots && w ? `<i class="dot" style="background:${esc(w.color)}"></i>` : ''}${hm(a.start_at)} ${esc(apName(a))}</b><span>${esc(a.title || '')}${a.price != null ? ' · ' + eur(Number(a.price)) : ''}</span></button>`; }).join('')}</div>`;
}
// Ωράριο: επιλογή «όχι δικό» ή πίνακας 7 ημερών με έως δύο διαστήματα την ημέρα (πρωί και απόγευμα)
function hoursBlock(p, h, noneLabel, ownLabel) {
  const v = h && typeof h === 'object' ? h : null, def = { 1: [['09:00', '17:00']], 2: [['09:00', '17:00']], 3: [['09:00', '17:00']], 4: [['09:00', '17:00']], 5: [['09:00', '17:00']] }, src = v || def;
  return `<select id="${p}Mode"><option value="">${noneLabel}</option><option value="own" ${v ? 'selected' : ''}>${ownLabel}</option></select>
    <div class="hr-box" id="${p}Box" ${v ? '' : 'hidden'}>${CAL_DAYS.map((nm, k) => { const d = Array.isArray(src[k + 1]) ? src[k + 1] : [], a = d[0] || [], b = d[1] || [];
      return `<div class="hr-row" data-d="${k + 1}"><label class="switch"><input type="checkbox" class="hr-on" ${d.length ? 'checked' : ''}>${nm}</label><div class="hr-t"><input type="time" class="hr-a1" value="${esc(a[0] || '09:00')}" aria-label="${nm} από"><span>–</span><input type="time" class="hr-b1" value="${esc(a[1] || '17:00')}" aria-label="${nm} έως"><span class="hr-and">και</span><input type="time" class="hr-a2" value="${esc(b[0] || '')}" aria-label="${nm} απόγευμα από"><span>–</span><input type="time" class="hr-b2" value="${esc(b[1] || '')}" aria-label="${nm} απόγευμα έως"></div></div>`; }).join('')}
      <p class="hint">Το δεύτερο διάστημα είναι για σπαστό ωράριο (π.χ. 09:00–14:00 και 17:00–21:00). Αφήστε το κενό αν δεν χρειάζεται.</p></div>`;
}
function hoursWire(p) { $(p + 'Mode').onchange = () => { $(p + 'Box').hidden = !$(p + 'Mode').value; }; }
// Επιστρέφει { value } (null = όχι δικό ωράριο) ή { error }
function hoursRead(p) {
  if (!$(p + 'Mode').value) return { value: null };
  const out = {};
  for (const r of $(p + 'Box').querySelectorAll('.hr-row')) {
    if (!r.querySelector('.hr-on').checked) continue;
    const g = (k) => r.querySelector(k).value, nm = CAL_DAYS[r.dataset.d - 1], list = [];
    if (!g('.hr-a1') || !g('.hr-b1') || toMin(g('.hr-b1')) <= toMin(g('.hr-a1'))) return { error: `${nm}: η ώρα λήξης πρέπει να είναι μετά την έναρξη.` };
    list.push([g('.hr-a1'), g('.hr-b1')]);
    if (g('.hr-a2') || g('.hr-b2')) {
      if (!g('.hr-a2') || !g('.hr-b2') || toMin(g('.hr-b2')) <= toMin(g('.hr-a2')) || toMin(g('.hr-a2')) < toMin(g('.hr-b1'))) return { error: `${nm}: το δεύτερο διάστημα πρέπει να αρχίζει μετά το πρώτο και να έχει έναρξη και λήξη.` };
      list.push([g('.hr-a2'), g('.hr-b2')]);
    }
    out[r.dataset.d] = list;
  }
  return { value: out };
}
function openCalStaff() {
  const c = state.clinic, sum = (m) => { if (!m.hours) return 'Ωράριο κλινικής'; const d = CAL_DAYS.filter((_, k) => Array.isArray(m.hours[k + 1]) && m.hours[k + 1].length).map((x) => x.slice(0, 3)); return d.length ? 'Δικό του ωράριο: ' + d.join(', ') : 'Δεν εργάζεται καμία ημέρα'; };
  const list = [...cal.members].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'el'));
  sheetShell('Γιατροί &amp; ωράριο', 'Κάθε γιατρός έχει δική του στήλη στο ημερολόγιο. Οι ώρες εκτός ωραρίου φαίνονται γκρι, και στο νέο ραντεβού βλέπετε ποιος έχει ελεύθερη ώρα.',
    `<h3 class="sh-h">Γιατροί και προσωπικό</h3><div id="csList">${list.map((m) => `<div class="item tm-row ${m.active ? '' : 'off'}"><span class="ava" style="background:${esc(m.color)}">${esc(initials(m.name))}</span><div><div class="who">${esc(m.name)}${m.active ? '' : ' <span class="chip bad">Ανενεργό</span>'}${m.role === 'receptionist' ? ' <span class="chip">Υποδοχή · χωρίς στήλη</span>' : ''}</div><div class="meta">${[m.title, sum(m)].filter(Boolean).map(esc).join(' · ')}</div></div><div class="acts"><button class="ghost sm" data-edit="${m.id}">Αλλαγή</button></div></div>`).join('') || '<p class="hint">Κανένας ακόμα. Προσθέστε όσους δέχονται ραντεβού, για να έχει ο καθένας τη στήλη και το ωράριό του.</p>'}</div>
    <button class="ghost sm" id="csNew" style="margin-top:10px">${ic('plus')}Νέος γιατρός</button>
    <h3 class="sh-h">Ωράριο κλινικής</h3>${hoursBlock('ch', c.cal_hours, 'Χωρίς ωράριο: όλες οι ώρες είναι διαθέσιμες', 'Με ωράριο')}
    <button class="gold" id="chSave" style="width:100%;margin-top:18px;min-height:50px">Αποθήκευση ωραρίου</button>`);
  hoursWire('ch');
  const back = async () => { await viewCalendar(); if (state.tab === 'calendar') openCalStaff(); };
  $('csNew').onclick = () => openMember(null, cal.services, back, cal.members);
  $('csList').onclick = (e) => { const b = e.target.closest('[data-edit]'); if (b) openMember(cal.members.find((m) => m.id === b.dataset.edit), cal.services, back, cal.members); };
  $('chSave').onclick = async () => {
    const r = hoursRead('ch'); if (r.error) return toast(r.error, 'alert');
    $('chSave').disabled = true;
    const { error } = await sb.from('clinics').update({ cal_hours: r.value }).eq('id', c.id);
    if (error) { $('chSave').disabled = false; return toast(error.message, 'alert'); }
    c.cal_hours = r.value; $('sheet').close(); toast('Το ωράριο αποθηκεύτηκε.'); viewCalendar();
  };
}
// Νέο ραντεβού ή αλλαγή υπάρχοντος
function openApptForm(a, pre = {}) {
  const c = state.clinic; let picked = a?.contacts || pre.contact || null, armed = 0, fseq = 0, ft;
  const act = cal.services.filter((s) => s.active || s.id === a?.service_id);
  const st = a ? new Date(a.start_at) : null;
  const pool = cal.members.filter((m) => (m.active && m.role !== 'receptionist') || m.id === a?.member_id);
  const elig = () => { const sid = $('apSvc').value; return pool.filter((m) => !sid || !(m.service_ids || []).length || m.service_ids.includes(sid) || m.id === a?.member_id); };
  sheetShell(a ? 'Αλλαγή ραντεβού' : 'Νέο ραντεβού', '',
    `${a ? `<p class="soft"><b>${esc(apName(a))}</b></p>` : `<label for="apNm">Πελάτης</label><input id="apNm" autocomplete="off" placeholder="π.χ. Μαρία Παπαδοπούλου" value="${esc(pre.contact?.name || '')}"><div class="sug" id="apSug"></div>
    <label for="apPh">Κινητό (για νέο πελάτη)</label><input id="apPh" inputmode="tel" autocomplete="off" placeholder="69Χ ΧΧΧ ΧΧΧΧ" value="${esc(prettyPhone(pre.contact?.phone || ''))}">`}
    <label for="apSvc">Υπηρεσία</label><select id="apSvc"><option value="">Χωρίς υπηρεσία</option>${act.map((s) => `<option value="${s.id}" ${s.id === a?.service_id ? 'selected' : ''}>${esc(s.name)} · ${s.duration_min}′${s.price != null ? ' · ' + eur(Number(s.price)) : ''}</option>`).join('')}</select>
    <div class="grid2"><div><label for="apDate">Ημέρα</label><input id="apDate" type="date" value="${st ? dISO(st) : pre.date || cal.date}"></div>
    <div><label for="apTime">Ώρα</label><input id="apTime" type="time" step="300" value="${st ? hm(st) : pre.time || '10:00'}"></div>
    <div><label for="apDur">Διάρκεια (λεπτά)</label><input id="apDur" type="number" inputmode="numeric" min="5" max="480" step="5" value="${a ? Math.round((new Date(a.end_at) - st) / 60000) : 30}"></div>
    <div><label for="apPrice">Τιμή (€)</label><input id="apPrice" inputmode="decimal" value="${a?.price ?? ''}"></div></div>
    ${pool.length ? `<label for="apWho">Με ποιον</label><select id="apWho"></select><div class="free-list" id="apFree" aria-live="polite"></div>` : ''}
    <label for="apNotes">Σημειώσεις</label><input id="apNotes" value="${esc(a?.notes || '')}">
    <button class="gold" id="apGo" style="width:100%;margin-top:18px;min-height:50px">Αποθήκευση</button>`);
  const win = () => { const start = new Date(`${$('apDate').value}T${$('apTime').value}`), dur = Math.min(480, Math.max(5, parseInt($('apDur').value, 10) || 30)); return isNaN(start) ? null : { start, end: new Date(start.getTime() + dur * 60000) }; };
  const overlaps = async (w) => { let q = sb.from('appointments').select('id,member_id').eq('clinic_id', c.id).lt('start_at', w.end.toISOString()).gt('end_at', w.start.toISOString()).in('status', ['pending', 'confirmed', 'completed']); if (a) q = q.neq('id', a.id); const { data } = await q.limit(200); return data || []; };
  const offHours = (m, w) => !inAvail(calAvail(m, w.start), dayMin(w.start), dayMin(w.start) + (w.end - w.start) / 60000);
  const fillWho = (keep) => { if (!$('apWho')) return; const l = elig(), cur = keep ?? $('apWho').value; $('apWho').innerHTML = `<option value="">Χωρίς ανάθεση</option>` + l.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join(''); $('apWho').value = l.some((m) => m.id === cur) ? cur : ''; };
  // Ποιος έχει ελεύθερη την ώρα που γράφτηκε: ξαναϋπολογίζεται σε κάθε αλλαγή ημέρας, ώρας, διάρκειας ή υπηρεσίας
  const freeNow = async () => {
    if (!$('apFree')) return; const w = win(); if (!w) { $('apFree').innerHTML = ''; return; }
    const k = ++fseq, ov = await overlaps(w); if (k !== fseq || !$('apFree')) return;
    const lab = { free: 'ελεύθερη ώρα', busy: 'έχει ραντεβού', off: 'εκτός ωραρίου' };
    $('apFree').innerHTML = elig().map((m) => { const s = ov.some((x) => x.member_id === m.id) ? 'busy' : offHours(m, w) ? 'off' : 'free'; return `<button type="button" class="free-chip ${s}${$('apWho').value === m.id ? ' on' : ''}" data-m="${m.id}"><i style="background:${esc(m.color)}"></i>${esc(m.name)}<small>${lab[s]}</small></button>`; }).join('');
  };
  const later = () => { clearTimeout(ft); ft = setTimeout(freeNow, 250); };
  fillWho(a?.member_id || pre.member || ''); freeNow();
  if ($('apWho')) { $('apWho').onchange = freeNow; $('apFree').onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; $('apWho').value = $('apWho').value === b.dataset.m ? '' : b.dataset.m; freeNow(); }; }
  for (const id of ['apDate', 'apTime', 'apDur']) $(id).oninput = later;
  $('apSvc').onchange = () => { const s = cal.services.find((x) => x.id === $('apSvc').value); if (s) { $('apDur').value = s.duration_min; if (s.price != null) $('apPrice').value = s.price; } fillWho(); freeNow(); };
  if (!a) {
    let t;
    $('apNm').oninput = () => {
      picked = null; clearTimeout(t); const q = $('apNm').value.trim();
      if (q.length < 2) { $('apSug').innerHTML = ''; return; }
      t = setTimeout(async () => {
        const { data } = await sb.from('contacts').select('id,name,phone,opted_out').eq('clinic_id', c.id).ilike('name', `%${q}%`).limit(5);
        $('apSug').innerHTML = (data || []).map((k) => `<button data-id="${k.id}"><b>${esc(k.name)}</b>&nbsp;· ${esc(prettyPhone(k.phone))}</button>`).join('');
        $('apSug').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; picked = data.find((k) => k.id === b.dataset.id); $('apNm').value = picked.name; $('apPh').value = prettyPhone(picked.phone); $('apSug').innerHTML = ''; };
      }, 200);
    };
  }
  $('apGo').onclick = async () => {
    const w = win(); if (!w) return toast('Διαλέξτε ημέρα και ώρα.', 'alert');
    const { start, end } = w, svc = cal.services.find((x) => x.id === $('apSvc').value);
    const priceRaw = String($('apPrice').value).replace(',', '.').trim(), price = priceRaw === '' ? null : Math.max(0, Number(priceRaw) || 0);
    const name = a ? '' : $('apNm').value.trim(), phone = a ? '' : normPhone($('apPh').value);
    if (!a && !picked && !name) { toast('Γράψτε το όνομα του πελάτη.', 'alert'); $('apNm').focus(); return; }
    if (!a && !picked && $('apPh').value.trim() && !isMobile(phone)) { toast('Το κινητό δεν φαίνεται σωστό.', 'alert'); $('apPh').focus(); return; }
    const b = $('apGo'); b.disabled = true;
    try {
      // Δύο ραντεβού την ίδια ώρα επιτρέπονται όταν είναι σε διαφορετικό γιατρό. Προειδοποίηση μόνο για τον ίδιο γιατρό ή εκτός ωραρίου.
      const ov = await overlaps(w), who = pool.find((m) => m.id === ($('apWho')?.value || '')), warn = [];
      if (who) { if (ov.some((x) => x.member_id === who.id)) warn.push(`${who.name}: υπάρχει ήδη ραντεβού εκείνη την ώρα`); if (offHours(who, w)) warn.push(`${who.name}: η ώρα είναι εκτός ωραρίου`); }
      else { if (ov.length && (!pool.length || ov.some((x) => !x.member_id))) warn.push(pool.length ? 'Υπάρχει ήδη ραντεβού χωρίς ανάθεση εκείνη την ώρα' : 'Υπάρχει ήδη ραντεβού εκείνη την ώρα'); if (offHours(null, w)) warn.push('Η ώρα είναι εκτός ωραρίου της κλινικής'); }
      if (warn.length && Date.now() - armed > 8000) { armed = Date.now(); b.disabled = false; return toast(warn.join('. ') + '. Πατήστε ξανά «Αποθήκευση» για να μπει έτσι κι αλλιώς.', 'alert'); }
      const row = { service_id: svc?.id || null, title: svc?.name || a?.title || '', start_at: start.toISOString(), end_at: end.toISOString(), price, notes: $('apNotes').value.trim(), ...($('apWho') ? { member_id: $('apWho').value || null } : {}) };
      if (a) { const { error } = await sb.from('appointments').update(row).eq('id', a.id); if (error) throw error; }
      else {
        let contact = picked;
        if (!contact && isMobile(phone)) {
          const { data: ex } = await sb.from('contacts').select('id,name,phone').eq('clinic_id', c.id).eq('phone', phone).maybeSingle();
          if (ex) contact = ex; else { const { data, error } = await sb.from('contacts').insert({ clinic_id: c.id, name, phone, source: 'calendar' }).select().single(); if (error) throw error; contact = data; }
        }
        const { data: made, error } = await sb.from('appointments').insert({ ...row, clinic_id: c.id, contact_id: contact?.id || null, customer_name: contact?.name || name }).select('id,start_at').single();
        if (error) throw error;
        if (pre.onSaved) await pre.onSaved(made);
      }
      cal.date = dISO(start); $('sheet').close(); toast(a ? 'Το ραντεβού άλλαξε.' : 'Το ραντεβού μπήκε.'); render();
    } catch (e) { b.disabled = false; toast(e.message || 'Δεν αποθηκεύτηκε.', 'alert'); }
  };
}
function openApptView(a) {
  if (!a) return;
  const c = state.clinic, k = a.contacts, s = a.status, open = s === 'pending' || s === 'confirmed';
  sheetShell(esc(apName(a)), `${new Date(a.start_at).toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' })} · ${hm(a.start_at)}–${hm(a.end_at)}`,
    `<div class="rcard" style="background:var(--t-wash, #FBF6EE)"><div><b>${esc(a.title || 'Ραντεβού')}</b><p><span class="chip ${AST[s][1] === 'ok' || AST[s][1] === 'bad' || AST[s][1] === 'gold' ? AST[s][1] : ''}">${AST[s][0]}</span>${apWho(a) ? `<span class="chip">${ic('team')}${esc(apWho(a).name)}</span>` : ''}${k?.phone ? `<a href="tel:${esc(k.phone)}">${esc(prettyPhone(k.phone))}</a>` : ''}</p>${a.notes ? `<p>${esc(a.notes)}</p>` : ''}</div>${a.price != null ? `<b style="font-size:20px">${eur(Number(a.price))}</b>` : ''}</div>
    <div class="ap-acts">
      ${s === 'pending' ? `<button class="ghost" data-s="confirmed">${ic('check')}Επιβεβαίωση</button>` : ''}
      ${open ? `<button class="gold" data-s="completed">${ic('check')}Ολοκληρώθηκε</button><button class="ghost" data-s="no_show">Δεν ήρθε</button><button class="ghost" id="avEdit">Αλλαγή ώρας</button><button class="ghost" data-s="cancelled">Ακύρωση</button>` : ''}
      ${s === 'completed' ? `${a.receipt_id ? '<span class="chip ok">Κόπηκε απόδειξη</span>' : `<button class="gold" id="avRc">${ic('receipt')}Απόδειξη</button>`}${k?.phone ? `<button class="ghost" id="avRev">${ic('reviews')}Ζήτα κριτική</button>` : ''}` : ''}
      ${s === 'cancelled' || s === 'no_show' || s === 'completed' ? `<button class="ghost" data-s="confirmed">Επαναφορά σε «Επιβεβαιωμένο»</button>` : ''}
      ${c.addons?.records && k?.id ? `<button class="ghost" id="avPt">${ic('folder')}Καρτέλα</button>` : ''}</div>`);
  $('sheet').querySelector('.ap-acts').onclick = async (e) => {
    const b = e.target.closest('button[data-s]'); if (!b) return;
    b.disabled = true;
    const { error } = await sb.from('appointments').update({ status: b.dataset.s }).eq('id', a.id);
    if (error) { b.disabled = false; return toast(error.message, 'alert'); }
    if (b.dataset.s === 'completed' && k?.id) await sb.from('contacts').update({ last_visit: dISO(new Date(a.start_at)) }).eq('id', k.id);
    a.status = b.dataset.s; viewCalendar();
    if (a.status === 'completed') return openApptView(a); // επόμενο βήμα: απόδειξη και κριτική
    $('sheet').close(); toast(AST[a.status][0] + '.');
  };
  if ($('avEdit')) $('avEdit').onclick = () => openApptForm(a);
  if ($('avPt')) $('avPt').onclick = () => { $('sheet').close(); openPatient(k.id); };
  if ($('avRev')) $('avRev').onclick = () => openComposer({ name: k.name, phone: k.phone });
  if ($('avRc')) $('avRc').onclick = async () => {
    if (!c.addons?.receipts) return toast('Οι αποδείξεις είναι πρόσθετη λειτουργία. Δείτε τα «Πρόσθετα».', 'alert');
    const { data: cfg } = await sb.from('clinic_mydata').select('*').eq('clinic_id', c.id).maybeSingle();
    if (!cfg?.key_last4) { $('sheet').close(); state.tab = 'receipts'; return render(); }
    openReceipt(cfg, { contact: k?.id ? k : null, name: apName(a), amount: a.price, description: a.title, onDone: (r) => sb.from('appointments').update({ receipt_id: r.id }).eq('id', a.id) });
  };
}
function openServices() {
  const c = state.clinic;
  const row = (s, k = 0) => `<div class="svc-row" data-id="${s.id || ''}"><input class="sv-n" placeholder="Όνομα υπηρεσίας" value="${esc(s.name || '')}"><input class="sv-d" type="number" inputmode="numeric" min="5" max="480" step="5" value="${s.duration_min || 30}" aria-label="Διάρκεια σε λεπτά"><input class="sv-p" inputmode="decimal" placeholder="€" value="${s.price ?? ''}" aria-label="Τιμή"><input class="sv-c" type="color" value="${HEX6.test(s.color || '') ? s.color : (s.id ? svcColor(s.id) : CAL_COLORS[(cal.services.length + k) % CAL_COLORS.length])}" aria-label="Χρώμα στο ημερολόγιο"><label class="switch" title="Ενεργή"><input type="checkbox" class="sv-a" ${s.active === false ? '' : 'checked'}></label></div>`;
  sheetShell('Υπηρεσίες', 'Όνομα, διάρκεια σε λεπτά, τιμή και χρώμα στο ημερολόγιο. Όποια κλείσετε με τον διακόπτη δεν εμφανίζεται στα νέα ραντεβού.',
    `<div class="svc-row head"><span>Υπηρεσία</span><span>Λεπτά</span><span>Τιμή €</span><span>Χρώμα</span><span></span></div><div id="svList">${cal.services.map((x) => row(x)).join('')}${row({})}</div>
    <button class="ghost sm" id="svAdd" style="margin-top:10px">${ic('plus')}Άλλη μία</button>
    <button class="gold" id="svSave" style="width:100%;margin-top:18px;min-height:50px">Αποθήκευση</button>`);
  $('svAdd').onclick = () => $('svList').insertAdjacentHTML('beforeend', row({}, $('svList').children.length - cal.services.length));
  $('svSave').onclick = async () => {
    $('svSave').disabled = true;
    try {
      for (const r of $('svList').querySelectorAll('.svc-row')) {
        const name = r.querySelector('.sv-n').value.trim(); if (!name) continue;
        const p = String(r.querySelector('.sv-p').value).replace(',', '.').trim();
        const v = { name: name.slice(0, 120), duration_min: Math.min(480, Math.max(5, parseInt(r.querySelector('.sv-d').value, 10) || 30)), price: p === '' ? null : Math.max(0, Number(p) || 0), color: r.querySelector('.sv-c').value, active: r.querySelector('.sv-a').checked };
        const { error } = r.dataset.id ? await sb.from('services').update(v).eq('id', r.dataset.id) : await sb.from('services').insert({ ...v, clinic_id: c.id });
        if (error) throw error;
      }
      $('sheet').close(); toast('Οι υπηρεσίες αποθηκεύτηκαν.'); viewCalendar();
    } catch (e) { $('svSave').disabled = false; toast(e.message, 'alert'); }
  };
}

// ---------- Καρτέλα ασθενή (πρόσθετο· μεταφορά από το ClinicBrain Medical OS) ----------
const CONSENTS = { data_processing: 'Επεξεργασία δεδομένων υγείας (GDPR)', marketing: 'Ενημερωτικά μηνύματα', recording: 'Φωτογραφίες και ηχογράφηση', telehealth: 'Τηλεϊατρική' };
const CONSENT_CH = { in_person: 'Στον χώρο σας', online_form: 'Online φόρμα', phone: 'Τηλέφωνο', email: 'Email' };
const SOAP = [['subjective', 'Υποκειμενικά', 'Τι αναφέρει ο ασθενής'], ['objective', 'Αντικειμενικά', 'Ευρήματα εξέτασης'], ['assessment', 'Εκτίμηση', 'Διάγνωση ή εκτίμηση'], ['plan', 'Πλάνο', 'Θεραπεία και επόμενα βήματα']];
const pt = { tab: 'timeline' };
const dLong = (d) => new Date(d).toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric' });
function openPatient(id) { state.patient = id; state.tab = 'contacts'; pt.tab = 'timeline'; render(); scrollTo(0, 0); }
async function viewPatient(id) {
  const c = state.clinic;
  skyHead('Καρτέλα ασθενή', '');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const none = Promise.resolve({ data: [] });
  const [{ data: k }, { data: notes, error }, { data: cons }, { data: appts }, { data: recs }, { data: msgs }, { data: subs }] = await Promise.all([
    sb.from('contacts').select('*').eq('id', id).eq('clinic_id', c.id).maybeSingle(),
    sb.from('clinical_notes').select('*').eq('contact_id', id).order('created_at', { ascending: false }),
    sb.from('consents').select('*').eq('contact_id', id).order('created_at', { ascending: false }),
    c.addons?.calendar ? sb.from('appointments').select('id,title,start_at,status,price').eq('contact_id', id).order('start_at', { ascending: false }).limit(200) : none,
    c.addons?.receipts && c.addons?.receipts_plus ? sb.from('receipts').select('id,number,issued_at,gross,status,description').eq('contact_id', id).order('issued_at', { ascending: false }).limit(200) : none,
    sb.from('messages').select('id,kind,created_at,rating,comment').eq('contact_id', id).order('created_at', { ascending: false }).limit(100),
    c.addons?.forms ? sb.from('form_submissions').select('*').eq('contact_id', id).order('created_at', { ascending: false }).limit(200) : none,
  ]);
  if (state.patient !== id || state.tab !== 'contacts') return;
  if (!k) { state.patient = null; return render(); }
  if (error) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσε η καρτέλα: ${esc(error.message)}</p></section>`; return; }
  const N = notes || [], C = cons || [], A = appts || [], R = recs || [], M = msgs || [], F = subs || [];
  const age = k.birthday ? Math.floor((Date.now() - new Date(k.birthday)) / 31557600000) : null;
  skyHead(esc(k.name || 'Πελάτης'), `${esc(prettyPhone(k.phone))}${age != null ? ` · ${age} ετών` : ''}${k.amka ? ` · ΑΜΚΑ ${esc(k.amka)}` : ''}`);
  const visits = A.filter((a) => a.status === 'completed'), paid = R.filter((r) => r.status === 'issued').reduce((t, r) => t + Number(r.gross), 0), rated = M.find((m) => m.rating);
  const main = N.filter((n) => n.kind !== 'addendum'), addOf = (nid) => N.filter((n) => n.parent_note_id === nid).reverse();
  const consentNow = (kind) => C.find((x) => x.kind === kind);
  const tl = [
    ...A.map((a) => ({ t: a.start_at, i: 'calendar', title: `Ραντεβού: ${a.title || 'χωρίς υπηρεσία'}`, meta: AST[a.status][0] + (a.price != null ? ' · ' + eur(Number(a.price)) : '') })),
    ...main.map((n) => ({ t: n.created_at, i: 'folder', title: n.kind === 'soap' ? 'Σημείωση επίσκεψης (SOAP)' : 'Σημείωση', meta: n.status === 'signed' ? 'Υπογεγραμμένη' : 'Προσχέδιο', note: n.id })),
    ...R.map((r) => ({ t: r.issued_at, i: 'receipt', title: `Απόδειξη ${r.number}`, meta: eur(Number(r.gross)) + (r.status === 'void' ? ' · ακυρωμένη' : ''), rc: r.id })),
    ...M.map((m) => ({ t: m.created_at, i: m.kind === 'review' ? 'reviews' : 'sms', title: m.kind === 'review' ? (m.rating ? `Κριτική: ${m.rating}★` : 'Αίτημα κριτικής') : 'Μήνυμα επαναφοράς', meta: m.comment || '' })),
    ...F.map((s) => ({ t: s.created_at, i: 'form', title: `Φόρμα: ${s.template_name || ''}`, meta: fmSum(s.schema, s.body), sub: s.id })),
    ...C.map((x) => ({ t: x.revoked_at || x.granted_at, i: 'check', title: `${x.revoked_at ? 'Ανάκληση' : 'Συγκατάθεση'}: ${CONSENTS[x.kind]}`, meta: CONSENT_CH[x.channel] })),
  ].sort((a, b) => (a.t < b.t ? 1 : -1));
  const noteRow = (n) => `<button class="note-row" data-note="${n.id}"><span><b>${n.kind === 'soap' ? 'SOAP' : 'Σημείωση'} · ${dLong(n.created_at)}</b><small>${esc((n.assessment || n.body || n.subjective || '').slice(0, 110))}</small></span><span class="chip ${n.status === 'signed' ? 'ok' : 'gold'}">${n.status === 'signed' ? 'Υπογεγραμμένη' : 'Προσχέδιο'}</span>${addOf(n.id).length ? `<span class="chip">+${addOf(n.id).length}</span>` : ''}</button>`;
  const body = () => pt.tab === 'timeline' ? (tl.length ? `<div class="tl">${tl.map((x) => `<div class="tl-it" ${x.note ? `data-note="${x.note}" style="cursor:pointer"` : x.rc ? `data-rc="${x.rc}" style="cursor:pointer"` : x.sub ? `data-sub="${x.sub}" style="cursor:pointer"` : ''}><span class="tl-dot">${ic(x.i)}</span><div><b>${esc(x.title)}</b><small>${dLong(x.t)}${x.meta ? ' · ' + esc(x.meta) : ''}</small></div></div>`).join('')}</div>` : `<div class="empty">${ic('folder')}<b>Κενό ιστορικό.</b><p>Ραντεβού, σημειώσεις, αποδείξεις και κριτικές του πελάτη θα εμφανίζονται εδώ.</p></div>`)
    : pt.tab === 'notes' ? `<div class="row" style="margin-bottom:12px"><button class="gold sm" id="ptNew">${ic('plus')}Νέα σημείωση</button></div>${main.length ? main.map(noteRow).join('') : `<div class="empty">${ic('folder')}<b>Καμία σημείωση ακόμα.</b><p>Γράψτε τη σημείωση της επίσκεψης και υπογράψτε τη. Μετά την υπογραφή δεν αλλάζει· διορθώσεις μπαίνουν ως συμπλήρωμα.</p></div>`}`
    : pt.tab === 'forms' ? `<div class="row" style="margin-bottom:12px"><button class="gold sm" id="ptForm">${ic('plus')}Συμπλήρωση φόρμας</button></div>${F.length ? F.map((s) => subRow(s, false)).join('') : `<div class="empty">${ic('form')}<b>Καμία φόρμα ακόμα.</b><p>Ιστορικό, φύλλο επίσκεψης ή επανέλεγχος για αυτόν τον πελάτη.</p></div>`}`
    : Object.entries(CONSENTS).map(([kind, label]) => { const x = consentNow(kind), on = x && x.granted && !x.revoked_at; return `<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><div><div class="who">${label} ${on ? '<span class="chip ok">Δόθηκε</span>' : x?.revoked_at ? '<span class="chip bad">Ανακλήθηκε</span>' : '<span class="chip">Δεν έχει δοθεί</span>'}</div>
      <div class="meta">${x ? `${dLong(x.revoked_at || x.granted_at)} · ${CONSENT_CH[x.channel]}${x.evidence ? ' · ' + esc(x.evidence) : ''}` : 'Καταγράψτε πότε και πώς δόθηκε.'}</div></div>
      <div class="acts">${on ? `<button class="ghost sm" data-revoke="${x.id}">Ανάκληση</button>` : `<button class="ghost sm" data-grant="${kind}">Καταγραφή</button>`}</div></div>`; }).join('');
  $('view').innerHTML = `<div class="row"><button class="ghost sm" id="ptBack">‹ Όλοι οι πελάτες</button>${isMobile(k.phone) && !k.opted_out ? `<button class="ghost sm" id="ptRev">${ic('reviews')}Ζήτα κριτική</button>` : ''}${c.addons?.calendar ? `<button class="ghost sm" id="ptAppt">${ic('calendar')}Νέο ραντεβού</button>` : ''}${c.addons?.tasks ? `<button class="ghost sm" id="ptTask">${ic('tasks')}Νέα εργασία</button>` : ''}${c.addons?.prescriptions ? `<button class="ghost sm" id="ptRx">${ic('rx')}Συνταγές</button>` : ''}</div>
  ${k.alerts ? `<div class="pt-alert">${ic('alert')}<b>Προσοχή:</b> ${esc(k.alerts)}</div>` : ''}
  <div class="tiles">
    <div class="tile"><span class="lb">Επισκέψεις</span><b class="v">${visits.length}</b><span class="d">${k.last_visit ? 'τελευταία ' + dm(k.last_visit) : 'καμία καταγεγραμμένη'}</span></div>
    <div class="tile"><span class="lb">Σημειώσεις</span><b class="v">${main.length}</b><span class="d">${main.filter((n) => n.status === 'draft').length} προσχέδια</span></div>
    <div class="tile"><span class="lb">Αποδείξεις</span><b class="v">${eur(paid)}</b><span class="d">${R.length} παραστατικά</span></div>
    <div class="tile"><span class="lb">Κριτική</span><b class="v">${rated ? rated.rating + '★' : '–'}</b><span class="d">${rated ? dm(rated.created_at) : 'δεν έχει βαθμολογήσει'}</span></div></div>
  <div class="split pt-split">
    <section class="panel"><div class="panel-head"><h2>Στοιχεία</h2></div>
      <label for="ptName">Όνομα</label><input id="ptName" value="${esc(k.name || '')}">
      <div class="grid2"><div><label for="ptBd">Ημερομηνία γέννησης</label><input id="ptBd" type="date" value="${k.birthday || ''}"></div><div><label for="ptAmka">ΑΜΚΑ</label><input id="ptAmka" inputmode="numeric" maxlength="11" value="${esc(k.amka || '')}"></div></div>
      <label for="ptEmail">Email</label><input id="ptEmail" type="email" value="${esc(k.email || '')}">
      <label for="ptAl">Αλλεργίες και προσοχή</label><input id="ptAl" value="${esc(k.alerts || '')}" placeholder="π.χ. αλλεργία στην πενικιλίνη">
      <label for="ptTags">Ετικέτες (με κόμμα)</label><input id="ptTags" value="${esc((k.tags || []).join(', '))}" placeholder="π.χ. εγκυμοσύνη, VIP">
      <label for="ptNotes">Γενικές σημειώσεις</label><textarea id="ptNotes">${esc(k.notes || '')}</textarea>
      <button class="gold" id="ptSave" style="margin-top:14px">Αποθήκευση</button></section>
    <section class="panel"><div class="panel-head"><div class="seg" id="ptSeg">${[['timeline', 'Χρονολόγιο'], ['notes', `Σημειώσεις ${main.length || ''}`], ...(c.addons?.forms ? [['forms', `Φόρμες ${F.length || ''}`]] : []), ['consents', 'Συγκαταθέσεις']].map(([t, l]) => `<button data-t="${t}" class="${pt.tab === t ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div id="ptBody">${body()}</div></section></div>`;
  $('ptBack').onclick = () => { state.patient = null; render(); };
  if ($('ptRev')) $('ptRev').onclick = () => openComposer({ name: k.name, phone: k.phone });
  if ($('ptAppt')) $('ptAppt').onclick = async () => { if (!cal.services.length) { const { data } = await sb.from('services').select('*').eq('clinic_id', c.id).order('name'); cal.services = data || []; } openApptForm(null, { contact: k }); };
  if ($('ptTask')) $('ptTask').onclick = () => openTask(null, { contact: k });
  if ($('ptRx')) $('ptRx').onclick = () => openPatientRx(k);
  $('ptSeg').onclick = (e) => { const b = e.target.closest('button'); if (b) { pt.tab = b.dataset.t; viewPatient(id); } };
  $('ptSave').onclick = async () => {
    const upd = { name: $('ptName').value.trim(), birthday: $('ptBd').value || null, amka: $('ptAmka').value.replace(/\D/g, '').slice(0, 11), email: $('ptEmail').value.trim(), alerts: $('ptAl').value.trim(), tags: $('ptTags').value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12), notes: $('ptNotes').value.trim() };
    if (upd.email && !EMAIL_RE.test(upd.email)) return toast('Το email δεν φαίνεται σωστό.', 'alert');
    const { error: e } = await sb.from('contacts').update(upd).eq('id', id);
    if (e) return toast(e.message, 'alert');
    toast('Αποθηκεύτηκε.'); viewPatient(id);
  };
  $('ptBody').onclick = async (e) => {
    const n = e.target.closest('[data-note]'); if (n) return openNote(k, N.find((x) => x.id === n.dataset.note), addOf(n.dataset.note));
    const rc = e.target.closest('[data-rc]'); if (rc) { const { data: full } = await sb.from('receipts').select('*').eq('id', rc.dataset.rc).maybeSingle(); return openReceiptView(full); }
    if (e.target.closest('#ptNew')) return openNote(k, null, []);
    const fs = e.target.closest('[data-sub]'); if (fs) return openFormFill({ sub: F.find((x) => x.id === fs.dataset.sub), contact: k, after: () => viewPatient(id) });
    if (e.target.closest('#ptForm')) return openFormFill({ contact: k, after: () => { pt.tab = 'forms'; viewPatient(id); } });
    const g = e.target.closest('[data-grant]'); if (g) return openConsent(k, g.dataset.grant);
    const r = e.target.closest('[data-revoke]'); if (!r) return;
    if (r.dataset.armed !== '1') { r.dataset.armed = '1'; r.textContent = 'Πατήστε ξανά'; return; }
    const { error: er } = await sb.from('consents').update({ revoked_at: new Date().toISOString() }).eq('id', r.dataset.revoke);
    if (er) return toast(er.message, 'alert');
    toast('Η συγκατάθεση ανακλήθηκε.'); viewPatient(id);
  };
}
function openNote(k, n, addenda) {
  const c = state.clinic, signed = n?.status === 'signed', kind0 = n?.kind || 'soap';
  const who = (x) => `${esc(x.author_name || 'Χρήστης')} · ${new Date(x.signed_at || x.created_at).toLocaleString('el-GR', { dateStyle: 'medium', timeStyle: 'short' })}`;
  if (signed) {
    sheetShell(`${n.kind === 'soap' ? 'Σημείωση SOAP' : 'Σημείωση'} · ${dLong(n.created_at)}`, `Υπογεγραμμένη: ${who(n)}. Δεν αλλάζει· διορθώσεις μπαίνουν ως συμπλήρωμα.`,
      `<div class="note-read">${n.kind === 'soap' ? SOAP.filter(([f]) => n[f]).map(([f, l]) => `<h4>${l}</h4><p>${esc(n[f])}</p>`).join('') : `<p>${esc(n.body)}</p>`}</div>
      ${addenda.map((a) => `<div class="note-add"><small>Συμπλήρωμα · ${who(a)}</small><p>${esc(a.body)}</p></div>`).join('')}
      <label for="ntAdd">Συμπλήρωμα</label><textarea id="ntAdd" placeholder="Τι προστίθεται ή διορθώνεται"></textarea>
      <button class="gold" id="ntAddGo" style="margin-top:12px">Προσθήκη συμπληρώματος</button>`);
    $('ntAddGo').onclick = async () => {
      const body = $('ntAdd').value.trim(); if (!body) return toast('Γράψτε το συμπλήρωμα.', 'alert');
      const { error } = await sb.from('clinical_notes').insert({ clinic_id: c.id, contact_id: k.id, kind: 'addendum', parent_note_id: n.id, body, status: 'signed', author_name: state.user.email });
      if (error) return toast(error.message, 'alert');
      $('sheet').close(); toast('Το συμπλήρωμα προστέθηκε.'); viewPatient(k.id);
    };
    return;
  }
  sheetShell(n ? 'Προσχέδιο σημείωσης' : 'Νέα σημείωση', esc(k.name || ''),
    `<div class="seg" id="ntKind" style="margin-top:12px"><button data-k="soap" class="${kind0 === 'soap' ? 'on' : ''}">SOAP</button><button data-k="free" class="${kind0 === 'free' ? 'on' : ''}">Ελεύθερο κείμενο</button></div>
    <div id="ntSoap" class="${kind0 === 'soap' ? '' : 'hide'}">${SOAP.map(([f, l, ph]) => `<label for="nt_${f}">${l}</label><textarea id="nt_${f}" placeholder="${ph}">${esc(n?.[f] || '')}</textarea>`).join('')}</div>
    <div id="ntFree" class="${kind0 === 'free' ? '' : 'hide'}"><label for="nt_body">Σημείωση</label><textarea id="nt_body" style="min-height:200px">${esc(n?.body || '')}</textarea></div>
    <div class="row" style="margin-top:16px"><button class="ghost" id="ntSave">Αποθήκευση προσχεδίου</button><button class="gold" id="ntSign">${ic('check')}Υπογραφή</button>${n ? '<button class="ghost" id="ntDel">Διαγραφή</button>' : ''}</div>
    <p class="hint">Μετά την υπογραφή η σημείωση κλειδώνει.</p>`);
  let kind = kind0;
  $('ntKind').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; kind = b.dataset.k; $('ntKind').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); $('ntSoap').classList.toggle('hide', kind !== 'soap'); $('ntFree').classList.toggle('hide', kind !== 'free'); };
  const save = async (status) => {
    const row = { kind, status, author_name: state.user.email, body: kind === 'free' ? $('nt_body').value.trim() : '' };
    for (const [f] of SOAP) row[f] = kind === 'soap' ? $('nt_' + f).value.trim() : '';
    if (!row.body && !SOAP.some(([f]) => row[f])) return toast('Η σημείωση είναι κενή.', 'alert');
    const { error } = n ? await sb.from('clinical_notes').update(row).eq('id', n.id) : await sb.from('clinical_notes').insert({ ...row, clinic_id: c.id, contact_id: k.id });
    if (error) return toast(error.message, 'alert');
    $('sheet').close(); toast(status === 'signed' ? 'Η σημείωση υπογράφηκε.' : 'Το προσχέδιο αποθηκεύτηκε.'); pt.tab = 'notes'; viewPatient(k.id);
  };
  $('ntSave').onclick = () => save('draft');
  let armed = 0;
  $('ntSign').onclick = () => { if (Date.now() - armed > 8000) { armed = Date.now(); $('ntSign').lastChild.textContent = 'Πατήστε ξανά για υπογραφή'; return; } save('signed'); };
  if ($('ntDel')) $('ntDel').onclick = async () => {
    if ($('ntDel').dataset.armed !== '1') { $('ntDel').dataset.armed = '1'; $('ntDel').textContent = 'Πατήστε ξανά για διαγραφή'; return; }
    const { error } = await sb.from('clinical_notes').delete().eq('id', n.id); if (error) return toast(error.message, 'alert');
    $('sheet').close(); toast('Το προσχέδιο διαγράφηκε.'); viewPatient(k.id);
  };
}
function openConsent(k, kind) {
  sheetShell('Καταγραφή συγκατάθεσης', `${esc(k.name || '')} · ${CONSENTS[kind]}`,
    `<label for="csCh">Πώς δόθηκε</label><select id="csCh">${Object.entries(CONSENT_CH).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    <label for="csEv">Τεκμήριο (προαιρετικό)</label><input id="csEv" placeholder="π.χ. υπογεγραμμένο έντυπο στον φάκελο">
    <button class="gold" id="csGo" style="width:100%;margin-top:18px;min-height:50px">Καταγραφή</button>`);
  $('csGo').onclick = async () => {
    const { error } = await sb.from('consents').insert({ clinic_id: state.clinic.id, contact_id: k.id, kind, granted: true, channel: $('csCh').value, evidence: $('csEv').value.trim().slice(0, 300) });
    if (error) return toast(error.message, 'alert');
    $('sheet').close(); toast('Η συγκατάθεση καταγράφηκε.'); pt.tab = 'consents'; viewPatient(k.id);
  };
}

// ---------- Φόρμες (πρόσθετο· μεταφορά από το ClinicBrain Medical OS) ----------
const FTYPES = { text: 'Κείμενο', textarea: 'Μεγάλο κείμενο', number: 'Αριθμός', range: 'Κλίμακα', select: 'Λίστα', checkbox: 'Ναι / Όχι', date: 'Ημερομηνία' };
const FSCOPE = { intake: 'Πρώτη επίσκεψη', session: 'Επίσκεψη', followup: 'Επανέλεγχος', consent: 'Ενημέρωση' };
const FORM_READY = [
  { name: 'Ιστορικό πρώτης επίσκεψης', scope: 'intake', schema: [
    { label: 'Λόγος επίσκεψης', type: 'textarea', required: true }, { label: 'Χρόνιες παθήσεις', type: 'textarea' }, { label: 'Φάρμακα που παίρνει', type: 'textarea' },
    { label: 'Αλλεργίες', type: 'text' }, { label: 'Εγκυμοσύνη ή θηλασμός', type: 'checkbox' }, { label: 'Κάπνισμα', type: 'select', options: ['Όχι', 'Περιστασιακά', 'Καθημερινά'] },
    { label: 'Πώς μας βρήκατε', type: 'select', options: ['Google', 'Σύσταση', 'Instagram', 'Άλλο'] }] },
  { name: 'Φύλλο επίσκεψης', scope: 'session', schema: [
    { label: 'Τι έγινε σήμερα', type: 'textarea', required: true }, { label: 'Περιοχή ή θεραπεία', type: 'text' }, { label: 'Ενόχληση', type: 'range', min: 0, max: 10 },
    { label: 'Οδηγίες που δόθηκαν', type: 'textarea' }, { label: 'Επόμενη επίσκεψη', type: 'date' }] },
  { name: 'Επανέλεγχος μετά τη θεραπεία', scope: 'followup', schema: [
    { label: 'Ικανοποίηση από το αποτέλεσμα', type: 'range', min: 0, max: 10 }, { label: 'Παρενέργειες', type: 'checkbox' }, { label: 'Περιγραφή', type: 'textarea' },
    { label: 'Χρειάζεται νέο ραντεβού', type: 'checkbox' }, { label: 'Ημερομηνία ελέγχου', type: 'date' }] },
];
const fKey = () => 'f' + Math.random().toString(36).slice(2, 8);
const fm = { tab: 'subs', templates: [], subs: [] };
const fmVal = (f, v) => f.type === 'checkbox' ? (v ? 'Ναι' : 'Όχι') : (v === '' || v == null) ? '–' : f.type === 'date' ? dm(v) : `${v}${f.type === 'range' ? '/' + (f.max ?? 10) : ''}`;
const fmSum = (schema, body) => (schema || []).slice(0, 2).map((f) => `${f.label}: ${fmVal(f, body?.[f.key])}`).join(' · ');
const subRow = (s, withName) => `<button class="note-row" data-sub="${s.id}"><span><b>${withName ? esc(s.contacts?.name || 'Πελάτης') + ' · ' : ''}${esc(s.template_name || 'Φόρμα')}</b><small>${dLong(s.created_at)} · ${esc(fmSum(s.schema, s.body))}</small></span>${ic('chev')}</button>`;
async function loadFormTemplates() {
  const { data } = await sb.from('form_templates').select('*').eq('clinic_id', state.clinic.id).order('created_at');
  fm.templates = data || []; return fm.templates;
}
async function viewForms() {
  const c = state.clinic;
  skyHead('Φόρμες', 'Ιστορικό, φύλλο επίσκεψης και επανέλεγχος με τα δικά σας πεδία. Κάθε συμπλήρωση μένει στον πελάτη.');
  if (!c.addons?.forms) return lockedAddon('forms');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const [{ data: T, error }, { data: S }] = await Promise.all([
    sb.from('form_templates').select('*').eq('clinic_id', c.id).order('created_at'),
    sb.from('form_submissions').select('*, contacts(name)').eq('clinic_id', c.id).order('created_at', { ascending: false }).limit(200),
  ]);
  if (state.tab !== 'forms') return;
  if (error) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσαν οι φόρμες: ${esc(error.message)}</p></section>`; return; }
  fm.templates = T || []; fm.subs = S || [];
  const act = fm.templates.filter((t) => t.active), month = fm.subs.filter((s) => Date.now() - new Date(s.created_at) < 30 * 86400000);
  const missing = FORM_READY.filter((r) => !fm.templates.some((t) => t.name === r.name));
  const readyBtn = missing.length ? `<button class="ghost sm" id="fmReady">${ic('plus')}${missing.length === FORM_READY.length ? 'Προσθήκη των 3 έτοιμων προτύπων' : 'Προσθήκη έτοιμων προτύπων'}</button>` : '';
  const body = fm.tab === 'subs'
    ? (fm.subs.length ? fm.subs.map((s) => subRow(s, true)).join('') : `<div class="empty">${ic('form')}<b>Καμία συμπλήρωση ακόμα.</b><p>${act.length ? 'Πατήστε «Νέα συμπλήρωση», διαλέξτε πελάτη και πρότυπο.' : 'Φτιάξτε πρώτα ένα πρότυπο ή προσθέστε τα έτοιμα.'}</p>${act.length ? '' : readyBtn}</div>`)
    : (fm.templates.length ? fm.templates.map((t) => `<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><div><div class="who">${esc(t.name)} <span class="chip">${FSCOPE[t.scope]}</span>${t.active ? '' : ' <span class="chip bad">Κλειστό</span>'}</div>
      <div class="meta">${t.schema.length} πεδία · ${esc(t.schema.slice(0, 4).map((f) => f.label).join(', '))}${t.schema.length > 4 ? '…' : ''}</div></div>
      <div class="acts"><button class="ghost sm" data-edit="${t.id}">Αλλαγή</button>${t.active ? `<button class="ghost sm" data-fill="${t.id}">Συμπλήρωση</button>` : ''}</div></div>`).join('') + (readyBtn ? `<div class="row" style="margin-top:14px">${readyBtn}</div>` : '')
      : `<div class="empty">${ic('form')}<b>Κανένα πρότυπο ακόμα.</b><p>Ξεκινήστε με τα τρία έτοιμα (ιστορικό, φύλλο επίσκεψης, επανέλεγχος) και αλλάξτε τα όπως θέλετε.</p>${readyBtn}</div>`);
  $('view').innerHTML = `<div class="tiles">
    <div class="tile"><span class="lb">Συμπληρώσεις 30 ημερών</span><b class="v">${month.length}</b><span class="d">${fm.subs.length} συνολικά</span></div>
    <div class="tile"><span class="lb">Πελάτες με φόρμα</span><b class="v">${new Set(fm.subs.map((s) => s.contact_id)).size}</b><span class="d">${fm.subs[0] ? 'τελευταία ' + dm(fm.subs[0].created_at) : 'καμία ακόμα'}</span></div>
    <div class="tile"><span class="lb">Πρότυπα</span><b class="v">${act.length}</b><span class="d">${fm.templates.length - act.length} κλειστά</span></div></div>
  <section class="panel"><div class="panel-head"><div class="seg" id="fmSeg"><button data-t="subs" class="${fm.tab === 'subs' ? 'on' : ''}">Συμπληρώσεις</button><button data-t="tpl" class="${fm.tab === 'tpl' ? 'on' : ''}">Πρότυπα</button></div>
    <div class="row"><button class="ghost sm" id="fmNewT">${ic('plus')}Νέο πρότυπο</button><button class="gold sm" id="fmNew" ${act.length ? '' : 'disabled'}>${ic('plus')}Νέα συμπλήρωση</button></div></div>
    <div id="fmBody">${body}</div></section>`;
  $('fmSeg').onclick = (e) => { const b = e.target.closest('button'); if (b) { fm.tab = b.dataset.t; viewForms(); } };
  $('fmNew').onclick = () => openFormFill({ after: viewForms });
  $('fmNewT').onclick = () => openFormTemplate(null);
  $('fmBody').onclick = async (e) => {
    const s = e.target.closest('[data-sub]'); if (s) return openFormFill({ sub: fm.subs.find((x) => x.id === s.dataset.sub), after: viewForms });
    const ed = e.target.closest('[data-edit]'); if (ed) return openFormTemplate(fm.templates.find((t) => t.id === ed.dataset.edit));
    const fl = e.target.closest('[data-fill]'); if (fl) return openFormFill({ template: fm.templates.find((t) => t.id === fl.dataset.fill), after: viewForms });
    const rb = e.target.closest('#fmReady'); if (!rb) return;
    rb.disabled = true;
    const { error: er } = await sb.from('form_templates').insert(missing.map((r) => ({ clinic_id: c.id, name: r.name, scope: r.scope, schema: r.schema.map((f) => ({ ...f, key: fKey() })) })));
    if (er) { rb.disabled = false; return toast(er.message, 'alert'); }
    toast('Τα έτοιμα πρότυπα προστέθηκαν.'); fm.tab = 'tpl'; viewForms();
  };
}
function formFieldHtml(f, v) {
  const id = 'ff_' + f.key, lab = `<label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>`;
  if (f.type === 'textarea') return `${lab}<textarea id="${id}">${esc(v ?? '')}</textarea>`;
  if (f.type === 'number') return `${lab}<input id="${id}" type="number" inputmode="decimal" value="${esc(v ?? '')}">`;
  if (f.type === 'range') { const mn = f.min ?? 0, mx = f.max ?? 10, val = v ?? mn; return `<label for="${id}">${esc(f.label)}: <b class="num" id="${id}_o">${esc(val)}</b> / ${mx}</label><input id="${id}" type="range" min="${mn}" max="${mx}" value="${esc(val)}" oninput="this.previousElementSibling.querySelector('b').textContent=this.value">`; }
  if (f.type === 'select') return `${lab}<select id="${id}"><option value="">–</option>${(f.options || []).map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  if (f.type === 'checkbox') return `<label class="switch big" style="margin-top:16px"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}>${esc(f.label)}</label>`;
  if (f.type === 'date') return `${lab}<input id="${id}" type="date" value="${esc(v ?? '')}">`;
  return `${lab}<input id="${id}" value="${esc(v ?? '')}">`;
}
function formRead(schema) {
  const body = {}, missing = [];
  for (const f of schema) {
    const el = $('ff_' + f.key); if (!el) continue;
    const v = f.type === 'checkbox' ? el.checked : (f.type === 'number' || f.type === 'range') ? (el.value === '' ? '' : Number(el.value)) : el.value.trim();
    body[f.key] = v; if (f.required && (v === '' || v == null)) missing.push(f.label);
  }
  return { body, missing };
}
// Συμπλήρωση φόρμας: νέα (με πρότυπο και πελάτη) ή άνοιγμα υπάρχουσας (με τα πεδία όπως ήταν όταν συμπληρώθηκε)
async function openFormFill({ sub = null, template = null, contact = null, after } = {}) {
  const c = state.clinic;
  if (!sub && !fm.templates.length) await loadFormTemplates();
  const act = fm.templates.filter((t) => t.active);
  if (!sub && !act.length) return toast('Δεν υπάρχει ενεργό πρότυπο. Φτιάξτε ένα από τις «Φόρμες».', 'alert');
  let tpl = sub ? { id: sub.template_id, name: sub.template_name, schema: sub.schema } : (template || act[0]), picked = contact || null;
  const fields = () => tpl.schema.map((f) => formFieldHtml(f, sub?.body?.[f.key])).join('');
  sheetShell(sub ? esc(sub.template_name || 'Φόρμα') : 'Νέα συμπλήρωση', sub ? `${esc(sub.contacts?.name || contact?.name || '')} · ${dLong(sub.created_at)}${sub.author_name ? ' · ' + esc(sub.author_name) : ''}` : '',
    `${sub ? '' : `${contact ? `<p class="soft" style="margin-top:10px"><b>${esc(contact.name || 'Πελάτης')}</b></p>` : `<label for="ffNm">Πελάτης</label><input id="ffNm" autocomplete="off" placeholder="Γράψτε όνομα για αναζήτηση"><div class="sug" id="ffSug"></div>`}
    <label for="ffTpl">Πρότυπο</label><select id="ffTpl">${act.map((t) => `<option value="${t.id}" ${t.id === tpl.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`}
    <div id="ffFields">${fields()}</div>
    <div class="row" style="margin-top:18px"><button class="gold" id="ffGo" style="flex:1;min-height:50px">${sub ? 'Αποθήκευση αλλαγών' : 'Αποθήκευση'}</button>${sub ? '<button class="ghost" id="ffDel">Διαγραφή</button>' : ''}</div>`);
  if ($('ffTpl')) $('ffTpl').onchange = () => { tpl = act.find((t) => t.id === $('ffTpl').value); $('ffFields').innerHTML = fields(); };
  if ($('ffNm')) {
    let t;
    $('ffNm').oninput = () => {
      picked = null; clearTimeout(t); const q = $('ffNm').value.trim();
      if (q.length < 2) { $('ffSug').innerHTML = ''; return; }
      t = setTimeout(async () => {
        const { data } = await sb.from('contacts').select('id,name,phone').eq('clinic_id', c.id).ilike('name', `%${q}%`).limit(5);
        $('ffSug').innerHTML = (data || []).map((k) => `<button data-id="${k.id}"><b>${esc(k.name)}</b>&nbsp;· ${esc(prettyPhone(k.phone))}</button>`).join('') || '<span class="hint">Δεν βρέθηκε πελάτης με αυτό το όνομα. Προσθέστε τον πρώτα στους «Πελάτες».</span>';
        $('ffSug').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; picked = data.find((k) => k.id === b.dataset.id); $('ffNm').value = picked.name; $('ffSug').innerHTML = ''; };
      }, 200);
    };
  }
  $('ffGo').onclick = async () => {
    if (!sub && !picked) { toast('Διαλέξτε πελάτη από τη λίστα.', 'alert'); $('ffNm')?.focus(); return; }
    const { body, missing } = formRead(tpl.schema);
    if (missing.length) return toast('Συμπληρώστε: ' + missing.join(', '), 'alert');
    $('ffGo').disabled = true;
    const { error } = sub ? await sb.from('form_submissions').update({ body }).eq('id', sub.id)
      : await sb.from('form_submissions').insert({ clinic_id: c.id, template_id: tpl.id, contact_id: picked.id, template_name: tpl.name, schema: tpl.schema, body, author_name: state.user.email });
    if (error) { $('ffGo').disabled = false; return toast(error.message, 'alert'); }
    $('sheet').close(); toast(sub ? 'Οι αλλαγές αποθηκεύτηκαν.' : 'Η φόρμα αποθηκεύτηκε.'); after && after();
  };
  if ($('ffDel')) $('ffDel').onclick = async () => {
    if ($('ffDel').dataset.armed !== '1') { $('ffDel').dataset.armed = '1'; $('ffDel').textContent = 'Πατήστε ξανά για διαγραφή'; return; }
    const { error } = await sb.from('form_submissions').delete().eq('id', sub.id); if (error) return toast(error.message, 'alert');
    $('sheet').close(); toast('Η συμπλήρωση διαγράφηκε.'); after && after();
  };
}
function openFormTemplate(t) {
  const c = state.clinic;
  const row = (f = {}) => `<div class="ff-row" data-key="${f.key || ''}"><input class="ff-l" placeholder="Ερώτηση ή πεδίο" value="${esc(f.label || '')}"><select class="ff-t">${Object.entries(FTYPES).map(([k, l]) => `<option value="${k}" ${k === (f.type || 'text') ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="switch" title="Υποχρεωτικό"><input type="checkbox" class="ff-r" ${f.required ? 'checked' : ''}></label><button class="quiet icon-btn ff-x" aria-label="Αφαίρεση πεδίου">${ic('x')}</button>
    <input class="ff-o ${f.type === 'select' ? '' : 'hide'}" placeholder="Επιλογές με κόμμα, π.χ. Ναι, Όχι, Δεν ξέρω" value="${esc((f.options || []).join(', '))}">
    <input class="ff-m ${f.type === 'range' ? '' : 'hide'}" inputmode="numeric" placeholder="Μέγιστο κλίμακας (π.χ. 10)" value="${f.type === 'range' ? f.max ?? 10 : ''}"></div>`;
  sheetShell(t ? 'Αλλαγή προτύπου' : 'Νέο πρότυπο', 'Οι συμπληρώσεις που έχουν ήδη γίνει κρατούν τα πεδία που είχαν τότε.',
    `<label for="ftName">Όνομα προτύπου</label><input id="ftName" maxlength="120" placeholder="π.χ. Ιστορικό πρώτης επίσκεψης" value="${esc(t?.name || '')}">
    <label for="ftScope">Πότε συμπληρώνεται</label><select id="ftScope">${Object.entries(FSCOPE).map(([k, l]) => `<option value="${k}" ${k === (t?.scope || 'session') ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <div class="ff-row head"><span>Πεδίο</span><span>Είδος</span><span>Υποχρ.</span><span></span></div>
    <div id="ftList">${(t?.schema?.length ? t.schema : [{}, {}]).map(row).join('')}</div>
    <button class="ghost sm" id="ftAdd" style="margin-top:10px">${ic('plus')}Άλλο ένα πεδίο</button>
    ${t ? `<label class="switch big" style="margin-top:18px"><input type="checkbox" id="ftAct" ${t.active ? 'checked' : ''}>Ενεργό (εμφανίζεται στις νέες συμπληρώσεις)</label>` : ''}
    <div class="row" style="margin-top:18px"><button class="gold" id="ftSave" style="flex:1;min-height:50px">Αποθήκευση</button>${t ? '<button class="ghost" id="ftDel">Διαγραφή</button>' : ''}</div>`);
  $('ftAdd').onclick = () => $('ftList').insertAdjacentHTML('beforeend', row());
  $('ftList').onclick = (e) => { const x = e.target.closest('.ff-x'); if (x) x.closest('.ff-row').remove(); };
  $('ftList').onchange = (e) => { if (!e.target.classList.contains('ff-t')) return; const r = e.target.closest('.ff-row'); r.querySelector('.ff-o').classList.toggle('hide', e.target.value !== 'select'); r.querySelector('.ff-m').classList.toggle('hide', e.target.value !== 'range'); };
  $('ftSave').onclick = async () => {
    const name = $('ftName').value.trim(); if (!name) { toast('Δώστε όνομα στο πρότυπο.', 'alert'); return $('ftName').focus(); }
    const schema = [];
    for (const r of $('ftList').querySelectorAll('.ff-row')) {
      const label = r.querySelector('.ff-l').value.trim(); if (!label) continue;
      const type = r.querySelector('.ff-t').value, f = { key: r.dataset.key || fKey(), label: label.slice(0, 120), type, required: r.querySelector('.ff-r').checked && type !== 'checkbox' && type !== 'range' };
      if (type === 'select') { f.options = r.querySelector('.ff-o').value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 20); if (f.options.length < 2) return toast(`Το πεδίο «${label}» θέλει τουλάχιστον δύο επιλογές.`, 'alert'); }
      if (type === 'range') { f.min = 0; f.max = Math.min(100, Math.max(2, parseInt(r.querySelector('.ff-m').value, 10) || 10)); }
      schema.push(f);
    }
    if (!schema.length) return toast('Προσθέστε τουλάχιστον ένα πεδίο.', 'alert');
    $('ftSave').disabled = true;
    const v = { name: name.slice(0, 120), scope: $('ftScope').value, schema, ...(t ? { active: $('ftAct').checked } : {}) };
    const { error } = t ? await sb.from('form_templates').update(v).eq('id', t.id) : await sb.from('form_templates').insert({ ...v, clinic_id: c.id });
    if (error) { $('ftSave').disabled = false; return toast(error.message, 'alert'); }
    $('sheet').close(); toast('Το πρότυπο αποθηκεύτηκε.'); fm.tab = 'tpl'; viewForms();
  };
  if ($('ftDel')) $('ftDel').onclick = async () => {
    if ($('ftDel').dataset.armed !== '1') { $('ftDel').dataset.armed = '1'; $('ftDel').textContent = 'Πατήστε ξανά για διαγραφή'; return; }
    const { error } = await sb.from('form_templates').delete().eq('id', t.id); if (error) return toast(error.message, 'alert');
    $('sheet').close(); toast('Το πρότυπο διαγράφηκε. Οι συμπληρώσεις του έμειναν.'); viewForms();
  };
}

// ---------- Εργασίες (πρόσθετο· μεταφορά από το ClinicBrain Medical OS) ----------
// Μία λίστα με ό,τι περιμένει ενέργεια: οι δικές σας εργασίες και όσα βγάζουν μόνες τους οι άλλες ενότητες (κριτικές, ραντεβού, σημειώσεις, αποδείξεις).
const TPRI = { urgent: ['Επείγον', 'bad'], high: ['Υψηλή', 'gold'], normal: ['Κανονική', ''], low: ['Χαμηλή', ''] };
const TBUCKET = { now: 'Άμεσα', today: 'Σήμερα', week: 'Αυτή την εβδομάδα', later: 'Αργότερα' };
const TKIND = { task: ['Εργασία', 'tasks'], review: ['Κριτική', 'reviews'], appt: ['Ραντεβού', 'calendar'], note: ['Σημείωση', 'folder'], receipt: ['Απόδειξη', 'receipt'], lead: ['Lead', 'leads'] };
const tk = { filter: 'all', tasks: [], queue: [], members: [] };
function dueLabel(d) {
  const t = new Date(d), n = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(t) - day(n)) / 86400000);
  if (t < n && diff <= 0) return diff === 0 ? `Καθυστερεί από τις ${hm(t)}` : `Καθυστερεί ${-diff} ${diff === -1 ? 'ημέρα' : 'ημέρες'}`;
  return diff === 0 ? `Σήμερα ${hm(t)}` : diff === 1 ? `Αύριο ${hm(t)}` : dm(t);
}
function taskBucket(it) {
  const n = Date.now(), end = new Date(); end.setHours(23, 59, 59, 999);
  const due = it.due ? new Date(it.due).getTime() : null;
  if (it.priority === 'urgent' || (due != null && due < n)) return 'now';
  if (it.priority === 'high' || (due != null && due <= end.getTime())) return 'today';
  if (due != null && due <= n + 7 * 86400000) return 'week';
  return 'later';
}
async function loadTaskQueue() {
  const c = state.clinic, none = Promise.resolve({ data: [] }), now = new Date().toISOString(), soon = new Date(Date.now() + 86400000).toISOString();
  const [{ data: T, error }, { data: R }, { data: A }, { data: N }, { data: RC }, { data: TM }, { data: LD }] = await Promise.all([
    sb.from('tasks').select('*, contacts(id,name)').eq('clinic_id', c.id).order('created_at', { ascending: false }).limit(500),
    sb.from('messages').select('id,rating,comment,rated_at,contacts(name)').eq('clinic_id', c.id).lte('rating', 3).is('handled_at', null).order('rated_at', { ascending: false }).limit(50),
    c.addons?.calendar ? sb.from('appointments').select('id,title,start_at,status,customer_name,contact_id,contacts(name)').eq('clinic_id', c.id).in('status', ['pending', 'confirmed']).lt('start_at', soon).order('start_at').limit(100) : none,
    c.addons?.records ? sb.from('clinical_notes').select('id,contact_id,kind,created_at,contacts(name)').eq('clinic_id', c.id).eq('status', 'draft').order('created_at').limit(100) : none,
    c.addons?.receipts ? sb.from('receipts').select('id,number,gross,issued_at').eq('clinic_id', c.id).eq('status', 'issued').neq('mydata_status', 'sent').order('issued_at').limit(50) : none,
    c.addons?.team ? sb.from('team_members').select('id,name,active').eq('clinic_id', c.id).order('name') : none,
    c.addons?.leads ? sb.from('leads').select('id,name,interest,stage,next_at,created_at').eq('clinic_id', c.id).in('stage', ['new', 'contacted', 'thinking', 'callback']).limit(300) : none,
  ]);
  if (error) throw error;
  tk.tasks = T || []; tk.members = (TM || []).filter((m) => m.active);
  const q = tk.tasks.filter((t) => t.status === 'open').map((t) => ({ kind: 'task', id: t.id, title: t.title, sub: t.body, priority: t.priority, due: t.due_at, who: t.contacts, assignee: t.assignee }));
  for (const m of R || []) if (m.rating) q.push({ kind: 'review', id: m.id, title: `Κριτική ${m.rating}★ χωρίς απάντηση`, sub: m.comment || '', priority: 'high', due: null, name: m.contacts?.name });
  for (const a of A || []) {
    const past = a.start_at < now; if (!past && a.status !== 'pending') continue;
    q.push({ kind: 'appt', id: a.id, title: past ? 'Ραντεβού που δεν έκλεισε' : 'Ραντεβού που θέλει επιβεβαίωση', sub: `${a.title || 'Χωρίς υπηρεσία'} · ${dm(a.start_at)} ${hm(a.start_at)}`, priority: 'normal', due: past ? a.start_at : null, date: a.start_at, name: a.contacts?.name || a.customer_name, bucket: past ? null : 'today' });
  }
  for (const n of N || []) q.push({ kind: 'note', id: n.id, title: 'Ανυπόγραφη σημείωση', sub: `Προσχέδιο από ${dm(n.created_at)}`, priority: 'normal', due: null, name: n.contacts?.name, contact: n.contact_id, bucket: Date.now() - new Date(n.created_at) > 2 * 86400000 ? 'today' : 'week' });
  for (const r of RC || []) q.push({ kind: 'receipt', id: r.id, title: `Απόδειξη ${r.number} χωρίς διαβίβαση`, sub: `${eur(Number(r.gross))} · ${dm(r.issued_at)}`, priority: 'high', due: null });
  for (const l of LD || []) if (leadDue(l)) q.push({ kind: 'lead', id: l.id, title: l.stage === 'new' ? 'Νέο lead χωρίς επικοινωνία' : 'Lead που θέλει τηλέφωνο', sub: l.interest || '', priority: 'normal', due: l.next_at, name: l.name, bucket: l.next_at ? null : 'today' });
  const rank = { urgent: 0, high: 1, normal: 2, low: 3 };
  tk.queue = q.map((it) => ({ ...it, b: it.bucket || taskBucket(it) })).sort((a, b) => rank[a.priority] - rank[b.priority] || String(a.due || '9').localeCompare(String(b.due || '9')));
}
async function viewTasks() {
  const c = state.clinic;
  skyHead('Εργασίες', 'Ό,τι περιμένει ενέργεια, με σειρά: οι δικές σας εργασίες και όσα ζητούν προσοχή σε κριτικές, ραντεβού, σημειώσεις και αποδείξεις.');
  if (!c.addons?.tasks) return lockedAddon('tasks');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  try { await loadTaskQueue(); } catch (e) { if (state.tab === 'tasks') $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσαν οι εργασίες: ${esc(e.message)}</p></section>`; return; }
  if (state.tab !== 'tasks' || state.clinic.id !== c.id) return;
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const doneToday = tk.tasks.filter((t) => t.status === 'done' && t.done_at && new Date(t.done_at) >= d0).length;
  const kinds = Object.keys(TKIND).filter((k) => tk.queue.some((it) => it.kind === k));
  if (tk.filter !== 'all' && tk.filter !== 'done' && !kinds.includes(tk.filter)) tk.filter = 'all';
  const shown = tk.filter === 'all' ? tk.queue : tk.queue.filter((it) => it.kind === tk.filter);
  const n = (b) => tk.queue.filter((it) => it.b === b).length;
  const row = (it) => `<div class="tk-row" data-kind="${it.kind}" data-id="${it.id}"><span class="tk-ic ${TPRI[it.priority][1]}">${ic(TKIND[it.kind][1])}</span>
    <div class="tk-main"><b>${esc(it.title)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}
      <div class="tk-meta">${it.priority === 'urgent' || it.priority === 'high' ? `<span class="chip ${TPRI[it.priority][1]}">${TPRI[it.priority][0]}</span>` : ''}${it.who?.name || it.name ? `<span class="chip">${esc(it.who?.name || it.name)}</span>` : ''}${it.assignee ? `<span class="chip">${ic('contacts')}${esc(it.assignee)}</span>` : ''}${it.due ? `<span class="chip ${new Date(it.due) < new Date() ? 'bad' : ''}">${dueLabel(it.due)}</span>` : ''}</div></div>
    <div class="tk-acts">${it.kind === 'task' ? `<button class="ghost sm" data-edit>Αλλαγή</button><button class="gold sm" data-done>${ic('check')}Έγινε</button>` : `<button class="ghost sm" data-go>Άνοιγμα</button>`}</div></div>`;
  const doneRows = tk.tasks.filter((t) => t.status !== 'open').slice(0, 60);
  const body = tk.filter === 'done'
    ? (doneRows.length ? doneRows.map((t) => `<div class="tk-row" data-kind="task" data-id="${t.id}"><span class="tk-ic">${ic(t.status === 'done' ? 'check' : 'x')}</span><div class="tk-main"><b class="tk-old">${esc(t.title)}</b><small>${t.status === 'done' ? 'Έγινε' : 'Απορρίφθηκε'} ${t.done_at ? dm(t.done_at) : ''}${t.assignee ? ' · ' + esc(t.assignee) : ''}</small></div><div class="tk-acts"><button class="ghost sm" data-reopen>Άνοιγμα ξανά</button></div></div>`).join('') : `<div class="empty">${ic('tasks')}<b>Τίποτα ολοκληρωμένο ακόμα.</b></div>`)
    : shown.length ? Object.keys(TBUCKET).map((b) => { const items = shown.filter((it) => it.b === b); return items.length ? `<h3 class="tk-h">${TBUCKET[b]} <span class="faint num">${items.length}</span></h3>${items.map(row).join('')}` : ''; }).join('')
      : `<div class="empty">${ic('check')}<b>Καθαρό τραπέζι. Τίποτα δεν περιμένει.</b><p>Ό,τι νέο χρειαστεί ενέργεια θα εμφανιστεί εδώ. Προσθέστε μια δική σας εργασία με το «Νέα εργασία».</p></div>`;
  $('view').innerHTML = `<div class="tiles">
    <div class="tile ${n('now') ? 'warn' : ''}"><span class="lb">Άμεσα</span><b class="v">${n('now')}</b><span class="d">${n('now') ? 'επείγοντα ή καθυστερημένα' : 'τίποτα καθυστερημένο'}</span></div>
    <div class="tile"><span class="lb">Σήμερα</span><b class="v">${n('today')}</b><span class="d">${n('today') ? 'με προθεσμία ή προτεραιότητα' : 'καθαρή μέρα'}</span></div>
    <div class="tile"><span class="lb">Αυτή την εβδομάδα</span><b class="v">${n('week')}</b><span class="d">${n('later')} αργότερα</span></div>
    <div class="tile"><span class="lb">Έγιναν σήμερα</span><b class="v">${doneToday}</b><span class="d">${doneToday ? 'εργασίες που κλείσατε' : 'καμία ακόμα'}</span></div></div>
  <section class="panel"><div class="panel-head"><div class="chips" id="tkChips"><button data-f="all" class="${tk.filter === 'all' ? 'on' : ''}">Όλα <span class="n">${tk.queue.length}</span></button>${kinds.map((k) => `<button data-f="${k}" class="${tk.filter === k ? 'on' : ''}">${TKIND[k][0]} <span class="n">${tk.queue.filter((it) => it.kind === k).length}</span></button>`).join('')}<button data-f="done" class="${tk.filter === 'done' ? 'on' : ''}">Ολοκληρωμένες</button></div>
    <button class="gold sm" id="tkNew">${ic('plus')}Νέα εργασία</button></div><div id="tkBody">${body}</div></section>`;
  $('tkChips').onclick = (e) => { const b = e.target.closest('button[data-f]'); if (b) { tk.filter = b.dataset.f; viewTasks(); } };
  $('tkNew').onclick = () => openTask(null);
  $('tkBody').onclick = async (e) => {
    const r = e.target.closest('.tk-row'); if (!r || !e.target.closest('button')) return;
    const id = r.dataset.id, kind = r.dataset.kind;
    const set = async (v, msg) => { const { error } = await sb.from('tasks').update(v).eq('id', id); if (error) return toast(error.message, 'alert'); toast(msg); viewTasks(); };
    if (e.target.closest('[data-done]')) return set({ status: 'done' }, 'Έγινε.');
    if (e.target.closest('[data-reopen]')) return set({ status: 'open' }, 'Η εργασία άνοιξε ξανά.');
    if (e.target.closest('[data-edit]')) return openTask(tk.tasks.find((t) => t.id === id));
    const it = tk.queue.find((x) => x.kind === kind && x.id === id); if (!it) return;
    if (kind === 'review') { state.filter = 'open'; state.tab = 'reviews'; }
    else if (kind === 'appt') { cal.date = dISO(new Date(it.date)); cal.mode = 'day'; state.tab = 'calendar'; }
    else if (kind === 'note') return openPatient(it.contact);
    else if (kind === 'receipt') state.tab = 'receipts';
    else if (kind === 'lead') { ld.view = 'open'; state.tab = 'leads'; }
    render(); scrollTo(0, 0);
  };
}
function openTask(t, pre = {}) {
  const c = state.clinic; let picked = t?.contacts || pre.contact || null;
  const due = t?.due_at ? new Date(t.due_at) : null;
  const names = tk.members.map((m) => m.name);
  sheetShell(t ? 'Αλλαγή εργασίας' : 'Νέα εργασία', t ? `Δημιουργήθηκε ${dm(t.created_at)}${t.created_name ? ' από ' + esc(t.created_name) : ''}` : '',
    `<label for="tkTitle">Τι πρέπει να γίνει</label><input id="tkTitle" maxlength="200" placeholder="π.χ. Τηλέφωνο στο εργαστήριο για τα αποτελέσματα" value="${esc(t?.title || '')}">
    <div class="grid2"><div><label for="tkPri">Προτεραιότητα</label><select id="tkPri">${Object.entries(TPRI).map(([k, [l]]) => `<option value="${k}" ${k === (t?.priority || 'normal') ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div><label for="tkWho">Ανάθεση σε</label>${names.length ? `<select id="tkWho"><option value="">Κανέναν</option>${[...new Set([...names, ...(t?.assignee ? [t.assignee] : [])])].map((nm) => `<option ${nm === t?.assignee ? 'selected' : ''}>${esc(nm)}</option>`).join('')}</select>` : `<input id="tkWho" maxlength="80" placeholder="π.χ. Γραμματεία" value="${esc(t?.assignee || '')}">`}</div>
    <div><label for="tkDate">Προθεσμία</label><input id="tkDate" type="date" value="${due ? dISO(due) : ''}"></div>
    <div><label for="tkTime">Ώρα</label><input id="tkTime" type="time" step="300" value="${due ? hm(due) : ''}"></div></div>
    <label for="tkNm">Πελάτης (προαιρετικά)</label><input id="tkNm" autocomplete="off" placeholder="Γράψτε όνομα για αναζήτηση" value="${esc(picked?.name || '')}"><div class="sug" id="tkSug"></div>
    <label for="tkText">Σημείωση</label><textarea id="tkText" placeholder="Προαιρετικά">${esc(t?.body || '')}</textarea>
    <div class="row" style="margin-top:18px"><button class="gold" id="tkGo" style="flex:1;min-height:50px">${t ? 'Αποθήκευση' : 'Δημιουργία'}</button>${t && t.status === 'open' ? '<button class="ghost" id="tkDrop">Απόρριψη</button>' : ''}</div>`);
  let tm;
  $('tkNm').oninput = () => {
    picked = null; clearTimeout(tm); const q = $('tkNm').value.trim();
    if (q.length < 2) { $('tkSug').innerHTML = ''; return; }
    tm = setTimeout(async () => {
      const { data } = await sb.from('contacts').select('id,name,phone').eq('clinic_id', c.id).ilike('name', `%${q}%`).limit(5);
      $('tkSug').innerHTML = (data || []).map((k) => `<button data-id="${k.id}"><b>${esc(k.name)}</b>&nbsp;· ${esc(prettyPhone(k.phone))}</button>`).join('');
      $('tkSug').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; picked = data.find((k) => k.id === b.dataset.id); $('tkNm').value = picked.name; $('tkSug').innerHTML = ''; };
    }, 200);
  };
  $('tkGo').onclick = async () => {
    const title = $('tkTitle').value.trim(); if (!title) { toast('Γράψτε τι πρέπει να γίνει.', 'alert'); return $('tkTitle').focus(); }
    const d = $('tkDate').value, dueAt = d ? new Date(`${d}T${$('tkTime').value || '18:00'}`) : null;
    if ($('tkNm').value.trim() && !picked) { toast('Διαλέξτε τον πελάτη από τη λίστα ή αφήστε το πεδίο κενό.', 'alert'); return $('tkNm').focus(); }
    const v = { title, body: $('tkText').value.trim(), priority: $('tkPri').value, assignee: $('tkWho').value.trim(), due_at: dueAt && !isNaN(dueAt) ? dueAt.toISOString() : null, contact_id: picked?.id || null };
    $('tkGo').disabled = true;
    const { error } = t ? await sb.from('tasks').update(v).eq('id', t.id) : await sb.from('tasks').insert({ ...v, clinic_id: c.id, created_name: state.user.email });
    if (error) { $('tkGo').disabled = false; return toast(error.message, 'alert'); }
    $('sheet').close(); toast(t ? 'Η εργασία αποθηκεύτηκε.' : 'Η εργασία μπήκε.'); if (state.tab === 'tasks') viewTasks();
  };
  if ($('tkDrop')) $('tkDrop').onclick = async () => {
    if ($('tkDrop').dataset.armed !== '1') { $('tkDrop').dataset.armed = '1'; $('tkDrop').textContent = 'Πατήστε ξανά για απόρριψη'; return; }
    const { error } = await sb.from('tasks').update({ status: 'dismissed' }).eq('id', t.id); if (error) return toast(error.message, 'alert');
    $('sheet').close(); toast('Η εργασία απορρίφθηκε.'); viewTasks();
  };
}

// ---------- Ομάδα (πρόσθετο· μεταφορά από το ClinicBrain Medical OS) ----------
// Κατάλογος προσωπικού: ποιος κάνει τι. Δεν φτιάχνει λογαριασμούς· η πρόσβαση στο Astra Stars δίνεται από την Astra.
const TROLE = { owner: 'Ιδιοκτήτης', manager: 'Υπεύθυνος', practitioner: 'Θεραπευτής', receptionist: 'Υποδοχή' };
const team = { members: [] };
async function viewTeam() {
  const c = state.clinic;
  skyHead('Ομάδα', 'Ποιος κάνει τι: το προσωπικό, οι θέσεις και οι υπηρεσίες του καθενός. Από εδώ αναθέτετε ραντεβού και εργασίες.');
  if (!c.addons?.team) return lockedAddon('team');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const none = Promise.resolve({ data: [] }), now = new Date().toISOString(), wk = new Date(Date.now() + 7 * 86400000).toISOString();
  const [{ data: M, error }, { data: SV }, { data: AP }, { data: TK }] = await Promise.all([
    sb.from('team_members').select('*').eq('clinic_id', c.id).order('name'),
    c.addons?.calendar ? sb.from('services').select('id,name,active').eq('clinic_id', c.id).order('name') : none,
    c.addons?.calendar ? sb.from('appointments').select('id,member_id').eq('clinic_id', c.id).gte('start_at', now).lt('start_at', wk).in('status', ['pending', 'confirmed']).limit(1000) : none,
    c.addons?.tasks ? sb.from('tasks').select('id,assignee').eq('clinic_id', c.id).eq('status', 'open').limit(1000) : none,
  ]);
  if (state.tab !== 'team' || state.clinic.id !== c.id) return;
  if (error) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσε η ομάδα: ${esc(error.message)}</p></section>`; return; }
  team.members = M || []; const sv = SV || [], ap = AP || [], tks = TK || [];
  const act = team.members.filter((m) => m.active), svc = (id) => sv.find((s) => s.id === id)?.name;
  const apOf = (m) => ap.filter((a) => a.member_id === m.id).length, tkOf = (m) => tks.filter((t) => t.assignee === m.name).length;
  const row = (m) => { const names = (m.service_ids || []).map(svc).filter(Boolean); return `<div class="item tm-row ${m.active ? '' : 'off'}"><span class="ava" style="background:${esc(m.color)}22;color:${esc(m.color)}">${esc(initials(m.name))}</span>
    <div><div class="who">${esc(m.name)} <span class="chip">${TROLE[m.role]}</span>${m.active ? '' : ' <span class="chip bad">Ανενεργό</span>'}</div>
      <div class="meta">${[m.title, m.phone, m.email].filter(Boolean).map(esc).join(' · ') || 'Χωρίς στοιχεία'}</div>
      <div class="tk-meta">${c.addons?.calendar ? `<span class="chip">${ic('calendar')}${apOf(m)} ραντεβού 7 ημερών</span>` : ''}${c.addons?.tasks ? `<span class="chip">${ic('tasks')}${tkOf(m)} ανοιχτές εργασίες</span>` : ''}${names.length ? `<span class="chip">${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ` +${names.length - 3}` : ''}</span>` : ''}</div></div>
    <div class="acts"><button class="ghost sm" data-edit="${m.id}">Αλλαγή</button></div></div>`; };
  $('view').innerHTML = `<div class="tiles">
    <div class="tile"><span class="lb">Ενεργά μέλη</span><b class="v">${act.length}</b><span class="d">${team.members.length - act.length} ανενεργά</span></div>
    ${c.addons?.calendar ? `<div class="tile"><span class="lb">Ραντεβού 7 ημερών</span><b class="v">${ap.length}</b><span class="d">${ap.filter((a) => !a.member_id).length} χωρίς ανάθεση</span></div>` : ''}
    ${c.addons?.tasks ? `<div class="tile"><span class="lb">Ανοιχτές εργασίες</span><b class="v">${tks.length}</b><span class="d">${tks.filter((t) => !t.assignee).length} χωρίς ανάθεση</span></div>` : ''}</div>
  <section class="panel"><div class="panel-head"><h2>Μέλη <span class="faint num">${team.members.length || ''}</span></h2><button class="gold sm" id="tmNew">${ic('plus')}Νέο μέλος</button></div>
    <div id="tmList">${team.members.length ? [...act, ...team.members.filter((m) => !m.active)].map(row).join('') : `<div class="empty">${ic('team')}<b>Κανένα μέλος ακόμα.</b><p>Προσθέστε τον γιατρό, τους θεραπευτές και την υποδοχή. Μετά διαλέγετε ποιος έχει κάθε ραντεβού και κάθε εργασία.</p></div>`}</div>
    <p class="hint" style="margin-top:14px">Η λίστα είναι για οργάνωση. Για να συνδέεται ένα μέλος στο Astra Stars με δικό του λογαριασμό, ζητήστε το από την Astra.</p></section>`;
  $('tmNew').onclick = () => openMember(null, sv);
  $('tmList').onclick = (e) => { const b = e.target.closest('[data-edit]'); if (b) openMember(team.members.find((m) => m.id === b.dataset.edit), sv); };
}
function openMember(m, sv = [], after = viewTeam, all = team.members) {
  const c = state.clinic; let color = m?.color || SWATCHES[(all.length + 6) % SWATCHES.length];
  const has = new Set(m?.service_ids || []), list = sv.filter((s) => s.active || has.has(s.id));
  sheetShell(m ? 'Αλλαγή μέλους' : 'Νέο μέλος', '',
    `<label for="tmName">Ονοματεπώνυμο</label><input id="tmName" maxlength="120" placeholder="π.χ. Δρ. Μαρία Παππά" value="${esc(m?.name || '')}">
    <div class="grid2"><div><label for="tmTitle">Θέση</label><input id="tmTitle" maxlength="80" placeholder="π.χ. Γυναικολόγος" value="${esc(m?.title || '')}"></div>
    <div><label for="tmRole">Ρόλος</label><select id="tmRole">${Object.entries(TROLE).map(([k, l]) => `<option value="${k}" ${k === (m?.role || 'practitioner') ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div><label for="tmPhone">Τηλέφωνο</label><input id="tmPhone" inputmode="tel" maxlength="20" value="${esc(m?.phone || '')}"></div>
    <div><label for="tmEmail">Email</label><input id="tmEmail" type="email" maxlength="120" value="${esc(m?.email || '')}"></div></div>
    <label>Χρώμα</label><div class="swatches" id="tmSw">${SWATCHES.map((s) => `<button class="sw ${s === color ? 'on' : ''}" data-c="${s}" style="background:${s}" aria-label="Χρώμα ${s}"></button>`).join('')}</div>
    ${list.length ? `<label>Υπηρεσίες που κάνει</label><div class="tm-svcs" id="tmSvc">${list.map((s) => `<label class="tm-svc"><input type="checkbox" value="${s.id}" ${has.has(s.id) ? 'checked' : ''}>${esc(s.name)}</label>`).join('')}</div>` : ''}
    ${c.addons?.calendar ? `<label for="tmhMode">Ωράριο στο ημερολόγιο</label>${hoursBlock('tmh', m?.hours, 'Ίδιο με την κλινική', 'Δικό του ωράριο')}` : ''}
    <label for="tmNotes">Σημειώσεις</label><input id="tmNotes" maxlength="300" placeholder="π.χ. Τρίτη και Πέμπτη απόγευμα" value="${esc(m?.notes || '')}">
    ${m ? `<label class="switch big" style="margin-top:18px"><input type="checkbox" id="tmAct" ${m.active ? 'checked' : ''}>Ενεργό μέλος</label>` : ''}
    <div class="row" style="margin-top:18px"><button class="gold" id="tmGo" style="flex:1;min-height:50px">Αποθήκευση</button>${m ? '<button class="ghost" id="tmDel">Διαγραφή</button>' : ''}</div>`);
  if ($('tmhMode')) hoursWire('tmh');
  $('tmSw').onclick = (e) => { const b = e.target.closest('.sw'); if (!b) return; color = b.dataset.c; $('tmSw').querySelectorAll('.sw').forEach((x) => x.classList.toggle('on', x === b)); };
  $('tmGo').onclick = async () => {
    const name = $('tmName').value.trim(); if (!name) { toast('Γράψτε το ονοματεπώνυμο.', 'alert'); return $('tmName').focus(); }
    const email = $('tmEmail').value.trim(); if (email && !EMAIL_RE.test(email)) return toast('Το email δεν φαίνεται σωστό.', 'alert');
    const hr = $('tmhMode') ? hoursRead('tmh') : null; if (hr?.error) return toast(hr.error, 'alert');
    const v = { ...(hr ? { hours: hr.value } : {}), name, title: $('tmTitle').value.trim(), role: $('tmRole').value, phone: $('tmPhone').value.trim(), email, color, notes: $('tmNotes').value.trim(), service_ids: $('tmSvc') ? [...$('tmSvc').querySelectorAll('input:checked')].map((i) => i.value) : (m?.service_ids || []), ...(m ? { active: $('tmAct').checked } : {}) };
    $('tmGo').disabled = true;
    const { error } = m ? await sb.from('team_members').update(v).eq('id', m.id) : await sb.from('team_members').insert({ ...v, clinic_id: c.id });
    if (error) { $('tmGo').disabled = false; return toast(error.message, 'alert'); }
    if (m && m.name !== name && c.addons?.tasks) await sb.from('tasks').update({ assignee: name }).eq('clinic_id', c.id).eq('assignee', m.name).eq('status', 'open');
    $('sheet').close(); toast('Αποθηκεύτηκε.'); after();
  };
  if ($('tmDel')) $('tmDel').onclick = async () => {
    if ($('tmDel').dataset.armed !== '1') { $('tmDel').dataset.armed = '1'; $('tmDel').textContent = 'Πατήστε ξανά για διαγραφή'; return; }
    const { error } = await sb.from('team_members').delete().eq('id', m.id); if (error) return toast(error.message, 'alert');
    $('sheet').close(); toast('Το μέλος διαγράφηκε. Τα ραντεβού του έμειναν χωρίς ανάθεση.'); after();
  };
}

// ---------- Leads (πρόσθετο· μεταφορά από το ClinicBrain Medical OS) ----------
// Ενδιαφερόμενοι που δεν έχουν γίνει ακόμα πελάτες: στάδια επικοινωνίας, σημειώσεις, μετατροπή σε πελάτη και ραντεβού.
// Καταχώριση με το χέρι. Δεν στέλνει μηνύματα και δεν τραβά leads από διαφημίσεις ή φόρμες.
const LSTAGE = { new: ['Νέο', 'gold'], contacted: ['Σε επικοινωνία', ''], thinking: ['Το σκέφτεται', ''], callback: ['Να ξανακαλέσουμε', 'gold'], booked: ['Με ραντεβού', 'ok'], won: ['Έγινε πελάτης', 'ok'], lost: ['Χάθηκε', 'bad'] };
const LOPEN = ['new', 'contacted', 'thinking', 'callback', 'booked'];
const LSRC = { phone: 'Τηλέφωνο', walkin: 'Πέρασε από την κλινική', website: 'Ιστοσελίδα', facebook: 'Facebook', instagram: 'Instagram', google: 'Google', referral: 'Σύσταση', other: 'Άλλο' };
const ld = { view: 'open', leads: [], members: [], appts: {} };
const leadDue = (l) => LOPEN.includes(l.stage) && l.stage !== 'booked' && (l.stage === 'new' || (l.next_at && new Date(l.next_at) <= endOfToday()));
function endOfToday() { const e = new Date(); e.setHours(23, 59, 59, 999); return e; }
async function viewLeads() {
  const c = state.clinic;
  skyHead('Leads', 'Όσοι ενδιαφέρθηκαν και δεν έχουν γίνει ακόμα πελάτες: σε ποιο στάδιο είναι ο καθένας και ποιος θέλει τηλέφωνο σήμερα.');
  if (!c.addons?.leads) return lockedAddon('leads');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const [{ data: L, error }, { data: TM }] = await Promise.all([
    sb.from('leads').select('*').eq('clinic_id', c.id).order('created_at', { ascending: false }).limit(1000),
    c.addons?.team ? sb.from('team_members').select('id,name,active').eq('clinic_id', c.id).order('name') : Promise.resolve({ data: [] }),
  ]);
  if (state.tab !== 'leads' || state.clinic.id !== c.id) return;
  if (error) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσαν τα leads: ${esc(error.message)}</p></section>`; return; }
  ld.leads = L || []; ld.members = (TM || []).filter((m) => m.active); ld.appts = {};
  const apIds = ld.leads.filter((l) => l.stage === 'booked' && l.appointment_id).map((l) => l.appointment_id);
  if (apIds.length && c.addons?.calendar) { const { data: AP } = await sb.from('appointments').select('id,start_at,status').in('id', apIds); for (const a of AP || []) ld.appts[a.id] = a; if (state.tab !== 'leads' || state.clinic.id !== c.id) return; }
  const open = ld.leads.filter((l) => LOPEN.includes(l.stage)), due = open.filter(leadDue);
  const since = Date.now() - 30 * 86400000, closed = ld.leads.filter((l) => !LOPEN.includes(l.stage) && new Date(l.stage_at) >= since);
  const won = closed.filter((l) => l.stage === 'won'), pipe = open.reduce((s, l) => s + Number(l.value || 0), 0);
  const card = (l) => { const late = l.next_at && new Date(l.next_at) < new Date() && l.stage !== 'booked'; return `<button class="ld-card" data-id="${l.id}"><b>${esc(l.name)}</b>${l.interest ? `<span class="ld-what">${esc(l.interest)}</span>` : ''}
    <span class="tk-meta"><span class="chip">${LSRC[l.source]}</span>${l.value != null ? `<span class="chip">${eur(Number(l.value))}</span>` : ''}${l.next_at && l.stage !== 'booked' ? `<span class="chip ${late ? 'bad' : 'gold'}">${dueLabel(l.next_at)}</span>` : ''}${l.assignee ? `<span class="chip">${ic('contacts')}${esc(l.assignee)}</span>` : ''}${leadApChip(l)}</span>
    <small>${l.stage === 'new' ? 'Μπήκε ' + ago(l.created_at) : 'Στο στάδιο ' + ago(l.stage_at)}</small></button>`; };
  const rowC = (l) => `<div class="tk-row" data-id="${l.id}"><span class="tk-ic ${l.stage === 'lost' ? 'bad' : ''}">${ic(l.stage === 'won' ? 'check' : 'x')}</span><div class="tk-main"><b>${esc(l.name)}</b><small>${[l.interest, LSRC[l.source], l.stage === 'lost' && l.lost_reason ? 'Λόγος: ' + l.lost_reason : '', dm(l.stage_at)].filter(Boolean).map(esc).join(' · ')}</small></div><div class="tk-acts"><button class="ghost sm">Άνοιγμα</button></div></div>`;
  const list = ld.view === 'open' ? null : ld.leads.filter((l) => l.stage === ld.view);
  const body = ld.view === 'open'
    ? (open.length ? `<div class="ld-board">${LOPEN.map((s) => { const items = open.filter((l) => l.stage === s).sort((a, b) => String(a.next_at || '9').localeCompare(String(b.next_at || '9'))); return `<div class="ld-col"><h3>${LSTAGE[s][0]} <span class="faint num">${items.length}</span></h3>${items.map(card).join('') || '<p class="ld-none">Κανένας</p>'}</div>`; }).join('')}</div>`
      : `<div class="empty">${ic('leads')}<b>Κανένας ενδιαφερόμενος ακόμα.</b><p>Κάθε φορά που κάποιος παίρνει τηλέφωνο ή γράφει και δεν κλείνει αμέσως ραντεβού, περάστε τον εδώ με το «Νέο lead». Έτσι δεν ξεχνιέται κανείς.</p></div>`)
    : (list.length ? list.map(rowC).join('') : `<div class="empty">${ic('leads')}<b>${ld.view === 'won' ? 'Κανείς δεν έγινε πελάτης ακόμα.' : 'Κανένα χαμένο lead.'}</b></div>`);
  $('view').innerHTML = `<div class="tiles">
    <div class="tile ${due.length ? 'warn' : ''}"><span class="lb">Θέλουν τηλέφωνο σήμερα</span><b class="v">${due.length}</b><span class="d">${due.length ? `${open.filter((l) => l.stage === 'new').length} νέα χωρίς επικοινωνία` : 'κανείς δεν περιμένει'}</span></div>
    <div class="tile"><span class="lb">Ανοιχτά leads</span><b class="v">${open.length}</b><span class="d">${pipe ? eur(pipe) + ' εκτιμώμενη αξία' : 'χωρίς εκτίμηση αξίας'}</span></div>
    <div class="tile"><span class="lb">Με ραντεβού</span><b class="v">${open.filter((l) => l.stage === 'booked').length}</b><span class="d">περιμένουν να έρθουν</span></div>
    <div class="tile"><span class="lb">Έγιναν πελάτες, 30 ημέρες</span><b class="v">${won.length}</b><span class="d">${closed.length ? `${Math.round((won.length / closed.length) * 100)}% από όσα έκλεισαν` : 'κανένα κλεισμένο ακόμα'}</span></div></div>
  <section class="panel"><div class="panel-head"><div class="chips" id="ldChips">${[['open', 'Ανοιχτά', open.length], ['won', 'Έγιναν πελάτες', ld.leads.filter((l) => l.stage === 'won').length], ['lost', 'Χάθηκαν', ld.leads.filter((l) => l.stage === 'lost').length]].map(([k, l, n]) => `<button data-f="${k}" class="${ld.view === k ? 'on' : ''}">${l} <span class="n">${n}</span></button>`).join('')}</div>
    <button class="gold sm" id="ldNew">${ic('plus')}Νέο lead</button></div><div id="ldBody">${body}</div></section>`;
  $('ldChips').onclick = (e) => { const b = e.target.closest('button[data-f]'); if (b) { ld.view = b.dataset.f; viewLeads(); } };
  $('ldNew').onclick = () => openLeadForm(null);
  $('ldBody').onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) openLead(ld.leads.find((l) => l.id === b.dataset.id)); };
}
const leadWho = () => state.user.email;
function leadApChip(l) {
  const a = l.stage === 'booked' ? ld.appts[l.appointment_id] : null; if (!a) return '';
  if (a.status === 'completed') return '<span class="chip ok">Ήρθε στο ραντεβού</span>';
  if (a.status === 'no_show' || a.status === 'cancelled') return `<span class="chip bad">${AST[a.status][0]}</span>`;
  return `<span class="chip ${new Date(a.start_at) < new Date() ? 'bad' : 'ok'}">${ic('calendar')}${dm(a.start_at)} ${hm(a.start_at)}</span>`;
}
async function leadEvent(l, kind, body) { return sb.from('lead_events').insert({ clinic_id: l.clinic_id, lead_id: l.id, kind, body, created_name: leadWho() }); }
function openLeadForm(l) {
  const c = state.clinic, names = ld.members.map((m) => m.name);
  sheetShell(l ? 'Αλλαγή στοιχείων' : 'Νέο lead', l ? '' : 'Κάποιος που ενδιαφέρθηκε και δεν έχει κλείσει ακόμα ραντεβού.',
    `<label for="ldName">Ονοματεπώνυμο</label><input id="ldName" maxlength="120" placeholder="π.χ. Μαρία Παπαδοπούλου" value="${esc(l?.name || '')}">
    <div class="grid2"><div><label for="ldPhone">Τηλέφωνο</label><input id="ldPhone" inputmode="tel" maxlength="20" placeholder="69Χ ΧΧΧ ΧΧΧΧ" value="${esc(prettyPhone(l?.phone || ''))}"></div>
    <div><label for="ldEmail">Email</label><input id="ldEmail" type="email" maxlength="120" value="${esc(l?.email || '')}"></div>
    <div><label for="ldSrc">Από πού ήρθε</label><select id="ldSrc">${Object.entries(LSRC).map(([k, v]) => `<option value="${k}" ${k === (l?.source || 'phone') ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div><label for="ldVal">Εκτιμώμενη αξία (€)</label><input id="ldVal" inputmode="decimal" placeholder="Προαιρετικά" value="${l?.value ?? ''}"></div></div>
    <label for="ldWhat">Τι ζήτησε</label><input id="ldWhat" maxlength="200" placeholder="π.χ. Laser αποτρίχωση, πρώτη επίσκεψη" value="${esc(l?.interest || '')}">
    ${names.length || l?.assignee ? `<label for="ldWho">Ποιος το έχει</label><select id="ldWho"><option value="">Κανένας</option>${[...new Set([...names, ...(l?.assignee ? [l.assignee] : [])])].map((nm) => `<option ${nm === l?.assignee ? 'selected' : ''}>${esc(nm)}</option>`).join('')}</select>` : ''}
    ${l ? '' : `<label for="ldNote">Σημείωση</label><textarea id="ldNote" placeholder="Τι είπε, τι τον ενδιαφέρει, τι τον κρατά"></textarea>`}
    <button class="gold" id="ldGo" style="width:100%;margin-top:18px;min-height:50px">${l ? 'Αποθήκευση' : 'Καταχώριση'}</button>`);
  $('ldGo').onclick = async () => {
    const name = $('ldName').value.trim(); if (!name) { toast('Γράψτε το όνομα.', 'alert'); return $('ldName').focus(); }
    const rawPh = $('ldPhone').value.trim(), phone = rawPh ? normPhone(rawPh) : '';
    if (rawPh && !/^\+\d{10,15}$/.test(phone)) { toast('Το τηλέφωνο δεν φαίνεται σωστό.', 'alert'); return $('ldPhone').focus(); }
    const email = $('ldEmail').value.trim(); if (email && !EMAIL_RE.test(email)) return toast('Το email δεν φαίνεται σωστό.', 'alert');
    const vr = String($('ldVal').value).replace(',', '.').trim(), value = vr === '' ? null : Math.max(0, Number(vr) || 0);
    const v = { name, phone, email, source: $('ldSrc').value, interest: $('ldWhat').value.trim(), value, ...($('ldWho') ? { assignee: $('ldWho').value } : {}) };
    $('ldGo').disabled = true;
    if (l) { const { error } = await sb.from('leads').update(v).eq('id', l.id); if (error) { $('ldGo').disabled = false; return toast(error.message, 'alert'); } Object.assign(l, v); toast('Αποθηκεύτηκε.'); if (state.tab === 'leads') viewLeads(); return openLead(l); }
    const { data, error } = await sb.from('leads').insert({ ...v, clinic_id: c.id, created_name: leadWho() }).select().single();
    if (error) { $('ldGo').disabled = false; return toast(error.message, 'alert'); }
    const note = $('ldNote').value.trim(); await leadEvent(data, 'created', note);
    $('sheet').close(); toast('Το lead μπήκε.'); ld.view = 'open'; if (state.tab === 'leads') viewLeads();
  };
}
async function leadContact(l) { // ο ενδιαφερόμενος γίνεται πελάτης (ή βρίσκεται ο ήδη υπάρχων με το ίδιο τηλέφωνο)
  if (l.contact_id) { const { data } = await sb.from('contacts').select('id,name,phone').eq('id', l.contact_id).maybeSingle(); if (data) return data; }
  if (!l.phone) throw new Error('Για να γίνει πελάτης χρειάζεται τηλέφωνο. Προσθέστε το από το «Στοιχεία».');
  const { data: ex } = await sb.from('contacts').select('id,name,phone').eq('clinic_id', l.clinic_id).eq('phone', l.phone).maybeSingle();
  if (ex) return ex;
  const { data, error } = await sb.from('contacts').insert({ clinic_id: l.clinic_id, name: l.name, phone: l.phone, email: l.email || '', source: 'lead' }).select('id,name,phone').single();
  if (error) throw error; return data;
}
async function openLead(l) {
  if (!l) return;
  const c = state.clinic, closed = !LOPEN.includes(l.stage);
  sheetShell(esc(l.name), `${LSRC[l.source]}${l.interest ? ' · ' + esc(l.interest) : ''}`,
    `<div class="ld-facts">${l.phone ? `<a class="chip" href="tel:${esc(l.phone)}">${ic('phone')}${esc(prettyPhone(l.phone))}</a>` : '<span class="chip">Χωρίς τηλέφωνο</span>'}${l.email ? `<span class="chip">${ic('mail')}${esc(l.email)}</span>` : ''}${l.value != null ? `<span class="chip">${eur(Number(l.value))}</span>` : ''}${l.assignee ? `<span class="chip">${ic('contacts')}${esc(l.assignee)}</span>` : ''}<span class="chip ${LSTAGE[l.stage][1]}">${LSTAGE[l.stage][0]}</span><button class="ghost sm" id="ldEdit">Στοιχεία</button></div>
    ${closed ? `${l.stage === 'lost' && l.lost_reason ? `<p class="soft" style="margin-top:12px">Λόγος: ${esc(l.lost_reason)}</p>` : ''}<div class="row" style="margin-top:14px">${l.stage === 'won' && l.contact_id && c.addons?.records ? '<button class="ghost" id="ldCard">Καρτέλα πελάτη</button>' : ''}<button class="ghost" id="ldReopen">Άνοιγμα ξανά</button></div>`
      : `<label>Στάδιο</label><div class="chips" id="ldStage">${LOPEN.filter((s) => s !== 'booked' || l.stage === 'booked').map((s) => `<button data-s="${s}" class="${s === l.stage ? 'on' : ''}">${LSTAGE[s][0]}</button>`).join('')}</div>
      <div class="grid2" id="ldNextBox"><div><label for="ldNextD">Επόμενη επικοινωνία</label><input id="ldNextD" type="date" value="${l.next_at ? dISO(new Date(l.next_at)) : ''}"></div><div><label for="ldNextT">Ώρα</label><input id="ldNextT" type="time" step="300" value="${l.next_at ? hm(l.next_at) : ''}"></div></div>
      <div class="row" style="margin-top:16px">${c.addons?.calendar ? `<button class="gold" id="ldBook" style="flex:1;min-height:46px">${ic('calendar')}Κλείσιμο ραντεβού</button>` : ''}<button class="${c.addons?.calendar ? 'ghost' : 'gold'}" id="ldWon" style="${c.addons?.calendar ? '' : 'flex:1;min-height:46px'}">${ic('check')}Έγινε πελάτης</button><button class="ghost" id="ldLost">Χάθηκε</button></div>
      <div id="ldLostBox" class="hide"><label for="ldWhy">Γιατί χάθηκε</label><input id="ldWhy" maxlength="200" placeholder="π.χ. Τιμή, πήγε αλλού, δεν απαντά"><button class="ghost" id="ldLostGo" style="margin-top:10px">Σημείωση ως χαμένο</button></div>`}
    <label for="ldNoteNew" style="margin-top:20px">Ιστορικό επικοινωνίας</label>
    <div class="row" style="flex-wrap:nowrap;align-items:stretch"><input id="ldNoteNew" maxlength="2000" placeholder="π.χ. Μίλησα, θα το δει με τον σύζυγο" style="flex:1"><button class="ghost" id="ldNoteGo">Προσθήκη</button></div>
    <div id="ldLog" class="ld-log"><div class="skel" style="height:60px"></div></div>`);
  const refresh = () => { if (state.tab === 'leads') viewLeads(); };
  const upd = async (v, ev, msg) => {
    const { error } = await sb.from('leads').update(v).eq('id', l.id); if (error) { toast(error.message, 'alert'); return false; }
    Object.assign(l, v); if (ev) await leadEvent(l, ev[0], ev[1]); if (msg) toast(msg); refresh(); return true;
  };
  const log = async () => {
    const { data } = await sb.from('lead_events').select('*').eq('lead_id', l.id).order('created_at', { ascending: false }).limit(100);
    if (!$('ldLog')) return;
    const K = { created: 'Καταχωρίστηκε', stage: 'Στάδιο', note: 'Σημείωση', call: 'Κλήση', converted: 'Μετατροπή' };
    $('ldLog').innerHTML = (data || []).map((e) => `<div class="ld-ev"><b>${K[e.kind]}${e.body ? ': ' : ''}</b>${esc(e.body)}<small>${dm(e.created_at)} ${hm(e.created_at)}${e.created_name ? ' · ' + esc(e.created_name) : ''}</small></div>`).join('') || '<p class="hint">Καμία κίνηση ακόμα.</p>';
  };
  log();
  $('ldEdit').onclick = () => openLeadForm(l);
  $('ldNoteGo').onclick = async () => { const t = $('ldNoteNew').value.trim(); if (!t) return $('ldNoteNew').focus(); const { error } = await leadEvent(l, 'note', t); if (error) return toast(error.message, 'alert'); $('ldNoteNew').value = ''; log(); };
  $('ldNoteNew').onkeydown = (e) => { if (e.key === 'Enter') $('ldNoteGo').click(); };
  if (closed) {
    $('ldReopen').onclick = async () => { if (await upd({ stage: 'contacted', lost_reason: '' }, ['stage', 'Άνοιξε ξανά'], 'Το lead άνοιξε ξανά.')) { ld.view = 'open'; refresh(); openLead(l); } };
    if ($('ldCard')) $('ldCard').onclick = () => { $('sheet').close(); openPatient(l.contact_id); };
    return;
  }
  const nextAt = () => { const d = $('ldNextD').value; if (!d) return null; const x = new Date(`${d}T${$('ldNextT').value || '10:00'}`); return isNaN(x) ? null : x.toISOString(); };
  const saveNext = async () => { const n = nextAt(); if (n === l.next_at) return; if (await upd({ next_at: n }, ['note', n ? `Επόμενη επικοινωνία ${dm(n)} ${hm(n)}` : 'Χωρίς επόμενη επικοινωνία'])) log(); };
  $('ldNextD').onchange = saveNext; $('ldNextT').onchange = saveNext;
  $('ldStage').onclick = async (e) => {
    const b = e.target.closest('button[data-s]'); if (!b || b.dataset.s === l.stage) return;
    if (b.dataset.s === 'callback' && !nextAt()) { toast('Βάλτε πρώτα πότε να ξανακαλέσουμε.', 'alert'); return $('ldNextD').focus(); }
    if (await upd({ stage: b.dataset.s }, ['stage', LSTAGE[b.dataset.s][0]])) { $('ldStage').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); log(); }
  };
  $('ldLost').onclick = () => { $('ldLostBox').classList.toggle('hide'); $('ldWhy').focus(); };
  $('ldLostGo').onclick = async () => { const why = $('ldWhy').value.trim(); if (await upd({ stage: 'lost', lost_reason: why, next_at: null }, ['stage', 'Χάθηκε' + (why ? ': ' + why : '')], 'Σημειώθηκε ως χαμένο.')) $('sheet').close(); };
  $('ldWon').onclick = async () => {
    $('ldWon').disabled = true;
    try { const k = await leadContact(l); if (await upd({ stage: 'won', contact_id: k.id, next_at: null }, ['converted', 'Έγινε πελάτης'], 'Μπήκε στους Πελάτες.')) $('sheet').close(); }
    catch (e) { toast(e.message || 'Δεν έγινε η μετατροπή.', 'alert'); }
    if ($('ldWon')) $('ldWon').disabled = false;
  };
  if ($('ldBook')) $('ldBook').onclick = async () => {
    $('ldBook').disabled = true;
    try {
      const k = l.phone ? await leadContact(l) : null;
      if (!cal.services.length) { const { data } = await sb.from('services').select('*').eq('clinic_id', c.id).order('name'); cal.services = data || []; }
      openApptForm(null, { contact: k || { name: l.name, phone: '' }, onSaved: async (ap) => {
        await sb.from('leads').update({ stage: 'booked', appointment_id: ap.id, contact_id: k?.id || l.contact_id || null, next_at: null }).eq('id', l.id);
        await leadEvent(l, 'converted', `Ραντεβού ${dm(ap.start_at)} ${hm(ap.start_at)}`);
      } });
    } catch (e) { toast(e.message || 'Δεν άνοιξε το ραντεβού.', 'alert'); if ($('ldBook')) $('ldBook').disabled = false; }
  };
}

// ---------- Λογιστήριο (πρόσθετο· μεταφορά από το ClinicBrain Medical OS) ----------
// Έξοδα με κατηγορίες, έσοδα (αποδείξεις του πρόσθετου «Αποδείξεις» + χειροκίνητες καταχωρίσεις), εικόνα μήνα και αρχείο για τον λογιστή.
// Δεν εκδίδει και δεν διαβιβάζει παραστατικά, και δεν στέλνει email: το αρχείο κατεβαίνει στη συσκευή.
const XCATS = ['Αναλώσιμα', 'Στέγαση', 'Τηλεπικοινωνίες', 'Διαφήμιση', 'Εξοπλισμός', 'Μισθοδοσία', 'Λογιστικά & νομικά', 'Φόροι & εισφορές', 'Λοιπά'];
const XRULES = [
  ['Αναλώσιμα', ['αναλωσιμ', 'αναλώσιμ', 'γάντια', 'γαντια', 'μάσκες', 'μασκες', 'φαρμακ', 'ιατρικ', 'υγειονομικ', 'καθαρισ', 'χαρτικ', 'γραφικ']],
  ['Στέγαση', ['ενοίκιο', 'ενοικιο', 'στέγασ', 'στεγασ', 'κοινόχρηστ', 'κοινοχρηστ', 'δεη', 'ρεύμα', 'ρευμα', 'εύδαπ', 'ευδαπ', 'ύδρευσ', 'υδρευσ', 'θέρμανσ', 'θερμανσ', 'ηλεκτρ']],
  ['Τηλεπικοινωνίες', ['τηλεφων', 'κινητ', 'internet', 'ίντερνετ', 'cosmote', 'vodafone', 'nova', 'wind', 'σταθερ', 'τηλεπικοιν']],
  ['Διαφήμιση', ['διαφήμισ', 'διαφημισ', 'meta', 'facebook', 'instagram', 'google', 'ads', 'προβολ', 'marketing', 'μάρκετινγκ']],
  ['Εξοπλισμός', ['εξοπλισμ', 'μηχάνημα', 'μηχανημα', 'συσκευ', 'υπολογιστ', 'laptop', 'κρεβάτι', 'κρεβατι', 'έπιπλ', 'επιπλ', 'εκτυπωτ']],
  ['Μισθοδοσία', ['μισθοδοσ', 'μισθ', 'αμοιβ', 'προσωπικ']],
  ['Λογιστικά & νομικά', ['λογιστ', 'δικηγορ', 'συμβολαιογρ', 'νομικ']],
  ['Φόροι & εισφορές', ['εφκα', 'ασφαλιστικ', 'εισφορ', 'φόρο', 'φορο', 'ααδε', 'ενφια', 'τέλος επιτηδ', 'φπα']],
];
function expenseGuess(vendor = '', doc = '') { const hay = `${vendor} ${doc}`.toLowerCase(); if (!hay.trim()) return ''; for (const [n, ws] of XRULES) if (ws.some((w) => hay.includes(w))) return n; return 'Λοιπά'; }
const PAYX = { ...PAY, other: 'Άλλο' };
const MONTHS_EL = ['Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος', 'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος'];
const acc = { tab: 'expenses', ym: dISO(new Date()).slice(0, 7), expenses: [], incomes: [], receipts: [] };
const num2 = (v) => { let s = String(v ?? '').trim().replace(/\s|€/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return s === '' ? NaN : Number(s); };
const dShort = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${Number(d)}/${Number(m)}/${y.slice(2)}`; };
function accRange() { const [y, m] = acc.ym.split('-').map(Number); const from = `${acc.ym}-01`, end = new Date(y, m, 0); return { y, m, from, to: dISO(end), fromTs: new Date(y, m - 1, 1).toISOString(), toTs: new Date(y, m, 1).toISOString() }; }
async function viewAccounting() {
  const c = state.clinic;
  skyHead('Λογιστήριο', 'Τι μπήκε, τι βγήκε και τι μένει κάθε μήνα, με τα έξοδα ανά κατηγορία και ένα αρχείο έτοιμο για τον λογιστή.');
  if (!c.addons?.accounting) return lockedAddon('accounting');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const R = accRange();
  const [{ data: X, error }, { data: I, error: e2 }, { data: RC }] = await Promise.all([
    sb.from('expenses').select('*').eq('clinic_id', c.id).gte('expense_date', R.from).lte('expense_date', R.to).order('expense_date', { ascending: false }).limit(2000),
    sb.from('incomes').select('*').eq('clinic_id', c.id).gte('income_date', R.from).lte('income_date', R.to).order('income_date', { ascending: false }).limit(2000),
    c.addons?.receipts ? sb.from('receipts').select('id,number,kind,issued_at,customer_name,counterpart_name,description,net,vat,gross,payment_method,env,mydata_status').eq('clinic_id', c.id).eq('status', 'issued').gte('issued_at', R.fromTs).lt('issued_at', R.toTs).order('issued_at', { ascending: false }).limit(2000) : Promise.resolve({ data: [] }),
  ]);
  if (state.tab !== 'accounting' || state.clinic.id !== c.id) return;
  if (error || e2) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσε το λογιστήριο: ${esc((error || e2).message)}</p></section>`; return; }
  acc.expenses = X || []; acc.incomes = I || []; acc.receipts = RC || [];
  const sum = (a, f) => a.reduce((s, r) => s + Number(f(r) || 0), 0);
  const inc = sum(acc.incomes, (r) => r.amount) + sum(acc.receipts, (r) => r.gross), incVat = sum(acc.incomes, (r) => r.vat_amount) + sum(acc.receipts, (r) => r.vat);
  const exp = sum(acc.expenses, (r) => r.amount), expVat = sum(acc.expenses, (r) => r.vat_amount), res = inc - exp, vat = incVat - expVat;
  const unsorted = acc.expenses.filter((x) => !x.category);
  const cats = [...XCATS.map((n) => [n, sum(acc.expenses.filter((x) => x.category === n), (r) => r.amount)]), ['Αταξινόμητα', sum(unsorted, (r) => r.amount)]].filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]);
  const xRow = (x) => { const g = x.category ? '' : expenseGuess(x.vendor, x.document_ref); return `<div class="ac-row ${x.category ? '' : 'un'}" data-x="${x.id}"><time>${dShort(x.expense_date)}</time><div class="tk-main"><b>${esc(x.vendor)}</b><small>${[x.document_ref || 'Χωρίς παραστατικό', PAYX[x.payment_method], x.notes].filter(Boolean).map(esc).join(' · ')}</small>${g ? `<button class="ghost sm ac-g" data-guess="${g}">Πρόταση: ${g}</button>` : ''}</div>
    <select class="ac-cat" aria-label="Κατηγορία για ${esc(x.vendor)}"><option value="">Χωρίς κατηγορία</option>${XCATS.map((n) => `<option ${n === x.category ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <b class="num ac-amt">${eur(Number(x.amount))}</b><button class="ghost sm" data-edit>Αλλαγή</button></div>`; };
  const iRows = [...acc.receipts.map((r) => ({ d: r.issued_at, t: r.customer_name || r.counterpart_name || 'Πελάτης', s: `${r.kind === 'invoice' ? 'Τιμολόγιο' : 'Απόδειξη'} ${r.number} · ${r.description}${r.env !== 'production' ? ' · δοκιμαστικό περιβάλλον' : ''}`, a: r.gross, rc: 1 })), ...acc.incomes.map((r) => ({ d: r.income_date, t: r.description, s: [r.customer_name, r.document_ref || 'Χωρίς παραστατικό', PAYX[r.payment_method]].filter(Boolean).join(' · '), a: r.amount, id: r.id }))].sort((a, b) => String(b.d).localeCompare(String(a.d)));
  const body = acc.tab === 'expenses'
    ? `${unsorted.length ? `<p class="ac-warn">${ic('alert')}<span><b>${unsorted.length} ${unsorted.length === 1 ? 'έξοδο χωρίς κατηγορία' : 'έξοδα χωρίς κατηγορία'}.</b> Βάλτε κατηγορία πριν δώσετε το αρχείο στον λογιστή.</span></p>` : ''}${acc.expenses.length ? acc.expenses.map(xRow).join('') : `<div class="empty">${ic('ledger')}<b>Κανένα έξοδο αυτόν τον μήνα.</b><p>Περάστε κάθε τιμολόγιο ή λογαριασμό με το «Νέο έξοδο». Η κατηγορία προτείνεται από το όνομα του προμηθευτή.</p></div>`}`
    : acc.tab === 'incomes'
      ? `${iRows.length ? iRows.map((r) => `<div class="ac-row" ${r.id ? `data-i="${r.id}"` : ''}><time>${dShort(r.d)}</time><div class="tk-main"><b>${esc(r.t)}</b><small>${esc(r.s)}</small></div>${r.rc ? '<span class="chip">Από τις Αποδείξεις</span>' : ''}<b class="num ac-amt">${eur(Number(r.a))}</b>${r.id ? '<button class="ghost sm" data-edit>Αλλαγή</button>' : ''}</div>`).join('') : `<div class="empty">${ic('ledger')}<b>Κανένα έσοδο αυτόν τον μήνα.</b><p>${c.addons?.receipts ? 'Οι αποδείξεις που εκδίδετε εμφανίζονται εδώ μόνες τους. Με το «Νέο έσοδο» περνάτε ό,τι εισπράξατε με άλλο παραστατικό.' : 'Περάστε τις εισπράξεις με το «Νέο έσοδο». Με το πρόσθετο «Αποδείξεις & myDATA» οι αποδείξεις μπαίνουν εδώ μόνες τους.'}</p></div>`}`
      : `<div class="ac-check"><div class="${iRows.length ? 'ok' : ''}">${ic(iRows.length ? 'check' : 'alert')}<span><b>Έσοδα μήνα</b><small>${iRows.length} ${iRows.length === 1 ? 'εγγραφή' : 'εγγραφές'}, ${eur(inc)}</small></span></div>
        <div class="${acc.expenses.length && !unsorted.length ? 'ok' : ''}">${ic(acc.expenses.length && !unsorted.length ? 'check' : 'alert')}<span><b>Έξοδα με κατηγορία</b><small>${acc.expenses.length - unsorted.length} από ${acc.expenses.length}${unsorted.length ? ' · βάλτε κατηγορία στα υπόλοιπα' : ''}</small></span></div>
        ${c.addons?.receipts ? (() => { const p = acc.receipts.filter((r) => r.mydata_status !== 'sent').length; return `<div class="${p ? '' : 'ok'}">${ic(p ? 'alert' : 'check')}<span><b>Διαβίβαση αποδείξεων</b><small>${p ? `${p} χωρίς διαβίβαση στο myDATA` : 'όλες οι αποδείξεις του μήνα έχουν διαβιβαστεί'}</small></span></div>`; })() : ''}</div>
        <p class="soft" style="margin:14px 0">Ένα αρχείο με όλα τα έσοδα και τα έξοδα του μήνα, που ανοίγει κατευθείαν στο Excel. Κατεβαίνει στη συσκευή σας και το στέλνετε εσείς στον λογιστή.</p>
        <button class="gold" id="acCsv" ${iRows.length + acc.expenses.length ? '' : 'disabled'}>${ic('download')}Λήψη αρχείου ${MONTHS_EL[R.m - 1]} ${R.y}</button>`;
  $('view').innerHTML = `<div class="ac-month"><button class="ghost sm" id="acPrev" aria-label="Προηγούμενος μήνας">‹</button><b>${MONTHS_EL[R.m - 1]} ${R.y}</b><button class="ghost sm" id="acNext" aria-label="Επόμενος μήνας" ${acc.ym >= dISO(new Date()).slice(0, 7) ? 'disabled' : ''}>›</button></div>
  <div class="tiles">
    <div class="tile"><span class="lb">Έσοδα</span><b class="v">${eur(inc)}</b><span class="d">${acc.receipts.length} αποδείξεις, ${acc.incomes.length} άλλες εγγραφές</span></div>
    <div class="tile"><span class="lb">Έξοδα</span><b class="v">${eur(exp)}</b><span class="d">${acc.expenses.length} ${acc.expenses.length === 1 ? 'παραστατικό' : 'παραστατικά'}</span></div>
    <div class="tile ${res < 0 ? 'warn' : ''}"><span class="lb">Αποτέλεσμα</span><b class="v">${eur(res)}</b><span class="d">έσοδα μείον έξοδα, με ΦΠΑ</span></div>
    <div class="tile"><span class="lb">ΦΠΑ μήνα</span><b class="v">${eur(vat)}</b><span class="d">${eur(incVat)} εισπράξεων − ${eur(expVat)} εξόδων</span></div></div>
  <div class="ac-grid"><section class="panel"><div class="panel-head"><div class="seg" id="acSeg">${[['expenses', 'Έξοδα'], ['incomes', 'Έσοδα'], ['file', 'Για τον λογιστή']].map(([k, l]) => `<button data-k="${k}" class="${acc.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><span style="flex:1"></span>
    ${acc.tab === 'incomes' ? `<button class="gold sm" id="acNewI">${ic('plus')}Νέο έσοδο</button>` : `<button class="gold sm" id="acNewX">${ic('plus')}Νέο έξοδο</button>`}</div><div id="acBody">${body}</div></section>
  <section class="panel"><h2 style="font-size:17px">Έξοδα ανά κατηγορία</h2>${cats.length ? `<div class="ac-cats">${cats.map(([n, s]) => `<div class="${n === 'Αταξινόμητα' ? 'un' : ''}"><span>${n}</span><b class="num">${eur(s)}</b><i style="width:${Math.max(3, Math.round((s / exp) * 100))}%"></i></div>`).join('')}</div>` : '<p class="hint" style="margin-top:10px">Δεν υπάρχουν έξοδα αυτόν τον μήνα.</p>'}</section></div>`;
  const shift = (n) => { const d = new Date(R.y, R.m - 1 + n, 1); acc.ym = dISO(d).slice(0, 7); viewAccounting(); };
  $('acPrev').onclick = () => shift(-1); $('acNext').onclick = () => shift(1);
  $('acSeg').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { acc.tab = b.dataset.k; viewAccounting(); } };
  if ($('acNewX')) $('acNewX').onclick = () => openLedger('x', null); if ($('acNewI')) $('acNewI').onclick = () => openLedger('i', null);
  if ($('acCsv')) $('acCsv').onclick = () => accCsv(R);
  $('acBody').onclick = (e) => {
    const rx = e.target.closest('[data-x]'), ri = e.target.closest('[data-i]');
    if (rx && e.target.closest('[data-guess]')) return setCat(rx.dataset.x, e.target.closest('[data-guess]').dataset.guess);
    if (rx && e.target.closest('[data-edit]')) return openLedger('x', acc.expenses.find((x) => x.id === rx.dataset.x));
    if (ri && e.target.closest('[data-edit]')) return openLedger('i', acc.incomes.find((x) => x.id === ri.dataset.i));
  };
  $('acBody').onchange = (e) => { const s = e.target.closest('.ac-cat'), rx = e.target.closest('[data-x]'); if (s && rx) setCat(rx.dataset.x, s.value); };
}
async function setCat(id, category) { const { error } = await sb.from('expenses').update({ category }).eq('id', id); if (error) return toast(error.message, 'alert'); toast(category ? `Κατηγορία: ${category}` : 'Χωρίς κατηγορία'); viewAccounting(); }
function openLedger(k, r) { // k: 'x' έξοδο, 'i' έσοδο
  const c = state.clinic, X = k === 'x', today = dISO(new Date()); let touched = !!r;
  sheetShell(r ? (X ? 'Αλλαγή εξόδου' : 'Αλλαγή εσόδου') : (X ? 'Νέο έξοδο' : 'Νέο έσοδο'), X ? '' : 'Για εισπράξεις που δεν βγήκαν από τις Αποδείξεις του Astra Stars.',
    `<label for="lgName">${X ? 'Προμηθευτής' : 'Περιγραφή'}</label><input id="lgName" maxlength="${X ? 160 : 200}" placeholder="${X ? 'π.χ. Ιατρικά αναλώσιμα ΑΕ' : 'π.χ. Εισπράξεις ημέρας, συνεργασία με ασφαλιστική'}" value="${esc((X ? r?.vendor : r?.description) || '')}">
    <div class="grid2"><div><label for="lgAmt">Ποσό με ΦΠΑ (€)</label><input id="lgAmt" inputmode="decimal" placeholder="0,00" value="${r ? String(r.amount).replace('.', ',') : ''}"></div>
    <div><label for="lgVat">Από αυτά ΦΠΑ (€)</label><input id="lgVat" inputmode="decimal" placeholder="0,00" value="${r && Number(r.vat_amount) ? String(r.vat_amount).replace('.', ',') : ''}"></div>
    <div><label for="lgDate">Ημερομηνία</label><input id="lgDate" type="date" max="${today}" value="${(X ? r?.expense_date : r?.income_date) || (acc.ym === today.slice(0, 7) ? today : accRange().to)}"></div>
    <div><label for="lgDoc">Παραστατικό</label><input id="lgDoc" maxlength="80" placeholder="π.χ. ΤΙΜ-1042" value="${esc(r?.document_ref || '')}"></div>
    <div><label for="lgPay">Τρόπος πληρωμής</label><select id="lgPay">${Object.entries(PAYX).map(([p, l]) => `<option value="${p}" ${p === (r?.payment_method || (X ? 'transfer' : 'cash')) ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${X ? `<div><label for="lgCat">Κατηγορία</label><select id="lgCat"><option value="">Χωρίς κατηγορία</option>${XCATS.map((n) => `<option ${n === r?.category ? 'selected' : ''}>${n}</option>`).join('')}</select></div>` : `<div><label for="lgWho">Πελάτης (προαιρετικά)</label><input id="lgWho" maxlength="120" value="${esc(r?.customer_name || '')}"></div>`}</div>
    ${X ? `<p class="hint" id="lgHint">${r ? '' : 'Η κατηγορία προτείνεται από το όνομα του προμηθευτή.'}</p><label for="lgNotes">Σημείωση</label><input id="lgNotes" maxlength="300" value="${esc(r?.notes || '')}">` : ''}
    <div class="row" style="margin-top:18px"><button class="gold" id="lgGo" style="flex:1;min-height:50px">Αποθήκευση</button>${r ? '<button class="ghost" id="lgDel">Διαγραφή</button>' : ''}</div>`);
  if (X) {
    $('lgCat').onchange = () => { touched = true; };
    const g = () => { if (touched) return; const n = expenseGuess($('lgName').value, $('lgDoc').value); $('lgCat').value = n; $('lgHint').textContent = n ? `Πρόταση: ${n}. Αλλάξτε την αν χρειάζεται.` : 'Η κατηγορία προτείνεται από το όνομα του προμηθευτή.'; };
    $('lgName').oninput = g; $('lgDoc').oninput = g;
  }
  const T = X ? 'expenses' : 'incomes';
  $('lgGo').onclick = async () => {
    const name = $('lgName').value.trim(); if (!name) { toast(X ? 'Γράψτε τον προμηθευτή.' : 'Γράψτε την περιγραφή.', 'alert'); return $('lgName').focus(); }
    const amount = num2($('lgAmt').value); if (!(amount >= 0)) { toast('Γράψτε ένα έγκυρο ποσό.', 'alert'); return $('lgAmt').focus(); }
    const vr = num2($('lgVat').value), vat = isNaN(vr) ? 0 : vr; if (vat < 0 || vat > amount) { toast('Ο ΦΠΑ δεν μπορεί να είναι μεγαλύτερος από το ποσό.', 'alert'); return $('lgVat').focus(); }
    const date = $('lgDate').value || today;
    const v = X ? { vendor: name, amount, vat_amount: vat, expense_date: date, document_ref: $('lgDoc').value.trim(), payment_method: $('lgPay').value, category: $('lgCat').value, notes: $('lgNotes').value.trim() }
      : { description: name, amount, vat_amount: vat, income_date: date, document_ref: $('lgDoc').value.trim(), payment_method: $('lgPay').value, customer_name: $('lgWho').value.trim() };
    $('lgGo').disabled = true;
    const { error } = r ? await sb.from(T).update(v).eq('id', r.id) : await sb.from(T).insert({ ...v, clinic_id: c.id, created_name: state.user.email });
    if (error) { $('lgGo').disabled = false; return toast(error.message, 'alert'); }
    acc.ym = date.slice(0, 7); acc.tab = T; $('sheet').close(); toast(X ? 'Το έξοδο αποθηκεύτηκε.' : 'Το έσοδο αποθηκεύτηκε.'); if (state.tab === 'accounting') viewAccounting();
  };
  if ($('lgDel')) $('lgDel').onclick = async () => {
    if ($('lgDel').dataset.armed !== '1') { $('lgDel').dataset.armed = '1'; $('lgDel').textContent = 'Πατήστε ξανά για διαγραφή'; return; }
    const { error } = await sb.from(T).delete().eq('id', r.id); if (error) return toast(error.message, 'alert');
    $('sheet').close(); toast('Διαγράφηκε.'); viewAccounting();
  };
}
function accCsv(R) { // UTF-8 με BOM και «;», για να ανοίγει κατευθείαν στο ελληνικό Excel
  const cell = (v) => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }, n = (x) => (Number(x) || 0).toFixed(2).replace('.', ',');
  const L = [['Τύπος', 'Αριθμός / Παραστατικό', 'Ημερομηνία', 'Αντισυμβαλλόμενος', 'Είδος / Κατηγορία', 'Τρόπος πληρωμής', 'Καθαρή αξία', 'ΦΠΑ', 'Σύνολο'].join(';')];
  for (const r of acc.receipts) L.push(['Έσοδο', cell(r.number), dISO(new Date(r.issued_at)), cell(r.customer_name || r.counterpart_name), cell((r.kind === 'invoice' ? 'Τιμολόγιο' : 'Απόδειξη') + (r.env !== 'production' ? ' (δοκιμαστικό περιβάλλον)' : '')), PAYX[r.payment_method] || '', n(r.net), n(r.vat), n(r.gross)].join(';'));
  for (const r of acc.incomes) L.push(['Έσοδο', cell(r.document_ref), r.income_date, cell(r.customer_name), cell(r.description), PAYX[r.payment_method], n(r.amount - r.vat_amount), n(r.vat_amount), n(r.amount)].join(';'));
  for (const r of acc.expenses) L.push(['Έξοδο', cell(r.document_ref), r.expense_date, cell(r.vendor), cell(r.category || 'Αταξινόμητο'), PAYX[r.payment_method], n(r.amount - r.vat_amount), n(r.vat_amount), n(r.amount)].join(';'));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + L.join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `logistis_${R.from}_${R.to}.csv`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Το αρχείο κατέβηκε.');
}

// ---------- Συμβουλευτική ειδικότητας (πρόσθετο· μεταφορά από το ClinicBrain Medical OS) ----------
// Περιπτώσεις ανά πελάτη με τα πεδία της ειδικότητας (consulting-packs.js): επισκέψεις, ερωτηματολόγια, στόχοι, πρόοδος, σημεία προσοχής.
// Χωρίς τεχνητή νοημοσύνη: τα σκορ είναι ενδεικτικά και τίποτα δεν φεύγει από τη βάση.
const CSTATUS = { active: ['Ενεργή', 'ok'], on_hold: ['Σε αναμονή', 'gold'], closed: ['Κλειστή', ''] };
const cs = { P: null, pack: null, status: 'active', area: '', cases: [], caseId: null };
const csPack = () => cs.P.getPack(cs.pack) || cs.P.PACKS.general;
const csGoals = (g) => (Array.isArray(g) ? g : []).map((x, i) => (typeof x === 'string' ? { id: 'g' + (i + 1), text: x, done: false } : { id: x.id || 'g' + (i + 1), text: String(x.text || ''), done: !!x.done })).filter((x) => x.text);
const oV = (o) => (typeof o === 'object' ? o.value : o), oL = (o) => (typeof o === 'object' ? o.label : o);
function csField(f, value) {
  const v = value ?? '', k = esc(f.key); let ctl;
  if (f.type === 'select') ctl = `<select data-key="${k}"><option value="">—</option>${(f.options || []).map((o) => `<option value="${esc(oV(o))}" ${String(oV(o)) === String(v) ? 'selected' : ''}>${esc(oL(o))}</option>`).join('')}</select>`;
  else if (f.type === 'number') ctl = `<input type="number" inputmode="decimal" step="any" data-key="${k}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} value="${esc(v)}">`;
  else if (f.type === 'scale') { let b = ''; for (let i = f.min ?? 0; i <= (f.max ?? 10); i++) b += `<button type="button" data-val="${i}" class="${String(v) === String(i) ? 'on' : ''}">${i}</button>`; ctl = `<div class="cs-scale" data-pick="${k}">${b}<input type="hidden" data-key="${k}" value="${esc(v)}"></div>`; }
  else if (f.type === 'date') ctl = `<input type="date" data-key="${k}" value="${esc(v)}">`;
  else if (f.type === 'textarea') ctl = `<textarea data-key="${k}">${esc(v)}</textarea>`;
  else if (f.type === 'checklist') { const set = new Set(Array.isArray(value) ? value : []); ctl = `<div class="tm-svcs">${(f.options || []).map((o) => `<label class="tm-svc"><input type="checkbox" data-check="${k}" value="${esc(o)}" ${set.has(o) ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div>`; }
  else if (f.type === 'links') ctl = `<textarea data-links="${k}" placeholder="https://… (ένας σύνδεσμος ανά γραμμή)" style="min-height:64px">${esc(Array.isArray(value) ? value.join('\n') : v)}</textarea>`;
  else if (f.type === 'computed') ctl = `<p class="cs-comp" data-computed="${esc(f.compute)}"><b>—</b></p>`;
  else ctl = `<input type="text" data-key="${k}" value="${esc(v)}">`;
  return `<div class="cs-f ${['textarea', 'checklist', 'links', 'scale'].includes(f.type) ? 'wide' : ''}"><label>${esc(f.label)}${f.unit ? ` <span class="faint">(${esc(f.unit)})</span>` : ''}</label>${ctl}${f.hint ? `<p class="hint">${esc(f.hint)}</p>` : ''}</div>`;
}
function csRead(root, fields) {
  const out = {};
  for (const f of fields) {
    if (f.type === 'computed') continue;
    if (f.type === 'checklist') { const a = [...root.querySelectorAll(`[data-check="${f.key}"]:checked`)].map((i) => i.value); if (a.length) out[f.key] = a; continue; }
    if (f.type === 'links') { const a = (root.querySelector(`[data-links="${f.key}"]`)?.value || '').split('\n').map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s)); if (a.length) out[f.key] = a; continue; }
    const raw = root.querySelector(`[data-key="${f.key}"]`)?.value ?? ''; if (String(raw).trim() === '') continue;
    out[f.key] = f.type === 'number' || f.type === 'scale' ? Number(raw) : String(raw).trim();
  }
  return out;
}
function csWire(root) {
  const bmi = () => root.querySelectorAll('[data-computed="bmi"]').forEach((el) => { const b = cs.P.computeBmi(root.querySelector('[data-key="weight"]')?.value, root.querySelector('[data-key="height"]')?.value), band = cs.P.bmiBand(b); el.innerHTML = b ? `<b>${String(b).replace('.', ',')} kg/m²</b> ${band ? `<span class="faint">· ${esc(band.label)}</span>` : ''}` : '<b>—</b> <span class="faint">συμπληρώστε ύψος και βάρος</span>'; });
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-pick] button'); if (!b) return; const box = b.parentElement, on = b.classList.contains('on'); box.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b && !on)); box.querySelector('input[type=hidden]').value = on ? '' : b.dataset.val; });
  root.addEventListener('input', bmi); bmi();
}
function csShow(f, v) { if (v == null || v === '') return ''; if (Array.isArray(v)) return f.type === 'links' ? v.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">Σύνδεσμος ${i + 1}</a>`).join(', ') : esc(v.join(', ')); if (f.type === 'date') return dm(v); const o = (f.options || []).find((x) => String(oV(x)) === String(v)); return esc(o ? oL(o) : v) + (f.unit ? ' ' + esc(f.unit) : ''); }
function csProgress(entries, pack) {
  const better = (m, a, b) => (m.better === 'higher' ? b > a : m.better === 'lower' ? b < a : false);
  return (pack.outcomeMetrics || []).map((m) => {
    const pts = entries.map((e) => Number(e.scores?.[m.key])).filter((n, i) => entries[i].scores?.[m.key] != null && entries[i].scores[m.key] !== '' && Number.isFinite(n)); if (!pts.length) return null;
    const first = pts[0], last = pts[pts.length - 1], min = m.min ?? 0, max = m.max ?? Math.max(...pts, 1);
    return { ...m, n: pts.length, first, last, delta: Math.round((last - first) * 10) / 10, improved: pts.length > 1 && better(m, first, last), worse: pts.length > 1 && m.better !== 'track' && last !== first && !better(m, first, last), pct: Math.max(0, Math.min(100, Math.round(((last - min) / ((max - min) || 1)) * 100))) };
  }).filter(Boolean);
}
async function viewConsulting() {
  const c = state.clinic;
  skyHead('Συμβουλευτική', 'Περιπτώσεις ανά πελάτη με τα πεδία της ειδικότητάς σας: επισκέψεις, ερωτηματολόγια, στόχοι και πρόοδος σε ένα σημείο.');
  if (!c.addons?.consulting) return lockedAddon('consulting');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  try { cs.P ||= await import('./consulting-packs.js'); } catch { $('view').innerHTML = '<section class="panel"><p class="hint">Δεν φόρτωσαν τα πακέτα ειδικότητας. Δοκιμάστε ανανέωση.</p></section>'; return; }
  if (!cs.pack || !cs.P.PACKS[cs.pack]) cs.pack = localStorage.getItem('rv_pack_' + c.id) || 'general';
  if (!cs.P.PACKS[cs.pack]) cs.pack = 'general';
  if (cs.caseId) return viewCase(cs.caseId);
  const { data, error } = await sb.from('consult_cases').select('*, contacts(id,name,phone)').eq('clinic_id', c.id).eq('pack', cs.pack).order('updated_at', { ascending: false }).limit(1000);
  if (state.tab !== 'consulting' || state.clinic.id !== c.id) return;
  if (error) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσαν οι περιπτώσεις: ${esc(error.message)}</p></section>`; return; }
  cs.cases = data || [];
  const p = csPack(), stale = new Date(Date.now() - 14 * 86400000).toISOString(), act = cs.cases.filter((x) => x.status === 'active');
  const gAll = cs.cases.flatMap((x) => csGoals(x.goals));
  const shown = cs.cases.filter((x) => x.status === cs.status && (!cs.area || x.area === cs.area));
  const row = (x) => { const g = csGoals(x.goals); return `<div class="item" data-id="${x.id}"><span class="ava">${esc(initials(x.contacts?.name))}</span><div><div class="who">${esc(x.contacts?.name || 'Πελάτης')} <span class="chip">${esc(cs.P.areaLabel(p, x.area))}</span></div>
    <div class="meta">${[x.title, x.last_entry_at ? 'Τελευταία καταγραφή ' + ago(x.last_entry_at) : 'Χωρίς καταγραφή ακόμα', g.length ? `${g.filter((y) => y.done).length}/${g.length} στόχοι` : ''].filter(Boolean).map(esc).join(' · ')}</div></div><div class="acts"><button class="ghost sm">Άνοιγμα</button></div></div>`; };
  $('view').innerHTML = `<div class="cs-top"><label for="csPack">Ειδικότητα</label><select id="csPack">${Object.values(cs.P.PACKS).map((k) => `<option value="${k.id}" ${k.id === cs.pack ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select><p class="soft">${esc(p.intro)}</p></div>
  <div class="tiles">
    <div class="tile"><span class="lb">Ενεργές περιπτώσεις</span><b class="v">${act.length}</b><span class="d">${cs.cases.filter((x) => x.status === 'on_hold').length} σε αναμονή, ${cs.cases.filter((x) => x.status === 'closed').length} κλειστές</span></div>
    <div class="tile ${act.some((x) => !x.last_entry_at || x.last_entry_at < stale) ? 'warn' : ''}"><span class="lb">Χωρίς καταγραφή 14 ημέρες</span><b class="v">${act.filter((x) => !x.last_entry_at || x.last_entry_at < stale).length}</b><span class="d">ενεργές που θέλουν επανέλεγχο</span></div>
    <div class="tile"><span class="lb">Στόχοι</span><b class="v">${gAll.filter((g) => g.done).length}/${gAll.length}</b><span class="d">${gAll.length ? 'ολοκληρωμένοι' : 'κανένας στόχος ακόμα'}</span></div></div>
  <section class="panel"><div class="panel-head"><div class="chips" id="csChips">${Object.entries(CSTATUS).map(([k, [l]]) => `<button data-f="${k}" class="${cs.status === k ? 'on' : ''}">${l} <span class="n">${cs.cases.filter((x) => x.status === k).length}</span></button>`).join('')}</div>
    <select id="csArea" style="width:auto;min-height:36px"><option value="">Όλες οι περιοχές</option>${p.areas.map((a) => `<option value="${a.id}" ${a.id === cs.area ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}</select><button class="gold sm" id="csNew">${ic('plus')}Νέα περίπτωση</button></div>
    <div id="csList">${shown.length ? shown.map(row).join('') : `<div class="empty">${ic('compass')}<b>${cs.cases.length ? 'Καμία περίπτωση με αυτά τα φίλτρα.' : 'Καμία περίπτωση ακόμα.'}</b><p>Ανοίξτε μια περίπτωση για έναν πελάτη: τα πεδία, τα ερωτηματολόγια και οι στόχοι έρχονται έτοιμα για την ειδικότητα «${esc(p.label)}».</p></div>`}</div>
    <p class="hint" style="margin-top:14px">Τα σκορ είναι ενδεικτικά, για συζήτηση με τον θεράποντα. Δεν αποτελούν διάγνωση.</p></section>`;
  $('csPack').onchange = () => { cs.pack = $('csPack').value; cs.area = ''; localStorage.setItem('rv_pack_' + c.id, cs.pack); viewConsulting(); };
  $('csChips').onclick = (e) => { const b = e.target.closest('button[data-f]'); if (b) { cs.status = b.dataset.f; viewConsulting(); } };
  $('csArea').onchange = () => { cs.area = $('csArea').value; viewConsulting(); };
  $('csNew').onclick = () => openCaseForm(null);
  $('csList').onclick = (e) => { const r = e.target.closest('[data-id]'); if (r) { cs.caseId = r.dataset.id; viewConsulting(); scrollTo(0, 0); } };
}
async function viewCase(id) {
  const c = state.clinic;
  const [{ data: x, error }, { data: E }] = await Promise.all([
    sb.from('consult_cases').select('*, contacts(id,name,phone)').eq('id', id).maybeSingle(),
    sb.from('consult_entries').select('*').eq('case_id', id).order('created_at').limit(500),
  ]);
  if (state.tab !== 'consulting' || state.clinic.id !== c.id || cs.caseId !== id) return;
  if (error || !x || x.clinic_id !== c.id) { cs.caseId = null; return viewConsulting(); }
  cs.pack = x.pack; const p = csPack(), entries = E || [], goals = csGoals(x.goals), prog = csProgress(entries, p);
  const lastScr = [...entries].reverse().find((e) => e.kind === 'screening'), raised = lastScr?.flags || [];
  const facts = p.caseFields.map((f) => (f.type === 'computed' ? (f.compute === 'bmi' && cs.P.computeBmi(x.fields.weight, x.fields.height) ? [f.label, `${String(cs.P.computeBmi(x.fields.weight, x.fields.height)).replace('.', ',')} kg/m² <span class="faint">· ${esc(cs.P.bmiBand(cs.P.computeBmi(x.fields.weight, x.fields.height)).label)}</span>`] : null) : (csShow(f, x.fields[f.key]) ? [f.label, csShow(f, x.fields[f.key])] : null))).filter(Boolean);
  const byKey = Object.fromEntries(p.sessionLog.map((f) => [f.key, f]));
  const evRow = (e) => { const bits = e.kind === 'screening' ? [esc(e.label || 'Ερωτηματολόγιο')] : Object.entries(e.scores || {}).filter(([k, v]) => byKey[k] && byKey[k].type !== 'textarea' && v !== '' && v != null).map(([k, v]) => `${esc(byKey[k].label.split(' (')[0])}: <b>${csShow(byKey[k], v)}</b>`);
    return `<div class="ld-ev"><b>${e.kind === 'screening' ? esc(p.screeningTitle || 'Ερωτηματολόγιο') : 'Επίσκεψη'}</b> <span class="faint">· ${dm(e.created_at)} ${hm(e.created_at)}</span>${bits.length ? `<div class="cs-bits">${bits.join(' · ')}</div>` : ''}${(e.flags || []).length ? `<div class="cs-bits" style="color:var(--red)">Σημεία προσοχής: ${e.flags.map(esc).join(' · ')}</div>` : ''}${e.scores?.notes || e.notes ? `<div class="cs-bits">${esc(e.notes || e.scores.notes)}</div>` : ''}<small>${esc(e.created_name)}</small></div>`; };
  skyHead(esc(x.contacts?.name || 'Πελάτης'), `${esc(p.label)} · ${esc(cs.P.areaLabel(p, x.area))}${x.title ? ' · ' + esc(x.title) : ''}`);
  $('view').innerHTML = `<div class="row" style="margin-bottom:14px"><button class="ghost sm" id="csBack">‹ Όλες οι περιπτώσεις</button><span style="flex:1"></span><select id="csStatus" style="width:auto;min-height:36px">${Object.entries(CSTATUS).map(([k, [l]]) => `<option value="${k}" ${k === x.status ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${p.screening?.length ? `<button class="ghost sm" id="csScr">${ic('form')}${esc(p.screeningTitle || 'Ερωτηματολόγιο')}</button>` : ''}<button class="gold sm" id="csSes">${ic('plus')}Νέα επίσκεψη</button></div>
  ${raised.length ? `<p class="ac-warn">${ic('alert')}<span><b>Σημεία προσοχής από το τελευταίο ερωτηματολόγιο (${dm(lastScr.created_at)}):</b> ${raised.map(esc).join(' · ')}</span></p>` : ''}
  <div class="cs-grid"><div class="cs-col">
    <section class="panel"><div class="panel-head"><h2>Πρόοδος</h2></div>${prog.length ? `<div class="cs-prog">${prog.map((m) => `<div><span>${esc(m.label)}</span><b class="num">${String(m.last).replace('.', ',')}${m.unit ? (m.unit[0] === '/' ? '' : ' ') + esc(m.unit) : ''}</b><i><u style="width:${m.pct}%" class="${m.improved ? 'ok' : m.worse ? 'bad' : ''}"></u></i><small>${m.n > 1 ? `από ${String(m.first).replace('.', ',')} σε ${String(m.last).replace('.', ',')} (${m.delta > 0 ? '+' : ''}${String(m.delta).replace('.', ',')})${m.improved ? ' · βελτίωση' : m.worse ? ' · επιδείνωση' : ''}` : 'μία μέτρηση'}</small></div>`).join('')}</div>` : '<p class="hint">Η πρόοδος εμφανίζεται μόλις καταγραφεί η πρώτη επίσκεψη ή το πρώτο ερωτηματολόγιο.</p>'}</section>
    <section class="panel"><div class="panel-head"><h2>Ιστορικό <span class="faint num">${entries.length || ''}</span></h2></div><div class="ld-log">${entries.length ? [...entries].reverse().map(evRow).join('') : '<p class="hint">Καμία καταγραφή ακόμα.</p>'}</div></section></div>
  <div class="cs-col">
    <section class="panel"><div class="panel-head"><h2>Στόχοι <span class="faint num">${goals.length ? `${goals.filter((g) => g.done).length}/${goals.length}` : ''}</span></h2></div>
      <div id="csGoals">${goals.map((g) => `<label class="cs-goal ${g.done ? 'done' : ''}"><input type="checkbox" data-g="${esc(g.id)}" ${g.done ? 'checked' : ''}><span>${esc(g.text)}</span><button class="quiet icon-btn" data-gx="${esc(g.id)}" aria-label="Αφαίρεση">${ic('x')}</button></label>`).join('')}</div>
      <div class="row" style="flex-wrap:nowrap;margin-top:10px"><input id="csGoalNew" maxlength="200" placeholder="Νέος στόχος" style="flex:1"><button class="ghost" id="csGoalAdd">Προσθήκη</button></div>
      <div class="tk-meta" id="csTpl" style="margin-top:10px">${(p.goalTemplates || []).filter((t) => !goals.some((g) => g.text === t)).map((t) => `<button class="chip" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div></section>
    <section class="panel"><div class="panel-head"><h2>Στοιχεία περίπτωσης</h2><button class="ghost sm" id="csEdit">Αλλαγή</button></div>${facts.length ? `<dl class="cs-dl">${facts.map(([l, v]) => `<dt>${esc(l)}</dt><dd>${v}</dd>`).join('')}</dl>` : '<p class="hint">Δεν έχουν συμπληρωθεί στοιχεία.</p>'}
      ${c.addons?.records ? '<button class="ghost sm" id="csCard" style="margin-top:12px">Καρτέλα πελάτη</button>' : ''}</section>
    <section class="panel"><div class="panel-head"><h2>Προσοχή / παραπομπή</h2></div>${cs.P.redFlagsFor(p, x.area).length ? `<ul class="cs-flags">${cs.P.redFlagsFor(p, x.area).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="hint">Δεν υπάρχουν ειδικά σημεία για αυτή την περιοχή.</p>'}<p class="hint" style="margin-top:10px">Υπενθύμιση για τον θεράποντα. Δεν αποτελεί διάγνωση.</p></section></div></div>`;
  const patch = async (v, msg) => { const { error: er } = await sb.from('consult_cases').update(v).eq('id', x.id); if (er) return toast(er.message, 'alert'); if (msg) toast(msg); viewCase(id); };
  $('csBack').onclick = () => { cs.caseId = null; viewConsulting(); };
  $('csStatus').onchange = () => patch({ status: $('csStatus').value }, 'Η κατάσταση άλλαξε.');
  $('csEdit').onclick = () => openCaseForm(x);
  if ($('csCard')) $('csCard').onclick = () => openPatient(x.contact_id);
  $('csSes').onclick = () => openCaseEntry(x, 'session'); if ($('csScr')) $('csScr').onclick = () => openCaseEntry(x, 'screening');
  $('csGoals').onchange = (e) => { const g = e.target.dataset.g; if (g) patch({ goals: goals.map((y) => (y.id === g ? { ...y, done: e.target.checked } : y)) }); };
  $('csGoals').onclick = (e) => { const b = e.target.closest('[data-gx]'); if (b) { e.preventDefault(); patch({ goals: goals.filter((y) => y.id !== b.dataset.gx) }, 'Ο στόχος αφαιρέθηκε.'); } };
  const addGoal = (t) => { t = t.trim(); if (!t) return $('csGoalNew').focus(); patch({ goals: [...goals, { id: 'g' + Date.now().toString(36), text: t.slice(0, 200), done: false }] }); };
  $('csGoalAdd').onclick = () => addGoal($('csGoalNew').value); $('csGoalNew').onkeydown = (e) => { if (e.key === 'Enter') addGoal($('csGoalNew').value); };
  $('csTpl').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) addGoal(b.dataset.t); };
}
function openCaseForm(x) {
  const c = state.clinic, p = csPack(); let picked = x?.contacts || null;
  sheetShell(x ? 'Στοιχεία περίπτωσης' : 'Νέα περίπτωση', x ? esc(x.contacts?.name || '') : `Ειδικότητα: ${esc(p.label)}`,
    `${x ? '' : `<label for="csNm">Πελάτης</label><input id="csNm" autocomplete="off" placeholder="Γράψτε όνομα για αναζήτηση"><div class="sug" id="csSug"></div>`}
    <div class="grid2"><div><label for="csAr">Περιοχή</label><select id="csAr">${p.areas.map((a) => `<option value="${a.id}" ${a.id === x?.area ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}</select></div>
    <div><label for="csTitle">Τίτλος (προαιρετικά)</label><input id="csTitle" maxlength="160" placeholder="π.χ. Πόνος μέσης μετά από τραυματισμό" value="${esc(x?.title || '')}"></div></div>
    <div class="cs-form" id="csFields">${p.caseFields.map((f) => csField(f, x?.fields?.[f.key])).join('')}</div>
    <button class="gold" id="csGo" style="width:100%;margin-top:18px;min-height:50px">${x ? 'Αποθήκευση' : 'Άνοιγμα περίπτωσης'}</button>`);
  csWire($('csFields'));
  if (!x) { let tm; $('csNm').oninput = () => { picked = null; clearTimeout(tm); const q = $('csNm').value.trim(); if (q.length < 2) { $('csSug').innerHTML = ''; return; }
    tm = setTimeout(async () => { const { data } = await sb.from('contacts').select('id,name,phone').eq('clinic_id', c.id).ilike('name', `%${q}%`).limit(5);
      $('csSug').innerHTML = (data || []).map((k) => `<button data-id="${k.id}"><b>${esc(k.name)}</b>&nbsp;· ${esc(prettyPhone(k.phone))}</button>`).join('') || '<p class="hint">Δεν βρέθηκε. Προσθέστε τον πρώτα στους Πελάτες.</p>';
      $('csSug').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; picked = data.find((k) => k.id === b.dataset.id); $('csNm').value = picked.name; $('csSug').innerHTML = ''; }; }, 200); }; }
  $('csGo').onclick = async () => {
    if (!picked) { toast('Διαλέξτε τον πελάτη από τη λίστα.', 'alert'); return $('csNm')?.focus(); }
    const v = { area: $('csAr').value, title: $('csTitle').value.trim(), fields: csRead($('csFields'), p.caseFields) };
    $('csGo').disabled = true;
    const { data, error } = x ? await sb.from('consult_cases').update(v).eq('id', x.id).select('id').single() : await sb.from('consult_cases').insert({ ...v, clinic_id: c.id, contact_id: picked.id, pack: p.id, created_name: state.user.email }).select('id').single();
    if (error) { $('csGo').disabled = false; return toast(error.message, 'alert'); }
    $('sheet').close(); toast(x ? 'Αποθηκεύτηκε.' : 'Η περίπτωση άνοιξε.'); cs.caseId = data.id; if (state.tab === 'consulting') viewConsulting();
  };
}
function openCaseEntry(x, kind) {
  const p = csPack(), S = kind === 'screening';
  const item = (it, i) => { let ctl; const k = esc(it.key);
    if (it.type === 'yesno') ctl = `<div class="cs-scale" data-pick="${k}"><button type="button" data-val="yes">Ναι</button><button type="button" data-val="no">Όχι</button><input type="hidden" data-scr="${k}"></div>`;
    else if (it.type === 'scale') { let b = ''; for (let n = it.min ?? 0; n <= (it.max ?? 10); n++) b += `<button type="button" data-val="${n}">${n}</button>`; ctl = `<div class="cs-scale" data-pick="${k}">${b}<input type="hidden" data-scr="${k}"></div>`; }
    else ctl = `<div class="cs-scale col" data-pick="${k}">${(it.options || []).map((o) => `<button type="button" data-val="${esc(oV(o))}">${esc(oL(o))}</button>`).join('')}<input type="hidden" data-scr="${k}"></div>`;
    return `<div class="cs-q ${it.flag ? 'flag' : ''}"><p><span class="num faint">${i + 1}.</span> ${esc(it.question)}${it.flag ? ' <span class="chip gold">προσοχή</span>' : ''}</p>${ctl}</div>`; };
  sheetShell(S ? esc(p.screeningTitle || 'Ερωτηματολόγιο') : 'Νέα επίσκεψη', S ? esc(p.screeningNote || 'Ενδεικτικό σκορ για συζήτηση με τον θεράποντα. Δεν αποτελεί διάγνωση.') : esc(x.contacts?.name || ''),
    `<div id="ceBody" class="${S ? '' : 'cs-form'}">${S ? p.screening.map(item).join('') : p.sessionLog.map((f) => csField(f)).join('')}</div>
    ${S ? `<p class="cs-score" id="ceScore">Απαντήστε για να δείτε το ενδεικτικό σκορ.</p><label for="ceNotes">Σημείωση</label><textarea id="ceNotes" placeholder="Προαιρετικά"></textarea>` : ''}
    <button class="gold" id="ceGo" style="width:100%;margin-top:18px;min-height:50px">Αποθήκευση στο ιστορικό</button><p class="hint" style="margin-top:8px">Μόλις αποθηκευτεί, η καταγραφή δεν αλλάζει.</p>`);
  csWire($('ceBody'));
  const answers = () => { const a = {}; $('ceBody').querySelectorAll('[data-scr]').forEach((i) => { if (i.value !== '') a[i.dataset.scr] = i.value; }); return a; };
  if (S) $('ceBody').addEventListener('click', () => setTimeout(() => { const r = cs.P.scoreScreening(p, answers()); $('ceScore').innerHTML = r.answered ? `<b>${esc(r.label)}</b> <span class="faint">· ${r.answered}/${r.count} απαντήσεις</span>${r.groups.filter((g) => g.max).map((g) => `<br>${esc(g.label)}: ${g.total}/${g.max}${g.band ? ' · ' + esc(g.band.label) : ''}`).join('')}${r.flags.length ? `<br><span style="color:var(--red)">Σημεία προσοχής: ${r.flags.length}</span>` : ''}` : 'Απαντήστε για να δείτε το ενδεικτικό σκορ.'; }, 0));
  $('ceGo').onclick = async () => {
    let row;
    if (S) { const a = answers(); if (!Object.keys(a).length) return toast('Απαντήστε τουλάχιστον σε μία ερώτηση.', 'alert'); const r = cs.P.scoreScreening(p, a), scores = { screening_total: r.total };
      for (const g of r.groups) scores[g.id] = g.total;
      for (const it of p.screening) if (a[it.key] !== undefined) scores[it.key] = it.type === 'yesno' ? (a[it.key] === 'yes' ? 1 : 0) : (Number.isFinite(Number(a[it.key])) ? Number(a[it.key]) : a[it.key]);
      row = { kind, scores, flags: r.flags, label: r.label, notes: $('ceNotes').value.trim() };
    } else { const scores = csRead($('ceBody'), p.sessionLog); if (!Object.keys(scores).length) return toast('Συμπληρώστε τουλάχιστον ένα πεδίο.', 'alert'); row = { kind, scores, notes: String(scores.notes || '') }; }
    $('ceGo').disabled = true;
    const { error } = await sb.from('consult_entries').insert({ ...row, clinic_id: x.clinic_id, case_id: x.id, created_name: state.user.email });
    if (error) { $('ceGo').disabled = false; return toast(error.message, 'alert'); }
    $('sheet').close(); toast(S ? `Αποθηκεύτηκε · ${row.label}` : 'Η επίσκεψη αποθηκεύτηκε.'); if (state.tab === 'consulting') viewCase(x.id);
  };
}

// ---------- Συνταγογράφηση (πρόσθετο· μεταφορά από το ClinicBrain Medical OS) ----------
// Προσχέδια συνταγών και παραπεμπτικών: ετοιμάζονται εδώ, εκδίδονται ΜΟΝΟ στο σύστημα της ΗΔΙΚΑ (e-prescription.gr) από τον ίδιο τον γιατρό,
// και μετά περνιέται εδώ το barcode. Δεν υπάρχει διασύνδεση, ούτε κωδικοί ΗΔΙΚΑ. Οι λίστες ICD-10/φαρμάκων/εξετάσεων είναι βοήθημα πληκτρολόγησης.
const RXS = { draft: ['Πρόχειρο', ''], ready: ['Έτοιμο για ΗΔΙΚΑ', 'gold'], issued: ['Εκδόθηκε στην ΗΔΙΚΑ', 'ok'], cancelled: ['Ακυρώθηκε', 'bad'] };
const RX_NOTE = 'Εσωτερικό προσχέδιο, όχι ηλεκτρονική συνταγή. Η συνταγή εκδίδεται νόμιμα μόνο στο σύστημα της ΗΔΙΚΑ (e-prescription.gr). Υπεύθυνος για κάθε γραμμή είναι ο θεράπων ιατρός.';
const rx = { M: null, tab: 'list', filter: 'all', q: '', list: [], tpl: [] };
async function rxLoadLib() { rx.M ||= await import('./prescription-math.js'); return rx.M; }
async function viewPrescriptions() {
  const c = state.clinic;
  skyHead('Συνταγογράφηση', 'Ετοιμάζετε εδώ τη συνταγή ή το παραπεμπτικό, το εκδίδετε στην ΗΔΙΚΑ και κρατάτε το ιστορικό ανά πελάτη.');
  if (!c.addons?.prescriptions) return lockedAddon('prescriptions');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  let M; try { M = await rxLoadLib(); } catch { $('view').innerHTML = '<section class="panel"><p class="hint">Δεν φόρτωσαν οι λίστες συνταγογράφησης. Δοκιμάστε ανανέωση.</p></section>'; return; }
  const [{ data: L, error }, { data: T }] = await Promise.all([
    sb.from('prescriptions').select('*, contacts(id,name,phone,amka)').eq('clinic_id', c.id).order('created_at', { ascending: false }).limit(500),
    sb.from('prescription_templates').select('*').eq('clinic_id', c.id).order('name'),
  ]);
  if (state.tab !== 'prescriptions' || state.clinic.id !== c.id) return;
  if (error) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσαν οι συνταγές: ${esc(error.message)}</p></section>`; return; }
  rx.list = L || []; rx.tpl = T || [];
  const ym = dISO(new Date()).slice(0, 7), n = (s) => rx.list.filter((p) => p.status === s).length;
  const exp = rx.list.filter((p) => M.repeatExpiresSoon(p));
  const q = M.fold(rx.q), shown = rx.list.filter((p) => (rx.filter === 'all' || p.status === rx.filter) && (!q || M.fold(p.contacts?.name).includes(q) || M.fold(M.prescriptionSummary(p)).includes(q)));
  const row = (p) => `<div class="tk-row" data-id="${p.id}"><span class="tk-ic ${p.status === 'cancelled' ? 'bad' : p.status === 'ready' ? 'gold' : ''}">${ic(p.kind === 'referral' ? 'form' : 'rx')}</span><div class="tk-main"><b>${esc(p.contacts?.name || 'Πελάτης')}</b><small>${esc(M.prescriptionSummary(p))}</small>
    <div class="tk-meta"><span class="chip ${RXS[p.status][1]}">${RXS[p.status][0]}${p.status === 'issued' ? ' · ' + esc(p.idika_barcode) : ''}</span><span class="chip">${p.kind === 'referral' ? 'Παραπεμπτικό' : 'Φάρμακα'}</span><span class="chip">${dm(p.issued_at || p.created_at)}</span>${M.repeatExpiresSoon(p) ? '<span class="chip bad">Η επανάληψη λήγει σύντομα</span>' : ''}</div></div><div class="tk-acts"><button class="ghost sm">Άνοιγμα</button></div></div>`;
  const body = rx.tab === 'tpl'
    ? (rx.tpl.length ? rx.tpl.map((t) => `<div class="tk-row" data-t="${t.id}"><span class="tk-ic">${ic(t.kind === 'referral' ? 'form' : 'rx')}</span><div class="tk-main"><b>${esc(t.name)}</b><small>${esc(M.prescriptionSummary(t))}</small></div><div class="tk-acts"><button class="ghost sm" data-tdel>Διαγραφή</button><button class="gold sm" data-tuse>${ic('plus')}Χρήση</button></div></div>`).join('') : `<div class="empty">${ic('rx')}<b>Κανένα πρότυπο ακόμα.</b><p>Ανοίξτε μια συνταγή που γράφετε συχνά και πατήστε «Αποθήκευση ως πρότυπο». Την επόμενη φορά ξεκινάτε από εκεί.</p></div>`)
    : (shown.length ? shown.map(row).join('') : `<div class="empty">${ic('rx')}<b>${rx.list.length ? 'Καμία συνταγή με αυτά τα φίλτρα.' : 'Καμία συνταγή ακόμα.'}</b><p>Με το «Νέα συνταγή» ετοιμάζετε διαγνώσεις και φάρμακα με αναζήτηση. Μετά τα αντιγράφετε στην ΗΔΙΚΑ με ένα πάτημα.</p></div>`);
  $('view').innerHTML = `<p class="rx-note">${ic('alert')}<span>${RX_NOTE}</span></p>
  <div class="tiles">
    <div class="tile"><span class="lb">Πρόχειρα</span><b class="v">${n('draft')}</b><span class="d">δεν έχουν ολοκληρωθεί</span></div>
    <div class="tile ${n('ready') ? 'warn' : ''}"><span class="lb">Έτοιμα για ΗΔΙΚΑ</span><b class="v">${n('ready')}</b><span class="d">${n('ready') ? 'περιμένουν έκδοση και barcode' : 'τίποτα σε αναμονή'}</span></div>
    <div class="tile"><span class="lb">Εκδόθηκαν τον μήνα</span><b class="v">${rx.list.filter((p) => p.status === 'issued' && dISO(new Date(p.issued_at)).slice(0, 7) === ym).length}</b><span class="d">με barcode ΗΔΙΚΑ</span></div>
    <div class="tile"><span class="lb">Επαναλήψεις που λήγουν</span><b class="v">${exp.length}</b><span class="d">μέσα σε 14 ημέρες</span></div></div>
  <section class="panel"><div class="panel-head"><div class="seg" id="rxSeg"><button data-k="list" class="${rx.tab === 'list' ? 'on' : ''}">Συνταγές</button><button data-k="tpl" class="${rx.tab === 'tpl' ? 'on' : ''}">Πρότυπα ${rx.tpl.length || ''}</button></div><span style="flex:1"></span>
    <button class="ghost sm" id="rxNewR">${ic('plus')}Νέο παραπεμπτικό</button><button class="gold sm" id="rxNew">${ic('plus')}Νέα συνταγή</button></div>
    ${rx.tab === 'list' ? `<div class="row" style="margin-bottom:12px"><div class="chips" id="rxChips">${[['all', 'Όλα'], ...Object.entries(RXS).map(([k, [l]]) => [k, l])].map(([k, l]) => `<button data-f="${k}" class="${rx.filter === k ? 'on' : ''}">${l}</button>`).join('')}</div><input id="rxQ" placeholder="Αναζήτηση πελάτη ή φαρμάκου" value="${esc(rx.q)}" style="max-width:260px;min-height:36px"></div>` : ''}
    <div id="rxBody">${body}</div></section>`;
  $('rxSeg').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { rx.tab = b.dataset.k; viewPrescriptions(); } };
  $('rxNew').onclick = () => openRx(null, { kind: 'medication' }); $('rxNewR').onclick = () => openRx(null, { kind: 'referral' });
  if ($('rxChips')) $('rxChips').onclick = (e) => { const b = e.target.closest('button[data-f]'); if (b) { rx.filter = b.dataset.f; viewPrescriptions(); } };
  if ($('rxQ')) { let t; $('rxQ').oninput = () => { clearTimeout(t); t = setTimeout(async () => { rx.q = $('rxQ').value.trim(); await viewPrescriptions(); const i = $('rxQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 350); }; }
  $('rxBody').onclick = async (e) => {
    const r = e.target.closest('[data-id]'), t = e.target.closest('[data-t]');
    if (r) return openRxView(rx.list.find((p) => p.id === r.dataset.id));
    if (!t) return; const tp = rx.tpl.find((x) => x.id === t.dataset.t);
    if (e.target.closest('[data-tuse]')) return openRx(null, { kind: tp.kind, diagnoses: tp.diagnoses, items: tp.items, notes: tp.notes });
    const del = e.target.closest('[data-tdel]'); if (!del) return;
    if (del.dataset.armed !== '1') { del.dataset.armed = '1'; del.textContent = 'Πατήστε ξανά'; return; }
    const { error: er } = await sb.from('prescription_templates').delete().eq('id', tp.id); if (er) return toast(er.message, 'alert'); toast('Το πρότυπο διαγράφηκε.'); viewPrescriptions();
  };
}
function rxSuggest(input, box, search, label, onPick) {
  let t; input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { const res = search(input.value.trim()); box.innerHTML = res.map((x, i) => `<button type="button" data-i="${i}">${label(x)}</button>`).join(''); box.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; box.innerHTML = ''; onPick(res[Number(b.dataset.i)]); }; }, 120); });
}
async function openRx(p, pre = {}) { // p: υπάρχον πρόχειρο/έτοιμο· pre: {kind, contact, diagnoses, items, notes}
  const c = state.clinic, M = await rxLoadLib();
  const d = { kind: p?.kind || pre.kind || 'medication', diagnoses: structuredClone(p?.diagnoses || pre.diagnoses || []), items: structuredClone(p?.items || pre.items || []), notes: p?.notes || pre.notes || '', repeat_months: p?.repeat_months || 0 };
  let picked = p?.contacts || pre.contact || null; const R = d.kind === 'referral';
  if (!d.items.length) d.items.push(R ? { category: M.EXAM_CATEGORIES[0], exam: '', reason: '' } : { inn: '', form: 'δισκίο', strength: '', dose: 1, frequency: '1x1', duration_days: 7, quantity: 1, instructions: '' });
  const opt = (list, v, lab = (x) => x, val = (x) => x) => list.map((x) => `<option value="${esc(val(x))}" ${val(x) === v ? 'selected' : ''}>${esc(lab(x))}</option>`).join('');
  const itemHtml = (it, i) => { if (R) return `<div class="rx-item" data-item="${i}"><div class="grid2"><div><label>Κατηγορία</label><select data-f="category">${opt(M.EXAM_CATEGORIES, it.category || M.EXAM_CATEGORIES[0])}</select></div><div><label>Εξέταση</label><input data-f="exam" data-exam autocomplete="off" placeholder="Αναζήτηση εξέτασης" value="${esc(it.exam || '')}"><div class="sug"></div></div></div><label>Αιτιολογία</label><input data-f="reason" placeholder="Προαιρετικά: κλινική ένδειξη" value="${esc(it.reason || '')}"><button class="quiet sm rx-rm" data-rm>Αφαίρεση γραμμής</button></div>`;
    const dr = M.drugByInn(it.inn), forms = dr ? dr.forms : M.FORMS, st = dr ? dr.strengths : [];
    return `<div class="rx-item" data-item="${i}"><label>Φάρμακο (δραστική ουσία)</label><input data-f="inn" data-drug autocomplete="off" placeholder="Αναζήτηση, ελληνικά ή λατινικά" value="${esc(it.inn || '')}"><div class="sug"></div>
      <div class="rx-g"><div><label>Μορφή</label><select data-f="form">${opt(forms.includes(it.form) || !it.form ? forms : [it.form, ...forms], it.form || forms[0])}</select></div>
      <div><label>Περιεκτικότητα</label>${st.length ? `<select data-f="strength">${opt(st.includes(it.strength) || !it.strength ? st : [it.strength, ...st], it.strength || st[0])}</select>` : `<input data-f="strength" placeholder="π.χ. 500mg" value="${esc(it.strength || '')}">`}</div>
      <div><label>Δόση (${esc(M.unitForForm(it.form || forms[0]))})</label><input data-f="dose" type="number" min="0" step="0.5" value="${it.dose ?? 1}"></div>
      <div><label>Συχνότητα</label><select data-f="frequency">${opt(M.FREQUENCIES, it.frequency || '1x1', (f) => f.label, (f) => f.id)}</select></div>
      <div><label>Ημέρες</label><input data-f="duration_days" type="number" min="1" step="1" value="${it.duration_days ?? 7}"></div>
      <div><label>Κουτιά</label><input data-f="quantity" type="number" min="1" step="1" value="${it.quantity ?? 1}"></div></div>
      <label>Οδηγίες</label><input data-f="instructions" placeholder="π.χ. μετά το φαγητό" value="${esc(it.instructions || '')}"><p class="hint rx-dose">${esc(M.dosageText(it))}</p><button class="quiet sm rx-rm" data-rm>Αφαίρεση γραμμής</button></div>`; };
  sheetShell(p ? (R ? 'Αλλαγή παραπεμπτικού' : 'Αλλαγή συνταγής') : (R ? 'Νέο παραπεμπτικό' : 'Νέα συνταγή'), 'Εσωτερικό προσχέδιο. Η έκδοση γίνεται στην ΗΔΙΚΑ.',
    `<label for="rxNm">Πελάτης</label><input id="rxNm" autocomplete="off" placeholder="Γράψτε όνομα για αναζήτηση" value="${esc(picked?.name || '')}" ${p ? 'disabled' : ''}><div class="sug" id="rxSug"></div>
    <label for="rxAmka">ΑΜΚΑ πελάτη</label><input id="rxAmka" inputmode="numeric" maxlength="11" placeholder="11 ψηφία, χρειάζεται για την ΗΔΙΚΑ" value="${esc(picked?.amka || '')}">
    <label for="rxDx">Διαγνώσεις (ICD-10)</label><div class="tk-meta" id="rxDxList"></div><input id="rxDx" autocomplete="off" placeholder="Κωδικός ή περιγραφή, π.χ. J06 ή φαρυγγίτιδα"><div class="sug" id="rxDxSug"></div>
    <label>${R ? 'Εξετάσεις' : 'Φάρμακα'}</label><div id="rxItems"></div><button class="ghost sm" id="rxAdd">${ic('plus')}${R ? 'Άλλη εξέταση' : 'Άλλο φάρμακο'}</button>
    ${R ? '' : `<label for="rxRep">Επανάληψη</label><select id="rxRep">${Object.entries(M.REPEAT_LABELS).map(([k, l]) => `<option value="${k}" ${Number(k) === Number(d.repeat_months) ? 'selected' : ''}>${l}</option>`).join('')}</select>`}
    <label for="rxNotes">Σημειώσεις</label><textarea id="rxNotes" maxlength="2000" placeholder="Προαιρετικά">${esc(d.notes)}</textarea>
    <div id="rxErr" class="rx-err hide"></div>
    <div class="row" style="margin-top:18px"><button class="gold" id="rxReady" style="flex:1;min-height:50px">Έτοιμο για ΗΔΙΚΑ</button><button class="ghost" id="rxDraft">Αποθήκευση πρόχειρου</button></div>`);
  const drawDx = () => { $('rxDxList').innerHTML = d.diagnoses.map((x, i) => `<span class="chip"><b>${esc(x.code)}</b>&nbsp;${esc(x.title || '')}<button class="quiet rx-x" data-dx="${i}" aria-label="Αφαίρεση">×</button></span>`).join(''); };
  const drawItems = () => {
    $('rxItems').innerHTML = d.items.map(itemHtml).join('');
    $('rxItems').querySelectorAll('.rx-item').forEach((el) => { const i = Number(el.dataset.item), box = el.querySelector('.sug');
      const dg = el.querySelector('[data-drug]'), ex = el.querySelector('[data-exam]');
      if (dg) rxSuggest(dg, box, M.searchDrugs, (x) => `<b>${esc(x.inn_el)}</b>&nbsp;· ${esc(x.inn_en)} · ${esc(x.class)}`, (x) => { Object.assign(d.items[i], { inn: x.inn_el, form: x.forms[0], strength: x.strengths[0] || '' }); drawItems(); });
      if (ex) rxSuggest(ex, box, M.searchExams, (x) => `<b>${esc(x.exam)}</b>&nbsp;· ${esc(x.category)}`, (x) => { Object.assign(d.items[i], { exam: x.exam, category: x.category }); drawItems(); }); });
  };
  drawDx(); drawItems();
  $('rxItems').addEventListener('input', (e) => { const el = e.target.closest('.rx-item'), f = e.target.dataset.f; if (!el || !f) return; const it = d.items[Number(el.dataset.item)]; it[f] = ['dose', 'duration_days', 'quantity'].includes(f) ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value; const dz = el.querySelector('.rx-dose'); if (dz) dz.textContent = M.dosageText(it); });
  $('rxItems').addEventListener('change', (e) => { if (e.target.dataset.f === 'form') drawItems(); });
  $('rxItems').addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (!b) return; d.items.splice(Number(b.closest('.rx-item').dataset.item), 1); if (!d.items.length) d.items.push(R ? { category: M.EXAM_CATEGORIES[0], exam: '', reason: '' } : { inn: '', form: 'δισκίο', strength: '', dose: 1, frequency: '1x1', duration_days: 7, quantity: 1, instructions: '' }); drawItems(); });
  $('rxAdd').onclick = () => { d.items.push(R ? { category: M.EXAM_CATEGORIES[0], exam: '', reason: '' } : { inn: '', form: 'δισκίο', strength: '', dose: 1, frequency: '1x1', duration_days: 7, quantity: 1, instructions: '' }); drawItems(); };
  rxSuggest($('rxDx'), $('rxDxSug'), M.searchIcd10, (x) => `<b>${esc(x.code)}</b>&nbsp;· ${esc(x.title)}`, (x) => { if (!d.diagnoses.some((y) => y.code === x.code)) d.diagnoses.push({ code: x.code, title: x.title }); $('rxDx').value = ''; drawDx(); });
  $('rxDxList').onclick = (e) => { const b = e.target.closest('[data-dx]'); if (b) { d.diagnoses.splice(Number(b.dataset.dx), 1); drawDx(); } };
  if (!p) { let tm; $('rxNm').oninput = () => { picked = null; clearTimeout(tm); const q = $('rxNm').value.trim(); if (q.length < 2) { $('rxSug').innerHTML = ''; return; }
    tm = setTimeout(async () => { const { data } = await sb.from('contacts').select('id,name,phone,amka').eq('clinic_id', c.id).ilike('name', `%${q}%`).limit(5);
      $('rxSug').innerHTML = (data || []).map((k) => `<button data-id="${k.id}"><b>${esc(k.name)}</b>&nbsp;· ${esc(prettyPhone(k.phone))}</button>`).join('') || '<p class="hint">Δεν βρέθηκε. Προσθέστε τον πρώτα στους Πελάτες.</p>';
      $('rxSug').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; picked = data.find((k) => k.id === b.dataset.id); $('rxNm').value = picked.name; $('rxAmka').value = picked.amka || ''; $('rxSug').innerHTML = ''; }; }, 200); }; }
  const save = async (status) => {
    d.notes = $('rxNotes').value.trim(); d.repeat_months = R ? 0 : Number($('rxRep').value) || 0;
    const amka = $('rxAmka').value.replace(/\s+/g, ''), items = d.items.filter((it) => String(R ? it.exam : it.inn || '').trim());
    const errs = M.validatePrescription({ ...d, items, patient_id: picked?.id, patient_amka: amka }, { forReady: status === 'ready' }).map((x) => x.replace('Επίλεξε ασθενή.', 'Διαλέξτε τον πελάτη από τη λίστα.').replace('Πρόσθεσε', 'Προσθέστε').replace('Διάλεξε', 'Διαλέξτε'));
    if (amka && !M.validateAmka(amka) && status !== 'ready') errs.push('Το ΑΜΚΑ δεν φαίνεται σωστό. Διορθώστε το ή αφήστε το κενό.');
    if (errs.length) { $('rxErr').classList.remove('hide'); $('rxErr').innerHTML = errs.map((x) => `<div>${esc(x)}</div>`).join(''); return $('rxErr').scrollIntoView({ block: 'center' }); }
    $('rxReady').disabled = $('rxDraft').disabled = true;
    try {
      if (amka !== (picked.amka || '')) { const { error } = await sb.from('contacts').update({ amka }).eq('id', picked.id); if (error) throw error; }
      const v = { kind: d.kind, diagnoses: d.diagnoses, items, notes: d.notes, repeat_months: d.repeat_months, status };
      const { error } = p ? await sb.from('prescriptions').update(v).eq('id', p.id) : await sb.from('prescriptions').insert({ ...v, clinic_id: c.id, contact_id: picked.id, prescriber: '', created_name: state.user.email });
      if (error) throw error;
      $('sheet').close(); toast(status === 'ready' ? 'Έτοιμο για έκδοση στην ΗΔΙΚΑ.' : 'Το πρόχειρο αποθηκεύτηκε.'); rx.tab = 'list'; if (state.tab === 'prescriptions') viewPrescriptions(); else if (pre.after) pre.after();
    } catch (e) { $('rxReady').disabled = $('rxDraft').disabled = false; toast(e.message || 'Δεν αποθηκεύτηκε.', 'alert'); }
  };
  $('rxReady').onclick = () => save('ready'); $('rxDraft').onclick = () => save('draft');
}
function rxPrint(p, M) {
  const c = state.clinic, R = p.kind === 'referral', w = window.open('', '_blank'); if (!w) return toast('Ο browser μπλόκαρε το νέο παράθυρο.', 'alert');
  const rows = p.items.map((it, i) => (R ? `<tr><td>${i + 1}</td><td><b>${esc(it.exam)}</b><br><small>${esc(it.category || '')}</small></td><td>${esc(it.reason || '')}</td></tr>` : `<tr><td>${i + 1}</td><td><b>${esc([it.inn, it.form, it.strength].filter(Boolean).join(' '))}</b></td><td>${esc(M.dosageText(it))}${it.instructions ? '<br><small>' + esc(it.instructions) + '</small>' : ''}</td></tr>`)).join('');
  w.document.write(`<!DOCTYPE html><html lang="el"><head><meta charset="utf-8"><title>${esc(p.contacts?.name || '')} · ${R ? 'Παραπεμπτικό' : 'Συνταγή'} (εσωτερικό σημείωμα)</title>
  <style>@page{size:A4;margin:18mm}body{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:12.5pt;line-height:1.45}h1{font-size:17pt;margin:0}table{width:100%;border-collapse:collapse;margin-top:8px}td,th{border-bottom:1px solid #ccc;padding:7px 6px;text-align:left;vertical-align:top}small{color:#555}.warn{border:2px solid #111;padding:9px 12px;margin:14px 0;font-weight:bold;font-size:11.5pt}.top{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #111;padding-bottom:10px}.f{margin-top:26px;font-size:10pt;color:#555}</style></head><body>
  <div class="top"><div><h1>${esc(c.name)}</h1><small>${R ? 'Παραπεμπτικό' : 'Συνταγή φαρμάκων'} · ${dm(p.created_at)}</small></div><div style="text-align:right">${esc(p.contacts?.name || '')}<br><small>ΑΜΚΑ: ${esc(p.contacts?.amka || '—')}</small></div></div>
  <div class="warn">ΕΣΩΤΕΡΙΚΟ ΣΗΜΕΙΩΜΑ. ΔΕΝ ΕΙΝΑΙ ΗΛΕΚΤΡΟΝΙΚΗ ΣΥΝΤΑΓΗ ΚΑΙ ΔΕΝ ΕΚΤΕΛΕΙΤΑΙ ΣΕ ΦΑΡΜΑΚΕΙΟ Η ΔΙΑΓΝΩΣΤΙΚΟ ΚΕΝΤΡΟ.${p.status === 'issued' ? ` Η συνταγή εκδόθηκε στην ΗΔΙΚΑ με barcode ${esc(p.idika_barcode)}.` : ''}</div>
  <p><b>Διαγνώσεις (ICD-10):</b> ${p.diagnoses.map((x) => esc(x.code + ' ' + (x.title || ''))).join(' · ') || '—'}</p>
  <table><tr><th>#</th><th>${R ? 'Εξέταση' : 'Φάρμακο'}</th><th>${R ? 'Αιτιολογία' : 'Δοσολογία'}</th></tr>${rows}</table>
  ${!R ? `<p><b>Επανάληψη:</b> ${esc(M.REPEAT_LABELS[p.repeat_months || 0])}</p>` : ''}${p.notes ? `<p><b>Σημειώσεις:</b> ${esc(p.notes)}</p>` : ''}
  <p class="f">Η συνταγή εκδίδεται νόμιμα μόνο στο σύστημα της ΗΔΙΚΑ (e-prescription.gr). Υπεύθυνος για κάθε γραμμή είναι ο θεράπων ιατρός.</p>
  <script>onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`); w.document.close();
}
async function openRxView(p) {
  if (!p) return; const M = await rxLoadLib(), R = p.kind === 'referral', open = p.status === 'draft' || p.status === 'ready';
  const back = () => { if (state.tab === 'prescriptions') viewPrescriptions(); else if (state.patient) render(); };
  sheetShell(esc(p.contacts?.name || 'Πελάτης'), `${R ? 'Παραπεμπτικό' : 'Συνταγή φαρμάκων'} · ${dm(p.created_at)}${p.created_name ? ' · ' + esc(p.created_name) : ''}`,
    `<div class="ld-facts"><span class="chip ${RXS[p.status][1]}">${RXS[p.status][0]}</span>${p.status === 'issued' ? `<span class="chip">Barcode ${esc(p.idika_barcode)}</span><span class="chip">${dm(p.issued_at)}</span>` : ''}<span class="chip">ΑΜΚΑ ${esc(p.contacts?.amka || '—')}</span></div>
    <p class="rx-note" style="margin-top:12px">${ic('alert')}<span>${p.status === 'issued' ? 'Αντίγραφο για το αρχείο σας. Η επίσημη συνταγή είναι αυτή που εκδόθηκε στην ΗΔΙΚΑ.' : 'Εσωτερικό προσχέδιο, όχι ηλεκτρονική συνταγή. Δεν εκτελείται σε φαρμακείο μέχρι να εκδοθεί στην ΗΔΙΚΑ.'}</span></p>
    <pre class="rx-pre">${esc(M.clipboardText(p, { name: p.contacts?.name, amka: p.contacts?.amka }))}</pre>
    ${p.status === 'cancelled' ? `<p class="soft">Ακυρώθηκε ${dm(p.cancelled_at)}${p.cancel_reason ? ': ' + esc(p.cancel_reason) : ''}</p>` : ''}
    ${p.status === 'ready' ? `<div class="rx-steps"><b>Έκδοση στην ΗΔΙΚΑ</b><ol><li>Πατήστε «Αντιγραφή για ΗΔΙΚΑ».</li><li>Ανοίξτε το e-prescription.gr, συνδεθείτε με τους δικούς σας κωδικούς και εκδώστε τη συνταγή.</li><li>Γράψτε εδώ το barcode που σας έδωσε.</li></ol>
      <div class="row" style="flex-wrap:nowrap;align-items:stretch"><input id="rvBar" inputmode="numeric" maxlength="20" placeholder="Barcode ΗΔΙΚΑ" style="flex:1"><button class="gold" id="rvIssue">Καταχώριση</button></div></div>` : ''}
    <div class="row" style="margin-top:16px">${open ? `<button class="gold" id="rvCopy">${ic('copy')}Αντιγραφή για ΗΔΙΚΑ</button><a class="btn ghost" href="https://www.e-prescription.gr/" target="_blank" rel="noopener" id="rvGo">Άνοιγμα e-prescription.gr</a><button class="ghost" id="rvEdit">Αλλαγή</button>` : ''}<button class="ghost" id="rvPrint">${ic('print')}Εκτύπωση</button><button class="ghost" id="rvAgain">Νέα ίδια</button><button class="ghost" id="rvTpl">Αποθήκευση ως πρότυπο</button>
      ${p.status === 'draft' ? '<button class="ghost" id="rvDel">Διαγραφή</button>' : p.status !== 'cancelled' ? '<button class="ghost" id="rvCancel">Ακύρωση</button>' : ''}</div>
    <div id="rvCancelBox" class="hide"><label for="rvWhy">Λόγος ακύρωσης</label><input id="rvWhy" maxlength="500" placeholder="π.χ. Αλλαγή αγωγής">${p.status === 'issued' ? '<p class="hint">Η ακύρωση εδώ δεν ακυρώνει τη συνταγή στην ΗΔΙΚΑ. Ακυρώστε την και εκεί.</p>' : ''}<button class="ghost" id="rvCancelGo" style="margin-top:10px">Ακύρωση συνταγής</button></div>`);
  const upd = async (v, msg) => { const { error } = await sb.from('prescriptions').update(v).eq('id', p.id); if (error) return toast(error.message, 'alert'); $('sheet').close(); toast(msg); back(); };
  if ($('rvCopy')) $('rvCopy').onclick = async () => { try { await navigator.clipboard.writeText(M.clipboardText(p, { name: p.contacts?.name, amka: p.contacts?.amka })); toast('Αντιγράφηκε. Επικολλήστε το στην ΗΔΙΚΑ.'); } catch { toast('Δεν έγινε η αντιγραφή. Επιλέξτε το κείμενο και αντιγράψτε το.', 'alert'); } };
  if ($('rvEdit')) $('rvEdit').onclick = () => openRx(p);
  $('rvPrint').onclick = () => rxPrint(p, M);
  $('rvAgain').onclick = () => openRx(null, { kind: p.kind, contact: p.contacts, diagnoses: p.diagnoses, items: p.items, notes: p.notes });
  $('rvTpl').onclick = async () => { const b = $('rvTpl'); if (!b.dataset.ask) { b.dataset.ask = '1'; b.insertAdjacentHTML('afterend', '<input id="rvTplName" maxlength="120" placeholder="Όνομα προτύπου" style="flex:1 1 100%">'); b.textContent = 'Αποθήκευση'; return $('rvTplName').focus(); }
    const name = $('rvTplName').value.trim(); if (!name) return $('rvTplName').focus();
    const { error } = await sb.from('prescription_templates').insert({ clinic_id: p.clinic_id, name, kind: p.kind, diagnoses: p.diagnoses, items: p.items, notes: p.notes }); if (error) return toast(error.message, 'alert'); toast('Το πρότυπο αποθηκεύτηκε.'); $('sheet').close(); back(); };
  if ($('rvIssue')) $('rvIssue').onclick = () => { const b = $('rvBar').value.replace(/\s+/g, ''); if (!M.validateBarcode(b)) { toast('Το barcode έχει 8 έως 20 ψηφία.', 'alert'); return $('rvBar').focus(); } upd({ status: 'issued', idika_barcode: b }, 'Καταχωρίστηκε ως εκδομένη στην ΗΔΙΚΑ.'); };
  if ($('rvDel')) $('rvDel').onclick = async () => { const b = $('rvDel'); if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Πατήστε ξανά για διαγραφή'; return; } const { error } = await sb.from('prescriptions').delete().eq('id', p.id); if (error) return toast(error.message, 'alert'); $('sheet').close(); toast('Το πρόχειρο διαγράφηκε.'); back(); };
  if ($('rvCancel')) $('rvCancel').onclick = () => { $('rvCancelBox').classList.toggle('hide'); $('rvWhy').focus(); };
  if ($('rvCancelGo')) $('rvCancelGo').onclick = () => { const why = $('rvWhy').value.trim(); if (!why) { toast('Γράψτε τον λόγο.', 'alert'); return $('rvWhy').focus(); } upd({ status: 'cancelled', cancel_reason: why }, 'Η συνταγή ακυρώθηκε.'); };
}

async function openPatientRx(k) { // ιστορικό συνταγών ενός πελάτη, από την Καρτέλα ασθενή
  const M = await rxLoadLib(); const { data, error } = await sb.from('prescriptions').select('*, contacts(id,name,phone,amka)').eq('contact_id', k.id).order('created_at', { ascending: false }).limit(200);
  if (error) return toast(error.message, 'alert');
  sheetShell('Συνταγές', esc(k.name), `<p class="rx-note">${ic('alert')}<span>${RX_NOTE}</span></p><div id="prList">${(data || []).map((p) => `<div class="tk-row" data-id="${p.id}"><span class="tk-ic">${ic(p.kind === 'referral' ? 'form' : 'rx')}</span><div class="tk-main"><b>${esc(M.prescriptionSummary(p))}</b><div class="tk-meta"><span class="chip ${RXS[p.status][1]}">${RXS[p.status][0]}</span><span class="chip">${dm(p.issued_at || p.created_at)}</span></div></div><div class="tk-acts"><button class="ghost sm">Άνοιγμα</button></div></div>`).join('') || '<p class="hint">Καμία συνταγή ακόμα για αυτόν τον πελάτη.</p>'}</div>
    <div class="row" style="margin-top:16px"><button class="gold" id="prNew" style="flex:1">${ic('plus')}Νέα συνταγή</button><button class="ghost" id="prNewR">Νέο παραπεμπτικό</button></div>`);
  $('prList').onclick = (e) => { const r = e.target.closest('[data-id]'); if (r) openRxView(data.find((p) => p.id === r.dataset.id)); };
  $('prNew').onclick = () => openRx(null, { kind: 'medication', contact: k }); $('prNewR').onclick = () => openRx(null, { kind: 'referral', contact: k });
}

// ---------- Αυτοματισμοί (πρόσθετο· κανόνες έναυσμα → ενέργεια, από το ClinicBrain Medical OS) ----------
// Κάθε κανόνας ξεκινά ΑΠΕΝΕΡΓΟΣ. Δεν υπάρχει νέο κανάλι αποστολής: το «αίτημα κριτικής» μπαίνει στην ίδια ουρά με το χειροκίνητο (queueMessages),
// άρα ισχύουν ο διακόπτης αυτόματων SMS και το μηνιαίο όριο. Οι κανόνες ελέγχονται όσο κάποιος έχει ανοιχτή την εφαρμογή (χωρίς cron).
const ATRIG = {
  appt_completed: { name: 'Ολοκληρώθηκε ραντεβού', needs: 'calendar', after: 'μετά το ραντεβού' },
  appt_no_show: { name: 'Ο πελάτης δεν ήρθε', needs: 'calendar', after: 'μετά το ραντεβού' },
  appt_cancelled: { name: 'Ακυρώθηκε ραντεβού', needs: 'calendar', after: 'μετά την ώρα του ραντεβού' },
  lead_new: { name: 'Νέο lead χωρίς επικοινωνία', needs: 'leads', after: 'μετά την καταχώριση' },
  contact_inactive: { name: 'Πελάτης χωρίς επίσκεψη', needs: null, after: 'από την τελευταία επίσκεψη' },
};
const AACT = { task: 'Δημιουργία εργασίας', review_sms: 'Αίτημα κριτικής με SMS' };
const AUNIT = { hours: ['ώρα', 'ώρες'], days: ['ημέρα', 'ημέρες'], months: ['μήνα', 'μήνες'] };
const ARES = { task: ['Εργασία', 'ok'], queued: ['SMS στην ουρά', 'ok'], test: ['Δοκιμαστικό, δεν στάλθηκε', 'gold'], skipped: ['Παραλείφθηκε', ''], failed: ['Απέτυχε', 'bad'], claimed: ['Σε εξέλιξη', ''] };
const ARECIPES = [
  { name: 'Κριτική μετά το ραντεβού', trigger: 'appt_completed', delay_value: 2, delay_unit: 'hours', action: 'review_sms', sub: 'Δύο ώρες μετά από κάθε ολοκληρωμένο ραντεβού, ο πελάτης παίρνει το SMS κριτικής σας.' },
  { name: 'Τηλέφωνο σε όποιον δεν ήρθε', trigger: 'appt_no_show', delay_value: 1, delay_unit: 'hours', action: 'task', task_title: 'Καλέστε {όνομα}: δεν ήρθε στο ραντεβού', task_priority: 'high', sub: 'Μπαίνει εργασία για τη γραμματεία, να ξανακλείσει το ραντεβού.' },
  { name: 'Νέο ραντεβού μετά από ακύρωση', trigger: 'appt_cancelled', delay_value: 1, delay_unit: 'days', action: 'task', task_title: 'Προτείνετε νέα ώρα: {όνομα}', task_priority: 'normal', sub: 'Μία ημέρα μετά την ακύρωση, υπενθύμιση να προταθεί νέα ώρα.' },
  { name: 'Lead που δεν το πήρε κανείς', trigger: 'lead_new', delay_value: 1, delay_unit: 'days', action: 'task', task_title: 'Καλέστε το lead {όνομα}', task_priority: 'high', sub: 'Αν ένα νέο lead μείνει μία ημέρα χωρίς επικοινωνία, μπαίνει εργασία.' },
  { name: 'Επανέλεγχος μετά από 6 μήνες', trigger: 'contact_inactive', delay_value: 6, delay_unit: 'months', action: 'task', task_title: 'Καλέστε {όνομα} για επανέλεγχο', task_priority: 'normal', sub: 'Για κάθε πελάτη που έχει 6 μήνες να έρθει, μπαίνει μία εργασία.' },
];
const au = { rules: [], runs: [] };
const auWhen = (r) => (r.delay_value ? `${r.delay_value} ${AUNIT[r.delay_unit][r.delay_value === 1 ? 0 : 1]} ${ATRIG[r.trigger].after}` : 'Αμέσως');
const auMs = (r) => r.delay_value * (r.delay_unit === 'hours' ? 3600000 : r.delay_unit === 'days' ? 86400000 : 30 * 86400000);
const auBlock = (r) => { const c = state.clinic, n = ATRIG[r.trigger].needs; if (n && !c.addons?.[n]) return `Θέλει το πρόσθετο «${ADDONS[n].name}»`; if (r.action === 'task' && !c.addons?.tasks) return 'Θέλει το πρόσθετο «Εργασίες»'; return ''; };
async function auCandidates(r, dry) { // ποιους αφορά τώρα ο κανόνας· dry: κοιτά τις τελευταίες 30 ημέρες, ακόμη κι αν ο κανόνας είναι κλειστός
  const c = state.clinic, now = Date.now(), cut = new Date(now - auMs(r)).toISOString(), since = dry ? new Date(now - 30 * 86400000).toISOString() : r.enabled_at;
  let subs = [];
  if (r.trigger.startsWith('appt_')) {
    const { data, error } = await sb.from('appointments').select('id,start_at,end_at,customer_name,contact_id,contacts(id,name,phone,opted_out)').eq('clinic_id', c.id).eq('status', r.trigger.slice(5)).gte('end_at', since).lte('end_at', cut).order('end_at').limit(60);
    if (error) throw error; subs = (data || []).map((a) => ({ id: a.id, name: a.contacts?.name || a.customer_name || 'Πελάτης', contact: a.contacts || null }));
  } else if (r.trigger === 'lead_new') {
    const { data, error } = await sb.from('leads').select('id,name,contact_id,created_at').eq('clinic_id', c.id).eq('stage', 'new').gte('created_at', since).lte('created_at', cut).order('created_at').limit(60);
    if (error) throw error; subs = (data || []).map((l) => ({ id: l.id, name: l.name, contact: l.contact_id ? { id: l.contact_id } : null }));
  } else {
    const { data, error } = await sb.from('contacts').select('id,name,phone,opted_out,last_visit').eq('clinic_id', c.id).not('last_visit', 'is', null).lte('last_visit', cut.slice(0, 10)).order('last_visit', { ascending: false }).limit(60);
    if (error) throw error; subs = (data || []).map((k) => ({ id: k.id, name: k.name || prettyPhone(k.phone), contact: k }));
  }
  if (!subs.length || !r.id) return subs;
  const { data: done } = await sb.from('automation_runs').select('subject_id').eq('rule_id', r.id).in('subject_id', subs.map((s) => s.id));
  const seen = new Set((done || []).map((x) => x.subject_id)); return subs.filter((s) => !seen.has(s.id));
}
async function runAutomations() { // εκτελεί τους ΕΝΕΡΓΟΥΣ κανόνες της κλινικής· έως 20 ανά κανόνα και φορά
  const c = state.clinic; if (!c?.addons?.automations) return 0; let n = 0;
  const { data: rules } = await sb.from('automation_rules').select('*').eq('clinic_id', c.id).eq('enabled', true);
  for (const r of (rules || []).filter((x) => x.enabled === true && x.clinic_id === c.id)) {
    if (auBlock(r)) continue; let subs = []; try { subs = (await auCandidates(r, false)).slice(0, 20); } catch { continue; }
    for (const s of subs) {
      const { data: run, error } = await sb.from('automation_runs').insert({ clinic_id: c.id, rule_id: r.id, subject_id: s.id, subject_name: (s.name || '').slice(0, 120) }).select('id').single();
      if (error || !run?.id) continue; // το πήρε άλλη συσκευή ή ο κανόνας έκλεισε
      let result = 'skipped', note = '';
      try {
        if (r.action === 'task') { const { error: e } = await sb.from('tasks').insert({ clinic_id: c.id, title: r.task_title.replaceAll('{όνομα}', s.name || 'πελάτης').slice(0, 200), body: `Αυτόματα από τον κανόνα «${r.name}».`, priority: r.task_priority, contact_id: s.contact?.id || null, created_name: 'Αυτοματισμός' }); if (e) throw e; result = 'task'; }
        else if (!s.contact?.phone) note = 'Το ραντεβού δεν έχει πελάτη με κινητό';
        else if (s.contact.opted_out) note = 'Δεν θέλει μηνύματα';
        else if (!isMobile(s.contact.phone)) note = 'Δεν είναι κινητό';
        else { const q = await queueMessages('review', [s.contact], c.review_template); result = q ? (c.sms_mode === 'test' ? 'test' : 'queued') : 'skipped'; }
      } catch (e) { result = 'failed'; note = String(e.message || e).slice(0, 300); }
      await sb.from('automation_runs').update({ result, note }).eq('id', run.id); n++;
    }
  }
  return n;
}
function autoTick() { // μία φορά ανά 10 λεπτά και κλινική, όσο η εφαρμογή είναι ανοιχτή
  const c = state.clinic; if (!c?.addons?.automations) return; const k = 'rv_auto_' + c.id, last = Number(sessionStorage.getItem(k) || 0);
  if (Date.now() - last < 600000) return; sessionStorage.setItem(k, String(Date.now())); runAutomations().catch(() => {});
}
async function viewAutomations() {
  const c = state.clinic;
  skyHead('Αυτοματισμοί', 'Κανόνες που κάνουν μόνοι τους τη δουλειά ρουτίνας: όταν συμβεί κάτι, μπαίνει εργασία ή φεύγει το αίτημα κριτικής.');
  if (!c.addons?.automations) return lockedAddon('automations');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const [{ data: R, error }, { data: H }] = await Promise.all([
    sb.from('automation_rules').select('*').eq('clinic_id', c.id).order('created_at'),
    sb.from('automation_runs').select('*').eq('clinic_id', c.id).gte('created_at', new Date(Date.now() - 30 * 86400000).toISOString()).order('created_at', { ascending: false }).limit(200),
  ]);
  if (state.tab !== 'automations' || state.clinic.id !== c.id) return;
  if (error) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσαν οι κανόνες: ${esc(error.message)}</p></section>`; return; }
  au.rules = R || []; au.runs = H || []; const live = c.sms_mode === 'live', cnt = (x) => au.runs.filter((h) => h.result === x).length;
  const rule = (r) => { const b = auBlock(r); return `<div class="tk-row" data-id="${r.id}"><span class="tk-ic ${r.enabled ? 'gold' : ''}">${ic(r.action === 'task' ? 'tasks' : 'reviews')}</span><div class="tk-main"><b>${esc(r.name)}</b><small>${ATRIG[r.trigger].name} → ${AACT[r.action]}${r.action === 'task' ? ': ' + esc(r.task_title) : ''}</small>
    <div class="tk-meta"><span class="chip">${esc(auWhen(r))}</span><span class="chip ${r.enabled ? 'ok' : ''}">${r.enabled ? 'Ενεργός' : 'Ανενεργός'}</span>${b ? `<span class="chip bad">${esc(b)}</span>` : ''}${r.action === 'review_sms' ? `<span class="chip ${live ? '' : 'gold'}">${live ? 'Στέλνει SMS, με το μηνιαίο όριο' : 'Αυτόματα SMS κλειστά: δεν στέλνει'}</span>` : ''}</div></div>
    <div class="tk-acts"><button class="ghost sm" data-dry>Δοκιμή</button><button class="ghost sm" data-edit>Αλλαγή</button><label class="switch"><input type="checkbox" data-on ${r.enabled ? 'checked' : ''} ${b && !r.enabled ? 'disabled' : ''}>${r.enabled ? 'Ανοιχτός' : 'Κλειστός'}</label></div></div>`; };
  $('view').innerHTML = `<p class="rx-note">${ic('alert')}<span>Κάθε κανόνας ξεκινά ανενεργός και τον ανοίγετε εσείς. Οι κανόνες ελέγχονται όσο κάποιος στην κλινική έχει ανοιχτή την εφαρμογή. Τα SMS κριτικής ακολουθούν τον διακόπτη αυτόματων SMS και το μηνιαίο όριό σας.</span></p>
  <div class="tiles">
    <div class="tile"><span class="lb">Ενεργοί κανόνες</span><b class="v">${au.rules.filter((r) => r.enabled).length}</b><span class="d">από ${au.rules.length}</span></div>
    <div class="tile"><span class="lb">Εργασίες (30 ημ.)</span><b class="v">${cnt('task')}</b><span class="d">δημιουργήθηκαν αυτόματα</span></div>
    <div class="tile"><span class="lb">Αιτήματα κριτικής (30 ημ.)</span><b class="v">${cnt('queued')}</b><span class="d">${cnt('test') ? cnt('test') + ' δοκιμαστικά, δεν στάλθηκαν' : 'μπήκαν στην ουρά SMS'}</span></div>
    <div class="tile ${cnt('failed') ? 'warn' : ''}"><span class="lb">Παραλείψεις</span><b class="v">${cnt('skipped') + cnt('failed')}</b><span class="d">${cnt('failed') ? cnt('failed') + ' απέτυχαν' : 'χωρίς σφάλματα'}</span></div></div>
  <section class="panel"><div class="panel-head"><h2>Οι κανόνες σας</h2><span style="flex:1"></span><button class="gold sm" id="auNew">${ic('plus')}Νέος κανόνας</button></div>
    <div id="auRules">${au.rules.length ? au.rules.map(rule).join('') : `<div class="empty">${ic('bolt')}<b>Κανένας κανόνας ακόμα.</b><p>Ξεκινήστε από ένα έτοιμο παράδειγμα πιο κάτω. Μπαίνει ανενεργό, το δοκιμάζετε και το ανοίγετε όταν είστε έτοιμοι.</p></div>`}</div></section>
  <section class="panel"><div class="panel-head"><h2>Έτοιμα παραδείγματα</h2></div>
    <div id="auRec">${ARECIPES.map((x, i) => `<div class="tk-row"><span class="tk-ic">${ic(x.action === 'task' ? 'tasks' : 'reviews')}</span><div class="tk-main"><b>${esc(x.name)}</b><small>${esc(x.sub)}</small></div><div class="tk-acts"><button class="ghost sm" data-rec="${i}">${ic('plus')}Προσθήκη</button></div></div>`).join('')}</div></section>
  <section class="panel"><div class="panel-head"><h2>Τι έγινε τις τελευταίες 30 ημέρες</h2></div>
    ${au.runs.length ? au.runs.slice(0, 40).map((h) => `<div class="tk-row"><span class="tk-ic">${ic(h.result === 'task' ? 'tasks' : h.result === 'skipped' || h.result === 'failed' ? 'alert' : 'reviews')}</span><div class="tk-main"><b>${esc(h.subject_name || 'Πελάτης')}</b><small>${esc(au.rules.find((r) => r.id === h.rule_id)?.name || 'Κανόνας')}${h.note ? ' · ' + esc(h.note) : ''}</small></div><div class="tk-acts"><span class="chip ${ARES[h.result][1]}">${ARES[h.result][0]}</span><span class="chip">${dm(h.created_at)}</span></div></div>`).join('') : '<p class="hint">Δεν έχει τρέξει ακόμα κανένας κανόνας.</p>'}</section>`;
  $('auNew').onclick = () => openAutoRule(null);
  $('auRec').onclick = (e) => { const b = e.target.closest('[data-rec]'); if (b) openAutoRule(null, ARECIPES[Number(b.dataset.rec)]); };
  $('auRules').onclick = (e) => { const row = e.target.closest('[data-id]'); if (!row) return; const r = au.rules.find((x) => x.id === row.dataset.id);
    if (e.target.closest('[data-edit]')) openAutoRule(r); else if (e.target.closest('[data-dry]')) openAutoDry(r); };
  $('auRules').onchange = async (e) => { const box = e.target.closest('[data-on]'); if (!box) return; const r = au.rules.find((x) => x.id === box.closest('[data-id]').dataset.id);
    const { error: er } = await sb.from('automation_rules').update({ enabled: box.checked }).eq('id', r.id); if (er) { box.checked = !box.checked; return toast(er.message, 'alert'); }
    toast(box.checked ? 'Ο κανόνας ενεργοποιήθηκε. Ισχύει για ό,τι συμβεί από εδώ και πέρα.' : 'Ο κανόνας απενεργοποιήθηκε.'); viewAutomations(); };
}
async function openAutoDry(r) {
  sheetShell('Δοκιμή κανόνα', esc(r.name), `<p class="hint">Δεν γίνεται καμία ενέργεια και δεν στέλνεται τίποτα. Βλέπετε ποιους θα αφορούσε ο κανόνας με τα στοιχεία των τελευταίων 30 ημερών.</p><div id="adBody"><div class="skel" style="height:120px"></div></div>`);
  let subs; try { subs = await auCandidates(r, true); } catch (e) { $('adBody').innerHTML = `<p class="hint">Δεν έγινε ο έλεγχος: ${esc(e.message || '')}${auBlock(r) ? ' · ' + esc(auBlock(r)) : ''}</p>`; return; }
  const what = (s) => (r.action === 'task' ? 'Εργασία: ' + r.task_title.replaceAll('{όνομα}', s.name || 'πελάτης') : !s.contact?.phone ? 'Χωρίς κινητό: θα παραλειφθεί' : s.contact.opted_out ? 'Δεν θέλει μηνύματα: θα παραλειφθεί' : !isMobile(s.contact.phone) ? 'Δεν είναι κινητό: θα παραλειφθεί' : 'SMS κριτικής στο ' + prettyPhone(s.contact.phone));
  $('adBody').innerHTML = subs.length ? `<p><b>${subs.length}${subs.length === 60 ? '+' : ''}</b> ${subs.length === 1 ? 'περίπτωση' : 'περιπτώσεις'}</p>${subs.slice(0, 25).map((s) => `<div class="tk-row"><span class="tk-ic">${ic(r.action === 'task' ? 'tasks' : 'reviews')}</span><div class="tk-main"><b>${esc(s.name || 'Πελάτης')}</b><small>${esc(what(s))}</small></div></div>`).join('')}${subs.length > 25 ? `<p class="hint">και ${subs.length - 25} ακόμη</p>` : ''}` : '<p class="hint">Με τα στοιχεία των τελευταίων 30 ημερών ο κανόνας δεν θα έκανε τίποτα.</p>';
}
function openAutoRule(r, pre = {}) {
  const c = state.clinic, v = { name: '', trigger: 'appt_completed', delay_value: 1, delay_unit: 'hours', action: 'task', task_title: '', task_priority: 'normal', ...pre, ...(r || {}) };
  sheetShell(r ? 'Αλλαγή κανόνα' : 'Νέος κανόνας', r ? (r.enabled ? 'Ενεργός' : 'Ανενεργός') : 'Αποθηκεύεται ανενεργός. Τον ανοίγετε εσείς μετά.',
    `<label for="arName">Όνομα</label><input id="arName" maxlength="120" value="${esc(v.name)}" placeholder="π.χ. Τηλέφωνο σε όποιον δεν ήρθε">
    <label for="arTrig">Όταν</label><select id="arTrig">${Object.entries(ATRIG).map(([k, t]) => `<option value="${k}" ${k === v.trigger ? 'selected' : ''}>${t.name}</option>`).join('')}</select>
    <label>Πόσο μετά</label><div class="grid2"><input id="arVal" type="number" min="0" max="1000" step="1" value="${v.delay_value}"><select id="arUnit">${Object.entries(AUNIT).map(([k, u]) => `<option value="${k}" ${k === v.delay_unit ? 'selected' : ''}>${u[1]}</option>`).join('')}</select></div>
    <label for="arAct">Τότε</label><select id="arAct">${Object.entries(AACT).map(([k, l]) => `<option value="${k}" ${k === v.action ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <div id="arTask"><label for="arTitle">Τίτλος εργασίας</label><input id="arTitle" maxlength="200" value="${esc(v.task_title)}" placeholder="π.χ. Καλέστε {όνομα}"><p class="hint">Το {όνομα} γίνεται το όνομα του πελάτη.</p>
      <label for="arPri">Προτεραιότητα</label><select id="arPri">${[['low', 'Χαμηλή'], ['normal', 'Κανονική'], ['high', 'Υψηλή'], ['urgent', 'Επείγον']].map(([k, l]) => `<option value="${k}" ${k === v.task_priority ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <p class="hint" id="arSms">Στέλνεται το δικό σας κείμενο κριτικής, από την ίδια ουρά με τα υπόλοιπα αιτήματα. ${c.sms_mode === 'live' ? 'Τα αυτόματα SMS είναι ανοιχτά: κάθε αποστολή χρεώνεται και μετρά στο μηνιαίο όριο.' : 'Τα αυτόματα SMS είναι κλειστά: τα αιτήματα θα καταγράφονται ως δοκιμαστικά και δεν θα στέλνονται.'}</p>
    <p class="hint" id="arNeed"></p>
    <div class="row" style="margin-top:18px"><button class="gold" id="arSave" style="flex:1;min-height:50px">${r ? 'Αποθήκευση' : 'Αποθήκευση (ανενεργός)'}</button>${r ? '<button class="ghost" id="arDel">Διαγραφή</button>' : ''}</div>`);
  const sync = () => { const t = $('arTrig').value; if (t !== 'appt_completed' && $('arAct').value === 'review_sms') $('arAct').value = 'task'; $('arAct').querySelector('[value=review_sms]').disabled = t !== 'appt_completed';
    const a = $('arAct').value; $('arTask').classList.toggle('hide', a !== 'task'); $('arSms').classList.toggle('hide', a !== 'review_sms');
    const b = auBlock({ trigger: t, action: a }); $('arNeed').textContent = b ? b + '. Ο κανόνας αποθηκεύεται, αλλά δεν ανοίγει μέχρι τότε.' : ''; };
  $('arTrig').onchange = $('arAct').onchange = sync; sync();
  $('arSave').onclick = async () => {
    const row = { name: $('arName').value.trim(), trigger: $('arTrig').value, delay_value: Math.max(0, Math.min(1000, Math.round(Number($('arVal').value) || 0))), delay_unit: $('arUnit').value, action: $('arAct').value, task_title: $('arTitle').value.trim(), task_priority: $('arPri').value };
    if (!row.name) return $('arName').focus(); if (row.action === 'task' && !row.task_title) return $('arTitle').focus();
    if (!r && au.rules.length >= 20) return toast('Έως 20 κανόνες ανά κλινική.', 'alert');
    $('arSave').disabled = true;
    const { error } = r ? await sb.from('automation_rules').update(row).eq('id', r.id) : await sb.from('automation_rules').insert({ ...row, clinic_id: c.id, created_name: state.user.email });
    if (error) { $('arSave').disabled = false; return toast(error.message, 'alert'); }
    $('sheet').close(); toast(r ? 'Ο κανόνας αποθηκεύτηκε.' : 'Ο κανόνας προστέθηκε ανενεργός.'); viewAutomations();
  };
  if ($('arDel')) $('arDel').onclick = async () => { const b = $('arDel'); if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Πατήστε ξανά για διαγραφή'; return; } const { error } = await sb.from('automation_rules').delete().eq('id', r.id); if (error) return toast(error.message, 'alert'); $('sheet').close(); toast('Ο κανόνας διαγράφηκε.'); viewAutomations(); };
}

// ---------- ΕΡΓΑΝΗ (πρόσθετο· κάρτα εργασίας και ωράριο προσωπικού, από το ClinicBrain Medical OS) ----------
// Προετοιμασία: ποιοι χτυπούν κάρτα, ωράριο εβδομάδας, έναρξη/λήξη βάρδιας, αποκλίσεις. ΤΙΠΟΤΑ δεν υποβάλλεται στο ΕΡΓΑΝΗ ΙΙ, δεν ζητούνται κωδικοί.
const EDAYS = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'], EWEEK = [1, 2, 3, 4, 5, 6, 0];
const EPLAN = [
  ['Προετοιμασία μέσα στο Astra Stars', 'Ποιοι εργαζόμενοι έχουν κάρτα, εβδομαδιαίο ωράριο, χτύπημα έναρξης και λήξης, ημερήσιος έλεγχος αποκλίσεων. Χωρίς υποβολή.', true],
  ['Σύνδεση με το ΕΡΓΑΝΗ ΙΙ', 'Στοιχεία εργοδότη και παραρτήματος, κωδικοί διαλειτουργικότητας αποθηκευμένοι κρυπτογραφημένα στον διακομιστή, δοκιμαστικό περιβάλλον πρώτα.', false],
  ['Υποβολή κάρτας εργασίας σε πραγματικό χρόνο', 'Κάθε χτύπημα φεύγει στο ΕΡΓΑΝΗ με ουρά, επανάληψη σε αποτυχία και αποδεικτικό υποβολής ανά εγγραφή.', false],
  ['Δήλωση ωραρίου, αλλαγών και υπερωριών', 'Το ωράριο της εβδομάδας δηλώνεται από εδώ. Αλλαγές βάρδιας, υπερωρίες και άδειες περνούν με έγκριση του υπευθύνου.', false],
  ['Φύλακας συμμόρφωσης', 'Ειδοποίηση όταν κάποιος δεν χτύπησε, όταν η κάρτα αποκλίνει από το δηλωμένο ωράριο ή όταν μια υποβολή απορρίφθηκε. Μηνιαία αναφορά για τον λογιστή.', false],
];
const eg = { view: 'card' };
const eMin = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
const eDur = (min) => `${Math.floor(min / 60)}ω ${String(Math.round(min % 60)).padStart(2, '0')}΄`;
const eSlot = (s, wd) => { const x = s.schedule?.[wd]; return Array.isArray(x) && x[0] && x[1] && eMin(x[1]) > eMin(x[0]) ? x : null; };
function eState(punches, staffId) { // χτυπήματα της ημέρας → κατάσταση κάρτας
  const mine = punches.filter((p) => p.staff_id === staffId).sort((a, b) => a.at.localeCompare(b.at)); let minutes = 0, open = null;
  for (const p of mine) { if (p.kind === 'in' && !open) open = p.at; else if (p.kind === 'out' && open) { minutes += (Date.parse(p.at) - Date.parse(open)) / 60000; open = null; } }
  return { punches: mine, working: !!open, since: open, minutes: Math.max(0, Math.round(minutes)), next: open ? 'out' : 'in' };
}
function eDev(slot, st, tol) { // απόκλιση από το δηλωμένο ωράριο της ημέρας
  if (!slot) return st.minutes ? ['χωρίς δηλωμένο ωράριο', st.minutes] : null; const diff = st.minutes - (eMin(slot[1]) - eMin(slot[0]));
  if (st.working || !st.punches.length || Math.abs(diff) <= tol) return null; return [diff > 0 ? 'πάνω από το δηλωμένο' : 'κάτω από το δηλωμένο', Math.abs(diff)];
}
function eAfmOk(afm) { const s = String(afm || '').trim(); if (!/^\d{9}$/.test(s) || s === '000000000') return false; const sum = [...s.slice(0, 8)].reduce((a, d, i) => a + Number(d) * 2 ** (8 - i), 0); return (sum % 11) % 10 === Number(s[8]); }
async function viewErgani() {
  const c = state.clinic;
  skyHead('ΕΡΓΑΝΗ', 'Κάρτα εργασίας και ωράριο του προσωπικού σας, σε ένα σημείο.');
  if (!c.addons?.ergani) return lockedAddon('ergani');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const [{ data: S, error }, { data: P }, { data: C }] = await Promise.all([
    sb.from('ergani_staff').select('*').eq('clinic_id', c.id).order('name'),
    sb.from('ergani_punches').select('*').eq('clinic_id', c.id).gte('at', d0.toISOString()).order('at'),
    sb.from('ergani_config').select('*').eq('clinic_id', c.id).maybeSingle(),
  ]);
  if (state.tab !== 'ergani' || state.clinic.id !== c.id) return;
  if (error) { $('view').innerHTML = `<section class="panel"><p class="hint">Δεν φόρτωσε η ενότητα: ${esc(error.message)}</p></section>`; return; }
  const staff = S || [], on = staff.filter((s) => s.active), punches = P || [], cfg = C || { employer_afm: '', branch: '0', tolerance_min: 15 }, wd = new Date().getDay();
  const st = Object.fromEntries(on.map((s) => [s.id, eState(punches, s.id)])), devs = on.map((s) => [s, eDev(eSlot(s, wd), st[s.id], cfg.tolerance_min)]).filter((x) => x[1]);
  const body = {
    card: () => (on.length ? `<div class="eg-cards">${on.map((s) => { const x = st[s.id], sl = eSlot(s, wd); return `<article class="eg-card ${x.working ? 'in' : ''}" data-id="${s.id}"><div><b>${esc(s.name)}</b><small>${esc(s.title || 'Εργαζόμενος')} · ${sl ? `δηλωμένο ${sl[0]}–${sl[1]}` : 'χωρίς ωράριο σήμερα'}</small></div>
        <p class="eg-time">${x.working ? `Μέσα από ${hm(x.since)}` : x.punches.length ? `Σύνολο ${eDur(x.minutes)}` : 'Δεν έχει χτυπήσει'}</p>
        <div class="tk-meta">${x.punches.map((p) => `<span class="chip ${p.kind === 'in' ? 'ok' : ''}">${p.kind === 'in' ? 'Έναρξη' : 'Λήξη'} ${hm(p.at)}</span>`).join('')}</div>
        <div class="row"><button class="${x.next === 'in' ? 'gold' : 'ghost'}" data-punch="${x.next}" style="flex:1">${x.next === 'in' ? 'Έναρξη βάρδιας' : 'Λήξη βάρδιας'}</button>${x.punches.length ? '<button class="ghost sm" data-undo>Αναίρεση τελευταίου</button>' : ''}</div></article>`; }).join('')}</div>
        ${devs.length ? `<p class="rx-note" style="margin-top:14px">${ic('alert')}<span>${devs.map(([s, d]) => `<b>${esc(s.name)}</b>: ${eDur(d[1])} ${d[0]}`).join(' · ')}</span></p>` : ''}`
      : `<div class="empty">${ic('clock')}<b>Κανένας εργαζόμενος με κάρτα ακόμα.</b><p>Προσθέστε τους εργαζόμενους και το ωράριό τους στην καρτέλα «Εργαζόμενοι».</p></div>`),
    schedule: () => (on.length ? `<div class="table-wrap"><table class="eg-table"><thead><tr><th>Εργαζόμενος</th>${EWEEK.map((w) => `<th>${EDAYS[w].slice(0, 3)}</th>`).join('')}<th>Σύνολο</th></tr></thead><tbody>${on.map((s) => { let tot = 0; return `<tr><td><b>${esc(s.name)}</b></td>${EWEEK.map((w) => { const sl = eSlot(s, w); if (sl) tot += eMin(sl[1]) - eMin(sl[0]); return `<td>${sl ? `${sl[0]}–${sl[1]}` : '<span class="faint">ρεπό</span>'}</td>`; }).join('')}<td><b>${eDur(tot)}</b></td></tr>`; }).join('')}</tbody></table></div><p class="hint">Όταν συνδεθεί το ΕΡΓΑΝΗ, αυτό θα είναι το ωράριο που δηλώνεται κάθε εβδομάδα.</p>`
      : '<p class="hint">Δεν υπάρχει ωράριο ακόμα. Προσθέστε εργαζόμενους.</p>'),
    people: () => `${staff.map((s) => `<div class="tk-row" data-id="${s.id}"><span class="ava">${esc(initials(s.name))}</span><div class="tk-main"><b>${esc(s.name)}</b><small>${esc(s.title || 'Εργαζόμενος')}</small><div class="tk-meta"><span class="chip ${s.active ? 'ok' : ''}">${s.active ? 'Χτυπά κάρτα' : 'Χωρίς κάρτα'}</span></div></div><div class="tk-acts"><button class="ghost sm" data-edit>Αλλαγή</button></div></div>`).join('') || `<div class="empty">${ic('team')}<b>Κανένας εργαζόμενος ακόμα.</b><p>Ο ιδιοκτήτης συνήθως δεν έχει κάρτα. Προσθέστε όσους χτυπούν.</p></div>`}
      <div class="row" style="margin-top:14px"><button class="gold sm" id="egAdd">${ic('plus')}Νέος εργαζόμενος</button></div>`,
    setup: () => `<div class="grid2"><div><label for="egAfm">ΑΦΜ εργοδότη</label><input id="egAfm" inputmode="numeric" maxlength="9" placeholder="9 ψηφία" value="${esc(cfg.employer_afm)}"></div><div><label for="egBr">Αριθμός παραρτήματος</label><input id="egBr" inputmode="numeric" maxlength="4" value="${esc(cfg.branch)}"></div></div>
      <label for="egTol">Ανοχή απόκλισης (λεπτά)</label><input id="egTol" type="number" min="0" max="60" value="${Number(cfg.tolerance_min)}" style="max-width:160px">
      <div class="row" style="margin-top:14px"><button class="gold" id="egSave">Αποθήκευση</button></div>
      <p class="hint">Οι κωδικοί διαλειτουργικότητας του ΕΡΓΑΝΗ δεν ζητούνται εδώ και δεν αποθηκεύονται πουθενά. Θα χρειαστούν μόνο όταν ανοίξει η σύνδεση.</p>`,
    plan: () => EPLAN.map(([t, b, done], i) => `<div class="tk-row"><span class="tk-ic ${done ? 'gold' : ''}">${done ? ic('check') : i + 1}</span><div class="tk-main"><b>${t}</b><small>${b}</small></div><div class="tk-acts"><span class="chip ${done ? 'ok' : ''}">${done ? 'Έτοιμο' : 'Επόμενο'}</span></div></div>`).join(''),
  };
  $('view').innerHTML = `<p class="rx-note">${ic('alert')}<span><b>Προετοιμασία.</b> Ό,τι καταγράφεται εδώ δεν υποβάλλεται στο ΕΡΓΑΝΗ. Μέχρι να ανοίξει η σύνδεση, η κάρτα χτυπιέται όπως σήμερα (εφαρμογή ΕΡΓΑΝΗ ή λογιστής).</span></p>
  <div class="tiles"><div class="tile"><span class="lb">Με κάρτα</span><b class="v">${on.length}</b><span class="d">από ${staff.length} εργαζόμενους</span></div>
    <div class="tile"><span class="lb">Μέσα τώρα</span><b class="v">${on.filter((s) => st[s.id].working).length}</b><span class="d">σε βάρδια</span></div>
    <div class="tile ${devs.length ? 'warn' : ''}"><span class="lb">Αποκλίσεις σήμερα</span><b class="v">${devs.length}</b><span class="d">ανοχή ${cfg.tolerance_min}΄</span></div>
    <div class="tile"><span class="lb">Υποβολές στο ΕΡΓΑΝΗ</span><b class="v">—</b><span class="d">δεν έχει συνδεθεί</span></div></div>
  <section class="panel"><div class="panel-head"><div class="seg" id="egSeg">${[['card', 'Κάρτα σήμερα'], ['schedule', 'Ωράριο εβδομάδας'], ['people', 'Εργαζόμενοι'], ['setup', 'Στοιχεία'], ['plan', 'Πλάνο']].map(([k, l]) => `<button data-k="${k}" class="${eg.view === k ? 'on' : ''}">${l}</button>`).join('')}</div></div><div id="egBody">${body[eg.view]()}</div></section>`;
  $('egSeg').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { eg.view = b.dataset.k; viewErgani(); } };
  $('egBody').onclick = async (e) => {
    const row = e.target.closest('[data-id]'), s = row && staff.find((x) => x.id === row.dataset.id);
    if (e.target.closest('#egAdd')) return openErganiStaff(null);
    if (!s) return;
    if (e.target.closest('[data-edit]')) return openErganiStaff(s);
    const pb = e.target.closest('[data-punch]');
    if (pb) { pb.disabled = true; const { error: er } = await sb.from('ergani_punches').insert({ clinic_id: c.id, staff_id: s.id, kind: pb.dataset.punch, created_name: state.user.email }); if (er) { pb.disabled = false; return toast(er.message, 'alert'); } toast(pb.dataset.punch === 'in' ? 'Καταγράφηκε η έναρξη βάρδιας.' : 'Καταγράφηκε η λήξη βάρδιας.'); return viewErgani(); }
    if (e.target.closest('[data-undo]')) { const last = st[s.id].punches.at(-1); if (!last) return; const { error: er } = await sb.from('ergani_punches').delete().eq('id', last.id); if (er) return toast(er.message, 'alert'); toast('Το τελευταίο χτύπημα αναιρέθηκε.'); viewErgani(); }
  };
  if ($('egSave')) $('egSave').onclick = async () => {
    const afm = $('egAfm').value.trim(), branch = $('egBr').value.trim() || '0', tol = Number($('egTol').value);
    if (afm && !eAfmOk(afm)) return toast('Το ΑΦΜ δεν είναι έγκυρο.', 'alert'); if (!/^\d{1,4}$/.test(branch)) return toast('Ο αριθμός παραρτήματος έχει έως 4 ψηφία.', 'alert'); if (!Number.isInteger(tol) || tol < 0 || tol > 60) return toast('Η ανοχή είναι από 0 έως 60 λεπτά.', 'alert');
    const { error: er } = await sb.from('ergani_config').upsert({ clinic_id: c.id, employer_afm: afm, branch, tolerance_min: tol, updated_at: new Date().toISOString() }); if (er) return toast(er.message, 'alert'); toast('Αποθηκεύτηκε.'); viewErgani();
  };
}
function openErganiStaff(s) {
  const c = state.clinic;
  sheetShell(s ? 'Αλλαγή εργαζομένου' : 'Νέος εργαζόμενος', 'Όνομα και δηλωμένο ωράριο εβδομάδας.',
    `<label for="esName">Ονοματεπώνυμο</label><input id="esName" maxlength="120" value="${esc(s?.name || '')}">
    <label for="esTitle">Θέση</label><input id="esTitle" maxlength="80" placeholder="π.χ. Υποδοχή" value="${esc(s?.title || '')}">
    <label>Ωράριο</label><div class="eg-week">${EWEEK.map((w) => { const sl = s ? eSlot(s, w) : (w >= 1 && w <= 5 ? ['09:00', '17:00'] : null); return `<div class="eg-day" data-w="${w}"><label class="switch"><input type="checkbox" ${sl ? 'checked' : ''}>${EDAYS[w]}</label><input type="time" data-a value="${sl ? sl[0] : '09:00'}" aria-label="Από"><input type="time" data-b value="${sl ? sl[1] : '17:00'}" aria-label="Έως"></div>`; }).join('')}</div>
    <label class="switch big" style="margin-top:14px"><input type="checkbox" id="esOn" ${!s || s.active ? 'checked' : ''}>Χτυπά κάρτα</label>
    <div class="row" style="margin-top:18px"><button class="gold" id="esSave" style="flex:1;min-height:50px">Αποθήκευση</button>${s ? '<button class="ghost" id="esDel">Διαγραφή</button>' : ''}</div>`);
  $('esSave').onclick = async () => {
    const name = $('esName').value.trim(); if (!name) return $('esName').focus(); const schedule = {};
    for (const d of document.querySelectorAll('.eg-day')) { if (!d.querySelector('input[type=checkbox]').checked) continue; const a = d.querySelector('[data-a]').value, b = d.querySelector('[data-b]').value; if (!a || !b || eMin(b) <= eMin(a)) return toast(`${EDAYS[d.dataset.w]}: η λήξη πρέπει να είναι μετά την έναρξη.`, 'alert'); schedule[d.dataset.w] = [a, b]; }
    const row = { name, title: $('esTitle').value.trim(), schedule, active: $('esOn').checked }; $('esSave').disabled = true;
    const { error } = s ? await sb.from('ergani_staff').update(row).eq('id', s.id) : await sb.from('ergani_staff').insert({ ...row, clinic_id: c.id });
    if (error) { $('esSave').disabled = false; return toast(error.message, 'alert'); } $('sheet').close(); toast('Αποθηκεύτηκε.'); eg.view = 'people'; viewErgani();
  };
  if ($('esDel')) $('esDel').onclick = async () => { const b = $('esDel'); if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Πατήστε ξανά: σβήνονται και τα χτυπήματά του'; return; } const { error } = await sb.from('ergani_staff').delete().eq('id', s.id); if (error) return toast(error.message, 'alert'); $('sheet').close(); toast('Ο εργαζόμενος διαγράφηκε.'); viewErgani(); };
}

// ---------- Βοηθός AI (πρόσθετο· από το «Ρώτα το ιατρείο» του ClinicBrain Medical OS) ----------
// Οι ερωτήσεις πάνε στην edge function stars-assistant. Στο μοντέλο φεύγουν μόνο η ερώτηση και συγκεντρωτικοί αριθμοί της κλινικής, όχι στοιχεία πελατών.
const AI_SUG = ['Πώς πήγαν οι κριτικές μας τις τελευταίες 30 ημέρες;', 'Τι έχουμε να προσέξουμε σήμερα;', 'Πόσα ραντεβού χάθηκαν αυτόν τον μήνα;', 'Ποια έξοδα ήταν τα μεγαλύτερα αυτόν τον μήνα;', 'Σε ποιο στάδιο κολλάνε τα leads μας;'];
const ai = { st: null, busy: false };
const aiKey = () => 'rv_ai_' + state.clinic.id;
const aiThread = () => { try { return JSON.parse(sessionStorage.getItem(aiKey()) || '[]'); } catch { return []; } };
const aiSave = (t) => { try { sessionStorage.setItem(aiKey(), JSON.stringify(t.slice(-16))); } catch { /* χωρίς αποθήκευση */ } };
async function aiCall(body) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/stars-assistant`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ ...body, clinicId: state.clinic.id }) });
  const j = await r.json().catch(() => ({})); if (!r.ok && !j.error) j.error = 'Ο βοηθός δεν απάντησε (' + r.status + ').'; return j;
}
async function viewAssistant() {
  const c = state.clinic;
  skyHead('Βοηθός AI', 'Ρωτήστε για την εικόνα της κλινικής σας: κριτικές, ραντεβού, εργασίες, leads, έσοδα και έξοδα.');
  if (!c.addons?.assistant) return lockedAddon('assistant');
  $('view').innerHTML = `<div class="panel"><div class="skel" style="height:220px"></div></div>`;
  ai.st = await aiCall({ action: 'status' }).catch(() => ({ ok: false, error: 'Δεν υπάρχει σύνδεση.' }));
  if (state.tab !== 'assistant' || state.clinic.id !== c.id) return;
  aiDraw();
}
function aiDraw() {
  const st = ai.st || {}, t = aiThread(), off = !st.ok ? (st.error || 'Ο βοηθός δεν είναι διαθέσιμος.') : !st.configured ? 'Ο Βοηθός AI δεν έχει ρυθμιστεί ακόμα. Η Astra πρέπει να ορίσει το κλειδί του μοντέλου.' : st.used >= st.cap ? `Φτάσατε το όριο των ${st.cap} ερωτήσεων για αυτόν τον μήνα.` : '';
  const turn = (x) => (x.role === 'user' ? `<div class="ai-turn me"><p>${esc(x.content)}</p></div>` : `<div class="ai-turn"><p>${esc(x.content).replace(/\n/g, '<br>')}</p>${x.scopes?.length ? `<small class="faint">Κοίταξα: ${esc(x.scopes.join(', '))}</small>` : ''}</div>`);
  $('view').innerHTML = `<p class="rx-note">${ic('alert')}<span>Ο βοηθός βλέπει μόνο συγκεντρωτικούς αριθμούς της κλινικής (πλήθη, ποσά, μέσους όρους). Δεν βλέπει ονόματα, τηλέφωνα ή καρτέλες πελατών, γι' αυτό μη γράφετε προσωπικά στοιχεία στην ερώτηση. Δεν δίνει ιατρικές συμβουλές.</span></p>
  <section class="panel ai-panel"><div class="panel-head"><h2>Συζήτηση</h2><span style="flex:1"></span>${st.ok ? `<span class="chip ${st.used >= st.cap ? 'bad' : ''}">${st.used} από ${st.cap} ερωτήσεις τον μήνα</span>` : ''}${t.length ? '<button class="ghost sm" id="aiNew">Νέα συζήτηση</button>' : ''}</div>
    <div class="ai-thread" id="aiThread">${t.length ? t.map(turn).join('') : `<div class="ai-sug"><small class="faint">Δοκιμάστε</small>${AI_SUG.map((s) => `<button class="ghost sm" data-sug>${esc(s)}</button>`).join('')}</div>`}${ai.busy ? '<div class="ai-turn"><p class="faint">Γράφει…</p></div>' : ''}</div>
    ${off ? `<p class="ai-off">${ic('lock')}<span>${esc(off)}</span></p>` : ''}
    <form id="aiForm" class="ai-form"><textarea id="aiQ" rows="2" maxlength="1500" placeholder="π.χ. Πώς πήγαν οι κριτικές μας αυτόν τον μήνα;" ${off || ai.busy ? 'disabled' : ''}></textarea><button class="gold" id="aiSend" ${off || ai.busy ? 'disabled' : ''}>Ρώτα</button></form></section>`;
  const th = $('aiThread'); th.scrollTop = th.scrollHeight;
  if ($('aiNew')) $('aiNew').onclick = () => { aiSave([]); aiDraw(); };
  th.onclick = (e) => { const b = e.target.closest('[data-sug]'); if (b && !$('aiQ').disabled) { $('aiQ').value = b.textContent; $('aiQ').focus(); } };
  $('aiQ').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('aiForm').requestSubmit(); } };
  $('aiForm').onsubmit = async (e) => {
    e.preventDefault(); const q = $('aiQ').value.trim(); if (q.length < 2 || ai.busy) return;
    const cid = state.clinic.id, hist = aiThread(); aiSave([...hist, { role: 'user', content: q }]); ai.busy = true; aiDraw();
    const j = await aiCall({ action: 'ask', question: q, history: hist.map(({ role, content }) => ({ role, content })) }).catch(() => ({ ok: false, error: 'Δεν υπάρχει σύνδεση.' }));
    ai.busy = false; if (state.clinic.id !== cid) return;
    if (j.ok) { aiSave([...aiThread(), { role: 'assistant', content: j.answer, scopes: j.scopes }]); ai.st = { ...ai.st, used: j.used, cap: j.cap }; }
    else { aiSave(hist); toast(j.error || 'Ο βοηθός δεν απάντησε.', 'alert'); if (j.code === 'not_configured') ai.st = { ...ai.st, configured: false }; }
    if (state.tab === 'assistant') { aiDraw(); if (!j.ok && $('aiQ')) $('aiQ').value = q; }
  };
}

// ---- Ύφος dashboard από την ιστοσελίδα της κλινικής (stars-brand διαβάζει το site, εδώ ο χρήστης διαλέγει) ----
async function brandCall(body) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/stars-brand`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  if ((!r || !r.ok) && !j.error) j.error = 'Η ανάγνωση της ιστοσελίδας δεν απάντησε. Δοκιμάστε ξανά.';
  return j;
}
function openThemeSheet(c, after) {
  const cur = cleanTheme(c.theme);
  let t = cur ? { ...cur } : null, found = null, logoPick = '';
  const sw = (id, lab, v) => `<label class="th-sw"><input type="color" id="${id}" value="${esc(v)}"><span>${lab}</span></label>`;
  const draw = () => {
    const box = $('thBody'); if (!box) return;
    if (!t) { box.innerHTML = cur ? '' : '<p class="hint">Γράψτε τη διεύθυνση της ιστοσελίδας σας και πατήστε «Διάβασε».</p>'; applyTheme(c); return; }
    box.innerHTML = `
      <div class="th-row">${sw('thBg', 'Φόντο', t.bg)}${sw('thInk', 'Γράμματα', t.ink)}${sw('thAcc', 'Έμφαση', t.accent)}</div>
      ${found?.colors?.length ? `<div class="th-row small soft">Χρώματα του site: ${found.colors.map((x) => `<button type="button" class="th-dot" data-c="${esc(x)}" style="background:${esc(x)}" aria-label="Έμφαση ${esc(x)}"></button>`).join('')}</div>` : ''}
      <div class="grid2" style="margin-top:6px">
        <div><label for="thFont">Γραμματοσειρά</label><input id="thFont" value="${esc(t.font || '')}" placeholder="όπως στο κλασικό"></div>
        <div><label for="thRad">Γωνίες</label><select id="thRad"><option value="">Όπως στο κλασικό</option><option value="4" ${t.radius != null && t.radius <= 6 ? 'selected' : ''}>Τετράγωνες</option><option value="12" ${t.radius != null && t.radius > 6 && t.radius < 18 ? 'selected' : ''}>Ελαφρά στρογγυλές</option><option value="22" ${t.radius != null && t.radius >= 18 ? 'selected' : ''}>Στρογγυλές</option></select></div>
      </div>
      <label class="switch" style="margin-top:12px"><input type="checkbox" id="thThin" ${t.weight && t.weight <= 300 ? 'checked' : ''}><span>Λεπτά γράμματα</span></label>
      <label class="switch"><input type="checkbox" id="thCaps" ${t.caps ? 'checked' : ''}><span>Τίτλοι με κεφαλαία</span></label>
      ${found?.logos?.length ? `<label style="margin-top:14px">Λογότυπο από το site (προαιρετικό)</label><div class="th-logos">${found.logos.map((l, i) => `<button type="button" class="th-logo ${logoPick === l.url ? 'on' : ''}" data-i="${i}"><img src="${esc(l.url)}" alt="" referrerpolicy="no-referrer" loading="lazy"></button>`).join('')}</div><p class="hint">Πατήστε αυτό που είναι το δικό σας λογότυπο. Αν δεν είναι κανένα, ανεβάστε το από τις Ρυθμίσεις.</p>` : ''}`;
    const read = () => { t = cleanTheme({ ...t, bg: $('thBg').value, ink: $('thInk').value, accent: $('thAcc').value, font: $('thFont').value.trim(), googleFont: !!$('thFont').value.trim(), radius: $('thRad').value === '' ? null : +$('thRad').value, weight: $('thThin').checked ? 300 : 0, caps: $('thCaps').checked }) || t; applyTheme({ ...c, theme: t }); };
    ['thBg', 'thInk', 'thAcc', 'thFont', 'thRad', 'thThin', 'thCaps'].forEach((id) => { $(id).onchange = () => { read(); draw(); }; });
    box.querySelectorAll('.th-dot').forEach((b) => { b.onclick = () => { $('thAcc').value = b.dataset.c; read(); draw(); }; });
    box.querySelectorAll('.th-logo').forEach((b) => { b.onclick = () => { const u = found.logos[+b.dataset.i].url; logoPick = logoPick === u ? '' : u; draw(); }; });
    applyTheme({ ...c, theme: t });
  };
  sheetShell('Ύφος από την ιστοσελίδα σας', 'Διαβάζουμε χρώματα, γραμματοσειρά και λογότυπο από το site σας. Βλέπετε την αλλαγή αμέσως πίσω από αυτό το παράθυρο και την κρατάτε μόνο αν σας αρέσει.',
    `<label for="thUrl">Ιστοσελίδα</label>
     <div class="row" style="gap:8px;flex-wrap:nowrap"><input id="thUrl" inputmode="url" autocomplete="url" placeholder="www.klinikimou.gr" value="${esc(c.website || '')}" style="flex:1;min-width:0"><button class="pri" id="thRead" type="button">Διάβασε</button></div>
     <div id="thBody" style="margin-top:14px"></div>
     <div class="row" style="margin-top:20px;gap:8px"><button class="gold" id="thSave" style="flex:1;min-height:48px">Αποθήκευση</button>${cur ? '<button class="ghost" id="thOff" type="button">Κλασική εμφάνιση</button>' : ''}</div>`);
  draw();
  const d = $('sheet'); let saved = false;
  d.addEventListener('close', () => { if (!saved) applyTheme(state.tab === 'admin' ? null : state.clinic); }, { once: true });
  $('thRead').onclick = async () => {
    const url = $('thUrl').value.trim(); if (!url) { toast('Γράψτε τη διεύθυνση της ιστοσελίδας.', 'alert'); return; }
    $('thRead').disabled = true; $('thRead').textContent = 'Διαβάζω…';
    const j = await brandCall({ url });
    if ($('thRead')) { $('thRead').disabled = false; $('thRead').textContent = 'Διάβασε'; }
    if (j.error || !j.style) { toast(j.error || 'Δεν βρέθηκε ύφος σε αυτή τη σελίδα.', 'alert'); return; }
    found = j; logoPick = '';
    t = cleanTheme({ bg: j.style.bg, ink: j.style.ink, accent: j.colors?.[0] || j.style.ink, font: j.style.font, googleFont: j.style.googleFont, weight: j.style.weight && j.style.weight <= 300 ? 300 : 0, radius: null, caps: false });
    if (!t) { toast('Δεν βγήκε ύφος από αυτή τη σελίδα. Διαλέξτε χρώματα με το χέρι.', 'alert'); t = cleanTheme({ bg: '#ffffff', ink: '#1a1a1a' }); }
    draw();
  };
  const store = async (theme) => {
    const upd = { theme, website: $('thUrl').value.trim().slice(0, 200) };
    if (theme && logoPick) { const l = await brandCall({ action: 'logo', url: logoPick }); if (l.data) { upd.logo_data = l.data; } else toast(l.error || 'Το λογότυπο δεν ήρθε· το ύφος αποθηκεύεται χωρίς αυτό.', 'alert'); }
    if (theme) upd.brand_color = theme.bg;
    const { error } = await sb.from('clinics').update(upd).eq('id', c.id);
    if (error) { toast(error.message, 'alert'); return; }
    Object.assign(c, upd); saved = true; d.close(); toast(theme ? 'Το ύφος αποθηκεύτηκε.' : 'Γυρίσατε στην κλασική εμφάνιση.'); if (after) after(); else render();
  };
  $('thSave').onclick = async () => { if (!t) { toast('Πατήστε πρώτα «Διάβασε» ή διαλέξτε χρώματα.', 'alert'); return; } $('thSave').disabled = true; await store(t); if ($('thSave')) $('thSave').disabled = false; };
  if ($('thOff')) $('thOff').onclick = () => store(null);
}
// ---- Στήσιμο νέου λογαριασμού: ερωτήσεις την πρώτη φορά που μπαίνει η κλινική ----
// Εμφανίζεται μόνο σε κλινικές που φτιάχτηκαν από τις 24/12/2026 και δεν το έχουν ολοκληρώσει (clinics.setup κενό). Οι παλιές δεν ρωτιούνται.
const SETUP_FROM = '2026-12-24';
let setupShown = false;
function needsSetup(c) { return !!c && !c.setup && String(c.created_at || '') >= SETUP_FROM; }
const ONB_STAR = 'M50.0 8.0L61.5 36.2L91.8 38.4L68.5 58.0L75.9 87.6L50.0 71.5L24.1 87.6L31.5 58.0L8.2 38.4L38.5 36.2Z';
// Το αστέρι του στησίματος: γεμίζει από κάτω προς τα πάνω (p από 0 έως 1)
const onbStar = (p = 1) => `<svg class="onb-star" viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="onbClip"><rect id="onbLvl" x="0" y="${100 - 100 * p}" width="100" height="100"/></clipPath></defs><path class="st-bg" d="${ONB_STAR}"/><path class="st-fg" d="${ONB_STAR}" clip-path="url(#onbClip)"/></svg>`;
const onbBurst = () => `<i class="onb-ring"></i>${Array.from({ length: 12 }, (_, i) => `<i class="onb-spark" style="--a:${i * 30}deg;--d:${i % 3 * 40}ms"></i>`).join('')}`;
// Δοκιμή της Astra (?setup=1): τρέχει όλη η ροή σαν νέος πελάτης, αλλά δεν γράφεται τίποτα στη βάση.
function openSetup(real) {
  setupShown = true;
  const trial = state.isAdmin && SETUP_TRY;
  const c = trial ? { ...real, theme: null, website: '', google_review_url: '', phone: '', sender_requested: '', sender_name: '', logo_data: '', setup: null } : real;
  const a = { url: c.website || '', name: c.name || '', phone: c.phone || '', sender: c.sender_requested || '', google: c.google_review_url || '', tpl: c.review_template || '' };
  let found = null, theme = cleanTheme(c.theme), logo = '', logoUrl = '', q = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  document.getElementById('onb')?.remove();
  const el = document.createElement('div'); el.id = 'onb'; el.className = 'onb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Στήσιμο λογαριασμού');
  document.body.appendChild(el);
  const g = (id) => el.querySelector('#' + id);
  const close = () => { el.classList.add('bye'); setTimeout(() => el.remove(), 450); };
  const later = () => { applyTheme(state.clinic); close(); };
  // Κάθε οθόνη φεύγει προς τα πάνω και η επόμενη ανεβαίνει από κάτω
  const show = (html, wire) => {
    const put = () => { el.innerHTML = `${trial ? '<span class="onb-try">Δοκιμή της Astra · δεν αποθηκεύεται τίποτα</span>' : ''}<div class="onb-card">${html}</div>`; el.scrollTop = 0; if (wire) wire(); const f = el.querySelector('[data-focus]'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 380); };
    const old = el.querySelector('.onb-card');
    if (old) { old.classList.add('out'); setTimeout(put, 240); } else put();
  };
  const fetchLogo = async (u) => { const l = await brandCall({ action: 'logo', url: u }); if (l.data && l.data.length < 380000) { logo = l.data; logoUrl = u; return true; } return false; };

  const urlStage = (msg = '') => show(`
    <div class="onb-mark">${onbStar(1)}</div>
    <h1>Καλώς ήρθατε στο Astra Stars</h1>
    <p class="onb-sub">Γράψτε την ιστοσελίδα σας. Παίρνουμε από εκεί τα χρώματα, τη γραμματοσειρά και το λογότυπό σας και στήνουμε τον λογαριασμό στο δικό σας ύφος.</p>
    <label for="obUrl" class="onb-lab">Η ιστοσελίδα σας</label>
    <input id="obUrl" data-focus inputmode="url" autocomplete="url" autocapitalize="off" spellcheck="false" placeholder="www.klinikimou.gr" value="${esc(a.url)}">
    <p class="onb-err" id="obErr">${esc(msg)}</p>
    <button class="gold onb-go" id="obGo" type="button">Ξεκινάμε</button>
    <div class="onb-links"><button class="quiet small" id="obNoSite" type="button">Δεν έχω ιστοσελίδα</button><button class="quiet small" id="obLater" type="button">Θα το κάνω αργότερα</button></div>`, () => {
    const go = () => { a.url = g('obUrl').value.trim(); if (!a.url) { g('obErr').textContent = 'Γράψτε τη διεύθυνση της ιστοσελίδας σας.'; return; } loadStage(); };
    g('obGo').onclick = go; g('obUrl').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    g('obNoSite').onclick = () => { a.url = ''; found = null; askStage(); };
    g('obLater').onclick = later;
  });

  const loadStage = () => show(`
    <div class="onb-load"><div class="onb-starwrap" id="obStar">${onbStar(0)}${onbBurst()}</div>
    <p class="onb-status" id="obStatus" aria-live="polite">Ανοίγουμε την ιστοσελίδα σας…</p></div>`, async () => {
    const lvl = g('onbLvl'), t0 = performance.now(); let done = false, p = 0, raf = 0;
    const set = (v) => { p = v; lvl.setAttribute('y', String(100 - 100 * v)); };
    const tick = () => { if (done) return; set(0.86 * (1 - Math.exp(-(performance.now() - t0) / 3800))); raf = requestAnimationFrame(tick); };
    tick();
    const say = (t) => { const x = g('obStatus'); if (!x) return; x.classList.add('swap'); setTimeout(() => { if (g('obStatus')) { x.textContent = t; x.classList.remove('swap'); } }, 180); };
    const t1 = setTimeout(() => say('Βρίσκουμε τα χρώματά σας…'), 1500);
    const [j] = await Promise.all([brandCall({ url: a.url }), wait(2800)]);
    clearTimeout(t1);
    if (j.error || !j.style) { done = true; cancelAnimationFrame(raf); urlStage(j.error || 'Δεν βρέθηκε ύφος σε αυτή τη σελίδα. Δοκιμάστε άλλη διεύθυνση ή συνεχίστε χωρίς ιστοσελίδα.'); return; }
    found = j;
    theme = cleanTheme({ bg: j.style.bg, ink: j.style.ink, accent: j.colors?.[0] || j.style.ink, font: j.style.font, googleFont: j.style.googleFont, weight: j.style.weight && j.style.weight <= 300 ? 300 : 0, radius: null, caps: false });
    if (j.logos?.length) { say('Παίρνουμε το λογότυπό σας…'); await Promise.race([fetchLogo(j.logos[0].url), wait(7000)]); }
    done = true; cancelAnimationFrame(raf);
    const from = p, t2 = performance.now();
    await new Promise((r) => { const up = () => { const k = Math.min(1, (performance.now() - t2) / 520); set(from + (1 - from) * (1 - Math.pow(1 - k, 3))); k < 1 ? requestAnimationFrame(up) : r(); }; up(); });
    say('Έτοιμο'); g('obStar')?.classList.add('done');
    await wait(650); applyTheme({ ...c, theme });
    await wait(950); welcomeStage();
  });

  const logoBox = () => (logo || c.logo_data) ? `<img src="${esc(logo || c.logo_data)}" alt="">` : onbStar(1);
  const welcomeStage = () => show(`
    <div class="onb-logo" id="obLogo">${logoBox()}</div>
    <p class="onb-kicker">Το ύφος σας είναι έτοιμο</p>
    <h1>Καλώς ήρθατε${a.name ? `,<br>${esc(a.name)}` : ''}</h1>
    ${found ? `<div class="onb-found">${[found.style.bg, found.style.ink, ...(found.colors || []).slice(0, 3)].map((x) => `<i class="th-dot" style="background:${esc(x)}"></i>`).join('')}${found.style.font ? `<span>${esc(found.style.font)}</span>` : ''}</div>` : ''}
    ${found && (found.logos.length > 1 || (found.logos.length && !logo)) ? `<details class="onb-alt"><summary>${logo ? 'Δεν είναι αυτό το λογότυπό σας;' : 'Διαλέξτε το λογότυπό σας'}</summary>
      <div class="th-logos">${found.logos.map((l, i) => `<button type="button" class="th-logo ${logoUrl === l.url ? 'on' : ''}" data-i="${i}"><img src="${esc(l.url)}" alt="" referrerpolicy="no-referrer"></button>`).join('')}</div>
      <p class="hint">Αν δεν είναι κανένα, πατήστε ξανά το επιλεγμένο για να φύγει και ανεβάστε το δικό σας από τις Ρυθμίσεις.</p></details>` : ''}
    <button class="gold onb-go" id="obNext" data-focus type="button">Συνέχεια</button>
    <p class="onb-note">Μένουν 4 σύντομες ερωτήσεις. Τα χρώματα αλλάζουν όποτε θέλετε από τις Ρυθμίσεις.</p>`, () => {
    g('obNext').onclick = () => askStage();
    el.querySelectorAll('.th-logo').forEach((b) => { b.onclick = async () => {
      const u = found.logos[+b.dataset.i].url;
      if (logoUrl === u) { logo = ''; logoUrl = ''; } else { b.classList.add('busy'); const ok = await fetchLogo(u); b.classList.remove('busy'); if (!ok) { b.classList.add('bad'); return; } }
      el.querySelectorAll('.th-logo').forEach((x) => x.classList.toggle('on', found.logos[+x.dataset.i].url === logoUrl));
      g('obLogo').innerHTML = logoBox();
    }; });
  });

  // Οι ερωτήσεις, μία μία. skip: μπορεί να μείνει για αργότερα.
  const draftC = () => ({ ...c, name: a.name || c.name, theme, logo_data: logo || c.logo_data, brand_color: theme && found ? theme.bg : c.brand_color, sender_name: a.sender || c.sender_name });
  const QS = [
    { t: 'Πώς λέγεται η κλινική σας;', s: 'Έτσι θα σας βλέπουν οι πελάτες σας στα μηνύματα και στη σελίδα κριτικής.',
      h: () => `<label for="obName" class="onb-lab">Όνομα κλινικής</label><input id="obName" data-focus maxlength="80" value="${esc(a.name)}">
        <label for="obPhone" class="onb-lab">Τηλέφωνο κλινικής</label><input id="obPhone" inputmode="tel" autocomplete="tel" value="${esc(a.phone)}" placeholder="210 …">`,
      read: () => { a.name = g('obName').value.trim(); a.phone = g('obPhone').value.trim(); },
      bad: () => a.name ? '' : 'Γράψτε το όνομα της κλινικής.' },
    { t: 'Το link για τις κριτικές σας στη Google', s: 'Εκεί στέλνουμε όσους μείνουν ευχαριστημένοι. Το δίνει η ίδια η Google, στο προφίλ της επιχείρησής σας.', skip: true,
      h: () => `<label for="obGoogle" class="onb-lab">Link κριτικής Google</label><input id="obGoogle" data-focus inputmode="url" autocapitalize="off" spellcheck="false" value="${esc(a.google)}" placeholder="https://g.page/r/…/review">
        <details class="onb-how"><summary>${ic('play')}Δείτε πώς το βρίσκετε (40 δευτερόλεπτα)</summary>
          <video controls playsinline preload="none" poster="/stars/media/google-link.jpg" src="/stars/media/google-link.mp4"></video>
          <ol><li>Μπείτε στη Google με τον λογαριασμό που διαχειρίζεται την επιχείρηση.</li><li>Γράψτε στην αναζήτηση: my business</li><li>Στο πλαίσιο «Η επιχείρησή σας στο Google» πατήστε «Αίτημα για κριτικές».</li><li>Στον «Σύνδεσμο κριτικής» πατήστε την αντιγραφή και επικολλήστε το link εδώ.</li></ol></details>`,
      wire: () => { el.querySelector('.onb-how').addEventListener('toggle', (e) => { el.querySelector('.onb-card').classList.toggle('wide', e.target.open); if (!e.target.open) e.target.querySelector('video').pause(); }); },
      read: () => { a.google = g('obGoogle').value.trim(); },
      bad: () => !a.google ? 'Επικολλήστε το link ή πατήστε «Παράλειψη» για να το βάλετε αργότερα.' : /^https:\/\//.test(a.google) ? '' : 'Το link της Google πρέπει να ξεκινά με https://',
      undo: () => { a.google = c.google_review_url || ''; } },
    { t: 'Από ποιο όνομα θα φεύγουν τα SMS;', s: 'Αντί για αριθμό, ο πελάτης βλέπει ένα όνομα, π.χ. το όνομα της κλινικής. Το εγκρίνει ο πάροχος, συνήθως μέσα σε μία εργάσιμη.', skip: true,
      h: () => `<label for="obSender" class="onb-lab">Όνομα αποστολέα</label><input id="obSender" data-focus maxlength="11" autocapitalize="off" spellcheck="false" value="${esc(a.sender)}" placeholder="π.χ. DrPapadakis">
        <p class="hint"><span id="obSn">${a.sender.length}</span>/11 · λατινικά γράμματα ή αριθμοί. Μέχρι να εγκριθεί, μπορείτε να στέλνετε από το κινητό της κλινικής.</p>`,
      wire: () => { g('obSender').oninput = () => { g('obSn').textContent = g('obSender').value.length; }; },
      read: () => { a.sender = g('obSender').value.trim(); },
      bad: () => !a.sender ? 'Γράψτε ένα όνομα ή πατήστε «Παράλειψη».' : /^[A-Za-z0-9 .\-]{1,11}$/.test(a.sender) ? '' : 'Έως 11 λατινικοί χαρακτήρες ή αριθμοί.',
      undo: () => { a.sender = c.sender_requested || ''; } },
    { t: 'Τι θα λέει το μήνυμα;', s: 'Αυτό λαμβάνει ο πελάτης μετά την επίσκεψη. Το έχουμε έτοιμο· αλλάξτε το αν θέλετε ή αφήστε το για αργότερα.', skip: true, wide: true,
      h: () => `<div class="onb-msg"><div><label for="obTpl" class="onb-lab">Μήνυμα</label><textarea id="obTpl" data-focus rows="6">${esc(a.tpl)}</textarea>
        <p class="hint">Το {όνομα} και το {link} συμπληρώνονται μόνα τους για κάθε πελάτη.</p></div><div class="onb-prev" id="obPrev"></div></div>`,
      wire: () => { const pv = () => { const d = draftC(); g('obPrev').innerHTML = phoneMock(fill(g('obTpl').value, { name: 'Μαρία' }, linkFor('a1B2c3D4')).replaceAll(c.name, d.name), d); }; g('obTpl').oninput = pv; pv(); },
      read: () => { a.tpl = g('obTpl').value.trim(); },
      bad: () => !a.tpl ? 'Γράψτε το μήνυμα ή πατήστε «Παράλειψη».' : a.tpl.includes('{link}') ? '' : 'Το μήνυμα χρειάζεται το {link}, αλλιώς ο πελάτης δεν έχει πού να πατήσει.',
      undo: () => { a.tpl = c.review_template || ''; } },
  ];
  const askStage = () => { const Q = QS[q]; show(`
    <div class="su-dots">${QS.map((_, i) => `<i class="${i === q ? 'on' : i < q ? 'done' : ''}"></i>`).join('')}<span class="faint small">Ερώτηση ${q + 1} από ${QS.length}</span></div>
    <h1 class="sm">${Q.t}</h1><p class="onb-sub">${Q.s}</p>
    ${Q.h()}
    <p class="onb-err" id="obErr"></p>
    <div class="onb-acts"><button class="ghost" id="obBack" type="button">Πίσω</button><button class="gold onb-go" id="obNext" type="button">${q === QS.length - 1 ? 'Τέλος' : 'Συνέχεια'}</button></div>
    ${Q.skip ? '<button class="quiet small onb-skip" id="obSkip" type="button">Παράλειψη · το φτιάχνω αργότερα</button>' : ''}`, () => {
      el.querySelector('.onb-card').classList.toggle('wide', !!Q.wide);
      if (Q.wire) Q.wire();
      const fwd = () => { if (q < QS.length - 1) { q++; askStage(); } else finish(); };
      g('obNext').onclick = () => { Q.read(); const bad = Q.bad(); if (bad) { g('obErr').textContent = bad; return; } fwd(); };
      g('obBack').onclick = () => { Q.read(); if (q) { q--; askStage(); } else if (found || had) welcomeStage(); else urlStage(); };
      if (g('obSkip')) g('obSkip').onclick = () => { Q.undo(); fwd(); };
      el.querySelectorAll('.onb-card input').forEach((x) => { x.onkeydown = (e) => { if (e.key === 'Enter') g('obNext').click(); }; });
    }); };

  const finish = async () => {
    const nb = g('obNext'); if (nb) nb.disabled = true;
    const upd = { name: a.name, phone: a.phone, website: a.url.slice(0, 200), google_review_url: a.google, setup: { done_at: new Date().toISOString() } };
    if (theme && found) { upd.theme = theme; upd.brand_color = theme.bg; }
    if (logo) upd.logo_data = logo;
    if (a.tpl && a.tpl !== c.review_template) upd.review_template = a.tpl;
    if (a.sender && a.sender !== c.sender_name && a.sender !== c.sender_requested) { upd.sender_requested = a.sender; upd.sender_requested_at = new Date().toISOString(); }
    const { error } = trial ? { error: null } : await sb.from('clinics').update(upd).eq('id', c.id);
    if (error) { if (g('obErr')) g('obErr').textContent = error.message; if (nb) nb.disabled = false; return; }
    Object.assign(c, upd); applyTheme(c); if (!trial) render();
    const todo = [!a.google && 'Το link κριτικής Google: το βάζετε από τις Ρυθμίσεις.', upd.sender_requested && `Το όνομα αποστολέα «${esc(a.sender)}» είναι σε έγκριση. Θα το δείτε στις Ρυθμίσεις.`, !a.sender && !c.sender_name && 'Το όνομα αποστολέα SMS: το ζητάτε από τις Ρυθμίσεις.'].filter(Boolean);
    show(`<div class="onb-load"><div class="onb-starwrap done" id="obStar">${onbStar(1)}${onbBurst()}</div></div>
      <h1>Όλα έτοιμα</h1><p class="onb-sub">Ο λογαριασμός σας στήθηκε. Μπορείτε να ζητήσετε την πρώτη σας κριτική.</p>
      ${todo.length ? `<ul class="onb-todo">${todo.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
      <button class="gold onb-go" id="obDone" data-focus type="button">Πάμε στο dashboard</button>`, () => { g('obDone').onclick = () => { if (trial) applyTheme(state.clinic); close(); }; });
  };
  const had = !!theme; // το ύφος το έστησε ήδη η Astra: κατευθείαν καλωσόρισμα και ερωτήσεις
  if (had) welcomeStage(); else urlStage();
}
function viewSettings() {
  const c = state.clinic;
  skyHead('Ρυθμίσεις', 'Πώς εμφανίζεται η κλινική στον πελάτη: όνομα, χρώμα, λογότυπο και τα μηνύματα που στέλνετε.');
  const f = (k, l, type = 'text', hint = '', ph = '') => `<label for="s_${k}">${l}</label><input id="s_${k}" type="${type}" value="${esc(c[k])}" placeholder="${esc(ph)}">${hint ? `<p class="hint">${hint}</p>` : ''}`;
  let brand = c.brand_color || '#241B14', logo = c.logo_data || '';
  $('view').innerHTML = `
  <div class="split form">
    <div style="display:grid;gap:18px">
      <section class="panel">
        <h2>Η κλινική</h2>
        ${f('name', 'Όνομα κλινικής')}
        <label>Λογότυπο</label>
        <div class="logo-up"><span id="logoPrev"></span><label class="btn ghost sm" style="margin:0">${ic('upload')}Ανέβασμα<input type="file" id="logoFile" accept="image/*" hidden></label>${logo ? '<button class="quiet sm" id="logoDel">Αφαίρεση</button>' : ''}</div>
        <label>Χρώμα</label>
        <div class="swatches" id="sw">${SWATCHES.map((s) => `<button class="sw ${s.toLowerCase() === brand.toLowerCase() ? 'on' : ''}" data-c="${s}" style="background:${s}" aria-label="Χρώμα ${s}"></button>`).join('')}<input type="color" id="swc" value="${esc(brand)}" aria-label="Δικό σας χρώμα"></div>
        <p class="hint">Φαίνεται στη σελίδα που ανοίγει ο πελάτης και στην αφίσα QR.</p>
        <label>Ύφος του dashboard</label>
        <div class="row" style="gap:10px"><span class="chip">${cleanTheme(c.theme) ? 'Από την ιστοσελίδα σας' : 'Κλασικό'}</span><button class="ghost sm" id="thOpen" type="button">${ic('link')}Πάρτε το ύφος από την ιστοσελίδα σας</button></div>
        <p class="hint">Χρώματα, γραμματοσειρά και λογότυπο όπως στο site σας. Αλλάζει μόνο η εμφάνιση του δικού σας dashboard.</p>
        ${f('phone', 'Τηλέφωνο κλινικής', 'tel', '', '210 …')}
        ${f('weekly_goal', 'Στόχος αιτημάτων την εβδομάδα', 'number', 'Φαίνεται στη Σύνοψη, με σερί εβδομάδων. Ένα καλό ξεκίνημα: όσα ραντεβού κάνετε τη μέρα.')}
      </section>
      <section class="panel">
        <h2>Δώρο για την κριτική</h2>
        <p class="soft" style="margin:6px 0 14px">Όποιος βαθμολογεί παίρνει κωδικό δώρου για την επόμενη επίσκεψη. Τον εξαργυρώνετε από τη Σύνοψη.</p>
        <label class="switch"><input type="checkbox" id="rew" ${c.reward_enabled ? 'checked' : ''}>Ενεργό</label>
        ${f('reward_text', 'Τι κερδίζει', 'text', '', '5% έκπτωση στην επόμενη επίσκεψή σας')}
        ${f('reward_days', 'Ισχύει για (μέρες)', 'number')}
        <p class="hint">Το δώρο το παίρνουν όλοι, όποια βαθμολογία κι αν βάλουν, και δεν εξαρτάται από κριτική στη Google. Έτσι το επιτρέπει η Google: δώρο μόνο για θετική ή για Google κριτική απαγορεύεται και μπορεί να σβήσει τις κριτικές σας.</p>
      </section>
      <section class="panel">
        <h2>Αυτή η συσκευή</h2>
        <p class="soft" style="margin:6px 0 14px">Ήχος και ειδοποίηση τη στιγμή που γράφεται νέα κριτική, και εγκατάσταση σαν εφαρμογή στο κινητό της υποδοχής.</p>
        <div class="row">
          <button class="ghost sm" id="notifBtn">${ic('bell')}${'Notification' in window && Notification.permission === 'granted' ? 'Ειδοποιήσεις ενεργές' : 'Ενεργοποίηση ειδοποιήσεων'}</button>
          <button class="ghost sm ${installEvt ? '' : 'hide'}" id="installBtn">${ic('install')}Εγκατάσταση εφαρμογής</button>
        </div>
        <p class="hint">Σε iPhone: Safari → Κοινοποίηση → «Προσθήκη στην οθόνη Αφετηρίας». Συντόμευση στον υπολογιστή: πατήστε <b>N</b> για νέο αίτημα κριτικής.</p>
      </section>
      <section class="panel">
        <h2>Google & ραντεβού</h2>
        <div class="gbp-box" id="gbpBox">${gbpStatusHtml(c)}</div>
        ${f('google_review_url', 'Link κριτικής Google', 'url', 'Γράψτε «my business» στη Google → «Αίτημα για κριτικές» → αντιγραφή του συνδέσμου. Χωρίς αυτό δεν εμφανίζεται το κουμπί Google.', 'https://g.page/r/…')}
        ${c.addons?.reactivation || c.addons?.email ? f('booking_url', 'Link για ραντεβού', 'url', 'Για την επαναφορά πελατών: σελίδα κρατήσεων ή tel:+30210…', 'https://…') : ''}
      </section>
      <section class="panel">
        <h2>Μηνύματα</h2>
        <label for="s_review_template">Αίτημα κριτικής</label><textarea id="s_review_template">${esc(c.review_template)}</textarea>
        <p class="hint">Μπαίνουν αυτόματα: {όνομα}, {κλινική}, {link}</p>
        ${c.addons?.reactivation ? `<label for="s_reactivation_template">Επαναφορά (προεπιλογή)</label><textarea id="s_reactivation_template">${esc(c.reactivation_template)}</textarea>` : ''}
        <div class="grid2">
          <div><label for="s_sender_name">Όνομα αποστολέα SMS</label><input id="s_sender_name" maxlength="11" value="${esc(state.isAdmin ? c.sender_name : (c.sender_requested || c.sender_name))}" placeholder="π.χ. DrPapadakis"><p class="hint">Το όνομα που βλέπει ο πελάτης ως αποστολέα. Έως 11 λατινικοί χαρακτήρες.</p></div>
          <div>${f('review_delay_minutes', 'Αυτόματο SMS μετά από (λεπτά)', 'number')}</div>
        </div>
        ${c.sender_requested && c.sender_requested !== c.sender_name ? `<p class="hint"><span class="chip">Σε έγκριση</span> Ζητήσατε αποστολέα «${esc(c.sender_requested)}». Τον εγκρίνει ο πάροχος, συνήθως μέσα σε μία εργάσιμη· μόλις εγκριθεί, τα αυτόματα SMS ενεργοποιούνται μόνα τους.</p>` : ''}
        <p class="hint">Αυτόματα SMS: ${c.sms_mode === 'test' ? 'ανενεργά. Όλα στέλνονται από το κινητό σας, δωρεάν. Για αυτόματα SMS με το όνομα της κλινικής, γράψτε πιο πάνω το όνομα αποστολέα που θέλετε και πατήστε «Αποθήκευση».' : `ενεργά, με αποστολέα «${esc(c.sender_name || 'INFO')}». Φεύγουν μόνο 09:00–21:00· ό,τι μπει αργότερα φεύγει το πρωί.`}</p>
      </section>
      <section class="panel" id="smsBill"></section>
      ${c.addons?.email ? `      <section class="panel">
        <h2>Email</h2>
        <p class="soft" style="margin:6px 0 14px">Πώς εμφανίζονται τα email που στέλνετε από την καρτέλα Email.</p>
        ${f('email_from_name', 'Όνομα αποστολέα', 'text', 'Αυτό βλέπει ο πελάτης στα εισερχόμενα. Κενό = το όνομα της κλινικής.', c.name)}
        ${f('email_reply_to', 'Οι απαντήσεις έρχονται στο', 'email', 'Όταν ο πελάτης πατήσει «Απάντηση», το μήνυμα έρχεται εδώ.', 'info@clinic.gr')}
        <label for="s_email_footer">Υπογραφή (διεύθυνση, τηλέφωνο)</label><textarea id="s_email_footer" style="min-height:70px" placeholder="Οδός 12, Αθήνα · 210 …">${esc(c.email_footer || '')}</textarea>
      </section>` : ''}
      <section class="panel">
        <div class="qr-card"><div class="qr-box" id="qrSet"></div><div>
          <h2>QR στο γκισέ</h2>
          <p class="soft" style="margin:8px 0 14px">Κριτική χωρίς μήνυμα: ο πελάτης σκανάρει και βαθμολογεί.</p>
          <label class="switch"><input type="checkbox" id="walk" ${c.walkin_enabled ? 'checked' : ''}>Ενεργό</label>
          <div class="row" style="margin-top:14px"><button class="pri sm" id="qrP">${ic('print')}Αφίσα</button><button class="ghost sm" id="qrD">${ic('download')}Εικόνα QR</button><button class="ghost sm" id="qrC">${ic('copy')}Link</button></div>
        </div></div>
      </section>
    </div>
    <div class="sticky"><p class="label" style="text-align:center;margin-bottom:10px">Έτσι το βλέπει ο πελάτης</p><div id="sprev"></div></div>
  </div>
  <div class="save-bar"><button class="gold" id="save">${ic('check')}Αποθήκευση</button></div>`;
  smsBillPanel(c);
  const draft = () => ({ ...c, name: $('s_name').value.trim() || c.name, brand_color: brand, logo_data: logo, sender_name: $('s_sender_name').value.trim() });
  const prev = () => {
    const d = draft();
    $('logoPrev').innerHTML = logoHtml(d);
    $('sprev').innerHTML = phoneMock(fill($('s_review_template').value, { name: 'Μαρία' }, linkFor('a1B2c3D4')).replaceAll(c.name, d.name), d);
  };
  prev(); renderQr($('qrSet'));
  ['s_name', 's_review_template', 's_sender_name'].forEach((id) => ($(id).oninput = prev));
  $('sw').onclick = (e) => { const b = e.target.closest('.sw'); if (!b) return; brand = b.dataset.c; $('swc').value = brand; [...$('sw').querySelectorAll('.sw')].forEach((x) => x.classList.toggle('on', x === b)); prev(); };
  $('swc').oninput = () => { brand = $('swc').value; $('sw').querySelectorAll('.sw').forEach((x) => x.classList.remove('on')); prev(); };
  $('thOpen').onclick = () => openThemeSheet(c);
  $('logoFile').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { logo = await shrinkImage(file, 256); prev(); toast('Το λογότυπο μπήκε. Πατήστε «Αποθήκευση».'); } catch { toast('Δεν διαβάστηκε η εικόνα.', 'alert'); }
  };
  $('logoDel') && ($('logoDel').onclick = () => { logo = ''; prev(); $('logoDel').remove(); });
  $('qrP').onclick = printPoster;
  $('notifBtn').onclick = async () => { if (!('Notification' in window)) { toast('Αυτός ο browser δεν υποστηρίζει ειδοποιήσεις.', 'alert'); return; } const r = await Notification.requestPermission(); chime(true); toast(r === 'granted' ? 'Θα ακούτε ήχο και θα βλέπετε ειδοποίηση για κάθε νέα κριτική.' : 'Οι ειδοποιήσεις δεν επιτράπηκαν. Ο ήχος θα παίζει όσο η σελίδα είναι ανοιχτή.', 'bell'); viewSettings(); };
  $('installBtn').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('installBtn').classList.add('hide'); };
  $('qrC').onclick = async () => { await navigator.clipboard.writeText(walkinUrl()); toast('Το link αντιγράφηκε.'); };
  $('qrD').onclick = async () => {
    const svg = await qrSvg(walkinUrl()); const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode(); const cv = document.createElement('canvas'); cv.width = cv.height = 1200; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, 1200, 1200);
    const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = `qr-${c.name.replace(/\s+/g, '-')}.png`; a.click();
  };
  wireGbpBox(c);
  $('save').onclick = async () => {
    const keys = ['name', 'sender_name', 'google_review_url', 'booking_url', 'phone', 'review_template', 'reactivation_template', 'email_from_name', 'email_reply_to', 'email_footer'];
    const upd = Object.fromEntries(keys.filter((k) => $('s_' + k)).map((k) => [k, $('s_' + k).value.trim()]));
    upd.review_delay_minutes = Math.max(0, parseInt($('s_review_delay_minutes').value, 10) || 0);
    upd.brand_color = brand; upd.logo_data = logo; upd.walkin_enabled = $('walk').checked;
    upd.reward_enabled = $('rew').checked;
    upd.reward_text = ($('s_reward_text').value || '').trim() || '5% έκπτωση στην επόμενη επίσκεψή σας';
    upd.reward_days = Math.max(1, Math.min(730, parseInt($('s_reward_days').value, 10) || 60));
    upd.weekly_goal = Math.max(1, Math.min(500, parseInt($('s_weekly_goal').value, 10) || 10));
    if (!upd.name) { toast('Το όνομα της κλινικής δεν μπορεί να είναι κενό.', 'alert'); return; }
    if (upd.email_reply_to && !EMAIL_RE.test(upd.email_reply_to)) { toast('Γράψτε σωστό email για τις απαντήσεις.', 'alert'); return; }
    if (!/^[A-Za-z0-9 .\-]{0,11}$/.test(upd.sender_name)) { toast('Αποστολέας: έως 11 λατινικοί χαρακτήρες ή αριθμοί.', 'alert'); return; }
    if (upd.google_review_url && !/^https:\/\//.test(upd.google_review_url)) { toast('Το link της Google πρέπει να ξεκινά με https://', 'alert'); return; }
    let asked = false;
    if (!state.isAdmin) {  // η κλινική δεν αλλάζει τον αποστολέα· αφήνει αίτημα που το βλέπει η Astra
      const want = upd.sender_name; delete upd.sender_name;
      if (want !== (c.sender_requested || c.sender_name)) { upd.sender_requested = want === c.sender_name ? '' : want; upd.sender_requested_at = new Date().toISOString(); asked = !!upd.sender_requested; }
    }
    $('save').disabled = true;
    const { error } = await sb.from('clinics').update(upd).eq('id', c.id);
    $('save').disabled = false;
    if (error) { toast(error.message, 'alert'); return; }
    Object.assign(c, upd); toast(asked ? 'Αποθηκεύτηκε. Το όνομα αποστολέα στάλθηκε για έγκριση.' : 'Αποθηκεύτηκε.'); render();
  };
}
function shrinkImage(file, size) {
  return new Promise((res, rej) => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, size / Math.max(img.width, img.height)); const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const webp = cv.toDataURL('image/webp', 0.9); res(webp.startsWith('data:image/webp') ? webp : cv.toDataURL('image/png')); URL.revokeObjectURL(img.src);
    }; img.onerror = rej; img.src = URL.createObjectURL(file);
  });
}

boot();
