// dashboard/dashboard.js — Astra HQ: state, router, views.
import { CONFIG, VAPID_PUBLIC_KEY } from '/app/shared/config.js';
import { currentSession, logout, sessionRole } from '/app/shared/auth.js';
import { storageUpload, storageDownload, storageDelete, callFunction, updatePassword } from '/app/shared/supabase.js';
import * as data from '/app/shared/data.js';
import { sheetIdFrom, gidFrom, fetchSheetCSV, parseCSV, mapLeads } from '/app/shared/sheets.js';
import { spreadsheetIdFrom, writeToSheet, readSheetValues } from '/app/shared/gsheets.js';
import { uploadJsonToDrive, uploadReceipt, trashReceipt, downloadDriveFile, RECEIPTS_FOLDER } from '/app/shared/gdrive.js';
import { buildXlsx, makeZip, downloadBlob } from '/app/shared/xlsx.js';
import { sendEmail, welcomeEmail, billingEmail, reportEmail, startEmail, videoEmail, onboardingFormEmail } from '/app/shared/gmail.js';
import { metaInsights } from '/app/shared/integrations.js';
import * as gcal from '/app/shared/gcal.js';
import { VIDEO_CATS, VIDEO_IDEAS } from './video-ideas.js';
import { initPipeline, renderPipeline } from './pipeline.js';
import {
  esc, eur, num, parseNum, todayISO, monthKey, nowMonth, mLabel, lastMonths,
  STATUS, CATS, uid, toast, quarterOf, addDays, downloadCSV, ACC_CATEGORIES, accCategory, PAY_METHODS, FX_RATES, DOC_TYPES, deductibleVat,
} from '/app/shared/util.js';

/* ---- auth guard: η σελίδα μένει αόρατη μέχρι να επιβεβαιωθεί η σύνδεση ---- */
if (!currentSession()) location.replace('/login/');
else if (sessionRole().role === 'client') location.replace('/client-portal/');
else document.documentElement.classList.add('authed');

/* ============ state ============ */
const S = { clinics: [], leads: [], camps: [], fin: [], rec: [], act: [], tasks: [], cr: [], stats: [], trash: [], acct: [], clog: [], billing: [], subs: [], calls: [], cgLeads: [], cgFin: [], settings: null };
let activeTab = 'leads';
const $ = (id) => document.getElementById(id);
const clinicById = (id) => S.clinics.find((c) => c.id === id);
/* Κλινικές «μόνο leads» (π.χ. Pearl Spa): τα leads τα καλεί η γραμματεία τους — δεν εμφανίζονται στη διαχείριση της ομάδας
   (Leads, Σήμερα, ειδοποιήσεις, στατιστικά κλήσεων). Μετρούν κανονικά στα στατιστικά/αναφορές της κλινικής. */
/* Κλινικές «Ολοκληρώθηκε» (status ended, π.χ. Beauticon): κρυφές από Leads/Σήμερα/λίστες/επιλογές· τα οικονομικά τους μένουν. */
const isEnded = (c) => !!c && c.status === 'ended';
const teamLead = (l) => { const c = clinicById(l.clinicId); return !(c && (c.billingModel === 'leads' || isEnded(c))); };
const teamClinic = (c) => c.billingModel !== 'leads' && (c.status || 'active') === 'active'; // μόνο ενεργές (16/12/2026): Leads, Σήμερα, Στατιστικά κλήσεων
const workLeads = () => S.leads.filter(teamLead);
/* Αναζήτηση: ονόματα χωρίς τόνους/κεφαλαία· τηλέφωνα μόνο με τα ψηφία τους — «694 456 2359», «+30 6944562359», «0030694…» βρίσκουν το ίδιο νούμερο. */
const normTxt = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ');
const normTel = (v) => { let d = String(v || '').replace(/\D/g, '').replace(/^00/, ''); if (d.length > 10 && d.startsWith('30')) d = d.slice(2); return d; };
function hitQ(q, text, phone) {
  if (!q) return true;
  if (normTxt(text).includes(normTxt(q))) return true;
  if (!/^[\d\s+().\-]+$/.test(q)) return false;
  let qd = String(q).replace(/\D/g, '');
  if (/^\s*(\+|00)/.test(q)) qd = qd.replace(/^00/, '').replace(/^30/, ''); else if (qd.length > 10 && qd.startsWith('30')) qd = qd.slice(2);
  return qd.length >= 2 && normTel(phone).includes(qd);
}
/* Χτύπος ζωής του Apps Script του sheet (clinics.sheet_last_ping, κάθε 1′ μέσω lead-intake): ζωντανό / σιωπηλό / σφάλμα Meta sync. */
function sheetPulse(c) {
  if (!c.sheetId || !c.sheetLastPing) return '';
  const mins = Math.round((Date.now() - new Date(c.sheetLastPing).getTime()) / 60000);
  const st = c.sheetStatus || {};
  const when = mins < 60 ? `πριν ${mins}′` : mins < 2880 ? `πριν ${Math.round(mins / 60)} ώρες` : `πριν ${Math.round(mins / 1440)} μέρες`;
  if (mins > 60) return ` · <span class="chip lost" title="Το script του sheet δεν έχει στείλει χτύπο ζωής ${when}">Script σιωπηλό ${when}</span>`;
  if (st.metaLastError) return ` · <span class="chip epik" title="${String(st.metaLastError).replace(/"/g, '&quot;')}">Script ζωντανό · σφάλμα Meta</span>`;
  return ` · <span class="chip won" title="Τελευταίος χτύπος ${when}${st.metaLastRun ? ' · Meta sync ' + new Date(st.metaLastRun).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }) : ''}">Script ζωντανό</span>`;
}
/* Τηλέφωνο ως link κλήσης (tel:) — με ένα πάτημα καλεί από το κινητό. */
const telHref = (p) => { const d = String(p || '').replace(/[^\d+]/g, '').replace(/^00/, '+'); return d.startsWith('+') ? d : (d.length === 10 && /^[26]/.test(d) ? '+30' + d : d); };
const telLink = (p, cls = '') => p ? `<a class="tellink ${cls}" href="tel:${esc(telHref(p))}" data-tel="1" title="Κλήση">📞 ${esc(p)}</a>` : '';
// κλικ σε τηλέφωνο: ανοίγει μόνο την κλήση — δεν ανοίγει και την καρτέλα/γραμμή από κάτω
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-tel]'); if (!t) return;
  e.stopPropagation();
  /* Πάτημα στο τηλέφωνο = η στιγμή της κλήσης: γράφεται στο call_log (kind 'dial') και το αποτέλεσμα που θα πατηθεί
     μετά (Απάντησε / Δεν σήκωσε…) παίρνει αυτή την ώρα — έτσι ο «χρόνος μέχρι την 1η κλήση» είναι ακριβής. */
  const row = t.closest('[data-id]'); const id = row && row.dataset.id ? row.dataset.id : (t.closest('#leadModal') ? modalLeadId : null);
  const l = id && leadById(id); if (l) logCall(l, { kind: 'dial', channel: 'phone', outcome: '' });
}, true);
const COPY_ICON = '<svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4.5" y="4.5" width="8" height="8" rx="1.5"/><path d="M9.5 4.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>';
const leadById = (id) => S.leads.find((l) => l.id === id);
const userEmail = () => { const s = currentSession(); return s ? s.email || '' : ''; };
const SET = () => S.settings || {};

let booted = false;
async function refresh() {
  try {
    const all = await data.loadAll();
    S.clinics = all.clinics; S.leads = all.leads; S.camps = all.campaigns; S.finAll = all.finance; S.fin = all.finance.filter((f) => String(f.date || '') >= '2026-10-10'); /* Οικονομικά: μετράμε από την 1η καμπάνια (10/10/2026)· τα παλιότερα μένουν στη βάση και πάνε μόνο στον λογιστή */
    S.rec = all.recurring || []; S.act = all.activity || []; S.tasks = all.tasks || []; S.cr = all.creatives || [];
    S.stats = all.monthly_stats || []; S.trash = all.trash || []; S.acct = all.accountant || []; S.clog = all.client_log || []; S.billing = all.billing || []; S.subs = all.subscriptions || []; S.calls = all.call_log || []; S.blocked = all.blocked_leads || []; S.archive = all.archive_leads || []; S.cgLeads = all.cg_leads || []; S.cgFin = all.cg_finance || []; S.pipeline = all.cg_pipeline || []; S.pipelineEv = all.cg_pipeline_events || [];
    S.dlog = all.daily_log || []; S.ups = all.lead_upsells || [];
    { // Κλινικές «DEMO…» (παρουσιάσεις σε πελάτες): τα leads/καμπάνιες/upsells/στατιστικά τους ΔΕΝ μπαίνουν στο dashboard της ομάδας (οδηγία 8/12/2026)
      const demo = new Set(S.clinics.filter((c) => /^DEMO/i.test(c.name || '')).map((c) => c.id));
      if (demo.size) { const keep = (x) => !demo.has(x.clinicId); S.leads = S.leads.filter(keep); S.camps = S.camps.filter(keep); S.ups = S.ups.filter(keep); S.stats = S.stats.filter(keep); }
    }
    { // Κλινικές «Ολοκληρώθηκε» (π.χ. Beauticon, 10/12/2026): εκτός dashboard ΤΕΛΕΙΩΣ — ούτε κλινική, ούτε leads, ούτε οικονομικά/εκκαθαρίσεις/στατιστικά. Τα δεδομένα μένουν στη βάση.
      const gone = new Set(S.clinics.filter((c) => c.status === 'ended' || /^DEMO/i.test(c.name || '')).map((c) => c.id)); // + DEMO (16/12/2026): η κλινική παρουσιάσεων δεν φαίνεται πουθενά στο dashboard της ομάδας· το δικό της portal δουλεύει κανονικά
      if (gone.size) {
        const keep = (x) => !(x && gone.has(x.clinicId));
        ['leads', 'camps', 'finAll', 'fin', 'rec', 'tasks', 'cr', 'stats', 'clog', 'billing', 'subs', 'calls', 'blocked', 'archive', 'ups', 'dlog'].forEach((k) => { if (Array.isArray(S[k])) S[k] = S[k].filter(keep); });
        const lids = new Set(S.leads.map((l) => l.id)); S.act = S.act.filter((x) => !x.leadId || lids.has(x.leadId));
        S.stats = S.stats.filter((x) => !gone.has(String(x.id || '').split('_')[1]));
        S.clinics = S.clinics.filter((c) => !gone.has(c.id));
      }
    }
    { // Κλινικές «Σε παύση» (π.χ. Aroa, 16/12/2026): η κλινική και τα οικονομικά της μένουν, τα leads της (και κλήσεις/ιστορικό/upsells τους) κρύβονται από το dashboard. Τα δεδομένα μένουν στη βάση.
      const paused = new Set(S.clinics.filter((c) => c.status === 'paused').map((c) => c.id));
      if (paused.size) {
        const hid = new Set(S.leads.filter((l) => paused.has(l.clinicId)).map((l) => l.id));
        const keep = (x) => !(x && paused.has(x.clinicId));
        ['leads', 'calls', 'ups', 'blocked', 'archive'].forEach((k) => { if (Array.isArray(S[k])) S[k] = S[k].filter(keep); });
        S.act = S.act.filter((x) => !x.leadId || !hid.has(x.leadId));
      }
    }
    notifyRemoteLeads();
    S.settings = (all.settings && all.settings[0]) || null;
    $('dbBanner').hidden = true;
    applyRoles();
    updateTodayBadge();
    safeRender();
    calSyncMaybe();
    if (!booted) { booted = true; onFirstLoad(); maybeBrief(); }
  } catch (e) {
    if (String(e.message).includes('session')) { location.href = '/login/'; return; }
    $('dbBanner').textContent = 'Πρόβλημα σύνδεσης με τη βάση: ' + e.message;
    $('dbBanner').hidden = false;
  }
}
async function onFirstLoad() {
  await materializeRecurring();
  await archiveMonthlyStats();
  purgeTrash();
  applyRetention();
  maybeDailyDigest();
  if (SET().autoSync !== false) autoSyncAll();
  maybeDailyMetaSync();
  maybeWeeklyDriveBackup();
  maybeMonthlyReportEmails();
  maybeMondayCharges();
}
/* Κάθε Δευτέρα (ή πρώτο άνοιγμα της εβδομάδας): κλείνει & χρεώνει την προηγούμενη εβδομάδα. */
async function maybeMondayCharges() {
  const s = SET();
  const w = lastWeeks(1)[0];
  if (s.lastAutoChargeWeek === w) return;
  try {
    await saveSetting({ lastAutoChargeWeek: w });
    /* Κάθε Δευτέρα: κλείνει η προηγούμενη εβδομάδα για όλες τις κλινικές (ο πελάτης βλέπει την οφειλή στο portal)·
       η αυτόματη χρέωση SEPA μόνο αν είναι ενεργή στις Ρυθμίσεις. */
    const r = s.autoCharge ? await runWeeklyCharges(w) : await closeWeekAll(w);
    if (r.closed || r.charged) toast(`Δευτέρα: έκλεισαν ${r.closed} εβδομαδιαίες εκκαθαρίσεις${s.autoCharge ? `, στάλθηκαν ${r.charged} χρεώσεις SEPA${r.failed ? ', ' + r.failed + ' αποτυχίες' : ''}` : ''}.`);
  } catch { /* επόμενο άνοιγμα */ }
}
/* 4) Ημερήσιο αυτόματο Meta sync */
async function maybeDailyMetaSync() {
  const s = SET();
  if (!s.metaToken) return;
  if (!s.metaAccount && !S.clinics.some((c) => c.metaAdAccount)) return;
  const today = todayISO();
  if (s.lastMetaSync === today) return;
  try {
    await saveSetting({ lastMetaSync: today });
    const r = await metaSyncAll(true);
    if (r.created || r.updated) toast(`Meta auto-sync: ${r.created} νέες, ${r.updated} ενημερωμένες καμπάνιες.`);
  } catch { /* αύριο πάλι */ }
}
/* 5) Εβδομαδιαίο backup στο Drive */
async function maybeWeeklyDriveBackup() {
  const s = SET();
  if (!gcalClient()) return;
  const now = new Date();
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const wk = 'w' + isoDate(monday);
  if (s.lastDriveBackup === wk) return;
  try {
    const all = await data.loadAll();
    await uploadJsonToDrive(gcalClient(), 'astra-backup-' + todayISO() + '.json', { exportedAt: new Date().toISOString(), ...all });
    await saveSetting({ lastDriveBackup: wk });
    toast('Εβδομαδιαίο backup ανέβηκε στο Drive ✓');
  } catch { /* π.χ. δεν έχει γίνει ακόμα σύνδεση Google — την επόμενη */ }
}
/* 3) Αυτόματο email αναφοράς προηγούμενου μήνα (αν ενεργοποιηθεί στις Ρυθμίσεις) */
async function maybeMonthlyReportEmails() {
  const s = SET();
  if (!s.autoReport) return;
  const pm = lastMonths(2)[0];
  if (s.lastReportSent === pm) return;
  const targets = S.clinics.filter((c) => (c.status || 'active') === 'active' && c.email);
  if (!targets.length) return;
  let sent = 0;
  for (const c of targets) {
    const st = computeStats(pm, c);
    if (!st.leads && !st.spend) continue;
    try {
      await sendEmail(gcalClient(), { to: c.email, ...reportEmail({ clinicName: c.name, monthLabel: mLabel(pm), s: st, fee: clinicFee(c), portalUrl: location.origin + '/client-portal/' }) });
      sent++;
    } catch { break; }
  }
  if (sent) { await saveSetting({ lastReportSent: pm }); toast(`Στάλθηκαν ${sent} μηνιαίες αναφορές (${mLabel(pm)}) στους πελάτες ✓`); }
}
async function saveSetting(patch) {
  try {
    if (S.settings) await data.update('settings', 'main', patch);
    else await data.create('settings', patch, 'main');
    Object.assign(S.settings = S.settings || {}, patch);
  } catch { /* δευτερεύον */ }
}
/* GDPR retention: ανωνυμοποίηση παλιών leads που δεν έγιναν πελάτες. */
async function applyRetention() {
  const months = +SET().retentionMonths || 0;
  if (!months) return;
  const cut = new Date(); cut.setMonth(cut.getMonth() - months);
  const targets = S.leads.filter((l) => !l.anonymized && l.status !== 'won' && l.createdTime && new Date(l.createdTime) < cut).slice(0, 50);
  if (!targets.length) return;
  for (const l of targets) {
    try { await data.update('leads', l.id, { name: 'Ανωνυμοποιημένο', phone: '', email: '', notes: '', sheetNotes: '', anonymized: true }); }
    catch { break; }
  }
  await refresh();
  toast(`GDPR: ανωνυμοποιήθηκαν ${targets.length} leads παλαιότερα των ${months} μηνών.`);
}

/* Πρωινό digest στη συσκευή — μία φορά την ημέρα, στο πρώτο άνοιγμα. */
function maybeDailyDigest() {
  if (!notifOn()) return;
  let last = null;
  try { last = localStorage.getItem('astra_digest'); } catch { return; }
  const today = todayISO();
  if (last === today) return;
  try { localStorage.setItem('astra_digest', today); } catch { /* ok */ }
  const { due, fresh, stale } = todayItems();
  const parts = [];
  if (due.length) parts.push(due.length + ' ενέργειες για σήμερα');
  if (fresh.length) parts.push(fresh.length + ' νέα leads χωρίς επικοινωνία');
  if (stale.length) parts.push(stale.length + ' ξεχασμένα');
  if (subsDue().length) parts.push(subsDue().length + ' ετήσιες συνδρομές προς ανανέωση');
  if (parts.length) browserNotify('Καλημέρα! Η μέρα σου:', parts.join(' · '));
}

/* ---- rail foot ---- */
const badge = $('backendBadge');
if (CONFIG.backend === 'supabase') {
  badge.textContent = 'cloud'; badge.className = 'badge-backend cloud';
  $('whoami').textContent = userEmail();
} else {
  badge.textContent = 'local'; badge.className = 'badge-backend local';
  $('whoami').textContent = userEmail() + ' · δεδομένα σε αυτόν τον browser';
}
$('btnLogout').hidden = false;
$('btnLogout').onclick = () => { logout(); location.href = '/login/'; };

/* ============ roles (UI-level) ============ */
const CALLER_TABS = ['calendar', 'leads'];
function isCaller() {
  if (CONFIG.backend !== 'supabase') return false;
  const list = String(SET().callerEmails || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(userEmail().toLowerCase());
}
function applyRoles() {
  const caller = isCaller();
  document.querySelectorAll('#tabs button').forEach((b) => {
    b.hidden = caller && !CALLER_TABS.includes(b.dataset.tab);
  });
  if (caller && !CALLER_TABS.includes(activeTab)) showTab('leads');
}

/* ============ tabs ============ */
const TABS = ['leads', 'today', 'tasks', 'calendar', 'overview', 'clinics', 'calls', 'campaigns', 'finance', 'clinicgrowth', 'pipeline', 'stars', 'goals', 'videoads', 'reports', 'settings'];
const TAB_LABELS = { today: 'Σήμερα', tasks: 'Tasks', calendar: 'Ημερολόγιο', overview: 'Επισκόπηση', clinics: 'Κλινικές', leads: 'Leads', calls: 'Στατιστικά κλήσεων', campaigns: 'Campaigns', finance: 'Οικονομικά', clinicgrowth: 'astra leads', pipeline: 'Pipeline', stars: 'astra stars', goals: 'GOALS', videoads: 'Video ads', reports: 'Αναφορές', settings: 'Ρυθμίσεις' };
/* Οι καρτέλες Tasks και Campaigns βγήκαν από το μενού (οδηγία 4/12/2026)· παλιά links (#tasks, #campaigns) πάνε αλλού. */
const GONE_TABS = { today: 'leads', tasks: 'leads', campaigns: 'finance', overview: 'leads', videoads: 'leads' }; // + Video ads (16/12/2026): η καρτέλα βγήκε από το μενού, ο κώδικας μένει // + Σήμερα (4/12/2026): τα meetings της ημέρας έρχονται με email 07:30 // + Επισκόπηση (4/12/2026): τα γραφήματά της πήγαν στα Οικονομικά
function showTab(t) {
  t = GONE_TABS[t] || t;
  activeTab = t;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  TABS.forEach((x) => { $('tab-' + x).hidden = x !== t; });
  $('tab-clinic').hidden = true;
  document.querySelectorAll('#mtabbar button[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  if (t === 'stars' && !$('starsFrame').src) $('starsFrame').src = '/stars/?embed=1'; // Astra Stars: ίδιο domain, δική του σύνδεση· φορτώνει μόνο όταν ανοίξει η καρτέλα
  $('mtopTitle').textContent = TAB_LABELS[t] || 'Astra HQ';
  window.scrollTo({ top: 0 });
  try { localStorage.setItem('astra-tab', t); } catch { /* storage blocked */ }
  if (history.replaceState) history.replaceState(null, '', '#' + t);
  renderAll();
}
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });
/* Καλείται στο τέλος του module (αφού οριστούν όλα τα helpers), αλλιώς TDZ σφάλμα στο φόρτωμα. */
function initTab() {
  let t = (location.hash || '').replace('#', '');
  if (!TABS.includes(t)) { try { t = localStorage.getItem('astra-tab') || ''; } catch { t = ''; } }
  /* Κινητό: το app ανοίγει πάντα στο «Σήμερα» (πρόγραμμα ημέρας + tasks), εκτός αν το link ζητά άλλο tab. */
  if (!(location.hash || '').replace('#', '') && window.matchMedia && window.matchMedia('(max-width: 900px)').matches) t = 'leads';
  showTab(TABS.includes(t) ? t : 'leads');
}

/* ============ deferred render ============ */
let renderPending = false;
function safeRender() {
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') && ae.closest('#leadTable,#finTable,#campTable,#recTable,#leadModal,#tab-settings,#clinicView,#tab-clinicgrowth')) {
    renderPending = true;
    ae.addEventListener('blur', () => { if (renderPending) { renderPending = false; renderAll(); } }, { once: true });
    return;
  }
  renderAll();
}

/* ============ activity log ============ */
/* ---- κάδος: κάθε διαγραφή κρατά αντίγραφο 30 ημερών ---- */
const COLL_LABEL = { clinics: 'Κλινική', leads: 'Lead', campaigns: 'Καμπάνια', finance: 'Εγγραφή', recurring: 'Πάγια', subscriptions: 'Συνδρομή', creatives: 'Δημιουργικό', tasks: 'Task' };
function collSource(coll) { return { clinics: S.clinics, leads: S.leads, campaigns: S.camps, finance: S.fin, recurring: S.rec, subscriptions: S.subs, creatives: S.cr, tasks: S.tasks }[coll]; }
/* Μόνιμο «μην το ξαναφέρεις»: το id ενός σβησμένου lead μπαίνει στα blocked_leads ώστε ο συγχρονισμός από sheet να το προσπερνά. */
async function blockLead(id, row) {
  try { await data.create('blocked_leads', { clinicId: (row && row.clinicId) || null, name: (row && row.name) || '', by: userEmail(), at: new Date().toISOString() }, id); }
  catch { /* ίσως υπάρχει ήδη */ }
}
async function trashRemove(coll, id) {
  const src = collSource(coll);
  const row = src && src.find((r) => r.id === id);
  if (coll === 'leads') await blockLead(id, row);
  if (row) {
    const { id: _drop, ...body } = row;
    try { await data.create('trash', { coll, docId: id, body, by: userEmail(), deletedAt: new Date().toISOString() }, 'tr' + uid()); }
    catch { /* ο κάδος δεν μπλοκάρει τη διαγραφή */ }
  }
  await data.remove(coll, id);
}
async function purgeTrash() {
  const cut = Date.now() - 30 * 24 * 3600 * 1000;
  for (const t of (S.trash || []).filter((x) => new Date(x.deletedAt).getTime() < cut)) {
    try { await data.remove('trash', t.id); } catch { /* επόμενη φορά */ }
  }
}
function downloadJSON(filename, obj) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }));
  a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function logAct(leadId, type, body) {
  try { await data.create('activity', { leadId, at: new Date().toISOString(), type, by: userEmail(), body }, 'a' + uid()); }
  catch { /* το ιστορικό δεν μπλοκάρει τη δουλειά */ }
}
async function updateLead(id, patch, logType, logBody) {
  await data.update('leads', id, patch);
  if (logType) await logAct(id, logType, logBody || '');
  await refresh();
}
/* Patch αλλαγής σταδίου: πώληση → ημερομηνία πώλησης· ήρθε/πώληση → ημερομηνία προσέλευσης
   (attendedAt = η μέρα της επιβεβαίωσης — βάση της χρέωσης ανά ραντεβού, βλ. isBooked/billDate). */
function statusPatch(st, l) {
  const p = { status: st };
  if (st === 'won') p.saleDate = todayISO();
  if (st === 'think' && !(l && l.nextAction && l.nextAction > todayISO())) p.nextAction = addDays(2); // επανάκληση σε 2 μέρες
  if (['noshow', 'cancel'].includes(st)) { p.confirmedAt = null; if (!(l && l.nextAction && l.nextAction <= todayISO())) p.nextAction = todayISO(); } // no show / ακύρωση → κλήση σήμερα για νέο ραντεβού· δεν χρεώνεται (attendedAt = null παρακάτω)
  if (['show', 'won'].includes(st)) { if (!(l && l.attendedAt)) p.attendedAt = todayISO(); }
  else if (!(st === 'lost' && l && l.lostReason === NO_SALE)) p.attendedAt = null; // πίσω σε κλεισμένο/επικοινωνία/χαμένο → δεν χρεώνεται, και αν ξαναέρθει παίρνει νέα ημερομηνία. Εξαίρεση: «Ήρθε χωρίς αγορά» κρατά την προσέλευση (μετρά στους «ήρθαν», αμοιβή 0).
  return p;
}

/* Ακύρωση / No show χωρίζονται σε δύο:
   · «ξανακαλούμε» (cancel / noshow) — θέλει νέο ραντεβού, μπαίνει στις κλήσεις
   · «τέλος» — δεν ενδιαφέρεται, ΔΕΝ ξανακαλούμε. Αποθηκεύεται ως lost + ειδικός λόγος, ώστε να βγαίνει
     αυτόματα από κλήσεις/υπενθυμίσεις/follow-ups· στην οθόνη έχει δική του στήλη και φίλτρο. */
const CANCEL_END = 'Ακύρωσε — δεν ενδιαφέρεται', NOSHOW_END = 'No show — δεν ενδιαφέρεται';
const XSTAT = { cancelx: CANCEL_END, noshowx: NOSHOW_END };
const uiStatus = (l) => (l.status === 'lost' && l.lostReason === CANCEL_END ? 'cancelx' : l.status === 'lost' && l.lostReason === NOSHOW_END ? 'noshowx' : l.status);
const UI_STATUS = { neo: STATUS.neo, noans: STATUS.noans, epik: STATUS.epik, rv: STATUS.rv, // «Θα το σκεφτεί» καταργήθηκε 9/11 — γράφεται ως σχόλιο στην καρτέλα
  noshow: 'No show · ξανακαλούμε', noshowx: 'No show · τέλος', cancel: 'Ακύρωση · ξανακαλούμε', cancelx: 'Ακύρωση · τέλος', won: STATUS.won, lost: STATUS.lost };
const isGone = (l) => l.status === 'lost'; // Χαμένο + No show · τέλος + Ακύρωση · τέλος
const GONE_COLS = ['noshowx', 'cancelx', 'lost'];
const statusOptions = (l) => Object.entries(UI_STATUS).map(([k, v]) => `<option value="${k}"${uiStatus(l) === k ? ' selected' : ''}>${v}</option>`).join('');
/* Αλλαγή σταδίου από select/kanban (δέχεται και cancelx/noshowx) */
async function setUiStatus(id, v, how = '') {
  const l = leadById(id); if (!l || uiStatus(l) === v) return;
  const patch = XSTAT[v] ? { ...statusPatch('lost', l), lostReason: XSTAT[v], nextAction: null, followDue: null, confirmedAt: null } : statusPatch(v, l);
  if (!XSTAT[v] && v !== 'lost' && l.lostReason && Object.values(XSTAT).includes(l.lostReason)) patch.lostReason = null;
  await updateLead(id, patch, 'status', 'Στάδιο → ' + UI_STATUS[v] + how + (XSTAT[v] ? ' · δεν ξανακαλούμε' : ''));
}

/* ============ Google Sheet / CSV import ============ */
async function importRows(rows, clinic, label, silent) {
  let leads;
  try { leads = mapLeads(rows, clinic.id); }
  catch (e) { if (!silent) toast(e.message); return 0; }
  if (!leads.length) { if (!silent) toast('Δεν βρέθηκαν leads στο ' + label + '.'); return 0; }
  /* Σβησμένα leads (blocked_leads) δεν ξαναμπαίνουν όσο η γραμμή τους μένει στο sheet */
  const blocked = new Set((S.blocked || []).map((b) => b.id));
  leads = leads.filter((l) => !blocked.has(l.id));
  if (!leads.length) { try { await data.update('clinics', clinic.id, { lastSync: new Date().toISOString() }); } catch { /* δευτερεύον */ } return 0; }
  let added = 0;
  try {
    const before = new Set(S.leads.map((l) => l.id));
    const fresh = leads.filter((l) => !before.has(l.id));
    added = await data.upsertLeads(leads);
    for (const l of fresh.slice(0, added)) await logAct(l.id, 'import', 'Ήρθε από ' + label + ' (' + (l.campaign || 'χωρίς καμπάνια') + ')');
  } catch (e) { toast('Η εισαγωγή απέτυχε: ' + e.message); return 0; }
  try { await data.update('clinics', clinic.id, { lastSync: new Date().toISOString() }); } catch { /* δευτερεύον */ }
  suppressNotif = true;
  await refresh();
  suppressNotif = false;
  if (added > 0) notifyNewLeads(clinic, added);
  return added;
}
function notifyNewLeads(clinic, n) {
  browserNotify(`${n} νέο${n > 1 ? 'ι' : ''} lead${n > 1 ? 's' : ''} — ${clinic.name}`, 'Άνοιξε το tab «Σήμερα» για follow-up.');
  pushSub().then((sub) => callFunction('push-send', { action: 'leads', clinic: clinic.name, n, endpoint: sub ? sub.endpoint : '' })).catch(() => { /* push προαιρετικό */ });
}

/* ---- push ειδοποιήσεις (Web Push μέσω service worker — έρχονται και με το app κλειστό) ---- */
/* ΕΝΑΣ worker στη ρίζα (/sw.js, scope /): push + φρέσκο HTML/JS + offline fallback.
   ΟΧΙ δεύτερος worker στο ίδιο scope: μέχρι 2026-10-27 γράφονταν /app/sw.js (push) ΚΑΙ /sw.js (χωρίς push) στο scope '/'
   (ο host στέλνει Service-Worker-Allowed), ο δεύτερος αντικαθιστούσε τον πρώτο και τα push έφταναν στο κινητό χωρίς να εμφανίζονται. */
const swReg = navigator.serviceWorker ? navigator.serviceWorker.register('/sw.js').catch(() => null) : Promise.resolve(null);

/* ---- νέα έκδοση: το PWA στο κινητό μένει «ζωντανό» στη μνήμη και δεν ξαναφορτώνει μόνο του.
   Ελέγχουμε το ETag του dashboard.js όταν το app έρχεται μπροστά (και κάθε 5′)· αν άλλαξε → reload. ---- */
let bootEtag = null;
async function versionEtag() {
  try { const r = await fetch('/portal/dashboard.js', { method: 'HEAD', cache: 'no-store' }); return r.ok ? (r.headers.get('etag') || r.headers.get('last-modified') || '') : null; }
  catch { return null; }
}
async function checkVersion(auto) {
  const et = await versionEtag();
  if (et === null) return;
  if (bootEtag === null) { bootEtag = et; return; }
  if (et === bootEtag) return;
  const modalOpen = [...document.querySelectorAll('.modalback')].some((m) => !m.hidden);
  if (auto && !modalOpen) { reloadApp(); return; }
  const b = $('dbBanner'); b.innerHTML = 'Υπάρχει νέα έκδοση του Astra HQ — <button class="btn small primary" id="btnReloadApp">Ανανέωση</button>'; b.hidden = false;
  $('btnReloadApp').onclick = reloadApp;
}
function reloadApp() { location.replace('/portal/?v=' + Date.now() + (location.hash || '')); }
checkVersion(false);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { checkVersion(true); refresh(); } });
setInterval(() => checkVersion(false), 5 * 60_000);
const pushSupported = () => CONFIG.backend === 'supabase' && !!VAPID_PUBLIC_KEY && !!navigator.serviceWorker && 'PushManager' in window && typeof Notification !== 'undefined';
async function pushSub() {
  if (!pushSupported()) return null;
  const reg = await swReg;
  return reg ? reg.pushManager.getSubscription() : null;
}
function swActive(reg) {
  if (reg.active) return Promise.resolve();
  const w = reg.installing || reg.waiting;
  if (!w) return Promise.resolve();
  return new Promise((res) => w.addEventListener('statechange', () => { if (w.state === 'activated' || w.state === 'redundant') res(); }));
}
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
const b64urlBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function renderPush() {
  const st = $('pushState');
  if (!pushSupported()) {
    $('btnPushOn').hidden = true; $('btnPushTest').hidden = true; $('btnPushOff').hidden = true;
    st.textContent = CONFIG.backend !== 'supabase' ? 'Διαθέσιμο μόνο σε cloud mode.'
      : !VAPID_PUBLIC_KEY ? 'Δεν έχει ολοκληρωθεί ακόμα η ρύθμιση στον server.'
      : 'Αυτή η συσκευή δεν το υποστηρίζει έτσι όπως είναι ανοιχτό το app. Στο iPhone: Κοινή χρήση → «Προσθήκη στην οθόνη Αφετηρίας» και άνοιξέ το από το εικονίδιο.';
    return;
  }
  const sub = await pushSub().catch(() => null);
  $('btnPushOn').hidden = !!sub; $('btnPushTest').hidden = !sub; $('btnPushOff').hidden = !sub;
  st.textContent = sub ? 'Ενεργές σε αυτή τη συσκευή ✓' : Notification.permission === 'denied' ? 'Οι ειδοποιήσεις είναι μπλοκαρισμένες στις ρυθμίσεις της συσκευής για αυτό το app.' : 'Ανενεργές σε αυτή τη συσκευή.';
}
$('btnPushOn').onclick = async () => {
  const b = $('btnPushOn'); b.disabled = true;
  try {
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Δεν δόθηκε άδεια για ειδοποιήσεις.');
    const reg = await swReg;
    if (!reg) throw new Error('Ο service worker δεν φόρτωσε — ανανέωσε τη σελίδα.');
    /* ΟΧΙ navigator.serviceWorker.ready: περιμένει worker που ελέγχει ΑΥΤΗ τη σελίδα (/portal/), ενώ ο δικός μας έχει scope /app/ — δεν θα έλυνε ποτέ. */
    await withTimeout(swActive(reg), 20000, 'Ο service worker δεν ενεργοποιήθηκε — κλείσε και ξανάνοιξε το app.');
    const sub = (await reg.pushManager.getSubscription())
      || (await withTimeout(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlBytes(VAPID_PUBLIC_KEY) }), 20000, 'Η εγγραφή για push δεν απάντησε — δοκίμασε ξανά με καλύτερο δίκτυο.'));
    await callFunction('push-send', { action: 'subscribe', sub: sub.toJSON(), ua: navigator.userAgent });
    await callFunction('push-send', { action: 'test', endpoint: sub.endpoint });
    toast('Ειδοποιήσεις push ενεργές ✓ — στάλθηκε δοκιμαστική.');
  } catch (e) { toast(e.message); }
  b.disabled = false; renderPush();
};
$('btnPushTest').onclick = async () => {
  try {
    const sub = await pushSub();
    const j = await callFunction('push-send', { action: 'test', endpoint: sub ? sub.endpoint : '' });
    toast(j.sent ? 'Στάλθηκε — θα εμφανιστεί σε λίγα δευτερόλεπτα.' : 'Η συσκευή δεν βρέθηκε στον server — απενεργοποίησε και ξαναενεργοποίησε.');
  } catch (e) { toast(e.message); }
};
$('btnPushOff').onclick = async () => {
  try {
    const sub = await pushSub();
    if (sub) { await callFunction('push-send', { action: 'unsubscribe', endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
    toast('Οι ειδοποιήσεις push απενεργοποιήθηκαν σε αυτή τη συσκευή.');
  } catch (e) { toast(e.message); }
  renderPush();
};

/* ---- browser notifications (ανά συσκευή) ---- */
const notifOn = () => { try { return localStorage.getItem('astra_notif') === '1' && Notification.permission === 'granted'; } catch { return false; } };
function browserNotify(title, body) {
  if (!notifOn()) return;
  try { new Notification('Astra HQ · ' + title, { body, icon: '/app/assets/icon-192.png' }); } catch { /* not supported */ }
}
/* Ειδοποίηση και για leads που έφερε άλλη συσκευή/συνάδελφος (φαίνονται στο refresh). */
let knownLeadIds = null;
let suppressNotif = false; // όταν το import γίνεται από αυτή τη συσκευή, ειδοποιεί το notifyNewLeads, όχι το diff
function notifyRemoteLeads() {
  const ids = new Set(S.leads.map((l) => l.id));
  /* Με server (supabase) το «Νέο lead» έρχεται ήδη ως push από το lead-intake· η ειδοποίηση της ανοιχτής σελίδας ήταν δεύτερη για το ίδιο lead (οδηγία 6/12/2026). */
  if (knownLeadIds && !suppressNotif && notifOn() && CONFIG.backend !== 'supabase') {
    const fresh = S.leads.filter((l) => !knownLeadIds.has(l.id) && teamLead(l));
    if (fresh.length && fresh.length <= 5) {
      fresh.forEach((l) => { const c = clinicById(l.clinicId); browserNotify('Νέο lead: ' + l.name, (c ? c.name : '') + (l.campaign ? ' · ' + l.campaign : '')); });
    } else if (fresh.length > 5) {
      browserNotify(fresh.length + ' νέα leads', 'Μπήκαν από συγχρονισμό.');
    }
  }
  knownLeadIds = ids;
}
async function syncClinic(clinic, silent) {
  if (!clinic.sheetId) { if (!silent) toast('Η κλινική δεν έχει Google Sheet link.'); return 0; }
  // Πρώτα ιδιωτική ανάγνωση μέσω Sheets API (δεν χρειάζεται «Anyone with link»)
  if (gcalClient()) {
    try {
      const rows = await readSheetValues(gcalClient(), clinic.sheetId, gidFrom(clinic.sheetUrl));
      return importRows(rows, clinic, 'sheet', silent);
    } catch (e) {
      if (e.code !== 'connect_needed' && !silent) toast(e.message);
      if (e.code !== 'connect_needed') return 0;
      // χωρίς σύνδεση Google ακόμα → δοκίμασε το δημόσιο CSV
    }
  }
  let csv;
  try { csv = await fetchSheetCSV(clinic.sheetId, gidFrom(clinic.sheetUrl)); }
  catch (e) { if (!silent) toast(e.message); return 0; }
  return importRows(parseCSV(csv), clinic, 'sheet', silent);
}
async function autoSyncAll() {
  const cut = Date.now() - 30 * 60 * 1000;
  const due = S.clinics.filter((c) => c.sheetId && (!c.lastSync || new Date(c.lastSync).getTime() < cut));
  if (!due.length) return;
  let tot = 0;
  for (const c of due) tot += await syncClinic(c, true);
  if (tot) toast(`Auto-sync: μπήκαν ${tot} νέα leads.`);
}

/* CSV upload fallback ανά κλινική */
let csvClinicId = null;
$('csvFile').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  const clinic = clinicById(csvClinicId); csvClinicId = null;
  if (!file || !clinic) return;
  const text = await file.text();
  const n = await importRows(parseCSV(text), clinic, 'αρχείο');
  if (n >= 0) toast(n ? `Μπήκαν ${n} νέα leads από το CSV.` : 'Κανένα νέο lead στο CSV.');
});

/* ============ TASKS ============ */
const taskOwners = () => String(SET().taskOwners || 'Apo').split(',').map((s) => s.trim()).filter(Boolean);
const undoneTasksDue = () => S.tasks.filter((t) => !t.done && t.date <= todayISO());
function taskRow(t) {
  const today = todayISO();
  const over = !t.done && t.date < today;
  const dstr = t.date === today ? '' : new Date(t.date).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' });
  return `<div class="taskrow ${t.done ? 'done' : ''} ${over ? 'over' : ''}" data-task="${t.id}">
    <input type="checkbox" data-tact="toggle"${t.done ? ' checked' : ''} aria-label="Ολοκληρώθηκε">
    <div class="tt">${t.leadId ? `<a href="#" data-tact="lead" title="Άνοιγμα καρτέλας lead">${esc(t.title)} ›</a>` : esc(t.title)}${(over || dstr) ? `<div class="tm">${over ? 'από ' + new Date(t.date).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) : dstr}</div>` : ''}</div>
    <button class="del" data-tact="del" title="Διαγραφή">✕</button>
  </div>`;
}
function renderTasks() {
  const today = todayISO(), tomorrow = addDays(1);
  $('taskCols').innerHTML = taskOwners().map((owner) => {
    const mine = S.tasks.filter((t) => t.owner === owner);
    const undone = mine.filter((t) => !t.done).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const groups = [
      ['Εκκρεμή / Σήμερα', undone.filter((t) => t.date <= today)],
      ['Αύριο', undone.filter((t) => t.date === tomorrow)],
      ['Επόμενα', undone.filter((t) => t.date > tomorrow)],
    ];
    const doneRecent = mine.filter((t) => t.done).sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || ''))).slice(0, 8);
    const body = groups.map(([lb, arr]) => arr.length ? `<div class="taskday">${lb}</div>` + arr.map(taskRow).join('') : '').join('')
      + (doneRecent.length ? `<div class="taskday">Ολοκληρωμένα</div>` + doneRecent.map(taskRow).join('') : '');
    return `<div class="taskcol" data-owner="${esc(owner)}">
      <h3>${esc(owner)} <span class="chip ${undone.length ? 'epik' : 'plain'}">${undone.length} εκκρεμή</span></h3>
      <div class="card">
        ${body || '<div class="empty">Κανένα task. Γράψε τα αυριανά από κάτω.</div>'}
        <div class="taskadd">
          <input type="text" data-tact="title" placeholder="Τι πρέπει να γίνει…" id="ta_${esc(owner)}">
          <input type="date" data-tact="date" value="${tomorrow}" id="td_${esc(owner)}">
          <button class="btn small primary" data-tact="add">+ Προσθήκη</button>
        </div>
      </div>
    </div>`;
  }).join('');
}
async function addTask(owner, title, date) {
  if (!title.trim()) { toast('Γράψε τι πρέπει να γίνει.'); return false; }
  try {
    await data.create('tasks', {
      owner, title: title.trim(), date: date || addDays(1), done: false, doneAt: null,
      createdAt: new Date().toISOString(), createdBy: userEmail(),
    }, 't' + uid());
    await refresh();
    return true;
  } catch (e) { toast('Η αποθήκευση απέτυχε: ' + e.message); return false; }
}
async function handleTaskAction(e) {
  const el = e.target.closest('[data-tact]'); if (!el) return false;
  const tact = el.dataset.tact;
  if (tact === 'add') {
    const col = el.closest('.taskcol'); const owner = col.dataset.owner;
    const ti = col.querySelector('[data-tact=title]'), di = col.querySelector('[data-tact=date]');
    if (await addTask(owner, ti.value, di.value)) { ti.value = ''; ti.focus(); }
    return true;
  }
  if (tact === 'openlead') { e.preventDefault(); const lr = el.closest('[data-lead]'); if (lr && leadById(lr.dataset.lead)) openLeadModal(lr.dataset.lead); return true; }
  const row = el.closest('[data-task]'); if (!row) return false;
  const id = row.dataset.task; const t = S.tasks.find((x) => x.id === id); if (!t) return false;
  if (tact === 'lead') { e.preventDefault(); if (leadById(t.leadId)) openLeadModal(t.leadId); else toast('Το lead δεν υπάρχει πια.'); return true; }
  if (tact === 'toggle') {
    try { await data.update('tasks', id, { done: !t.done, doneAt: !t.done ? new Date().toISOString() : null }); await refresh(); }
    catch (err) { toast('Αποτυχία: ' + err.message); }
    return true;
  }
  if (tact === 'del') {
    if (el.textContent !== 'Σίγουρα;') { el.textContent = 'Σίγουρα;'; setTimeout(() => { el.textContent = '✕'; }, 2500); return true; }
    try { await trashRemove('tasks', id); await refresh(); } catch (err) { toast('Αποτυχία: ' + err.message); }
    return true;
  }
  return false;
}
$('taskCols').addEventListener('click', handleTaskAction);
$('taskCols').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.tact === 'title') {
    e.target.closest('.taskcol').querySelector('[data-tact=add]').click();
  }
});

/* ============ TODAY ============ */
function todayItems() {
  const today = todayISO();
  const cutoff48 = Date.now() - 48 * 3600 * 1000;
  const open = workLeads().filter((l) => !['won', 'lost'].includes(l.status));
  const due = open.filter((l) => l.nextAction && l.nextAction <= today)
    .sort((a, b) => String(a.nextAction).localeCompare(String(b.nextAction)));
  const fresh = open.filter((l) => l.status === 'neo' && !l.nextAction && new Date(l.createdTime).getTime() < cutoff48)
    .sort((a, b) => String(a.createdTime).localeCompare(String(b.createdTime)));
  const upcoming = open.filter((l) => l.status === 'rv' && l.nextAction && l.nextAction > today)
    .sort((a, b) => String(a.nextAction).localeCompare(String(b.nextAction)));
  const cutoff21 = Date.now() - 21 * 24 * 3600 * 1000;
  const lastTouch = (l) => {
    const acts = S.act.filter((a) => a.leadId === l.id).map((a) => new Date(a.at).getTime());
    return Math.max(new Date(l.importedAt || l.createdTime || 0).getTime(), ...(acts.length ? acts : [0]));
  };
  const stale = open.filter((l) => ['noans', 'epik', 'think', 'rv', 'noshow', 'cancel', 'show'].includes(l.status) && (!l.nextAction || l.nextAction < today) && lastTouch(l) < cutoff21)
    .sort((a, b) => lastTouch(a) - lastTouch(b));
  /* Προς επιβεβαίωση: κλεισμένα ραντεβού για σήμερα ή αύριο που δεν έχουν επιβεβαιωθεί τηλεφωνικά (push την προηγούμενη μέρα) */
  const tomorrow = addDays(1);
  const confirm = open.filter((l) => l.status === 'rv' && l.nextAction && !l.confirmedAt && l.nextAction >= today && l.nextAction <= tomorrow)
    .sort((a, b) => String(a.nextAction + (a.apptTime || '')).localeCompare(String(b.nextAction + (b.apptTime || ''))));
  /* Σε εξέλιξη: ό,τι άλλο είναι ανοιχτό και δεν μπήκε πουθενά (π.χ. «Επικοινωνία» χωρίς επόμενη ενέργεια, ή ενέργεια
     προγραμματισμένη για μελλοντική μέρα) — ώστε ΚΑΝΕΝΑ τηλέφωνο να μη χάνεται από την οθόνη. */
  /* Υπενθυμίσεις ραντεβού που πρέπει να σταλούν τώρα (3 μέρες / 1 μέρα / 1 ώρα πριν) */
  const remind = open.filter((l) => remindersDue(l).length).sort((a, b) => String(a.nextAction + (a.apptTime || '')).localeCompare(String(b.nextAction + (b.apptTime || ''))));
  const seen = new Set([...due, ...fresh, ...upcoming, ...stale, ...confirm].map((l) => l.id));
  const inProgress = open.filter((l) => !seen.has(l.id))
    .sort((a, b) => String(a.nextAction || '9999').localeCompare(String(b.nextAction || '9999')) || lastTouch(b) - lastTouch(a));
  if (new Date().getDay() === 0) { // Κυριακή: μόνο νέα leads για κλήση· τα υπόλοιπα πάνε στο «Σε εξέλιξη» και τη Δευτέρα βγαίνουν εκπρόθεσμα
    const rest = [...due.filter((l) => l.status !== 'neo'), ...stale, ...confirm].filter((l) => !inProgress.includes(l));
    return { due: due.filter((l) => l.status === 'neo'), fresh, upcoming, stale: [], confirm: [], inProgress: [...rest, ...inProgress].filter((l, i, a) => a.indexOf(l) === i), remind };
  }
  return { due, fresh, upcoming, stale, confirm, inProgress, remind };
}
/* ===== Follow-up ακολουθία (όρισε ο χρήστης 27/10/2026 — 0 απαντήσεις σε 4η/5η κλήση, άρα κόπηκαν):
   μήνυμα γνωριμίας → 4 κλήσεις (3η και 4η από το 2ο τηλέφωνο) → 2ο μήνυμα → τελικό μήνυμα 5 μέρες μετά → χαμένο. ===== */
const FOLLOW = [
  { k: 0, short: 'Νέο', label: 'Νέο, τίποτα ακόμα' },
  { k: 1, short: '✉ 1', label: 'Στάλθηκε μήνυμα γνωριμίας' },
  { k: 2, short: '☎ 1', label: '1η κλήση αναπάντητη' },
  { k: 3, short: '☎ 2', label: '2η κλήση αναπάντητη' },
  { k: 4, short: '☎ 3', label: '3η κλήση αναπάντητη (από το 2ο τηλέφωνο)' },
  { k: 5, short: '☎ 4', label: '4η κλήση αναπάντητη (από το 2ο τηλέφωνο)' },
  { k: 6, short: '✉ 2', label: 'Στάλθηκε μήνυμα μετά τις κλήσεις' },
  { k: 7, short: '✉ 3', label: 'Στάλθηκε τελικό μήνυμα (5 μέρες μετά)' },
];
const FOLLOW_MAX = FOLLOW.length - 1;
/* Αριθμός κλήσης που αντιστοιχεί σε κάθε στάδιο: 0-4 → 1η-4η (3η/4η από το 2ο τηλέφωνο· μετά δεν καλούμε) */
const callNo = (cur) => Math.min(4, Math.max(1, cur));
/* Κείμενα 4/12/2026 (οδηγία: «η αρχή είναι πολύ AI και αυτοματοποιημένη, πιο προσωπικό»): ανοίγουν με {χαιρετισμός} = Καλημέρα / Καλησπέρα
   ανάλογα με την ώρα που στέλνεται + το μικρό όνομα (greetName), όπως θα έγραφε ένας άνθρωπος· χωρίς «αν χρειαστεί αλλαγή…» στο τέλος. */
const DEF_MSG1 = '{χαιρετισμός}! Είδαμε το αίτημά σας για την προσφορά της {κλινική}. Σας παίρνουμε τηλέφωνο σε λίγα λεπτά από αυτόν τον αριθμό, να βρούμε μια ώρα που σας βολεύει 😊';
const DEF_MSG2 = '{χαιρετισμός} {όνομα}! Σας πήραμε τηλέφωνο από την {κλινική} για την προσφορά, αλλά δεν σας πετύχαμε. Πότε σας βολεύει να τα πούμε; Αν προτιμάτε, γράψτε μας εδώ ποια μέρα θέλετε να έρθετε και σας κλείνουμε ραντεβού 😊';
const DEF_MSG5 = '{χαιρετισμός} {όνομα}, σας γράφουμε μια τελευταία φορά από την {κλινική}. Αν θέλετε ακόμη το ραντεβού, πείτε μας εδώ ποια μέρα σας βολεύει. Αλλιώς δεν σας ενοχλούμε ξανά. Να είστε καλά! 😊';
const DEF_MSG3 = '{χαιρετισμός} {όνομα}, {εγώ} από την {κλινική}. Χάρηκα που μιλήσαμε! Όπως είπαμε, σας στέλνω εδώ την προσφορά για να τη δείτε με την ησυχία σας. Θα σας καλέσω ξανά σε 2 μέρες — αν στο μεταξύ αποφασίσετε, γράψτε μου εδώ ποια μέρα σας βολεύει και σας κλείνω ραντεβού. 😊';
const DEF_MSG4 = '{χαιρετισμός} {όνομα}! Όλα έτοιμα, σας περιμένουμε {την ημέρα} στις {ώρα} στην {κλινική}.\n📍 {διεύθυνση}\nΘα τα πούμε από κοντά 😊';
/* Μήνυμα ραντεβού: ημέρα + ώρα από την καρτέλα, διεύθυνση από την κλινική, link χάρτη. */
const DEF_MSG6 = '{χαιρετισμός} {όνομα}! Μια μικρή υπενθύμιση: σας περιμένουμε {πότε} στην {κλινική}.\n📍 {διεύθυνση}\n📞 {τηλέφωνα}';
/* {τηλέφωνα}: τα τηλέφωνα της ΚΛΙΝΙΚΗΣ (πεδίο «Τηλέφωνο» της καρτέλας της· σταθερό, κινητό ή και τα δύο χωρισμένα με «/» ή κόμμα) —
   όρισε ο χρήστης 15/11/2026 αντί για «Αν κάτι αλλάξει, στείλτε μας ένα μήνυμα εδώ». Χωρίς τηλέφωνο, η γραμμή παραλείπεται. */
const clinicPhones = (c) => String((c && c.phone) || '').split(/\s*[\/,;|&]\s*|\s+(?:ή|και)\s+/).map((x) => x.trim()).filter((x) => x.replace(/\D/g, '').length >= 10);
/* Υπενθυμίσεις ραντεβού (όρισε ο χρήστης 27/10/2026): 3 μέρες πριν (10:00), 1 μέρα πριν (10:00), 1 ώρα πριν.
   Κάθε μία στέλνεται με ένα πάτημα (SMS/Viber) και καταγράφεται στο call_log ως msg με attempt 6/7/8. */
const REMINDERS = [
  { w: 6, short: '3 μέρες πριν', days: 3, pote: (l) => apptDayText(l, 'την ') + ' στις ' + (hhmm(l.apptTime) || '—') },
  { w: 7, short: '1 μέρα πριν', days: 1, pote: (l) => 'αύριο ' + apptDayText(l) + ' στις ' + (hhmm(l.apptTime) || '—') },
  { w: 8, short: '1 ώρα πριν', mins: 60, pote: (l) => 'σήμερα στις ' + (hhmm(l.apptTime) || '—') + ', σε περίπου μία ώρα' },
];
/* Άρθρο ανά ημέρα: «το Σάββατο», «την Πέμπτη» (art = true → βάλε άρθρο) */
const apptDayText = (l, art = '') => { if (!l.nextAction) return '—'; const d = new Date(l.nextAction + 'T12:00:00'); const a = art ? (d.getDay() === 6 ? 'το ' : 'την ') : ''; return a + d.toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' }); };
const apptAt = (l) => (l.nextAction ? new Date(l.nextAction + 'T' + (hhmm(l.apptTime) || '10:00') + ':00') : null);
/* Πότε «πέφτει» κάθε υπενθύμιση για ένα ραντεβού */
function reminderDue(l, r) {
  const ap = apptAt(l); if (!ap) return null;
  if (r.mins) return new Date(ap.getTime() - r.mins * 60000);
  const d = new Date(ap); d.setDate(d.getDate() - r.days); d.setHours(10, 0, 0, 0); return d;
}
const reminderSent = (l, r) => S.calls.filter((x) => x.leadId === l.id && x.kind === 'msg' && +x.attempt === r.w).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
/* Υπενθυμίσεις που πρέπει να σταλούν ΤΩΡΑ (έφτασε η ώρα, το ραντεβού δεν έχει περάσει, δεν έχει σταλεί) */
function remindersDue(l) {
  if (l.status !== 'rv' || !l.nextAction) return [];
  const ap = apptAt(l), now = Date.now();
  return REMINDERS.filter((r) => { const d = reminderDue(l, r); return d && d.getTime() <= now && ap.getTime() > now && !reminderSent(l, r); });
}
/* ===== Μικρό όνομα για τα μηνύματα (οδηγία 4/12/2026: «να είναι πάντα σωστό και να βγάζει νόημα») =====
   Τα ονόματα των leads έρχονται όπως τα γράφει ο καθένας: λατινικά, ΚΕΦΑΛΑΙΑ, χωρίς τόνους, επώνυμο πρώτα, ψευδώνυμα.
   Ψάχνουμε σε κάθε λέξη του ονόματος ένα γνωστό ελληνικό μικρό όνομα (ανεξαρτήτως γραφής) και το γράφουμε σωστά, στην κλητική
   («Γεια σας Γιάννη»). Αν δεν αναγνωριστεί κανένα, το μήνυμα φεύγει ΧΩΡΙΣ όνομα («Γεια σας,») αντί για κάτι λάθος. */
function phonKey(v) { // ίδιο κλειδί για «Γιάννης», «ΓΙΑΝΝΗΣ», «Giannis», «giannhs»
  let t = String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ');
  [['ου', 'u'], ['αι', 'e'], ['ει', 'i'], ['οι', 'i'], ['υι', 'i'], ['αυ', 'av'], ['ευ', 'ev'], ['μπ', 'v'], ['ντ', 'd'], ['γκ', 'g'], ['γγ', 'g'], ['τζ', 'tz'],
    ['ou', 'u'], ['ai', 'e'], ['ei', 'i'], ['oi', 'i'], ['mp', 'v'], ['nt', 'd'], ['gk', 'g'], ['gg', 'g'], ['ng', 'g'], ['ph', 'f'], ['ch', 'h'], ['kh', 'h'], ['j', 'tz']].forEach(([a, b]) => { t = t.replaceAll(a, b); });
  const M = { α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'ks', ο: 'o', π: 'p', ρ: 'r', σ: 's', τ: 't', υ: 'i', φ: 'v', χ: 'h', ψ: 'ps', ω: 'o',
    y: 'i', w: 'o', b: 'v', c: 'k', q: 'k', f: 'v', x: 'ks' };
  return [...t].map((ch) => M[ch] ?? ch).join('').replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
}
const NAME_VOC = (() => {
  const m = new Map(), voc = {};
  'Μαρία|Μαίρη|Μαριάννα|Μαριάνθη|Μαρίνα|Μαριλένα|Μαριέττα|Μάρθα|Μαργαρίτα|Μαριγώ|Μάγδα|Μαγδαληνή|Ελένη|Έλενα|Ελίνα|Λένα|Λένια|Ελεάνα|Ελεονώρα|Νόρα|Ελισάβετ|Ελίζα|Έλσα|Έλλη|Ελπίδα|Κατερίνα|Αικατερίνη|Κατίνα|Καίτη|Κάτια|Ρένα|Ειρήνη|Ρένια|Γεωργία|Γωγώ|Τζωρτζίνα|Τζίνα|Κωνσταντίνα|Ντίνα|Νατάσα|Αναστασία|Τασούλα|Σοφία|Σόφη|Βασιλική|Βίκυ|Βάσω|Βασιλεία|Αγγελική|Άντζελα|Αγγέλα|Άννα|Αννα-Μαρία|Ανθή|Ανθούλα|Αθηνά|Αθανασία|Νάνσυ|Αλεξάνδρα|Αλεξία|Αλίκη|Αμαλία|Ανδριάνα|Αντριάνα|Αντωνία|Αργυρώ|Αριάδνη|Ασπασία|Αφροδίτη|Αγάπη|Βαρβάρα|Βικτώρια|Βιβή|Βούλα|Παρασκευή|Εύη|Βιργινία|Γαρυφαλλιά|Γιάννα|Ιωάννα|Γιώτα|Παναγιώτα|Γλυκερία|Δανάη|Δάφνη|Δέσποινα|Δήμητρα|Δώρα|Θεοδώρα|Διονυσία|Ευαγγελία|Εύα|Βαγγελιώ|Ευγενία|Τζένη|Ευδοκία|Ευθυμία|Έφη|Ευτυχία|Ευανθία|Ευρυδίκη|Ζωή|Ζέτα|Ηλέκτρα|Ηλιάνα|Ήρα|Θάλεια|Θεοπίστη|Θεανώ|Ιουλία|Τζούλια|Ιφιγένεια|Ισμήνη|Καλλιόπη|Πόπη|Καλλιρόη|Κική|Κυριακή|Κλειώ|Κορίνα|Κρυσταλλία|Κρίστη|Λαμπρινή|Λίνα|Λία|Λίτσα|Λουκία|Λυδία|Μελίνα|Μυρτώ|Μιχαέλα|Μόνικα|Ναταλία|Νεφέλη|Νίκη|Νικολέτα|Νικόλ|Ξανθή|Ξένια|Πολυξένη|Όλγα|Ολυμπία|Ουρανία|Ράνια|Πηνελόπη|Πέπη|Πελαγία|Ραφαέλα|Ρεβέκκα|Ρούλα|Ροδάνθη|Ρόζα|Σταυρούλα|Σταματία|Ματίνα|Στέλλα|Στυλιανή|Στεφανία|Σύλβια|Σοφούλα|Σμαράγδα|Σωτηρία|Τίνα|Τόνια|Φανή|Φωτεινή|Φαίη|Φραντζέσκα|Φιλιώ|Φλώρα|Χαρά|Χαρούλα|Χαρίκλεια|Χριστίνα|Χρυσούλα|Χρύσα|Χρυσάνθη|Χρυσοβαλάντω|Χριστιάνα|Ζαφειρία|Ζωίτσα|Αρχοντία|Τζοάννα|Τζένιφερ|Κέλλυ|Σάντρα|Ντόρα|Ντέπη|Νάντια|Νίνα|Λιάνα|Τάνια|Σάσα|Ίρις|Ιωάννης:Γιάννη|Γιάννης:Γιάννη|Γιώργος:Γιώργο|Γεώργιος:Γιώργο|Δημήτρης:Δημήτρη|Δημήτριος:Δημήτρη|Κώστας:Κώστα|Κωνσταντίνος:Κωνσταντίνε|Ντίνος:Ντίνο|Νίκος:Νίκο|Νικόλαος:Νικόλαε|Νικόλας:Νικόλα|Παναγιώτης:Παναγιώτη|Πάνος:Πάνο|Τάκης:Τάκη|Βασίλης:Βασίλη|Βασίλειος:Βασίλη|Χρήστος:Χρήστο|Χριστόφορος:Χριστόφορε|Θανάσης:Θανάση|Αθανάσιος:Θανάση|Θάνος:Θάνο|Μιχάλης:Μιχάλη|Μιχαήλ:Μιχάλη|Αντώνης:Αντώνη|Αντώνιος:Αντώνη|Τάσος:Τάσο|Αναστάσιος:Αναστάσιε|Σπύρος:Σπύρο|Σπυρίδων:Σπύρο|Στέλιος:Στέλιο|Στυλιανός:Στέλιο|Σταύρος:Σταύρο|Στέφανος:Στέφανε|Στάθης:Στάθη|Ευστάθιος:Στάθη|Αλέξανδρος:Αλέξανδρε|Αλέξης:Αλέξη|Άλκης:Άλκη|Ανδρέας:Ανδρέα|Άγγελος:Άγγελε|Απόστολος:Απόστολε|Τόλης:Τόλη|Αργύρης:Αργύρη|Άρης:Άρη|Αχιλλέας:Αχιλλέα|Βαγγέλης:Βαγγέλη|Ευάγγελος:Βαγγέλη|Γρηγόρης:Γρηγόρη|Γεράσιμος:Γεράσιμε|Μάκης:Μάκη|Διονύσης:Διονύση|Εμμανουήλ:Μανώλη|Μανώλης:Μανώλη|Μάνος:Μάνο|Ηλίας:Ηλία|Θεόδωρος:Θόδωρε|Θοδωρής:Θοδωρή|Θωμάς:Θωμά|Ιάκωβος:Ιάκωβε|Ιάσονας:Ιάσονα|Ιπποκράτης:Ιπποκράτη|Κυριάκος:Κυριάκο|Λευτέρης:Λευτέρη|Ελευθέριος:Λευτέρη|Λάμπρος:Λάμπρο|Λεωνίδας:Λεωνίδα|Λουκάς:Λουκά|Μάριος:Μάριε|Μάρκος:Μάρκο|Ματθαίος:Ματθαίε|Νικήτας:Νικήτα|Ορέστης:Ορέστη|Παύλος:Παύλο|Πέτρος:Πέτρο|Περικλής:Περικλή|Πλάτωνας:Πλάτωνα|Ραφαήλ:Ραφαήλ|Σάββας:Σάββα|Σωτήρης:Σωτήρη|Σωκράτης:Σωκράτη|Τιμόθεος:Τιμόθεε|Φώτης:Φώτη|Φίλιππος:Φίλιππε|Φάνης:Φάνη|Χαράλαμπος:Χαράλαμπε|Μπάμπης:Μπάμπη|Χάρης:Χάρη|Χρύσανθος:Χρύσανθε|Οδυσσέας:Οδυσσέα|Παντελής:Παντελή|Ζήσης:Ζήση|Τρύφωνας:Τρύφωνα|Σίμος:Σίμο|Συμεών:Συμεών'.split('|').forEach((e) => { const [n, v] = e.split(':'); voc[n] = v || n; m.set(phonKey(n), v || n); });
  'george:Γιώργος|yiannis:Γιάννης|yannis:Γιάννης|john:Γιάννης|nick:Νίκος|nikos:Νίκος|kostas:Κώστας|costas:Κώστας|mary:Μαίρη|jenny:Τζένη|vicky:Βίκυ|vicki:Βίκυ|kelly:Κέλλυ|nancy:Νάνσυ|sofia:Σοφία|sophia:Σοφία|helen:Ελένη|irene:Ειρήνη|irini:Ειρήνη|eirini:Ειρήνη|catherine:Κατερίνα|katherine:Κατερίνα|gregory:Γρηγόρης|peter:Πέτρος|paul:Παύλος|michael:Μιχάλης|alex:Αλέξης|chris:Χρήστος|steve:Στέφανος|bill:Βασίλης|tony:Αντώνης|angela:Άντζελα|julia:Τζούλια|joanna:Τζοάννα|georgina:Τζωρτζίνα|evi:Εύη|efi:Έφη|faye:Φαίη|fay:Φαίη|fani:Φανή|eleana:Ελεάνα|lenia:Λένια|stefanos:Στέφανος|panos:Πάνος|spyros:Σπύρος|tasos:Τάσος|alkis:Άλκης|nikitas:Νικήτας|despina:Δέσποινα|panagiota:Παναγιώτα|aggeliki:Αγγελική|eleni:Ελένη|zoi:Ζωή|zoe:Ζωή|zwh:Ζωή'.split('|').forEach((e) => { const [k, n] = e.split(':'); if (voc[n]) m.set(phonKey(k), voc[n]); });
  return m;
})();
function greetName(l) {
  const words = String((l && l.name) || '').split(/[\s\-_.,/+]+/).filter((w) => /\p{L}{2,}/u.test(w)).slice(0, 4);
  for (const w of words) {
    const k = phonKey(w), hit = NAME_VOC.get(k) || (/x/i.test(w) ? NAME_VOC.get(phonKey(w.replace(/x/gi, 'h'))) : null); // λατινικό x = «χ» (Xristina) ή «ξ» (Alexandra)
    if (hit) return hit;
  }
  return '';
}
/* Βάζει το όνομα στο κείμενο· χωρίς όνομα καθαρίζει το κενό («Γεια σας , …» → «Γεια σας, …»). */
const greetWord = () => (new Date().getHours() < 12 ? 'Καλημέρα' : 'Καλησπέρα');
const fillName = (txt, l) => txt.replaceAll('{χαιρετισμός}', greetWord()).replaceAll('{όνομα}', greetName(l)).replace(/ +([,!.])/g, '$1').replace(/  +/g, ' ');
/* ===== Κλινικές με δύο σημεία: η διεύθυνση γράφεται «Α & Β» στην καρτέλα της κλινικής. Στο SMS μπαίνει ΜΟΝΟ το σημείο του lead:
   αυτό που διάλεξε η ομάδα (leads.appt_place) ή, αν δεν διάλεξε, αυτό που έγραψε ο ίδιος στη φόρμα («Μπορεί να έρθει: peristeri»). */
const clinicPlaces = (c) => String((c && c.address) || '').split(/\s+&\s+(?![^(]*\))|\n+|\s*;\s*/).map((x) => x.trim()).filter(Boolean);
function leadPlace(l, c = clinicById(l.clinicId)) {
  const ps = clinicPlaces(c);
  if (ps.length < 2) return ps[0] || '';
  if (l.apptPlace && ps.includes(l.apptPlace)) return l.apptPlace;
  // 1) τι απάντησε ο ίδιος στη φόρμα· 2) από ποια περιοχή τον έφερε η Meta: κοινό (ad set), όνομα διαφήμισης, καμπάνια (π.χ. «AA | Cold | Περιστέρι 5km», «Laser/c5/gerakas/ad1»)
  for (const src of [noteField(l, 'Μπορεί να έρθει'), [noteField(l, 'Κοινό'), l.adName, l.campaign].join(' '), leadOffer(l)]) { // + «Προσφορά: Περιστέρι 110» (η landing του σημείου)
    const want = String(src || '').split(/[\s_|/&,·\-]+/).map(phonKey).filter((k) => k.length >= 5);
    const hit = ps.filter((p) => want.some((k) => phonKey(p).includes(k)));
    if (hit.length === 1) return hit[0];
  }
  return '';
}
/* Τηλέφωνα ανά σημείο: «210… & 210…» στο πεδίο τηλεφώνου της κλινικής, με την ίδια σειρά των διευθύνσεων → μόνο του σημείου του lead. */
function placePhones(l, c = clinicById(l.clinicId)) {
  const parts = String((c && c.phone) || '').split(/\s+&\s+/), ps = clinicPlaces(c), i = ps.indexOf(leadPlace(l, c));
  return parts.length > 1 && parts.length === ps.length ? (i >= 0 ? clinicPhones({ phone: parts[i] }) : []) : clinicPhones(c);
}
/* Κουτί «Για την κλήση» στην καρτέλα κάθε lead: διεύθυνση (μόνο το σημείο του lead όταν η κλινική έχει δύο), προσφορά, μηχάνημα.
   Προσφορές: μία ανά γραμμή («Όνομα: λεπτομέρειες») στην καρτέλα της κλινικής· αν ταιριάζει ΜΙΑ με την καμπάνια/διαφήμιση/«Προσφορά» του lead, μπαίνει πρώτη και τονισμένη. */
function clinicInfoHTML(l, c = clinicById(l.clinicId)) {
  if (!c) return '';
  const ps = clinicPlaces(c), cur = leadPlace(l, c);
  const addr = !ps.length ? '<span class="chip lost">δεν έχει μπει διεύθυνση στην κλινική</span>'
    : cur ? esc(cur)
    : ps.length > 1 ? '<span class="chip lost">δεν ξέρουμε σημείο · ρώτα</span> ' + ps.map(esc).join(' <i>ή</i> ') : esc(ps[0]);
  const offers = String(c.offer || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const hay = phonKey([leadOffer(l), noteField(l, 'Κοινό'), l.campaign, l.adName].join(' '));
  const hits = offers.filter((o) => String(o.split(':')[0]).split(/[\s_|/&,·\-+()]+/).map(phonKey).filter((k) => k.length >= 4).some((k) => hay.includes(k)));
  const hit = offers.length > 1 && hits.length === 1 ? hits[0] : '';
  const offerHTML = !offers.length ? '<span class="chip lost">δεν έχει μπει προσφορά στην κλινική</span>'
    : (hit ? [hit, ...offers.filter((o) => o !== hit)] : offers).map((o) => `<div${hit && o !== hit ? ' style="opacity:.55"' : ''}>${hit === o ? '<strong>' + esc(o) + '</strong>' : esc(o)}</div>`).join('');
  const row = (label, html) => `<div style="margin-bottom:7px"><b>${label}</b>${html}</div>`;
  return row('📍 Διεύθυνση', addr) + row('🎁 Προσφορά', offerHTML) + `<div><b>⚙ Μηχάνημα</b>${c.machine ? esc(c.machine) : '<span class="chip lost">δεν έχει μπει μηχάνημα στην κλινική</span>'}</div>`;
}
const needsPlace = (l) => clinicPlaces(clinicById(l.clinicId)).length > 1 && !leadPlace(l);
/* Κείμενο μηνύματος ραντεβού (w=4) ή υπενθύμισης (w=6/7/8) */
function apptText(l, w = 4) {
  const c = clinicById(l.clinicId); const st = SET();
  const addr = leadPlace(l, c);
  // {χάρτης}: μόνο αν η κλινική έχει σύντομο link (π.χ. maps.app.goo.gl)· αλλιώς τίποτα — η διεύθυνση γίνεται πατητή μόνη της στο SMS
  const map = (c && c.mapUrl || '').trim();
  const r = REMINDERS.find((x) => x.w === w);
  const phones = placePhones(l, c).join(' · ');
  let tpl = r ? (st.followMsg6 || DEF_MSG6) : (st.followMsg4 || DEF_MSG4);
  if (!phones) tpl = tpl.split('\n').filter((ln) => !ln.includes('{τηλέφωνα}')).join('\n');
  return fillName(fillClinic(fillSender(tpl, c), c), l)
    .replaceAll('{πότε}', r ? r.pote(l) : '').replaceAll('{την ημέρα}', apptDayText(l, 'την ')).replaceAll('{ημέρα}', apptDayText(l)).replaceAll('{ώρα}', hhmm(l.apptTime) || '—')
    .replaceAll('{διεύθυνση}', addr || (c && c.name) || '').replaceAll('{χάρτης}', map).replaceAll('{τηλέφωνα}', phones)
    .replace(/στις (0?1|13)([:.]\d\d)/g, 'στη $1$2') // «στη μία»: 13:00 / 01:00 → «στη», όλες οι άλλες ώρες «στις»
    .replace(/\n{2,}/g, '\n').trim();
}
/* Μία γραμμή κουμπιών SMS/Viber/Αντιγραφή για μήνυμα w */
function apptBtns(l, w, title, extra = '') {
  if (needsPlace(l)) return `<div class="followstrip"><span class="ftitle">${title}</span>${extra} <span class="chip plain">πρώτα το σημείο ραντεβού</span></div>`; // δύο διευθύνσεις → ποτέ και οι δύο στο ίδιο μήνυμα
  const ph = intlPhone(l.phone); const t = apptText(l, w);
  const r = REMINDERS.find((x) => x.w === w); const sent = r ? reminderSent(l, r) : S.calls.filter((x) => x.leadId === l.id && x.kind === 'msg' && +x.attempt === 4).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  const chip = sent ? `<span class="chip plain">στάλθηκε ${new Date(sent.at).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })} · ${esc(sent.channel)}</span>` : '';
  return `<div class="followstrip"><span class="ftitle">${title}</span>${extra}
      <span class="fmsg">${ph ? `<a class="btn small${sent ? '' : ' primary'}" href="sms:+${ph}&body=${encodeURIComponent(t)}" data-asent="SMS" data-aw="${w}">SMS</a>
      <a class="btn small" href="viber://chat?number=%2B${ph}" data-asent="Viber" data-aw="${w}" title="Αντιγράφει το κείμενο και ανοίγει το Viber — επικόλλησέ το">Viber</a>` : ''}
      <button class="btn small" data-acopy="1" data-aw="${w}" title="Αντιγραφή κειμένου">Αντιγραφή</button></span>${chip}</div>`;
}
/* Κουμπιά μηνύματος ραντεβού + υπενθυμίσεων στην καρτέλα (μόνο σε στάδιο Ραντεβού με ημερομηνία).
   onlyDue: μόνο οι υπενθυμίσεις που πρέπει να σταλούν τώρα (σελίδα «Σήμερα»). */
function apptStrip(l, onlyDue = false) {
  if (l.status !== 'rv' || !l.nextAction) return '';
  const warn = (!(clinicById(l.clinicId) || {}).address ? ' <span class="chip lost" title="Βάλε διεύθυνση στην καρτέλα της κλινικής">χωρίς διεύθυνση</span>' : '')
    + (!clinicPhones(clinicById(l.clinicId)).length ? ' <span class="chip lost" title="Βάλε τηλέφωνο (σταθερό / κινητό) στην καρτέλα της κλινικής — μπαίνει στο τέλος της υπενθύμισης">χωρίς τηλέφωνο</span>' : '');
  if (onlyDue) return remindersDue(l).map((r) => apptBtns(l, r.w, `✉ Υπενθύμιση · ${r.short}`, warn)).join('');
  const ap = apptAt(l); const now = Date.now();
  const rem = REMINDERS.map((r) => { const d = reminderDue(l, r); const due = d && d.getTime() <= now && ap.getTime() > now; const past = ap.getTime() <= now;
    return apptBtns(l, r.w, `✉ ${r.short}`, due && !reminderSent(l, r) ? ' <span class="chip lost">τώρα</span>' : (!past && d && d.getTime() > now ? ` <span class="chip plain">${esc(dueText(d.toISOString()))}</span>` : '')); }).join('');
  const ps = clinicPlaces(clinicById(l.clinicId)), cur = leadPlace(l);
  const sel = ps.length > 1 ? `<div class="followstrip"><span class="ftitle">📍 Σημείο ραντεβού</span><select data-aplace style="max-width:280px"><option value="">— διάλεξε σημείο —</option>${ps.map((p) => `<option${cur === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>${cur ? '' : ' <span class="chip lost">διάλεξε σημείο για να σταλεί μήνυμα</span>'}</div>` : '';
  return sel + apptBtns(l, 4, '✉ Μήνυμα ραντεβού', warn) + rem;
}
/* Κλικ σε κουμπί μηνύματος ραντεβού/υπενθύμισης (καρτέλα ή σελίδα «Σήμερα») → καταγραφή */
async function apptClick(e, l) {
  const a = e.target.closest('[data-asent]'); const cp = e.target.closest('[data-acopy]'); if (!a && !cp) return false;
  const w = +((a || cp).dataset.aw || 4); const r = REMINDERS.find((x) => x.w === w);
  const label = r ? `υπενθύμισης ραντεβού (${r.short})` : 'ραντεβού';
  const done = async (ch) => { await logCall(l, { kind: 'msg', attempt: w, channel: ch.toLowerCase(), outcome: 'sent' }); await logAct(l.id, 'status', `Στάλθηκε μήνυμα ${label} · ${ch}`); await refresh(); const l2 = leadById(l.id); if (l2 && !$('leadModal').hidden) { renderApptStrip(l2); renderTimeline(l2); } };
  if (a) { if (a.dataset.asent === 'Viber') { try { await navigator.clipboard.writeText(apptText(l, w)); } catch { /* ok */ } toast('Το κείμενο αντιγράφηκε — επικόλλησέ το στο Viber.'); } setTimeout(() => done(a.dataset.asent), 300); return true; } // το link ανοίγει κανονικά
  e.preventDefault(); try { await navigator.clipboard.writeText(apptText(l, w)); } catch { /* ok */ } toast('Αντιγράφηκε — στείλ\' το από το κινητό.'); await done('αντιγραφή'); return true;
}
/* Υπογραφή {εγώ} ανά κλινική: κενό = γενική ρύθμιση, «-» = χωρίς όνομα (τότε «{εγώ} από {κλινική}» → «σας γράφουμε από την {κλινική}») */
function senderFor(c) { const s = (c && c.followSender || '').trim() || (SET().followSender || '').trim(); return s === '-' ? '' : s; }
function fillSender(tpl, c) { const me = senderFor(c); return me ? tpl.replaceAll('{εγώ}', me) : tpl.replaceAll('{εγώ} από {κλινική}', 'σας γράφουμε από την {κλινική}').replaceAll('{εγώ} από την {κλινική}', 'σας γράφουμε από την {κλινική}').replaceAll('{εγώ}', '').replace(/  +/g, ' '); }
/* Κλινικές που στα μηνύματα θέλουν δική τους διατύπωση αντί για «της/την/στην {κλινική}» (π.χ. πληθυντικός «ιατρεία»). */
const CLINIC_MSG_FORMS = {
  '946888ed-c208-4da6-876c-71c2797e7b2c': { gen: 'των ιατρείων The Antiagers', acc: 'τα ιατρεία The Antiagers' }, // The Antiagers
};
function fillClinic(tpl, c) {
  const f = c && CLINIC_MSG_FORMS[c.id];
  if (f) tpl = tpl.replaceAll('στην {κλινική}', 'σ' + f.acc).replaceAll('από την {κλινική}', 'από ' + f.acc).replaceAll('από {κλινική}', 'από ' + f.acc)
    .replaceAll('της {κλινική}', f.gen).replaceAll('την {κλινική}', f.acc);
  return tpl.replaceAll('{κλινική}', c ? c.name : 'την κλινική');
}
function followText(l, which) {
  const c = clinicById(l.clinicId); const st = SET();
  const tpl = (which === 5 ? st.followMsg5 : which === 3 ? st.followMsg3 : which === 2 ? st.followMsg2 : st.followMsg1) || (which === 5 ? DEF_MSG5 : which === 3 ? DEF_MSG3 : which === 2 ? DEF_MSG2 : DEF_MSG1);
  return fillName(fillClinic(fillSender(tpl, c), c), l);
}
/* Gmail: στο iPhone/iPad ανοίγει την εφαρμογή Gmail (googlegmail://), αλλού το Gmail στο web — όχι το Mail της Apple. */
function gmailLink(l, w) {
  const c = clinicById(l.clinicId); const su = (c ? c.name : 'Astra') + ' — το αίτημά σας'; const body = followText(l, w);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  return ios ? `googlegmail:///co?to=${encodeURIComponent(l.email)}&subject=${encodeURIComponent(su)}&body=${encodeURIComponent(body)}`
    : `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(l.email)}&su=${encodeURIComponent(su)}&body=${encodeURIComponent(body)}`;
}
const intlPhone = (p) => { const d = String(p || '').replace(/[^\d]/g, '').replace(/^00/, ''); return d.length === 10 && /^[26]/.test(d) ? '30' + d : d; };
/* Πότε γίνεται το επόμενο βήμα (όρισε ο χρήστης 27/10/2026, από τα στατιστικά: 12:00 → 19 % απάντηση, 13:00–15:00 → 36–40 %,
   18:00 → 8 %, Σάββατο πρωί 33 %, >3 μέρες → 6 %):
   μήνυμα → 1η κλήση αμέσως, εκτός αν είναι μετά τις 20:30 ή πριν τις 9:00 → επόμενο πρωί 10:00 ·
   1η αναπάντητη το πρωί → 2η το ίδιο απόγευμα 15:00, το απόγευμα → 2η το επόμενο πρωί ·
   3η και 4η (από το 2ο τηλέφωνο) την επόμενη μέρα η καθεμία, στο ΑΝΤΙΘΕΤΟ μέρος της ημέρας · 4η αναπάντητη → 2ο μήνυμα αμέσως ·
   τελικό μήνυμα 5 μέρες μετά το 2ο · κλείσιμο 2 μέρες μετά το τελικό. Κυριακή ποτέ, Σάββατο μόνο πρωί. */
const AM = 10, PM = 15, NOON = 13, LATE = 20.5; // πρωί 10:00, απόγευμα 15:00, όριο πρωί/απόγευμα 13:00, μετά τις 20:30 = αύριο
const at = (d, h) => { const x = new Date(d); x.setHours(h, 0, 0, 0); return x; };
const nextDay = (d) => { const x = new Date(d); x.setDate(x.getDate() + 1); return x; };
/* Κυριακή → Δευτέρα πρωί · Σάββατο απόγευμα → Δευτέρα πρωί (Σάββατο καλούμε μόνο 10:00–14:00) */
function workSlot(d) {
  if (d.getDay() === 0) return at(nextDay(d), AM);
  if (d.getDay() === 6 && d.getHours() >= 14) return at(nextDay(nextDay(d)), AM);
  return d;
}
function followDue(step, when = new Date()) {
  const h = when.getHours() + when.getMinutes() / 60; const pm = h >= NOON; const tomorrow = nextDay(when);
  if (step === 5) return when;                                                           // 2ο μήνυμα τώρα
  if (step === 1) return workSlot(h >= LATE ? at(tomorrow, AM) : h < 9 ? at(when, AM) : when); // 1η κλήση: τώρα, ή το επόμενο πρωί αν είναι αργά
  if (step === 2) return workSlot(pm ? at(tomorrow, AM) : at(when, PM));                 // 2η κλήση
  if (step === 3 || step === 4) return workSlot(at(tomorrow, pm ? AM : PM));             // 3η / 4η κλήση (2ο τηλέφωνο): επόμενη μέρα, αντίθετο μέρος
  if (step === 6) { const d = new Date(when); d.setDate(d.getDate() + 5); return workSlot(at(d, AM)); } // τελικό μήνυμα
  if (step === 7) { const d = new Date(when); d.setDate(d.getDate() + 2); return workSlot(at(d, AM)); } // κλείσιμο ως χαμένο
  return null;
}
const NEXT_LABEL = { 1: '☎ 1η κλήση', 2: '☎ 2η κλήση', 3: '☎ 3η κλήση (2ο τηλ.)', 4: '☎ 4η κλήση (2ο τηλ.)', 5: '✉ 2ο μήνυμα', 6: '✉ τελικό μήνυμα', 7: 'κλείσιμο ως χαμένο' };
function dueText(iso) {
  if (!iso) return ''; const d = new Date(iso); const t = d.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' });
  const day = isoDate(d) === todayISO() ? 'σήμερα' : isoDate(d) === addDays(1) ? 'αύριο' : d.toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' });
  return (d.getTime() <= Date.now() ? 'τώρα' : day + ' ' + t);
}
const inFollow = (l) => ['neo', 'noans', 'think'].includes(l.status);
/* Κουμπιά αποστολής μηνύματος w (1 γνωριμίας · 2 μετά τις κλήσεις · 3 «θα το σκεφτεί») */
function msgBtns(l, w) {
  const ph = intlPhone(l.phone);
  return `<span class="fmsg" data-fmsg="${w}">
      ${ph ? `<a class="btn small primary" href="sms:+${ph}&body=${encodeURIComponent(followText(l, w))}" data-fsent="${w}">SMS</a>
      <a class="btn small" href="viber://chat?number=%2B${ph}" data-fsent="${w}" title="Αντιγράφει το κείμενο και ανοίγει το Viber — επικόλλησέ το">Viber</a>` : ''}
      ${l.email ? `<a class="btn small" href="${gmailLink(l, w)}" target="_blank" rel="noopener" data-fsent="${w}" title="Για όσους έδωσαν λάθος τηλέφωνο">Gmail</a>` : ''}
      <button class="btn small" data-fcopy="${w}" title="Αντιγραφή κειμένου">Αντιγραφή</button></span>`;
}
function followStrip(l) {
  if (!inFollow(l)) return '';
  if (l.status === 'think') { // «Θα το σκεφτεί»: 3ο μήνυμα + επανάκληση σε 2 μέρες
    const sent = S.calls.some((x) => x.leadId === l.id && x.kind === 'msg' && +x.attempt === 3);
    return `<div class="followstrip"><span class="ftitle">Θα το σκεφτεί</span>${sent ? '<span class="chip plain">✉ 3 στάλθηκε</span>' : msgBtns(l, 3)}
      <span class="fcall"><span class="ftitle">☎ επανάκληση</span>
      <button class="btn small primary" data-fcall="answered">✓ Απάντησε</button>
      <button class="btn small" data-fcall="no_answer">Δεν σήκωσε</button></span>
      <button class="btn small" data-freply="1" title="Απάντησε σε SMS / Viber / email">↩ Απάντησε σε μήνυμα</button>
      <span class="fnow">επανάκληση ${l.nextAction ? esc(dueText(l.nextAction + 'T10:00')) : '—'}</span></div>`;
  }
  const cur = Math.min(FOLLOW_MAX, +l.followStep || 0);
  const dots = FOLLOW.slice(1).map((f) => `<button class="fstep${cur >= f.k ? ' done' : ''}${cur + 1 === f.k ? ' next' : ''}" data-fstep="${f.k}" title="${f.label} — πάτα για να ορίσεις αυτό το στάδιο">${f.short}</button>`).join('');
  let action = '';
  if (cur === 0 || cur === 5 || cur === 6) action = msgBtns(l, cur === 0 ? 1 : cur === 5 ? 2 : 5);
  if (cur <= 4) { // αποτέλεσμα κλήσης με ένα πάτημα → call_log (Στατιστικά κλήσεων)· 3η/4η από το 2ο τηλέφωνο
    action += `<span class="fcall"><span class="ftitle">☎ ${callNo(cur)}η κλήση${callNo(cur) >= 3 ? ' <b title="Από το 2ο τηλέφωνο — άγνωστο νούμερο για τον πελάτη">· 2ο τηλ.</b>' : ''}</span>
      <button class="btn small primary" data-fcall="answered">✓ Απάντησε</button>
      <button class="btn small" data-fcall="no_answer">Δεν σήκωσε</button>
      <button class="btn small" data-fcall="closed">Κλειστό</button>
      <button class="btn small" data-fcall="wrong" title="Λάθος / ανύπαρκτο νούμερο → Χαμένο">Λάθος νούμερο</button></span>`;
  }
  if (cur === 7) action = `<button class="btn small danger" data-flost="1" title="Δεν απάντησε σε 3 μηνύματα και 4 κλήσεις">Κλείσε ως χαμένο</button>`;
  if (cur >= 1) action += `<button class="btn small" data-freply="1" title="Απάντησε σε SMS / Viber / email">↩ Απάντησε σε μήνυμα</button>`;
  const nxt = cur >= 1 && l.followDue ? ` · επόμενο: <b>${NEXT_LABEL[cur]} ${esc(dueText(l.followDue))}</b>` : '';
  return `<div class="followstrip"><span class="ftitle">Follow-up</span>${dots}${action}<span class="fnow">${esc(FOLLOW[cur].label)}${nxt}</span></div>`;
}
async function setFollow(id, step, why) {
  const l = leadById(id); if (!l) return;
  const due = followDue(step); const patch = { followStep: step, followAt: new Date().toISOString(), followDue: due ? due.toISOString() : null };
  if (step >= 2 && l.status === 'neo') patch.status = 'noans';
  if (due) patch.nextAction = isoDate(due);
  await updateLead(id, patch, 'status', `Follow-up: ${FOLLOW[step].label}${why ? ' · ' + why : ''}`);
}
async function followClick(e) {
  const row = e.target.closest('[data-id], #leadModal'); const id = row && row.dataset && row.dataset.id ? row.dataset.id : modalLeadId;
  const l = id && leadById(id); if (!l) return false;
  const st = e.target.closest('[data-fstep]');
  if (st) { const k = +st.dataset.fstep; await setFollow(id, (+l.followStep || 0) === k ? k - 1 : k, 'χειροκίνητα'); return true; }
  const sent = e.target.closest('[data-fsent]');
  if (sent) { const w = +sent.dataset.fsent; const ch = sent.textContent.trim(); if (ch === 'Viber') { try { await navigator.clipboard.writeText(followText(l, w)); } catch { /* ok */ } toast('Το κείμενο αντιγράφηκε — επικόλλησέ το στο Viber.'); } setTimeout(async () => { await logCall(l, { kind: 'msg', attempt: w, channel: ch.toLowerCase(), outcome: 'sent' }); if (w === 3) await updateLead(id, { nextAction: l.nextAction && l.nextAction > todayISO() ? l.nextAction : addDays(2) }, 'status', 'Στάλθηκε μήνυμα «θα το σκεφτεί» · ' + ch); else await setFollow(id, w === 1 ? 1 : w === 5 ? 7 : 6, ch); }, 300); return true; } // το link ανοίγει κανονικά
  const cp = e.target.closest('[data-fcopy]');
  if (cp) { e.preventDefault(); const w = +cp.dataset.fcopy; const t = followText(l, w); try { await navigator.clipboard.writeText(t); } catch { /* ok */ } await logCall(l, { kind: 'msg', attempt: w, channel: 'copy', outcome: 'sent' }); if (w === 3) await updateLead(id, { nextAction: l.nextAction && l.nextAction > todayISO() ? l.nextAction : addDays(2) }, 'status', 'Στάλθηκε μήνυμα «θα το σκεφτεί» · αντιγραφή'); else await setFollow(id, w === 1 ? 1 : w === 5 ? 7 : 6, 'αντιγραφή κειμένου'); toast('Αντιγράφηκε — στείλ\' το από το κινητό.'); return true; }
  const fc = e.target.closest('[data-fcall]');
  if (fc) {
    e.preventDefault(); const out = fc.dataset.fcall; const cur = +l.followStep || 0; const think = l.status === 'think';
    const n = think ? S.calls.filter((x) => x.leadId === id && x.kind === 'call').length + 1 : callNo(cur);
    const dial = S.calls.find((x) => x.leadId === id && x.kind === 'dial' && Date.now() - new Date(x.at).getTime() < 60 * 60000
      && !S.calls.some((y) => y.leadId === id && y.kind === 'call' && new Date(y.at) >= new Date(x.at))); // τελευταίο πάτημα τηλεφώνου που δεν έχει ακόμη αποτέλεσμα
    await logCall(l, { kind: 'call', attempt: n, channel: !think && n >= 3 ? 'phone2' : 'phone', outcome: out, ...(dial ? { at: dial.at } : {}) }); // phone2 = 3η/4η κλήση από το 2ο τηλέφωνο
    if (out === 'answered') { await updateLead(id, { status: 'epik', nextAction: todayISO(), followDue: null }, 'status', `☎ Απάντησε στην ${n}η κλήση → Επικοινωνία`); toast('Απάντησε ✓ — όρισε στάδιο / ραντεβού.'); openLeadModal(id); }
    else if (out === 'wrong') { await updateLead(id, { status: 'lost', lostReason: 'Λάθος νούμερο', nextAction: null, followDue: null }, 'status', '☎ Λάθος νούμερο → Χαμένο'); }
    else if (think) await updateLead(id, { nextAction: addDays(1) }, 'status', `☎ Επανάκληση «θα το σκεφτεί»: ${out === 'closed' ? 'κλειστό' : 'δεν σήκωσε'} → ξανά αύριο`);
    else await setFollow(id, cur <= 4 ? Math.min(5, Math.max(cur, 1) + 1) : cur + 1, out === 'closed' ? 'κλειστό τηλέφωνο' : 'δεν σήκωσε');
    return true;
  }
  if (e.target.closest('[data-freply]')) {
    e.preventDefault(); const cur = +l.followStep || 0;
    await logCall(l, { kind: 'reply', attempt: cur >= 7 ? 3 : cur >= 6 ? 2 : 1, channel: '', outcome: 'replied' });
    await updateLead(id, { status: 'epik', nextAction: todayISO(), followDue: null }, 'status', `↩ Απάντησε στο ${cur >= 7 ? 'τελικό' : cur >= 6 ? '2ο' : '1ο'} μήνυμα → Επικοινωνία`);
    toast('Καταγράφηκε η απάντηση ✓'); return true;
  }
  if (e.target.closest('[data-flost]')) { e.preventDefault(); await updateLead(id, { status: 'lost', lostReason: 'Δεν απάντησε ποτέ', nextAction: null, followDue: null }, 'status', 'Δεν απάντησε σε 3 μηνύματα και 4 κλήσεις → χαμένο'); return true; }
  return false;
}

/* Τελευταία σημείωση για ένα lead: η καρτέλα (notes) ή η πιο πρόσφατη καταγραφή που έγραψε άνθρωπος. */
function lastNote(l) {
  const note = String(l.notes || '').trim().split('\n').filter(Boolean).pop();
  const acts = S.act.filter((a) => a.leadId === l.id && a.type !== 'import' && a.body).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const a = acts[0];
  if (note) return { text: note, at: null };
  if (a) return { text: a.body, at: a.at };
  return null;
}
function updateTodayBadge() {
  const { due, fresh, confirm } = todayItems();
  const n = due.length + fresh.length + confirm.length;
  const el = $('todayCount'); if (!el) return; // η καρτέλα «Σήμερα» βγήκε από το μενού
  el.textContent = n; el.style.display = n ? '' : 'none';
  const mb = $('mtabBadge');
  if (mb) { mb.textContent = n > 99 ? '99+' : n; mb.hidden = !n; }
}
/* Ώρα ραντεβού (appt_time) — μόνο ΩΩ:ΛΛ */
const hhmm = (t) => (t ? String(t).slice(0, 5) : '');
function todayRow(l, kind) {
  const c = clinicById(l.clinicId);
  const today = todayISO();
  const over = l.nextAction && l.nextAction < today;
  const dueTxt = kind === 'fresh'
    ? 'χωρίς επικοινωνία από ' + new Date(l.createdTime).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })
    : (l.status === 'rv' ? 'ραντεβού ' : 'ενέργεια ') + new Date(l.nextAction).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) + (l.apptTime ? ' ' + hhmm(l.apptTime) : '');
  const note = lastNote(l);
  const noteTxt = note ? `<div class="todaynote" title="${esc(note.text)}">📝 ${esc(note.text.slice(0, 140))}${note.text.length > 140 ? '…' : ''}${note.at ? ` <span class="tmeta">${new Date(note.at).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}</span>` : ''}</div>` : '';
  const when = kind === 'open' ? (l.nextAction ? dueTxt : 'χωρίς επόμενη ενέργεια') : dueTxt;
  return `<div class="todayrow q" data-id="${l.id}">
    <div class="who"><b data-act="open">${esc(l.name)}</b><div class="sub">${esc(c ? c.name : '—')}${l.campaign ? ' · ' + esc(l.campaign) : ''}</div>${areaChips(l) ? '<div style="margin-top:3px">' + areaChips(l) + '</div>' : ''}${noteTxt}${followStrip(l)}${l.status === 'rv' ? apptStrip(l, true) : ''}</div>
    <div class="meta"><div><span class="chip ${uiStatus(l)}">${UI_STATUS[uiStatus(l)] || STATUS[l.status]}</span></div>
      <span class="due ${over ? 'over' : ''}">${when}</span>
      <span class="mono" style="font-size:12.5px">${telLink(l.phone)}${l.phone ? `<button class="copybtn" data-copy="${esc(l.phone)}" title="Αντιγραφή">${COPY_ICON}</button>` : ''}</span></div>
    <div class="acts">
      ${kind === 'fresh' ? '<button class="btn small" data-act="called">Κλήθηκε</button>' : ''}
      ${['fresh', 'due', 'open'].includes(kind) && !inFollow(l) ? '<button class="btn small" data-act="noans" title="Δεν σήκωσε — ξαναπροσπάθεια αύριο">Δεν απάντησε</button>' : ''}
      <button class="btn small" data-act="p1" title="Μετάθεση της επόμενης ενέργειας για αύριο">Αύριο</button>
      <button class="btn small" data-act="p3" title="Μετάθεση της επόμενης ενέργειας σε 3 μέρες">+3 μέρες</button>
      <button class="btn small" data-act="p7" title="Μετάθεση της επόμενης ενέργειας σε μία εβδομάδα">+1 εβδ.</button>
      ${kind !== 'fresh' && kind !== 'confirm' ? '<button class="btn small" data-act="done">✓ Έγινε</button>' : ''}
      ${['confirm', 'up', 'remind'].includes(kind) && l.status === 'rv' ? (l.confirmedAt ? '<span class="chip show" title="Επιβεβαιώθηκε τηλεφωνικά">Επιβεβαιωμένο ✓</span>' : '<button class="btn small primary" data-act="confirm" title="Ο ασθενής επιβεβαίωσε τηλεφωνικά ότι θα έρθει">✓ Επιβεβαιώθηκε</button>') : ''}
    </div>
  </div>`;
}
/* Πρόγραμμα ημέρας: τα συμβάντα του Google Calendar για σήμερα και αύριο. */
function scheduleBlock() {
  if (!gcalKey() && !gcalClient()) return '';
  const today = todayISO(), tomorrow = addDays(1);
  const months = [...new Set([monthKey(today), monthKey(tomorrow)])];
  months.forEach(loadGcalMonth);
  const states = months.map((m) => gcalCache[m]);
  const evs = states.filter(Array.isArray).flat();
  const byTime = (a, b) => String(a.start).localeCompare(String(b.start));
  const row = (ev) => `<button class="agrow" data-gev="${esc(ev.id)}"><span class="mono">${ev.start ? ev.start + (ev.end ? '–' + ev.end : '') : 'όλη μέρα'}</span><span>${esc(ev.title)}</span></button>`;
  const td = evs.filter((e) => e.date === today).sort(byTime), tm = evs.filter((e) => e.date === tomorrow).sort(byTime);
  const body = states.includes('loading') && !evs.length ? '<div class="empty" style="padding:14px">Φόρτωση προγράμματος…</div>'
    : states.some((x) => x === 'connect' || x === 'error') && !evs.length ? '<div class="empty" style="padding:14px">Το Google Calendar δεν είναι διαθέσιμο — άνοιξε το tab «Ημερολόγιο».</div>'
    : (td.length ? td.map(row).join('') : '<div class="empty" style="padding:14px">Κανένα ραντεβού σήμερα ✓</div>')
      + (tm.length ? `<div class="taskday">Αύριο</div>${tm.map(row).join('')}` : '');
  return `<h3 class="sectionhead" style="margin-top:0">Πρόγραμμα ημέρας <span class="chip ${td.length ? 'epik' : 'plain'}">${td.length} σήμερα</span>
      <button class="btn small" data-newev style="margin-left:auto">+ Συμβάν</button></h3>
    <div class="card" style="margin-bottom:20px">${body}</div>`;
}
function renderToday() {
  const { due, fresh, upcoming, stale } = todayItems();
  const sec = (title, chip, arr, kind, emptyTxt) =>
    `<h3 class="sectionhead">${title} <span class="chip ${chip}">${arr.length}</span></h3>
     <div class="card">${arr.length ? arr.map((l) => todayRow(l, kind)).join('') : `<div class="empty">${emptyTxt}</div>`}</div>`;
  const touches = S.clinics.filter((c) => c.nextTouch && c.nextTouch <= todayISO() && (c.status || 'active') !== 'ended')
    .sort((a, b) => String(a.nextTouch).localeCompare(String(b.nextTouch)));
  const touchBlock = touches.length ? `<h3 class="sectionhead" style="margin-top:0">Πελάτες — επόμενη επαφή <span class="chip epik">${touches.length}</span></h3>
    <div class="card" style="margin-bottom:20px">${touches.map((c) => `<div class="todayrow" data-clinic="${c.id}">
      <div class="who"><b data-tact2="openclinic">${esc(c.name)}</b><div class="sub">${clinicPhones(c).map((x) => telLink(x)).join(' ') || telLink(c.phone)}</div></div>
      <span class="due ${c.nextTouch < todayISO() ? 'over' : ''}">${new Date(c.nextTouch).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}</span>
      <div class="acts">
        <button class="btn small" data-tact2="t7">+1 εβδ.</button>
        <button class="btn small" data-tact2="t30">+30μ</button>
        <button class="btn small" data-tact2="tdone">✓ Έγινε</button>
      </div></div>`).join('')}</div>` : '';
  /* Επιβεβαιώσεις προσέλευσης από τα ιατρεία (client portal) — τελευταίες 7 μέρες */
  const cutoffP = Date.now() - 7 * 86400000;
  const fromPortal = S.act.filter((a) => String(a.by || '').startsWith('portal:') && new Date(a.at).getTime() > cutoffP).slice(0, 20);
  const portalBlock = fromPortal.length ? `<h3 class="sectionhead" style="margin-top:0">Από τα ιατρεία <span class="chip plain">${fromPortal.length}</span></h3>
    <div class="card" style="margin-bottom:20px">${fromPortal.map((a) => { const l = leadById(a.leadId); const c = l && clinicById(l.clinicId); const ok = /✓/.test(a.body || ''); return `<div class="todayrow">
      <div class="who"><b data-lead="${esc(a.leadId)}">${esc(l ? l.name : a.leadId)}</b><div class="sub">${esc(c ? c.name : '')}</div></div>
      <span class="chip ${ok ? 'show' : 'lost'}">${ok ? 'Ήρθε ✓' : 'Δεν ήρθε'}</span>
      <span class="due">${new Date(a.at).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })} ${new Date(a.at).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}</span>
      ${!ok && l && !['won', 'lost'].includes(l.status) ? '<div class="acts"><button class="btn small" data-tact4="open">Άνοιγμα lead</button></div>' : ''}</div>`; }).join('')}</div>` : '';
  const subs = isCaller() ? [] : subsDue();
  const subBlock = subs.length ? `<h3 class="sectionhead" style="margin-top:0">Ετήσιες συνδρομές — ανανέωση <span class="chip epik">${subs.length}</span></h3>
    <div class="card" style="margin-bottom:20px">${subs.map((s) => `<div class="todayrow" data-sub="${s.id}">
      <div class="who"><b data-tact3="opensubs">${esc(subName(s))}</b><div class="sub">${esc(s.description || '')}${+s.net ? ' · ' + eur(+s.net) + ' + ΦΠΑ' : ''}</div></div>
      <span class="due ${subDays(s) < 0 ? 'over' : ''}">${subWhen(s)}</span>
      <div class="acts"><button class="btn small" data-tact3="renew">✓ Ανανεώθηκε</button></div></div>`).join('')}</div>` : '';
  const tdue = undoneTasksDue();
  const tnext = S.tasks.filter((t) => !t.done && t.date > todayISO()).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const taskBlock = `<h3 class="sectionhead">Tasks <span class="chip ${tdue.length ? 'epik' : 'plain'}">${tdue.length} για σήμερα</span>${tnext.length ? ` <span class="chip plain">${tnext.length} επόμενα</span>` : ''}</h3>
    <div class="taskcols">${(() => {
      /* Στην αρχική φαίνονται μόνο τα άτομα που έχουν ενεργά tasks (σήμερα ή επόμενα) — χωρίς άδειες στήλες. */
      const cols = taskOwners().map((o) => ({ o, mine: tdue.filter((t) => t.owner === o).sort((a, b) => String(a.date).localeCompare(String(b.date))), later: tnext.filter((t) => t.owner === o) })).filter((x) => x.mine.length || x.later.length);
      if (!cols.length) return '<div class="taskcol"><div class="card"><div class="empty" style="padding:14px">Κανένα ενεργό task ✓</div></div></div>';
      return cols.map(({ o, mine, later }) => `<div class="taskcol"><h3>${esc(o)}</h3><div class="card">`
        + (mine.length ? mine.map(taskRow).join('') : '<div class="empty" style="padding:14px">Τίποτα για σήμερα ✓</div>')
        + (later.length ? `<div class="taskday">Επόμενα</div>${later.map(taskRow).join('')}` : '')
        + '</div></div>').join('');
    })()}</div>`;
  const ti = todayItems();
  /* Τα tasks δεν εμφανίζονται στη «Σήμερα» (οδηγία 30/10/2026) — υπάρχει η δική τους καρτέλα. */
  void taskBlock;
  $('todayBody').innerHTML = todayQueue(ti) + touchBlock + subBlock + scheduleBlock()
    + (portalBlock ? `<details class="tmore"><summary>Από τα ιατρεία · τελευταίες 7 μέρες <span class="chip plain">${fromPortal.length}</span></summary>${portalBlock.replace(/<h3[\s\S]*?<\/h3>/, '')}</details>` : '');
}
/* «Σήμερα» ως ουρά εργασίας: σύνοψη → φίλτρο κλινικής → ενότητες με σειρά προτεραιότητας.
   Κάθε lead εμφανίζεται μία φορά, στην πιο επείγουσα ενότητα. */
let todayClinic = '';
try { todayClinic = localStorage.getItem('astra-today-clinic') || ''; } catch { /* ok */ }
function todayQueue(ti) {
  const seen = new Set();
  const take = (arr) => arr.filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)));
  /* Ραντεβού μεθαύριο: δική τους ενότητα (με τα κουμπιά SMS υπενθύμισης μέσα στη γραμμή) */
  const in2 = take(workLeads().filter((l) => l.status === 'rv' && l.nextAction === addDays(2)).sort((a, b) => (hhmm(a.apptTime) || '99').localeCompare(hhmm(b.apptTime) || '99')));
  const remind = take(ti.remind), confirm = take(ti.confirm);
  const call = take([...ti.due, ...ti.fresh]);
  const open = take(ti.inProgress), stale = take(ti.stale), up = take(ti.upcoming);
  const rvToday = workLeads().filter((l) => l.status === 'rv' && l.nextAction === todayISO());
  /* μπάρα κλινικών με πλήθος «για δουλειά» (SMS + επιβεβαιώσεις + κλήσεις) */
  const work = [...remind, ...confirm, ...call];
  if (todayClinic && !S.clinics.some((c) => c.id === todayClinic)) todayClinic = '';
  const byC = (arr) => (todayClinic ? arr.filter((l) => l.clinicId === todayClinic) : arr);
  const cnt = (cid) => work.filter((l) => l.clinicId === cid).length;
  const clinics = S.clinics.filter(teamClinic).map((c) => ({ c, n: cnt(c.id) })).filter((x) => x.n || x.c.id === todayClinic).sort((a, b) => b.n - a.n);
  const bar = `<div class="tclinbar"><button class="btn small${todayClinic ? '' : ' primary'}" data-tclin="">Όλες · ${work.length}</button>${clinics.map(({ c, n }) => `<button class="btn small${todayClinic === c.id ? ' primary' : ''}" data-tclin="${c.id}">${esc(c.name)} · ${n}</button>`).join('')}</div>`;
  const tile = (n, lb, d, cls, target) => `<button class="tile tsum${n ? '' : ' zero'}" data-tjump="${target}"><div class="lb">${lb}</div><div class="v ${n ? cls : ''}">${n}</div><div class="d">${d}</div></button>`;
  const R = byC(remind), C = byC(confirm), K = byC(call), M2 = byC(in2), O = byC(open), ST = byC(stale), U = byC(up);
  const sum = `<div class="tiles tsums">
    ${tile(K.length, 'Τηλέφωνα σήμερα', K.filter((l) => l.nextAction && l.nextAction < todayISO()).length ? `${K.filter((l) => l.nextAction && l.nextAction < todayISO()).length} έχουν καθυστερήσει` : 'όλα στην ώρα τους', 'neg', 'tq-call')}
    ${tile(R.length, 'SMS υπενθύμισης', 'να σταλούν τώρα', 'neg', 'tq-remind')}
    ${(() => { const n = byC(ti.confirm).length; return tile(n, 'Επιβεβαιώσεις', 'ραντεβού σήμερα / αύριο χωρίς επιβεβαίωση', '', C.length ? 'tq-confirm' : 'tq-remind'); })()}
    ${tile(byC(rvToday).length, 'Ραντεβού σήμερα', byC(rvToday).filter((l) => l.confirmedAt).length + ' επιβεβαιωμένα', '', 'tq-confirm')}
    ${(() => { const all2 = byC(workLeads().filter((l) => l.status === 'rv' && l.nextAction === addDays(2))); return tile(all2.length, 'Ραντεβού μεθαύριο', all2.filter((l) => l.confirmedAt).length + ' επιβεβαιωμένα', '', 'tq-in2'); })()}
  </div>`;
  const sec = (id, title, hint, arr, kind, render) => arr.length ? `<div class="tsec" id="${id}"><h3 class="sectionhead">${title} <span class="chip plain">${arr.length}</span>${hint ? `<span class="tmeta" style="font-weight:400">${hint}</span>` : ''}</h3>
    <div class="card">${arr.map(render || ((l) => todayRow(l, kind))).join('')}</div></div>` : '';
  const fold = (id, title, arr, kind, render, max = 40) => arr.length ? `<details class="tmore" id="${id}"><summary>${title} <span class="chip plain">${arr.length}</span></summary>
    <div class="card">${arr.slice(0, max).map(render || ((l) => todayRow(l, kind))).join('')}</div></details>` : '';
  const staleRow = (l) => { const n = lastNote(l); return `<div class="todayrow q" data-id="${l.id}">
      <div class="who"><b data-act="open">${esc(l.name)}</b><div class="sub">${esc((clinicById(l.clinicId) || {}).name || '')}</div>${n ? `<div class="todaynote">📝 ${esc(n.text.slice(0, 140))}</div>` : ''}</div>
      <div class="meta"><div><span class="chip ${l.status}">${STATUS[l.status]}</span></div><span class="mono" style="font-size:12.5px">${telLink(l.phone)}</span></div>
      <div class="acts"><button class="btn small" data-act="p3">Ξαναπάρε σε 3 μέρες</button><button class="btn small danger" data-act="marklost">Κλείσε ως χαμένο</button></div></div>`; };
  const nothing = !R.length && !C.length && !K.length ? '<div class="card" style="margin-bottom:18px"><div class="empty">Τίποτα επείγον για σήμερα ✓</div></div>' : '';
  return sum + bar + nothing
    + sec('tq-remind', 'Στείλε SMS υπενθύμισης', 'ραντεβού σε 3 μέρες / αύριο / σε 1 ώρα', R, 'remind')
    + sec('tq-in2', 'Ραντεβού μεθαύριο', new Date(addDays(2) + 'T12:00:00').toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · υπενθύμιση / επιβεβαίωση', M2, 'up')
    + sec('tq-confirm', 'Επιβεβαίωσε ραντεβού', 'κάλεσε και πάτα «✓ Επιβεβαιώθηκε»', C, 'confirm')
    + sec('tq-call', 'Κάλεσε σήμερα', 'πρώτα όσα έχουν καθυστερήσει', K, 'due', (l) => todayRow(l, l.nextAction ? 'due' : 'fresh'))
    + `<div class="tfolds">`
    + fold('tq-open', 'Σε εξέλιξη · με ενέργεια αργότερα ή χωρίς ημερομηνία', O, 'open')
    + fold('tq-stale', 'Ξεχασμένα · 21+ μέρες χωρίς επαφή', ST, 'stale', staleRow)
    + fold('tq-up', 'Επόμενα ραντεβού', U, 'up')
    + `</div>`;
}
/* Κλήσεις ημέρας ομαδοποιημένες ανά κλινική — κλειστές κάρτες με σύνοψη, ανοίγουν με κλικ. */
let openCallGroups = new Set();
try { openCallGroups = new Set(JSON.parse(localStorage.getItem('astra-today-open') || '[]')); } catch { /* ok */ }
function clinicCallsBlock(due, fresh, upcoming, stale, confirm = [], inProgress = [], remind = []) {
  const groups = new Map();
  const add = (l, kind) => {
    const k = l.clinicId || '_none';
    if (!groups.has(k)) groups.set(k, { due: [], fresh: [], up: [], stale: [], confirm: [], open: [], remind: [] });
    groups.get(k)[kind].push(l);
  };
  remind.forEach((l) => add(l, 'remind'));
  confirm.forEach((l) => add(l, 'confirm'));
  inProgress.forEach((l) => add(l, 'open'));
  due.forEach((l) => add(l, 'due'));
  fresh.forEach((l) => add(l, 'fresh'));
  upcoming.forEach((l) => add(l, 'up'));
  stale.forEach((l) => add(l, 'stale'));
  if (!groups.size) return `<h3 class="sectionhead">Κλήσεις ανά κλινική</h3><div class="card"><div class="empty">Κανένα ανοιχτό lead. 🎉</div></div>`;
  const rows = [...groups.entries()].map(([cid, g]) => {
    const calls = g.due.length + g.fresh.length + g.stale.length + g.confirm.length + g.open.length;
    return { cid, g, calls, c: clinicById(cid) };
  }).sort((a, b) => b.calls - a.calls || b.g.up.length - a.g.up.length);
  const totalCalls = rows.reduce((s, r) => s + r.calls, 0);
  const staleRow = (l) => { const n = lastNote(l); return `<div class="todayrow" data-id="${l.id}">
      <div class="who"><b data-act="open">${esc(l.name)}</b><div class="sub">${telLink(l.phone)}</div>${n ? `<div class="todaynote">📝 ${esc(n.text.slice(0, 140))}</div>` : ''}</div>
      <span class="chip ${l.status}">${STATUS[l.status]}</span>
      <div class="acts">
        <button class="btn small" data-act="p3">Ξαναπάρε σε 3 μέρες</button>
        <button class="btn small danger" data-act="marklost">Κλείσε ως χαμένο</button>
      </div></div>`; };
  const sub = (title, chip, arr, render) => arr.length
    ? `<div class="taskday" style="display:flex;gap:6px;align-items:center">${title} <span class="chip ${chip}" style="font-size:10px">${arr.length}</span></div>${arr.map(render).join('')}` : '';
  return `<h3 class="sectionhead">Κλήσεις ανά κλινική <span class="chip ${totalCalls ? 'epik' : 'plain'}">${totalCalls} τηλέφωνα</span></h3>
    <div class="callgroups">${rows.map(({ cid, g, calls, c }) => {
      const open = openCallGroups.has(cid);
      const parts = [];
      if (g.remind.length) parts.push(`<span class="chip lost">${g.remind.length} υπενθυμίσεις SMS</span>`);
      if (g.due.length) parts.push(`<span class="chip lost">${g.due.length} για σήμερα</span>`);
      if (g.fresh.length) parts.push(`<span class="chip epik">${g.fresh.length} νέα</span>`);
      if (g.stale.length) parts.push(`<span class="chip plain">${g.stale.length} ξεχασμένα</span>`);
      if (g.open.length) parts.push(`<span class="chip plain">${g.open.length} σε εξέλιξη</span>`);
      /* Ραντεβού (επερχόμενα + σήμερα): πόσα περιμένουν τηλεφωνική επιβεβαίωση και πόσα είναι επιβεβαιωμένα */
      const appts = [...new Map([...g.confirm, ...g.up].map((l) => [l.id, l])).values()];
      const unconf = appts.filter((l) => !l.confirmedAt).length, conf = appts.length - unconf;
      if (unconf) parts.push(`<span class="chip epik">${unconf} ραντεβού προς επιβεβαίωση</span>`);
      if (conf) parts.push(`<span class="chip show">${conf} ραντεβού επιβεβαιωμέν${conf === 1 ? "ο" : "α"}</span>`);
      return `<div class="card callgroup${open ? ' open' : ''}">
        <button class="cghead" data-cgrp="${cid}" aria-expanded="${open}">
          <span class="cgchev">${open ? '▾' : '▸'}</span>
          <b>${esc(c ? c.name : 'Χωρίς κλινική')}</b>
          <span class="cgcount">${calls} τηλέφωνα</span>
          <span class="cgchips">${parts.join('')}</span>
        </button>
        ${open ? `<div class="cgbody">
          ${sub('Υπενθυμίσεις ραντεβού — στείλε SMS τώρα', 'lost', g.remind, (l) => todayRow(l, 'remind'))}
          ${sub('Προς επιβεβαίωση · ραντεβού σήμερα/αύριο — κάλεσε τον ασθενή', 'epik', g.confirm, (l) => todayRow(l, 'confirm'))}
          ${sub('Για σήμερα', 'lost', g.due, (l) => todayRow(l, 'due'))}
          ${sub('Νέα χωρίς επικοινωνία (48ω+)', 'epik', g.fresh, (l) => todayRow(l, 'fresh'))}
          ${sub('Ξεχασμένα · 21+ μέρες', 'plain', g.stale, staleRow)}
          ${sub('Σε εξέλιξη · μιλήσαμε, περιμένουμε ή χωρίς επόμενη ενέργεια', 'plain', g.open, (l) => todayRow(l, 'open'))}
          ${sub('Επερχόμενα ραντεβού', 'rv', g.up.slice(0, 15), (l) => todayRow(l, 'up'))}
        </div>` : ''}
      </div>`;
    }).join('')}</div>`;
}
$('btnTodayRefresh').onclick = refresh;
$('todayBody').addEventListener('click', async (e) => {
  if (e.target.closest('[data-fstep],[data-fsent],[data-fcopy],[data-fcall],[data-freply],[data-fnoans],[data-flost]')) { await followClick(e); return; }
  if (e.target.closest('[data-asent],[data-acopy]')) { const row = e.target.closest('[data-id]'); const l = row && leadById(row.dataset.id); if (l) await apptClick(e, l); return; }
  const tc = e.target.closest('[data-tclin]');
  if (tc) { todayClinic = tc.dataset.tclin; try { localStorage.setItem('astra-today-clinic', todayClinic); } catch { /* ok */ } renderToday(); return; }
  const tj = e.target.closest('[data-tjump]');
  if (tj) { const el = document.getElementById(tj.dataset.tjump); if (el) { if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
  const tg = e.target.closest('[data-cgrp]');
  if (tg) {
    const k = tg.dataset.cgrp;
    if (openCallGroups.has(k)) openCallGroups.delete(k); else openCallGroups.add(k);
    try { localStorage.setItem('astra-today-open', JSON.stringify([...openCallGroups])); } catch { /* ok */ }
    renderToday();
    return;
  }
  const gev = e.target.closest('[data-gev]');
  if (gev) { openGev(gev.dataset.gev); return; }
  if (e.target.closest('[data-newev]')) { openEventModal(null, todayISO()); return; }
  const t4 = e.target.closest('[data-tact4], [data-lead]');
  if (t4) { const row = t4.closest('.todayrow'); const id = (row && row.querySelector('[data-lead]') || {}).dataset?.lead; if (id && leadById(id)) openLeadModal(id); return; }
  const t3 = e.target.closest('[data-tact3]');
  if (t3) {
    if (t3.dataset.tact3 === 'opensubs') { showTab('finance'); $('subTable').scrollIntoView({ block: 'center' }); return; }
    t3.disabled = true;
    await renewSub(t3.closest('[data-sub]').dataset.sub);
    return;
  }
  const t2 = e.target.closest('[data-tact2]');
  if (t2) {
    const row = t2.closest('[data-clinic]'); const cid = row && row.dataset.clinic;
    const c = clinicById(cid); if (!c) return;
    const act2 = t2.dataset.tact2;
    if (act2 === 'openclinic') { showClinic(cid, 'crm'); return; }
    const v = act2 === 't7' ? addDays(7) : act2 === 't30' ? addDays(30) : null;
    try {
      await data.update('clinics', cid, { nextTouch: v });
      await addClientLog(cid, 'note', v ? 'Επόμενη επαφή μετατέθηκε για ' + v : 'Η επαφή ολοκληρώθηκε');
      await refresh();
    } catch (err) { toast('Αποτυχία: ' + err.message); }
    return;
  }
  if (e.target.closest('[data-tact]')) { handleTaskAction(e); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const row = b.closest('.todayrow'); if (!row) return;
  const id = row.dataset.id; const act = b.dataset.act;
  if (act === 'open') { openLeadModal(id); return; }
  if (act === 'noans') {
    /* Δεν απάντησε: μετρά τις προσπάθειες, ξανά αύριο. Κλεισμένα ραντεβού κρατούν το στάδιό τους. */
    const l = leadById(id);
    const tries = S.act.filter((a) => a.leadId === id && a.type === 'status' && String(a.body).startsWith('Δεν απάντησε')).length + 1;
    const keep = l && ['rv', 'show'].includes(l.status);
    if (l) await logCall(l, { kind: 'call', attempt: tries, channel: 'phone', outcome: 'no_answer' });
    await updateLead(id, { ...(keep ? {} : { status: 'noans' }), nextAction: addDays(1) }, 'status', `Δεν απάντησε (${tries}η προσπάθεια) → ξανά αύριο`);
    toast(`Δεν απάντησε (${tries}η) — ξανά αύριο.`);
  }
  if (act === 'called') { const lc = leadById(id); if (lc) await logCall(lc, { kind: 'call', attempt: S.calls.filter((x) => x.leadId === id && x.kind === 'call').length + 1, channel: 'phone', outcome: 'answered' }); await updateLead(id, { status: 'epik', nextAction: addDays(3) }, 'status', 'Κλήθηκε → Επικοινωνία, επανέλεγχος σε 3 μέρες'); toast('ΟΚ — επανέλεγχος σε 3 μέρες.'); }
  if (act === 'think') { // μιλήσαμε, θέλει να το σκεφτεί: καταγραφή απαντημένης κλήσης (αν δεν υπάρχει ήδη πρόσφατη) + επανάκληση σε 2 μέρες
    const lt = leadById(id);
    if (lt && !S.calls.some((x) => x.leadId === id && x.kind === 'call' && x.outcome === 'answered' && Date.now() - new Date(x.at).getTime() < 60 * 60000)) await logCall(lt, { kind: 'call', attempt: S.calls.filter((x) => x.leadId === id && x.kind === 'call').length + 1, channel: 'phone', outcome: 'answered' });
    await updateLead(id, { ...statusPatch('think', lt), nextAction: addDays(2), followDue: null }, 'status', 'Στάδιο → Θα το σκεφτεί · επανάκληση σε 2 μέρες');
    toast('Θα το σκεφτεί — στείλ\' του το μήνυμα, επανάκληση σε 2 μέρες.');
  }
  if (act === 'confirm') { await updateLead(id, { confirmedAt: new Date().toISOString() }, 'status', 'Το ραντεβού επιβεβαιώθηκε τηλεφωνικά ✓'); toast('Επιβεβαιώθηκε ✓'); }
  if (act === 'p1') { await updateLead(id, { nextAction: addDays(1), confirmedAt: null }, 'next', 'Μετάθεση για αύριο'); }
  if (act === 'p3') { await updateLead(id, { nextAction: addDays(3), confirmedAt: null }, 'next', 'Μετάθεση +3 μέρες'); }
  if (act === 'p7') { await updateLead(id, { nextAction: addDays(7), confirmedAt: null }, 'next', 'Μετάθεση +7 μέρες'); }
  if (act === 'done') { await updateLead(id, { nextAction: null }, 'next', 'Η ενέργεια ολοκληρώθηκε'); }
  if (act === 'marklost') { await updateLead(id, { status: 'lost', lostReason: 'Αδράνεια', nextAction: null }, 'status', 'Έκλεισε ως χαμένο (αδράνεια 21+ ημερών)'); }
});

/* ============ LEAD MODAL ============ */
let modalLeadId = null;
function openLeadModal(id) {
  const l = leadById(id); if (!l) return;
  modalLeadId = id;
  $('lmName').textContent = l.name;
  const c = clinicById(l.clinicId);
  const d = l.createdTime ? new Date(l.createdTime) : null;
  $('lmMeta').innerHTML = [
    c ? esc(c.name) : null,
    l.phone ? `<span class="mono">${telLink(l.phone)}</span> <button class="copybtn" data-copy="${esc(l.phone)}" title="Αντιγραφή">${COPY_ICON}</button>` : null,
    l.email ? esc(l.email) : null,
    l.campaign ? 'Καμπάνια: ' + esc(l.campaign) : null,
    d && !isNaN(d) ? 'Ήρθε ' + d.toLocaleDateString('el-GR', { day: 'numeric', month: 'long' }) : null,
  ].filter(Boolean).join(' · ');
  const info = clinicInfoHTML(l, c); $('lmInfo').hidden = !info; $('lmInfo').innerHTML = info;
  const sc = c && c.script;
  $('lmScript').hidden = !sc;
  if (sc) $('lmScript').innerHTML = '<b>Σενάριο κλήσης</b>' + esc(sc);
  renderAvail(c);
  renderUps(l);
  const tpls = c && Array.isArray(c.templates) ? c.templates : [];
  $('lmTemplates').hidden = !tpls.length;
  $('lmTemplates').innerHTML = tpls.map((t, i) => `<button class="btn small" data-tpl="${i}" title="Αντιγραφή μηνύματος">${esc(t.t)}</button>`).join('');
  $('lmTemplates').dataset.clinic = c ? c.id : '';
  $('lmFollow').innerHTML = followStrip(l); $('lmFollow').hidden = !inFollow(l);
  $('lm_status').innerHTML = statusOptions(l);
  $('lm_next').value = l.nextAction || '';
  $('lm_time').value = hhmm(l.apptTime);
  $('lm_amount').value = l.amount || '';
  const fos = feeOpts(c); $('lm_feeWrap').hidden = !fos.length;
  if (fos.length) { const cur = leadFeeOpt(l, c); $('lm_feeopt').innerHTML = fos.map((o) => `<option value="${esc(o.key)}"${cur && cur.key === o.key ? ' selected' : ''}>${esc(o.label)} · αμοιβή ${eur(o.fee)}</option>`).join(''); }
  $('lm_notes').value = l.notes || '';
  setLostReason(l);
  setConfirmBtn(l);
  setNoansBtn(l);
  renderApptStrip(l);
  renderTimeline(l);
  const qph = intlPhone(l.phone);
  $('lmQuick').innerHTML = l.phone ? `<a class="lcbtn call" href="tel:${esc(telHref(l.phone))}" data-tel="1">${PHONE_ICON} Κλήση</a><a class="lcbtn" href="sms:+${qph}">SMS</a><a class="lcbtn" href="viber://chat?number=%2B${qph}">Viber</a>` : '';
  $('leadModal').hidden = false;
  $('leadModal').querySelector('.modal').scrollTop = 0;
}
/* Τηλεφωνική επιβεβαίωση ραντεβού (confirmedAt) — κουμπί στο modal, με αναίρεση */
/* «Δεν απάντησε» στην καρτέλα (μόνο στο στάδιο Επικοινωνία): το τηλεφώνημα πάει αύριο· στην 3η συνεχόμενη φορά → Χαμένο (NOANS_LOST). */
const NOANS_PRE = '☎ Δεν απάντησε ('; // ακολουθεί το στάδιο: «(Επικοινωνία · 2η φορά)»
const CALL_BTN_STAGES = ['epik', 'noshow', 'cancel']; // Επικοινωνία · No show · ξανακαλούμε · Ακύρωση · ξανακαλούμε
function noansTries(id) { // πόσες συνεχόμενες φορές έχει πατηθεί, μετρώντας από την πιο πρόσφατη κίνηση σταδίου προς τα πίσω
  const acts = S.act.filter((a) => a.leadId === id && a.type === 'status').sort((a, b) => String(b.at).localeCompare(String(a.at)));
  let n = 0; for (const a of acts) { if (String(a.body || '').startsWith(NOANS_PRE)) n++; else break; }
  return n;
}
function setNoansBtn(l) {
  $('lm_noansWrap').hidden = !CALL_BTN_STAGES.includes(l.status);
  const n = noansTries(l.id);
  $('lm_noans').textContent = n >= 2 ? '☎ Δεν απάντησε (3η φορά) → Χαμένο' : `☎ Δεν απάντησε (${n + 1}η φορά) → αύριο`;
  $('lm_noans').classList.toggle('danger', n >= 2);
}
async function leadNoAnswer(id) { // επιστρέφει τον αριθμό της προσπάθειας (3 = έγινε Χαμένο) · 0 = δεν έγινε τίποτα
  const l = leadById(id); if (!l || !CALL_BTN_STAGES.includes(l.status)) return 0;
  const tries = noansTries(id) + 1, stg = STATUS[l.status] || 'Επικοινωνία';
  await logCall(l, { kind: 'call', attempt: tries, channel: 'phone', outcome: 'no_answer' });
  if (tries >= 3) {
    await updateLead(id, { status: 'lost', lostReason: NOANS_LOST, nextAction: null, followDue: null }, 'status', `${NOANS_PRE}${stg} · 3η φορά) → Χαμένο · ${NOANS_LOST.toLowerCase()}`);
    toast('3 φορές δεν απάντησε → Χαμένο (' + NOANS_LOST + ').');
  } else {
    await updateLead(id, { nextAction: addDays(1) }, 'status', `${NOANS_PRE}${stg} · ${tries}η φορά) → ξανά αύριο`);
    toast('Δεν απάντησε (' + tries + 'η φορά) — το τηλεφώνημα πήγε για αύριο.');
  }
  return tries;
}
/* «Θέλει να το σκεφτεί»: το τηλεφώνημα πάει σε 3 μέρες από σήμερα· το στάδιο δεν αλλάζει. */
async function leadThink(id) {
  const l = leadById(id); if (!l || !CALL_BTN_STAGES.includes(l.status)) return false;
  await updateLead(id, { nextAction: addDays(3) }, 'status', '💭 Θέλει να το σκεφτεί → ξανά σε 3 μέρες');
  toast('Θέλει να το σκεφτεί — το τηλεφώνημα πήγε σε 3 μέρες.');
  return true;
}
const lmAfterCall = (id) => { const l2 = leadById(id); if (l2 && modalLeadId === id) { $('lm_next').value = l2.nextAction || ''; setNoansBtn(l2); renderTimeline(l2); } };
$('lm_noans').onclick = async () => {
  if (!modalLeadId) return;
  const id = modalLeadId;
  $('lm_noans').disabled = true;
  try { const tries = await leadNoAnswer(id); if (tries >= 3) closeLeadModal(); else if (tries) lmAfterCall(id); } catch (err) { toast('Αποτυχία: ' + err.message); }
  $('lm_noans').disabled = false;
};
$('lm_think').onclick = async () => {
  if (!modalLeadId) return;
  const id = modalLeadId;
  $('lm_think').disabled = true;
  try { if (await leadThink(id)) lmAfterCall(id); } catch (err) { toast('Αποτυχία: ' + err.message); }
  $('lm_think').disabled = false;
};
function setConfirmBtn(l) {
  const b = $('lm_confirm');
  const on = !!l.confirmedAt;
  b.textContent = on ? 'Επιβεβαιωμένο ✓ ' + new Date(l.confirmedAt).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) + ' · αναίρεση' : '✓ Επιβεβαιώθηκε τηλεφωνικά';
  b.classList.toggle('primary', !on);
  b.closest('.f').hidden = !(l.status === 'rv' && l.nextAction) && !on;
}
$('lm_confirm').onclick = async () => {
  if (!modalLeadId) return;
  const l = leadById(modalLeadId); if (!l) return;
  const on = !l.confirmedAt;
  await updateLead(modalLeadId, { confirmedAt: on ? new Date().toISOString() : null }, 'status', on ? 'Το ραντεβού επιβεβαιώθηκε τηλεφωνικά ✓' : 'Αφαιρέθηκε η επιβεβαίωση ραντεβού');
  const l2 = leadById(modalLeadId); if (l2) { setConfirmBtn(l2); renderTimeline(l2); }
};
function renderTimeline(l) {
  const items = S.act.filter((a) => a.leadId === l.id)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const TYPES = { create: 'ΝΕΟ', import: 'IMPORT', status: 'ΣΤΑΔΙΟ', note: 'ΣΧΟΛΙΟ', amount: 'ΠΩΛΗΣΗ', next: 'ΕΝΕΡΓΕΙΑ' };
  let html = items.map((a) => `<div class="tlrow">
      <span class="at">${new Date(a.at).toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit' })} ${new Date(a.at).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}</span>
      <span class="ty">${TYPES[a.type] || 'ℹ'}</span>
      <span>${esc(a.body)}${a.by ? ` <span style="color:var(--soft)">— ${esc(a.by.split('@')[0])}</span>` : ''}</span>
    </div>`).join('');
  if (l.sheetNotes) html += `<div class="tlrow"><span class="at">sheet</span><span class="ty">ΣΗΜ.</span><span>${esc(l.sheetNotes)}</span></div>`;
  $('lmTimeline').innerHTML = html || '<div class="tlrow"><span style="color:var(--soft)">Καμία καταγραφή ακόμα.</span></div>';
}
$('lmTemplates').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tpl]'); if (!b || !modalLeadId) return;
  const l = leadById(modalLeadId); const c = l && clinicById(l.clinicId);
  const t = c && c.templates && c.templates[+b.dataset.tpl]; if (!t) return;
  const first = greetName(l);
  const text = t.b.replaceAll('{όνομα}', first).replaceAll('{name}', first).replace(/ +([,!.])/g, '$1');
  try { navigator.clipboard.writeText(text).then(() => toast('Αντιγράφηκε το μήνυμα «' + t.t + '».')).catch(() => toast(text)); } catch { toast(text); }
});
function renderApptStrip(l) { const h = apptStrip(l); $('lmAppt').innerHTML = h; $('lmAppt').hidden = !h; }
$('lmAppt').addEventListener('click', async (e) => { const l = modalLeadId && leadById(modalLeadId); if (l) await apptClick(e, l); });
$('lmAppt').addEventListener('change', async (e) => { // σημείο ραντεβού (κλινικές με δύο διευθύνσεις)
  const sl = e.target.closest('[data-aplace]'); if (!sl || !modalLeadId) return;
  const id = modalLeadId;
  try { await updateLead(id, { apptPlace: sl.value || null }); } catch (err) { toast('Αποτυχία: ' + err.message); return; }
  const l2 = leadById(id); if (l2 && modalLeadId === id) renderApptStrip(l2);
});
$('lmFollow').addEventListener('click', async (e) => { if (await followClick(e)) { const l = leadById(modalLeadId); if (l) { $('lmFollow').innerHTML = followStrip(l); $('lmFollow').hidden = !inFollow(l); renderTimeline(l); } } });
function closeLeadModal() { $('leadModal').hidden = true; modalLeadId = null; }
$('lmClose').onclick = closeLeadModal;
$('leadModal').addEventListener('click', (e) => { if (e.target === $('leadModal')) closeLeadModal(); });
/* Κινητό: η καρτέλα είναι bottom sheet — σύρσιμο της κεφαλίδας προς τα κάτω την κλείνει (όπως στις native εφαρμογές). */
(() => {
  const m = $('leadModal').querySelector('.modal'), h = m.querySelector('.mhead');
  let y0 = null, dy = 0, t0 = 0;
  h.addEventListener('pointerdown', (e) => { if (!isMob() || e.target.closest('button,a')) return; y0 = e.clientY; dy = 0; t0 = e.timeStamp; try { h.setPointerCapture(e.pointerId); } catch { /* ok */ } m.style.transition = 'none'; });
  h.addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); m.style.transform = `translateY(${dy}px)`; });
  const end = (e) => {
    if (y0 == null) return;
    const v = dy / Math.max(1, e.timeStamp - t0); y0 = null;
    m.style.transition = 'transform .22s cubic-bezier(.2, .7, .2, 1)';
    if (dy > 110 || (dy > 30 && v > 0.5)) { m.style.transform = 'translateY(100%)'; setTimeout(() => { closeLeadModal(); m.style.transform = ''; m.style.transition = ''; }, 200); }
    else { m.style.transform = ''; setTimeout(() => { m.style.transition = ''; }, 230); }
  };
  h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
})();
$('lm_status').addEventListener('change', async () => {
  if (!modalLeadId) return;
  const v = $('lm_status').value;
  await setUiStatus(modalLeadId, v);
  const l = leadById(modalLeadId); if (l) { renderTimeline(l); setLostReason(l); setNoansBtn(l); }
  if (v === 'lost') toast('Διάλεξε λόγο απώλειας — μετρά στα Στατιστικά κλήσεων.');
  if (XSTAT[v]) toast('Δεν θα ξανακληθεί — βγήκε από κλήσεις και υπενθυμίσεις.');
  if (v === 'cancel' || v === 'noshow') toast('Μπήκε στις κλήσεις σήμερα για νέο ραντεβού.');
  if (v === 'think') toast('Επανάκληση σε 2 μέρες — στείλε και το μήνυμα από το «Σήμερα».');
});
/* Λόγος απώλειας (leads.lost_reason) — εμφανίζεται μόνο όταν το lead είναι «Χαμένο». */
const NO_SALE = 'Ήρθε χωρίς αγορά'; // ήρθε στο ιατρείο αλλά δεν αγόρασε: Χαμένο με attendedAt → μετρά στους «ήρθαν», αμοιβή 0 (χρεώνουμε μόνο ραντεβού που έγινε ΚΑΙ πληρώθηκε)
const NOANS_LOST = 'Δεν απαντάει το τηλέφωνο';
const LOST_REASONS = [CANCEL_END, NOSHOW_END, NOANS_LOST, 'Ακριβό', 'Μακριά', 'Δεν θυμάται τη φόρμα', 'Λάθος νούμερο', 'Δεν απάντησε ποτέ', 'Το σκέφτεται / αργότερα', 'Πήγε αλλού', NO_SALE, 'Αδράνεια', 'Άλλο'];
function setLostReason(l) {
  $('lm_lostWrap').hidden = l.status !== 'lost' || !!XSTAT[uiStatus(l)];
  $('lm_lost').innerHTML = '<option value="">— διάλεξε —</option>' + LOST_REASONS.map((r) => `<option${l.lostReason === r ? ' selected' : ''}>${esc(r)}</option>`).join('');
}
$('lm_lost').addEventListener('change', async () => {
  if (!modalLeadId) return;
  const lr = $('lm_lost').value; const ll = leadById(modalLeadId);
  await updateLead(modalLeadId, { lostReason: lr, ...(lr === NO_SALE && !(ll && ll.attendedAt) ? { attendedAt: todayISO(), amount: 0 } : {}) }, 'status', 'Λόγος απώλειας: ' + (lr || '—') + (lr === NO_SALE ? ' · ήρθε στο ιατρείο, χωρίς χρέωση' : ''));
  const l = leadById(modalLeadId); if (l) renderTimeline(l);
});
$('lm_next').addEventListener('change', async () => {
  if (!modalLeadId) return;
  const v = $('lm_next').value || null;
  await updateLead(modalLeadId, v ? { nextAction: v, confirmedAt: null } : { nextAction: null, apptTime: null, confirmedAt: null }, 'next', v ? 'Επόμενη ενέργεια: ' + v : 'Καθαρίστηκε η επόμενη ενέργεια');
  const l = leadById(modalLeadId); if (l) { setConfirmBtn(l); renderTimeline(l); }
});
$('lm_time').addEventListener('change', async () => {
  if (!modalLeadId) return;
  const v = $('lm_time').value || null;
  await updateLead(modalLeadId, { apptTime: v }, 'next', v ? 'Ώρα ραντεβού: ' + v : 'Καθαρίστηκε η ώρα ραντεβού');
  const l = leadById(modalLeadId); if (l) renderTimeline(l);
});
$('lm_amount').addEventListener('change', async () => {
  if (!modalLeadId) return;
  const v = parseNum($('lm_amount').value);
  await updateLead(modalLeadId, { amount: v }, 'amount', 'Ποσό αγοράς: ' + eur(v));
  const l = leadById(modalLeadId); if (l) renderTimeline(l);
});
$('lm_feeopt').addEventListener('change', async () => {
  if (!modalLeadId) return;
  const l = leadById(modalLeadId); const o = l && feeOpts(clinicById(l.clinicId)).find((x) => x.key === $('lm_feeopt').value); if (!o) return;
  await updateLead(modalLeadId, { feeOption: o.key }, 'status', 'Πακέτο → ' + o.label);
  const l2 = leadById(modalLeadId); if (l2) renderTimeline(l2);
});
$('lm_notes').addEventListener('change', async () => {
  if (!modalLeadId) return;
  await updateLead(modalLeadId, { notes: $('lm_notes').value }, null);
});
$('lm_addComment').onclick = async () => {
  const t = $('lm_comment').value.trim();
  if (!t || !modalLeadId) return;
  $('lm_comment').value = '';
  await logAct(modalLeadId, 'note', t);
  await refresh();
  const l = leadById(modalLeadId); if (l) renderTimeline(l);
};
$('lm_comment').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('lm_addComment').click(); });
$('lm_gdpr').onclick = async () => {
  if (!modalLeadId) return;
  const b = $('lm_gdpr');
  if (b.textContent !== 'Σίγουρα; Στον κάδο για 30 μέρες') { b.textContent = 'Σίγουρα; Στον κάδο για 30 μέρες'; setTimeout(() => { b.textContent = 'Διαγραφή lead'; }, 3500); return; }
  b.disabled = true;
  const id = modalLeadId;
  try {
    /* Στον κάδο ΜΑΖΙ με ιστορικό και κλήσεις (ώστε η «Επαναφορά» να τα φέρει πίσω)· οριστικό σβήσιμο μετά από 30 μέρες (purgeTrash). */
    const row = leadById(id); const { id: _drop, ...body } = row || {};
    const acts = S.act.filter((x) => x.leadId === id); const calls = S.calls.filter((x) => x.leadId === id);
    await data.create('trash', { coll: 'leads', docId: id, body: { ...body, _activity: acts, _calls: calls }, by: userEmail(), deletedAt: new Date().toISOString() }, 'tr' + uid());
    for (const a of acts) await data.remove('activity', a.id);
    await blockLead(id, row);
    await data.remove('leads', id); // το call_log σβήνεται από τη βάση (cascade) — υπάρχει αντίγραφο στον κάδο
    $('leadModal').hidden = true; modalLeadId = null;
    await refresh();
    toast('Το lead μπήκε στον κάδο για 30 μέρες — Ρυθμίσεις → Κάδος → Επαναφορά.');
  } catch (e) { toast('Αποτυχία: ' + e.message); }
  b.disabled = false; b.textContent = 'Διαγραφή lead';
};

/* ============ CALENDAR ============ */
let calOffset = 0;
/* Προβολή μήνα / εβδομάδας (12/12/2026). Η εβδομάδα έχει δικό της offset από την τρέχουσα. */
let calView = localStorage.getItem('calView') === 'week' ? 'week' : 'month', calWeekOff = 0;
$('calPrev').onclick = () => { if (calView === 'week' && !isMob()) calWeekOff--; else calOffset--; renderCalendar(); };
$('calNext').onclick = () => { if (calView === 'week' && !isMob()) calWeekOff++; else calOffset++; renderCalendar(); };
$('calToday').onclick = () => { calOffset = 0; calWeekOff = 0; renderCalendar(); };
$('calViewSeg').onclick = (e) => { const b = e.target.closest('[data-calview]'); if (!b) return; calView = b.dataset.calview; localStorage.setItem('calView', calView); calWeekOff = 0; calOffset = 0; renderCalendar(); };

/* ---- Google Calendar σύνδεση ---- */
const gcalKey = () => SET().gcalApiKey || '';
const gcalClient = () => SET().gcalClientId || '';
/* Ημερολόγιο διαθεσιμότητας γιατρού ανά κλινική (clinics.gcal_id, δημόσιο Google Calendar): τα events του είναι οι ώρες
   που δίνει ο γιατρός για ραντεβού. Δέχεται ID ή ολόκληρο link/iframe embed. */
function gcalIdFrom(v) {
  v = String(v || '').trim(); const m = v.match(/[?&]src=([^&"'\s]+)/);
  return m ? decodeURIComponent(m[1]) : v.replace(/^<.*$/, '');
}
const gcalEmbedUrl = (id) => `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(id)}&ctz=Europe%2FAthens&mode=WEEK`;
const availCache = {};
async function availEvents(calId, mk) {
  const k = calId + '|' + mk;
  if (!availCache[k]) {
    availCache[k] = (async () => {
      try { return await gcal.listEvents({ apiKey: gcalKey(), clientId: gcalClient() }, calId, mk); }
      catch (e) { if (gcalKey() && gcalClient()) { try { return await gcal.listEvents({ apiKey: gcalKey() }, calId, mk); } catch { /* πέφτει κάτω */ } } throw e; }
    })().catch((e) => { delete availCache[k]; throw e; });
  }
  return availCache[k];
}
/* Κλινική με συνδεδεμένη διαθεσιμότητα (clinic-cal): τα πραγματικά ΚΕΝΑ της — ωράριο μείον πιασμένες ώρες. Δεν βλέπουμε τα ραντεβού της. */
const slotCache = {};
async function clinicSlots(cid, force) {
  const hit = slotCache[cid];
  if (!force && hit && Date.now() - hit.at < 60000) return hit.p;
  const p = callFunction('clinic-cal', { action: 'slots', clinicId: cid, days: 14 });
  slotCache[cid] = { at: Date.now(), p }; p.catch(() => { delete slotCache[cid]; });
  return p;
}
async function renderSlots(c) {
  const box = $('lmAvail'); box.hidden = false; const id = modalLeadId;
  const head = '<b>Ελεύθερες ώρες κλινικής</b> <span class="chip show" title="Συνδεδεμένο Google Calendar — βλέπουμε μόνο πιασμένες ώρες">ζωντανά</span>';
  box.innerHTML = head + '<span class="fhint">Φόρτωση…</span>';
  try {
    const r = await clinicSlots(c.id);
    if (modalLeadId !== id) return;
    const day = (d) => new Date(d + 'T12:00').toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' });
    const row = (x) => `<div class="avd"><span>${day(x.date)}</span><div>${x.times.map((t) => `<button class="btn small" data-avail="${x.date}|${t}">${t}</button>`).join('')}</div></div>`;
    const tzNote = r.tz && r.tz !== 'Europe/Athens' ? ` <span class="chip plain" title="Όλες οι ώρες εδώ είναι ώρα Ελλάδας. Στο ημερολόγιο της κλινικής γράφονται αυτόματα στη δική της ζώνη.">ώρα Ελλάδας · η κλινική είναι σε ${esc(r.tz.replace(/_/g, ' '))}</span>` : '';
    box.innerHTML = head + tzNote + (r.days.length
      ? `<div style="margin-top:6px">${r.days.slice(0, 4).map(row).join('')}${r.days.length > 4 ? `<details class="avmore"><summary>Επόμενες μέρες (${r.days.length - 4})</summary>${r.days.slice(4).map(row).join('')}</details>` : ''}</div><span class="fhint">Πάτα μια ώρα: μπαίνει ως ραντεβού (${r.slotMinutes}′) και γράφεται στο ημερολόγιο της κλινικής.</span>`
      : '<span class="fhint">Καμία ελεύθερη ώρα τις επόμενες 14 μέρες.</span>');
  } catch (e) { if (modalLeadId === id) box.innerHTML = head + `<span class="fhint">Δεν διαβάζεται η διαθεσιμότητα (${esc(e.message)}).</span>`; }
}
/* Ό,τι ραντεβού αλλάξει σε κλινική με συνδεδεμένο ημερολόγιο → γράφεται/μετακινείται/σβήνεται στο «Ραντεβού Astra» της (ο server το ξανακάνει κάθε 5′). */
const noteTag = (v) => { const t = String(v ?? '').trim(); if (!t) return ''; let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return '|' + h.toString(36); }; // ίδιο με τη function clinic-cal
let calSyncAt = 0;
function calSyncMaybe() {
  if (CONFIG.backend !== 'supabase' || Date.now() - calSyncAt < 15000) return;
  const today = todayISO(); const ids = new Set();
  for (const l of S.leads) {
    const c = clinicById(l.clinicId); if (!c || !c.calConnected) continue;
    const want = l.status === 'rv' && l.nextAction && l.nextAction >= today && l.apptTime ? l.nextAction + '|' + hhmm(l.apptTime) + noteTag(l.notes) : null;
    if ((want && want !== l.apptEventKey) || (l.apptEventId && ['cancel', 'lost', 'neo', 'noans', 'epik', 'think'].includes(l.status))) ids.add(c.id);
  }
  if (!ids.size) return;
  calSyncAt = Date.now();
  ids.forEach((cid) => { delete slotCache[cid]; callFunction('clinic-cal', { action: 'sync', clinicId: cid }).catch(() => { /* το ξαναδοκιμάζει ο server */ }); });
}
/* Upsells (οδηγία 6/12/2026): ό,τι επιπλέον αγόρασε ένας ασθενής που φέραμε, μετά το πρώτο ραντεβού. Το γράφει η κλινική από το portal ή εμείς εδώ.
   Δεν αλλάζει αμοιβές — είναι η αξία που δώσαμε στην κλινική (καρτέλα κλινικής, Στατιστικά). */
const upsOf = (pred) => (S.ups || []).filter(pred);
const upsSum = (xs) => +xs.reduce((s, u) => s + (+u.amount || 0), 0).toFixed(2);
function renderUps(l) {
  const box = $('lmUps'); if (!box) return;
  const came = ['show', 'won'].includes(l.status) || !!l.attendedAt; const xs = upsOf((u) => u.leadId === l.id);
  box.hidden = !came && !xs.length; if (box.hidden) return;
  box.innerHTML = `<b>Upsells${xs.length ? ' · ' + eur(upsSum(xs)) : ''}</b>
    ${xs.map((u) => `<div class="feedrow"><span class="at">${new Date(u.saleDate + 'T12:00').toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit' })}</span><span><b>${eur(+u.amount)}</b>${u.note ? ' · ' + esc(u.note) : ''}${u.by ? ` <span class="tmeta">(${esc(String(u.by).split('@')[0])})</span>` : ''}</span><button class="btn small" data-updel="${esc(u.id)}" style="margin-left:auto" aria-label="Διαγραφή upsell">✕</button></div>`).join('')}
    <div class="tmplrow" style="margin-top:6px"><input id="lmUpAmt" inputmode="decimal" placeholder="Ποσό €" style="width:96px"><input id="lmUpNote" placeholder="Τι αγόρασε επιπλέον" style="flex:1;min-width:120px"><button class="btn small" id="lmUpAdd">+ Upsell</button></div>`;
}
document.addEventListener('click', async (e) => {
  const add = e.target.closest('#lmUpAdd'), del = e.target.closest('#lmUps [data-updel]');
  if ((!add && !del) || !modalLeadId) return;
  const l = leadById(modalLeadId); if (!l) return;
  try {
    if (add) {
      const amt = parseNum($('lmUpAmt').value); if (!(amt > 0)) { toast('Γράψε το ποσό του upsell.'); return; }
      const note = $('lmUpNote').value.trim();
      await data.create('lead_upsells', { leadId: l.id, clinicId: l.clinicId, amount: amt, note, saleDate: todayISO(), by: userEmail() });
      await logAct(l.id, 'status', 'Upsell ' + amt + ' €' + (note ? ' · ' + note : ''));
    } else await data.remove('lead_upsells', del.dataset.updel);
    await refresh(); const l2 = leadById(modalLeadId); if (l2) { renderUps(l2); renderTimeline(l2); }
  } catch (err) { toast('Αποτυχία: ' + err.message); }
});
async function renderAvail(c) {
  if (c && c.calConnected) return renderSlots(c);
  const box = $('lmAvail'); const calId = c && c.gcalId;
  box.hidden = !calId; if (!calId) return;
  const openLink = `<a href="${gcalEmbedUrl(calId)}" target="_blank" rel="noopener" style="margin-left:8px;font-weight:400">άνοιγμα ↗</a>`;
  box.innerHTML = `<b>Διαθεσιμότητα γιατρού${openLink}</b><span class="fhint">Φόρτωση…</span>`;
  const id = modalLeadId;
  try {
    const today = todayISO(); const months = [monthKey(today), monthKey(addDays(31))];
    const evs = (await Promise.all(months.map((mk) => availEvents(calId, mk)))).flat()
      .filter((e, i, arr) => e.date >= today && arr.findIndex((x) => x.id === e.id) === i)
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 14);
    if (modalLeadId !== id) return; // άλλαξε lead στο μεταξύ
    const day = (d) => new Date(d + 'T12:00').toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' });
    box.innerHTML = `<b>Διαθεσιμότητα γιατρού${openLink}</b>` + (evs.length
      ? `<div class="tmplrow" style="margin-top:6px">${evs.map((e) => `<button class="btn small" data-avail="${e.date}|${e.start || ''}" title="${esc(e.title)} — πάτα για να μπει ως ραντεβού">${day(e.date)}${e.start ? ' ' + e.start + (e.end ? '–' + e.end : '') : ''}</button>`).join('')}</div><span class="fhint">Πάτα μια ώρα για να μπει ως ημερομηνία/ώρα ραντεβού.</span>`
      : '<span class="fhint">Καμία διαθέσιμη ώρα τις επόμενες εβδομάδες στο ημερολόγιο του γιατρού.</span>');
  } catch (e) { if (modalLeadId === id) box.innerHTML = `<b>Διαθεσιμότητα γιατρού${openLink}</b><span class="fhint">Δεν διαβάζεται το ημερολόγιο (${esc(e.message)}). Άνοιξέ το με το link.</span>`; }
}
$('lmAvail').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-avail]'); if (!b || !modalLeadId) return;
  const [date, start] = b.dataset.avail.split('|');
  $('lm_next').value = date; $('lm_next').dispatchEvent(new Event('change'));
  if (start) { $('lm_time').value = start; $('lm_time').dispatchEvent(new Event('change')); }
  const st = $('lm_status'); if (st && st.value !== 'rv' && (clinicById((leadById(modalLeadId) || {}).clinicId) || {}).calConnected) { st.value = 'rv'; st.dispatchEvent(new Event('change')); }
  toast('Ραντεβού: ' + date + (start ? ' ' + start : '') + ((st && st.value === 'rv') ? '' : ' — όρισε και στάδιο «Ραντεβού».'));
});
const gcalId = () => SET().gcalCalendarId || gcal.DEFAULT_CAL_ID;
const gcalCache = {}; // monthKey -> events[] | 'loading' | 'error'
function calMonthKey() {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + calOffset, 1);
  return first.getFullYear() + '-' + String(first.getMonth() + 1).padStart(2, '0');
}
function loadGcalMonth(mk) {
  if (gcalCache[mk]) return;
  if (!gcalKey() && !gcalClient()) return;
  gcalCache[mk] = 'loading';
  /* Δύο ημερολόγια (10/12/2026): «ASTRA Marketing» (καφέ, gcalId) + «ASTRA» (μπλε, το primary του συνδεδεμένου λογαριασμού). */
  const main = gcal.listEvents({ apiKey: gcalKey(), clientId: gcalClient() }, gcalId(), mk);
  const blue = gcalClient() && gcalId() !== 'primary' ? gcal.listEvents({ clientId: gcalClient() }, 'primary', mk).catch(() => []) : Promise.resolve([]);
  Promise.all([main, blue]).then(([a, b]) => {
    const seen = new Set(a.map((e) => e.id));
    const evs = [...a, ...b.filter((e) => !seen.has(e.id)).map((e) => ({ ...e, cal: 'primary' }))]
      .sort((x, y) => (x.date + (x.start || '')).localeCompare(y.date + (y.start || '')));
    gcalCache[mk] = evs;
    if (!$('briefModal').hidden) renderBrief();
    if (activeTab === 'calendar') renderCalendar();
    if (activeTab === 'today') renderToday();
  }).catch((e) => {
    gcalCache[mk] = e.code === 'connect_needed' ? 'connect' : 'error';
    if (!$('briefModal').hidden) renderBrief();
    if (activeTab === 'calendar') renderCalendar();
    if (activeTab === 'today') renderToday();
  });
}
function invalidateGcal(mk) { delete gcalCache[mk]; }

let calSel = ''; // κινητό: η μέρα που έχει πατηθεί στο πλέγμα (τα συμβάντα της φαίνονται από κάτω)
/* Πλήρης οθόνη ημερολογίου (12/12/2026): το section γεμίζει την οθόνη (κάτω από τα modals, z 80 < 90) και κάθε μέρα δείχνει όλα τα συμβάντα (χωρίς «+N ακόμα»). Esc = έξοδος. */
let calFull = false;
function setCalFull(on) {
  calFull = on;
  const sec = $('tab-calendar');
  sec.classList.toggle('calfull', on);
  $('calFull').textContent = on ? '✕ Έξοδος' : '⤢ Πλήρης οθόνη';
  if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); // όλη η σελίδα, για να φαίνονται και τα παράθυρα συμβάντων
  if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  renderCalendar();
}
$('calFull').onclick = () => setCalFull(!calFull);
/* Απόκρυψη (12/12/2026): θολώνει όλα τα συμβάντα του ημερολογίου, π.χ. σε κοινή χρήση οθόνης. Το HQ το θυμάται. */
function setCalHide(on) {
  $('tab-calendar').classList.toggle('calhide', on);
  $('calHide').textContent = on ? '◑ Εμφάνιση' : '◐ Απόκρυψη';
  $('calHide').classList.toggle('primary', on);
  localStorage.setItem('calHide', on ? '1' : '');
}
$('calHide').onclick = () => setCalHide(!$('tab-calendar').classList.contains('calhide'));
setCalHide(localStorage.getItem('calHide') === '1');
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && calFull) setCalFull(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && calFull && !document.fullscreenElement && !document.querySelector('dialog[open], .modal.open')) setCalFull(false); });
function renderCalendar() {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + calOffset, 1);
  const mk = calMonthKey();
  $('calTitle').textContent = mLabel(mk);
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const startDow = (first.getDay() + 6) % 7; // Δευτέρα πρώτη
  const today = todayISO();
  /* Google Calendar: κατάσταση + συμβάντα μήνα */
  loadGcalMonth(mk);
  const gevByDate = {};
  const gc = gcalCache[mk];
  if (Array.isArray(gc)) gc.forEach((ev) => { (gevByDate[ev.date] = gevByDate[ev.date] || []).push(ev); });
  $('gcalState').innerHTML = (!gcalKey() && !gcalClient()) ? 'Google Calendar: μη συνδεδεμένο (Ρυθμίσεις)'
    : gc === 'connect' ? '<button class="btn small primary" id="btnGcalConnect">Σύνδεση Google (μία φορά, για όλη την ομάδα)</button>'
    : gc === 'loading' ? 'Φόρτωση Google Calendar…'
    : gc === 'error' ? 'Σφάλμα Google Calendar — δοκίμασε ανανέωση'
    : 'Google Calendar: συνδεδεμένο ✓';
  const cb = document.getElementById('btnGcalConnect');
  if (cb) cb.onclick = async () => {
    cb.disabled = true; cb.textContent = 'Σύνδεση…';
    try { await gcal.connectPermanent(gcalClient()); Object.keys(gcalCache).forEach((k) => delete gcalCache[k]); toast('Το ημερολόγιο συνδέθηκε μόνιμα για όλη την ομάδα ✓'); renderCalendar(); }
    catch (e) { toast(e.message); renderCalendar(); }
  };
  $('gcalFallback').hidden = true;
  const mob = isMob();
  $('calViewSeg').querySelectorAll('[data-calview]').forEach((b) => b.classList.toggle('primary', b.dataset.calview === calView));
  $('calViewSeg').hidden = mob;
  if (calView === 'week' && !mob) { renderWeek(); return; }
  if (mob && (!calSel || calSel.slice(0, 7) !== mk)) calSel = today.slice(0, 7) === mk ? today : mk + '-01';
  let cells = '';
  for (let i = 0; i < startDow; i++) cells += '<div class="calday dim"></div>';
  for (let d = 1; d <= daysIn; d++) {
    const key = `${mk}-${String(d).padStart(2, '0')}`;
    const gevs = (gevByDate[key] || []);
    if (mob) { // κινητό: αριθμός + τελείες· τα συμβάντα της μέρας φαίνονται κάτω από το πλέγμα
      cells += `<div class="calday${key === today ? ' today' : ''}${key === calSel ? ' sel' : ''}${key < today ? ' past' : ''}" data-date="${key}"><div class="dn">${d}</div><div class="cdots">${'<i></i>'.repeat(Math.min(3, gevs.length))}</div></div>`;
      continue;
    }
    cells += `<div class="calday${key === today ? ' today' : ''}" data-date="${key}"><div class="dn">${d}</div>`
      + gevs.slice(0, calFull ? gevs.length : 5).map((ev) => `<button class="calev gev" data-gev="${esc(ev.id)}" title="${esc(ev.title + (ev.start ? ' · ' + ev.start : ''))}">${ev.start ? `<span class="mono">${ev.start}</span> ` : ''}${esc(ev.title)}</button>`).join('')
      + (!calFull && gevs.length > 5 ? `<div class="calmore">+${gevs.length - 5} ακόμα</div>` : '')
      + (gevs.length > 2 ? `<div class="calmore m">+${gevs.length - 2}</div>` : '')
      + '</div>';
  }
  const total = startDow + daysIn;
  for (let i = total; i % 7 !== 0; i++) cells += '<div class="calday dim"></div>';
  $('calGrid').innerHTML = '<div class="calhead"><div>Δευ</div><div>Τρί</div><div>Τετ</div><div>Πέμ</div><div>Παρ</div><div>Σάβ</div><div>Κυρ</div></div>'
    + `<div class="calgrid">${cells}</div>`;
  /* Κινητό: τα κελιά είναι στενά, οπότε κάτω από το πλέγμα μπαίνει λίστα με όλα τα συμβάντα του μήνα. */
  const days = Object.keys(gevByDate).filter((k) => k >= today).sort(); // ό,τι πέρασε φεύγει — μόνο από σήμερα και μετά
  const dayLbl = (key) => new Date(key + 'T12:00:00').toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' });
  const evRow = (ev) => `<button class="agrow" data-gev="${esc(ev.id)}"><span class="mono">${ev.start ? ev.start + (ev.end ? '–' + ev.end : '') : 'όλη μέρα'}</span><span>${esc(ev.title)}</span></button>`;
  const dayBlock = (key) => `<div class="taskday${key === today ? ' today' : ''}">${dayLbl(key)}${key === today ? ' · σήμερα' : ''}</div>` + gevByDate[key].map(evRow).join('');
  if (mob) {
    const selEvs = gevByDate[calSel] || [], rest = days.filter((k) => k !== calSel);
    $('calAgenda').innerHTML = `<div class="calsel"><div class="taskday${calSel === today ? ' today' : ''}">${dayLbl(calSel)}${calSel === today ? ' · σήμερα' : ''}</div>`
      + (selEvs.length ? selEvs.map(evRow).join('') : '<div class="calnone">Κανένα συμβάν αυτή τη μέρα.</div>')
      + (gcalClient() ? `<button type="button" class="lcbtn" data-newev="${calSel}">+ Συμβάν αυτή τη μέρα</button>` : '') + '</div>'
      + (rest.length ? '<div class="calnext">Επόμενα</div>' + rest.map(dayBlock).join('') : '');
    return;
  }
  $('calAgenda').innerHTML = days.length ? days.map(dayBlock).join('') : '<div class="empty">Κανένα επόμενο συμβάν αυτόν τον μήνα.</div>';
}

/* Εβδομάδα: 7 στήλες με ώρες· τα συμβάντα μπαίνουν στη θέση της ώρας τους, όσα επικαλύπτονται μπαίνουν δίπλα-δίπλα. */
function renderWeek() {
  const now = new Date(); now.setHours(12, 0, 0, 0);
  const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7) + calWeekOff * 7);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const keys = days.map(iso), today = todayISO();
  [...new Set(keys.map((k) => k.slice(0, 7)))].forEach(loadGcalMonth);
  const f = days[0], l = days[6], mo = (d) => d.toLocaleDateString('el-GR', { month: 'short' }).replace('.', '');
  $('calTitle').textContent = `${f.getDate()}${f.getMonth() !== l.getMonth() ? ' ' + mo(f) : ''} – ${l.getDate()} ${mo(l)} ’${String(l.getFullYear()).slice(2)}`;
  const byDate = {};
  keys.forEach((k) => { const c = gcalCache[k.slice(0, 7)]; byDate[k] = Array.isArray(c) ? c.filter((e) => e.date === k) : []; });
  const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
  let h0 = 8, h1 = 21;
  keys.forEach((k) => byDate[k].forEach((e) => { if (e.start) { h0 = Math.min(h0, Math.floor(toMin(e.start) / 60)); h1 = Math.max(h1, Math.ceil(toMin(e.end || e.start) / 60) + (e.end ? 0 : 1)); } }));
  h1 = Math.min(24, Math.max(h1, h0 + 1));
  const PX = calFull ? 96 : 76, H = (h1 - h0) * PX;
  const dn = ['Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ', 'Κυρ'];
  const head = '<div class="wkhead"><div></div>' + keys.map((k, i) => `<div class="${k === today ? 'today' : ''}" data-wdate="${k}">${dn[i]} <b>${days[i].getDate()}</b></div>`).join('') + '</div>';
  const allday = keys.map((k) => byDate[k].filter((e) => !e.start));
  const adRow = allday.some((a) => a.length) ? '<div class="wkallday"><div class="wkhr">όλη μέρα</div>' + allday.map((a, i) => `<div data-wdate="${keys[i]}">${a.map((e) => `<button class="calev gev" data-gev="${esc(e.id)}" title="${esc(e.title)}">${esc(e.title)}</button>`).join('')}</div>`).join('') + '</div>' : '';
  const hours = Array.from({ length: h1 - h0 }, (_, i) => `<div class="wkhr" style="height:${PX}px">${String(h0 + i).padStart(2, '0')}:00</div>`).join('');
  const cols = keys.map((k) => {
    const evs = byDate[k].filter((e) => e.start).map((e) => ({ e, s: toMin(e.start), t: Math.max(toMin(e.end || e.start) || 0, toMin(e.start) + 30) })).sort((a, b) => a.s - b.s || b.t - a.t);
    const laneEnd = []; let groupEnd = -1, group = [];
    const flush = () => { const n = Math.max(1, ...group.map((x) => x.lane + 1)); group.forEach((x) => { x.n = n; }); group = []; laneEnd.length = 0; };
    evs.forEach((x) => {
      if (x.s >= groupEnd && group.length) flush();
      let li = laneEnd.findIndex((t) => t <= x.s); if (li < 0) { li = laneEnd.length; laneEnd.push(0); }
      laneEnd[li] = x.t; x.lane = li; group.push(x); groupEnd = Math.max(groupEnd, x.t);
    });
    if (group.length) flush();
    const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
    const line = k === today && nowMin >= h0 * 60 && nowMin <= h1 * 60 ? `<div class="wknow" style="top:${(nowMin - h0 * 60) / 60 * PX}px"></div>` : '';
    return `<div class="wkcol${k === today ? ' today' : ''}" data-wdate="${k}" style="height:${H}px;background-size:100% ${PX}px">${line}` + evs.map((x) => {
      const top = (x.s - h0 * 60) / 60 * PX, ht = Math.max(20, (x.t - x.s) / 60 * PX - 2);
      const short = (x.t - x.s) < 45;
      return `<button class="calev gev wkev${short ? ' short' : ''}" data-gev="${esc(x.e.id)}" title="${esc(x.e.title + ' · ' + x.e.start + (x.e.end ? '–' + x.e.end : ''))}" style="top:${top}px;height:${ht}px;left:calc(${x.lane / x.n * 100}% + 2px);width:calc(${100 / x.n}% - 4px)"><span class="mono">${x.e.start}${!short && x.e.end ? '–' + x.e.end : ''}</span> ${esc(x.e.title)}</button>`;
    }).join('') + '</div>';
  }).join('');
  $('calGrid').innerHTML = head + adRow + `<div class="wkbody"><div class="wkhours">${hours}</div>${cols}</div>`;
  $('calAgenda').innerHTML = '';
}

/* ---- event modal (δημιουργία/επεξεργασία στο πραγματικό Google Calendar) ---- */
/* Ώρες σε 24ωρο, 08:00–22:00 ανά μισάωρο — χωρίς AM/PM πουθενά. */
const TIME_OPTS = (() => {
  const out = [];
  for (let h = 8; h <= 22; h++) for (const m of ['00', '30']) {
    if (h === 22 && m === '30') continue;
    out.push(String(h).padStart(2, '0') + ':' + m);
  }
  return out;
})();
function fillTimeSelect(sel, value, emptyLabel) {
  const opts = [...TIME_OPTS];
  if (value && !opts.includes(value)) { opts.push(value); opts.sort(); }
  sel.innerHTML = `<option value="">${emptyLabel}</option>` + opts.map((t) => `<option value="${t}"${t === value ? ' selected' : ''}>${t}</option>`).join('');
}
$('ev_start').addEventListener('change', () => {
  const s = $('ev_start').value;
  if (!s) { $('ev_end').value = ''; return; }
  if (!$('ev_end').value) {
    const [h, m] = s.split(':').map(Number);
    const end = String(Math.min(22, h + 1)).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    fillTimeSelect($('ev_end'), end, '—');
  }
});
let editEventId = null;
let editEventCal = ''; // '' = ASTRA Marketing (gcalId) · 'primary' = ASTRA (μπλε)
const evCal = () => editEventCal || gcalId();
let cgMeetLead = null; // lead της clinicgrowth για το οποίο κλείνεται meeting από το ανοιχτό modal
function openEventModal(ev, presetDate, preset) {
  cgMeetLead = preset && preset.cgLead ? preset.cgLead : null;
  if (!gcalKey()) { toast('Σύνδεσε πρώτα το Google Calendar στις Ρυθμίσεις (API key).'); return; }
  if (!gcalClient()) { toast('Για δημιουργία/αλλαγή συμβάντων χρειάζεται OAuth Client ID στις Ρυθμίσεις.'); return; }
  editEventId = ev ? ev.id : null; editEventCal = (ev && ev.cal) || '';
  $('evTitle').textContent = ev ? 'Επεξεργασία συμβάντος' : preset ? 'Νέο meeting' : 'Νέο συμβάν';
  $('ev_title').value = ev ? ev.title : preset ? preset.title : '';
  $('ev_date').value = ev ? ev.date : (presetDate || todayISO());
  fillTimeSelect($('ev_start'), ev ? ev.start : '', '— (ολοήμερο)');
  fillTimeSelect($('ev_end'), ev ? ev.end : '', '—');
  // Τηλέφωνο: αποθηκεύεται ως γραμμή «Τηλ: …» μέσα στην περιγραφή του Google event
  let notes = ev ? ev.desc : '';
  let phone = '';
  const pm = notes.match(/^Τηλ:\s*(.+)$/m);
  if (pm) { phone = pm[1].trim(); notes = notes.replace(/^Τηλ:.*$/m, '').trim(); }
  if (!ev && preset) {
    notes = preset.desc || ''; phone = preset.phone || '';
    fillTimeSelect($('ev_start'), preset.start || '', '— (ολοήμερο)'); fillTimeSelect($('ev_end'), preset.end || '', '—');
  }
  $('ev_desc').value = notes;
  $('ev_phone').value = phone;
  $('ev_email').value = ev && ev.attendees ? ev.attendees.join(', ') : preset ? (preset.email || '') : '';
  $('ev_meet').checked = ev ? !!ev.meet : !!(preset && preset.meet);
  const ml = $('evMeetLink');
  ml.hidden = !(ev && ev.meet);
  if (ev && ev.meet) ml.innerHTML = `Meet: <a href="${esc(ev.meet)}" target="_blank" rel="noopener">${esc(ev.meet)}</a> <button class="copybtn" data-copy="${esc(ev.meet)}" title="Αντιγραφή">${COPY_ICON}</button>`;
  $('evDelete').hidden = !ev;
  $('evModal').hidden = false;
  $('ev_title').focus();
}
$('evClose').onclick = () => { $('evModal').hidden = true; };
$('evModal').addEventListener('click', (e) => { if (e.target === $('evModal')) $('evModal').hidden = true; });
$('btnNewEvent').onclick = () => openEventModal(null);
$('evSave').onclick = async () => {
  const title = $('ev_title').value.trim();
  if (!title) { toast('Γράψε τίτλο.'); return; }
  let desc = $('ev_desc').value.trim();
  const phone = $('ev_phone').value.trim();
  if (phone) desc = (desc ? desc + '\n' : '') + 'Τηλ: ' + phone;
  const attendees = $('ev_email').value.split(',').map((x) => x.trim()).filter((x) => /.+@.+\..+/.test(x));
  const ev = {
    title, desc, date: $('ev_date').value || todayISO(), start: $('ev_start').value, end: $('ev_end').value,
    attendees, meet: $('ev_meet').checked,
  };
  $('evSave').disabled = true;
  try {
    const saved = editEventId ? await gcal.patchEvent(gcalClient(), evCal(), editEventId, ev) : await gcal.createEvent(gcalClient(), gcalId(), ev);
    invalidateGcal(monthKey(ev.date)); invalidateGcal(calMonthKey());
    $('evModal').hidden = true;
    await cgMeetingSaved(ev, saved);
    toast(editEventId ? 'Το συμβάν ενημερώθηκε στο Google Calendar.' : 'Το συμβάν δημιουργήθηκε στο Google Calendar.');
    renderCalendar();
    if (activeTab === 'today') renderToday();
  } catch (e) { toast(e.message); }
  $('evSave').disabled = false;
};
$('evDelete').onclick = async () => {
  if (!editEventId) return;
  const b = $('evDelete');
  if (b.textContent !== 'Σίγουρα διαγραφή;') { b.textContent = 'Σίγουρα διαγραφή;'; setTimeout(() => { b.textContent = 'Διαγραφή'; }, 2500); return; }
  b.disabled = true;
  try {
    await gcal.deleteEvent(gcalClient(), evCal(), editEventId);
    await cgMeetingDeleted(editEventId);
    invalidateGcal(calMonthKey()); invalidateGcal(nowMonth()); invalidateGcal(monthKey(addDays(1)));
    $('evModal').hidden = true;
    toast('Το συμβάν διαγράφηκε από το Google Calendar.');
    renderCalendar();
    if (activeTab === 'today') renderToday();
  } catch (e) { toast(e.message); }
  b.disabled = false; b.textContent = 'Διαγραφή';
};
function openGev(id) {
  const ev = Object.values(gcalCache).filter(Array.isArray).flat().find((x) => x.id === id);
  if (ev) openEventModal(ev);
}
$('calAgenda').addEventListener('click', (e) => { const g = e.target.closest('[data-gev]'); if (g) { openGev(g.dataset.gev); return; } const n = e.target.closest('[data-newev]'); if (n && gcalClient()) openEventModal(null, n.dataset.newev); });
$('calGrid').addEventListener('click', (e) => {
  const g = e.target.closest('[data-gev]');
  if (g) { openGev(g.dataset.gev); return; }
  const wd = e.target.closest('[data-wdate]');
  if (wd) { openDayModal(wd.dataset.wdate); return; }
  const day = e.target.closest('.calday:not(.dim)');
  if (day && day.dataset.date && isMob()) { calSel = day.dataset.date; renderCalendar(); return; } // κινητό: πάτημα = επιλογή μέρας
  if (day && day.dataset.date) openDayModal(day.dataset.date); // υπολογιστής: πάτημα = όλα τα συμβάντα της μέρας
});
/* Παράθυρο ημέρας (10/12/2026): όλα τα συμβάντα της μέρας (και τα «+N ακόμα»), κλικ = επεξεργασία, κουμπί για νέο. */
let dayModalDate = '';
function openDayModal(date) {
  dayModalDate = date;
  const evs = (gcalCache[date.slice(0, 7)] || []);
  const list = Array.isArray(evs) ? evs.filter((e) => e.date === date) : [];
  $('dayTitle').textContent = new Date(date + 'T12:00:00').toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' }) + (date === todayISO() ? ' · σήμερα' : '');
  $('dayList').innerHTML = !Array.isArray(evs) ? '<div class="empty">Φόρτωση ημερολογίου…</div>'
    : list.length ? list.map((ev) => `<button class="agrow" data-gev="${esc(ev.id)}"><span class="mono">${ev.start ? ev.start + (ev.end ? '–' + ev.end : '') : 'όλη μέρα'}</span><span>${esc(ev.title)}</span></button>`).join('')
    : '<div class="empty">Κανένα συμβάν αυτή τη μέρα.</div>';
  $('dayNew').hidden = !gcalClient();
  $('dayModal').hidden = false;
}
$('dayClose').onclick = () => { $('dayModal').hidden = true; };
$('dayModal').addEventListener('click', (e) => {
  if (e.target === $('dayModal')) { $('dayModal').hidden = true; return; }
  const g = e.target.closest('[data-gev]'); if (g) { $('dayModal').hidden = true; openGev(g.dataset.gev); }
});
$('dayNew').onclick = () => { $('dayModal').hidden = true; if (gcalClient()) openEventModal(null, dayModalDate); };

/* ============ ONBOARDING ============ */
const OB_STEPS = [
  ['contract', 'Υπογραφή συμφωνητικού'],
  ['meta', 'Πρόσβαση σε Meta Business / Ad account'],
  ['pixel', 'Εγκατάσταση Pixel / CAPI'],
  ['form', 'Lead form έτοιμη και δοκιμασμένη'],
  ['sheet', 'Google Sheet leads συνδεδεμένο'],
  ['campaign', 'Πρώτη καμπάνια live'],
  ['report', 'Αναφορά 1ου μήνα στάλθηκε'],
];
/* Νέο offer (μοντέλο «Πακέτο», 12/2026): τα βήματα του delivery με τη σειρά που γίνονται — onboarding call με AnyDesk, πρόσβαση Meta,
   email με κωδικούς, ο πελάτης συνδέει ημερολόγιο, landing page, πρώτη καμπάνια. Τρία τσεκάρονται μόνα τους. */
const OB_STEPS_PKG = [
  ['form', 'Ο πελάτης συμπλήρωσε τη φόρμα onboarding'],
  ['call', 'Onboarding call έγινε'],
  ['meta', 'Πρόσβαση στο ad account (προστέθηκε ο λογαριασμός μας)'],
  ['portal', 'Email με κωδικούς portal στάλθηκε'],
  ['cal', 'Ο πελάτης σύνδεσε το Google Calendar'],
  ['videoMail', 'Οδηγίες βίντεο στάλθηκαν (με τον φάκελο Drive της κλινικής)'],
  ['landing', 'Landing page έτοιμη και δοκιμασμένη'],
  ['campaign', 'Πρώτη καμπάνια live'],
];
const OB_AUTO = { form: (c) => !!(c.clientOnboarding || {}).formAt, sheet: (c) => !!c.sheetId, meta: (c) => !!c.metaAdAccount, portal: (c) => !!c.portalEmail, cal: (c) => !!c.calConnected };
let obClinicId = null;
function obState(c) {
  const ob = c.onboarding || {};
  if (c.billingModel === 'package') return OB_STEPS_PKG.map(([k, lb]) => [k, lb, !!(ob[k] || (OB_AUTO[k] && OB_AUTO[k](c)))]);
  return OB_STEPS.map(([k, lb]) => [k, lb, k === 'sheet' ? !!(ob[k] || c.sheetId) : k === 'meta' ? !!(ob[k] || c.metaAdAccount) : !!ob[k]]);
}
function openObModal(id) {
  const c = clinicById(id); if (!c) return;
  obClinicId = id;
  $('obName').textContent = 'Setup · ' + c.name;
  $('obSteps').innerHTML = obState(c).map(([k, lb, done]) => `
    <label class="obrow ${done ? 'done' : ''}"><input type="checkbox" data-ob="${k}"${done ? ' checked' : ''}><span>${lb}</span>${OB_AUTO[k] && OB_AUTO[k](c) && (c.billingModel === 'package' || k === 'sheet' || k === 'meta') ? '<span class="auto">αυτόματο ✓</span>' : ''}</label>`).join('');
  $('obModal').hidden = false;
}
$('obClose').onclick = () => { $('obModal').hidden = true; obClinicId = null; };
$('obModal').addEventListener('click', (e) => { if (e.target === $('obModal')) { $('obModal').hidden = true; obClinicId = null; } });
$('obSteps').addEventListener('change', async (e) => {
  const k = e.target.dataset.ob; if (!k || !obClinicId) return;
  const c = clinicById(obClinicId); if (!c) return;
  const ob = { ...(c.onboarding || {}), [k]: e.target.checked };
  try { await data.update('clinics', obClinicId, { onboarding: ob }); await refresh(); openObModal(obClinicId); }
  catch (err) { toast('Αποτυχία: ' + err.message); }
});

/* ============ SEARCH (Cmd+K) ============ */
let searchRows = [], searchSel = 0;
function openSearch() { $('searchModal').hidden = false; $('searchInput').value = ''; renderSearch(''); $('searchInput').focus(); }
function closeSearch() { $('searchModal').hidden = true; }
function renderSearch(q) {
  q = q.trim().toLowerCase();
  let rows = [];
  const cl = S.clinics.filter((c) => !isEnded(c) && (!q || normTxt(c.name + ' ' + (c.doctor || '')).includes(normTxt(q))))
    .map((c) => ({ type: 'clinic', id: c.id, label: c.name, sub: c.specialty || '' }));
  const ld = S.leads.filter((l) => q && hitQ(q, (l.name || '') + ' ' + (l.phone || '') + ' ' + (l.email || ''), l.phone))
    .sort((a, b) => String(b.createdTime || '').localeCompare(String(a.createdTime || '')))
    .map((l) => { const c = clinicById(l.clinicId); return { type: 'lead', id: l.id, label: l.name, sub: [c && c.name, l.phone].filter(Boolean).join(' · ') }; });
  if (q) rows = [...ld.slice(0, 10), ...cl.slice(0, 4)];
  else rows = S.leads.slice().sort((a, b) => String(b.createdTime || '').localeCompare(String(a.createdTime || ''))).slice(0, 6)
    .map((l) => { const c = clinicById(l.clinicId); return { type: 'lead', id: l.id, label: l.name, sub: [c && c.name, l.phone].filter(Boolean).join(' · ') }; });
  searchRows = rows; searchSel = 0;
  $('searchResults').innerHTML = rows.length
    ? rows.map((r, i) => `<button class="sres${i === 0 ? ' sel' : ''}" data-i="${i}"><span class="stype">${r.type === 'lead' ? 'lead' : 'κλιν.'}</span><b>${esc(r.label)}</b><span class="ssub">${esc(r.sub)}</span></button>`).join('')
    : '<div class="snone">Τίποτα δεν βρέθηκε.</div>';
}
function chooseSearch(i) {
  const r = searchRows[i]; if (!r) return;
  closeSearch();
  if (r.type === 'lead') openLeadModal(r.id);
  else showTab('clinics');
}
$('btnSearch').onclick = openSearch;
$('btnSearchM').onclick = openSearch;
/* mobile bottom bar + «Μενού» sheet */
$('mtabbar').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'btnMore') { openMoreSheet(); return; }
  if (b.dataset.tab) showTab(b.dataset.tab);
});
function openMoreSheet() {
  const visible = TABS.filter((t) => { const rb = document.querySelector(`#tabs button[data-tab="${t}"]`); return rb && !rb.hidden; });
  $('moreSheetBody').innerHTML = '<div class="sheetgrid">'
    + visible.map((t) => {
      const rb = document.querySelector(`#tabs button[data-tab="${t}"]`);
      const svg = rb ? (rb.querySelector('svg') || { outerHTML: '' }).outerHTML : '';
      return `<button data-tab="${t}" class="${t === activeTab ? 'on' : ''}">${svg}${TAB_LABELS[t]}</button>`;
    }).join('')
    + `</div><div class="sheetfoot"><span>${esc(userEmail())}</span><span style="display:flex;gap:8px"><button class="btn small" id="sheetReload">⟳ Ανανέωση app</button><button class="btn small" id="sheetLogout">Αποσύνδεση</button></span></div>`;
  $('moreSheet').hidden = false;
}
$('moreSheet').addEventListener('click', (e) => {
  if (e.target === $('moreSheet')) { $('moreSheet').hidden = true; return; }
  if (e.target.closest('#sheetLogout')) { logout(); location.href = '/login/'; return; }
  if (e.target.closest('#sheetReload')) { reloadApp(); return; }
  const b = e.target.closest('button[data-tab]');
  if (b) { $('moreSheet').hidden = true; showTab(b.dataset.tab); }
});
$('searchInput').addEventListener('input', () => renderSearch($('searchInput').value));
$('searchInput').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    searchSel = Math.max(0, Math.min(searchRows.length - 1, searchSel + (e.key === 'ArrowDown' ? 1 : -1)));
    document.querySelectorAll('.sres').forEach((el, i) => el.classList.toggle('sel', i === searchSel));
    const cur = document.querySelector('.sres.sel'); if (cur) cur.scrollIntoView({ block: 'nearest' });
  }
  if (e.key === 'Enter') chooseSearch(searchSel);
});
$('searchResults').addEventListener('click', (e) => { const b = e.target.closest('.sres'); if (b) chooseSearch(+b.dataset.i); });
$('searchModal').addEventListener('click', (e) => { if (e.target === $('searchModal')) closeSearch(); });
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); return; }
  if (e.key === 'Escape') ['searchModal', 'leadModal', 'evModal', 'dayModal', 'obModal', 'moreSheet'].forEach((m) => { $(m).hidden = true; });
});

/* ============ CLINICS ============ */
/* Onboarding call (οδηγία 8/12/2026): ΕΝΑ call, οι ερωτήσεις ανοίγουν μέσα στη φόρμα «Νέα κλινική» και γράφεις live τις απαντήσεις.
   Αποθηκεύονται στο clinics.client_onboarding.call· φαίνονται και στην καρτέλα της κλινικής. */
const OB_CALL_Q = [
  ['Η προσφορά', [['offer', 'Πρώτη συνεδρία full body: τι ακριβώς και πόσο κοστίζει;', 1], ['includes', 'Τι περιλαμβάνει (περιοχές, διάρκεια);'], ['gender', 'Άνδρες, γυναίκες ή και τα δύο;'],
    ['upsell', 'Πακέτο μετά την 1η συνεδρία και τιμή (upsell)'], ['sessions', 'Πόσες συνεδρίες χρειάζεται συνήθως;'], ['ltv', 'Πόσα αφήνει συνολικά ένας πελάτης στο laser;']]],
  ['Για το script', [['pain', 'Πονάει; Μηχάνημα και ψύξη', 1], ['otherAreas', 'Τι λέμε για άλλες περιοχές / θεραπείες;', 1]]],
  ['Νούμερα και στόχοι', [['revenueNow', 'Έσοδα / μήνα σήμερα'], ['revenueGoal', 'Στόχος / μήνα'], ['challenges', 'Οι 3 μεγαλύτερες δυσκολίες', 1], ['pastAds', 'Διαφήμιση στο παρελθόν: τι δούλεψε, τι όχι', 1]]],
  ['Ραντεβού και διαθεσιμότητα', [['within4', 'Νέος πελάτης μέσα σε 1–4 μέρες;'], ['hoursPref', 'Ποιες ώρες για νέους πελάτες;'], ['marks', 'Ποιος σημειώνει ήρθε / δεν ήρθε (ίδια μέρα);'],
    ['cancels', 'Μας ενημερώνουν αμέσως για ακυρώσεις;'], ['frontDesk', 'Ποιος υποδέχεται / απαντά στο τηλέφωνο;']]],
  ['Τεχνικά (AnyDesk)', [['adAccount', 'Ad account: δικό τους ή τρίτου; Ποια κάρτα; (≥ 400 €/μήνα)'], ['bizAccess', 'Πρόσβαση στο Business ID 944457817921055 (σελίδα, leads, ad account)'],
    ['calendar', 'Ποιο Google Calendar; (σύνδεση live)'], ['portalWho', 'Email για το portal (κωδικοί live)']]],
  ['Βίντεο', [['testimonial', 'Ποιος πελάτης μπορεί να μιλήσει σε βίντεο; (το πιο σημαντικό)'], ['videosWho', 'Ποιος στέλνει τα βίντεο και πότε;']]],
  ['Έναρξη', [['campaignStart', 'Ημέρα που ξεκινά η 1η καμπάνια (= αρχή τριμήνου)', 'date'], ['notes', 'Σημειώσεις', 1]]],
];
const OB_CALL_KEYS = OB_CALL_Q.flatMap(([, qs]) => qs.map((q) => q[0]));
function obCallFill(c) {
  const v = ((c && c.clientOnboarding) || {}).call || {};
  $('cf_obcall').innerHTML = `<details class="obcall" open><summary><b>Onboarding call</b> <span class="fhint">γράψε τις απαντήσεις live — αποθηκεύονται με την κλινική</span></summary>
    ${OB_CALL_Q.map(([g, qs]) => `<div class="obcg"><div class="obcgh">${g}</div><div class="fgrid">${qs.map(([k, lb, t]) => `<div class="f"${t === 1 ? ' style="grid-column:1/-1"' : ''}><label for="ob_${k}">${lb}</label>${
      t === 1 ? `<textarea id="ob_${k}" rows="2">${esc(v[k] || '')}</textarea>` : `<input id="ob_${k}"${t === 'date' ? ' type="date"' : ''} value="${esc(v[k] || '')}">`}</div>`).join('')}</div></div>`).join('')}</details>`;
}
const addMonthsISO = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
const obCallRead = () => Object.fromEntries(OB_CALL_KEYS.map((k) => [k, ($('ob_' + k) || {}).value ? $('ob_' + k).value.trim() : '']).filter(([, x]) => x));
let editClinicId = null;
$('btnNewClinic').onclick = () => {
  editClinicId = null; $('clinicFormTitle').textContent = 'Νέα κλινική';
  ['cf_name', 'cf_doctor', 'cf_spec', 'cf_phone', 'cf_address', 'cf_mapUrl', 'cf_followSender', 'cf_email', 'cf_portalEmail', 'cf_fee', 'cf_apptFee', 'cf_sharePct', 'cf_dailyBudget', 'cf_monthlyBudget', 'cf_goalLeads', 'cf_goalSales', 'cf_contractStart', 'cf_contractEnd', 'cf_nextTouch', 'cf_tags', 'cf_contacts', 'cf_sheet', 'cf_metaAd', 'cf_metaSince', 'cf_metaFilter', 'cf_spendShare', 'cf_gcalId', 'cf_script', 'cf_offer', 'cf_machine', 'cf_templates', 'cf_notes'].forEach((i) => { $(i).value = ''; });
  $('cf_dealAmount').value = '3000'; $('cf_dealDate').value = todayISO(); $('cf_dealPlan').value = ''; $('cf_billingModel').value = 'package'; // νέος πελάτης = νέο offer· ρωτάμε πώς πληρώνει
  obCallFill(null);
  $('clinicForm').hidden = false; $('cf_name').focus();
};
$('btnCancelClinic').onclick = () => { $('clinicForm').hidden = true; };
$('btnSaveClinic').onclick = async () => {
  const name = $('cf_name').value.trim();
  if (!name) { toast('Γράψε όνομα κλινικής.'); return; }
  const sheetUrl = $('cf_sheet').value.trim();
  const dealAmount = parseNum($('cf_dealAmount').value) || null, dealPlan = dealAmount ? $('cf_dealPlan').value : null;
  if (dealAmount && !dealPlan) { toast('Πώς πληρώνει; Διάλεξε «όλο μπροστά» ή «3 δόσεις».'); $('cf_dealPlan').focus(); return; }
  const dealDate = dealAmount ? ($('cf_dealDate').value || todayISO()) : null;
  const prevC = editClinicId ? clinicById(editClinicId) : null;
  let dealPaid = prevC && Array.isArray(prevC.dealPaid) ? prevC.dealPaid : [];
  if (!dealAmount) dealPaid = [];
  else if (dealPlan === 'upfront' && (!prevC || prevC.dealPlan !== 'upfront') && !dealPaid.length) dealPaid = [{ n: 1, paidAt: dealDate }]; // «πλήρωσε μπροστά» = εισπράχθηκε
  else if (dealPlan === 'upfront') dealPaid = dealPaid.filter((x) => +x.n === 1);
  const obCall = obCallRead();
  const d = {
    clientOnboarding: { ...((prevC && prevC.clientOnboarding) || {}), call: obCall },
    dealAmount, dealDate, dealPlan, dealPaid,
    name, doctor: $('cf_doctor').value.trim(), specialty: $('cf_spec').value.trim(),
    phone: $('cf_phone').value.trim(), email: $('cf_email').value.trim(), portalEmail: $('cf_portalEmail').value.trim(), fee: parseNum($('cf_fee').value),
    billingModel: $('cf_billingModel').value, apptFee: parseNum($('cf_apptFee').value) || null, sharePct: parseNum($('cf_sharePct').value) || 50, feeFixed: $('cf_feeFixed').checked,
    dailyBudget: parseNum($('cf_dailyBudget').value), monthlyBudget: parseNum($('cf_monthlyBudget').value),
    goalLeads: Math.round(parseNum($('cf_goalLeads').value)), goalSales: Math.round(parseNum($('cf_goalSales').value)),
    contractStart: $('cf_contractStart').value || obCall.campaignStart || null, // η 1η καμπάνια = επίσημη αρχή
    contractEnd: $('cf_contractEnd').value || (!$('cf_contractStart').value && obCall.campaignStart ? addMonthsISO(obCall.campaignStart, 3) : null),
    status: $('cf_status').value, nextTouch: $('cf_nextTouch').value || null,
    tags: $('cf_tags').value.split(',').map((t) => t.trim()).filter(Boolean),
    contacts: $('cf_contacts').value.split('\n').map((ln) => {
      const p = ln.split('|').map((x) => x.trim());
      return p[0] ? { name: p[0], role: p[1] || '', phone: p[2] || '', email: p[3] || '' } : null;
    }).filter(Boolean),
    script: $('cf_script').value.trim(),
    offer: $('cf_offer').value.trim(),
    machine: $('cf_machine').value.trim(),
    gcalId: gcalIdFrom($('cf_gcalId').value),
    address: $('cf_address').value.trim(),
    mapUrl: $('cf_mapUrl').value.trim(),
    followSender: $('cf_followSender').value.trim(),
    templates: $('cf_templates').value.split('\n').map((ln) => {
      const i = ln.indexOf(':'); if (i < 1) return null;
      return { t: ln.slice(0, i).trim(), b: ln.slice(i + 1).trim() };
    }).filter((x) => x && x.t && x.b),
    sheetUrl, sheetId: sheetIdFrom(sheetUrl) || '', metaAdAccount: $('cf_metaAd').value.trim(), metaSince: $('cf_metaSince').value || null, metaFilter: $('cf_metaFilter').value.trim(), spendShare: Math.min(100, Math.max(1, parseNum($('cf_spendShare').value) || 100)), notes: $('cf_notes').value.trim(),
  };
  let saved;
  try {
    if (editClinicId) saved = await data.update('clinics', editClinicId, d);
    else saved = await data.create('clinics', { ...d, createdAt: new Date().toISOString() });
  } catch (e) { toast('Η αποθήκευση απέτυχε: ' + e.message); return; }
  $('clinicForm').hidden = true;
  toast(editClinicId ? 'Η κλινική ενημερώθηκε.' : `Η κλινική «${name}» δημιουργήθηκε.`);
  editClinicId = null;
  await refresh();
  if (d.sheetId && saved) {
    const n = await syncClinic({ ...d, id: saved.id }, true);
    if (n) toast(`Συγχρονίστηκαν ${n} leads από το sheet.`);
  }
  if (d.portalEmail && saved && CONFIG.backend === 'supabase') createPortalAccount(d.portalEmail, saved.id, d.name);
};
/* ===== Φόρμα onboarding (οδηγία 8/12/2026): προσωπικός σύνδεσμος ανά κλινική (clinics.onboarding_token), αμέσως μετά την υπογραφή και την πληρωμή,
   πριν από το Onboarding 1. Οι απαντήσεις είναι πρόχειρο: τις επιβεβαιώνεις στο call και μόνο μετά περνάς διεύθυνση / τηλέφωνο στην καρτέλα. ===== */
const OB_FORM_LABELS = [['legalName', 'Επωνυμία'], ['brandName', 'Διακριτικός τίτλος'], ['vat', 'ΑΦΜ'], ['taxOffice', 'ΔΟΥ'], ['billingAddress', 'Έδρα'], ['invoiceEmail', 'Email τιμολογίων'],
  ['owner', 'Υπεύθυνος'], ['ownerPhone', 'Κινητό υπευθύνου'], ['ownerPhone2', 'Δεύτερο κινητό'], ['contactPrefer', 'Επικοινωνία με'], ['address', 'Διεύθυνση καταστήματος'], ['phone', 'Τηλέφωνο καταστήματος'], ['frontDesk', 'Υποδοχή'],
  ['hours', 'Ωράριο'], ['machines', 'Μηχανήματα laser'], ['slotsPerDay', 'Θέσεις/ημέρα'], ['menSameWeek', 'Άνδρες ίδια εβδομάδα'], ['languages', 'Γλώσσες'], ['bookingSystem', 'Πρόγραμμα κρατήσεων'], ['gcalSync', 'Συνδέεται με Google Calendar'],
  ['laserPrices', 'Τιμές laser'], ['packages', 'Πακέτα'], ['otherTreatments', 'Άλλες θεραπείες'], ['revenueNow', 'Έσοδα/μήνα σήμερα'], ['revenueGoal', 'Στόχος/μήνα'], ['challenges', '3 δυσκολίες'],
  ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['adAccount', 'Ad account'], ['portalPerson', 'Σημειώνει στο portal'], ['portalEmail', 'Email portal'], ['notes', 'Σημειώσεις']];
const obFormUrl = (c) => (c.onboardingToken ? location.origin + '/onboarding/?k=' + c.onboardingToken : '');
function obFormBox(c) {
  const ob = c.clientOnboarding || {}, f = ob.form || {}, files = (Array.isArray(c.files) ? c.files : []).filter((x) => x.kind === 'onboarding');
  const filled = OB_FORM_LABELS.filter(([k]) => f[k]);
  const status = ob.formAt ? `<span class="chip won">✓ Συμπληρώθηκε ${new Date(ob.formAt).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}</span>`
    : filled.length ? `<span class="chip think">Σε εξέλιξη · ${filled.length}/${OB_FORM_LABELS.length} πεδία</span>` : ob.formMailAt ? '<span class="chip plain">Στάλθηκε, δεν έχει ανοίξει</span>' : '';
  return `<div class="scriptbox" style="margin-bottom:10px"><b>Φόρμα onboarding</b> ${status}
    <div class="tmplrow" style="margin-top:6px">
      <button class="btn small${ob.formMailAt ? '' : ' primary'}" data-obform-mail="${c.id}" title="Στέλνει στον πελάτη email με τον σύνδεσμο της φόρμας">✉ Αποστολή φόρμας${ob.formMailAt ? ' ✓' : ''}</button>
      <button class="btn small" data-obform-copy="${c.id}" title="Αντιγραφή συνδέσμου (για Viber / WhatsApp)">Αντιγραφή συνδέσμου</button>
      ${c.onboardingToken ? `<a class="btn small" href="${esc(obFormUrl(c))}" target="_blank" rel="noopener">Άνοιγμα ↗</a>` : ''}
      ${filled.length && (f.address || f.phone) ? `<button class="btn small" data-obform-apply="${c.id}" title="Περνά διεύθυνση, τηλέφωνο και email τιμολογίων στα στοιχεία της κλινικής">Πέρασμα στην καρτέλα</button>` : ''}
    </div>
    ${filled.length ? `<details style="margin-top:8px"><summary class="tmeta" style="cursor:pointer">Απαντήσεις (${filled.length})${files.length ? ' · ' + files.length + ' αρχεία στα «Έγγραφα»' : ''}</summary>
      <div class="obanswers">${filled.map(([k, lb]) => `<div><span>${lb}</span><span>${esc(f[k])}</span></div>`).join('')}</div></details>` : ''}
    ${(() => { const cv = ob.call || {}; const rows = OB_CALL_Q.flatMap(([, qs]) => qs).filter(([k]) => cv[k]); return rows.length
      ? `<details style="margin-top:8px"><summary class="tmeta" style="cursor:pointer">Απαντήσεις onboarding call (${rows.length})</summary><div class="obanswers">${rows.map(([k, lb]) => `<div><span>${esc(lb)}</span><span>${esc(cv[k])}</span></div>`).join('')}</div></details>`
      : `<div style="margin-top:8px"><button class="btn small" data-act="cledit">Onboarding call — γράψε τις απαντήσεις</button></div>`; })()}
    <span class="fhint">Στείλ’ τη μόλις υπογράψει και πληρώσει, πριν από το onboarding call. Ό,τι γράψει είναι πρόχειρο — επιβεβαίωσέ το στο call.</span></div>`;
}
async function obEnsureToken(c) {
  if (c.onboardingToken) return c.onboardingToken;
  const a = new Uint8Array(24); crypto.getRandomValues(a);
  const t = [...a].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 32);
  await data.update('clinics', c.id, { onboardingToken: t }); c.onboardingToken = t; return t;
}
document.addEventListener('click', async (e) => {
  const cp = e.target.closest('[data-obform-copy]'), ml = e.target.closest('[data-obform-mail]'), ap = e.target.closest('[data-obform-apply]');
  if (!cp && !ml && !ap) return;
  const c = clinicById((cp || ml || ap).dataset.obformCopy || (cp || ml || ap).dataset.obformMail || (cp || ml || ap).dataset.obformApply); if (!c) return;
  try {
    if (ap) {
      const f = (c.clientOnboarding || {}).form || {};
      await data.update('clinics', c.id, { ...(f.address ? { address: f.address } : {}), ...(f.phone ? { phone: f.phone } : {}), ...(f.invoiceEmail && !c.email ? { email: f.invoiceEmail } : {}) });
      toast('Διεύθυνση και τηλέφωνο πέρασαν στην καρτέλα ✓'); await refresh(); return;
    }
    await obEnsureToken(c);
    if (cp) { await navigator.clipboard.writeText(obFormUrl(c)); toast('Ο σύνδεσμος αντιγράφηκε ✓'); await refresh(); return; }
    const to = c.email || c.portalEmail; if (!to) { toast('Βάλε πρώτα το email της κλινικής στην καρτέλα της.'); return; }
    if (ml.dataset.sure !== '1') { ml.dataset.sure = '1'; ml.textContent = 'Σίγουρα; → ' + to; setTimeout(() => { ml.dataset.sure = ''; ml.textContent = '✉ Αποστολή φόρμας'; }, 3500); return; }
    ml.disabled = true;
    await sendEmail(gcalClient(), { to, ...onboardingFormEmail({ clinicName: c.name, url: obFormUrl(c) }) });
    await data.update('clinics', c.id, { clientOnboarding: { ...(c.clientOnboarding || {}), formMailAt: new Date().toISOString() } });
    toast('Η φόρμα στάλθηκε στο ' + to + ' ✓'); await refresh();
  } catch (err) { toast('Αποτυχία: ' + err.message); if (ml) { ml.disabled = false; ml.dataset.sure = ''; ml.textContent = '✉ Αποστολή φόρμας'; } }
});
/* Οδηγίες βίντεο: ο σύνδεσμος Drive της κλινικής αποθηκεύεται στο onboarding.videoDrive· το email φεύγει με το πρότυπο videoEmail. */
const VIDEO_SAMPLES = []; // [{ label: 'Όνομα κλινικής · θεραπεία', url: 'https://…' }] — βίντεο σημερινών πελατών ως δείγματα
document.addEventListener('change', async (e) => {
  const i = e.target.closest('[data-vdrive]'); if (!i) return;
  const c = clinicById(i.dataset.vdrive); if (!c) return;
  const v = i.value.trim();
  if (v && !/^https:\/\/(drive|docs)\.google\.com\//.test(v)) { toast('Ο σύνδεσμος πρέπει να είναι φάκελος Google Drive (https://drive.google.com/…).'); return; }
  try { await data.update('clinics', c.id, { onboarding: { ...(c.onboarding || {}), videoDrive: v } }); toast('Ο σύνδεσμος Drive αποθηκεύτηκε ✓'); await refresh(); } catch (err) { toast('Δεν αποθηκεύτηκε: ' + err.message); }
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-vmail]'); if (!b) return;
  const c = clinicById(b.dataset.vmail); if (!c) return;
  const to = c.email || c.portalEmail, drive = (c.onboarding || {}).videoDrive;
  if (!drive) { toast('Κόλλησε πρώτα τον σύνδεσμο του φακέλου Drive της κλινικής.'); return; }
  if (!to) { toast('Βάλε πρώτα το email της κλινικής στην καρτέλα της.'); return; }
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Σίγουρα; Θα σταλεί στο ' + to; setTimeout(() => { b.dataset.sure = ''; b.textContent = '✉ Οδηγίες βίντεο'; }, 3500); return; }
  b.disabled = true;
  try {
    await sendEmail(gcalClient(), { to, ...videoEmail({ clinicName: c.name, driveUrl: drive, samples: VIDEO_SAMPLES }) });
    await data.update('clinics', c.id, { onboarding: { ...(c.onboarding || {}), videoMail: true } });
    toast('Οι οδηγίες βίντεο στάλθηκαν στο ' + to + ' ✓'); await refresh();
  } catch (err) { toast('Δεν στάλθηκε: ' + err.message); b.disabled = false; b.dataset.sure = ''; b.textContent = '✉ Οδηγίες βίντεο'; }
});
/* Email έναρξης: μετά την υπογραφή και την πληρωμή, πριν από το onboarding call (πρότυπο startEmail). */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-startmail]'); if (!b) return;
  const c = clinicById(b.dataset.startmail); if (!c) return;
  const to = c.email || c.portalEmail; if (!to) { toast('Βάλε πρώτα το email της κλινικής στην καρτέλα της.'); return; }
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Σίγουρα; Θα σταλεί στο ' + to; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Email έναρξης'; }, 3500); return; }
  b.disabled = true;
  try {
    await sendEmail(gcalClient(), { to, ...startEmail({ clinicName: c.name }) });
    await data.update('clinics', c.id, { onboarding: { ...(c.onboarding || {}), startMail: true } });
    toast('Το email έναρξης στάλθηκε στο ' + to + ' ✓'); await refresh();
  } catch (err) { toast('Δεν στάλθηκε: ' + err.message); b.disabled = false; b.dataset.sure = ''; b.textContent = 'Email έναρξης'; }
});
/* Ο πελάτης ξέχασε τον κωδικό του: νέος κωδικός (ο παλιός παύει), email στον πελάτη και αντίγραφο στο clipboard. */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pwreset]'); if (!b) return;
  const c = clinicById(b.dataset.pwreset); if (!c) return;
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Σίγουρα; Ο παλιός κωδικός θα πάψει να ισχύει'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Νέος κωδικός portal'; }, 3500); return; }
  b.disabled = true;
  try {
    const res = await callFunction('create-client', { action: 'reset', clinicId: c.id, email: c.portalEmail });
    const portalUrl = location.origin + '/client-portal/';
    try { await navigator.clipboard.writeText(`Astra Client Portal\n${portalUrl}\nEmail: ${res.email}\nΚωδικός: ${res.password}`); } catch { /* ok */ }
    try { await sendEmail(gcalClient(), { to: res.email, ...welcomeEmail({ clinicName: c.name, email: res.email, password: res.password, portalUrl, reset: true }) }); toast('Νέος κωδικός: στάλθηκε με email στον πελάτη και αντιγράφηκε ✓'); }
    catch (err) { toast('Νέος κωδικός ΟΚ, αλλά το email δεν στάλθηκε (' + err.message + ') — τα στοιχεία είναι στο clipboard.'); }
  } catch (err) { toast('Δεν άλλαξε ο κωδικός: ' + err.message); }
  b.disabled = false; b.dataset.sure = ''; b.textContent = 'Νέος κωδικός portal';
});
/* Λογαριασμός Client Portal μέσω edge function (μόνο ομάδα). */
async function createPortalAccount(email, clinicId, clinicName) {
  let res;
  try {
    res = await callFunction('create-client', { email, clinicId, clinicName });
  } catch (e) {
    if (String(e.message).includes('already')) toast('Υπάρχει ήδη λογαριασμός με αυτό το email.');
    else toast('Ο λογαριασμός portal δεν δημιουργήθηκε: ' + e.message);
    return;
  }
  const portalUrl = location.origin + '/client-portal/';
  const creds = `Astra Client Portal\n${portalUrl}\nEmail: ${res.email}\nΚωδικός: ${res.password}`;
  try { await navigator.clipboard.writeText(creds); } catch { /* ok */ }
  // Αυτόματο email καλωσορίσματος με τα στοιχεία σύνδεσης (Gmail της ομάδας)
  try {
    await sendEmail(gcalClient(), { to: res.email, ...welcomeEmail({ clinicName, email: res.email, password: res.password, portalUrl }) });
    toast('Λογαριασμός δημιουργήθηκε και στάλθηκε email καλωσορίσματος στον πελάτη ✓');
  } catch (e) {
    toast('Λογαριασμός ΟΚ, αλλά το email δεν στάλθηκε (' + e.message + ') — τα στοιχεία είναι στο clipboard.');
  }
}
function goalBar(label, cur, goal) {
  if (!goal) return '';
  const pct = Math.min(100, Math.round(100 * cur / goal));
  return `<div class="goal"><span>${label}</span><span class="bar"><i class="${pct >= 100 ? 'ok' : ''}" style="width:${pct}%"></i></span><b>${cur}/${goal}</b></div>`;
}
const CLINIC_STATUS = { prospect: ['Υποψήφιος', 'neo'], active: ['Ενεργός', 'won'], paused: ['Σε παύση', 'epik'], ended: ['Ολοκληρώθηκε', 'plain'] };
const CLOG_TYPES = { note: 'Σημείωση', call: 'Κλήση', meeting: 'Meeting', decision: 'Απόφαση' };
/* Health score πελάτη: r/y/g + λόγοι. */
function clinicHealth(c) {
  const mk = nowMonth();
  const reasons = [];
  let level = 'g';
  const bump = (lv, why) => { reasons.push(why); if (lv === 'r' || level === 'r') level = 'r'; else level = 'y'; };
  const d = contractDays(c);
  if (d !== null && d < 0) bump('r', 'Συμβόλαιο ληγμένο');
  else if (d !== null && d <= 30) bump('y', 'Συμβόλαιο λήγει σε ' + d + 'μ');
  const st = computeStats(mk, c);
  if (st.spend > 100 && st.roas < 1 && st.leads > 0) bump('r', 'ROAS ' + st.roas.toFixed(2) + '× αυτόν τον μήνα');
  if (+c.monthlyBudget > 0 && st.spend > +c.monthlyBudget) bump('y', 'Υπέρβαση budget');
  if (c.sheetId && c.lastSync && Date.now() - new Date(c.lastSync).getTime() > 7 * 86400000) bump('y', 'Sync leads πάνω από 7 μέρες');
  const stale = S.leads.filter((l) => l.clinicId === c.id && ['noans', 'epik', 'think', 'rv', 'noshow', 'cancel', 'show'].includes(l.status) && (!l.nextAction || l.nextAction < todayISO()));
  if (stale.length > 5) bump('y', stale.length + ' leads χωρίς προγραμματισμένη ενέργεια');
  if (c.status === 'paused') bump('y', 'Σε παύση');
  if (!reasons.length) reasons.push('Όλα καλά');
  return { level, reasons };
}
async function addClientLog(clinicId, type, body) {
  await data.create('client_log', { clinicId, at: new Date().toISOString(), by: userEmail(), type, body }, 'cl' + uid());
}
function contractDays(c) {
  if (!c.contractEnd) return null;
  return Math.ceil((new Date(c.contractEnd).getTime() - Date.now()) / 86400000);
}
function contractMeta(c) {
  const d = contractDays(c);
  if (d === null) return '';
  const dt = new Date(c.contractEnd).toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: '2-digit' });
  if (d < 0) return ` · <span class="neg">Συμβόλαιο έληξε ${dt}</span>`;
  if (d <= 30) return ` · <span class="neg">Συμβόλαιο έως ${dt} (${d}μ)</span>`;
  return ' · Συμβόλαιο έως ' + dt;
}
function openClinicEdit(id) {
  const c = clinicById(id); if (!c) return;
  showTab('clinics');
  editClinicId = id; $('clinicFormTitle').textContent = 'Επεξεργασία κλινικής';
  obCallFill(c);
  $('cf_name').value = c.name || ''; $('cf_doctor').value = c.doctor || ''; $('cf_spec').value = c.specialty || '';
  $('cf_dealAmount').value = c.dealAmount || ''; $('cf_dealDate').value = c.dealDate || ''; $('cf_dealPlan').value = c.dealPlan || '';
  $('cf_phone').value = c.phone || ''; $('cf_email').value = c.email || ''; $('cf_portalEmail').value = c.portalEmail || ''; $('cf_fee').value = c.fee || '';
  $('cf_billingModel').value = c.billingModel || 'appointment'; $('cf_apptFee').value = c.apptFee || ''; $('cf_sharePct').value = c.sharePct ?? 50; $('cf_feeFixed').checked = !!c.feeFixed;
  $('cf_dailyBudget').value = c.dailyBudget || ''; $('cf_monthlyBudget').value = c.monthlyBudget || '';
  $('cf_goalLeads').value = c.goalLeads || ''; $('cf_goalSales').value = c.goalSales || '';
  $('cf_contractStart').value = c.contractStart || ''; $('cf_contractEnd').value = c.contractEnd || '';
  $('cf_status').value = c.status || 'active'; $('cf_nextTouch').value = c.nextTouch || '';
  $('cf_tags').value = (Array.isArray(c.tags) ? c.tags : []).join(', ');
  $('cf_contacts').value = (Array.isArray(c.contacts) ? c.contacts : []).map((x) => [x.name, x.role, x.phone, x.email].join(' | ')).join('\n');
  $('cf_script').value = c.script || '';
  $('cf_offer').value = c.offer || '';
  $('cf_machine').value = c.machine || '';
  $('cf_gcalId').value = c.gcalId || '';
  $('cf_address').value = c.address || '';
  $('cf_mapUrl').value = c.mapUrl || '';
  $('cf_followSender').value = c.followSender || '';
  $('cf_templates').value = (Array.isArray(c.templates) ? c.templates : []).map((t) => t.t + ': ' + t.b).join('\n');
  $('cf_sheet').value = c.sheetUrl || ''; $('cf_metaAd').value = c.metaAdAccount || ''; $('cf_metaSince').value = c.metaSince || ''; $('cf_metaFilter').value = c.metaFilter || ''; $('cf_spendShare').value = c.spendShare && +c.spendShare !== 100 ? c.spendShare : ''; $('cf_notes').value = c.notes || '';
  $('clinicForm').hidden = false; window.scrollTo({ top: 0 });
}
let confirmDelete = null;
let clinicFilter = 'active'; // οι Κλινικές ανοίγουν πάντα στις ενεργές (16/12/2026)· «Όλες» = data-cf ''
$('clinicFilters').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cf]'); if (!b) return;
  clinicFilter = b.dataset.cf; renderClinics();
});
function renderClinics() {
  const counts = {};
  S.clinics.forEach((c) => { const k = c.status || 'active'; counts[k] = (counts[k] || 0) + 1; });
  $('clinicFilters').innerHTML = [['', 'Όλες (' + S.clinics.filter((c) => !isEnded(c)).length + ')', 'plain'], ...Object.entries(CLINIC_STATUS).map(([k, [lb, cls]]) => [k, lb + ' (' + (counts[k] || 0) + ')', cls])]
    .map(([k, lb, cls]) => `<button class="chip ${cls}" data-cf="${k}" style="border:none;cursor:pointer;${clinicFilter === k ? 'outline:2px solid var(--bronze);outline-offset:1px' : ''}">${lb}</button>`).join('');
  const el = $('clinicList');
  if (!S.clinics.length) {
    el.innerHTML = '<div class="card empty" style="grid-column:1/-1"><div class="big">Καμία κλινική ακόμα</div>Πάτησε «Νέα κλινική», δώσε όνομα και (όταν ετοιμαστεί) το Google Sheet των leads — από εκεί και πέρα όλα ρέουν αυτόματα.</div>';
    return;
  }
  const mk = nowMonth();
  const list = clinicFilter ? S.clinics.filter((c) => (c.status || 'active') === clinicFilter) : S.clinics.filter((c) => !isEnded(c));
  el.innerHTML = list.map((c) => {
    const ls = S.leads.filter((l) => l.clinicId === c.id);
    const lsM = ls.filter((l) => monthKey(l.createdTime) === mk);
    const won = ls.filter((l) => l.status === 'won');
    const wonM = won.filter((l) => monthKey(l.saleDate || l.createdTime) === mk);
    const rev = ls.filter(isPaying).reduce((s, l) => s + (+l.amount || 0), 0);
    const astra = sumFees(c, ls.filter(isBooked)); // αμοιβή Astra: ανά ραντεβού που έγινε
    const sh = shareOf(c), spendMine = S.camps.filter((x) => x.clinicId === c.id).reduce((s, x) => s + (+x.spend || 0), 0);
    const sync = c.lastSync ? new Date(c.lastSync).toLocaleDateString('el-GR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
    const del = confirmDelete === c.id;
    return `<div class="card cliniccard" data-id="${c.id}">
      <div><h3 data-act="view" style="cursor:pointer"><span class="hdot ${clinicHealth(c).level}" title="${esc(clinicHealth(c).reasons.join(' · '))}"></span>${esc(c.name)} ›</h3>
      <div class="spec">${(() => { const st = CLINIC_STATUS[c.status || 'active']; return `<span class="chip ${st[1]}" style="font-size:10.5px;padding:1px 8px">${st[0]}</span> `; })()}${esc([c.specialty, c.doctor].filter(Boolean).join(' · '))}${(Array.isArray(c.tags) && c.tags.length) ? '<br>' + c.tags.map((t) => `<span class="tagchip">${esc(t)}</span>`).join('') : ''}</div></div>
      <div class="stats">
        <div><b>${ls.length}</b><i>Leads</i></div>
        <div><b>${ls.filter((l) => ['rv', 'noshow', 'cancel', 'show'].includes(l.status)).length}</b><i>Ραντεβού</i></div>
        <div><b>${won.length}</b><i>Πελάτες</i></div>
        <div><b>${eur(rev)}</b><i>Έσοδα</i></div>
        <div><b>${eur(astra)}</b><i>Έσοδα Astra</i></div>
        ${sh < 1 ? `<div><b>${eur(spendMine)}</b><i>Έξοδα</i></div><div><b>${eur(spendMine / sh)}</b><i>Ad spend σύνολο</i></div><div><b class="${astra - spendMine >= 0 ? 'pos' : 'neg'}">${eur(astra - spendMine)}</b><i>Κέρδος Astra</i></div>` : ''}
      </div>
      ${goalBar('Leads', lsM.length, c.goalLeads)}${goalBar('Πωλήσεις', wonM.length, c.goalSales)}
      ${(() => { const st = obState(c); const done = st.filter((x) => x[2]).length; return done < st.length ? goalBar('Setup', done, st.length) : ''; })()}
      <div class="meta">${c.fee ? 'Αμοιβή ' + eur(c.fee) + '/μήνα' : 'Χωρίς αμοιβή'}${c.sheetId ? (sync ? ' · Sync ' + sync : ' · Sheet συνδεδεμένο') : ' · Χωρίς sheet'}${sheetPulse(c)}${contractMeta(c)}</div>
      <div class="foot">
        <button class="btn small primary" data-act="view">Άνοιγμα</button>
        ${contractDays(c) !== null && contractDays(c) <= 45 ? '<button class="btn small" data-act="renew" title="Μετάθεση λήξης +12 μήνες">Ανανέωση +12μ</button>' : ''}
        ${c.sheetId ? '<button class="btn small" data-act="sync">⟳ Συγχρονισμός</button>' : ''}
        <button class="btn small" data-act="csv" title="Εισαγωγή leads από αρχείο CSV">CSV</button>
        <button class="btn small" data-act="setup" title="Onboarding checklist">Setup</button>
        <button class="btn small" data-act="edit">Επεξεργασία</button>
        ${del ? '<button class="btn small danger" data-act="del2">Σίγουρα διαγραφή;</button><button class="btn small" data-act="delno">Όχι</button>'
              : '<button class="btn small danger" data-act="del">Διαγραφή</button>'}
      </div></div>`;
  }).join('');
}
$('clinicList').addEventListener('click', async (e) => {
  const b = e.target.closest('button, h3[data-act]'); if (!b) return;
  const id = b.closest('.cliniccard').dataset.id; const c = clinicById(id); if (!c) return;
  const act = b.dataset.act;
  if (act === 'sync') {
    b.disabled = true; b.textContent = 'Συγχρονισμός…';
    const n = await syncClinic(c, false);
    b.disabled = false; b.textContent = '⟳ Συγχρονισμός';
    if (n >= 0) toast(n ? `Συγχρονίστηκαν ${n} νέα leads για «${c.name}».` : 'Κανένα νέο lead — όλα ενημερωμένα.');
  }
  if (act === 'csv') { csvClinicId = id; $('csvFile').click(); }
  if (act === 'setup') openObModal(id);
  if (act === 'renew') {
    const base = c.contractEnd && new Date(c.contractEnd) > new Date() ? new Date(c.contractEnd) : new Date();
    base.setFullYear(base.getFullYear() + 1);
    try { await data.update('clinics', id, { contractEnd: isoDate(base) }); toast('Το συμβόλαιο ανανεώθηκε έως ' + base.toLocaleDateString('el-GR')); await refresh(); }
    catch (err) { toast('Αποτυχία: ' + err.message); }
  }
  if (act === 'view') { showClinic(id); return; }
  if (act === 'edit') { openClinicEdit(id); }

  if (act === 'del') { confirmDelete = id; renderClinics(); }
  if (act === 'delno') { confirmDelete = null; renderClinics(); }
  if (act === 'del2') {
    confirmDelete = null;
    try {
      await trashRemove('clinics', id);
      let msg = 'Η κλινική μπήκε στον κάδο (Ρυθμίσεις) — τα leads της παραμένουν.';
      if (CONFIG.backend === 'supabase') {
        try {
          const r = await callFunction('create-client', { action: 'delete', clinicId: id });
          if (r.deleted) msg += ` Διαγράφηκε και ο λογαριασμός portal του πελάτη (${r.deleted}).`;
        } catch (e) { msg += ' (Ο λογαριασμός portal δεν διαγράφηκε: ' + e.message + ')'; }
      }
      toast(msg);
      await refresh();
    }
    catch (err) { toast('Η διαγραφή απέτυχε: ' + err.message); }
  }
});
$('btnSyncAll').onclick = async () => {
  const withSheet = S.clinics.filter((c) => c.sheetId);
  if (!withSheet.length) { toast('Καμία κλινική με συνδεδεμένο sheet ακόμα.'); return; }
  let tot = 0; for (const c of withSheet) tot += await syncClinic(c, true);
  toast(tot ? `Συγχρονίστηκαν ${tot} νέα leads συνολικά.` : 'Όλα ενημερωμένα — κανένα νέο lead.');
};

/* ============ CLINIC DETAIL (χώρος πελάτη) ============ */
let currentClinicId = null;
let clSub = 'overview';
let clAll = false; // σελίδα κλινικής · Επισκόπηση: στατιστικά από την αρχή αντί για τον τρέχοντα μήνα
const CL_SUBS = [['overview', 'Επισκόπηση'], ['crm', 'Ιστορικό & Επαφές'], ['leads', 'Leads'], ['archive', 'Αρχείο leads'], ['rebook', 'Rebooks'], ['calendar', 'Ημερολόγιο'], ['stats', 'Στατιστικά'], ['money', 'Έσοδα & Έξοδα'], ['docs', 'Έγγραφα']];
function showClinic(id, sub) {
  currentClinicId = id;
  if (sub) clSub = sub;
  activeTab = 'clinic';
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.remove('on'));
  document.querySelectorAll('#mtabbar button[data-tab]').forEach((b) => b.classList.remove('on'));
  TABS.forEach((x) => { $('tab-' + x).hidden = true; });
  $('tab-clinic').hidden = false;
  const c = clinicById(id);
  $('mtopTitle').textContent = c ? c.name : 'Κλινική';
  if (history.replaceState) history.replaceState(null, '', '#clinics');
  window.scrollTo({ top: 0 });
  renderClinicView();
}
function clinicLeads(c) { return S.leads.filter((l) => l.clinicId === c.id); }
function renderClinicView() {
  const c = clinicById(currentClinicId);
  const el = $('clinicView');
  if (!c) { el.innerHTML = '<div class="card empty">Η κλινική δεν βρέθηκε.</div>'; return; }
  const ls = clinicLeads(c);
  const sNow = computeStats(nowMonth(), c);
  const head = `
    <button class="clback" data-act="back">‹ Κλινικές</button>
    <div class="clhead">
      <div>
        <h2><span class="hdot ${clinicHealth(c).level}" title="${esc(clinicHealth(c).reasons.join(' · '))}"></span>${esc(c.name)} <span class="chip ${CLINIC_STATUS[c.status || 'active'][1]}" style="vertical-align:4px">${CLINIC_STATUS[c.status || 'active'][0]}</span></h2>
        <div class="meta">${esc([c.specialty, c.doctor, c.phone].filter(Boolean).join(' · '))}${contractMeta(c)}${c.nextTouch ? ` · <b>Επόμενη επαφή: ${new Date(c.nextTouch).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}</b>` : ''}${(+c.dailyBudget || +c.monthlyBudget) ? ' · Budget ' + [+c.dailyBudget ? eur(+c.dailyBudget) + '/ημ' : null, +c.monthlyBudget ? eur(+c.monthlyBudget) + '/μήνα' : null].filter(Boolean).join(' · ') : ''}</div>
      </div>
      <div class="acts">
        ${c.sheetId ? '<button class="btn small" data-act="clsync">⟳ Συγχρονισμός</button>' : ''}
        <button class="btn small" data-act="clnewlead">+ Lead</button>
        <button class="btn small" data-act="clsepa">${c.sepaStatus === 'active' ? 'SEPA ✓' : 'Σύνδεσμος SEPA'}</button>
        <button class="btn small" data-act="clsetup">Setup</button>
        <button class="btn small" data-act="cledit">Επεξεργασία</button>
      </div>
    </div>
    <div class="clsubs">${CL_SUBS.filter(([k]) => k !== 'rebook' || rebookRows(c).length).map(([k, lb]) => `<button data-clsub="${k}" class="${clSub === k ? 'on' : ''}">${lb}</button>`).join('')}</div>`;
  let body = '';
  if (clSub === 'overview') {
    const sV = clAll ? computeStats(null, c) : sNow, per = clAll ? 'από την αρχή' : mLabel(nowMonth());
    const inPer = (l) => clAll || monthKey(billDate(l)) === nowMonth();
    const won = ls.filter((l) => l.status === 'won');
    const revAll = ls.filter(isPaying).reduce((s, l) => s + (+l.amount || 0), 0);
    body = `<div class="filters" style="margin-bottom:12px"><button class="btn small ${clAll ? '' : 'primary'}" data-act="clmonth">Αυτός ο μήνας</button><button class="btn small ${clAll ? 'primary' : ''}" data-act="clall">Από την αρχή</button></div>
      <div class="tiles section">
        <div class="tile"><div class="lb">Leads · ${per}</div><div class="v">${sV.leads}</div><div class="d">${ls.length} συνολικά</div></div>
        <div class="tile"><div class="lb">Ραντεβού</div><div class="v">${sV.rv}</div><div class="d">${sV.shows} ήρθαν</div></div>
        <div class="tile"><div class="lb">Πωλήσεις</div><div class="v">${sV.sales}</div><div class="d">${won.length} συνολικά</div></div>
        <div class="tile"><div class="lb">${clAll ? 'Έσοδα κλινικής' : 'Έσοδα μήνα'}</div><div class="v">${eur(sV.revenue)}</div><div class="d">${eur(revAll)} συνολικά</div></div>
        ${(() => { const bk = ls.filter(isBooked); const bkM = bk.filter(inPer); return `<div class="tile"><div class="lb">Έσοδα Astra</div><div class="v pos">${eur(sumFees(c, bkM))}</div><div class="d">${eur(sumFees(c, bk))} συνολικά · ${feeBreakdown(c, bkM) || '0 ραντεβού που έγιναν'}</div></div>`; })()}
        ${shareOf(c) < 1 ? `<div class="tile"><div class="lb">Έξοδα Astra</div><div class="v neg">${eur(sV.spend)}</div><div class="d">${Math.round(shareOf(c) * 100)}% του ad spend</div></div>
        <div class="tile"><div class="lb">Ad spend σύνολο</div><div class="v">${eur(sV.spend / shareOf(c))}</div><div class="d">όλη η δαπάνη Meta · ${per}</div></div>
        ${(() => { const bkM = ls.filter(isBooked).filter(inPer); const pr = sumFees(c, bkM) - sV.spend; return `<div class="tile"><div class="lb">Κέρδος Astra</div><div class="v ${pr >= 0 ? 'pos' : 'neg'}">${eur(pr)}</div><div class="d">έσοδα Astra − έξοδα · ${per}</div></div>`; })()}`
        : `<div class="tile"><div class="lb">Ad spend</div><div class="v ${!clAll && +c.monthlyBudget && sV.spend > +c.monthlyBudget ? 'neg' : ''}">${eur(sV.spend)}</div><div class="d">${!clAll && +c.monthlyBudget ? Math.round(100 * sV.spend / +c.monthlyBudget) + '% του budget ' + eur(+c.monthlyBudget) : (sV.cpl ? 'CPL ' + eur(sV.cpl) : '—')}</div></div>`}
        ${(() => { const sp = speedToLead(c.id); return sp ? `<div class="tile"><div class="lb">1η ενέργεια (μ.ό.)</div><div class="v ${sp.avg <= 30 ? 'pos' : sp.avg > 240 ? 'neg' : ''}">${fmtMins(sp.avg)}</div><div class="d">${sp.n} leads · 30 ημέρες</div></div>` : ''; })()}
        <div class="tile"><div class="lb">Κόστος / Lead</div><div class="v">${sV.cpl ? eur(sV.cpl) : '—'}</div><div class="d">δαπάνη ÷ ενδιαφερόμενοι</div></div>
        <div class="tile"><div class="lb">Κόστος / Ραντεβού</div><div class="v">${sV.rv && sV.spend ? eur(sV.spend / sV.rv) : '—'}</div><div class="d">δαπάνη ÷ ραντεβού</div></div>
        <div class="tile"><div class="lb">ROAS</div><div class="v ${sV.spend > 0 ? (sV.roas >= 2 ? 'pos' : sV.roas < 1 ? 'neg' : '') : ''}">${sV.spend > 0 ? sV.roas.toFixed(2) + '×' : '—'}</div><div class="d">έσοδα ÷ δαπάνη</div></div>
      </div>
      ${(c.goalLeads || c.goalSales) ? `<div class="card" style="padding:14px 16px;margin-bottom:20px">${goalBar('Leads μήνα', sNow.leads, c.goalLeads)}${goalBar('Πωλήσεις μήνα', sNow.sales, c.goalSales)}</div>` : ''}
      <div class="pill-row">${ls.length ? funnelHTML(ls) : ''}</div>
      ${(() => { const xs = upsOf((u) => u.clinicId === c.id); return xs.length ? `<p><span class="chip won" title="Επιπλέον αγορές ασθενών που φέραμε, μετά το πρώτο ραντεβού">Upsells · ${xs.length} · ${eur(upsSum(xs))}</span> <span class="tmeta">αυτόν τον μήνα ${eur(upsSum(xs.filter((u) => String(u.saleDate).slice(0, 7) === nowMonth())))}</span></p>` : ''; })()}
      ${c.billingModel === 'package' && CONFIG.backend === 'supabase' ? `<p><button class="btn small" data-startmail="${c.id}" title="Μετά την υπογραφή και την πληρωμή: τι θα γίνει στο onboarding call και τι να έχουν έτοιμο (AnyDesk, Google, Facebook)">Email έναρξης${(c.onboarding || {}).startMail ? ' ✓ στάλθηκε' : ''}</button> <span class="tmeta">προς ${esc(c.email || c.portalEmail || '— βάλε email στην καρτέλα')}</span></p>` : ''}
      ${c.billingModel === 'package' && CONFIG.backend === 'supabase' ? obFormBox(c) : ''}
      ${c.billingModel === 'package' && CONFIG.backend === 'supabase' ? `<div class="scriptbox" style="margin-bottom:10px"><b>Βίντεο για τις διαφημίσεις</b>
        <div class="tmplrow" style="margin-top:6px"><input data-vdrive="${c.id}" placeholder="Σύνδεσμος φακέλου Google Drive της κλινικής" value="${esc((c.onboarding || {}).videoDrive || '')}" style="flex:1;min-width:200px"><button class="btn small" data-vmail="${c.id}" title="Στέλνει τις οδηγίες για τα βίντεο (μέσα στο email και σε PDF) μαζί με τον φάκελο Drive όπου τα ανεβάζουν">✉ Οδηγίες βίντεο${(c.onboarding || {}).videoMail ? ' ✓ στάλθηκαν' : ''}</button></div>
        <span class="fhint">Φτιάξε έναν φάκελο στο Drive για την κλινική, δώσ’ του «Όποιος έχει τον σύνδεσμο μπορεί να επεξεργαστεί» και κόλλησε εδώ τον σύνδεσμο.</span></div>` : ''}
      ${c.portalEmail && CONFIG.backend === 'supabase' ? `<p><span class="tmeta">Portal: ${esc(c.portalEmail)}</span> <button class="btn small" data-pwreset="${c.id}" title="Ο πελάτης ξέχασε τον κωδικό: βγαίνει καινούριος και του στέλνεται με email">Νέος κωδικός portal</button></p>` : ''}
      ${c.dealAmount != null || c.calConnected ? `<p><span class="chip ${c.calConnected ? 'show' : 'lost'}">${c.calConnected ? '✓ Ημερολόγιο συνδεδεμένο — βλέπουμε τις ελεύθερες ώρες' : 'Ημερολόγιο: δεν έχει συνδεθεί ακόμη από το portal'}</span></p>` : ''}
      ${c.gcalId ? `<p><a class="btn small" href="${gcalEmbedUrl(c.gcalId)}" target="_blank" rel="noopener">📅 Διαθεσιμότητα γιατρού (Google Calendar)</a></p>` : ''}
      ${c.script ? `<div class="scriptbox" style="max-width:640px"><b>Σενάριο κλήσης</b>${esc(c.script)}</div>` : ''}`;
  }
  if (clSub === 'leads') {
    const sorted = [...ls].sort((a, b) => String(b.createdTime || '').localeCompare(String(a.createdTime || '')));
    body = sorted.length
      ? `<div class="card tablewrap">${leadTableHTML(sorted)}</div>`
      : '<div class="card empty"><div class="big">Κανένα lead ακόμα</div>Σύνδεσε το Google Sheet της κλινικής ή πρόσθεσε χειροκίνητα με «+ Lead».</div>';
  }
  if (clSub === 'archive') body = archiveHTML(c);
  if (clSub === 'rebook') body = rebookHTML(c);
  if (clSub === 'money') body = clinicMoneyHTML(c);
  if (clSub === 'calendar') {
    const today = todayISO();
    const upcoming = ls.filter((l) => l.nextAction && l.nextAction >= today && !['won', 'lost'].includes(l.status))
      .sort((a, b) => String(a.nextAction).localeCompare(String(b.nextAction))).slice(0, 30);
    const overdue = ls.filter((l) => l.nextAction && l.nextAction < today && !['won', 'lost'].includes(l.status))
      .sort((a, b) => String(a.nextAction).localeCompare(String(b.nextAction)));
    const row = (l, over) => `<div class="todayrow" data-id="${l.id}">
        <div class="who"><b data-act="open">${esc(l.name)}</b><div class="sub">${telLink(l.phone)}</div></div>
        <span class="chip ${l.status}">${STATUS[l.status]}</span>
        <span class="due ${over ? 'over' : ''}">${new Date(l.nextAction).toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' })}${l.apptTime ? ' ' + hhmm(l.apptTime) : ''}</span>
      </div>`;
    body = `${overdue.length ? `<h3 class="sectionhead" style="margin-top:0">Εκπρόθεσμα <span class="chip lost">${overdue.length}</span></h3><div class="card">${overdue.map((l) => row(l, true)).join('')}</div>` : ''}
      <h3 class="sectionhead">Επερχόμενα ραντεβού &amp; ενέργειες <span class="chip plain">${upcoming.length}</span></h3>
      <div class="card">${upcoming.length ? upcoming.map((l) => row(l, false)).join('') : '<div class="empty">Τίποτα προγραμματισμένο — όρισε «επόμενη ενέργεια» στα leads.</div>'}</div>`;
  }
  if (clSub === 'stats') {
    const stored = S.stats.filter((s) => s.clinicId === c.id && s.month < nowMonth()).sort((a, b) => String(b.month).localeCompare(String(a.month)));
    const cps = S.camps.filter((x) => x.clinicId === c.id).sort((a, b) => String(b.month || '').localeCompare(String(a.month || '')));
    body = `<div class="filters"><button class="btn small" data-act="clreport">Πλήρης αναφορά μήνα</button><button class="btn small" data-act="clcopyreport">Αντιγραφή για μήνυμα</button></div>
      <div class="card tablewrap section"><table><thead><tr><th>Μήνας</th><th class="num">Leads</th><th class="num">Ραντεβού</th><th class="num">Ήρθαν</th><th class="num">Πωλήσεις</th><th class="num">Έσοδα</th><th class="num">Δαπάνη</th><th class="num">CPL</th><th class="num">€/Ραντ.</th><th class="num">ROAS</th><th class="num">Έσοδα Astra</th><th class="num">Έξοδα</th><th class="num">Αποτέλεσμα</th><th></th></tr></thead><tbody>
        ${statsRow({ ...computeStats(nowMonth(), c) }, true)}${stored.map((s) => statsRow(s, false)).join('')}
      </tbody></table></div>
      <h3 class="sectionhead">Καμπάνιες</h3>
      <div class="card tablewrap">${cps.length ? `<table><thead><tr><th>Καμπάνια</th><th>Μήνας</th><th class="num">Δαπάνη</th><th class="num">Leads</th><th class="num">CPL</th><th class="num">Πωλήσεις</th><th class="num">Έσοδα</th><th class="num">ROAS</th></tr></thead><tbody>
        ${cps.map((cp) => {
          const cls = campLeads(cp); const w = cls.filter((l) => l.status === 'won');
          const rev = cls.filter(isPaying).reduce((s, l) => s + (+l.amount || 0), 0);
          const roas = cp.spend > 0 ? rev / cp.spend : 0;
          return `<tr><td><b>${esc(cp.name)}</b></td><td class="mono">${cp.month ? mLabel(cp.month) : '—'}</td><td class="num">${eur(cp.spend)}</td><td class="num">${cls.length}</td><td class="num">${cls.length && cp.spend ? eur(cp.spend / cls.length) : '—'}</td><td class="num">${w.length}</td><td class="num">${eur(rev)}</td><td class="num ${cp.spend > 0 ? (roas >= 2 ? 'pos' : roas < 1 ? 'neg' : '') : ''}">${cp.spend > 0 ? roas.toFixed(2) + '×' : '—'}</td></tr>`;
        }).join('')}</tbody></table>` : '<div class="empty">Καμία καμπάνια για αυτή την κλινική ακόμα.</div>'}</div>`;
  }
  if (clSub === 'crm') {
    const logs = S.clog.filter((x) => x.clinicId === c.id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const contacts = Array.isArray(c.contacts) ? c.contacts : [];
    const h = clinicHealth(c);
    body = `
      <div class="card" style="padding:12px 16px;margin-bottom:16px;display:flex;gap:14px;align-items:center;flex-wrap:wrap">
        <span><span class="hdot ${h.level}"></span> <b>${h.level === 'g' ? 'Υγιής συνεργασία' : h.level === 'y' ? 'Θέλει προσοχή' : 'Κίνδυνος!'}</b></span>
        <span style="color:var(--soft);font-size:12.5px">${esc(h.reasons.join(' · '))}</span>
        <span style="margin-left:auto;display:flex;gap:6px;align-items:center;font-size:12.5px">Επόμενη επαφή:
          <input type="date" id="clNextTouch" value="${c.nextTouch || ''}" style="border:1px solid var(--hair);background:var(--card2);border-radius:7px;padding:4px 8px;color:var(--ink)">
        </span>
      </div>
      ${contacts.length ? `<h3 class="sectionhead" style="margin-top:0">Επαφές</h3>
      <div class="card section">${contacts.map((x) => `<div class="contactrow"><b>${esc(x.name)}</b><span class="crole">${esc(x.role)}</span>
        <span class="cmono">${x.phone ? esc(x.phone) + `<button class="copybtn" data-copy="${esc(x.phone)}" title="Αντιγραφή">${COPY_ICON}</button>` : ''}${x.email ? esc(x.email) + `<button class="copybtn" data-copy="${esc(x.email)}" title="Αντιγραφή">${COPY_ICON}</button>` : ''}</span></div>`).join('')}</div>` : ''}
      <h3 class="sectionhead">Ιστορικό επικοινωνίας</h3>
      <div class="card">
        <div class="logform">
          <select id="clLogType">${Object.entries(CLOG_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
          <input id="clLogBody" placeholder="π.χ. «Κάλεσα τον γιατρό — ΟΚ για αύξηση budget από Νοέμβριο»">
          <button class="btn small primary" data-act="cllogadd">Καταχώρηση</button>
        </div>
        ${logs.length ? logs.slice(0, 40).map((x) => `<div class="clogrow">
          <span class="at">${new Date(x.at).toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit' })} ${new Date(x.at).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}</span>
          <span class="ty">${CLOG_TYPES[x.type] || x.type}</span>
          <span>${esc(x.body)}${x.by ? ` <span style="color:var(--soft)">— ${esc(x.by.split('@')[0])}</span>` : ''}</span>
        </div>`).join('') : '<div class="empty" style="padding:22px">Καμία καταχώρηση — κράτα εδώ κλήσεις, meetings και αποφάσεις με τον πελάτη.</div>'}
      </div>`;
  }
  if (clSub === 'docs') {
    const files = Array.isArray(c.files) ? c.files : [];
    const KIND = { contract: 'Συμφωνητικό', nda: 'NDA', onboarding: 'Από τη φόρμα', other: 'Άλλο' };
    body = CONFIG.backend !== 'supabase'
      ? '<div class="card empty">Το ανέβασμα εγγράφων είναι διαθέσιμο μόνο σε cloud mode.</div>'
      : `<div class="filters">
          <select id="clDocKind"><option value="contract">Συμφωνητικό</option><option value="nda">NDA</option><option value="other">Άλλο</option></select>
          <button class="btn small primary" data-act="cldocadd">⇪ Ανέβασμα αρχείου</button>
          <span class="fhint">PDF, Word, εικόνες, zip — ορατά μόνο στη συνδεδεμένη ομάδα.</span>
        </div>
        <div class="card">${files.length ? files.map((f, i) => `<div class="trashrow" data-i="${i}" style="padding:10px 14px">
            <span class="srctag">${KIND[f.kind] || 'Άλλο'}</span>
            <span>${esc(f.name)}</span>
            <span class="tmeta">${(f.size / 1024 / 1024).toFixed(1)}MB · ${new Date(f.at).toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: '2-digit' })}</span>
            <button class="btn small" data-act="cldocdl">⤓</button>
            <button class="btn small danger" data-act="cldocdel">✕</button>
          </div>`).join('') : '<div class="empty">Κανένα έγγραφο ακόμα. Ανέβασε το συμφωνητικό και τυχόν NDAs.</div>'}</div>`;
  }
  el.innerHTML = head + body;
}
let clDocKind = 'contract';
/* ===== Αρχείο παλιών leads (archive_leads) — ανά κλινική, ΕΚΤΟΣ pipeline «Leads» =====
   Παλιά leads από τα sheets της κλινικής (π.χ. Jorge: Facial / Laser / Massage / Τριχόπτωση).
   Δύο καρτέλες: «Sheet» = όσα δεν έχουμε δουλέψει ακόμη (στάδιο όπως το είχε το sheet, μόνο για ανάγνωση)
   και «Astra» = όσα δουλέψαμε εμείς (δικό μας στάδιο astraStage). Μόλις βάλεις στάδιο Astra, το lead περνά στην «Astra».
   Από εδώ καλούμε (tel/SMS), κρατάμε σημείωση, ή το κάνουμε κανονικό lead («→ Lead»). */
let arTab = 'sheet', arCat = '', arStage = '', arQ = '';
const AR_STAGES = ['neo', 'noans', 'epik', 'think', 'rv', 'won', 'lost'];
const AR_ORDER = { rv: 0, epik: 1, think: 2, neo: 3, noans: 4, won: 5, lost: 6 };
const isRebook = (r) => String(r.source || '').startsWith('rebook');
const archiveRows = (c) => (S.archive || []).filter((r) => r.clinicId === c.id && !isRebook(r));
const rebookRows = (c) => (S.archive || []).filter((r) => r.clinicId === c.id && isRebook(r));
let rbCat = '', rbStage = '';
const archiveById = (id) => (S.archive || []).find((r) => r.id === id);
const arStageOf = (r) => (arTab === 'astra' ? r.astraStage : r.stage);
function archiveHTML(c) {
  const all = archiveRows(c);
  if (!all.length) return '<div class="card empty"><div class="big">Κανένα αρχείο</div>Εδώ μπαίνουν παλιά leads της κλινικής (από παλιά sheets) για να τα καλέσουμε, χωρίς να μπαίνουν στο pipeline «Leads».</div>';
  const mine = all.filter((r) => r.astraStage), old = all.filter((r) => !r.astraStage);
  const pool = arTab === 'astra' ? mine : old;
  const cats = [...new Set(pool.map((r) => r.category))].sort((a, b) => pool.filter((r) => r.category === b).length - pool.filter((r) => r.category === a).length);
  const inCat = arCat ? pool.filter((r) => r.category === arCat) : pool;
  const q = arQ.trim().toLowerCase();
  const ls = inCat.filter((r) => (!arStage || arStageOf(r) === arStage) && hitQ(q, r.name + ' ' + r.phone + ' ' + r.email, r.phone))
    .sort((a, b) => (arTab === 'astra' ? String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) : 0) || (AR_ORDER[arStageOf(a)] ?? 9) - (AR_ORDER[arStageOf(b)] ?? 9) || String(b.createdTime || '').localeCompare(String(a.createdTime || '')));
  const chipCat = (k, lb, n) => `<button type="button" class="chip plain${arCat === k ? ' on' : ''}" data-arcat="${esc(k)}">${esc(lb)} · ${n}</button>`;
  const chipSt = (k, lb, n) => `<button type="button" class="chip ${k || 'plain'}${arStage === k ? ' on' : ''}" data-arst="${k}">${lb} · ${n}</button>`;
  const called = all.filter((r) => r.calledAt).length, promoted = all.filter((r) => r.promotedLeadId).length;
  return `
    <div class="clsubs" style="margin-bottom:12px">
      <button data-artab="sheet" class="${arTab === 'sheet' ? 'on' : ''}">Sheet (παλιά) · ${old.length}</button>
      <button data-artab="astra" class="${arTab === 'astra' ? 'on' : ''}">Astra (δουλεμένα) · ${mine.length}</button>
    </div>
    <div class="pill-row" style="margin-bottom:8px">${chipCat('', 'Όλες οι υπηρεσίες', pool.length)}${cats.map((k) => chipCat(k, k, pool.filter((r) => r.category === k).length)).join('')}</div>
    <div class="pill-row" style="margin-bottom:10px">${chipSt('', 'Όλα τα στάδια', inCat.length)}${AR_STAGES.map((k) => chipSt(k, STATUS[k], inCat.filter((r) => arStageOf(r) === k).length)).join('')}</div>
    <div class="filters"><input id="arQ" placeholder="Αναζήτηση ονόματος / τηλεφώνου…" value="${esc(arQ)}" style="min-width:220px">
      <span class="fhint">${ls.length} από ${pool.length} · ${arTab === 'astra' ? 'στάδιο όπως το βάλαμε εμείς — το στάδιο του sheet φαίνεται δίπλα για αναφορά' : 'στάδιο όπως το είχε το sheet της κλινικής — μόλις βάλεις στάδιο Astra, το lead περνά στην καρτέλα «Astra»'} · καλέσαμε ${called} · στα Leads ${promoted}</span></div>
    <div class="card tablewrap">${ls.length ? `<table><thead><tr><th>Όνομα</th><th>Υπηρεσία</th><th>${arTab === 'astra' ? 'Στάδιο Astra' : 'Στάδιο sheet'}</th><th>Από το sheet</th><th>Σημείωσή μας</th><th>Astra</th></tr></thead><tbody>${ls.map(archiveRowHTML).join('')}</tbody></table>` : '<div class="empty">Κανένα αποτέλεσμα με αυτά τα φίλτρα.</div>'}</div>`;
}
/* ===== Rebooks — ραντεβού από το ημερολόγιο της κλινικής που ΔΕΝ ήρθαν ποτέ· τους καλούμε για νέο ραντεβού.
   Ίδιος πίνακας (archive_leads, source «rebook…»), δική τους καρτέλα· στάδιο = astraStage (κενό = να κληθεί). */
function rebookHTML(c) {
  const all = rebookRows(c);
  const cats = [...new Set(all.map((r) => r.category))].sort((a, b) => all.filter((r) => r.category === b).length - all.filter((r) => r.category === a).length);
  const inCat = rbCat ? all.filter((r) => r.category === rbCat) : all;
  const q = arQ.trim().toLowerCase();
  const stOf = (r) => r.astraStage || 'todo';
  const ls = inCat.filter((r) => (!rbStage || stOf(r) === rbStage) && hitQ(q, r.name + ' ' + r.phone, r.phone))
    .sort((a, b) => (a.astraStage ? 1 : 0) - (b.astraStage ? 1 : 0) || String(a.createdTime || '').localeCompare(String(b.createdTime || '')));
  const chipCat = (k, lb, n) => `<button type="button" class="chip plain${rbCat === k ? ' on' : ''}" data-rbcat="${esc(k)}">${esc(lb)} · ${n}</button>`;
  const chipSt = (k, lb, n) => `<button type="button" class="chip ${k && k !== 'todo' ? k : 'plain'}${rbStage === k ? ' on' : ''}" data-rbst="${k}">${lb} · ${n}</button>`;
  const used = AR_STAGES.filter((k) => inCat.some((r) => r.astraStage === k));
  return `
    <div class="pill-row" style="margin-bottom:8px">${chipCat('', 'Όλες οι θεραπείες', all.length)}${cats.map((k) => chipCat(k, k, all.filter((r) => r.category === k).length)).join('')}</div>
    <div class="pill-row" style="margin-bottom:10px">${chipSt('', 'Όλοι', inCat.length)}${chipSt('todo', 'Να κληθούν', inCat.filter((r) => !r.astraStage).length)}${used.map((k) => chipSt(k, STATUS[k], inCat.filter((r) => r.astraStage === k).length)).join('')}</div>
    <div class="filters"><input id="arQ" placeholder="Αναζήτηση ονόματος / τηλεφώνου…" value="${esc(arQ)}" style="min-width:220px">
      <span class="fhint">${ls.length} από ${all.length} · ραντεβού που δεν ήρθαν ποτέ — κλήση για νέο ραντεβού · καλέσαμε ${all.filter((r) => r.calledAt).length}</span></div>
    <div class="card tablewrap">${ls.length ? `<table><thead><tr><th>Όνομα</th><th>Θεραπεία</th><th>Στάδιο</th><th>Ραντεβού που χάθηκε</th><th>Σημείωσή μας</th><th>Ενέργειες</th></tr></thead><tbody>${ls.map((r) => archiveRowHTML(r, true)).join('')}</tbody></table>` : '<div class="empty">Κανένα αποτέλεσμα με αυτά τα φίλτρα.</div>'}</div>`;
}
function archiveRowHTML(r, rebook = false) {
  const ph = intlPhone(r.phone);
  const when = r.createdTime ? new Date(r.createdTime).toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: '2-digit' }) : '';
  const info = [r.answers, r.stageRaw, r.appt ? 'Ραντεβού: ' + r.appt : '', r.notes, r.campaign && r.campaign !== r.category ? 'Καμπάνια: ' + r.campaign : '', r.source && r.source !== r.category ? 'Πηγή: ' + r.source : ''].filter(Boolean);
  const called = r.calledAt ? ` <span class="chip plain" title="${esc(r.calledBy || '')}">☎ ${r.calls || 1}× · ${new Date(r.calledAt).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}</span>` : '';
  const stageCell = rebook ? (r.astraStage ? `<span class="chip ${r.astraStage}">${STATUS[r.astraStage] || r.astraStage}</span>` : '<span class="chip plain">Να κληθεί</span>') : arTab === 'astra'
    ? `<span class="chip ${r.astraStage}">${STATUS[r.astraStage] || r.astraStage}</span> <span class="chip plain" title="Στάδιο όπως το είχε το sheet">sheet: ${STATUS[r.stage] || r.stage}</span>`
    : `<span class="chip ${r.stage}">${STATUS[r.stage] || r.stage}</span>`;
  return `<tr data-arid="${esc(r.id)}">
    <td><b>${esc(r.name)}</b>${when ? ` <span style="color:var(--soft);font-size:11.5px">${when}</span>` : ''}
      <div class="mono" style="font-size:12px">${ph ? `<a href="tel:+${ph}" data-arcall="phone">${esc(r.phone)}</a>` : '<span style="color:var(--soft)">χωρίς τηλέφωνο</span>'}${r.email ? ` · ${esc(r.email)}` : ''}</div>
      ${r.promotedLeadId ? '<span class="chip won" title="Έγινε κανονικό lead — δούλεψέ το από τα «Leads»">→ στα Leads</span>' : ''}</td>
    <td><span class="chip plain">${esc(r.category)}</span></td>
    <td style="white-space:nowrap">${stageCell}${called}</td>
    <td style="font-size:12px;color:var(--soft);max-width:340px;white-space:normal">${info.map(esc).join('<br>')}</td>
    <td><input data-arnotes="1" value="${esc(r.ourNotes || '')}" placeholder="σημείωση…" style="width:${rebook ? 220 : 160}px"></td>
    <td style="white-space:nowrap">${ph ? `<a class="btn small primary" href="tel:+${ph}" data-arcall="phone" title="Κλήση">☎</a> <a class="btn small" href="sms:+${ph}" data-arcall="sms" title="SMS">SMS</a> ` : ''}
      <select data-arstage="1" title="Στάδιο Astra — τι έγινε στη δική μας επικοινωνία"><option value=""${r.astraStage ? '' : ' selected'}>Στάδιο Astra…</option>${AR_STAGES.map((k) => `<option value="${k}"${r.astraStage === k ? ' selected' : ''}>${STATUS[k]}</option>`).join('')}</select>
      ${r.promotedLeadId ? '' : ' <button class="btn small" data-act="arpromote" title="Μεταφορά στα κανονικά Leads για follow-up">→ Lead</button>'}</td>
  </tr>`;
}
async function archivePatch(id, patch) {
  const r = archiveById(id); if (!r) return;
  Object.assign(r, patch, { updatedAt: new Date().toISOString() });
  try { await data.update('archive_leads', id, { ...patch, updatedAt: r.updatedAt }); } catch (e) { toast('Αποτυχία: ' + e.message); }
}
/* «→ Lead»: γίνεται κανονικό lead της κλινικής με το στάδιο Astra (ή του sheet), ώστε να μπει στο follow-up· το αρχείο κρατά τη σύνδεση. */
async function archivePromote(r, c) {
  const id = 'AL-' + uid();
  const notes = [r.ourNotes, r.stageRaw ? 'Sheet: ' + r.stageRaw : '', r.appt ? 'Ραντεβού (sheet): ' + r.appt : '', r.notes].filter(Boolean).join(' · ');
  const base = r.astraStage || r.stage;
  const stage = ['won', 'lost'].includes(base) ? 'epik' : base;
  await data.create('leads', {
    clinicId: c.id, name: r.name, phone: r.phone, email: r.email, campaign: r.campaign || r.category, adName: '', platform: r.platform || 'archive',
    createdTime: new Date().toISOString(), status: stage, amount: 0, notes, sheetNotes: [r.category, r.answers].filter(Boolean).join(' · '), source: 'archive', importedAt: new Date().toISOString(),
  }, id);
  await logAct(id, 'create', `Από το αρχείο παλιών leads (${r.category}${r.createdTime ? ', ' + new Date(r.createdTime).toLocaleDateString('el-GR') : ''})`);
  await archivePatch(r.id, { promotedLeadId: id, astraStage: r.astraStage || stage });
  return id;
}
$('clinicView').addEventListener('click', async (e) => {
  const c = clinicById(currentClinicId); if (!c) return;
  const tab = e.target.closest('[data-artab]'); if (tab) { arTab = tab.dataset.artab; arCat = ''; arStage = ''; renderClinicView(); return; }
  const cat = e.target.closest('[data-arcat]'); if (cat) { arCat = cat.dataset.arcat; arStage = ''; renderClinicView(); return; }
  const st = e.target.closest('[data-arst]'); if (st) { arStage = arStage === st.dataset.arst ? '' : st.dataset.arst; renderClinicView(); return; }
  const rc = e.target.closest('[data-rbcat]'); if (rc) { rbCat = rc.dataset.rbcat; rbStage = ''; renderClinicView(); return; }
  const rs = e.target.closest('[data-rbst]'); if (rs) { rbStage = rbStage === rs.dataset.rbst ? '' : rs.dataset.rbst; renderClinicView(); return; }
  const tr = e.target.closest('tr[data-arid]'); if (!tr) return;
  const r = archiveById(tr.dataset.arid); if (!r) return;
  const call = e.target.closest('[data-arcall]');
  if (call) { // το tel:/sms: ανοίγει κανονικά — εδώ μόνο καταγραφή
    const patch = { calledAt: new Date().toISOString(), calledBy: userEmail(), calls: (+r.calls || 0) + 1 };
    setTimeout(async () => { await archivePatch(r.id, patch); if (clSub === 'archive' || clSub === 'rebook') renderClinicView(); }, 400);
    return;
  }
  const act = e.target.closest('[data-act="arpromote"]');
  if (act) {
    act.disabled = true;
    try { await archivePromote(r, c); toast(`«${r.name}» μπήκε στα Leads της κλινικής.`); await refresh(); }
    catch (err) { toast('Αποτυχία: ' + err.message); act.disabled = false; }
  }
});
$('clinicView').addEventListener('change', async (e) => {
  const tr = e.target.closest('tr[data-arid]'); if (!tr) return;
  if (e.target.matches('[data-arstage]')) {
    const r = archiveById(tr.dataset.arid);
    await archivePatch(tr.dataset.arid, { astraStage: e.target.value });
    if (e.target.value && arTab === 'sheet' && clSub !== 'rebook') toast(`«${r ? r.name : ''}» → ${STATUS[e.target.value]} · πέρασε στην καρτέλα «Astra».`);
    if (clSub === 'archive' || clSub === 'rebook') renderClinicView();
  }
  if (e.target.matches('[data-arnotes]')) { await archivePatch(tr.dataset.arid, { ourNotes: e.target.value.trim() }); toast('Η σημείωση αποθηκεύτηκε.'); }
});
$('clinicView').addEventListener('input', (e) => {
  if (e.target.id !== 'arQ') return;
  arQ = e.target.value; const pos = e.target.selectionStart;
  renderClinicView();
  const i = $('arQ'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch { /* ok */ } }
});

$('clDocFile').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  const c = clinicById(currentClinicId);
  if (!file || !c) return;
  if (file.size > 40 * 1024 * 1024) { toast('Μέγιστο μέγεθος 40MB.'); return; }
  const safe = file.name.replace(/[^A-Za-z0-9α-ωΑ-Ωά-ώΆ-Ώ._-]+/g, '_').slice(-80);
  const path = `clinics/${c.id}/${Date.now().toString(36)}_${safe}`;
  toast('Ανέβασμα «' + file.name + '»…');
  try {
    await storageUpload('contracts', path, file);
    const files = [...(Array.isArray(c.files) ? c.files : []), { name: file.name, path, kind: clDocKind, size: file.size, at: new Date().toISOString(), by: userEmail() }];
    await data.update('clinics', c.id, { files });
    await refresh();
    toast('Το αρχείο ανέβηκε ✓');
  } catch (err) { toast(err.message); }
});
$('clinicView').addEventListener('change', async (e) => {
  if (e.target.id === 'clNextTouch') {
    const c = clinicById(currentClinicId); if (!c) return;
    const v = e.target.value || null;
    try {
      await data.update('clinics', c.id, { nextTouch: v });
      await addClientLog(c.id, 'note', v ? 'Ορίστηκε επόμενη επαφή: ' + v : 'Καθαρίστηκε η επόμενη επαφή');
      await refresh();
    } catch (err) { toast('Αποτυχία: ' + err.message); }
    return;
  }
  onLeadRowChange(e);
});
$('clinicView').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'clLogBody') {
    const b = $('clinicView').querySelector('[data-act=cllogadd]');
    if (b) b.click();
  }
});
$('clinicView').addEventListener('click', async (e) => {
  const sub = e.target.closest('[data-clsub]');
  if (sub) { clSub = sub.dataset.clsub; renderClinicView(); return; }
  const act = e.target.closest('[data-act]');
  if (!act) return;
  const c = clinicById(currentClinicId);
  const a = act.dataset.act;
  if (a === 'back') { showTab('clinics'); return; }
  if (a === 'clall' || a === 'clmonth') { clAll = a === 'clall'; renderClinicView(); return; }
  if (a === 'open') { const tr = act.closest('[data-id]'); if (tr) openLeadModal(tr.dataset.id); return; }
  if (!c) return;
  if (a === 'clsync') { act.disabled = true; const n = await syncClinic(c, false); act.disabled = false; toast(n ? `Συγχρονίστηκαν ${n} νέα leads.` : 'Κανένα νέο lead.'); }
  if (a === 'cledit') openClinicEdit(c.id);
  if (a === 'clsepa') {
    if (c.sepaStatus === 'active') { toast('Η πάγια εντολή SEPA είναι ενεργή — οι χρεώσεις γίνονται αυτόματα.'); return; }
    act.disabled = true;
    try { toast(await sendMandateLink(c)); await refresh(); }
    catch (err) { const m = String(err.message || ''); toast(m.includes('STRIPE') || m.includes('missing_stripe') ? 'Το Stripe δεν έχει συνδεθεί ακόμα — λείπουν τα κλειδιά.' : m); }
    act.disabled = false;
  }
  if (a === 'clsetup') openObModal(c.id);
  if (a === 'clnewlead') { showTab('leads'); $('leadForm').hidden = false; fillClinicSelect($('lf_clinic')); $('lf_clinic').value = c.id; $('lf_name').focus(); }
  if (a === 'clreport') { showTab('reports'); fillClinicSelect($('rpClinic')); $('rpClinic').value = c.id; renderReport(); }
  if (a === 'clcopyreport') { fillClinicSelect($('rpClinic')); $('rpClinic').value = c.id; $('btnCopyReport').click(); }
  if (a === 'cllogadd') {
    const body = document.getElementById('clLogBody');
    const type = document.getElementById('clLogType');
    if (!body || !body.value.trim()) { toast('Γράψε τι έγινε.'); return; }
    try {
      await addClientLog(c.id, type.value, body.value.trim());
      await refresh();
      toast('Καταχωρήθηκε στο ιστορικό.');
    } catch (err) { toast('Αποτυχία: ' + err.message); }
  }
  if (a === 'cldocadd') { const sel = document.getElementById('clDocKind'); clDocKind = sel ? sel.value : 'contract'; $('clDocFile').click(); }
  if (a === 'cldocdl' || a === 'cldocdel') {
    const row = act.closest('[data-i]'); const f = (c.files || [])[+row.dataset.i]; if (!f) return;
    if (a === 'cldocdl') {
      act.disabled = true;
      try {
        const blob = await storageDownload('contracts', f.path);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob); link.download = f.name; link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      } catch (err) { toast(err.message); }
      act.disabled = false;
    } else {
      if (act.textContent !== 'Σίγουρα;') { act.textContent = 'Σίγουρα;'; setTimeout(() => { act.textContent = '✕'; }, 2500); return; }
      try {
        await storageDelete('contracts', f.path);
        await data.update('clinics', c.id, { files: (c.files || []).filter((x) => x.path !== f.path) });
        await refresh(); toast('Το αρχείο διαγράφηκε.');
      } catch (err) { toast(err.message); }
    }
  }
  if (a === 'recalc') { act.disabled = true; await recomputeMonth(act.closest('tr').dataset.month); }
});

/* ============ LEADS ============ */
$('btnNewLead').onclick = () => {
  if (!S.clinics.length) { toast('Φτιάξε πρώτα μια κλινική.'); showTab('clinics'); return; }
  $('leadForm').hidden = false; fillClinicSelect($('lf_clinic'), '', true); $('lf_name').focus();
};
$('btnCancelLead').onclick = () => { $('leadForm').hidden = true; };
$('btnSaveLead').onclick = async () => {
  const name = $('lf_name').value.trim();
  if (!name) { toast('Γράψε όνομα.'); return; }
  const id = 'm' + uid();
  try {
    await data.create('leads', {
      clinicId: $('lf_clinic').value, name, phone: $('lf_phone').value.trim(),
      email: $('lf_email').value.trim(), campaign: $('lf_src').value, adName: '', platform: 'manual',
      createdTime: new Date().toISOString(), status: 'neo', amount: 0, notes: '', sheetNotes: '', source: 'manual',
      importedAt: new Date().toISOString(),
    }, id);
    await logAct(id, 'create', 'Χειροκίνητη καταχώρηση (' + $('lf_src').value + ')');
  } catch (e) { toast('Η αποθήκευση απέτυχε: ' + e.message); return; }
  ['lf_name', 'lf_phone', 'lf_email'].forEach((i) => { $(i).value = ''; });
  $('leadForm').hidden = true; toast('Το lead προστέθηκε.');
  await refresh();
};
function fillClinicSelect(sel, withEmpty, activeOnly) {
  const cur = sel.value;
  sel.innerHTML = (withEmpty ? `<option value="">${withEmpty}</option>` : '') + S.clinics.filter((c) => (activeOnly ? (c.status || 'active') === 'active' : !isEnded(c)) || c.id === cur).map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  if (cur && [...sel.options].some((o) => o.value === cur)) sel.value = cur;
}
['flClinic', 'flStatus', 'flSearch'].forEach((i) => $(i).addEventListener('input', renderLeads));
/* Leads που κλήθηκαν 3+ φορές χωρίς απάντηση (call_log: δεν σήκωσε / κλειστό, ή follow-up ☎ 3+) και είναι ακόμη
   Νέο / Δεν απάντησε — chip με τον αριθμό κλήσεων. Μένουν στο στάδιό τους (η καρτέλα «Μάργα» καταργήθηκε 17/11/2026). */
function unansweredCalls(l) { return S.calls.filter((x) => x.leadId === l.id && x.kind === 'call' && (x.outcome === 'no_answer' || x.outcome === 'closed')).length; }
function forPetros(l) { return (l.status === 'neo' || l.status === 'noans') && (unansweredCalls(l) >= 3 || (+l.followStep || 0) >= 4); }
function petrosChip(l) {
  if (!forPetros(l)) return '';
  const n = Math.max(unansweredCalls(l), (+l.followStep || 0) - 1);
  const p2 = S.calls.some((x) => x.leadId === l.id && x.kind === 'call' && x.channel === 'phone2');
  return `<span class="chip noans" title="Κλήθηκε ${n} φορές χωρίς απάντηση${p2 ? ' — και από το 2ο τηλέφωνο' : ''}">☎ ${n} χωρίς απάντηση${p2 ? ' · 2ο τηλ. ✓' : ''}</span>`;
}
/* Funnel: κάθε chip είναι φίλτρο — κλικ δείχνει μόνο αυτό το στάδιο, ξανά κλικ το καθαρίζει. Από την Επισκόπηση πάει στα Leads. */
/* Ποιο SMS χρωστάμε ΤΩΡΑ σε κάθε lead (προβολή «✉ SMS» στα Leads):
   ραντεβού που δεν πήρε ακόμη το μήνυμα ραντεβού · υπενθυμίσεις που έφτασε η ώρα τους (3 μέρες / 1 μέρα / 1 ώρα πριν) ·
   follow-up: γνωριμίας (νέο lead), μετά τις 4 αναπάντητες κλήσεις, τελικό (5 μέρες μετά). */
/* Μόνο για ό,τι έρχεται από εδώ και πέρα (οδηγία 5/12/2026: «όχι τα παλιά»): ραντεβού που κλείστηκαν και leads που ήρθαν μετά το SMS_FROM. */
const SMS_FROM = Date.parse('2026-12-05T08:07:00Z');
function bookedAt(l) { // πότε μπήκε τελευταία στο στάδιο «Ραντεβού» (από το ιστορικό)
  let t = 0; const pre = 'Στάδιο → ' + STATUS.rv;
  for (const x of S.act) if (x.leadId === l.id && x.type === 'status' && String(x.body || '').startsWith(pre)) { const v = Date.parse(x.at); if (v > t) t = v; }
  return t;
}
function smsDue(l) {
  if (!l.phone) return [];
  const out = [], now = Date.now();
  const fresh = l.status === 'rv' ? bookedAt(l) >= SMS_FROM : Date.parse(l.createdTime) >= SMS_FROM;
  if (!fresh && l.status !== 'rv') return [];
  if (l.status === 'rv' && l.nextAction) {
    const ap = apptAt(l);
    if (ap && ap.getTime() > now) {
      /* ένα μήνυμα ανά ραντεβού: η πιο κοντινή υπενθύμιση που έφτασε η ώρα της (όχι και οι παλιότερες που πέρασαν)·
         αλλιώς το μήνυμα ραντεβού, αν δεν έχει σταλεί ακόμη τίποτα γι' αυτό το ραντεβού */
      /* υπενθυμίσεις (3 μέρες / 1 μέρα / 1 ώρα πριν): για ΟΛΑ τα επερχόμενα ραντεβού· το αρχικό μήνυμα ραντεβού μόνο για ραντεβού που κλείστηκαν μετά το SMS_FROM (οδηγία 6/12/2026: όχι τα παλιά) */
      const rd = remindersDue(l), sentAny = S.calls.some((x) => x.leadId === l.id && x.kind === 'msg' && [4, 6, 7, 8].includes(+x.attempt));
      if (rd.length) { const r = rd[rd.length - 1]; if (!(r.days && l.nextAction === todayISO())) out.push({ w: r.w, label: 'Υπενθύμιση · ' + r.short, appt: true }); } // τη μέρα του ραντεβού δεν στέλνουμε πια το «αύριο…»· περιμένει η «1 ώρα πριν»
      else if (fresh && !sentAny) out.push({ w: 4, label: 'Μήνυμα ραντεβού', appt: true });
    }
  } else if (l.status === 'neo' || l.status === 'noans') {
    const cur = Math.min(FOLLOW_MAX, +l.followStep || 0);
    if (cur === 0 && l.status === 'neo') out.push({ w: 1, label: 'Μήνυμα γνωριμίας' });
    if (cur === 5) out.push({ w: 2, label: 'Μήνυμα μετά τις αναπάντητες κλήσεις' });
    if (cur === 6 && (!l.followDue || new Date(l.followDue).getTime() <= now)) out.push({ w: 5, label: 'Τελικό μήνυμα' });
  }
  return out;
}
function smsListHTML(ls) {
  const rank = (l) => Math.min(...smsDue(l).map((i) => (i.w >= 6 ? 0 : i.w === 4 ? 1 : 2)));
  const xs = [...ls].sort((a, b) => rank(a) - rank(b) || String(a.nextAction || '9').localeCompare(String(b.nextAction || '9')));
  const head = `<div class="lsec" style="display:block"><b>✉ SMS προς αποστολή</b> · ${xs.length} ${xs.length === 1 ? 'άτομο' : 'άτομα'}<div class="tmeta" style="font-weight:400;margin-top:2px">Πάτα «SMS» και το κείμενο ανοίγει έτοιμο στο κινητό. Μόλις σταλεί, φεύγει από τη λίστα.</div></div>`;
  if (!xs.length) return head + '<div class="empty"><div class="big">Κανένα SMS σε εκκρεμότητα ✓</div>Όλα τα μηνύματα ραντεβού και οι υπενθυμίσεις έχουν σταλεί.</div>';
  return head + '<div class="smslist">' + xs.map((l) => { const c = clinicById(l.clinicId);
    return `<div class="smscard" data-id="${l.id}"><div class="sc-head"><b data-act="open">${esc(l.name)}</b><span class="sc-sub">${esc(c ? c.name : '—')}</span>${apptBadge(l)}<span class="chip ${uiStatus(l)}">${esc(UI_STATUS[uiStatus(l)] || '')}</span></div>
      ${smsDue(l).map((i) => (i.appt ? apptBtns(l, i.w, '✉ ' + i.label) : `<div class="followstrip"><span class="ftitle">✉ ${i.label}</span>${msgBtns(l, i.w)}</div>`)).join('')}</div>`; }).join('') + '</div>';
}
function funnelHTML(leads, active = '') {
  const order = Object.keys(UI_STATUS);
  const chip = (k, cls, label, n, title) => `<button type="button" class="chip ${cls}${active === k ? ' on' : ''}" data-fs="${k}" title="${title || (active === k ? 'Κλικ για όλα τα στάδια' : 'Κλικ: μόνο αυτά')}">${label} · ${n}</button>`;
  const nSms = leads.filter((l) => smsDue(l).length).length;
  /* 1η σειρά: SMS + ραντεβού (σήμερα / αύριο / μεθαύριο…) — ό,τι θέλει ενέργεια με ημερομηνία· 2η σειρά: τα στάδια */
  const em = (x) => `<span class="dsk">${x} </span>`; // στο κινητό χωρίς εικονίδιο, για να χωράνε Σήμερα / Αύριο / Μεθαύριο στην οθόνη
  return '<span class="fgrp"><span class="fglb">Ραντεβού</span>'
    + chip('rvtoday', 'rv', em('📅') + 'Σήμερα', `${leads.filter((l) => isTodayAppt(l) && l.status === 'rv').length}/${leads.filter(isTodayAppt).length}`, 'Τα ραντεβού της ημέρας ανά ώρα — εκκρεμή / σύνολο. Όταν τελειώσει το ραντεβού άλλαξε το στάδιο (Πελάτης / Χαμένο)')
    + chip('confirm', 'rv', em('📞') + 'Αύριο', `${leads.filter(isTomorrowAppt).filter((l) => !l.confirmedAt).length}/${leads.filter(isTomorrowAppt).length}`, 'Όλα τα ραντεβού της επόμενης μέρας — ανεπιβεβαίωτα / σύνολο. Κάλεσε και πάτα «✓ Επιβεβαιώθηκε»')
    + [['rv2', em('📅') + 'Μεθαύριο', 'Τα ραντεβού μεθαύριο'], ['rv3', em('📅') + 'Σε 3 μέρες', 'Τα ραντεβού σε 3 μέρες'], ['rvweek', em('📅') + 'Εβδομάδα', 'Όλα τα ραντεβού από σήμερα έως +7 μέρες, ανά μέρα και ώρα']].map(([k, label, t]) => { const x = leads.filter(apptMatch(k)); return chip(k, 'rv', label, `${x.filter((l) => !l.confirmedAt).length}/${x.length}`, t + ' — ανεπιβεβαίωτα / σύνολο'); }).join('')
    + '</span><span class="fgrp">'
    + chip('sms', nSms ? 'lost' : 'plain', '✉ SMS', nSms, 'Σε ποιον πρέπει να σταλεί SMS τώρα, και ποιο')
    + order.map((k) => chip(k, k, UI_STATUS[k], leads.filter((l) => uiStatus(l) === k).length)).join('')
    + `<button type="button" class="chip plain${active ? '' : ' on'}" data-fs="" title="Όλα εκτός από τα χαμένα — τα χαμένα φαίνονται με το δικό τους κουμπί">Ενεργά ${leads.filter((l) => !isGone(l)).length}</button>`
    + '</span>';
}
/* Κλικ σε chip του funnel (Leads ή Επισκόπηση) → φίλτρο σταδίου στα Leads */
function funnelClick(e) {
  const b = e.target.closest('[data-fs]'); if (!b) return;
  const fs = b.dataset.fs; const sel = $('flStatus');
  sel.value = sel.value === fs ? '' : fs;
  if (activeTab !== 'leads') showTab('leads');
  renderLeads();
}
$('leadFunnel').addEventListener('click', funnelClick);
$('ovFunnel').addEventListener('click', funnelClick);
/* «Επιβεβαίωση αύριο»: όλα τα κλεισμένα ραντεβού της επόμενης μέρας, ανά ώρα, με κουμπί τηλεφωνικής επιβεβαίωσης. */
const isTomorrowAppt = (l) => l.status === 'rv' && l.nextAction === addDays(1);
/* Ραντεβού μπροστά: μεθαύριο, σε 3 μέρες, εβδομάδα (σήμερα → +7). Ίδιος πίνακας με την επιβεβαίωση. */
const RV_AHEAD = { confirm: 1, rv2: 2, rv3: 3 };
const isWeekAppt = (l) => l.status === 'rv' && l.nextAction >= todayISO() && l.nextAction <= addDays(7);
const isApptFs = (fs) => fs === 'rvweek' || fs in RV_AHEAD;
const apptMatch = (fs) => fs === 'rvweek' ? isWeekAppt : (l) => l.status === 'rv' && l.nextAction === addDays(RV_AHEAD[fs]);
const fsMatch = (fs) => fs === 'sms' ? (l) => smsDue(l).length > 0 : fs === 'rvtoday' ? isTodayAppt : isApptFs(fs) ? apptMatch(fs) : (l) => uiStatus(l) === fs;
/* «Ραντεβού σήμερα»: τα ραντεβού της ημέρας ανά ώρα (+ όσοι ήρθαν σήμερα, για να μένουν ορατοί). Το στάδιο αλλάζει με το ίδιο select της λίστας → statusPatch (attendedAt/χρέωση). */
/* Ραντεβού της ημέρας: όσα είναι για σήμερα (Ραντεβού), όσα έγιναν σήμερα, και όσα ακυρώθηκαν / δεν ήρθαν ΣΗΜΕΡΑ.
   Οι παλιές ακυρώσεις και τα no-show που απλώς έχουν «ξαναπάρε» με σημερινή ημερομηνία ΔΕΝ είναι ραντεβού της ημέρας — είναι τηλεφωνήματα
   (7/12/2026: έδειχνε 12 «ραντεβού σήμερα» ενώ ήταν 4· τα 8 ήταν ακυρώσεις προηγούμενων ημερών). */
let _stAtSrc = null, _stAt = null;
function statusChangedOn(l) { // ημέρα (ώρα Ελλάδας του browser) της τελευταίας αλλαγής σταδίου
  if (_stAtSrc !== S.act) { _stAtSrc = S.act; _stAt = new Map(); for (const a of S.act) { if (a.type !== 'status' || !String(a.body || '').startsWith('Στάδιο')) continue; const t = Date.parse(a.at); if (!(t <= (_stAt.get(a.leadId) || 0))) _stAt.set(a.leadId, t); } }
  const t = _stAt.get(l.id); return t ? isoDate(new Date(t)) : '';
}
const isTodayAppt = (l) => (l.status === 'rv' && l.nextAction === todayISO()) || l.attendedAt === todayISO()
  || (['noshow', 'cancel'].includes(l.status) && l.nextAction === todayISO() && statusChangedOn(l) === todayISO());
function todayApptTableHTML(ls) {
  const d = new Date().toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' });
  const pend = ls.filter((l) => l.status === 'rv').length;
  const head = `<div class="lsec" style="display:block"><b>📅 Ραντεβού σήμερα · ${esc(d)}</b> · ${ls.length} σύνολο${ls.length - pend ? ` · <span style="color:var(--good)">${ls.length - pend} ολοκληρώθηκαν</span>` : ''}${pend ? ` · <b>${pend} σε αναμονή</b>` : ''}</div>`;
  if (!ls.length) return head + '<div class="empty">Κανένα ραντεβού για σήμερα.</div>';
  if (isMob()) return head + leadCardsHTML(ls, 'appt');
  return head + '<table><thead><tr><th>Ώρα</th><th>Όνομα</th><th>Τηλέφωνο</th><th>Κλινική</th><th>Επιβεβαίωση</th><th>Στάδιο</th><th>Τελευταία σημείωση</th></tr></thead><tbody>' + ls.map((l) => {
    const c = clinicById(l.clinicId), note = lastNote(l);
    return `<tr data-id="${l.id}"${l.status !== 'rv' ? ' style="opacity:.7"' : ''}>
      <td class="mono"><b>${hhmm(l.apptTime) || '—'}</b></td>
      <td><b data-act="open" style="cursor:pointer">${esc(l.name)}</b>${areaChips(l) ? '<div style="margin-top:3px">' + areaChips(l) + '</div>' : ''}</td>
      <td class="mono" style="font-size:12.5px">${l.phone ? telLink(l.phone) + `<button class="copybtn" data-copy="${esc(l.phone)}" title="Αντιγραφή">${COPY_ICON}</button>` : '—'}</td>
      <td>${esc(c ? c.name : '—')}</td>
      <td style="white-space:nowrap">${l.confirmedAt ? '<span class="chip show">Επιβεβαιωμένο ✓</span>' : (l.status === 'rv' ? '<span class="chip plain">Ανεπιβεβαίωτο</span>' : '')}</td>
      <td><select data-f="status">${statusOptions(l)}</select></td>
      <td style="font-size:12px;color:var(--soft);max-width:260px">${note ? esc(note.text.slice(0, 120)) : ''}</td>
    </tr>`;
  }).join('') + '</tbody></table>';
}
function confirmTableHTML(ls, fs = 'confirm') {
  const fmt = (iso, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(iso + 'T12:00:00').toLocaleDateString('el-GR', o);
  const week = fs === 'rvweek';
  const d = week ? `εβδομάδας · ${fmt(todayISO(), { day: 'numeric', month: 'short' })} – ${fmt(addDays(7), { day: 'numeric', month: 'short' })}` : fmt(addDays(RV_AHEAD[fs]));
  const conf = ls.filter((l) => l.confirmedAt).length;
  const head = `<div class="lsec" style="display:block"><b>Ραντεβού ${esc(d)}</b> · ${ls.length} σύνολο · <span style="color:var(--good)">${conf} επιβεβαιωμένα</span>${ls.length - conf ? ` · <b style="color:var(--crit)">${ls.length - conf} προς επιβεβαίωση</b>` : ' ✓'}</div>`;
  if (!ls.length) return head + `<div class="empty">Κανένα ραντεβού ${week ? 'αυτή την εβδομάδα' : 'για ' + esc(d)}.</div>`;
  if (isMob()) return head + leadCardsHTML(ls, 'confirm');
  return head + '<table><thead><tr>' + (week ? '<th>Ημέρα</th>' : '') + '<th>Ώρα</th><th>Όνομα</th><th>Τηλέφωνο</th><th>Κλινική</th><th>Τελευταία σημείωση</th><th>Επιβεβαίωση</th></tr></thead><tbody>' + ls.map((l) => {
    const c = clinicById(l.clinicId), note = lastNote(l);
    return `<tr data-id="${l.id}"${l.confirmedAt ? ' style="opacity:.7"' : ''}>${week ? `<td style="white-space:nowrap">${esc(fmt(l.nextAction, { weekday: 'short', day: 'numeric', month: 'numeric' }))}</td>` : ''}
      <td class="mono"><b>${hhmm(l.apptTime) || '—'}</b></td>
      <td><b data-act="open" style="cursor:pointer">${esc(l.name)}</b>${areaChips(l) ? '<div style="margin-top:3px">' + areaChips(l) + '</div>' : ''}</td>
      <td class="mono" style="font-size:12.5px">${l.phone ? telLink(l.phone) + `<button class="copybtn" data-copy="${esc(l.phone)}" title="Αντιγραφή">${COPY_ICON}</button>` : '—'}</td>
      <td>${esc(c ? c.name : '—')}</td>
      <td style="font-size:12px;color:var(--soft);max-width:260px">${note ? esc(note.text.slice(0, 120)) : ''}</td>
      <td style="white-space:nowrap">${l.confirmedAt ? `<span class="chip show">Επιβεβαιωμένο ✓</span> <button class="btn small" data-act="unconfirm" title="Αναίρεση επιβεβαίωσης">↺</button>` : '<button class="btn small primary" data-act="confirm">✓ Επιβεβαιώθηκε</button>'}</td>
    </tr>`;
  }).join('') + '</tbody></table>';
}
/* Όψεις ημέρας στα Leads (οδηγία 4/12/2026): κάθε lead εμφανίζεται τη μέρα της «επόμενης ενέργειάς» του, για να μη μπλέκονται όλα μαζί.
   today = τηλεφωνήματα με ημέρα ≤ σήμερα (τα εκπρόθεσμα μένουν μέχρι να γίνουν) + όσα ΔΕΝ έχουν ημέρα (▲) · neo = νέα leads ·
   next = από αύριο και μετά, ανά μέρα · nodate = μόνο τα ▲ · all = όλα, όπως πριν. Φίλτρο σταδίου ή αναζήτηση → ισχύει το «all». */
let leadDay = 'today';
try { leadDay = localStorage.getItem('astra-leadday') || 'today'; } catch { /* storage blocked */ }
const isCallLead = (l) => !['rv', 'show', 'won', 'lost', 'neo'].includes(l.status); // θέλει τηλεφώνημα: Δεν απάντησε / Επικοινωνία / No show / Ακύρωση
const noDate = (l) => isCallLead(l) && !l.nextAction;
const dueLead = (l) => !!l.nextAction && ((isCallLead(l) && l.nextAction <= todayISO()) || (l.status === 'rv' && l.nextAction < todayISO())); // + ραντεβού που πέρασε χωρίς αποτέλεσμα
/* Κυριακή (οδηγία 6/12/2026): καλούμε ΜΟΝΟ τα νέα leads. Ό,τι άλλο ήταν για Κυριακή ή έμεινε από πριν εμφανίζεται τη Δευτέρα ως εκπρόθεσμο. */
const isSunday = () => new Date().getDay() === 0;
const DAY_VIEWS = { today: (l) => l.status === 'neo' || (!isSunday() && (dueLead(l) || noDate(l))), neo: (l) => l.status === 'neo', next: (l) => isCallLead(l) && !!l.nextAction && l.nextAction > todayISO(), nodate: noDate };
const leadDayNow = () => ($('flStatus').value || $('flSearch').value.trim() || !DAY_VIEWS[leadDay] ? 'all' : leadDay);
function renderLeadDayBar() {
  const fc = $('flClinic').value, base = workLeads().filter((l) => !fc || l.clinicId === fc), day = leadDayNow();
  const n = (k) => base.filter(DAY_VIEWS[k]).length - (k === 'today' ? base.filter(DAY_VIEWS.neo).length : 0), late = isSunday() ? 0 : base.filter((l) => dueLead(l) && l.nextAction < todayISO()).length, nd = n('nodate');
  const b = (k, label, cnt, extra = '', cls = '') => `<button type="button" class="seg${day === k ? ' on' : ''}${cls}" data-day="${k}">${label}${cnt === '' ? '' : `<i>${cnt}</i>`}${extra}</button>`;
  $('leadDayBar').innerHTML = b('today', 'Σήμερα', n('today'), late ? `<i class="late" title="Εκπρόθεσμα τηλεφωνήματα">${late}<span class="dsk"> εκπρόθεσμα</span></i>` : '')
    + b('neo', 'Νέα', n('neo')) + b('next', '<span class="dsk">Επόμενες μέρες</span><span class="mob">Επόμενα</span>', n('next')) + b('all', 'Όλα', '')
    + (nd ? `<button type="button" class="seg warn${day === 'nodate' ? ' on' : ''}" data-day="nodate" title="Leads που περιμένουν τηλεφώνημα αλλά δεν έχουν ημέρα — βάλε επόμενη ενέργεια">▲ Χωρίς ημέρα<i>${nd}</i></button>` : '');
  const on = $('leadDayBar').querySelector('.seg.on'), bar = $('leadDayBar'); // η επιλεγμένη όψη να φαίνεται πάντα (στο κινητό η μπάρα κυλάει οριζόντια)
  if (on && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2);
}
$('leadDayBar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-day]'); if (!b) return;
  leadDay = b.dataset.day; $('flStatus').value = ''; $('flSearch').value = '';
  try { localStorage.setItem('astra-leadday', leadDay); } catch { /* storage blocked */ }
  leadAnim();
  renderLeads();
});
/* Λίστα ημέρας: ενότητες με τίτλο (▲ χωρίς ημέρα → εκπρόθεσμα → σήμερα · ή ανά μέρα για τις «Επόμενες μέρες»). */
function dayListHTML(ls, day) {
  const dl = (d) => new Date(d + 'T12:00:00').toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' });
  const sec = (title, xs, cls = 'plain') => (xs.length ? `<div class="lsec"><span>${title}</span><span class="chip ${cls}">${xs.length}</span></div><div class="tablewrap">${leadTableHTML(xs)}</div>` : '');
  if (day === 'next') return [...new Set(ls.map((l) => l.nextAction))].sort().map((d) => sec(dl(d), ls.filter((l) => l.nextAction === d))).join('');
  const t = todayISO();
  const isNew = (l) => l.status === 'neo';
  return (isSunday() ? '<div class="lsec" style="display:block"><span class="tmeta" style="font-weight:400">Κυριακή: μόνο τα νέα leads. Τα υπόλοιπα τηλεφωνήματα θα εμφανιστούν αύριο ως εκπρόθεσμα.</span></div>' : '')
    + sec('Νέα leads', ls.filter(isNew).sort((a, b) => String(b.createdTime || '').localeCompare(String(a.createdTime || ''))), 'neo')
    + sec('<span style="color:var(--crit)">▲</span> Χωρίς επόμενη ενέργεια — βάλε ημέρα', ls.filter(noDate), 'lost')
    + sec('Εκπρόθεσμα', ls.filter((l) => !isNew(l) && l.nextAction && l.nextAction < t), 'lost')
    + sec('Για σήμερα', ls.filter((l) => !isNew(l) && l.nextAction === t));
}
function filteredLeads() {
  const fc = $('flClinic').value, fs = $('flStatus').value, q = $('flSearch').value.trim().toLowerCase();
  const day = leadDayNow();
  let ls = workLeads();
  if (fc) ls = ls.filter((l) => l.clinicId === fc);
  if (day !== 'all') {
    ls = ls.filter(DAY_VIEWS[day]);
    if (fc && flSub && flSubClinic === fc) ls = ls.filter(subMatch);
    if (day === 'neo') return ls.sort((a, b) => String(b.createdTime || '').localeCompare(String(a.createdTime || '')));
    return ls.sort((a, b) => String(a.nextAction || '').localeCompare(String(b.nextAction || '')) || (hhmm(a.apptTime) || '99').localeCompare(hhmm(b.apptTime) || '99') || String(b.createdTime || '').localeCompare(String(a.createdTime || '')));
  }
  if (fs) ls = ls.filter(fsMatch(fs)); else ls = ls.filter((l) => !isGone(l)); // τα χαμένα μόνο αν πατηθεί το φίλτρο τους
  if (q) ls = ls.filter((l) => hitQ(q, l.name + ' ' + l.phone + ' ' + l.email, l.phone));
  if (fc && flSub && flSubClinic === fc) ls = ls.filter(subMatch);
  if (isApptFs(fs) || fs === 'rvtoday') ls.sort((a, b) => String(a.nextAction || '').localeCompare(String(b.nextAction || '')) || (hhmm(a.apptTime) || '99').localeCompare(hhmm(b.apptTime) || '99'));
  else { // τα κλεισμένα ραντεβού ταξινομούνται με το ΠΟΤΕ κλείστηκαν (τελευταίο «Στάδιο → Ραντεβού» στο ιστορικό) → το πιο πρόσφατο κλείσιμο πάνω πάνω· τα υπόλοιπα με την ώρα που ήρθε το lead
    const booked = {};
    for (const x of S.act) if (x.type === 'status' && String(x.body || '').startsWith('Στάδιο → ' + STATUS.rv) && String(x.at) > (booked[x.leadId] || '')) booked[x.leadId] = String(x.at);
    const key = (l) => { const t = new Date((l.status === 'rv' && booked[l.id]) || l.createdTime || 0).getTime(); return Number.isFinite(t) ? t : 0; };
    ls.sort((a, b) => (Number(b.status === 'neo') - Number(a.status === 'neo')) || (Number(noDate(b)) - Number(noDate(a))) || String(b.topAt || '').localeCompare(String(a.topAt || '')) || key(b) - key(a)); // ▲ χωρίς επόμενη ενέργεια πάνω πάνω· // όσα πατήθηκαν «πάνω πάνω» πρώτα (το πιο πρόσφατο πάτημα πρώτο)
  }
  return ls;
}
let leadView = 'list';
try { leadView = localStorage.getItem('astra-leadview') || 'list'; } catch { /* storage blocked */ }
document.querySelector('.viewtoggle').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  leadView = b.dataset.view;
  try { localStorage.setItem('astra-leadview', leadView); } catch { /* storage blocked */ }
  renderLeads();
});
const normPhone = (p) => String(p || '').replace(/\D/g, '').slice(-10);
function dupGroups() {
  /* Διπλό = ίδια κλινική ΚΑΙ (ίδιο τηλέφωνο ή ίδιο email + ίδιο όνομα). Ποτέ μεταξύ κλινικών· το όνομα μόνο του δεν αρκεί. */
  const map = {}, seen = new Set(), out = [];
  const add = (k, l) => { (map[k] = map[k] || []).push(l); };
  S.leads.forEach((l) => {
    const ph = normPhone(l.phone); if (ph.length >= 8) add(l.clinicId + '|p|' + ph, l);
    const em = String(l.email || '').trim().toLowerCase(), nm = normTxt(l.name).trim(); if (em && nm) add(l.clinicId + '|e|' + em + '|' + nm, l);
  });
  Object.values(map).filter((g) => g.length > 1).forEach((g) => { const g2 = g.filter((l) => !seen.has(l.id)); if (g2.length > 1) { g2.forEach((l) => seen.add(l.id)); out.push(g2); } });
  return out;
}
const STATUS_RANK = { neo: 0, lost: 1, epik: 2, think: 2, noshow: 2, cancel: 2, rv: 3, show: 4, won: 9 };
async function mergeGroup(g) {
  const sorted = [...g].sort((a, b) => (STATUS_RANK[b.status] - STATUS_RANK[a.status]) || String(b.createdTime || '').localeCompare(String(a.createdTime || '')));
  const primary = sorted[0], dups = sorted.slice(1);
  const patch = {};
  const amt = Math.max(...sorted.map((l) => +l.amount || 0));
  if (amt > (+primary.amount || 0)) patch.amount = amt;
  const notes = sorted.map((l) => l.notes).filter(Boolean).join(' · ');
  if (notes && notes !== primary.notes) patch.notes = notes;
  if (!primary.email) { const e = sorted.find((l) => l.email); if (e) patch.email = e.email; }
  const otherPh = [...new Set(dups.map((l) => l.phone).filter((ph) => ph && normPhone(ph) !== normPhone(primary.phone)))]; // δεύτερο τηλέφωνο δεν χάνεται
  if (otherPh.length) patch.notes = [patch.notes || primary.notes, 'Άλλο τηλέφωνο: ' + otherPh.join(', ')].filter(Boolean).join(' · ');
  for (const d of dups) {
    for (const cl of S.calls.filter((x) => x.leadId === d.id)) {
      try { await data.update('call_log', cl.id, { leadId: primary.id }); } catch { /* δευτερεύον */ }
    }
    for (const a of S.act.filter((x) => x.leadId === d.id)) {
      try { await data.update('activity', a.id, { leadId: primary.id }); } catch { /* δευτερεύον */ }
    }
    await trashRemove('leads', d.id);
  }
  if (Object.keys(patch).length) await data.update('leads', primary.id, patch);
  await logAct(primary.id, 'note', 'Συγχωνεύτηκαν ' + dups.length + ' διπλές εγγραφές (ίδια στοιχεία)');
}
async function mergeAllDups() {
  const groups = dupGroups();
  for (const g of groups) await mergeGroup(g);
  await refresh();
  toast('Συγχωνεύτηκαν ' + groups.length + ' ομάδες διπλών leads.');
}
function renderDupBanner() {
  const groups = dupGroups();
  const el = $('dupBanner');
  el.hidden = !groups.length;
  if (groups.length) {
    el.innerHTML = `<div class="dupbanner"><span>Βρέθηκαν <b>${groups.length}</b> πιθανά διπλά leads (ίδια κλινική και ίδιο τηλέφωνο ή email): ${groups.slice(0, 3).map((g) => esc(g[0].name)).join(', ')}${groups.length > 3 ? '…' : ''}</span><button class="btn small" id="btnMergeDups">Συγχώνευση όλων</button></div>`;
    $('btnMergeDups').onclick = mergeAllDups;
  }
}
function kanbanCard(l) {
  const c = clinicById(l.clinicId);
  const d = l.createdTime ? new Date(l.createdTime) : null;
  return `<div class="kcard" draggable="true" data-id="${l.id}">
    <b>${esc(l.name)}</b>
    <span class="ksub">${esc(c ? c.name : '—')}${d && !isNaN(d) ? ' · ' + d.toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) : ''}</span>
    ${petrosChip(l)}${apptBadge(l)}
    ${+l.amount ? `<span class="kamt">${eur(+l.amount)}</span>` : ''}
  </div>`;
}
/* Ώρα/ημέρα ραντεβού ορατή απευθείας (χωρίς άνοιγμα καρτέλας): μόνο για leads στο στάδιο «Ραντεβού» με ημερομηνία */
function apptBadge(l) {
  if (l.status !== 'rv' || !l.nextAction) return '';
  const d = new Date(l.nextAction + 'T12:00:00'); if (isNaN(d)) return '';
  const over = l.nextAction < todayISO();
  const txt = d.toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' }) + (l.apptTime ? ' · ' + hhmm(l.apptTime) : '');
  return `<span class="apptb" style="display:inline-block;margin-top:3px;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600;background:${over ? 'rgba(200,40,40,.12)' : 'rgba(40,120,80,.12)'};color:${over ? 'var(--crit)' : 'var(--ok, #1d6b4a)'}" title="Ραντεβού">📅 ${txt}</span>`;
}
function renderKanban(ls) {
  const fsK = $('flStatus').value;
  $('leadKanban').innerHTML = Object.keys(UI_STATUS).filter((k) => fsK === k || !GONE_COLS.includes(k)).map((k) => {
    const col = ls.filter((l) => uiStatus(l) === k);
    return `<div class="kcol" data-status="${k}">
      <div class="khead"><span class="chip ${k}">${UI_STATUS[k]}</span><span class="mono" style="font-size:12px">${col.length}</span></div>
      ${col.map(kanbanCard).join('')}
    </div>`;
  }).join('');
}
const kb = $('leadKanban');
kb.addEventListener('dragstart', (e) => { const c = e.target.closest('.kcard'); if (!c) return; e.dataTransfer.setData('text/plain', c.dataset.id); c.classList.add('dragging'); });
kb.addEventListener('dragend', (e) => { const c = e.target.closest('.kcard'); if (c) c.classList.remove('dragging'); });
kb.addEventListener('dragover', (e) => { const col = e.target.closest('.kcol'); if (!col) return; e.preventDefault(); col.classList.add('dragover'); });
kb.addEventListener('dragleave', (e) => { const col = e.target.closest('.kcol'); if (col) col.classList.remove('dragover'); });
kb.addEventListener('drop', async (e) => {
  const col = e.target.closest('.kcol'); if (!col) return;
  e.preventDefault(); col.classList.remove('dragover');
  const id = e.dataTransfer.getData('text/plain'); const st = col.dataset.status;
  await setUiStatus(id, st, ' (kanban)');
});
kb.addEventListener('click', (e) => { const c = e.target.closest('.kcard'); if (c) openLeadModal(c.dataset.id); });
function renderLeads() {
  fillClinicSelect($('flClinic'), 'Όλες οι κλινικές', true);
  renderLeadDayBar();
  renderLeadClinicBar();
  renderLeadSubBar();
  const ls = filteredLeads();
  const dayV = leadDayNow();
  const fsNow = $('flStatus').value;
  const fc = $('flClinic').value, q = $('flSearch').value.trim().toLowerCase();
  const funnelBase = workLeads().filter((l) => (!fc || l.clinicId === fc) && hitQ(q, l.name + ' ' + l.phone + ' ' + l.email, l.phone));
  $('leadFunnel').innerHTML = funnelHTML(funnelBase, fsNow);
  renderDupBanner();
  document.querySelectorAll('.viewtoggle button').forEach((b) => b.classList.toggle('on', b.dataset.view === leadView));
  const lv = isMob() ? 'list' : leadView; // στο κινητό πάντα λίστα (κάρτες)
  $('leadTable').classList.toggle('ascards', isMob());
  $('leadTable').hidden = lv !== 'list';
  $('leadKanban').hidden = lv !== 'kanban';
  if (['today', 'next', 'nodate'].includes(dayV)) { $('leadTable').hidden = false; $('leadKanban').hidden = true; }
  else if (lv === 'kanban' && !isApptFs(fsNow) && fsNow !== 'rvtoday' && fsNow !== 'sms') { renderKanban(ls); return; }
  const el = $('leadTable');
  if (!S.leads.length) {
    el.innerHTML = '<div class="empty"><div class="big">Κανένα lead ακόμα</div>Μόλις συνδέσεις τα Google Sheets στις κλινικές, τα leads θα εμφανίζονται εδώ με ένα κλικ στο «Συγχρονισμός». Μπορείς και χειροκίνητα με «+ Νέο lead».</div>';
    return;
  }
  if (fsNow === 'sms') { el.hidden = false; $('leadKanban').hidden = true; el.innerHTML = smsListHTML(ls); return; }
  if (fsNow === 'rvtoday') { el.hidden = false; $('leadKanban').hidden = true; el.innerHTML = todayApptTableHTML(ls); return; }
  if (isApptFs(fsNow)) { el.hidden = false; $('leadKanban').hidden = true; el.innerHTML = confirmTableHTML(ls, fsNow); return; }
  if (!ls.length) { el.innerHTML = dayV === 'today' ? '<div class="empty"><div class="big">Τίποτα για σήμερα ✓</div>Κανένα νέο lead και όλα τα τηλεφωνήματα της ημέρας έγιναν. Δες τις «Επόμενες μέρες».</div>' : dayV === 'neo' ? '<div class="empty">Κανένα νέο lead.</div>' : '<div class="empty">Κανένα αποτέλεσμα με αυτά τα φίλτρα.</div>'; return; }
  if (['today', 'next', 'nodate'].includes(dayV)) { el.innerHTML = dayListHTML(ls, dayV); return; }
  if ($('flClinic').value) { el.innerHTML = leadTableHTML(ls); return; }
  /* Όλες οι κλινικές → ομαδοποίηση ανά κλινική, κάθε ομάδα ανοιγοκλείνει (η κατάσταση μένει αποθηκευμένη) */
  let closed = []; try { closed = JSON.parse(localStorage.getItem('astra-leadgrp-closed') || '[]'); } catch { /* storage blocked */ }
  const groups = S.clinics.map((c) => ({ id: c.id, name: c.name, ls: ls.filter((l) => l.clinicId === c.id) })).filter((g) => g.ls.length);
  const orphan = ls.filter((l) => !clinicById(l.clinicId)); if (orphan.length) groups.push({ id: '_none', name: 'Χωρίς κλινική', ls: orphan });
  groups.sort((a, b) => String(b.ls[0].createdTime || '').localeCompare(String(a.ls[0].createdTime || ''))); // πρώτη η κλινική με το πιο πρόσφατο lead
  el.innerHTML = groups.map((g) => {
    const nNew = g.ls.filter((l) => l.status === 'neo').length, nRv = g.ls.filter((l) => l.status === 'rv').length;
    return `<details class="lgrp" data-cid="${g.id}"${closed.includes(g.id) ? '' : ' open'} style="border-bottom:1px solid var(--line, #e6e0d6)">
      <summary style="cursor:pointer;padding:12px 14px;display:flex;gap:10px;align-items:center;font-weight:700;position:sticky;top:var(--lstick, 0px);background:var(--card, #fff);z-index:1"><span>${esc(g.name)}</span><span class="chip plain">${g.ls.length} leads</span>${nNew ? `<span class="chip neo">${nNew} νέα</span>` : ''}${nRv ? `<span class="chip rv">${nRv} ραντεβού</span>` : ''}</summary>
      <div class="tablewrap">${leadTableHTML(g.ls)}</div></details>`;
  }).join('');
}
$('leadTable').addEventListener('toggle', (e) => {
  const d = e.target; if (!d.classList || !d.classList.contains('lgrp')) return;
  let closed = []; try { closed = JSON.parse(localStorage.getItem('astra-leadgrp-closed') || '[]'); } catch { /* storage blocked */ }
  closed = closed.filter((x) => x !== d.dataset.cid); if (!d.open) closed.push(d.dataset.cid);
  try { localStorage.setItem('astra-leadgrp-closed', JSON.stringify(closed)); } catch { /* storage blocked */ }
}, true);
function renderLeadClinicBar() {
  const fs = $('flStatus').value, q = $('flSearch').value.trim().toLowerCase(), cur = $('flClinic').value;
  const dv = leadDayNow();
  const base = workLeads().filter((l) => (dv !== 'all' ? DAY_VIEWS[dv](l) : fs ? fsMatch(fs)(l) : !isGone(l)) && hitQ(q, l.name + ' ' + l.phone + ' ' + l.email, l.phone));
  const chip = (id, name, n, nNew) => `<button type="button" class="btn small${cur === id ? ' primary' : ''}" data-clinic="${id}">${esc(name)} · ${n}${nNew ? ` <b style="color:${cur === id ? 'inherit' : 'var(--crit)'}">(${nNew} νέα)</b>` : ''}</button>`;
  $('leadClinicBar').innerHTML = chip('', 'Όλες', base.length, base.filter((l) => l.status === 'neo').length)
    + S.clinics.filter(teamClinic).map((c) => { const x = base.filter((l) => l.clinicId === c.id); return chip(c.id, c.name, x.length, x.filter((l) => l.status === 'neo').length); }).join('');
}
$('leadClinicBar').addEventListener('click', (e) => { const b = e.target.closest('[data-clinic]'); if (!b) return; $('flClinic').value = b.dataset.clinic; flSub = ''; leadAnim(); renderLeads(); });
$('leadSubBar').addEventListener('click', (e) => { const b = e.target.closest('[data-sub]'); if (!b) return; flSub = b.dataset.sub; flSubClinic = $('flClinic').value; renderLeads(); });
const LEAD_THEAD = '<table><thead><tr><th>Ημ/νία</th><th>Όνομα</th><th>Επικοινωνία</th><th>Κλινική</th><th>Καμπάνια</th><th>Στάδιο</th><th>Επόμενη ενέργεια</th><th class="num">Ποσό αγοράς</th></tr></thead><tbody>';
/* Σημείο & κοινό: για κλινικές με 2 σημεία (π.χ. The Antiagers). Σημείο = απάντηση φόρμας «Πού σε βολεύει;» (→ «Μπορεί να έρθει»),
   κοινό = ad set της διαφήμισης (το sheet το γράφει «Κοινό: AA | Cold | Περιστέρι 5km | W 18+»). */
const noteField = (l, label) => ((String(l.sheetNotes || '').match(new RegExp(label + ':\\s*([^·]*)')) || [])[1] || '').trim();
const NO_AREA = 'Κανένα σημείο';
function leadArea(l) {
  const v = noteField(l, 'Μπορεί να έρθει').replace(/_/g, ' ').trim();
  if (!v || /^(ναι|όχι|οχι|yes|no)(?![\p{L}])/iu.test(v)) return '';
  return /^δεν(?![\p{L}])|κανένα/iu.test(v) ? NO_AREA : v.charAt(0).toUpperCase() + v.slice(1);
}
function leadAudience(l) {
  const parts = noteField(l, 'Κοινό').split('|').map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return '';
  const p = parts.slice(1).filter((x) => !/^[WM]\s?\d|^(IG|FB)$/i.test(x)); // χωρίς πρόθεμα καμπάνιας, ηλικίες, πλατφόρμα
  return (p.length ? p : parts).join(' · ');
}
function areaChips(l) {
  const a = leadArea(l), k = leadAudience(l);
  return (a ? `<span class="chip ${a === NO_AREA ? 'lost' : 'plain'}" title="Σημείο που διάλεξε στη φόρμα">📍 ${esc(a)}</span> ` : '')
    + (k ? `<span class="chip plain" title="Κοινό (ad set) από το οποίο ήρθε">🎯 ${esc(k)}</span>` : '');
}
let flSub = '', flSubClinic = ''; // ισχύει μόνο για την κλινική όπου πατήθηκε · φίλτρο σημείου/κοινού μέσα σε μία κλινική: 'a:<σημείο>' ή 'k:<κοινό>'
const subMatch = (l) => !flSub || (flSub.startsWith('a:') ? leadArea(l) === flSub.slice(2) : leadAudience(l) === flSub.slice(2));
function renderLeadSubBar() {
  const fc = $('flClinic').value, el = $('leadSubBar'); if (!el) return;
  const ls = fc ? S.leads.filter((l) => l.clinicId === fc) : [];
  if (flSubClinic !== fc) flSub = '';
  const count = (fn) => { const m = {}; ls.forEach((l) => { const v = fn(l); if (v) m[v] = (m[v] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const areas = count(leadArea), auds = count(leadAudience);
  if (!areas.length && !auds.length) { el.innerHTML = ''; el.hidden = true; if (flSub) flSub = ''; return; }
  const b = (key, label, n) => `<button type="button" class="btn small${flSub === key ? ' primary' : ''}" data-sub="${esc(key)}">${esc(label)} · ${n}</button>`;
  el.hidden = false;
  el.innerHTML = b('', 'Όλα', ls.length)
    + (areas.length ? '<span class="tmeta" style="margin-left:8px">📍 Σημείο</span>' + areas.map(([v, n]) => b('a:' + v, v, n)).join('') : '')
    + (auds.length ? '<span class="tmeta" style="margin-left:8px">🎯 Κοινό</span>' + auds.map(([v, n]) => b('k:' + v, v, n)).join('') : '');
}
function leadRowHTML(l) {
  const c = clinicById(l.clinicId);
  const d = l.createdTime ? new Date(l.createdTime) : null;
  const dstr = d && !isNaN(d) ? d.toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) : '—';
  const plat = l.platform === 'fb' ? 'FB' : l.platform === 'ig' ? 'IG' : l.platform === 'manual' ? 'χειρ.' : esc(l.platform || '');
  const over = l.nextAction && l.nextAction < todayISO() && !['won', 'lost'].includes(l.status);
  return `<tr data-id="${l.id}">
    <td class="mono" title="${esc(l.createdTime)}" style="white-space:nowrap">${l.topAt ? '<button class="copybtn" data-act="untop" title="Είναι πάνω πάνω · πάτα για να γυρίσει στη θέση του" style="opacity:1">📌</button>' : '<button class="copybtn" data-act="top" title="Πήγαινέ το πάνω πάνω" style="font-size:15px">⬆</button>'} ${dstr}</td>
    <td><b data-act="open" style="cursor:pointer">${esc(l.name)}</b>${petrosChip(l) ? ' ' + petrosChip(l) : ''}${areaChips(l) ? '<div style="margin-top:3px">' + areaChips(l) + '</div>' : ''}${apptBadge(l) ? '<div>' + apptBadge(l) + '</div>' : ''}${l.notes ? `<div style="font-size:11.5px;color:var(--soft)">${esc(l.notes)}</div>` : ''}${l.sheetNotes && !l.notes ? `<div style="font-size:11.5px;color:var(--soft)" title="Σημείωση από το sheet"><span class="srctag">sheet</span> ${esc(l.sheetNotes)}</div>` : ''}</td>
    <td class="mono" style="font-size:12.5px">${l.phone ? telLink(l.phone) + `<button class="copybtn" data-copy="${esc(l.phone)}" title="Αντιγραφή">${COPY_ICON}</button>` : ''}${l.phone && l.email ? '<br>' : ''}${esc(l.email || '')}</td>
    <td>${esc(c ? c.name : '—')}</td>
    <td style="font-size:12.5px">${esc(l.campaign || '—')}${plat ? ` <span class="chip plain">${plat}</span>` : ''}</td>
    <td><select data-f="status">${statusOptions(l)}</select></td>
    <td style="white-space:nowrap">${noDate(l) ? '<span title="Χωρίς επόμενη ενέργεια — βάλε ημέρα" style="color:var(--crit);font-size:15px">▲</span> ' : ''}<input type="date" data-f="nextAction" value="${l.nextAction || ''}" style="${over ? 'color:var(--crit);font-weight:600' : noDate(l) ? 'border-color:var(--crit)' : ''}"> <input type="time" data-f="apptTime" value="${hhmm(l.apptTime)}" title="Ώρα ραντεβού" style="width:92px"></td>
    <td class="num">${l.status === 'won' ? `<input class="amt" data-f="amount" value="${l.amount || ''}" placeholder="0" inputmode="decimal">` : (+l.amount ? eur(+l.amount) : '—')}</td>
  </tr>`;
}
/* ---- Κινητό (≤ 900px): τα leads ως κάρτες αντί για πίνακα — όνομα, στάδιο, πότε, και τα κουμπιά της κλήσης πάνω στην κάρτα. ---- */
const MQ_M = window.matchMedia('(max-width: 900px)');
const isMob = () => MQ_M.matches;
const PHONE_ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';
function agoText(iso) { // «πριν 20′», «πριν 3 ώρες», «χθες», «πριν 4 μέρες»
  const t = Date.parse(iso); if (!t) return '';
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 60) return 'πριν ' + Math.max(1, m) + '′';
  if (m < 1440) { const h = Math.round(m / 60); return 'πριν ' + h + (h === 1 ? ' ώρα' : ' ώρες'); }
  const d = Math.round(m / 1440); return d === 1 ? 'χθες' : 'πριν ' + d + ' μέρες';
}
function leadWhenHTML(l) {
  const t = todayISO();
  if (l.status === 'rv') return apptBadge(l);
  if (l.status === 'neo') { const a = agoText(l.createdTime); return a ? `<span class="lc-when new">Ήρθε ${a}</span>` : ''; }
  if (noDate(l)) return '<span class="lc-when late">▲ Χωρίς ημέρα</span>';
  if (!l.nextAction || !isCallLead(l)) return '';
  if (l.nextAction < t) { const n = Math.round((new Date(t + 'T12:00:00') - new Date(l.nextAction + 'T12:00:00')) / 864e5); return `<span class="lc-when late">Εκπρόθεσμο · ${n} ${n === 1 ? 'μέρα' : 'μέρες'}</span>`; }
  if (l.nextAction === t) return '<span class="lc-when">Κλήση σήμερα</span>';
  return `<span class="lc-when">Κλήση ${new Date(l.nextAction + 'T12:00:00').toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' })}</span>`;
}
function leadCardHTML(l, mode = '') { // mode: '' κανονική · 'confirm' επιβεβαίωση ραντεβού · 'appt' ραντεβού σήμερα
  const c = clinicById(l.clinicId), k = uiStatus(l);
  const callStage = CALL_BTN_STAGES.includes(l.status), n = callStage ? noansTries(l.id) : 0;
  const note = l.notes || l.sheetNotes || '';
  const late = noDate(l) || (l.nextAction && l.nextAction < todayISO() && (isCallLead(l) || l.status === 'rv'));
  const acts = [];
  if (l.phone) acts.push(`<a class="lcbtn call" href="tel:${esc(telHref(l.phone))}" data-tel="1">${PHONE_ICON} Κλήση</a>`);
  if (mode === 'confirm') acts.push(l.confirmedAt ? '<button type="button" class="lcbtn" data-act="unconfirm">↺ Αναίρεση</button>' : '<button type="button" class="lcbtn ok" data-act="confirm">✓ Επιβεβαιώθηκε</button>');
  else if (callStage && !mode) acts.push(`<button type="button" class="lcbtn${n >= 2 ? ' danger' : ''}" data-act="noans">Δεν απάντησε${n ? ' · ' + (n + 1) + 'η' : ''}</button>`, '<button type="button" class="lcbtn" data-act="think">Το σκέφτεται</button>');
  const conf = mode ? (l.confirmedAt ? '<span class="chip show">Επιβεβαιωμένο ✓</span>' : (l.status === 'rv' ? '<span class="chip plain">Ανεπιβεβαίωτο</span>' : '')) : '';
  return `<article class="lcard${late ? ' late' : ''}${l.status === 'neo' ? ' isnew' : ''}" data-id="${l.id}" data-act="open">
    <div class="lc-top"><b class="lc-name">${esc(l.name)}</b><span class="chip ${k}">${esc(UI_STATUS[k] || STATUS[l.status] || '')}</span></div>
    <div class="lc-sub">${esc(c ? c.name : '—')}${l.campaign && !/^\d+$/.test(l.campaign) ? ' · ' + esc(l.campaign) : ''}</div>
    <div class="lc-meta">${leadWhenHTML(l)}${conf}${petrosChip(l)}${areaChips(l)}</div>
    ${note ? `<div class="lc-note">${esc(note)}</div>` : ''}
    <div class="lc-acts">${acts.join('')}${acts.length < 3 ? '<span class="lc-go" aria-hidden="true">›</span>' : ''}</div>
  </article>`;
}
function leadCardsHTML(ls, mode = '') { return '<div class="lcards">' + ls.map((l) => leadCardHTML(l, mode)).join('') + '</div>'; }
function leadTableHTML(ls) { return isMob() ? leadCardsHTML(ls) : LEAD_THEAD + ls.map(leadRowHTML).join('') + '</tbody></table>'; }
/* μικρή κίνηση εισόδου στις κάρτες μόνο όταν ο χρήστης αλλάζει όψη */
let leadAnimT = 0;
function leadAnim() { const el = $('leadTable'); el.dataset.anim = '1'; clearTimeout(leadAnimT); leadAnimT = setTimeout(() => { delete el.dataset.anim; }, 500); }
const setMtop = () => { const m = document.querySelector('.mtop'); if (m) document.documentElement.style.setProperty('--mtop', (m.offsetHeight || 0) + 'px'); };
setMtop(); window.addEventListener('resize', setMtop);
MQ_M.addEventListener('change', () => { setMtop(); if (activeTab === 'leads') renderLeads(); if (activeTab === 'calendar') renderCalendar(); if (activeTab === 'clinicgrowth') renderCG(); });
async function onLeadRowChange(e) {
  const t = e.target, tr = t.closest('[data-id]'); if (!tr) return;
  const id = tr.dataset.id, f = t.dataset.f; if (!f) return;
  try {
    if (f === 'status') {
      await setUiStatus(id, t.value);
    } else if (f === 'amount') {
      const v = parseNum(t.value);
      await updateLead(id, { amount: v }, 'amount', 'Ποσό αγοράς: ' + eur(v));
    } else if (f === 'nextAction') {
      await updateLead(id, t.value ? { nextAction: t.value, confirmedAt: null } : { nextAction: null, apptTime: null, confirmedAt: null }, 'next', t.value ? 'Επόμενη ενέργεια: ' + t.value : 'Καθαρίστηκε');
    } else if (f === 'apptTime') {
      await updateLead(id, { apptTime: t.value || null }, 'next', t.value ? 'Ώρα ραντεβού: ' + t.value : 'Καθαρίστηκε η ώρα');
    }
  } catch (err) { toast('Αποτυχία ενημέρωσης: ' + err.message); }
}
$('leadTable').addEventListener('change', onLeadRowChange);
$('leadTable').addEventListener('click', (e) => {
  /* προβολή «✉ SMS»: τα κουμπιά αποστολής καταγράφουν το μήνυμα όπως και μέσα στην καρτέλα */
  if (e.target.closest('[data-asent],[data-acopy]')) { const row = e.target.closest('[data-id]'); const l = row && leadById(row.dataset.id); if (l) apptClick(e, l); return; }
  if (e.target.closest('[data-fsent],[data-fcopy]')) { followClick(e).then(() => setTimeout(renderLeads, 500)); return; }
  const cf = e.target.closest('[data-act=confirm],[data-act=unconfirm]');
  if (cf) {
    const id = cf.closest('[data-id]').dataset.id, on = cf.dataset.act === 'confirm';
    updateLead(id, { confirmedAt: on ? new Date().toISOString() : null }, 'status', on ? 'Το ραντεβού επιβεβαιώθηκε τηλεφωνικά ✓' : 'Αφαιρέθηκε η επιβεβαίωση ραντεβού')
      .then(() => { toast(on ? 'Επιβεβαιώθηκε ✓' : 'Αναιρέθηκε'); renderLeads(); }).catch((err) => toast('Αποτυχία: ' + err.message));
    return;
  }
  const tp = e.target.closest('[data-act=top],[data-act=untop]');
  if (tp) {
    const on = tp.dataset.act === 'top';
    updateLead(tp.closest('[data-id]').dataset.id, { topAt: on ? new Date().toISOString() : null })
      .then(() => { toast(on ? 'Πήγε πάνω πάνω ⬆' : 'Γύρισε στη θέση του'); if (on) { const g = $('leadTable'); g.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }).catch((err) => toast('Αποτυχία: ' + err.message));
    return;
  }
  const ca = e.target.closest('[data-act=noans],[data-act=think]'); // κουμπιά κλήσης πάνω στην κάρτα (κινητό)
  if (ca) {
    const id = ca.closest('[data-id]').dataset.id;
    if (ca.dataset.act === 'noans' && noansTries(id) >= 2) { openLeadModal(id); toast('3η φορά: πάτα το κουμπί μέσα στην καρτέλα για να γίνει Χαμένο.'); return; } // όχι «Χαμένο» με ένα λάθος άγγιγμα
    ca.disabled = true;
    (ca.dataset.act === 'noans' ? leadNoAnswer(id) : leadThink(id)).catch((err) => { toast('Αποτυχία: ' + err.message); ca.disabled = false; });
    return;
  }
  const b = e.target.closest('[data-act=open]');
  if (b) openLeadModal(b.closest('[data-id]').dataset.id);
});
$('btnLeadsCSV').onclick = () => {
  const ls = filteredLeads();
  if (!ls.length) { toast('Δεν υπάρχουν leads για export.'); return; }
  downloadCSV('astra-leads-' + todayISO() + '.csv',
    ['Ημερομηνία', 'Όνομα', 'Τηλέφωνο', 'Email', 'Κλινική', 'Καμπάνια', 'Πλατφόρμα', 'Στάδιο', 'Ποσό', 'Επόμενη ενέργεια', 'Σημειώσεις', 'Σημειώσεις sheet'],
    ls.map((l) => [l.createdTime, l.name, l.phone, l.email, (clinicById(l.clinicId) || {}).name || '', l.campaign, l.platform, STATUS[l.status] || l.status, l.amount || 0, l.nextAction || '', l.notes, l.sheetNotes]));
};
document.body.addEventListener('click', (e) => {
  const b = e.target.closest('.copybtn'); if (!b) return;
  const v = b.dataset.copy;
  try { navigator.clipboard.writeText(v).then(() => toast('Αντιγράφηκε: ' + v)).catch(() => toast(v)); } catch { toast(v); }
});

/* ============ CAMPAIGNS ============ */
$('btnNewCamp').onclick = () => {
  if (!S.clinics.length) { toast('Φτιάξε πρώτα μια κλινική.'); showTab('clinics'); return; }
  $('campForm').hidden = false; fillClinicSelect($('pf_clinic')); $('pf_month').value = nowMonth(); $('pf_name').focus();
};
$('btnCancelCamp').onclick = () => { $('campForm').hidden = true; };
$('btnSaveCamp').onclick = async () => {
  const name = $('pf_name').value.trim();
  if (!name) { toast('Γράψε όνομα καμπάνιας.'); return; }
  try {
    await data.create('campaigns', {
      clinicId: $('pf_clinic').value, name, platform: $('pf_platform').value,
      month: $('pf_month').value || nowMonth(), spend: parseNum($('pf_spend').value),
      impressions: Math.round(parseNum($('pf_impr').value)), clicks: Math.round(parseNum($('pf_clicks').value)),
      createdAt: new Date().toISOString(),
    });
  } catch (e) { toast('Η αποθήκευση απέτυχε: ' + e.message); return; }
  ['pf_name', 'pf_spend', 'pf_impr', 'pf_clicks'].forEach((i) => { $(i).value = ''; });
  $('campForm').hidden = true; toast('Η καμπάνια αποθηκεύτηκε.');
  await refresh();
};
['fcClinic', 'fcMonth'].forEach((i) => $(i).addEventListener('input', renderCamps));
const campLeads = (cp) => S.leads.filter((l) => l.clinicId === cp.clinicId && l.campaign && cp.name && l.campaign.trim().toLowerCase() === cp.name.trim().toLowerCase());
function renderCamps() {
  fillClinicSelect($('fcClinic'), 'Όλες οι κλινικές');
  const s = SET();
  $('btnMetaSync').hidden = !(s.metaToken && (s.metaAccount || S.clinics.some((c) => c.metaAdAccount)));
  const months = [...new Set(S.camps.map((c) => c.month).filter(Boolean))].sort().reverse();
  const fm = $('fcMonth'); const cur = fm.value;
  fm.innerHTML = '<option value="">Όλοι οι μήνες</option>' + months.map((m) => `<option value="${m}">${mLabel(m)}</option>`).join('');
  if (cur && months.includes(cur)) fm.value = cur;
  const fc = $('fcClinic').value, fmv = fm.value;
  let cs = [...S.camps];
  if (fc) cs = cs.filter((c) => c.clinicId === fc);
  if (fmv) cs = cs.filter((c) => c.month === fmv);
  cs.sort((a, b) => String(b.month || '').localeCompare(String(a.month || '')) || String(a.name).localeCompare(String(b.name)));
  const el = $('campTable');
  if (!S.camps.length) {
    el.innerHTML = '<div class="empty"><div class="big">Καμία καμπάνια ακόμα</div>Καταχώρησε τις καμπάνιες με τη μηνιαία δαπάνη τους — ή σύνδεσε το Meta API στις Ρυθμίσεις για να έρχονται τα νούμερα μόνα τους. Όταν το όνομα ταιριάζει με το campaign_name του Meta, leads, πωλήσεις, CPL και ROAS υπολογίζονται αυτόματα.</div>';
    return;
  }
  if (!cs.length) { el.innerHTML = '<div class="empty">Κανένα αποτέλεσμα με αυτά τα φίλτρα.</div>'; return; }
  const T = { spend: 0, leads: 0, won: 0, rev: 0, impr: 0, clicks: 0 };
  const rows = cs.map((cp) => {
    const ls = campLeads(cp); const won = ls.filter((l) => l.status === 'won');
    const rev = ls.filter(isPaying).reduce((s2, l) => s2 + (+l.amount || 0), 0);
    const cpl = ls.length ? cp.spend / ls.length : 0;
    const roas = cp.spend > 0 ? rev / cp.spend : 0;
    const ctr = cp.impressions > 0 ? 100 * cp.clicks / cp.impressions : 0;
    T.spend += +cp.spend || 0; T.leads += ls.length; T.won += won.length; T.rev += rev; T.impr += +cp.impressions || 0; T.clicks += +cp.clicks || 0;
    const c = clinicById(cp.clinicId);
    const roasCls = cp.spend > 0 ? (roas >= 2 ? 'pos' : roas < 1 ? 'neg' : '') : '';
    return `<tr data-id="${cp.id}">
      <td><b>${esc(cp.name)}</b><div style="font-size:11.5px;color:var(--soft)">${esc(c ? c.name : '—')} · ${esc(cp.platform || '')}</div></td>
      <td class="mono">${cp.month ? mLabel(cp.month) : '—'}</td>
      <td class="num"><input class="amt" data-f="spend" value="${cp.spend || ''}" inputmode="decimal" title="Δαπάνη €"></td>
      <td class="num">${num(cp.impressions)}</td>
      <td class="num">${num(cp.clicks)}${cp.impressions ? `<div style="font-size:10.5px;color:var(--soft)">CTR ${ctr.toFixed(1)}%</div>` : ''}</td>
      <td class="num">${ls.length}</td>
      <td class="num">${ls.length && cp.spend ? eur(cpl) : '—'}</td>
      <td class="num">${won.length}</td>
      <td class="num">${eur(rev)}</td>
      <td class="num ${roasCls}">${cp.spend > 0 ? roas.toFixed(2) + '×' : '—'}</td>
      <td><button class="btn small danger" data-act="delcamp" title="Διαγραφή">✕</button></td>
    </tr>`;
  }).join('');
  el.innerHTML = `<table><thead><tr><th>Καμπάνια</th><th>Μήνας</th><th class="num">Δαπάνη</th><th class="num">Impr.</th><th class="num">Clicks</th><th class="num">Leads</th><th class="num">CPL</th><th class="num">Πωλήσεις</th><th class="num">Έσοδα</th><th class="num">ROAS</th><th></th></tr></thead>
  <tbody>${rows}</tbody>
  <tfoot><tr><td>Σύνολο</td><td></td><td class="num">${eur(T.spend)}</td><td class="num">${num(T.impr)}</td><td class="num">${num(T.clicks)}</td><td class="num">${T.leads}</td><td class="num">${T.leads && T.spend ? eur(T.spend / T.leads) : '—'}</td><td class="num">${T.won}</td><td class="num">${eur(T.rev)}</td><td class="num">${T.spend > 0 ? (T.rev / T.spend).toFixed(2) + '×' : '—'}</td><td></td></tr></tfoot></table>`;
}
$('campTable').addEventListener('change', async (e) => {
  const t = e.target, tr = t.closest('tr'); if (!tr || t.dataset.f !== 'spend') return;
  try { await data.update('campaigns', tr.dataset.id, { spend: parseNum(t.value) }); await refresh(); }
  catch (err) { toast('Αποτυχία: ' + err.message); }
});
let campDel = null;
$('campTable').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act=delcamp]'); if (!b) return;
  const id = b.closest('tr').dataset.id;
  if (campDel !== id) { campDel = id; b.textContent = 'Σίγουρα;'; setTimeout(() => { campDel = null; renderCamps(); }, 2500); return; }
  campDel = null;
  try { await trashRemove('campaigns', id); toast('Η καμπάνια μπήκε στον κάδο.'); await refresh(); }
  catch (err) { toast('Αποτυχία: ' + err.message); }
});
async function metaSyncAll(silent) {
  const s = SET();
  const mk = nowMonth();
  let updated = 0, created = 0, errs = [];
  // Ανά κλινική με δικό της ad account· fallback στο γενικό account των Ρυθμίσεων
  const today = todayISO();
  // metaSince: μετράμε μόνο από αυτή τη μέρα (νέα καμπάνια) — αν είναι στο μέλλον, η κλινική παραλείπεται
  const targets = S.clinics.filter((c) => c.metaAdAccount && !(c.metaSince && c.metaSince > today))
    .map((c) => ({ account: c.metaAdAccount, clinicId: c.id, name: c.name, since: c.metaSince && c.metaSince > mk + '-01' ? c.metaSince : null, filter: String(c.metaFilter || '').trim().toLowerCase(), share: (+c.spendShare || 100) / 100 }));
  if (!targets.length && s.metaAccount) targets.push({ account: s.metaAccount, clinicId: null, name: 'γενικό' });
  {
    for (const t of targets) {
      let ins;
      try { ins = await metaInsights(s.metaToken, t.account, t.since); }
      catch (e) { errs.push(t.name + ': ' + e.message); continue; }
      // Καμπάνιες με το ίδιο όνομα στο Meta αθροίζονται σε μία γραμμή
      const byName = new Map();
      for (const h of ins) {
        const k = h.name.trim().toLowerCase(), p = byName.get(k);
        if (p) { p.spend = +(p.spend + h.spend).toFixed(2); p.impressions += h.impressions; p.clicks += h.clicks; } else byName.set(k, { ...h });
      }
      for (const hit0 of byName.values()) {
        if (t.filter && !hit0.name.toLowerCase().includes(t.filter)) continue; // μόνο οι καμπάνιες της κλινικής μας
        const hit = t.share && t.share < 1 ? { ...hit0, spend: +(hit0.spend * t.share).toFixed(2) } : hit0; // μερίδιο δαπάνης της κλινικής
        const same = S.camps.filter((c) => c.month === mk
          && (t.clinicId ? c.clinicId === t.clinicId : true)
          && c.name.trim().toLowerCase() === hit.name.trim().toLowerCase())
          .sort((a, b) => String(a.id).localeCompare(String(b.id)));
        const cp = same[0];
        // Διπλή γραμμή (δύο συσκευές έκαναν το πρώτο sync της ημέρας ταυτόχρονα): κρατάμε μία, αλλιώς η δαπάνη μετράει δύο φορές
        if (t.clinicId) for (const dup of same.slice(1)) { try { await data.remove('campaigns', dup.id); } catch { /* επόμενο sync */ } }
        if (cp) {
          await data.update('campaigns', cp.id, { spend: hit.spend, impressions: hit.impressions, clicks: hit.clicks });
          updated++;
        } else if (t.clinicId && (hit.spend > 0 || hit.impressions > 0)) {
          await data.create('campaigns', {
            clinicId: t.clinicId, name: hit.name, platform: 'Meta', month: mk,
            spend: hit.spend, impressions: hit.impressions, clicks: hit.clicks,
            createdAt: new Date().toISOString(),
          });
          created++;
        }
      }
    }
  }
  await refresh();
  return { created, updated, errs };
}
$('btnMetaSync').onclick = async () => {
  const b = $('btnMetaSync');
  b.disabled = true; b.textContent = 'Meta sync…';
  try {
    const r = await metaSyncAll(false);
    const parts = [];
    if (r.created) parts.push(r.created + ' νέες καμπάνιες από το Meta');
    if (r.updated) parts.push(r.updated + ' ενημερώθηκαν');
    toast(parts.length ? parts.join(' · ') + ' ✓' : (r.errs[0] || 'Τίποτα προς συγχρονισμό — βάλε Meta Ad Account στις κλινικές.'));
  } catch (e) { toast(e.message); }
  b.disabled = false; b.textContent = '⟳ Meta sync';
};

/* ============ CREATIVES ============ */
$('btnNewCr').onclick = () => {
  if (!S.clinics.length) { toast('Φτιάξε πρώτα μια κλινική.'); showTab('clinics'); return; }
  $('crForm').hidden = false; fillClinicSelect($('cr_clinic')); $('cr_name').focus();
};
$('btnCancelCr').onclick = () => { $('crForm').hidden = true; };
$('btnSaveCr').onclick = async () => {
  const name = $('cr_name').value.trim();
  if (!name) { toast('Γράψε όνομα δημιουργικού.'); return; }
  try {
    await data.create('creatives', {
      clinicId: $('cr_clinic').value, name, adName: $('cr_adname').value.trim(),
      url: $('cr_url').value.trim(), perf: '', notes: $('cr_notes').value.trim(),
      createdAt: new Date().toISOString(),
    }, 'c' + uid());
  } catch (e) { toast('Η αποθήκευση απέτυχε: ' + e.message); return; }
  ['cr_name', 'cr_adname', 'cr_url', 'cr_notes'].forEach((i) => { $(i).value = ''; });
  $('crForm').hidden = true; toast('Το δημιουργικό αποθηκεύτηκε.');
  await refresh();
};
const PERF = { '': '—', top: '🔥 Δουλεύει', ok: '😐 Μέτριο', bad: '❌ Κακό' };
const creativeLeads = (cr) => (cr.adName ? S.leads.filter((l) => l.clinicId === cr.clinicId && l.adName && l.adName.trim().toLowerCase() === cr.adName.trim().toLowerCase()) : []);
let crDel = null;
function renderCreatives() {
  const fc = $('fcClinic').value;
  let list = [...S.cr];
  if (fc) list = list.filter((c) => c.clinicId === fc);
  const el = $('crTable');
  if (!S.cr.length) { el.innerHTML = '<div class="empty">Κανένα δημιουργικό ακόμα. Κράτα εδώ τα creatives κάθε κλινικής με link και ad_name — τα leads μετριούνται μόνα τους.</div>'; return; }
  if (!list.length) { el.innerHTML = '<div class="empty">Κανένα δημιουργικό για αυτή την κλινική.</div>'; return; }
  el.innerHTML = '<table><thead><tr><th>Δημιουργικό</th><th>Κλινική</th><th>ad_name</th><th class="num">Leads</th><th class="num">Πωλήσεις</th><th>Απόδοση</th><th>Link</th><th>Σημειώσεις</th><th></th></tr></thead><tbody>'
    + list.map((cr) => {
      const ls = creativeLeads(cr);
      const won = ls.filter((l) => l.status === 'won').length;
      const c = clinicById(cr.clinicId);
      return `<tr data-id="${cr.id}">
      <td><b>${esc(cr.name)}</b></td>
      <td>${esc(c ? c.name : '—')}</td>
      <td class="mono" style="font-size:12px">${esc(cr.adName || '—')}</td>
      <td class="num">${cr.adName ? ls.length : '—'}</td>
      <td class="num">${cr.adName ? won : '—'}</td>
      <td><select data-f="perf">${Object.entries(PERF).map(([k, v]) => `<option value="${k}"${cr.perf === k ? ' selected' : ''}>${v}</option>`).join('')}</select></td>
      <td>${cr.url ? `<a href="${esc(cr.url)}" target="_blank" rel="noopener">άνοιγμα ↗</a>` : '—'}</td>
      <td style="font-size:12.5px;color:var(--soft)">${esc(cr.notes || '')}</td>
      <td><button class="btn small danger" data-act="delcr">✕</button></td></tr>`;
    }).join('') + '</tbody></table>';
}
$('crTable').addEventListener('change', async (e) => {
  const t = e.target, tr = t.closest('tr'); if (!tr || t.dataset.f !== 'perf') return;
  try { await data.update('creatives', tr.dataset.id, { perf: t.value }); await refresh(); }
  catch (err) { toast('Αποτυχία: ' + err.message); }
});
$('crTable').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act=delcr]'); if (!b) return;
  const id = b.closest('tr').dataset.id;
  if (crDel !== id) { crDel = id; b.textContent = 'Σίγουρα;'; setTimeout(() => { crDel = null; renderCreatives(); }, 2500); return; }
  crDel = null;
  try { await trashRemove('creatives', id); toast('Μπήκε στον κάδο.'); await refresh(); }
  catch (err) { toast('Αποτυχία: ' + err.message); }
});

/* ============ FINANCE ============ */
function finMonths() {
  const ms = new Set([nowMonth()]);
  S.fin.forEach((f) => { const m = monthKey(f.date); if (m) ms.add(m); });
  return [...ms].sort().reverse();
}
$('btnNewFin').onclick = () => {
  $('finForm').hidden = false; $('ff_date').value = todayISO();
  $('ff_fileWrap').hidden = CONFIG.backend !== 'supabase'; $('ff_file').value = '';
  fillFinCats(); fillClinicSelect($('ff_clinic'), '—'); updGross(); $('ff_net').focus();
};
$('btnCancelFin').onclick = () => { $('finForm').hidden = true; };
function fillFinCats() {
  const k = $('ff_kind').value; $('ff_cat').innerHTML = CATS[k].map((c) => `<option>${c}</option>`).join('');
  document.querySelectorAll('#finForm [data-exp]').forEach((el) => { el.hidden = k !== 'expense'; });
  if (!$('ff_pay').options.length) $('ff_pay').innerHTML = PAY_METHODS.map((m) => `<option>${m}</option>`).join('');
  updGross();
}
$('ff_kind').addEventListener('change', fillFinCats);
function updGross() {
  const v = parseNum($('ff_net').value); const vat = +$('ff_vat').value || 0;
  $('ff_gross').textContent = v ? eur(v * (1 + vat / 100)) : '—';
}
$('ff_net').addEventListener('input', updGross);
$('ff_vat').addEventListener('change', updGross);
$('btnSaveFin').onclick = async () => {
  const net = parseNum($('ff_net').value);
  if (!net) { toast('Γράψε καθαρό ποσό.'); return; }
  const vatRate = +$('ff_vat').value;
  const file = $('ff_file').files[0];
  const isExp = $('ff_kind').value === 'expense';
  // Όλα σε ευρώ: Amount (Original) = μικτό €, Currency EUR, ισοτιμία 1.
  const gross = +(net * (1 + vatRate / 100)).toFixed(2);
  let row;
  try {
    row = await data.create('finance', {
      kind: $('ff_kind').value, date: $('ff_date').value || todayISO(),
      category: $('ff_cat').value, clinicId: $('ff_clinic').value || null, description: $('ff_desc').value.trim(),
      net, vatRate, vat: +(gross - net).toFixed(2), gross,
      ...(isExp ? {
        docType: $('ff_doc').value, supplier: $('ff_supplier').value.trim(), country: $('ff_country').value.trim() || 'Greece',
        paymentMethod: $('ff_pay').value, currency: 'EUR', fxRate: 1, amountOrig: gross,
      } : { docType: 'invoice', currency: 'EUR', fxRate: 1, amountOrig: gross }),
    });
  } catch (e) { toast('Η αποθήκευση απέτυχε: ' + e.message); return; }
  $('ff_net').value = ''; $('ff_desc').value = ''; $('ff_file').value = ''; $('ff_supplier').value = ''; updGross();
  $('finForm').hidden = true;
  let msg = 'Η εγγραφή αποθηκεύτηκε.';
  if (file) {
    toast('Η εγγραφή αποθηκεύτηκε — ανεβαίνει το παραστατικό…');
    try { await attachReceipt(row, file); msg = 'Η εγγραφή αποθηκεύτηκε με το παραστατικό της ✓'; }
    catch (e) { msg = 'Η εγγραφή αποθηκεύτηκε, αλλά το παραστατικό δεν ανέβηκε: ' + e.message; }
  }
  toast(msg);
  await refresh();
};
/* Ανεβάζει το παραστατικό στο Drive (φάκελος του μήνα της εγγραφής), το δένει με την εγγραφή
   και το προσθέτει στη λίστα αποδείξεων του μήνα. */
async function attachReceipt(f, file) {
  if (file.size > 40 * 1024 * 1024) throw new Error('Μέγιστο μέγεθος 40MB.');
  const m = monthKey(f.date);
  const up = await uploadReceipt(gcalClient(), m, file);
  await data.update('finance', f.id, { receiptLink: up.link, receiptId: up.id });
  await saveAcctFiles(m, [...acctFiles(m), { name: file.name, driveId: up.id, link: up.link, folderId: up.folderId, size: file.size, at: new Date().toISOString(), by: userEmail(), finId: f.id }]);
}
let finRcId = null;
$('finRcFile').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  const f = S.fin.find((x) => x.id === finRcId);
  if (!file || !f) return;
  toast('Ανέβασμα «' + file.name + '»…');
  try { await attachReceipt(f, file); await refresh(); toast('Το παραστατικό δέθηκε με την εγγραφή ✓'); }
  catch (err) { toast(err.message); }
});
$('fqMonth').addEventListener('input', () => { finAll = false; finToday = false; renderFin(); });
$('ffKindFilter').addEventListener('input', renderFin);
$('btnFinAll').onclick = () => { finAll = !finAll; if (finAll) finToday = false; renderFin(); };
$('btnFinToday').onclick = () => { finToday = !finToday; if (finToday) finAll = false; renderFin(); };
let finDel = null;
function monthRows(mk) { return S.fin.filter((f) => monthKey(f.date) === mk); }
let finToday = false; // «Σήμερα»: η σύνοψη της ημέρας (ίδια με το βραδινό email)
let finAll = false; // «Όλοι οι μήνες»: σύνολα και λίστα από την αρχή, αντί για έναν μήνα
function renderFin() {
  const fq = $('fqMonth'); const cur = fq.value;
  const opts = [...new Set([...finMonths(), ...monthsSince(FIN_START.slice(0, 7))])].sort().reverse();
  fq.innerHTML = opts.map((m) => `<option value="${m}">${mLabel(m)}</option>`).join('');
  fq.value = cur && opts.includes(cur) ? cur : nowMonth();
  const mk = fq.value;
  $('btnFinToday').classList.toggle('primary', finToday); $('btnFinToday').textContent = finToday ? '✓ Σήμερα' : 'Σήμερα';
  $('btnFinAll').classList.toggle('primary', finAll); $('btnFinAll').textContent = finAll ? '✓ Από την αρχή' : 'Από την αρχή';
  renderFinSimple(finToday || finAll ? null : mk, finToday ? todayISO() : null);
  const inQ = finAll ? S.fin : monthRows(mk);
  const inc = inQ.filter((f) => f.kind === 'income'), exp = inQ.filter((f) => f.kind === 'expense');
  const sum = (a, k) => a.reduce((s, f) => s + (+f[k] || 0), 0);
  const vatOut = sum(inc, 'vat'), vatIn = exp.reduce((t, f) => t + deductibleVat(f), 0), vatDue = vatOut - vatIn; // εστίαση/διαμονή: ΦΠΑ μη εκπιπτόμενος
  const cloud = CONFIG.backend === 'supabase';
  const noRc = exp.filter((f) => !driveLink(f.receiptLink)).length;
  $('finTiles').innerHTML = `
    <div class="tile"><div class="lb">Έσοδα (καθαρά)${finAll ? ' · όλοι οι μήνες' : ''}</div><div class="v">${eur(sum(inc, 'net'))}</div><div class="d">${inc.length} εγγραφές</div></div>
    <div class="tile"><div class="lb">Έξοδα (καθαρά)${finAll ? ' · όλοι οι μήνες' : ''}</div><div class="v">${eur(sum(exp, 'net'))}</div><div class="d">${exp.length} εγγραφές${cloud && noRc ? ` · <span class="neg">${noRc} χωρίς παραστατικό</span>` : ''}</div></div>
    <div class="tile"><div class="lb">Αποτέλεσμα</div><div class="v ${sum(inc, 'net') - sum(exp, 'net') >= 0 ? 'pos' : 'neg'}">${eur(sum(inc, 'net') - sum(exp, 'net'))}</div><div class="d">προ φόρων</div></div>
    <div class="tile"><div class="lb">ΦΠΑ εκροών − εισροών</div><div class="v ${vatDue > 0 ? 'neg' : 'pos'}">${eur(vatDue)}</div><div class="d">${vatDue > 0 ? 'για απόδοση' : 'πιστωτικό'} ${finAll ? 'συνολικά' : 'τον μήνα'}</div></div>`;
  const ae = apptEarnings(mk);
  $('finApptTiles').innerHTML = `
    <div class="tile"><div class="lb">Κέρδη από ραντεβού που έγιναν · σύνολο</div><div class="v pos">${eur(ae.total)}</div><div class="d">${ae.n} ραντεβού από την αρχή · χωρίς ΦΠΑ${ae.ad ? ` · αφαιρέθηκαν ${eur(ae.ad)} διαφήμιση που πληρώνουμε εμείς` : ''}</div></div>
    <div class="tile"><div class="lb">Κέρδη από ραντεβού · ${mLabel(mk)}</div><div class="v">${eur(ae.totalM)}</div><div class="d">${ae.nM} ραντεβού τον μήνα</div></div>
    <div class="tile"><div class="lb">Έχουν εισπραχθεί</div><div class="v">${eur(ae.paid)}</div><div class="d">${eur(Math.max(0, ae.fees - ae.paid))} ακόμη προς χρέωση / είσπραξη</div></div>`;
  $('finApptTable').innerHTML = ae.rows.length
    ? '<table><thead><tr><th>Κλινική</th><th>Αμοιβή</th><th class="num">Ραντεβού</th><th class="num">Κέρδος ' + mLabel(mk) + '</th><th class="num">Αμοιβές σύνολο</th><th class="num">− Διαφήμιση που πληρώνουμε</th><th class="num">Κέρδος σύνολο</th><th class="num">Εισπράχθηκαν</th></tr></thead><tbody>'
      + ae.rows.map((r) => `<tr><td>${esc(r.c.name)}</td><td>${esc(r.model)}</td><td class="num">${r.n}</td><td class="num">${eur(r.totalM)}</td><td class="num">${eur(r.fees)}</td><td class="num">${r.ad ? '<span class="neg">−' + eur(r.ad) + '</span>' : '—'}</td><td class="num"><b class="${r.total >= 0 ? '' : 'neg'}">${eur(r.total)}</b></td><td class="num">${eur(r.paid)}</td></tr>`).join('')
      + `<tr><td><b>Σύνολο</b></td><td></td><td class="num"><b>${ae.n}</b></td><td class="num"><b>${eur(ae.totalM)}</b></td><td class="num"><b>${eur(ae.fees)}</b></td><td class="num">${ae.ad ? '<b class="neg">−' + eur(ae.ad) + '</b>' : '—'}</td><td class="num"><b>${eur(ae.total)}</b></td><td class="num"><b>${eur(ae.paid)}</b></td></tr></tbody></table>`
    : '<div class="empty">Κανένα ραντεβού δεν έχει σημανθεί «Πελάτης» ακόμη.</div>';
  const kf = $('ffKindFilter').value;
  let rows = inQ; if (kf) rows = rows.filter((f) => f.kind === kf);
  rows = [...rows].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const el = $('finTable');
  if (!S.fin.length) {
    el.innerHTML = '<div class="empty"><div class="big">Καμία εγγραφή ακόμα</div>Καταχώρησε έσοδα (αμοιβές κλινικών) και έξοδα με τον ΦΠΑ τους — ο μήνας κλείνει μόνος του: σύνολα, αποτέλεσμα και ΦΠΑ για απόδοση. Οι σταθερές χρεώσεις μπαίνουν μία φορά στις «Πάγιες εγγραφές».</div>';
  } else if (!rows.length) {
    el.innerHTML = '<div class="empty">Καμία εγγραφή ' + (finAll ? 'ακόμη.' : 'σε αυτόν τον μήνα.') + '</div>';
  } else {
    const byMonth = !finAll ? '' : '<table style="margin-bottom:18px"><thead><tr><th>Μήνας</th><th class="num">Έσοδα</th><th class="num">Έξοδα</th><th class="num">Αποτέλεσμα</th><th class="num">ΦΠΑ εκροών − εισροών</th></tr></thead><tbody>'
      + finMonths().map((m) => { const r = monthRows(m); const i = r.filter((f) => f.kind === 'income'), x = r.filter((f) => f.kind === 'expense'); const a = sum(i, 'net'), b = sum(x, 'net'), v = sum(i, 'vat') - x.reduce((t, f) => t + deductibleVat(f), 0); return r.length ? `<tr><td>${mLabel(m)}</td><td class="num">${eur(a)}</td><td class="num">${eur(b)}</td><td class="num"><b class="${a - b >= 0 ? '' : 'neg'}">${eur(a - b)}</b></td><td class="num">${eur(v)}</td></tr>` : ''; }).join('')
      + `<tr><td><b>Σύνολο</b></td><td class="num"><b>${eur(sum(inc, 'net'))}</b></td><td class="num"><b>${eur(sum(exp, 'net'))}</b></td><td class="num"><b>${eur(sum(inc, 'net') - sum(exp, 'net'))}</b></td><td class="num"><b>${eur(vatDue)}</b></td></tr></tbody></table>`;
    el.innerHTML = byMonth + '<table><thead><tr><th>Ημ/νία</th><th>Τύπος</th><th>Κατηγορία</th><th>Περιγραφή</th><th>Κλινική</th><th class="num">Καθαρό</th><th class="num">ΦΠΑ</th><th class="num">Μικτό</th>' + (cloud ? '<th>Παραστατικό</th>' : '') + '<th></th></tr></thead><tbody>'
      + rows.map((f) => {
        const c = clinicById(f.clinicId);
        const rc = !cloud ? '' : '<td>' + (driveLink(f.receiptLink)
          ? `<a class="btn small" style="text-decoration:none" href="${esc(f.receiptLink)}" target="_blank" rel="noopener" title="Άνοιγμα στο Drive">📎 Άνοιγμα</a>`
          : `<button class="btn small" data-act="attfin" title="Ανέβασε φωτογραφία ή PDF">⇪ ${f.kind === 'expense' ? '<span class="neg">Λείπει</span>' : 'Προσθήκη'}</button>`) + '</td>';
        return `<tr data-id="${f.id}">
        <td class="mono">${new Date(f.date).toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit', year: '2-digit' })}</td>
        <td><span class="chip ${f.kind === 'income' ? 'won' : 'lost'}">${f.kind === 'income' ? 'Έσοδο' : 'Έξοδο'}</span>${f.recurringId ? ' <span class="chip plain" title="Από πάγια εγγραφή">↻</span>' : ''}${f.kind === 'expense' ? ` <span class="chip plain" title="${DOC_TYPES[f.docType] || DOC_TYPES.receipt}">${f.docType === 'invoice' ? 'Τιμ.' : 'Απόδ.'}</span>` : ''}</td>
        <td>${esc(f.category || '')}</td><td>${f.supplier ? '<b>' + esc(f.supplier) + '</b>' + (f.description ? ' · ' : '') : ''}${esc(f.description || '')}</td><td>${esc(c ? c.name : '')}</td>
        <td class="num">${eur(f.net)}</td><td class="num" title="${f.vatRate}%">${eur(f.vat)}</td><td class="num"><b>${eur(f.gross)}</b></td>${rc}
        <td><button class="btn small danger" data-act="delfin">✕</button></td></tr>`;
      }).join('') + '</tbody></table>';
  }
  renderTaxTiles();
  renderWeeks();
  renderBilling();
  renderRecurring();
  renderSubs();
  renderAccountant();
  renderCashflow();
  renderProfit();
  renderExpChart();
  try { renderOverview(); } catch (e) { console.error(e); } // τα γραφήματα της παλιάς Επισκόπησης ζουν πλέον εδώ
}
$('finTable').addEventListener('click', async (e) => {
  const at = e.target.closest('button[data-act=attfin]');
  if (at) { finRcId = at.closest('tr').dataset.id; $('finRcFile').click(); return; }
  const b = e.target.closest('button[data-act=delfin]'); if (!b) return;
  const id = b.closest('tr').dataset.id;
  if (finDel !== id) { finDel = id; b.textContent = 'Σίγουρα;'; setTimeout(() => { finDel = null; renderFin(); }, 2500); return; }
  finDel = null;
  try { await trashRemove('finance', id); toast('Η εγγραφή μπήκε στον κάδο.'); await refresh(); }
  catch (err) { toast('Αποτυχία: ' + err.message); }
});
$('btnFinCSV').onclick = () => {
  const mk = $('fqMonth').value || nowMonth();
  const rows = monthRows(mk);
  if (!rows.length) { toast('Καμία εγγραφή στον μήνα.'); return; }
  downloadCSV('astra-oikonomika-' + mk + '.csv',
    ['Ημερομηνία', 'Τύπος', 'Κατηγορία', 'Περιγραφή', 'Κλινική', 'Καθαρό', 'ΦΠΑ %', 'ΦΠΑ', 'Μικτό'],
    rows.map((f) => [f.date, f.kind === 'income' ? 'Έσοδο' : 'Έξοδο', f.category, f.description, (clinicById(f.clinicId) || {}).name || '', f.net, f.vatRate, f.vat, f.gross]));
};

/* ---- πάγιες εγγραφές ---- */
$('btnNewRec').onclick = () => {
  $('recForm').hidden = false;
  fillRecCats(); fillClinicSelect($('rf_clinic'), '—'); $('rf_net').focus();
};
$('btnCancelRec').onclick = () => { $('recForm').hidden = true; };
function fillRecCats() {
  const k = $('rf_kind').value; $('rf_cat').innerHTML = CATS[k].map((c) => `<option>${c}</option>`).join('');
  document.querySelectorAll('#recForm [data-exp]').forEach((el) => { el.hidden = k !== 'expense'; });
  if (!$('rf_pay').options.length) $('rf_pay').innerHTML = PAY_METHODS.map((m) => `<option>${m}</option>`).join('');
}
$('rf_kind').addEventListener('change', fillRecCats);
$('btnSaveRec').onclick = async () => {
  const net = parseNum($('rf_net').value);
  if (!net) { toast('Γράψε καθαρό ποσό.'); return; }
  try {
    await data.create('recurring', {
      kind: $('rf_kind').value, category: $('rf_cat').value, description: $('rf_desc').value.trim(),
      clinicId: $('rf_clinic').value || null, net, vatRate: +$('rf_vat').value,
      day: Math.min(28, Math.max(1, Math.round(parseNum($('rf_day').value)) || 1)),
      active: true, createdAt: new Date().toISOString(),
      ...($('rf_kind').value === 'expense' ? { docType: $('rf_doc').value, supplier: $('rf_supplier').value.trim(), paymentMethod: $('rf_pay').value } : {}),
    });
  } catch (e) { toast('Η αποθήκευση απέτυχε: ' + e.message); return; }
  $('rf_net').value = ''; $('rf_desc').value = '';
  $('recForm').hidden = true; toast('Η πάγια εγγραφή αποθηκεύτηκε — θα καταχωρείται κάθε μήνα.');
  await refresh();
  await materializeRecurring();
};
let recDel = null;
function renderRecurring() {
  const el = $('recTable');
  if (!S.rec.length) { el.innerHTML = '<div class="empty">Καμία πάγια εγγραφή. Βάλε εδώ ό,τι επαναλαμβάνεται κάθε μήνα (αμοιβές πελατών, συνδρομές, ενοίκιο) και θα καταχωρείται μόνο του.</div>'; return; }
  el.innerHTML = '<table><thead><tr><th>Τύπος</th><th>Κατηγορία</th><th>Περιγραφή</th><th>Κλινική</th><th class="num">Καθαρό</th><th class="num">ΦΠΑ</th><th class="num">Ημέρα</th><th>Ενεργή</th><th></th></tr></thead><tbody>'
    + S.rec.map((r) => {
      const c = clinicById(r.clinicId);
      return `<tr data-id="${r.id}">
      <td><span class="chip ${r.kind === 'income' ? 'won' : 'lost'}">${r.kind === 'income' ? 'Έσοδο' : 'Έξοδο'}</span></td>
      <td>${esc(r.category || '')}</td><td>${esc(r.description || '')}</td><td>${esc(c ? c.name : '')}</td>
      <td class="num">${eur(r.net)}</td><td class="num">${r.vatRate}%</td><td class="num">${r.day}</td>
      <td><input type="checkbox" data-f="active"${r.active ? ' checked' : ''}></td>
      <td><button class="btn small danger" data-act="delrec">✕</button></td></tr>`;
    }).join('') + '</tbody></table>';
}
$('recTable').addEventListener('change', async (e) => {
  const t = e.target, tr = t.closest('tr'); if (!tr || t.dataset.f !== 'active') return;
  try { await data.update('recurring', tr.dataset.id, { active: t.checked }); await refresh(); }
  catch (err) { toast('Αποτυχία: ' + err.message); }
});
$('recTable').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act=delrec]'); if (!b) return;
  const id = b.closest('tr').dataset.id;
  if (recDel !== id) { recDel = id; b.textContent = 'Σίγουρα;'; setTimeout(() => { recDel = null; renderRecurring(); }, 2500); return; }
  recDel = null;
  try { await trashRemove('recurring', id); toast('Η πάγια εγγραφή μπήκε στον κάδο.'); await refresh(); }
  catch (err) { toast('Αποτυχία: ' + err.message); }
});
/* ---- ετήσιες συνδρομές πελατών: υπενθύμιση 30 μέρες πριν την ανανέωση ---- */
const SUB_WARN_DAYS = 30;
const subName = (s) => (clinicById(s.clinicId) || {}).name || s.clientName || '—';
const subDays = (s) => Math.round((new Date(s.renewDate + 'T12:00:00') - new Date(todayISO() + 'T12:00:00')) / 86400000);
const subsDue = () => S.subs.filter((s) => subDays(s) <= SUB_WARN_DAYS).sort((a, b) => String(a.renewDate).localeCompare(String(b.renewDate)));
function subWhen(s) {
  const d = subDays(s);
  const dt = new Date(s.renewDate + 'T12:00:00').toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: '2-digit' });
  return dt + (d < 0 ? ` · πριν ${-d}μ` : d === 0 ? ' · σήμερα' : d <= SUB_WARN_DAYS ? ` · σε ${d}μ` : '');
}
function plusYear(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y + 1, m - 1, Math.min(d, new Date(y + 1, m, 0).getDate()), 12));
}
let editSubId = null;
function openSubForm(s) {
  editSubId = s ? s.id : null;
  $('subFormTitle').textContent = s ? 'Επεξεργασία συνδρομής' : 'Νέα ετήσια συνδρομή';
  fillClinicSelect($('sf_clinic'), '—');
  $('sf_clinic').value = (s && s.clinicId) || '';
  $('sf_client').value = s ? s.clientName || '' : '';
  $('sf_desc').value = s ? s.description || '' : '';
  $('sf_net').value = s && +s.net ? s.net : '';
  $('sf_vat').value = String(s ? s.vatRate ?? 24 : 24);
  $('sf_date').value = s ? s.renewDate : '';
  $('sf_notes').value = s ? s.notes || '' : '';
  $('subForm').hidden = false;
  $('subForm').scrollIntoView({ block: 'center' });
}
$('btnNewSub').onclick = () => openSubForm(null);
$('btnCancelSub').onclick = () => { $('subForm').hidden = true; editSubId = null; };
$('btnSaveSub').onclick = async () => {
  const clinicId = $('sf_clinic').value || null, clientName = $('sf_client').value.trim();
  if (!clinicId && !clientName) { toast('Διάλεξε κλινική ή γράψε όνομα πελάτη.'); return; }
  if (!$('sf_date').value) { toast('Βάλε ημερομηνία επόμενης ανανέωσης.'); return; }
  const body = {
    clinicId, clientName, description: $('sf_desc').value.trim(),
    net: parseNum($('sf_net').value), vatRate: +$('sf_vat').value,
    renewDate: $('sf_date').value, notes: $('sf_notes').value.trim(),
  };
  try {
    if (editSubId) await data.update('subscriptions', editSubId, body);
    else await data.create('subscriptions', { ...body, createdAt: new Date().toISOString() });
  } catch (e) { toast('Η αποθήκευση απέτυχε: ' + e.message); return; }
  $('subForm').hidden = true; editSubId = null;
  toast('Η συνδρομή αποθηκεύτηκε — θα σου το θυμίσω ' + SUB_WARN_DAYS + ' μέρες πριν.');
  await refresh();
};
/* Ανανέωση: καταχωρεί το έσοδο (αν υπάρχει ποσό) και πάει την ημερομηνία έναν χρόνο μετά. */
async function renewSub(id) {
  const s = S.subs.find((x) => x.id === id); if (!s) return;
  const net = +s.net || 0, vr = +s.vatRate || 0, next = plusYear(s.renewDate);
  try {
    if (net) {
      await data.create('finance', {
        kind: 'income', date: todayISO(), category: 'Αμοιβή διαχείρισης', clinicId: s.clinicId || null,
        description: 'Ετήσια συνδρομή · ' + subName(s) + (s.description ? ' · ' + s.description : ''),
        net, vatRate: vr, vat: +(net * vr / 100).toFixed(2), gross: +(net * (1 + vr / 100)).toFixed(2),
      });
    }
    await data.update('subscriptions', id, { renewDate: next, lastRenewed: todayISO() });
    toast(`Ανανεώθηκε έως ${new Date(next + 'T12:00:00').toLocaleDateString('el-GR')}` + (net ? ` — καταχωρήθηκε έσοδο ${eur(net)}.` : '.'));
    await refresh();
  } catch (err) { toast('Αποτυχία: ' + err.message); }
}
let subDel = null;
function renderSubs() {
  const el = $('subTable');
  if (!S.subs.length) { el.innerHTML = '<div class="empty">Καμία ετήσια συνδρομή. Πρόσθεσε όσους πελάτες πληρώνουν μία φορά τον χρόνο και θα στο θυμίζω πριν την ανανέωση.</div>'; return; }
  const total = S.subs.reduce((t, s) => t + (+s.net || 0), 0);
  el.innerHTML = '<table><thead><tr><th>Πελάτης</th><th>Περιγραφή</th><th class="num">Καθαρό</th><th class="num">Με ΦΠΑ</th><th>Επόμενη ανανέωση</th><th>Σημειώσεις</th><th></th></tr></thead><tbody>'
    + [...S.subs].sort((a, b) => String(a.renewDate).localeCompare(String(b.renewDate))).map((s) => {
      const d = subDays(s), net = +s.net || 0;
      return `<tr data-id="${s.id}">
      <td><b>${esc(subName(s))}</b></td><td>${esc(s.description || '')}</td>
      <td class="num">${net ? eur(net) : '—'}</td><td class="num">${net ? eur(+(net * (1 + (+s.vatRate || 0) / 100)).toFixed(2)) : '—'}</td>
      <td><span class="chip ${d < 0 ? 'lost' : d <= SUB_WARN_DAYS ? 'epik' : 'plain'}">${subWhen(s)}</span></td>
      <td>${esc(s.notes || '')}</td>
      <td style="white-space:nowrap"><button class="btn small" data-act="renewsub" title="Καταχωρεί το έσοδο και μεταθέτει την ανανέωση +1 χρόνο">✓ Ανανεώθηκε</button>
        <button class="btn small" data-act="editsub" title="Επεξεργασία">✎</button>
        <button class="btn small danger" data-act="delsub">✕</button></td></tr>`;
    }).join('')
    + `</tbody><tfoot><tr><td colspan="2"><b>Σύνολο ανά έτος</b></td><td class="num"><b>${eur(total)}</b></td><td colspan="4"></td></tr></tfoot></table>`;
}
$('subTable').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const id = b.closest('tr').dataset.id, act = b.dataset.act;
  if (act === 'editsub') { openSubForm(S.subs.find((s) => s.id === id)); return; }
  if (act === 'renewsub') { b.disabled = true; await renewSub(id); return; }
  if (subDel !== id) { subDel = id; b.textContent = 'Σίγουρα;'; setTimeout(() => { subDel = null; renderSubs(); }, 2500); return; }
  subDel = null;
  try { await trashRemove('subscriptions', id); toast('Η συνδρομή μπήκε στον κάδο.'); await refresh(); }
  catch (err) { toast('Αποτυχία: ' + err.message); }
});
/* Καταχωρεί τις πάγιες του τρέχοντος μήνα, μία φορά η καθεμία. */
async function materializeRecurring() {
  const mk = nowMonth();
  const [y, m] = mk.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  let made = 0;
  for (const r of S.rec.filter((x) => x.active)) {
    if (S.fin.some((f) => f.recurringId === r.id && f.month === mk)) continue;
    const day = Math.min(r.day || 1, lastDay);
    const net = +r.net || 0;
    try {
      await data.create('finance', {
        kind: r.kind, date: `${mk}-${String(day).padStart(2, '0')}`,
        category: r.category, clinicId: r.clinicId || null,
        description: (r.description || r.category) + ' · ' + mLabel(mk),
        net, vatRate: r.vatRate, vat: +(net * r.vatRate / 100).toFixed(2), gross: +(net * (1 + r.vatRate / 100)).toFixed(2),
        recurringId: r.id, month: mk,
        docType: r.docType || 'invoice', supplier: r.supplier || '', paymentMethod: r.paymentMethod || '', country: 'Greece', currency: 'EUR', fxRate: 1,
        amountOrig: +(net * (1 + r.vatRate / 100)).toFixed(2),
      });
      made++;
    } catch { /* θα ξαναδοκιμάσει στο επόμενο άνοιγμα */ }
  }
  if (made) { toast(`Καταχωρήθηκαν ${made} πάγιες εγγραφές για ${mLabel(mk)}.`); await refresh(); }
}

/* ---- Φορολογία: ΦΠΑ μήνα + φόρος 22% έτους + προκαταβολή ---- */
/* Μοντέλο εσόδων Astra: 50€ (ρυθμιζόμενο) ανά ραντεβού που ΕΓΙΝΕ — υπολογίζεται αυτόματα από τα leads
   που ήρθαν στο ιατρείο (show/won), όχι από τα απλώς κλεισμένα (rv) ούτε από χειροκίνητες εγγραφές.
   Ημερομηνία χρέωσης = η μέρα που επιβεβαιώθηκε η προσέλευση (attendedAt), ώστε να πέφτει πάντα
   σε εβδομάδα που δεν έχει κλείσει ακόμη. */
const apptFee = () => +SET().appointmentFee || 50;
/* Αμοιβή ανά ολοκληρωμένο ραντεβού: ανά κλινική (clinics.appt_fee) ή η γενική ρύθμιση. */
const clinicFee = (c) => +(c && c.apptFee) || apptFee();
/* Μερίδιο δαπάνης Meta που πληρώνει η Astra (clinics.spend_share %, π.χ. Karma 50): τα campaigns.spend είναι ήδη το μερίδιό μας. */
/* Ό,τι γράφεται στα campaigns μιας κλινικής με spendShare < 100 είναι ΤΟ ΔΙΚΟ ΜΑΣ μερίδιο (το πληρώνει η Astra).
   Στις υπόλοιπες το budget το πληρώνει η κλινική — δεν είναι έξοδο Astra. */
const ourAdSpend = (c, monthOk = () => true) => (shareOf(c) < 1 ? +S.camps.filter((x) => x.clinicId === c.id && monthOk(x.month)).reduce((s, x) => s + (+x.spend || 0), 0).toFixed(2) : 0);
const ourAdAll = (monthOk) => +S.clinics.reduce((s, c) => s + ourAdSpend(c, monthOk), 0).toFixed(2);
const shareOf = (c) => Math.min(1, Math.max(0.01, (+(c && c.spendShare) || 100) / 100));
/* Πακέτα με διαφορετική αμοιβή στην ίδια κλινική (clinics.fee_options, π.χ. Artista Medico Κανονικό/Φοιτήτρια):
   η επιλογή της ομάδας (leads.fee_option) ή αυτόματα από την «Προσφορά» του lead, αλλιώς το 1ο πακέτο. */
const feeOpts = (c) => (c && Array.isArray(c.feeOptions) ? c.feeOptions : []);
const leadOffer = (l) => ((String(l.sheetNotes || '').match(/Προσφορά:\s*([^·]*)/) || [])[1] || '').trim();
function leadFeeOpt(l, c = clinicById(l.clinicId)) {
  const os = feeOpts(c); if (!os.length) return null;
  const off = leadOffer(l);
  return os.find((o) => o.key === l.feeOption) || (off && os.find((o) => o.match && new RegExp(o.match, 'i').test(off))) || os[0];
}
/* Αμοιβή Astra = 50 % της καθαρής αξίας (ποσό ÷ 1,24 ΦΠΑ) αυτού που πλήρωσε ο πελάτης (leads.amount)·
   αν δεν έχει καταχωρηθεί ποσό ακόμη, πέφτει στο πακέτο (fee_options) ή στη σταθερή αμοιβή της κλινικής. */
const feeFromAmount = (amt) => +((+amt || 0) / 1.24 / 2).toFixed(2);
const leadFee = (l, c = clinicById(l.clinicId)) => { if (c && (c.billingModel === 'leads' || c.billingModel === 'package')) return 0; /* πακέτο: σταθερή συμφωνία, καμία χρέωση ανά ραντεβού */ if ((+l.amount || 0) > 0 && !(c && c.feeFixed)) return feeFromAmount(l.amount); if (c && c.feeNoAmountZero && !c.feeFixed) return 0; /* Jorge: χωρίς ποσό = ήρθε αλλά δεν ολοκλήρωσε → χωρίς αμοιβή */ const o = leadFeeOpt(l, c); return o ? +o.fee : clinicFee(c); }; // feeFixed (Karma, FACEMED): σταθερή αμοιβή, το ποσό αγοράς δεν την αλλάζει
const sumFees = (c, ls) => +ls.reduce((s, l) => s + leadFee(l, c), 0).toFixed(2);
/* «3 × 56,45€ + 1 × 44,35€» για περιγραφές χρέωσης */
function feeBreakdown(c, ls) {
  const g = {}; ls.forEach((l) => { const f = leadFee(l, c); g[f] = (g[f] || 0) + 1; });
  return Object.entries(g).sort((a, b) => b[0] - a[0]).map(([f, n]) => `${n} × ${+f}€`).join(' + ');
}
const isBooked = (l) => ['show', 'won'].includes(l.status);
/* Έσοδα κλινικής = ποσά που πλήρωσαν όσοι ήρθαν (επίσκεψη) ή ξεκίνησαν θεραπεία (πακέτο). */
const isPaying = (l) => ['show', 'won'].includes(l.status) && (+l.amount || 0) > 0;
const revDate = (l) => l.saleDate || l.attendedAt || l.createdTime;
const billDate = (l) => String(l.attendedAt || l.saleDate || l.createdTime || '').slice(0, 10);
/* Κέρδη Astra από ραντεβού που ΕΓΙΝΑΝ (στάδιο «Πελάτης»), ανά κλινική με το μοντέλο της:
   αμοιβή ανά ραντεβού (50 % καθαρής αξίας αν υπάρχει ποσό, αλλιώς πακέτο/σταθερή αμοιβή) ή ποσοστό επί πωλήσεων.
   «Εισπράχθηκαν» = εβδομαδιαίες χρεώσεις με κατάσταση «Πληρώθηκε». Το σύνολο είναι από την αρχή της συνεργασίας. */
/* Κλινική → «Έσοδα & Έξοδα»: όλοι οι μήνες μαζί. Έσοδα Astra = αμοιβές από ραντεβού που έγιναν (ή μερίδιο πωλήσεων),
   Έξοδα Astra = η διαφήμιση που πληρώνουμε εμείς (clinics.spend_share < 100)· ίδιος υπολογισμός με τα «Κέρδη από ραντεβού» των Οικονομικών. */
function clinicMoneyHTML(c) {
  const share = isShare(c);
  const booked = S.leads.filter((l) => l.clinicId === c.id && isBooked(l) && (!share || (+l.amount || 0) > 0));
  const when = (l) => monthKey(share ? (l.saleDate || l.createdTime) : billDate(l));
  const net = (ls) => (share ? shareNet(c, ls) : sumFees(c, ls));
  const camps = S.camps.filter((x) => x.clinicId === c.id);
  const fin = S.fin.filter((f) => f.clinicId === c.id);
  const months = [...new Set([...booked.map(when), ...camps.map((x) => x.month), ...fin.map((f) => monthKey(f.date))].filter(Boolean))].sort().reverse();
  const sumNet = (rows, kind) => +rows.filter((f) => f.kind === kind).reduce((t, f) => t + (+f.net || 0), 0).toFixed(2);
  const row = (ok) => {
    const ls = booked.filter((l) => ok(when(l))); const fees = +net(ls).toFixed(2); const our = ourAdSpend(c, ok);
    const adAll = +(camps.filter((x) => ok(x.month)).reduce((t, x) => t + (+x.spend || 0), 0) / shareOf(c)).toFixed(2);
    const fm = fin.filter((f) => ok(monthKey(f.date))); const exp = sumNet(fm, 'expense');
    return { n: ls.length, fees, our, adAll, exp, inv: sumNet(fm, 'income'), profit: +(fees - our - exp).toFixed(2) };
  };
  const T = row(() => true);
  const paid = +S.billing.filter((b) => b.clinicId === c.id && b.payStatus === 'paid').reduce((t, b) => t + (+b.total || 0), 0).toFixed(2);
  const neg = (v) => (v ? `<span class="neg">−${eur(v)}</span>` : '—');
  const tr = (label, r, bold) => { const w = (x) => (bold ? `<b>${x}</b>` : x); return `<tr><td>${w(label)}</td><td class="num">${w(r.n)}</td><td class="num">${w(eur(r.fees))}</td><td class="num">${neg(r.our + r.exp)}</td><td class="num"><b class="${r.profit >= 0 ? '' : 'neg'}">${eur(r.profit)}</b></td><td class="num">${r.inv ? eur(r.inv) : '—'}</td><td class="num">${r.adAll ? eur(r.adAll) : '—'}</td></tr>`; };
  const list = [...fin].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return `<div class="tiles section">
      <div class="tile"><div class="lb">Έσοδα Astra · σύνολο</div><div class="v pos">${eur(T.fees)}</div><div class="d">${T.n} ραντεβού που έγιναν · χωρίς ΦΠΑ</div></div>
      <div class="tile"><div class="lb">Έξοδα Astra · σύνολο</div><div class="v ${T.our + T.exp ? 'neg' : ''}">${eur(T.our + T.exp)}</div><div class="d">${shareOf(c) < 1 ? Math.round(shareOf(c) * 100) + '% της διαφήμισης το πληρώνουμε εμείς' : 'τη διαφήμιση την πληρώνει η κλινική'}</div></div>
      <div class="tile"><div class="lb">Κέρδος Astra · σύνολο</div><div class="v ${T.profit >= 0 ? 'pos' : 'neg'}">${eur(T.profit)}</div><div class="d">έσοδα − έξοδα, όλοι οι μήνες</div></div>
      <div class="tile"><div class="lb">Έχουν εισπραχθεί</div><div class="v">${eur(paid)}</div><div class="d">από τις εκκαθαρίσεις, με ΦΠΑ</div></div>
    </div>
    <h3 class="sectionhead">Ανά μήνα <span class="chip plain">${months.length} ${months.length === 1 ? 'μήνας' : 'μήνες'}</span></h3>
    <div class="card tablewrap section">${months.length ? `<table><thead><tr><th>Μήνας</th><th class="num">Ραντεβού που έγιναν</th><th class="num">Έσοδα Astra</th><th class="num">Έξοδα Astra</th><th class="num">Κέρδος Astra</th><th class="num">Χρεώσεις στα Οικονομικά</th><th class="num">Διαφήμιση Meta (όλη)</th></tr></thead><tbody>${months.map((m) => tr(mLabel(m), row((k) => k === m))).join('')}${tr('Σύνολο', T, true)}</tbody></table>` : '<div class="empty">Δεν υπάρχουν ακόμη έσοδα ή έξοδα για αυτή την κλινική.</div>'}</div>
    <h3 class="sectionhead">Εγγραφές στα Οικονομικά για την κλινική <span class="chip plain">${list.length}</span></h3>
    <div class="card tablewrap">${list.length ? `<table><thead><tr><th>Ημ/νία</th><th>Τύπος</th><th>Κατηγορία</th><th>Περιγραφή</th><th class="num">Καθαρό</th><th class="num">Μικτό</th></tr></thead><tbody>${list.map((f) => `<tr><td class="mono">${new Date(f.date).toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit', year: '2-digit' })}</td><td><span class="chip ${f.kind === 'income' ? 'won' : 'lost'}">${f.kind === 'income' ? 'Έσοδο' : 'Έξοδο'}</span></td><td>${esc(f.category || '')}</td><td>${esc(f.description || '')}</td><td class="num">${eur(f.net)}</td><td class="num"><b>${eur(f.gross)}</b></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Καμία εγγραφή στα Οικονομικά δεν είναι δεμένη με αυτή την κλινική.</div>'}</div>`;
}
/* Οικονομικά, απλή όψη: πόσα βγάζουμε από κάθε κλινική (αμοιβές ραντεβού που έγιναν − διαφήμιση που πληρώνουμε εμείς).
   mk = μήνας «YYYY-MM» ή null = από την αρχή (10/10/2026, πρώτη καμπάνια). */
const FIN_START = '2026-10-10';
function monthsSince(from) {
  const out = []; let [y, m] = from.split('-').map(Number); const end = nowMonth();
  for (let k = 0; k < 240; k++) { const mk = y + '-' + String(m).padStart(2, '0'); if (mk > end) break; out.push(mk); m++; if (m > 12) { m = 1; y++; } }
  return out;
}
function clinicEarnings(mk, onlyDay) {
  const okM = (m) => (mk ? m === mk : String(m || '') >= FIN_START.slice(0, 7));
  const rows = S.clinics.map((c) => {
    const share = isShare(c);
    const day = (l) => String(share ? (l.saleDate || l.createdTime || '') : billDate(l)).slice(0, 10);
    const ls = S.leads.filter((l) => l.clinicId === c.id && isBooked(l) && (!share || (+l.amount || 0) > 0) && day(l) >= FIN_START && (onlyDay ? day(l) === onlyDay : okM(monthKey(day(l)))));
    const fees = share ? shareNet(c, ls) : sumFees(c, ls);
    const ad = onlyDay ? 0 : ourAdSpend(c, okM); // η διαφήμιση υπάρχει μόνο ανά μήνα → στη μέρα δεν αφαιρείται
    return { c, n: ls.length, fees, ad, total: +(fees - ad).toFixed(2) };
  }).filter((r) => r.n || r.ad).sort((a, b) => b.total - a.total);
  const sum = (k) => +rows.reduce((t, r) => t + r[k], 0).toFixed(2);
  return { rows, n: sum('n'), fees: sum('fees'), ad: sum('ad'), total: sum('total') };
}
/* Σύνοψη ημέρας — ίδιοι κανόνες με το βραδινό email (supabase/functions/daily-recap). Αν αλλάξει ο ένας, άλλαξε και τον άλλον. */
function dayRecap(day) {
  const dOf = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Europe/Athens' });
  const acts = S.act.filter((a) => a.type === 'status' && a.at && dOf(a.at) === day);
  const pick = (re, ok) => [...new Set(acts.filter((a) => re.test(String(a.body || ''))).map((a) => a.leadId))].map(leadById).filter((l) => l && ok(l));
  return {
    booked: pick(/^Στάδιο → Ραντεβού/, (l) => ['rv', 'show', 'won'].includes(l.status)),
    noshow: pick(/^Στάδιο → No show|^Δεν προσήλθε/, (l) => l.status === 'noshow'),
    cancel: pick(/^Στάδιο → Ακύρωση/, (l) => l.status === 'cancel'),
    pending: S.leads.filter((l) => l.status === 'rv' && l.nextAction === day),
  };
}
/* Ρεκόρ (πάντα από την αρχή): καλύτερες μέρες / μήνες / κλινικές σε κέρδος Astra + μερικοί χρήσιμοι μέσοι όροι. */
/* ---- Συμφωνίες (νέο offer: πακέτο τριμήνου) ----
   Η αξία της συμφωνίας μετράει ολόκληρη τη μέρα που κλείνει (Goals)· τα χρήματα έρχονται μπροστά ή σε μηνιαίες δόσεις. */
const hasDeal = (c) => +c.dealAmount > 0 && !!c.dealDate;
function dealInst(c) { // οι δόσεις μιας συμφωνίας: [{ n, amount, due, paidAt }]
  const n = c.dealPlan === 'monthly' ? (+c.dealMonths || 3) : 1, amt = +(+c.dealAmount / n).toFixed(2), paid = Array.isArray(c.dealPaid) ? c.dealPaid : [];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(String(c.dealDate).slice(0, 10) + 'T12:00:00'); d.setMonth(d.getMonth() + i);
    const p = paid.find((x) => +x.n === i + 1);
    return { n: i + 1, amount: i === n - 1 ? +(+c.dealAmount - amt * (n - 1)).toFixed(2) : amt, due: d.toISOString().slice(0, 10), paidAt: p ? p.paidAt : null };
  });
}
const dealsClosedIn = (mk) => S.clinics.filter((c) => hasDeal(c) && String(c.dealDate).slice(0, 7) === mk);
const dealsValue = (mk) => +dealsClosedIn(mk).reduce((s, c) => s + +c.dealAmount, 0).toFixed(2);
function renderDeals() {
  const el = $('finDeals'); if (!el) return;
  const cs = S.clinics.filter(hasDeal).sort((a, b) => String(b.dealDate).localeCompare(String(a.dealDate)));
  if (!cs.length) { el.innerHTML = '<h3 class="sectionhead">Συμφωνίες <span class="chip plain">πακέτο τριμήνου</span></h3><div class="card"><div class="empty" style="padding:18px">Καμία συμφωνία ακόμη. Όταν φτιάχνεις καρτέλα νέου πελάτη (Κλινικές → + Νέα κλινική) γράφεις την αξία και αν πλήρωσε μπροστά ή σε δόσεις — και εμφανίζεται εδώ.</div></div>'; return; }
  const t = todayISO(), mk = t.slice(0, 7), all = cs.flatMap((c) => dealInst(c).map((i) => ({ ...i, c })));
  const sum = (xs) => +xs.reduce((s, i) => s + i.amount, 0).toFixed(2);
  const paid = all.filter((i) => i.paidAt), open = all.filter((i) => !i.paidAt), late = open.filter((i) => i.due < t), thisM = open.filter((i) => i.due.slice(0, 7) === mk);
  const dm = (d) => new Date(d + 'T12:00:00').toLocaleDateString('el-GR', { day: 'numeric', month: 'short' });
  el.innerHTML = `<h3 class="sectionhead">Συμφωνίες <span class="chip plain">πακέτο τριμήνου · η αξία μετράει τη μέρα που κλείνει</span></h3>
    <div class="tiles section">
      <div class="tile"><div class="lb">Κλείσαμε · ${mLabel(mk)}</div><div class="v pos">${eur(dealsValue(mk))}</div><div class="d">${dealsClosedIn(mk).length} συμφωνίες αυτόν τον μήνα</div></div>
      <div class="tile"><div class="lb">Έχουν μπει στο ταμείο</div><div class="v">${eur(sum(paid))}</div><div class="d">από ${eur(sum(all))} συνολικά</div></div>
      <div class="tile"><div class="lb">Περιμένουμε</div><div class="v">${eur(sum(open))}</div><div class="d">${open.length} δόσεις · ${eur(sum(thisM))} λήγουν αυτόν τον μήνα</div></div>
      <div class="tile"><div class="lb">Καθυστερημένες</div><div class="v ${late.length ? 'neg' : ''}">${eur(sum(late))}</div><div class="d">${late.length ? late.length + ' δόσεις πέρασαν την ημερομηνία' : 'καμία'}</div></div>
    </div>
    <div class="card tablewrap section"><table><thead><tr><th>Πελάτης</th><th>Έκλεισε</th><th class="num">Αξία</th><th>Πληρωμή · πάτα τη δόση όταν πληρωθεί</th><th class="num">Υπόλοιπο</th></tr></thead><tbody>
    ${cs.map((c) => { const ins = dealInst(c), rest = sum(ins.filter((i) => !i.paidAt));
      return `<tr data-id="${c.id}"><td><b>${esc(c.name)}</b></td><td style="white-space:nowrap">${dm(String(c.dealDate).slice(0, 10))}</td><td class="num">${eur(+c.dealAmount)}</td>
        <td><span class="dealrow"><span class="chip plain">${c.dealPlan === 'monthly' ? ins.length + ' δόσεις' : 'όλο μπροστά'}</span>${ins.map((i) => `<button type="button" class="dealchip${i.paidAt ? ' paid' : i.due < t ? ' late' : ''}" data-inst="${i.n}" title="${i.paidAt ? 'Πληρώθηκε ' + dm(String(i.paidAt).slice(0, 10)) + ' — πάτα για αναίρεση' : 'Λήγει ' + dm(i.due) + ' — πάτα όταν πληρωθεί'}">${i.paidAt ? '✓ ' : ''}${eur(i.amount)} · ${dm(i.due)}</button>`).join('')}</span></td>
        <td class="num"><b class="${rest ? '' : 'pos'}">${rest ? eur(rest) : 'εξοφλήθηκε'}</b></td></tr>`; }).join('')}
    </tbody></table></div>`;
}
$('finDeals').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-inst]'); if (!b) return;
  const c = clinicById(b.closest('[data-id]').dataset.id); if (!c) return;
  const n = +b.dataset.inst, cur = Array.isArray(c.dealPaid) ? c.dealPaid : [], was = cur.some((x) => +x.n === n);
  const next = was ? cur.filter((x) => +x.n !== n) : [...cur, { n, paidAt: todayISO() }];
  b.disabled = true;
  try { await data.update('clinics', c.id, { dealPaid: next }); c.dealPaid = next; toast(was ? 'Αναιρέθηκε η πληρωμή της δόσης.' : 'Η δόση σημειώθηκε ως πληρωμένη.'); } catch (err) { toast('Δεν αποθηκεύτηκε: ' + err.message); }
  renderDeals();
});
function renderFinRecords() {
  const el = $('finRecords'); if (!el) return;
  const days = {}; // ημέρα → { v: κέρδος από ραντεβού που έγιναν, n }
  for (const c of S.clinics) {
    const share = isShare(c);
    for (const l of S.leads) {
      if (l.clinicId !== c.id || !isBooked(l) || (share && !((+l.amount || 0) > 0))) continue;
      const d = String(share ? (l.saleDate || l.createdTime || '') : billDate(l)).slice(0, 10);
      if (d < FIN_START) continue;
      const fee = share ? shareNet(c, [l]) : leadFee(l, c);
      (days[d] = days[d] || { v: 0, n: 0 }); days[d].v += fee; days[d].n++;
    }
  }
  const dl = Object.entries(days).map(([d, x]) => ({ d, v: +x.v.toFixed(2), n: x.n }));
  const months = monthsSince(FIN_START.slice(0, 7)).map((m) => { const e = clinicEarnings(m); return { m, v: e.total, n: e.n }; });
  const allE = clinicEarnings(null);
  const medal = ['🥇', '🥈', '🥉'];
  const list = (title, rows) => `<div class="card" style="padding:14px 18px"><div style="font-weight:700;font-size:14.5px;margin-bottom:6px">${title}</div>${rows.length ? rows.map((r, i) => `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;${i ? 'border-top:1px solid var(--line)' : ''}"><span style="font-size:18px;width:24px">${medal[i]}</span><span style="flex:1;min-width:0"><b>${r[0]}</b><div class="tmeta">${r[2]}</div></span><span style="font-family:var(--mono);font-weight:600;font-size:16px">${eur(r[1])}</span></div>`).join('') : '<div class="tmeta" style="padding:8px 0">Δεν υπάρχουν ακόμη δεδομένα.</div>'}</div>`;
  const top = (xs) => [...xs].sort((a, b) => b.v - a.v).filter((x) => x.v > 0).slice(0, 3);
  const dayName = (d) => new Date(d + 'T12:00:00').toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' });
  const appts = dl.reduce((t, x) => t + x.n, 0), fees = dl.reduce((t, x) => t + x.v, 0);
  const WD = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'], wd = WD.map(() => 0);
  dl.forEach((x) => { wd[new Date(x.d + 'T12:00:00').getDay()] += x.v; });
  const bw = wd.indexOf(Math.max(...wd));
  const best = top(dl)[0], last7 = dl.filter((x) => x.d > addDays(-7)).reduce((t, x) => t + x.v, 0);
  el.innerHTML = `<div class="tiles" style="margin-bottom:14px">
      <div class="tile"><div class="lb">Ρεκόρ ημέρας</div><div class="v pos">${best ? eur(best.v) : '—'}</div><div class="d">${best ? dayName(best.d) : ''}</div></div>
      <div class="tile"><div class="lb">Μέσο κέρδος ανά ραντεβού</div><div class="v">${appts ? eur(fees / appts) : '—'}</div><div class="d">${appts} ραντεβού που έγιναν</div></div>
      <div class="tile"><div class="lb">Μέσο κέρδος ανά ημέρα με ραντεβού</div><div class="v">${dl.length ? eur(fees / dl.length) : '—'}</div><div class="d">${dl.length} ημέρες με τουλάχιστον ένα ραντεβού</div></div>
      <div class="tile"><div class="lb">Καλύτερη ημέρα εβδομάδας</div><div class="v">${fees ? WD[bw] : '—'}</div><div class="d">${fees ? eur(wd[bw]) + ' συνολικά' : ''}</div></div>
      <div class="tile"><div class="lb">Τελευταίες 7 ημέρες</div><div class="v">${eur(last7)}</div><div class="d">αμοιβές από ραντεβού που έγιναν</div></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px">
      ${list('Top 3 καλύτερες μέρες', top(dl).map((x) => [dayName(x.d), x.v, x.n + (x.n === 1 ? ' ραντεβού' : ' ραντεβού')]))}
      ${list('Top 3 καλύτεροι μήνες', top(months).map((x) => [mLabel(x.m), x.v, x.n + ' ραντεβού' + (x.m === nowMonth() ? ' · τρέχων μήνας' : '')]))}
      ${list('Top 3 κλινικές', allE.rows.filter((r) => r.total > 0).slice(0, 3).map((r) => [esc(r.c.name), r.total, r.n + ' ραντεβού']))}
    </div>`;
}
function renderFinSimple(mk, onlyDay) {
  renderFinRecords();
  renderDeals();
  const e = clinicEarnings(mk, onlyDay), per = onlyDay ? 'σήμερα' : mk ? mLabel(mk) : 'από την αρχή';
  const box = $('finTodayBox'); box.hidden = !onlyDay;
  if (onlyDay) {
    const r = dayRecap(onlyDay);
    const who = (l, when) => `<div class="todayrow" data-id="${l.id}"><div class="who"><b>${esc(l.name || '—')}</b><div class="sub">${esc((clinicById(l.clinicId) || {}).name || '')}</div></div>${when && l.nextAction ? `<span class="due">${new Date(l.nextAction).toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' })}${l.apptTime ? ' ' + hhmm(l.apptTime) : ''}</span>` : ''}</div>`;
    const list = (title, ls, when) => (ls.length ? `<h3 class="sectionhead">${title} <span class="chip plain">${ls.length}</span></h3><div class="card">${ls.map((l) => who(l, when)).join('')}</div>` : '');
    box.innerHTML = `<div class="tiles">
        <div class="tile"><div class="lb">Κλείστηκαν σήμερα</div><div class="v">${r.booked.length}</div><div class="d">νέα ραντεβού</div></div>
        <div class="tile"><div class="lb">Έγιναν</div><div class="v pos">${e.n}</div><div class="d">από τα ραντεβού της ημέρας</div></div>
        <div class="tile"><div class="lb">Δεν ήρθαν</div><div class="v ${r.noshow.length ? 'neg' : ''}">${r.noshow.length}</div><div class="d">no show</div></div>
        <div class="tile"><div class="lb">Ακύρωσαν</div><div class="v">${r.cancel.length}</div><div class="d">σήμερα</div></div>
        <div class="tile"><div class="lb">Χωρίς ενημέρωση</div><div class="v">${r.pending.length}</div><div class="d">ραντεβού ημέρας που δεν σημειώθηκαν</div></div>
      </div>${list('Κλείστηκαν σήμερα', r.booked, true)}${list('Δεν ήρθαν', r.noshow)}${list('Ακύρωσαν', r.cancel)}${list('Χωρίς ενημέρωση', r.pending)}`;
  }
  $('finSimpleTotal').innerHTML = `<div class="tile"><div class="lb">Βγάλαμε · ${per}</div><div class="v ${e.total >= 0 ? 'pos' : 'neg'}" style="font-size:34px">${eur(e.total)}</div><div class="d">${e.n} ραντεβού που έγιναν${e.ad ? ` · αμοιβές ${eur(e.fees)} − ${eur(e.ad)} διαφήμιση που πληρώνουμε εμείς` : ''}${onlyDay ? ' · στη μέρα δεν αφαιρείται διαφήμιση · το ίδιο recap έρχεται με email κάθε βράδυ στις 23:00' : ''}</div></div>`;
  $('finSimpleTable').innerHTML = e.rows.length
    ? '<table><thead><tr><th>Κλινική</th><th class="num">Ραντεβού</th><th class="num">Βγάλαμε</th></tr></thead><tbody>'
      + e.rows.map((r) => `<tr><td>${esc(r.c.name)}${r.ad ? ` <span class="chip plain">αμοιβές ${eur(r.fees)} − διαφήμιση ${eur(r.ad)}</span>` : ''}</td><td class="num">${r.n}</td><td class="num"><b class="${r.total >= 0 ? '' : 'neg'}">${eur(r.total)}</b></td></tr>`).join('')
      + `<tr><td><b>Σύνολο</b></td><td class="num"><b>${e.n}</b></td><td class="num"><b>${eur(e.total)}</b></td></tr></tbody></table>`
    : `<div class="empty">Κανένα ραντεβού που έγινε ${onlyDay ? 'σήμερα' : mk ? 'σε αυτόν τον μήνα' : 'ακόμη'}.</div>`;
}
function apptEarnings(mk) {
  const rows = S.clinics.map((c) => {
    const share = isShare(c);
    const all = S.leads.filter((l) => l.clinicId === c.id && isBooked(l) && (!share || (+l.amount || 0) > 0));
    const when = (l) => monthKey(share ? (l.saleDate || l.createdTime) : billDate(l));
    const inM = all.filter((l) => when(l) === mk);
    const net = (ls) => (share ? shareNet(c, ls) : sumFees(c, ls));
    const paid = S.billing.filter((b) => b.clinicId === c.id && b.payStatus === 'paid').reduce((s, b) => s + (+b.total || 0), 0);
    const model = share ? `${+c.sharePct || 50}% επί καθαρού πωλήσεων` : (feeOpts(c).length ? feeOpts(c).map((o) => `${o.label}: ${+o.fee}€`).join(' · ') : `${eur(clinicFee(c))} / ραντεβού${c.feeFixed ? ' σταθερά' : ' (ή 50 % καθαρής αξίας αν υπάρχει ποσό)'}`);
    const ad = ourAdSpend(c), adM = ourAdSpend(c, (m) => m === mk);
    return { c, model, n: all.length, nM: inM.length, fees: net(all), ad, total: +(net(all) - ad).toFixed(2), totalM: +(net(inM) - adM).toFixed(2), paid: +paid.toFixed(2) };
  }).filter((r) => r.n || r.ad).sort((a, b) => b.total - a.total);
  const sum = (k) => +rows.reduce((s, r) => s + r[k], 0).toFixed(2);
  return { rows, n: sum('n'), nM: sum('nM'), fees: sum('fees'), ad: sum('ad'), total: sum('total'), totalM: sum('totalM'), paid: sum('paid') };
}
function taxEstimate() {
  const mk = nowMonth();
  const year = mk.slice(0, 4);
  const inYear = (f) => String(f.date || '').startsWith(year);
  const inMonth = (f) => monthKey(f.date) === mk;
  const sum = (rows, k) => rows.reduce((s, f) => s + (+f[k] || 0), 0);
  const notBilling = (f) => f.category !== 'Χρέωση ραντεβού';
  const incM = S.fin.filter((f) => f.kind === 'income' && inMonth(f) && notBilling(f));
  const expM = S.fin.filter((f) => f.kind === 'expense' && inMonth(f));
  const incY = S.fin.filter((f) => f.kind === 'income' && inYear(f) && notBilling(f));
  const expY = S.fin.filter((f) => f.kind === 'expense' && inYear(f));
  // Πληρωμένα ραντεβού από leads που ήρθαν τον μήνα / τη χρονιά
  const apptLM = S.leads.filter((l) => isBooked(l) && monthKey(billDate(l)) === mk);
  const apptLY = S.leads.filter((l) => isBooked(l) && billDate(l).startsWith(year));
  const apptM = apptLM.length, apptY = apptLY.length;
  const feeOf = (ls) => ls.reduce((s, l) => s + leadFee(l), 0); // αμοιβή ανά κλινική / πακέτο
  const revM = feeOf(apptLM) + sum(incM, 'net');      // τζίρος μήνα
  const revY = feeOf(apptLY) + sum(incY, 'net');
  const adM = ourAdAll((m) => m === mk), adY = ourAdAll((m) => String(m).startsWith(year)); // μερίδιο Astra στο ad spend (π.χ. Karma 50%)
  const expMn = sum(expM, 'net') + adM, expYn = sum(expY, 'net') + adY;
  const profitM = revM - expMn;                            // ξεκινά αρνητικό από τα πάγια
  const profitY = revY - expYn;
  // ΦΠΑ: 24% πάνω στα τιμολόγια ραντεβού + χειροκίνητα έσοδα − εισροές
  const vatMonth = feeOf(apptLM) * 0.24 + sum(incM, 'vat') - expM.reduce((t, f) => t + deductibleVat(f), 0);
  const tax = Math.max(0, profitY) * 0.22;
  const prepayPct = +SET().taxPrepayPct || 80;             // ΙΚΕ: 80%
  const prepay = tax * prepayPct / 100;
  return { mk, year, apptM, apptY, revM, revY, expMn, profitM, vatMonth, profitY, incY: revY, expY: expYn, tax, prepay, prepayPct, total: tax + prepay };
}
function renderTaxTiles() {
  const t = taxEstimate();
  $('finTaxTiles').innerHTML = `
    <div class="tile"><div class="lb">Τζίρος ${mLabel(t.mk)}</div><div class="v">${eur(t.revM)}</div><div class="d">αμοιβές από ${t.apptM} ραντεβού που έγιναν</div></div>
    ${(() => {
      const be = Math.ceil(t.expMn / apptFee());
      const day = new Date().getDate();
      const dim = new Date(+t.year, +t.mk.slice(5, 7), 0).getDate();
      const proj = Math.round(t.apptM / Math.max(1, day) * dim);
      const projProfit = proj * apptFee() + (t.revM - t.apptM * apptFee()) - t.expMn;
      return `<div class="tile"><div class="lb">Κέρδος ${mLabel(t.mk)}</div><div class="v ${t.profitM >= 0 ? 'pos' : 'neg'}">${eur(t.profitM)}</div><div class="d">${t.apptM >= be ? 'πάνω από το νεκρό σημείο (' + be + ' ραντ.)' : 'νεκρό σημείο ' + be + ' ραντ. — λείπουν ' + (be - t.apptM)} · πρόβλεψη μήνα ~${proj} ραντ. / ${eur(projProfit)}</div></div>`;
    })()}
    <div class="tile"><div class="lb">ΦΠΑ ${mLabel(t.mk)}</div><div class="v ${t.vatMonth > 0 ? 'neg' : 'pos'}">${eur(t.vatMonth)}</div><div class="d">${t.vatMonth > 0 ? 'για απόδοση στο τέλος του μήνα' : 'πιστωτικό υπόλοιπο'}</div></div>
    <div class="tile"><div class="lb">Κέρδος ${t.year}</div><div class="v ${t.profitY >= 0 ? '' : 'neg'}">${eur(t.profitY)}</div><div class="d">${t.apptY} ραντεβού έτους · έξοδα ${eur(t.expY)}</div></div>
    <div class="tile"><div class="lb">Φόρος 22% (ΙΚΕ) · τέλος ${t.year}</div><div class="v">${eur(t.tax)}</div><div class="d">22% στο κέρδος έτους</div></div>
    <div class="tile"><div class="lb">Προκαταβολή ${+t.year + 1}</div><div class="v">${eur(t.prepay)}</div><div class="d">${t.prepayPct}% του φόρου (ΙΚΕ)</div></div>
    <div class="tile"><div class="lb">Σύνολο εκκαθάρισης</div><div class="v neg">${eur(t.total)}</div><div class="d">βάλε στην άκρη ~${eur(t.total / Math.max(1, +t.mk.slice(5, 7)))} / μήνα</div></div>`;
}

/* ---- Εβδομαδιαίες χρεώσεις SEPA (Δευτέρα–Κυριακή) ---- */
function isoDate(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function weekStartOf(d) { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function weekRange(startIso) { const s = new Date(startIso + 'T12:00:00'); const e = new Date(s); e.setDate(s.getDate() + 6); return { start: startIso, end: isoDate(e) }; }
function lastWeeks(n) { const out = []; const s = weekStartOf(new Date()); s.setDate(s.getDate() - 7); for (let i = 0; i < n; i++) { out.push(isoDate(s)); s.setDate(s.getDate() - 7); } return out; }
const wkLabel = (startIso) => { const r = weekRange(startIso); const f = (x) => new Date(x + 'T12:00:00').toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }); return f(r.start) + ' – ' + f(r.end); };
function weekLeads(clinicId, startIso) {
  const r = weekRange(startIso);
  return S.leads.filter((l) => l.clinicId === clinicId && isBooked(l) && billDate(l) >= r.start && billDate(l) <= r.end)
    .sort((a, b) => billDate(a).localeCompare(billDate(b)));
}
/* Μοντέλο «ποσοστό επί πωλήσεων»: πωλήσεις της εβδομάδας (ημερομηνία πώλησης) × καθαρό ποσό × ποσοστό. */
const isShare = (c) => (c.billingModel || 'appointment') === 'share';
function weekSales(clinicId, startIso) {
  const r = weekRange(startIso);
  return S.leads.filter((l) => l.clinicId === clinicId && l.status === 'won' && (+l.amount || 0) > 0 && String(l.saleDate || l.createdTime).slice(0, 10) >= r.start && String(l.saleDate || l.createdTime).slice(0, 10) <= r.end)
    .sort((a, b) => String(a.saleDate || a.createdTime).localeCompare(String(b.saleDate || b.createdTime)));
}
const weekItems = (c, w) => (c.billingModel === 'leads' || c.billingModel === 'package' ? [] : isShare(c) ? weekSales(c.id, w) : weekLeads(c.id, w)); // «μόνο leads» = χωρίς χρέωση astra
const shareNet = (c, ls) => +(ls.reduce((s, l) => s + (+l.amount || 0) / 1.24, 0) * ((+c.sharePct || 50) / 100)).toFixed(2);
const weekNet = (c, ls) => (isShare(c) ? shareNet(c, ls) : sumFees(c, ls));
const SEPA_CHIP = { active: ['Εντολή ενεργή', 'won'], pending: ['Αναμονή υπογραφής', 'epik'], '': ['Χωρίς εντολή', 'plain'] };
const PAY_CHIP = { pending: ['Προς χρέωση', 'epik'], processing: ['Σε επεξεργασία', 'rv'], paid: ['Πληρώθηκε ✓', 'won'], failed: ['Απέτυχε', 'lost'] };
async function closeWeek(clinicId, startIso) {
  const c = clinicById(clinicId); const r = weekRange(startIso);
  const ls = weekItems(c, startIso); if (!ls.length) return null;
  const share = isShare(c); const total = weekNet(c, ls); const fee = ls.length ? +(total / ls.length).toFixed(2) : clinicFee(c); const vat = +(total * 0.24).toFixed(2);
  const id = 'W' + startIso + '_' + clinicId;
  if (S.billing.some((x) => x.id === id)) return id;
  await data.create('billing', {
    month: startIso.slice(0, 7), clinicId, clinicName: c.name, appts: share ? 0 : ls.length, fee: share ? 0 : fee, total, vat,
    model: share ? 'share' : 'appointment', sales: share ? ls.length : 0, sharePct: share ? (+c.sharePct || 50) : 0,
    gross: +(total + vat).toFixed(2), leadIds: ls.map((l) => l.id), status: 'final',
    period: 'week', periodStart: r.start, periodEnd: r.end, payStatus: 'pending', createdAt: new Date().toISOString(),
  }, id);
  await data.create('finance', {
    kind: 'income', date: r.end, category: share ? 'Αμοιβή διαχείρισης' : 'Χρέωση ραντεβού', clinicId,
    description: share ? `Εβδομάδα ${wkLabel(startIso)}: ${ls.length} πωλήσεις × ${+c.sharePct || 50}% επί καθαρού` : `Εβδομάδα ${wkLabel(startIso)}: ${feeBreakdown(c, ls)} ραντεβού`,
    net: total, vatRate: 24, vat, gross: +(total + vat).toFixed(2), month: r.end.slice(0, 7),
  });
  return id;
}
async function chargeBilling(id) {
  const res = await callFunction('stripe-billing', { action: 'charge', billingId: id });
  return res.status;
}
function renderWeeks() {
  const sel = $('wk_select'); const cur = sel.value;
  const weeks = lastWeeks(8);
  sel.innerHTML = weeks.map((w) => `<option value="${w}">Εβδ. ${wkLabel(w)}</option>`).join('');
  sel.value = cur && weeks.includes(cur) ? cur : weeks[0];
  const w = sel.value;
  const fee = apptFee();
  const rows = S.clinics.map((c) => ({ c, ls: weekItems(c, w), b: S.billing.find((x) => x.id === 'W' + w + '_' + c.id) }))
    .filter((r) => r.ls.length || r.b);
  $('wkHint').textContent = SET().autoCharge ? 'Αυτόματη χρέωση: ΕΝΕΡΓΗ (κάθε Δευτέρα)' : 'Αυτόματη χρέωση: ανενεργή (Ρυθμίσεις)';
  const el = $('weekTable');
  if (!rows.length) { el.innerHTML = '<div class="empty">Κανένα χρεώσιμο ραντεβού την εβδομάδα ' + wkLabel(w) + '.</div>'; return; }
  let T = 0;
  el.innerHTML = '<table><thead><tr><th>Κλινική</th><th class="num">Ραντεβού / Πωλήσεις</th><th class="num">Σύνολο (με ΦΠΑ)</th><th>Εντολή SEPA</th><th>Πληρωμή</th><th></th></tr></thead><tbody>'
    + rows.map(({ c, ls, b }) => {
      const appts = b ? (b.model === 'share' ? b.sales : b.appts) : ls.length;
      const gross = b ? +b.gross : +(weekNet(c, ls) * 1.24).toFixed(2);
      T += gross;
      const sp = SEPA_CHIP[c.sepaStatus || ''] || SEPA_CHIP[''];
      const pc = b ? (PAY_CHIP[b.payStatus || 'pending'] || PAY_CHIP.pending) : null;
      return `<tr data-clinic="${c.id}" data-week="${w}">
        <td><b>${esc(c.name)}</b></td>
        <td class="num">${appts}${isShare(c) ? ` <span class="chip plain" title="${+c.sharePct || 50}% επί καθαρού ποσού πωλήσεων">${+c.sharePct || 50}%</span>` : ''}</td>
        <td class="num"><b>${eur(gross)}</b></td>
        <td><span class="chip ${sp[1]}">${sp[0]}</span></td>
        <td>${pc ? `<span class="chip ${pc[1]}" title="${esc(b.failReason || '')}">${pc[0]}</span>` : '<span class="chip plain">Ανοιχτή</span>'}</td>
        <td style="white-space:nowrap">
          ${!b ? '<button class="btn small" data-wact="close">Κλείσιμο</button>' : ''}
          ${b && ['pending', 'failed'].includes(b.payStatus || 'pending') && c.sepaStatus === 'active' ? '<button class="btn small primary" data-wact="charge">Χρέωση SEPA</button>' : ''}
          ${c.sepaStatus !== 'active' ? '<button class="btn small" data-wact="mandate">Σύνδεσμος εντολής</button>' : ''}
          ${b && c.email ? '<button class="btn small" data-wact="email">📧</button>' : ''}
        </td></tr>`;
    }).join('')
    + `</tbody><tfoot><tr><td>Σύνολο</td><td></td><td class="num">${eur(T)}</td><td colspan="3"></td></tr></tfoot></table>`;
}
$('wk_select').addEventListener('input', renderWeeks);
async function sendMandateLink(c) {
  const res = await callFunction('stripe-billing', { action: 'setup_link', clinicId: c.id, origin: location.origin });
  try { await navigator.clipboard.writeText(res.url); } catch { /* ok */ }
  if (c.email) {
    const html = `<!DOCTYPE html><html lang="el"><body style="margin:0;background:#EDDBC4;font-family:Arial,sans-serif;"><div style="max-width:560px;margin:0 auto;padding:32px 16px;">
      <div style="background:#221A12;border-radius:14px 14px 0 0;padding:22px 28px;"><span style="color:#FDFBF7;font-size:22px;font-weight:bold;">astra</span><span style="color:#BCAC90;font-size:11px;letter-spacing:3px;margin-left:8px;">ΠΛΗΡΩΜΕΣ</span></div>
      <div style="background:#FDFBF7;border-radius:0 0 14px 14px;padding:30px 28px;color:#2A2118;">
      <p style="font-size:16px;font-weight:bold;margin:0 0 8px;">${esc(c.name)} — αυτόματη εβδομαδιαία εξόφληση</p>
      <p style="font-size:14px;line-height:1.6;color:#5A4936;margin:0 0 20px;">Για να μην ασχολείστε με πληρωμές, η εξόφληση των ραντεβού κάθε εβδομάδας γίνεται αυτόματα με πάγια εντολή SEPA από τον λογαριασμό σας, κάθε Δευτέρα. Θα λαμβάνετε πάντα πρώτα την ανάλυση των ραντεβού. Η υπογραφή γίνεται μία φορά, με ασφάλεια μέσω Stripe:</p>
      <table cellpadding="0" cellspacing="0"><tr><td style="background:#6B4526;border-radius:99px;"><a href="${res.url}" style="display:inline-block;padding:12px 26px;color:#FDFBF7;font-size:14px;font-weight:bold;text-decoration:none;">Ενεργοποίηση πάγιας εντολής</a></td></tr></table>
      <p style="font-size:12.5px;color:#5A4936;margin:18px 0 0;">Με εκτίμηση, <b style="color:#2A2118;">Astra Marketing</b></p></div></div></body></html>`;
    await sendEmail(gcalClient(), { to: c.email, subject: 'Astra Marketing — Ενεργοποίηση αυτόματης εξόφλησης', html });
    return 'Στάλθηκε email με τον σύνδεσμο εντολής στο ' + c.email + ' (και αντιγράφηκε).';
  }
  return 'Ο σύνδεσμος εντολής αντιγράφηκε — στείλ’ τον στον γιατρό.';
}
$('weekTable').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-wact]'); if (!btn) return;
  const tr = btn.closest('tr'); const cid = tr.dataset.clinic; const w = tr.dataset.week;
  const c = clinicById(cid); if (!c) return;
  const act = btn.dataset.wact;
  btn.disabled = true;
  try {
    if (act === 'close') { await closeWeek(cid, w); await refresh(); toast('Η εβδομάδα έκλεισε — έτοιμη για χρέωση.'); }
    if (act === 'charge') {
      if (btn.textContent !== 'Σίγουρα;') { btn.textContent = 'Σίγουρα;'; btn.disabled = false; setTimeout(() => { btn.textContent = 'Χρέωση SEPA'; }, 3000); return; }
      const st = await chargeBilling('W' + w + '_' + cid); await refresh();
      toast(st === 'paid' ? 'Πληρώθηκε ✓' : st === 'processing' ? 'Η χρέωση SEPA στάλθηκε — ολοκληρώνεται σε λίγες εργάσιμες.' : 'Η χρέωση απέτυχε.');
    }
    if (act === 'mandate') { toast(await sendMandateLink(c)); await refresh(); }
    if (act === 'email') {
      const b = S.billing.find((x) => x.id === 'W' + w + '_' + cid);
      const ls = S.leads.filter((l) => (b.leadIds || []).includes(l.id));
      await sendEmail(gcalClient(), { to: c.email, ...billingEmail({ clinicName: c.name, monthLabel: 'εβδομάδα ' + wkLabel(w), appts: b.appts, fee: +b.fee, total: +b.total, vat: +b.vat, gross: +b.gross,
        names: ls.map((l) => ({ name: l.name, date: new Date(l.createdTime).toLocaleDateString('el-GR') })), portalUrl: location.origin + '/client-portal/' }) });
      await data.update('billing', b.id, { emailedAt: new Date().toISOString() });
      toast('Η ανάλυση εβδομάδας στάλθηκε στο ' + c.email + ' ✓');
    }
  } catch (err) {
    const m = String(err.message || '');
    toast(m.includes('missing_stripe_key') || m.includes('STRIPE_SECRET_KEY') ? 'Το Stripe δεν έχει συνδεθεί ακόμα — λείπουν τα κλειδιά.' : m);
  }
  btn.disabled = false;
});
$('wkChargeAll').onclick = async () => {
  const b = $('wkChargeAll');
  if (b.textContent !== 'Σίγουρα; Χρέωση όλων') { b.textContent = 'Σίγουρα; Χρέωση όλων'; setTimeout(() => { b.textContent = 'Χρέωση όλων με εντολή SEPA'; }, 3000); return; }
  b.disabled = true;
  const r = await runWeeklyCharges($('wk_select').value);
  toast(`Κλείσιμο ${r.closed} · χρεώσεις ${r.charged} · αποτυχίες ${r.failed}${r.err ? ' — ' + r.err : ''}`);
  b.disabled = false; b.textContent = 'Χρέωση όλων με εντολή SEPA';
};
/* Κλείνει όλες τις κλινικές μιας εβδομάδας και χρεώνει όσες έχουν ενεργή εντολή. */
async function closeWeekAll(w) {
  let closed = 0;
  for (const c of S.clinics) {
    const id = 'W' + w + '_' + c.id;
    if (!weekItems(c, w).length || S.billing.some((x) => x.id === id)) continue;
    try { await closeWeek(c.id, w); closed++; } catch { /* επόμενο άνοιγμα */ }
  }
  if (closed) await refresh();
  return { closed, charged: 0, failed: 0 };
}
async function runWeeklyCharges(w) {
  let closed = 0, charged = 0, failed = 0, err = '';
  for (const c of S.clinics) {
    const ls = weekItems(c, w);
    const id = 'W' + w + '_' + c.id;
    if (!ls.length && !S.billing.some((x) => x.id === id)) continue;
    try { if (!S.billing.some((x) => x.id === id)) { await closeWeek(c.id, w); closed++; } } catch (e) { err = e.message; continue; }
  }
  await refresh();
  for (const c of S.clinics.filter((x) => x.sepaStatus === 'active')) {
    const b = S.billing.find((x) => x.id === 'W' + w + '_' + c.id);
    if (!b || !['pending', 'failed'].includes(b.payStatus || 'pending')) continue;
    try { const st = await chargeBilling(b.id); if (st === 'failed') failed++; else charged++; } catch (e) { failed++; err = e.message; }
  }
  await refresh();
  return { closed, charged, failed, err };
}

/* ---- Εκκαθάριση πελατών: ραντεβού × αμοιβή, email χρέωσης, καταχώρηση εσόδου ---- */
function billableLeads(clinicId, m) {
  return S.leads.filter((l) => l.clinicId === clinicId && isBooked(l) && monthKey(l.createdTime) === m)
    .sort((a, b) => String(a.createdTime).localeCompare(String(b.createdTime)));
}
function renderBilling() {
  const sel = $('bl_month'); const cur = sel.value;
  const months = acctMonths();
  sel.innerHTML = months.map((m) => `<option value="${m}">${mLabel(m)}</option>`).join('');
  sel.value = cur && months.includes(cur) ? cur : months[0];
  const m = sel.value;
  const fee = apptFee();
  const rows = S.clinics
    .filter((c) => (c.status || 'active') !== 'prospect')
    .map((c) => ({ c, ls: billableLeads(c.id, m) }))
    .filter((r) => r.ls.length);
  const el = $('billingTable');
  if (!rows.length) { el.innerHTML = '<div class="empty">Κανένα χρεώσιμο ραντεβού τον ' + mLabel(m) + '.</div>'; return; }
  let T = 0;
  el.innerHTML = '<table><thead><tr><th>Κλινική</th><th class="num">Ραντεβού</th><th class="num">Ποσό</th><th class="num">ΦΠΑ 24%</th><th class="num">Σύνολο</th><th>Κατάσταση</th><th></th></tr></thead><tbody>'
    + rows.map(({ c, ls }) => {
      const total = sumFees(c, ls), vat = +(total * 0.24).toFixed(2);
      T += total;
      const b = S.billing.find((x) => x.id === m + '_' + c.id);
      return `<tr data-clinic="${c.id}" data-month="${m}">
        <td><b>${esc(c.name)}</b></td>
        <td class="num">${ls.length}</td>
        <td class="num">${eur(total)}</td>
        <td class="num">${eur(vat)}</td>
        <td class="num"><b>${eur(total + vat)}</b></td>
        <td>${(() => { const wk = S.billing.filter((x) => x.period === 'week' && x.clinicId === c.id && monthKey(x.periodStart) === m); const paid = wk.filter((x) => x.payStatus === 'paid').reduce((s, x) => s + (+x.gross || 0), 0); return wk.length ? `<span class="chip ${paid ? 'won' : 'epik'}">${wk.length} εβδ. · πληρώθηκαν ${eur(paid)}</span>` : '<span class="chip plain">—</span>'; })()}</td>
        <td style="white-space:nowrap">
          <button class="btn small" data-bact="list">Λίστα</button>
          ${c.email ? `<button class="btn small" data-bact="email">📧 Χρέωση</button>` : ''}
        </td></tr>`;
    }).join('')
    + `</tbody><tfoot><tr><td>Σύνολο</td><td></td><td class="num">${eur(T)}</td><td class="num">${eur(T * 0.24)}</td><td class="num">${eur(T * 1.24)}</td><td colspan="2"></td></tr></tfoot></table>`;
}
$('bl_month').addEventListener('input', renderBilling);
$('billingTable').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-bact]'); if (!btn) return;
  const tr = btn.closest('tr'); const cid = tr.dataset.clinic; const m = tr.dataset.month;
  const c = clinicById(cid); if (!c) return;
  const ls = billableLeads(cid, m);
  const feeTxt = feeBreakdown(c, ls); const total = sumFees(c, ls); const fee = ls.length ? +(total / ls.length).toFixed(2) : clinicFee(c); const vat = +(total * 0.24).toFixed(2);
  const act = btn.dataset.bact;
  if (act === 'list') {
    const txt = `Χρεώσιμα ραντεβού ${mLabel(m)} — ${c.name} (${feeTxt}):\n` +
      ls.map((l, i) => `${i + 1}. ${l.name} — ${new Date(l.createdTime).toLocaleDateString('el-GR')}`).join('\n');
    try { await navigator.clipboard.writeText(txt); toast('Η λίστα (' + ls.length + ' ραντεβού) αντιγράφηκε.'); } catch { toast(txt.slice(0, 300)); }
    return;
  }
  if (act === 'final') {
    btn.disabled = true;
    try {
      await data.create('billing', {
        month: m, clinicId: cid, clinicName: c.name, appts: ls.length, fee,
        total, vat, gross: +(total + vat).toFixed(2),
        leadIds: ls.map((l) => l.id), status: 'final', createdAt: new Date().toISOString(),
      }, m + '_' + cid);
      const [y, mo] = m.split('-').map(Number);
      const lastDay = new Date(y, mo, 0).getDate();
      await data.create('finance', {
        kind: 'income', date: `${m}-${lastDay}`, category: 'Χρέωση ραντεβού', clinicId: cid,
        description: `Χρέωση ${mLabel(m)}: ${feeTxt} ραντεβού`,
        net: total, vatRate: 24, vat, gross: +(total + vat).toFixed(2), month: m,
      });
      await refresh();
      toast(`Καταχωρήθηκε: ${c.name} — ${eur(total)} (+ΦΠΑ). Μπήκε στα Οικονομικά & στον Λογιστή.`);
    } catch (err) { toast('Αποτυχία: ' + err.message); btn.disabled = false; }
    return;
  }
  if (act === 'email') {
    btn.disabled = true; btn.textContent = '…';
    try {
      const names = ls.map((l) => ({ name: l.name, date: new Date(l.createdTime).toLocaleDateString('el-GR') }));
      await sendEmail(gcalClient(), { to: c.email, ...billingEmail({ clinicName: c.name, monthLabel: mLabel(m), appts: ls.length, fee, feeText: feeTxt, total, vat, gross: total + vat, names, portalUrl: location.origin + '/client-portal/' }) });
      const b = S.billing.find((x) => x.id === m + '_' + cid);
      if (b) await data.update('billing', b.id, { emailedAt: new Date().toISOString() });
      await refresh();
      toast('Η χρέωση στάλθηκε στο ' + c.email + ' ✓');
    } catch (err) { toast(err.message); }
    btn.disabled = false; btn.textContent = '📧 Χρέωση';
  }
});

/* ---- Λογιστής: sheet ανά μήνα + αποστολή εξόδων ---- */
const acctRow = (m) => S.acct.find((a) => a.id === m);
function acctMonths() { const out = []; let m = nowMonth(); for (let i = 0; i < 12; i++) { out.push(m); m = prevMonth(m); } return out; }
function prevMonth(m) { const [y, mo] = m.split('-').map(Number); return mo === 1 ? (y - 1) + '-12' : y + '-' + String(mo - 1).padStart(2, '0'); }
/* Ο λογιστής παίρνει ανά μήνα: Excel (πρότυπό του) με τα έξοδα «απόδειξη χωρίς τιμολόγιο» + τα αρχεία των εξόδων με τιμολόγιο. */
const acctExpenses = (m) => (S.finAll || S.fin).filter((f) => f.kind === 'expense' && monthKey(f.date) === m).sort((a, b) => String(a.date).localeCompare(String(b.date)));
const isInvoice = (f) => (f.docType || 'receipt') === 'invoice';
function renderAccountant() {
  const sel = $('ac_month'); const cur = sel.value;
  const months = acctMonths();
  sel.innerHTML = months.map((m) => `<option value="${m}">${mLabel(m)}</option>`).join('');
  sel.value = cur && months.includes(cur) ? cur : months[0];
  const m = sel.value;
  const a = acctRow(m);
  const exp = acctExpenses(m);
  const inv = exp.filter(isInvoice), rc = exp.filter((f) => !isInvoice(f));
  const invNoFile = inv.filter((f) => !driveLink(f.receiptLink));
  const sum = (ls) => ls.reduce((s, f) => s + (+f.gross || 0), 0);
  $('acStatus').innerHTML = [
    a && a.status === 'sent' ? `<span class="chip won">Παραδόθηκε ${a.sentAt ? new Date(a.sentAt).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) : ''}</span>` : `<span class="chip epik">Εκκρεμεί</span>`,
    `📄 <b>${rc.length}</b> έξοδα χωρίς τιμολόγιο → γραμμές στο Excel (${eur(sum(rc))})`,
    `🧾 <b>${inv.length}</b> έξοδα με τιμολόγιο → αρχεία (${eur(sum(inv))})` + (invNoFile.length ? ` · <span class="neg">${invNoFile.length} χωρίς ανεβασμένο αρχείο: ${esc(invNoFile.slice(0, 3).map((f) => f.supplier || f.description || f.category).join(', '))}${invNoFile.length > 3 ? '…' : ''}</span>` : ' · όλα με αρχείο ✓'),
  ].join('<br>');
  renderReceipts(m);
}
function expenseReportBlob(m) {
  const rows = acctExpenses(m).filter((f) => !isInvoice(f));
  const SETTINGS = [['Currency', 'EUR Rate'], ...Object.entries(FX_RATES).map(([c, r]) => [c, r])];
  const CATEGORIES = [['Category'], ...ACC_CATEGORIES.map((c) => [c])];
  const EXPENSES = [['Date', 'Supplier', 'Country', 'Category', 'Description', 'Amount (Original)', 'Currency', 'EUR Rate', 'Amount EUR', 'Payment Method'],
    ...rows.map((f) => [{ date: String(f.date).slice(0, 10) }, f.supplier || '', f.country || 'Greece', accCategory(f.category), f.description || '', +f.gross || 0, 'EUR', 1, +f.gross || 0, f.paymentMethod || ''])]; // όλα σε ευρώ
  return { rows, blob: buildXlsx([{ name: 'SETTINGS', rows: SETTINGS, widths: [12, 10] }, { name: 'CATEGORIES', rows: CATEGORIES, widths: [20] }, { name: 'EXPENSES', rows: EXPENSES, widths: [12, 24, 12, 18, 36, 16, 10, 10, 12, 18] }]) };
}
const safeName = (t) => String(t || '').replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 60);
$('acXlsx').onclick = () => {
  const m = $('ac_month').value;
  const { rows, blob } = expenseReportBlob(m);
  downloadBlob(`Expense report ${m}.xlsx`, blob);
  toast(rows.length ? `Excel με ${rows.length} έξοδα χωρίς τιμολόγιο ✓` : 'Excel χωρίς γραμμές (κανένα έξοδο χωρίς τιμολόγιο τον μήνα).');
};
$('acPackage').onclick = async () => {
  const m = $('ac_month').value; const b = $('acPackage');
  const { rows, blob } = expenseReportBlob(m);
  const files = acctFiles(m);
  const withFile = acctExpenses(m).filter((f) => driveLink(f.receiptLink));
  b.disabled = true; b.textContent = `Πακέτο… (${withFile.length} αρχεία)`;
  try {
    const entries = [{ name: `Expense report ${m}.xlsx`, data: new Uint8Array(await blob.arrayBuffer()) }];
    let missing = 0;
    for (const f of withFile) {
      const meta = files.find((x) => x.finId === f.id) || {};
      const ext = (meta.name || '').includes('.') ? meta.name.slice(meta.name.lastIndexOf('.')) : '';
      const fname = `${isInvoice(f) ? 'Τιμολόγια' : 'Αποδείξεις'}/${String(f.date).slice(0, 10)} ${safeName(f.supplier || f.description || f.category)} ${eur(f.gross).replace(/\s/g, '')}${ext}`;
      try { entries.push({ name: fname, data: await downloadDriveFile(gcalClient(), f.receiptId || meta.driveId) }); }
      catch { missing++; }
    }
    downloadBlob(`Λογιστής ${m}.zip`, makeZip(entries));
    toast(`Πακέτο: Excel (${rows.length} γραμμές) + ${entries.length - 1} αρχεία` + (missing ? ` · ${missing} δεν κατέβηκαν από το Drive` : '') + ' ✓');
  } catch (e) {
    if (e.code === 'connect_needed') toast('Πάτα πρώτα «Σύνδεση Google» στο Ημερολόγιο (μία φορά).'); else toast('Αποτυχία: ' + e.message);
  }
  b.disabled = false; b.textContent = '⤓ Πακέτο μήνα (Excel + παραστατικά, zip)';
};
$('acSent').onclick = async () => {
  const m = $('ac_month').value;
  try {
    if (acctRow(m)) await data.update('accountant', m, { status: 'sent', sentAt: new Date().toISOString() });
    else await data.create('accountant', { sheetUrl: '', sheetId: '', status: 'sent', sentAt: new Date().toISOString(), notes: '' }, m);
    await refresh(); toast(`Ο ${mLabel(m)} σημειώθηκε ως παραδομένος ✓`);
  } catch (e) { toast('Αποτυχία: ' + e.message); }
};
/* ---- αποδείξεις/τιμολόγια ανά μήνα: φωτογραφίες & PDF στο Google Drive, φάκελος «Αποδείξεις / Τιμολόγια»/YYYY-MM ---- */
const driveLink = (u) => (/^https:\/\/(drive|docs)\.google\.com\//.test(u || '') ? u : '');
const acctFiles = (m) => { const a = acctRow(m); return a && Array.isArray(a.files) ? a.files : []; };
function renderReceipts(m) {
  const cloud = CONFIG.backend === 'supabase';
  $('acAddFiles').hidden = !cloud;
  const files = acctFiles(m);
  const fid = (files.find((f) => f.folderId) || {}).folderId;
  $('acFilesHint').innerHTML = !cloud ? '' : `${files.length} αρχεία για ${mLabel(m)} — αποθηκεύονται στο Google Drive, φάκελος «${esc(RECEIPTS_FOLDER)}» › ${m}.`
    + (fid ? ` <a href="https://drive.google.com/drive/folders/${encodeURIComponent(fid)}" target="_blank" rel="noopener">Άνοιγμα φακέλου ↗</a>` : '');
  $('acFiles').innerHTML = !cloud ? '<div class="empty">Το ανέβασμα αποδείξεων είναι διαθέσιμο μόνο σε cloud mode.</div>'
    : files.length ? files.map((f, i) => `<div class="trashrow" data-i="${i}" style="padding:10px 14px">
        <span>${esc(f.name)}</span>
        <span class="tmeta">${(f.size / 1024 / 1024).toFixed(1)}MB · ${new Date(f.at).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}</span>
        ${driveLink(f.link) ? `<a class="btn small" style="text-decoration:none" href="${esc(f.link)}" target="_blank" rel="noopener">Άνοιγμα ↗</a>` : ''}
        <button class="btn small danger" data-act="rcdel">✕</button>
      </div>`).join('')
      : `<div class="empty">Καμία απόδειξη για ${mLabel(m)}. Τράβα φωτογραφία ή ανέβασε PDF — αποθηκεύονται στο Google Drive ανά μήνα.</div>`;
}
async function saveAcctFiles(m, files) {
  if (acctRow(m)) await data.update('accountant', m, { files });
  else await data.create('accountant', { sheetUrl: '', sheetId: '', status: 'open', notes: '', files }, m);
}
$('acAddFiles').onclick = () => $('acFile').click();
$('acFile').addEventListener('change', async (e) => {
  const picked = [...e.target.files]; e.target.value = '';
  const m = $('ac_month').value;
  if (!picked.length || !m) return;
  const files = [...acctFiles(m)];
  let ok = 0, lastErr = '';
  toast(`Ανέβασμα ${picked.length} αρχείων…`);
  for (const file of picked) {
    if (file.size > 40 * 1024 * 1024) { lastErr = 'Μέγιστο μέγεθος 40MB ανά αρχείο.'; continue; }
    try {
      const up = await uploadReceipt(gcalClient(), m, file);
      files.push({ name: file.name, driveId: up.id, link: up.link, folderId: up.folderId, size: file.size, at: new Date().toISOString(), by: userEmail() });
      ok++;
    } catch (err) { lastErr = err.message; }
  }
  try { if (ok) { await saveAcctFiles(m, files); await refresh(); } }
  catch (err) { lastErr = 'Αποτυχία: ' + err.message; ok = 0; }
  toast(ok ? `Ανέβηκαν ${ok} αρχεία στον ${mLabel(m)} ✓` + (lastErr ? ' · ' + lastErr : '') : lastErr || 'Δεν ανέβηκε τίποτα.');
});
$('acFiles').addEventListener('click', async (e) => {
  const act = e.target.closest('button[data-act]'); if (!act) return;
  const m = $('ac_month').value;
  const f = acctFiles(m)[+act.closest('[data-i]').dataset.i]; if (!f) return;
  if (act.textContent !== 'Σίγουρα;') { act.textContent = 'Σίγουρα;'; setTimeout(() => { act.textContent = '✕'; }, 2500); return; }
  try {
    await trashReceipt(gcalClient(), f.driveId);
    await saveAcctFiles(m, acctFiles(m).filter((x) => x.driveId !== f.driveId));
    if (f.finId && S.fin.some((x) => x.id === f.finId)) await data.update('finance', f.finId, { receiptLink: '', receiptId: '' });
    await refresh(); toast('Το αρχείο πήγε στον κάδο του Drive.');
  } catch (err) { toast(err.message); }
});
function acctMatrix(m) {
  const rows = (S.finAll || S.fin).filter((f) => monthKey(f.date) === m).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const head = ['Ημερομηνία', 'Τύπος', 'Κατηγορία', 'Περιγραφή', 'Κλινική', 'Καθαρό', 'ΦΠΑ %', 'ΦΠΑ', 'Μικτό', 'Παραστατικό'];
  const body = rows.map((f) => [f.date, f.kind === 'income' ? 'Έσοδο' : 'Έξοδο', f.category || '', f.description || '', (clinicById(f.clinicId) || {}).name || '', +f.net || 0, +f.vatRate || 0, +f.vat || 0, +f.gross || 0, driveLink(f.receiptLink)]);
  const fid = (acctFiles(m).find((x) => x.folderId) || {}).folderId;
  const sum = (kind, k) => rows.filter((f) => f.kind === kind).reduce((s, f) => s + (+f[k] || 0), 0);
  const foot = [
    [], ['ΣΥΝΟΛΑ', '', '', '', '', '', '', '', ''],
    ['', 'Έξοδα', '', '', '', +sum('expense', 'net').toFixed(2), '', +sum('expense', 'vat').toFixed(2), +sum('expense', 'gross').toFixed(2)],
    ['', 'Έσοδα', '', '', '', +sum('income', 'net').toFixed(2), '', +sum('income', 'vat').toFixed(2), +sum('income', 'gross').toFixed(2)],
    ['', '', '', '', '', '', '', '', ''],
    ['Astra Marketing — Astra HQ export', mLabel(m), new Date().toLocaleDateString('el-GR'), '', '', '', '', '', ''],
    ...(fid ? [['Φάκελος παραστατικών μήνα', 'https://drive.google.com/drive/folders/' + fid]] : []),
  ];
  return { rows, matrix: [head, ...body, ...foot] };
}
$('ac_month').addEventListener('input', renderAccountant);
$('acExport').onclick = () => {
  const m = $('ac_month').value;
  const { rows, matrix } = acctMatrix(m);
  if (!rows.length) { toast('Καμία εγγραφή στον μήνα.'); return; }
  downloadCSV('astra-logistis-' + m + '.csv', matrix[0], matrix.slice(1));
};

/* ---- πρόβλεψη 3 μηνών ---- */
function renderCashflow() {
  const recs = S.rec.filter((r) => r.active);
  const recInc = recs.filter((r) => r.kind === 'income').reduce((s, r) => s + (+r.net || 0), 0);
  const recExp = recs.filter((r) => r.kind === 'expense').reduce((s, r) => s + (+r.net || 0), 0);
  const covered = new Set(recs.filter((r) => r.kind === 'income' && r.clinicId).map((r) => r.clinicId));
  const feesExtra = S.clinics.filter((c) => +c.fee > 0 && !covered.has(c.id)).reduce((s, c) => s + (+c.fee || 0), 0);
  const inc = recInc + feesExtra, exp = recExp, net = inc - exp;
  let m = nowMonth();
  const tiles = [];
  for (let i = 0; i < 3; i++) {
    m = nextMonth(m);
    tiles.push(`<div class="tile"><div class="lb">${mLabel(m)}</div><div class="v ${net >= 0 ? 'pos' : 'neg'}">${eur(net)}</div><div class="d">+${eur(inc)} πάγια έσοδα · −${eur(exp)} πάγια έξοδα</div></div>`);
  }
  $('cashflowTiles').innerHTML = tiles.join('');
}
/* ---- κερδοφορία πελατών (τρέχον τρίμηνο) ---- */
function quarterMonthsOf(qk) {
  const [y, q] = qk.split('-Q').map(Number);
  return [0, 1, 2].map((i) => y + '-' + String((q - 1) * 3 + 1 + i).padStart(2, '0'));
}
function renderProfit() {
  const qk = quarterOf(new Date().toISOString());
  const qm = quarterMonthsOf(qk);
  const rows = S.clinics.map((c) => {
    const incFin = S.fin.filter((f) => f.kind === 'income' && f.clinicId === c.id && quarterOf(f.date) === qk && f.category !== 'Χρέωση ραντεβού').reduce((s, f) => s + (+f.net || 0), 0);
    const exp = S.fin.filter((f) => f.kind === 'expense' && f.clinicId === c.id && quarterOf(f.date) === qk).reduce((s, f) => s + (+f.net || 0), 0);
    const spend = ourAdSpend(c, (m) => qm.includes(m)); // το budget των άλλων κλινικών το πληρώνουν οι ίδιες
    const inc = incFin + weekNet(c, S.leads.filter((l) => l.clinicId === c.id && isBooked(l) && qm.includes(monthKey(billDate(l)))));
    return { c, inc, exp, spend, net: inc - exp - spend };
  }).filter((r) => r.inc || r.exp || r.spend).sort((a, b) => b.net - a.net);
  $('profitTable').innerHTML = rows.length
    ? '<table><thead><tr><th>Κλινική</th><th class="num">Αμοιβές μας</th><th class="num">Διαφήμιση που πληρώνουμε</th><th class="num">Λοιπά έξοδα</th><th class="num">Καθαρό</th></tr></thead><tbody>'
      + rows.map((r) => `<tr><td><b>${esc(r.c.name)}</b></td><td class="num">${eur(r.inc)}</td><td class="num">${eur(r.spend)}</td><td class="num">${eur(r.exp)}</td><td class="num ${r.net >= 0 ? 'pos' : 'neg'}"><b>${eur(r.net)}</b></td></tr>`).join('')
      + '</tbody></table>'
    : '<div class="empty">Θα γεμίσει μόλις καταχωρηθούν έσοδα/έξοδα με κλινική στο τρέχον τρίμηνο.</div>';
}
/* ---- έξοδα ανά κατηγορία (τρέχον τρίμηνο) ---- */
const CAT_SHORT = [['Meta', 'Meta'], ['Google', 'Google'], ['Εργαλεία', 'Εργαλεία'], ['Μισθοδοσία', 'Μισθοί'], ['Λογιστής', 'Λογιστής'], ['Ενοίκιο', 'Ενοίκιο']];
function renderExpChart() {
  const qk = quarterOf(new Date().toISOString());
  const exp = S.fin.filter((f) => f.kind === 'expense' && quarterOf(f.date) === qk);
  if (!exp.length) { $('chartExpenses').innerHTML = '<div class="empty" style="padding:16px">Κανένα έξοδο στο τρέχον τρίμηνο.</div>'; return; }
  const byCat = {};
  exp.forEach((f) => {
    const hit = CAT_SHORT.find(([k]) => (f.category || '').includes(k));
    const key = hit ? hit[1] : 'Άλλο';
    byCat[key] = (byCat[key] || 0) + (+f.net || 0);
  });
  const keys = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
  $('chartExpenses').innerHTML = groupedBars(keys, [{ name: 'Έξοδα', vals: keys.map((k) => byCat[k]), color: 'var(--c1)' }], (v) => eur(v), (k) => k);
}
/* ---- import οικονομικών από CSV ---- */
$('btnFinImport').onclick = () => $('finCsvFile').click();
$('finCsvFile').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const rows = parseCSV(await file.text());
  if (rows.length < 2) { toast('Το αρχείο είναι άδειο.'); return; }
  const h = rows[0].map((x) => x.trim().toLowerCase());
  const col = (...names) => h.findIndex((x) => names.some((n) => x.includes(n)));
  const iD = col('ημερομ', 'date'), iK = col('τύπος', 'kind'), iC = col('κατηγορ', 'category'),
    iDesc = col('περιγραφ', 'description'), iN = col('καθαρ', 'net'), iV = col('φπα %', 'vat_rate', 'φπα%');
  if (iD < 0 || iN < 0) { toast('Χρειάζονται τουλάχιστον στήλες Ημερομηνία και Καθαρό.'); return; }
  const normDate = (v) => {
    v = String(v).trim();
    const m = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
    if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    return v.slice(0, 10);
  };
  let made = 0;
  for (const r of rows.slice(1).slice(0, 500)) {
    const g = (i) => (i >= 0 && i < r.length ? String(r[i]).trim() : '');
    const net = parseNum(g(iN)); if (!net) continue;
    const kindRaw = g(iK).toLowerCase();
    const kind = kindRaw.includes('εσοδ') || kindRaw.includes('income') ? 'income' : 'expense';
    const vatRate = iV >= 0 ? parseNum(g(iV)) : 24;
    try {
      await data.create('finance', {
        kind, date: normDate(g(iD)) || todayISO(), category: g(iC) || (kind === 'income' ? 'Άλλο έσοδο' : 'Άλλο έξοδο'),
        clinicId: null, description: g(iDesc), net,
        vatRate, vat: +(net * vatRate / 100).toFixed(2), gross: +(net * (1 + vatRate / 100)).toFixed(2),
      });
      made++;
    } catch { break; }
  }
  await refresh();
  toast(made ? `Μπήκαν ${made} εγγραφές από το CSV.` : 'Δεν βρέθηκαν έγκυρες εγγραφές στο CSV.');
});

/* ============ REPORTS ============ */
['rpClinic', 'rpMonth'].forEach((i) => $(i).addEventListener('input', renderReport));
$('btnPrint').onclick = () => window.print();
/* Περίοδος αναφοράς: μήνας ή «Από την αρχή» (mk = null → όλα, βλ. computeStats) */
const rpSel = () => { const v = $('rpMonth').value || nowMonth(); return v === 'all' ? { mk: null, label: 'από την αρχή' } : { mk: v, label: mLabel(v) }; };
$('btnEmailReport').onclick = async () => {
  const c = clinicById($('rpClinic').value) || S.clinics[0];
  if (!c) { toast('Καμία κλινική.'); return; }
  if (!c.email) { toast('Η κλινική δεν έχει email — βάλ’ το στην Επεξεργασία.'); return; }
  const mk = rpSel().mk, rpLabel = rpSel().label;
  const b = $('btnEmailReport'); b.disabled = true; b.textContent = 'Αποστολή…';
  try {
    const st = computeStats(mk, c);
    await sendEmail(gcalClient(), { to: c.email, ...reportEmail({ clinicName: c.name, monthLabel: rpLabel, s: st, fee: clinicFee(c), portalUrl: location.origin + '/client-portal/' }) });
    toast('Η αναφορά ' + rpLabel + ' στάλθηκε στο ' + c.email + ' ✓');
  } catch (e) { toast(e.message); }
  b.disabled = false; b.textContent = '📧 Email στον πελάτη';
};
$('btnCopyReport').onclick = () => {
  const c = clinicById($('rpClinic').value) || S.clinics[0];
  if (!c) { toast('Καμία κλινική.'); return; }
  const mk = rpSel().mk;
  const s = computeStats(mk, c);
  const lines = [
    `📊 ${c.name} — Αναφορά ${rpSel().label} (Astra Marketing)`,
    `• Νέα leads: ${s.leads}`,
    `• Ραντεβού: ${s.rv}` + (s.leads ? ` (${Math.round(100 * s.rv / s.leads)}%)` : ''),
    `• Ήρθαν: ${s.shows}`,
    `• Νέοι ασθενείς: ${s.sales}`,
    `• Έσοδα από νέους ασθενείς: ${eur(s.revenue)}`,
    `• Διαφημιστική δαπάνη: ${eur(s.spend)}` + (s.cpl ? ` (CPL ${eur(s.cpl)})` : ''),
    s.spend > 0 ? `• Απόδοση (ROAS): ${s.roas.toFixed(2)}×` : null,
  ].filter(Boolean).join('\n');
  try { navigator.clipboard.writeText(lines).then(() => toast('Η αναφορά αντιγράφηκε — έτοιμη για Viber.')).catch(() => toast(lines)); } catch { toast(lines); }
};
function renderReport() {
  fillClinicSelect($('rpClinic'));
  const rm = $('rpMonth'); const cur = rm.value;
  const months = lastMonths(12).reverse();
  rm.innerHTML = '<option value="all">Από την αρχή</option>' + months.map((m) => `<option value="${m}">${mLabel(m)}</option>`).join('');
  rm.value = cur && (cur === 'all' || months.includes(cur)) ? cur : nowMonth();
  const c = clinicById($('rpClinic').value) || S.clinics[0];
  const all = rm.value === 'all', mk = rm.value, per = all ? 'από την αρχή' : mLabel(mk);
  const inM = (k) => all || k === mk;
  const el = $('reportBody');
  if (!c) { el.innerHTML = '<div class="card empty"><div class="big">Καμία κλινική</div>Φτιάξε πρώτα μια κλινική για να βγάλεις αναφορά.</div>'; return; }
  const ls = S.leads.filter((l) => l.clinicId === c.id && inM(monthKey(l.createdTime)));
  const won = S.leads.filter((l) => l.clinicId === c.id && l.status === 'won' && inM(monthKey(l.saleDate || l.createdTime)));
  const paying = S.leads.filter((l) => l.clinicId === c.id && isPaying(l) && inM(monthKey(revDate(l))));
  const rv = ls.filter((l) => ['rv', 'noshow', 'cancel', 'show', 'won'].includes(l.status));
  const show = ls.filter((l) => ['show', 'won'].includes(l.status));
  const rev = paying.reduce((s, l) => s + (+l.amount || 0), 0);
  const cps = S.camps.filter((x) => x.clinicId === c.id && inM(x.month));
  const spend = cps.reduce((s, x) => s + (+x.spend || 0), 0);
  const tile = (lb, v, d) => `<div class="tile"><div class="lb">${lb}</div><div class="v">${v}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`;
  el.innerHTML = `<div class="report">
    <div class="rhead">
      <img alt="astra" src="/app/assets/logo-white.webp">
      <div class="rt"><b>${all ? 'Συνολική αναφορά' : 'Μηνιαία αναφορά'} · ${esc(c.name)}</b><span>${per} — Astra Marketing</span></div>
    </div>
    <div class="tiles">
      ${tile('Νέα leads', ls.length, c.goalLeads ? 'στόχος ' + c.goalLeads : '')}
      ${tile('Ραντεβού', rv.length, ls.length ? Math.round(100 * rv.length / ls.length) + '% των leads' : '')}
      ${tile('Ήρθαν', show.length, rv.length ? Math.round(100 * show.length / rv.length) + '% των ραντεβού' : '')}
      ${tile('Πωλήσεις', won.length, c.goalSales ? 'στόχος ' + c.goalSales : '')}
      ${tile('Έσοδα', eur(rev), won.length ? 'μ.ό. ' + eur(rev / won.length) : '')}
      ${tile('Δαπάνη διαφήμισης', eur(spend), ls.length && spend ? 'CPL ' + eur(spend / ls.length) : '')}
      ${tile('ROAS', spend > 0 ? (rev / spend).toFixed(2) + '×' : '—', 'έσοδα ÷ δαπάνη')}
    </div>
    <h4>Η επένδυσή σας ${all ? 'από την αρχή' : 'τον μήνα'}</h4>
    ${(() => {
      const fee = +c.fee || 0;
      const invest = fee + spend;
      const roi = invest > 0 ? rev / invest : 0;
      return `<div class="tiles">
        <div class="tile"><div class="lb">Αμοιβή διαχείρισης</div><div class="v">${eur(fee)}</div></div>
        <div class="tile"><div class="lb">Δαπάνη διαφήμισης</div><div class="v">${eur(spend)}</div></div>
        <div class="tile"><div class="lb">Συνολική επένδυση</div><div class="v">${eur(invest)}</div></div>
        <div class="tile"><div class="lb">Έσοδα από νέους ασθενείς</div><div class="v">${eur(rev)}</div></div>
        <div class="tile"><div class="lb">Απόδοση επένδυσης</div><div class="v ${invest > 0 ? (roi >= 1.5 ? 'pos' : roi < 1 ? 'neg' : '') : ''}">${invest > 0 ? roi.toFixed(2) + '×' : '—'}</div><div class="d">${invest > 0 && rev - invest !== 0 ? (rev - invest > 0 ? '+' : '') + eur(rev - invest).replace('-', '−') + ' καθαρό όφελος' : ''}</div></div>
      </div>`;
    })()}
    <h4>Καμπάνιες ${all ? '· από την αρχή' : 'μήνα'}</h4>
    ${cps.length ? `<div class="tablewrap"><table><thead><tr><th>Καμπάνια</th><th class="num">Δαπάνη</th><th class="num">Leads</th><th class="num">CPL</th><th class="num">Πωλήσεις</th><th class="num">Έσοδα</th><th class="num">ROAS</th></tr></thead><tbody>
      ${cps.map((cp) => {
        const cls = campLeads(cp).filter((l) => monthKey(l.createdTime) === cp.month);
        const cw = cls.filter((l) => l.status === 'won');
        const cr = cw.reduce((s, l) => s + (+l.amount || 0), 0);
        return `<tr><td>${esc(cp.name)}${all ? ` <span class="chip plain">${mLabel(cp.month)}</span>` : ''}</td><td class="num">${eur(cp.spend)}</td><td class="num">${cls.length}</td><td class="num">${cls.length && cp.spend ? eur(cp.spend / cls.length) : '—'}</td><td class="num">${cw.length}</td><td class="num">${eur(cr)}</td><td class="num">${cp.spend > 0 ? (cr / cp.spend).toFixed(2) + '×' : '—'}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<p style="color:var(--soft);font-size:13px">Καμία καμπάνια καταχωρημένη ' + (all ? 'ακόμη' : 'για αυτόν τον μήνα') + '.</p>'}
    <h4>Πωλήσεις ${all ? '· από την αρχή' : 'μήνα'}</h4>
    ${won.length ? `<div class="tablewrap"><table><thead><tr><th>Όνομα</th><th>Καμπάνια</th><th class="num">Ποσό</th></tr></thead><tbody>
      ${won.map((l) => `<tr><td>${esc(l.name)}</td><td>${esc(l.campaign || '—')}</td><td class="num">${eur(l.amount)}</td></tr>`).join('')}</tbody></table></div>`
      : '<p style="color:var(--soft);font-size:13px">Καμία καταγεγραμμένη πώληση ' + (all ? 'ακόμη' : 'αυτόν τον μήνα') + '.</p>'}
  </div>`;
}

/* ============ MONTHLY STATS ARCHIVE ============ */
const ARCHIVE_START = '2026-10';
function computeStats(m, clinic) {
  const inClinic = (x) => !clinic || x.clinicId === clinic.id;
  const isM = (k) => m == null || k === m; // m = null → όλα από την αρχή
  const ls = S.leads.filter((l) => isM(monthKey(l.createdTime)) && inClinic(l));
  const salesLs = S.leads.filter((l) => l.status === 'won' && isM(monthKey(l.saleDate || l.createdTime)) && inClinic(l));
  const revenue = S.leads.filter((l) => isPaying(l) && isM(monthKey(revDate(l))) && inClinic(l)).reduce((s, l) => s + (+l.amount || 0), 0);
  const cps = S.camps.filter((c) => isM(c.month) && inClinic(c));
  const spend = cps.reduce((s, c) => s + (+c.spend || 0), 0);
  const fin = S.fin.filter((f) => isM(monthKey(f.date)) && inClinic(f));
  const agencyIncome = fin.filter((f) => f.kind === 'income').reduce((s, f) => s + (+f.net || 0), 0);
  const agencyExpenses = fin.filter((f) => f.kind === 'expense').reduce((s, f) => s + (+f.net || 0), 0);
  return {
    month: m, clinicId: clinic ? clinic.id : null, clinicName: clinic ? clinic.name : '',
    leads: ls.length,
    rv: ls.filter((l) => ['rv', 'noshow', 'cancel', 'show', 'won'].includes(l.status) || !!l.attendedAt).length, // + «Ήρθε χωρίς αγορά» (Χαμένο με προσέλευση)
    shows: ls.filter((l) => ['show', 'won'].includes(l.status) || !!l.attendedAt).length,
    sales: salesLs.length, revenue: +revenue.toFixed(2), spend: +spend.toFixed(2),
    impressions: cps.reduce((s, c) => s + (+c.impressions || 0), 0),
    clicks: cps.reduce((s, c) => s + (+c.clicks || 0), 0),
    cpl: ls.length && spend ? +(spend / ls.length).toFixed(2) : 0,
    roas: spend > 0 ? +(revenue / spend).toFixed(2) : 0,
    agencyIncome: +agencyIncome.toFixed(2), agencyExpenses: +agencyExpenses.toFixed(2),
    agencyProfit: +(agencyIncome - agencyExpenses).toFixed(2),
  };
}
function nextMonth(m) { const [y, mo] = m.split('-').map(Number); return mo === 12 ? (y + 1) + '-01' : y + '-' + String(mo + 1).padStart(2, '0'); }
function closedMonths() { const out = []; let m = ARCHIVE_START; const cur = nowMonth(); while (m < cur) { out.push(m); m = nextMonth(m); } return out; }
/* Κλειδώνει κάθε ολοκληρωμένο μήνα (από Οκτ ’26) που δεν έχει αποθηκευτεί ακόμα. */
async function archiveMonthlyStats() {
  const have = new Set(S.stats.map((s) => s.id));
  let made = 0;
  for (const m of closedMonths()) {
    const docs = [];
    if (!have.has(m)) docs.push({ id: m, ...computeStats(m, null) });
    for (const c of S.clinics) { const id = m + '_' + c.id; if (!have.has(id)) docs.push({ id, ...computeStats(m, c) }); }
    for (const d of docs) {
      const { id, ...body } = d;
      try { await data.create('monthly_stats', { ...body, computedAt: new Date().toISOString() }, id); made++; }
      catch { /* πιθανή κούρσα με άλλη συσκευή — αδιάφορο */ }
    }
  }
  if (made) { toast('Κλείδωσαν τα στατιστικά ' + made + ' εγγραφών μηνιαίου αρχείου.'); await refresh(); }
  // live snapshot τρέχοντος μήνα — το βλέπει και το client portal
  const mkNow = nowMonth();
  const curDocs = [{ id: mkNow, ...computeStats(mkNow, null) }, ...S.clinics.map((c) => ({ id: mkNow + '_' + c.id, ...computeStats(mkNow, c) }))];
  for (const d of curDocs) {
    const { id, ...body } = d; body.computedAt = new Date().toISOString();
    try {
      if (S.stats.some((s) => s.id === id)) await data.update('monthly_stats', id, body);
      else await data.create('monthly_stats', body, id);
    } catch { /* δευτερεύον */ }
  }
}
async function recomputeMonth(m) {
  const targets = [{ id: m, clinic: null }, ...S.clinics.map((c) => ({ id: m + '_' + c.id, clinic: c }))];
  for (const t of targets) {
    const body = { ...computeStats(m, t.clinic), computedAt: new Date().toISOString() };
    try {
      if (S.stats.some((s) => s.id === t.id)) await data.update('monthly_stats', t.id, body);
      else await data.create('monthly_stats', body, t.id);
    } catch (e) { toast('Αποτυχία: ' + e.message); return; }
  }
  await refresh();
  toast('Ο μήνας ' + mLabel(m) + ' επανυπολογίστηκε.');
}
$('rsClinic').addEventListener('input', renderStatsArchive);
function statsRow(s, live) {
  return `<tr data-month="${s.month}">
    <td class="mono"><b>${mLabel(s.month)}</b>${live ? ' <span class="chip epik">τρέχων</span>' : ''}</td>
    <td class="num">${s.leads}</td><td class="num">${s.rv}</td><td class="num">${s.shows}</td>
    <td class="num">${s.sales}</td><td class="num">${eur(s.revenue)}</td>
    <td class="num">${eur(s.spend)}</td>
    <td class="num">${s.cpl ? eur(s.cpl) : '—'}</td>
    <td class="num">${s.rv && s.spend ? eur(s.spend / s.rv) : '—'}</td>
    <td class="num ${s.spend > 0 ? (s.roas >= 2 ? 'pos' : s.roas < 1 ? 'neg' : '') : ''}">${s.spend > 0 ? s.roas.toFixed(2) + '×' : '—'}</td>
    <td class="num">${eur(s.agencyIncome)}</td><td class="num">${eur(s.agencyExpenses)}</td>
    <td class="num ${s.agencyProfit >= 0 ? 'pos' : 'neg'}">${eur(s.agencyProfit)}</td>
    <td>${live ? '' : '<button class="btn small" data-act="recalc" title="Επανυπολογισμός από τα τρέχοντα δεδομένα">⟳</button>'}</td>
  </tr>`;
}
function renderStatsArchive() {
  fillClinicSelect($('rsClinic'), 'Σύνολο Astra');
  const fc = $('rsClinic').value;
  const clinic = fc ? clinicById(fc) : null;
  const stored = S.stats.filter((s) => (fc ? s.clinicId === fc : !s.clinicId) && s.month < nowMonth()).sort((a, b) => String(b.month).localeCompare(String(a.month)));
  const liveRow = { ...computeStats(nowMonth(), clinic) };
  const el = $('statsTable');
  el.innerHTML = '<table><thead><tr><th>Μήνας</th><th class="num">Leads</th><th class="num">Ραντεβού</th><th class="num">Ήρθαν</th><th class="num">Πωλήσεις</th><th class="num">Έσοδα</th><th class="num">Δαπάνη</th><th class="num">CPL</th><th class="num">€/Ραντ.</th><th class="num">ROAS</th><th class="num">Έσοδα Astra</th><th class="num">Έξοδα</th><th class="num">Αποτέλεσμα</th><th></th></tr></thead><tbody>'
    + statsRow(liveRow, true)
    + stored.map((s) => statsRow(s, false)).join('')
    + '</tbody></table>'
    + (!stored.length ? '<div class="empty" style="padding:20px">Ο πρώτος μήνας που θα κλειδώσει είναι ο Οκτώβριος ’26 — αποθηκεύεται αυτόματα με το πρώτο άνοιγμα τον Νοέμβριο, και μένει για πάντα ακόμα κι αν αλλάξουν leads ή καμπάνιες.</div>' : '');
}
$('statsTable').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act=recalc]'); if (!b) return;
  b.disabled = true;
  await recomputeMonth(b.closest('tr').dataset.month);
});

/* ============ SETTINGS ============ */
/* Υγεία συστήματος (health-check function): τελευταία αναφορά από settings.health_* + «Έλεγχος τώρα» (χωρίς email). */
function renderHealth(res) {
  const s = SET();
  const at = res ? res.at : s.healthLastAt;
  const ok = res ? res.ok && !res.warns : s.healthLastOk;
  const text = res ? res.report : s.healthLastReport;
  const when = at ? new Date(at).toLocaleString('el-GR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  $('healthWhen').innerHTML = at ? `<span class="chip ${ok ? 'won' : 'lost'}">${ok ? '✓ Όλα εντάξει' : '⚠ Θέλει προσοχή'}</span> τελευταίος έλεγχος ${when}` : 'Δεν έχει τρέξει ακόμη.';
  const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  $('healthReport').innerHTML = esc(text).replace(/^✗ .*$/gm, (m) => `<span style="color:#9C2B1F">${m}</span>`).replace(/^⚠ .*$/gm, (m) => `<span style="color:#9C6B3F">${m}</span>`).replace(/^✓ .*$/gm, (m) => `<span style="color:#4A8430">${m}</span>`);
  $('btnHealthNow').onclick = async () => {
    const b = $('btnHealthNow'); b.disabled = true; b.textContent = 'Έλεγχος…';
    try {
      const r = await callFunction('health-check', { action: 'report' });
      S.settings = { ...SET(), healthLastAt: r.at, healthLastOk: r.ok && !r.warns, healthLastReport: r.report };
      renderHealth(r); toast(r.ok ? (r.warns ? `Εντάξει, ${r.warns} προειδοποιήσεις` : 'Όλα εντάξει ✓') : `${r.errors} προβλήματα`);
    } catch (e) { toast('Ο έλεγχος απέτυχε: ' + e.message); }
    b.disabled = false; b.textContent = 'Έλεγχος τώρα';
  };
}

function renderSettings() {
  const s = SET();
  renderPush();
  try { renderHealth(); } catch (e) { console.warn('health', e); }
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  $('notifState').textContent = perm === 'unsupported' ? 'Ο browser δεν υποστηρίζει ειδοποιήσεις.'
    : notifOn() ? '✓ Ενεργές σε αυτή τη συσκευή.'
    : perm === 'denied' ? 'Αποκλείστηκαν από τον browser — ενεργοποίησέ τες από τις ρυθμίσεις σελίδας (🔒 στη γραμμή διεύθυνσης).'
    : 'Ανενεργές.';
  $('st_autoSync').checked = s.autoSync !== false;
  $('st_callers').value = s.callerEmails || '';
  $('st_taskOwners').value = s.taskOwners || 'Apo';
  $('st_gcalKey').value = s.gcalApiKey || '';
  $('st_gcalClient').value = s.gcalClientId || '';
  $('st_gcalId').value = s.gcalCalendarId || '';
  $('st_goalQ').value = s.goalQuarterRevenue || '';
  $('st_retention').value = s.retentionMonths || '';
  $('st_taxPrepay').value = s.taxPrepayPct ?? 80;
  $('st_apptFee').value = s.appointmentFee ?? 50;
  $('st_autoReport').checked = !!s.autoReport;
  $('st_autoCharge').checked = !!s.autoCharge;
  renderTrash();
  $('st_metaToken').value = s.metaToken || '';
  $('st_metaAccount').value = s.metaAccount || '';
  $('st_followSender').value = s.followSender || '-';
  $('st_followMsg1').value = s.followMsg1 || DEF_MSG1;
  $('st_followMsg2').value = s.followMsg2 || DEF_MSG2;
  $('st_followMsg3').value = s.followMsg3 || DEF_MSG3;
  $('st_followMsg4').value = s.followMsg4 || DEF_MSG4;
  $('st_followMsg5').value = s.followMsg5 || DEF_MSG5;
  $('st_followMsg6').value = s.followMsg6 || DEF_MSG6;
}
$('btnSaveSettings').onclick = async () => {
  const d = {
    autoSync: $('st_autoSync').checked,
    callerEmails: $('st_callers').value.trim(),
    taskOwners: $('st_taskOwners').value.trim() || 'Apo',
    gcalApiKey: $('st_gcalKey').value.trim(),
    gcalClientId: $('st_gcalClient').value.trim(),
    gcalCalendarId: $('st_gcalId').value.trim(),
    goalQuarterRevenue: parseNum($('st_goalQ').value),
    retentionMonths: Math.round(parseNum($('st_retention').value)),
    taxPrepayPct: parseNum($('st_taxPrepay').value) || 80,
    appointmentFee: parseNum($('st_apptFee').value) || 50,
    autoReport: $('st_autoReport').checked,
    autoCharge: $('st_autoCharge').checked,
    metaToken: $('st_metaToken').value.trim(),
    metaAccount: $('st_metaAccount').value.trim(),
    followSender: $('st_followSender').value.trim() || '-',
    followMsg1: $('st_followMsg1').value.trim() || null,
    followMsg2: $('st_followMsg2').value.trim() || null,
    followMsg3: $('st_followMsg3').value.trim() || null,
    followMsg4: $('st_followMsg4').value.trim() || null,
    followMsg5: $('st_followMsg5').value.trim() || null,
    followMsg6: $('st_followMsg6').value.trim() || null,
  };
  try {
    if (S.settings) await data.update('settings', 'main', d);
    else await data.create('settings', d, 'main');
    toast('Οι ρυθμίσεις αποθηκεύτηκαν.');
    await refresh();
  } catch (e) { toast('Η αποθήκευση απέτυχε: ' + e.message); }
};
$('btnNotifEnable').onclick = async () => {
  if (typeof Notification === 'undefined') { toast('Ο browser δεν υποστηρίζει ειδοποιήσεις.'); return; }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    try { localStorage.setItem('astra_notif', '1'); } catch { /* storage blocked */ }
    browserNotify('Οι ειδοποιήσεις είναι ενεργές', 'Θα ενημερώνεσαι για νέα leads σε αυτή τη συσκευή.');
    toast('Ειδοποιήσεις ενεργές ✓');
  } else toast('Δεν δόθηκε άδεια για ειδοποιήσεις.');
  renderSettings();
};
function trashLabel(t) {
  const b = t.body || {};
  return b.name || b.title || b.description || b.category || t.docId;
}
function renderTrash() {
  const rows = (S.trash || []).slice(0, 15);
  $('trashList').innerHTML = rows.length
    ? rows.map((t) => `<div class="trashrow" data-id="${t.id}">
        <span class="stype srctag">${COLL_LABEL[t.coll] || t.coll}</span>
        <span>${esc(trashLabel(t))}</span>
        <span class="tmeta">${new Date(t.deletedAt).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}</span>
        <button class="btn small" data-act="restore">Επαναφορά</button>
      </div>`).join('')
    : '<div class="fhint">Ο κάδος είναι άδειος.</div>';
}
$('trashList').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act=restore]'); if (!b) return;
  const id = b.closest('.trashrow').dataset.id;
  const t = S.trash.find((x) => x.id === id); if (!t) return;
  b.disabled = true;
  try {
    const { _activity, _calls, ...body } = t.body || {};
    await data.create(t.coll, body, t.docId);
    if (t.coll === 'leads') { try { await data.remove('blocked_leads', t.docId); } catch { /* δεν ήταν μπλοκαρισμένο */ } }
    for (const a of _activity || []) { try { await data.create('activity', a, a.id); } catch { /* ίσως υπάρχει ήδη */ } }
    for (const c of _calls || []) { const { id: cid, ...rest } = c; try { await data.create('call_log', rest, cid); } catch { /* ίσως υπάρχει ήδη */ } }
    await data.remove('trash', id);
    toast((COLL_LABEL[t.coll] || '') + ' «' + trashLabel(t) + '» επαναφέρθηκε.');
    await refresh();
  } catch (err) { toast('Η επαναφορά απέτυχε: ' + err.message); b.disabled = false; }
});
$('btnBackup').onclick = async () => {
  try {
    const all = await data.loadAll();
    downloadJSON('astra-backup-' + todayISO() + '.json', { exportedAt: new Date().toISOString(), backend: data.BACKEND, ...all });
    toast('Το backup κατέβηκε.');
  } catch (e) { toast('Το backup απέτυχε: ' + e.message); }
};
$('btnGcalReconnect').onclick = async () => {
  const b = $('btnGcalReconnect'); b.disabled = true;
  try {
    await gcal.connectPermanent(gcalClient());
    Object.keys(gcalCache).forEach((k) => delete gcalCache[k]);
    toast('Η σύνδεση Google ανανεώθηκε με πλήρη δικαιώματα — για όλη την ομάδα, για πάντα ✓');
  } catch (e) { toast(e.message); }
  b.disabled = false;
};
/* ============ OVERVIEW ============ */
function renderOverview() {
  const mk = nowMonth();
  const prev = lastMonths(2)[0];
  $('ovSub').textContent = new Date().toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const leadsM = S.leads.filter((l) => monthKey(l.createdTime) === mk).length;
  const leadsP = S.leads.filter((l) => monthKey(l.createdTime) === prev).length;
  const spendM = S.camps.filter((c) => c.month === mk).reduce((s, c) => s + (+c.spend || 0), 0);
  const salesM = S.leads.filter((l) => l.status === 'won' && monthKey(l.saleDate || l.createdTime) === mk);
  const revM = salesM.reduce((s, l) => s + (+l.amount || 0), 0);
  const roas = spendM > 0 ? revM / spendM : 0;
  const incM = S.fin.filter((f) => f.kind === 'income' && monthKey(f.date) === mk).reduce((s, f) => s + (+f.net || 0), 0);
  const expM = S.fin.filter((f) => f.kind === 'expense' && monthKey(f.date) === mk).reduce((s, f) => s + (+f.net || 0), 0);
  const delta = leadsP ? Math.round(100 * (leadsM - leadsP) / leadsP) : null;
  $('ovTiles').innerHTML = `
    <div class="tile"><div class="lb">Leads · ${mLabel(mk)}</div><div class="v">${leadsM}</div><div class="d">${delta === null ? '—' : `<span class="${delta >= 0 ? 'up' : 'down'}">${Math.abs(delta)}% ${delta >= 0 ? 'περισσότερα' : 'λιγότερα'}</span> από τον ${mLabel(prev)}`}</div></div>
    <div class="tile"><div class="lb">Διαφήμιση Meta · ${mLabel(mk)}</div><div class="v">${eur(spendM)}</div><div class="d">ξοδεύτηκαν σε ${S.camps.filter((c) => c.month === mk).length} καμπάνιες</div></div>
    <div class="tile"><div class="lb">Πωλήσεις κλινικών · ${mLabel(mk)}</div><div class="v">${eur(revM)}</div><div class="d">από ${salesM.length} πελάτες που ήρθαν από τα leads</div></div>
    ${(() => { const um = upsOf((u) => String(u.saleDate).slice(0, 7) === mk), all = S.ups || []; return all.length ? `<div class="tile"><div class="lb">Upsells · ${mLabel(mk)}</div><div class="v">${eur(upsSum(um))}</div><div class="d">${um.length} επιπλέον αγορές · συνολικά ${eur(upsSum(all))}</div></div>` : ''; })()}
    <div class="tile"><div class="lb">Απόδοση διαφήμισης</div><div class="v ${spendM > 0 ? (roas >= 2 ? 'pos' : roas < 1 ? 'neg' : '') : ''}">${spendM > 0 ? eur(roas) : '—'}</div><div class="d">${spendM > 0 ? `πωλήσεις για κάθε 1 € διαφήμισης${roas < 1 ? ' — ακόμα κάτω από τα έξοδα' : ''}` : 'δεν υπάρχει δαπάνη ακόμα'}</div></div>
    ${(() => { const t = taxEstimate(); return `<div class="tile"><div class="lb">Κέρδος Astra · ${mLabel(mk)}</div><div class="v ${t.profitM >= 0 ? 'pos' : 'neg'}">${eur(t.profitM)}</div><div class="d">μπήκαν ${eur(t.revM)} (${t.apptM} ραντεβού) − έξοδα ${eur(t.expMn)}</div></div>`; })()}
    <div class="tile"><div class="lb">Ενεργές κλινικές</div><div class="v">${S.clinics.filter((c) => !isEnded(c)).length}</div><div class="d">${S.clinics.filter((c) => !isEnded(c) && c.sheetId).length} φέρνουν leads αυτόματα</div></div>
    ${(() => {
      const g = +SET().goalQuarterRevenue || 0; if (!g) return '';
      const qk = quarterOf(new Date().toISOString());
      const qInc = S.fin.filter((f) => f.kind === 'income' && quarterOf(f.date) === qk).reduce((s, f) => s + (+f.net || 0), 0);
      const pct = Math.min(100, Math.round(100 * qInc / g));
      return `<div class="tile"><div class="lb">Στόχος τριμήνου</div><div class="v ${pct >= 100 ? 'pos' : ''}">${pct}%</div><div class="d">μπήκαν ${eur(qInc)} από τα ${eur(g)}</div></div>`;
    })()}`;
  $('ovFunnel').innerHTML = workLeads().length ? funnelHTML(workLeads()) : '';
  const months = lastMonths(6);
  const spendBy = months.map((m) => S.camps.filter((c) => c.month === m).reduce((s, c) => s + (+c.spend || 0), 0));
  const revBy = months.map((m) => S.leads.filter((l) => l.status === 'won' && monthKey(l.saleDate || l.createdTime) === m).reduce((s, l) => s + (+l.amount || 0), 0));
  const leadsBy = months.map((m) => S.leads.filter((l) => monthKey(l.createdTime) === m).length);
  $('chartSpendRev').innerHTML = groupedBars(months, [{ name: 'Ad spend', vals: spendBy, color: 'var(--c1)' }, { name: 'Έσοδα πωλήσεων', vals: revBy, color: 'var(--c3)' }], (v) => eur(v));
  $('chartLeads').innerHTML = groupedBars(months, [{ name: 'Leads', vals: leadsBy, color: 'var(--c2)' }], (v) => num(v) + ' leads');
  renderSources();
  renderFeed();
  renderTeam();
  renderContractsPanel();
  const alerts = [];
  const { due, fresh } = todayItems();
  if (due.length) alerts.push({ cls: 'crit', ic: '!', txt: `${due.length} προγραμματισμένες ενέργειες είναι για σήμερα ή έχουν περάσει — δες το tab «Σήμερα».` });
  if (fresh.length) alerts.push({ cls: 'warn', ic: '!', txt: `${fresh.length} νέα leads περιμένουν πάνω από 48 ώρες χωρίς επικοινωνία.` });
  S.camps.filter((c) => c.month === mk && c.spend > 0).forEach((c) => {
    const ls = campLeads(c); const rev = ls.filter((l) => l.status === 'won').reduce((s, l) => s + (+l.amount || 0), 0);
    if (c.spend > 100 && rev / c.spend < 1 && ls.length) alerts.push({ cls: 'crit', ic: '▼', txt: `Η καμπάνια «${c.name}» ξόδεψε ${eur(c.spend)} αυτόν τον μήνα και έφερε ${rev ? eur(rev) + ' πωλήσεις' : 'καμία πώληση ακόμα'}.` });
    if (!ls.length && c.spend > 50) alerts.push({ cls: 'warn', ic: '!', txt: `Η καμπάνια «${c.name}» έχει δαπάνη ${eur(c.spend)} χωρίς κανένα αντιστοιχισμένο lead — έλεγξε ότι το όνομα ταιριάζει με το Meta.` });
  });
  const { stale } = todayItems();
  if (stale.length) alerts.push({ cls: 'warn', ic: '!', txt: `${stale.length} leads είναι ξεχασμένα 21+ μέρες — δες το τέλος του tab «Σήμερα».` });
  S.clinics.forEach((c) => {
    if (+c.monthlyBudget > 0) {
      const sp = S.camps.filter((x) => x.clinicId === c.id && x.month === mk).reduce((s, x) => s + (+x.spend || 0), 0);
      if (sp > +c.monthlyBudget) alerts.push({ cls: 'crit', ic: '▼', txt: `Η «${c.name}» ξεπέρασε το μηνιαίο budget: ${eur(sp)} από ${eur(+c.monthlyBudget)}.` });
      else if (sp > 0.9 * +c.monthlyBudget) alerts.push({ cls: 'warn', ic: '!', txt: `Η «${c.name}» είναι στο ${Math.round(100 * sp / +c.monthlyBudget)}% του μηνιαίου budget.` });
    }
    const d = contractDays(c);
    if (d === null) return;
    if (d < 0) alerts.push({ cls: 'crit', ic: '▼', txt: `Το συμβόλαιο της «${c.name}» έχει λήξει — μίλησε για ανανέωση.` });
    else if (d <= 30) alerts.push({ cls: 'warn', ic: '!', txt: `Το συμβόλαιο της «${c.name}» λήγει σε ${d} μέρες.` });
  });
  subsDue().forEach((s) => {
    const d = subDays(s), what = `Η ετήσια συνδρομή «${subName(s)}${s.description ? ' · ' + s.description : ''}»`;
    if (d < 0) alerts.push({ cls: 'crit', ic: '▼', txt: `${what} έπρεπε να ανανεωθεί πριν ${-d} μέρες — Οικονομικά → Ετήσιες συνδρομές.` });
    else alerts.push({ cls: 'warn', ic: '!', txt: `${what} ανανεώνεται ${d === 0 ? 'σήμερα' : 'σε ' + d + ' μέρες'}.` });
  });
  {
    const pm = lastMonths(2)[0];
    const a = S.acct.find((x) => x.id === pm);
    if (S.fin.some((f) => monthKey(f.date) === pm) && (!a || a.status !== 'sent')) {
      alerts.push({ cls: 'warn', ic: '!', txt: `Τα έξοδα ${mLabel(pm)} δεν έχουν σταλεί στον λογιστή — Οικονομικά → Λογιστής.` });
    }
  }
  const failedPays = S.billing.filter((x) => x.period === 'week' && x.payStatus === 'failed');
  if (failedPays.length) alerts.push({ cls: 'crit', ic: '▼', txt: `${failedPays.length} αποτυχημένες χρεώσεις SEPA (${failedPays.map((x) => x.clinicName).join(', ')}) — Οικονομικά → Εβδομαδιαίες χρεώσεις.` });
  const noMandate = S.clinics.filter((c) => (c.status || 'active') === 'active' && c.sepaStatus !== 'active');
  if (noMandate.length && S.billing.some((x) => x.period === 'week')) alerts.push({ cls: 'warn', ic: '!', txt: `${noMandate.length} ενεργοί πελάτες χωρίς πάγια εντολή SEPA — στείλε σύνδεσμο εντολής.` });
  if (dupGroups().length) alerts.push({ cls: 'warn', ic: '!', txt: `${dupGroups().length} πιθανά διπλά leads — δες το banner στο tab Leads.` });
  const noSheet = S.clinics.filter((c) => !c.sheetId);
  if (noSheet.length && S.clinics.length) alerts.push({ cls: 'warn', ic: '!', txt: `${noSheet.length === 1 ? 'Η κλινική ' + noSheet[0].name + ' δεν έχει' : noSheet.length + ' κλινικές δεν έχουν'} συνδεδεμένο Google Sheet leads.` });
  if (!S.clinics.length) alerts.push({ cls: 'ok', ic: '→', txt: 'Ξεκίνα από το tab «Κλινικές»: πρόσθεσε τον πρώτο σου πελάτη και σύνδεσε το sheet των leads όταν ετοιμαστεί.' });
  if (!alerts.length) alerts.push({ cls: 'ok', ic: '✓', txt: 'Όλα καλά — κανένα εκκρεμές follow-up και καμία καμπάνια σε κόκκινο.' });
  $('ovAlerts').innerHTML = alerts.map((a) => `<div class="alertrow ${a.cls}"><span class="ic">${a.ic}</span><span>${esc(a.txt)}</span></div>`).join('');
}
const GR_DOW = ['Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ', 'Κυρ'];
function renderSources() {
  const ls = S.leads.filter((l) => l.createdTime);
  const won = (l) => l.status === 'won';
  // πλατφόρμες
  const plats = [['fb', 'Facebook'], ['ig', 'Instagram'], ['manual', 'Χειροκίνητα']];
  const other = ls.filter((l) => !plats.some(([k]) => l.platform === k));
  $('platformTiles').innerHTML = !ls.length || other.length === ls.length ? '' : plats.map(([k, name]) => {
    const g = ls.filter((l) => l.platform === k);
    if (!g.length) return '';
    const w = g.filter(won).length;
    return `<div class="tile"><div class="lb">${name}</div><div class="v">${g.length}</div><div class="d">${w} έγιναν πελάτες</div></div>`;
  }).join('') + (other.length ? `<div class="tile"><div class="lb">Άλλο</div><div class="v">${other.length}</div><div class="d">${other.filter(won).length} έγιναν πελάτες</div></div>` : '');
  // ημέρα εβδομάδας
  const dow = (l) => { const d = new Date(l.createdTime); return isNaN(d) ? null : (d.getDay() + 6) % 7; };
  const wdL = [0, 0, 0, 0, 0, 0, 0], wdW = [0, 0, 0, 0, 0, 0, 0];
  ls.forEach((l) => { const i = dow(l); if (i === null) return; wdL[i]++; if (won(l)) wdW[i]++; });
  $('chartWeekday').innerHTML = groupedBars([0, 1, 2, 3, 4, 5, 6],
    [{ name: 'Leads', vals: wdL, color: 'var(--c2)' }, { name: 'Πωλήσεις', vals: wdW, color: 'var(--c3)' }],
    (v) => num(v), (i) => GR_DOW[i]);
  // ώρες (3ωρα)
  const hL = [0, 0, 0, 0, 0, 0, 0, 0], hW = [0, 0, 0, 0, 0, 0, 0, 0];
  ls.forEach((l) => { const d = new Date(l.createdTime); if (isNaN(d)) return; const b = Math.floor(d.getHours() / 3); hL[b]++; if (won(l)) hW[b]++; });
  const HB = ['00', '03', '06', '09', '12', '15', '18', '21'];
  $('chartHours').innerHTML = groupedBars([0, 1, 2, 3, 4, 5, 6, 7],
    [{ name: 'Leads', vals: hL, color: 'var(--c2)' }, { name: 'Πωλήσεις', vals: hW, color: 'var(--c3)' }],
    (v) => num(v), (i) => HB[i] + '-' + (HB[(i + 1) % 8] === '00' ? '24' : HB[(i + 1) % 8]));
}
function renderFeed() {
  const rows = S.act.slice(0, 15);
  $('ovFeed').innerHTML = rows.length ? rows.map((a) => {
    const l = leadById(a.leadId);
    const d = new Date(a.at);
    return `<div class="feedrow"><span class="at">${d.toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })}</span><span>${a.by ? '<b>' + esc(a.by.split('@')[0]) + '</b> · ' : ''}${l ? esc(l.name) + ': ' : ''}${esc(a.body)}</span></div>`;
  }).join('') : '<div class="empty" style="padding:20px">Καμία καταγεγραμμένη ενέργεια ακόμα.</div>';
}
function speedToLead(clinicId) {
  const cut = Date.now() - 30 * 86400000;
  const firstAct = {};
  for (const a of S.act) {
    if (['import', 'create'].includes(a.type)) continue;
    const t = new Date(a.at).getTime();
    if (!firstAct[a.leadId] || t < firstAct[a.leadId]) firstAct[a.leadId] = t;
  }
  const diffs = [];
  for (const l of S.leads) {
    if (clinicId && l.clinicId !== clinicId) continue;
    const born = new Date(l.importedAt || l.createdTime || 0).getTime();
    if (!born || born < cut) continue;
    const f = firstAct[l.id];
    if (f && f > born) diffs.push((f - born) / 60000);
  }
  if (!diffs.length) return null;
  const s = diffs.sort((a, b) => a - b), m = Math.floor(s.length / 2);
  const avg = s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; // συνήθης τιμή (διάμεσος)
  return { avg, n: diffs.length, fast: diffs.filter((x) => x <= 30).length };
}
const fmtMins = (m) => m >= 60 ? Math.floor(m / 60) + 'ω ' + Math.round(m % 60) + '′' : Math.round(m) + '′';
function renderTeam() {
  const sp = speedToLead(null);
  const spHtml = sp
    ? `<div class="alertrow ${sp.avg <= 30 ? 'ok' : sp.avg <= 240 ? 'warn' : 'crit'}"><span class="ic">⚡</span><span>Συνήθως περνάνε <b>${fmtMins(sp.avg)}</b> από τη φόρμα μέχρι την 1η κίνηση μας · ${sp.fast} από τα ${sp.n} leads (30 ημέρες) τα πιάσαμε μέσα σε 30′. ${sp.avg <= 30 ? 'Πολύ καλά.' : 'Στόχος: κάτω από 30′.'}</span></div>`
    : '';
  if (spHtml) { /* μπαίνει πάνω από τον πίνακα ομάδας */ }
  const cut = Date.now() - 7 * 24 * 3600 * 1000;
  const acts = S.act.filter((a) => new Date(a.at).getTime() > cut);
  const by = {};
  acts.filter((a) => a.by !== 'sheet').forEach((a) => { const k = a.by || '—'; by[k] = by[k] || { total: 0, status: 0, note: 0, next: 0 }; by[k].total++; if (by[k][a.type] !== undefined) by[k][a.type]++; });
  const keys = Object.keys(by).sort((a, b) => by[b].total - by[a].total);
  $('teamTable').innerHTML = spHtml + (keys.length
    ? '<table><thead><tr><th>Μέλος</th><th class="num">Κινήσεις συνολικά</th><th class="num">Άλλαξε στάδιο</th><th class="num">Έγραψε σχόλιο</th><th class="num">Όρισε επόμενη ενέργεια</th></tr></thead><tbody>'
      + keys.map((k) => `<tr><td><b>${esc(k === '—' ? 'Χωρίς όνομα' : k.split('@')[0])}</b></td><td class="num">${by[k].total}</td><td class="num">${by[k].status}</td><td class="num">${by[k].note}</td><td class="num">${by[k].next}</td></tr>`).join('')
      + '</tbody></table>'
    : '<div class="empty" style="padding:20px">Καμία δραστηριότητα τις τελευταίες 7 ημέρες.</div>');
}
function renderContractsPanel() {
  const soon = S.clinics.map((c) => [c, contractDays(c)]).filter(([, d]) => d !== null && d <= 45).sort((a, b) => a[1] - b[1]);
  $('ovContracts').innerHTML = soon.length
    ? '<div class="card">' + soon.map(([c, d]) => `<div class="alertrow ${d < 15 ? 'crit' : 'warn'}"><span class="ic">${d < 0 ? '▼' : '!'}</span><span>Συμβόλαιο «${esc(c.name)}» ${d < 0 ? 'έληξε πριν ' + Math.abs(d) + ' μέρες' : 'λήγει σε ' + d + ' μέρες'} — ανανέωση από την καρτέλα της κλινικής.</span></div>`).join('') + '</div>'
    : '';
}

/* grouped bar chart — μία κλίμακα, τιμές σε αναλογία, hover tooltips */
function groupedBars(months, series, fmt, lbl = mLabel) {
  const W = 560, H = 210, padL = 44, padR = 10, padT = 12, padB = 26;
  const iw = W - padL - padR, ih = H - padT - padB;
  const max = Math.max(1, ...series.flatMap((s) => s.vals));
  const nice = niceMax(max);
  const y = (v) => padT + ih - (v / nice) * ih;
  const groups = months.length, gw = iw / groups;
  const bw = Math.min(26, (gw - 12) / series.length);
  let bars = '', labels = '', grid = '';
  for (let g = 0; g <= 4; g++) {
    const v = nice * g / 4; const yy = y(v);
    grid += `<line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="var(--hair2)" stroke-width="1"/>`
      + `<text x="${padL - 6}" y="${yy + 4}" text-anchor="end">${shortNum(v)}</text>`;
  }
  months.forEach((m, i) => {
    const cx = padL + gw * i + gw / 2;
    labels += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${esc(lbl(m))}</text>`;
    series.forEach((s, j) => {
      const v = s.vals[i]; const x = cx - (series.length * bw + 2 * (series.length - 1)) / 2 + j * (bw + 2);
      const hh = Math.max(v > 0 ? 2 : 0, (v / nice) * ih);
      bars += `<rect class="bar" x="${x}" y="${y(v)}" width="${bw}" height="${hh}" rx="3" fill="${s.color}" data-tip="${esc(lbl(m) + ' · ' + s.name + '\n' + fmt(v))}"/>`;
    });
  });
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="${esc(series.map((s) => s.name).join(', '))} ανά μήνα">${grid}${bars}${labels}</svg>`;
}
function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); const d = v / p; const n = d <= 1 ? 1 : d <= 2 ? 2 : d <= 4 ? 4 : d <= 5 ? 5 : d <= 8 ? 8 : 10; return n * p; }
function shortNum(v) { if (v >= 1000) return (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k'; return String(Math.round(v)); }
const tip = $('tooltip');
document.body.addEventListener('mousemove', (e) => {
  const b = e.target.closest && e.target.closest('.bar');
  if (b) { tip.textContent = b.dataset.tip; tip.style.display = 'block'; tip.style.left = Math.min(e.clientX + 12, innerWidth - 160) + 'px'; tip.style.top = (e.clientY - 40) + 'px'; }
  else tip.style.display = 'none';
});

/* ============ render root ============ */
/* ============ ΣΤΑΤΙΣΤΙΚΑ ΚΛΗΣΕΩΝ (call_log) ============
   Κάθε κλήση/μήνυμα/απάντηση γράφεται στο call_log από τη μπάρα follow-up (logCall). Εδώ: ταχύτητα, απάντηση ανά
   προσπάθεια/ώρα/κανάλι, funnel, καμπάνιες, λόγοι απώλειας, ξεχασμένα. Τα στοιχεία κλήσεων μετρούν από 16/10/2026. */
async function logCall(l, rec) {
  try { const row = await data.create('call_log', { leadId: l.id, clinicId: l.clinicId || null, by: userEmail(), at: new Date().toISOString(), ...rec }); if (row) S.calls.unshift(row); }
  catch (err) { console.warn('call_log', err); }
}
/* Η καταγραφή μετρά από το πρώτο lead που ήρθε μετά από αυτή τη στιγμή (απόφαση χρήστη 16/10/2026 00:36). */
const CALLSTATS_FROM = Date.parse('2026-10-15T21:36:00Z');
const csPct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—');
const csMins = (m) => (m == null ? '—' : m < 60 ? Math.round(m) + '′' : m < 1440 ? (m / 60).toFixed(1).replace('.0', '') + ' ώρ.' : (m / 1440).toFixed(1).replace('.0', '') + ' μέρ.');
const csMedian = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const csTable = (head, rows, empty = 'Δεν υπάρχουν ακόμη δεδομένα.') => (rows.length
  ? `<table><thead><tr>${head.map((h, i) => `<th${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  : `<div class="empty" style="padding:14px">${empty}</div>`);
/* astra leads: ιστοσελίδα κάτω από το όνομα. Επαληθευμένο link (website) αν υπάρχει· αλλιώς αναζήτηση με ό,τι έγραψε ο πελάτης. */
function cgSiteHTML(l) {
  if (l.website && /^https?:\/\//i.test(l.website)) return `<div class="cgsite"><a href="${esc(l.website)}" target="_blank" rel="noopener">${esc(l.website.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))} ↗</a></div>`;
  const w = ((String(l.clientNotes || '').match(/(?:Ιστοσελίδα|Σημείωση|έγραψε): ([^·]+)/) || [])[1] || '').trim();
  if (!w || w === '—') return '';
  return `<div class="cgsite"><a href="https://www.google.com/search?q=${encodeURIComponent(w)}" target="_blank" rel="noopener" title="Δεν βρέθηκε επαληθευμένη ιστοσελίδα — άνοιγμα αναζήτησης">🔎 ${esc(w)}</a></div>`;
}
function renderCallStats() {
  const selC = $('csClinic'); const cur = selC.value;
  selC.innerHTML = '<option value="">Όλες οι κλινικές</option>' + S.clinics.filter(teamClinic).map((c) => `<option value="${c.id}"${c.id === cur ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
  const cid = selC.value; const days = +$('csPeriod').value || 30; const from = Math.max(CALLSTATS_FROM, Date.now() - days * 864e5);
  const t0 = (l) => new Date(l.createdTime).getTime();
  const leads = workLeads().filter((l) => (!cid || l.clinicId === cid) && t0(l) >= from);
  const ids = new Set(leads.map((l) => l.id));
  const logs = S.calls.filter((x) => ids.has(x.leadId)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const by = {}; logs.forEach((x) => { (by[x.leadId] = by[x.leadId] || []).push(x); });
  const ms = (x) => new Date(x.at).getTime();
  const actsOf = (id) => S.act.filter((a) => a.leadId === id);
  const info = leads.map((l) => {
    const lg = by[l.id] || []; const calls = lg.filter((x) => x.kind === 'call');
    const first = calls[0]; const dialed = lg.find((x) => x.kind === 'call' || x.kind === 'dial'); const msg1 = lg.find((x) => x.kind === 'msg' && +x.attempt === 1); const msg2 = lg.find((x) => x.kind === 'msg' && +x.attempt === 2);
    const touch = lg.find((x) => ['call', 'dial', 'msg'].includes(x.kind));
    const ans = calls.find((x) => x.outcome === 'answered'); const reply = lg.find((x) => x.kind === 'reply');
    const contacted = !!(ans || reply) || ['epik', 'think', 'rv', 'noshow', 'cancel', 'show', 'won'].includes(l.status);
    const thought = l.status === 'think' || actsOf(l.id).some((a) => /Στάδιο → Θα το σκεφτεί/.test(a.body || ''));
    const rvAct = actsOf(l.id).filter((a) => /Στάδιο → Ραντεβού/.test(a.body || '')).sort((a, b) => String(a.at).localeCompare(String(b.at)))[0];
    const booked = ['rv', 'noshow', 'cancel', 'show', 'won'].includes(l.status) || !!l.attendedAt || !!rvAct;
    const showed = ['show', 'won'].includes(l.status) || !!l.attendedAt;
    const noshow = actsOf(l.id).some((a) => /δεν έγινε|Δεν ήρθε/i.test(a.body || ''));
    return { l, lg, calls, first, msg1, msg2, touch, ans, reply, contacted, booked, showed, noshow, rvAct, thought,
      firstMin: dialed ? (ms(dialed) - t0(l)) / 60000 : null, touchMin: touch ? (ms(touch) - t0(l)) / 60000 : null,
      triesToContact: ans ? calls.indexOf(ans) + 1 : null };
  });
  const withCall = info.filter((x) => x.first);
  const fm = info.map((x) => x.firstMin).filter((m) => m != null); // από το πάτημα στο τηλέφωνο (ή το αποτέλεσμα, αν δεν πατήθηκε)
  /* 1. ταχύτητα 1ης κλήσης */
  const SPEED = [['< 5′', 0, 5], ['5–10′', 5, 10], ['10–30′', 10, 30], ['30′–2 ώρες', 30, 120], ['> 2 ώρες', 120, 1e9]];
  const inB = (m, b) => m >= b[1] && m < b[2];
  /* 2. απάντηση ανά ταχύτητα */
  const speedRows = SPEED.map((b) => { const g = withCall.filter((x) => inB(x.firstMin, b)); return [b[0], g.length, csPct(g.filter((x) => x.first.outcome === 'answered').length, g.length), csPct(g.filter((x) => x.contacted).length, g.length), csPct(g.filter((x) => x.booked).length, g.length)]; }).filter((r) => r[1]);
  /* 3. μήνυμα → κλήση */
  const LAG = [['< 2′', 0, 2], ['2–5′', 2, 5], ['5–15′', 5, 15], ['> 15′', 15, 1e9]];
  const lagged = withCall.filter((x) => x.msg1 && ms(x.first) >= ms(x.msg1)).map((x) => ({ ...x, lag: (ms(x.first) - ms(x.msg1)) / 60000 }));
  const lagRows = LAG.map((b) => { const g = lagged.filter((x) => inB(x.lag, b)); return [b[0], g.length, csPct(g.filter((x) => x.first.outcome === 'answered').length, g.length), csPct(g.filter((x) => x.contacted).length, g.length)]; }).filter((r) => r[1]);
  const noMsg = withCall.filter((x) => !x.msg1 || ms(x.first) < ms(x.msg1));
  if (noMsg.length) lagRows.push(['Κλήση χωρίς μήνυμα πριν', noMsg.length, csPct(noMsg.filter((x) => x.first.outcome === 'answered').length, noMsg.length), csPct(noMsg.filter((x) => x.contacted).length, noMsg.length)]);
  /* 4. ανά προσπάθεια */
  const callsAll = logs.filter((x) => x.kind === 'call');
  const OUT = { answered: 'Απάντησε', no_answer: 'Δεν σήκωσε', closed: 'Κλειστό', wrong: 'Λάθος νούμερο' };
  const attRows = [1, 2, 3, 4, 5].map((n) => { const g = callsAll.filter((x) => Math.min(5, +x.attempt || 1) === n); return [`☎ ${n}η κλήση${n === 5 ? ' (και μετά)' : ''}`, g.length, csPct(g.filter((x) => x.outcome === 'answered').length, g.length), csPct(g.filter((x) => x.outcome === 'no_answer').length, g.length), csPct(g.filter((x) => x.outcome === 'closed').length, g.length), csPct(g.filter((x) => x.outcome === 'wrong').length, g.length)]; }).filter((r) => r[1]);
  /* 6. απαντήσεις σε μηνύματα */
  const m1 = info.filter((x) => x.msg1), m2 = info.filter((x) => x.msg2);
  const msgRows = [
    ['✉ 1 (γνωριμίας)', m1.length, csPct(m1.filter((x) => x.lg.some((y) => y.kind === 'reply' && +y.attempt === 1)).length, m1.length)],
    ['✉ 2 (τελικό, μετά τις 3 κλήσεις)', m2.length, csPct(m2.filter((x) => x.lg.some((y) => y.kind === 'reply' && ms(y) >= ms(x.msg2))).length, m2.length)],
  ].filter((r) => r[1]);
  /* 7. ώρα × ημέρα */
  const BLOCKS = [['09–12', 9, 12], ['12–15', 12, 15], ['15–18', 15, 18], ['18–21', 18, 21], ['άλλη ώρα', -1, -1]];
  const DAYS = ['Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ', 'Κυρ'];
  const blk = (d) => { const h = d.getHours(); const b = BLOCKS.findIndex((x) => h >= x[1] && h < x[2]); return b < 0 ? 4 : b; };
  const grid = DAYS.map(() => BLOCKS.map(() => [0, 0]));
  callsAll.forEach((x) => { const d = new Date(x.at); const g = grid[(d.getDay() + 6) % 7][blk(d)]; g[1]++; if (x.outcome === 'answered') g[0]++; });
  const heat = callsAll.length ? `<table><thead><tr><th></th>${BLOCKS.map((b) => `<th class="num">${b[0]}</th>`).join('')}<th class="num">Σύνολο</th></tr></thead><tbody>${DAYS.map((d, i) => {
    const row = grid[i]; const tot = row.reduce((s, c) => [s[0] + c[0], s[1] + c[1]], [0, 0]);
    return `<tr><td>${d}</td>${row.map((c) => `<td class="num"${c[1] ? ` style="background:color-mix(in srgb, var(--bronze, #9C6B3F) ${Math.round((c[0] / c[1]) * 45)}%, transparent)"` : ''}>${c[1] ? `${csPct(c[0], c[1])} <span class="tmeta">(${c[1]})</span>` : '·'}</td>`).join('')}<td class="num"><b>${csPct(tot[0], tot[1])}</b> <span class="tmeta">(${tot[1]})</span></td></tr>`;
  }).join('')}</tbody></table>` : '<div class="empty" style="padding:14px">Δεν υπάρχουν ακόμη κλήσεις.</div>';
  /* 8. κανάλι ✉1 */
  const CH = { sms: 'SMS', viber: 'Viber', whatsapp: 'WhatsApp (παλιό)', gmail: 'Gmail', copy: 'Αντιγραφή (άλλο app)' };
  const chRows = Object.keys(CH).map((k) => { const g = m1.filter((x) => (x.msg1.channel || '') === k); return [CH[k], g.length, csPct(g.filter((x) => x.lg.some((y) => y.kind === 'reply' && +y.attempt === 1)).length, g.length), csPct(g.filter((x) => x.first && x.first.outcome === 'answered').length, g.filter((x) => x.first).length), csPct(g.filter((x) => x.contacted).length, g.length)]; }).filter((r) => r[1]);
  /* 10. lead → ραντεβού, show rate */
  const toRv = info.filter((x) => x.rvAct).map((x) => (new Date(x.rvAct.at).getTime() - t0(x.l)) / 60000);
  const conf = info.filter((x) => x.booked && x.l.confirmedAt), unconf = info.filter((x) => x.booked && !x.l.confirmedAt);
  const showOf = (xs) => { const done = xs.filter((x) => x.showed || x.noshow); return `${csPct(done.filter((x) => x.showed).length, done.length)} <span class="tmeta">(${done.length})</span>`; };
  const rvRows = [['Συνήθης χρόνος από τη φόρμα μέχρι το ραντεβού', csMins(csMedian(toRv)), `${toRv.length} ραντεβού`], ['Ήρθαν · όσοι επιβεβαιώθηκαν τηλεφωνικά', showOf(conf), ''], ['Ήρθαν · χωρίς επιβεβαίωση', showOf(unconf), '']];
  /* 11. καμπάνια / διαφήμιση / πακέτο */
  const groupRows = (keyFn, limit = 15) => { const g = {}; info.forEach((x) => { const k = keyFn(x.l) || '—'; (g[k] = g[k] || []).push(x); });
    return Object.entries(g).sort((a, b) => b[1].length - a[1].length).slice(0, limit).map(([k, xs]) => [esc(k), xs.length, csPct(xs.filter((x) => x.contacted).length, xs.length), csPct(xs.filter((x) => x.booked).length, xs.length), csPct(xs.filter((x) => x.showed).length, xs.length), csPct(xs.filter((x) => x.l.status === 'won').length, xs.length)]); };
  const pkg = (l) => { const o = leadFeeOpt(l); return o ? o.label : leadOffer(l); };
  /* 12. λόγοι απώλειας */
  const lost = info.filter((x) => x.l.status === 'lost'); const lr = {}; lost.forEach((x) => { const k = x.l.lostReason || 'Χωρίς λόγο'; lr[k] = (lr[k] || 0) + 1; });
  const lostRows = Object.entries(lr).sort((a, b) => b[1] - a[1]).map(([k, n]) => [esc(k), n, csPct(n, lost.length)]);
  /* 12β. «θα το σκεφτεί»: πόσοι το είπαν και τι απέγιναν */
  const th = info.filter((x) => x.thought);
  const thRows = th.length ? [['Το είπαν', th.length, csPct(th.length, info.filter((x) => x.contacted).length) + ' <span class="tmeta">όσων μιλήσαμε</span>'],
    ['→ Έκλεισαν ραντεβού', th.filter((x) => x.booked).length, csPct(th.filter((x) => x.booked).length, th.length)],
    ['→ Ήρθαν', th.filter((x) => x.showed).length, csPct(th.filter((x) => x.showed).length, th.length)],
    ['→ Χάθηκαν', th.filter((x) => x.l.status === 'lost').length, csPct(th.filter((x) => x.l.status === 'lost').length, th.length)],
    ['Ακόμη το σκέφτονται', th.filter((x) => x.l.status === 'think').length, ''],
    ['Πήραν το μήνυμα ✉3', th.filter((x) => x.lg.some((y) => y.kind === 'msg' && +y.attempt === 3)).length, csPct(th.filter((x) => x.lg.some((y) => y.kind === 'msg' && +y.attempt === 3)).length, th.length)]] : [];
  /* 13. ξεχασμένα ανά ημέρα (leads 09:00–21:00 χωρίς επαφή σε 1 ώρα) */
  const dayRows = []; for (let i = 0; i < Math.min(days, 14); i++) {
    const d = addDays(-i); const g = info.filter((x) => isoDate(new Date(t0(x.l))) === d && new Date(t0(x.l)).getHours() >= 9 && new Date(t0(x.l)).getHours() < 21);
    if (!g.length) continue;
    const late = g.filter((x) => x.touchMin == null ? Date.now() - t0(x.l) > 36e5 : x.touchMin > 60);
    dayRows.push([new Date(d).toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' }), g.length, `${late.length} <span class="tmeta">${csPct(late.length, g.length)}</span>`, csMins(csMedian(g.map((x) => x.touchMin).filter((m) => m != null)))]);
  }
  const card = (title, sub, html) => `<h3 class="sectionhead">${title}${sub ? ` <span class="chip plain">${sub}</span>` : ''}</h3><div class="card tablewrap" style="margin-bottom:18px">${html}</div>`;
  /* Απλή εικόνα: η πορεία των leads σε 5 βήματα + «τι μάθαμε» σε προτάσεις */
  const cnt = (xs) => ({ n: xs.length, talk: xs.filter((x) => x.contacted).length, book: xs.filter((x) => x.booked).length, show: xs.filter((x) => x.showed).length, won: xs.filter((x) => x.l.status === 'won').length });
  const T = cnt(info);
  const in10 = (a, b) => { if (!b || !a) return '0'; const v = Math.round((10 * a) / b); return v ? String(v) : 'λιγότερο από 1'; };
  /* «Τι μάθαμε»: μόνο ό,τι έχει αρκετά δεδομένα για να βγάλουμε συμπέρασμα */
  const tips = [];
  const fmed = csMedian(fm);
  if (fmed != null) tips.push(['⏱', `Συνήθως καλούμε <b>${csMins(fmed)}</b> μετά τη φόρμα. Μέσα σε 10′ καλέσαμε ${fm.filter((m) => m < 10).length} από τα ${fm.length} leads.`]);
  const fast = withCall.filter((x) => x.firstMin < 30), slow = withCall.filter((x) => x.firstMin >= 120);
  if (fast.length >= 5 && slow.length >= 5) tips.push(['📞', `Όταν καλούμε μέσα σε 30′, κλείνουν ραντεβού <b>${in10(fast.filter((x) => x.booked).length, fast.length)} στα 10</b>· όταν αργούμε πάνω από 2 ώρες, <b>${in10(slow.filter((x) => x.booked).length, slow.length)} στα 10</b>.`]);
  const tries = info.map((x) => x.triesToContact).filter(Boolean);
  const c1 = withCall.filter((x) => x.first.outcome === 'answered').length;
  if (withCall.length >= 5) tips.push(['🔁', `Την 1η κλήση τη σηκώνουν μόνο <b>${in10(c1, withCall.length)} στους 10</b> — γι' αυτό αξίζουν οι επόμενες κλήσεις${tries.length ? ` (όσοι σηκώνουν, σηκώνουν συνήθως στην ${Math.round(csMedian(tries))}η)` : ''}.`]);
  const cells = []; grid.forEach((row, i) => row.forEach((c, j) => { if (j < 4 && c[1] >= 5) cells.push({ d: DAYS[i], b: BLOCKS[j][0], r: c[0] / c[1], n: c[1] }); }));
  if (cells.length >= 3) {
    const best = [...cells].sort((a, b) => b.r - a.r)[0], worst = [...cells].sort((a, b) => a.r - b.r)[0];
    tips.push(['🕐', `Πιο εύκολα σηκώνουν: <b>${best.d} ${best.b}</b> (${in10(Math.round(best.r * best.n), best.n)} στις 10 κλήσεις). Πιο δύσκολα: ${worst.d} ${worst.b}.`]);
  }
  const cmp = Object.values(info.reduce((g, x) => { const k = x.l.campaign; if (k) (g[k] = g[k] || { k, xs: [] }).xs.push(x); return g; }, {})).filter((g) => g.xs.length >= 8).map((g) => ({ k: g.k, r: g.xs.filter((x) => x.booked).length / g.xs.length }));
  if (cmp.length >= 2) { cmp.sort((a, b) => b.r - a.r); tips.push(['📣', `Η καμπάνια με τα περισσότερα ραντεβού: <b>${esc(cmp[0].k)}</b> (${in10(Math.round(cmp[0].r * 100), 100)} στα 10 leads). Η πιο αδύναμη: ${esc(cmp[cmp.length - 1].k)}.`]); }
  const noWhy = lost.filter((x) => !x.l.lostReason).length, top = lostRows.find((r) => r[0] !== 'Χωρίς λόγο');
  if (lost.length) tips.push(['✖', `${lost.length} leads χάθηκαν.${top ? ` Συχνότερος λόγος: <b>${top[0]}</b>.` : ''}${noWhy >= 3 ? ` Σε ${noWhy} δεν γράφτηκε λόγος — διαλέγετε λόγο όταν βάζετε «Χαμένο».` : ''}`]);
  const forgotten = workLeads().filter((l) => (!cid || l.clinicId === cid) && l.status === 'neo' && !(+l.followStep) && Date.now() - t0(l) > 36e5 && Date.now() - t0(l) < 7 * 864e5).length;
  tips.push(forgotten ? ['⚠', `<b style="color:var(--crit)">${forgotten} νέα leads περιμένουν πάνω από 1 ώρα χωρίς κλήση</b> — δες Leads → «Νέα».`] : ['✓', 'Κανένα νέο lead δεν περιμένει πάνω από 1 ώρα.']);
  const learned = `<h3 class="sectionhead">Τι μάθαμε</h3><div class="card" style="padding:6px 18px;margin-bottom:18px">${tips.map(([i, t]) => `<div style="display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);font-size:14px"><span style="width:20px;text-align:center">${i}</span><span>${t}</span></div>`).join('')}</div>`;
  const pbar = (a, b) => `<span style="display:inline-flex;align-items:center;gap:8px;justify-content:flex-end"><span style="display:inline-block;width:72px;height:7px;border-radius:4px;background:var(--bg2, rgba(0,0,0,.07));overflow:hidden"><i style="display:block;height:100%;width:${b ? Math.round((100 * a) / b) : 0}%;background:var(--bronze, #9C6B3F);border-radius:4px"></i></span><b style="min-width:38px;display:inline-block;text-align:right">${csPct(a, b)}</b></span>`;
  const simple = (xs) => { const c = cnt(xs); return [c.n, c.talk, c.book, c.show, c.won, pbar(c.book, c.n)]; };
  const SIMPLE_HEAD = ['Leads', 'Μιλήσαμε', 'Ραντεβού', 'Ήρθαν', 'Πελάτες', 'Κλείνουν ραντεβού'];
  /* Κεφαλίδα: η πορεία των leads ως «χωνί» + 5 βασικοί αριθμοί */
  const fstep = (n, label, prev) => `<div style="display:flex;align-items:center;gap:12px;padding:6px 0"><div style="width:150px;flex:none"><div style="font-size:13.5px;font-weight:600">${label}</div>${prev != null ? `<div class="tmeta">${csPct(n, prev)} των προηγούμενων</div>` : '<div class="tmeta">στην περίοδο</div>'}</div><div style="flex:1;min-width:60px;background:var(--bg2, rgba(0,0,0,.05));border-radius:9px;height:28px;overflow:hidden"><div style="width:${T.n ? Math.max(n ? 2 : 0, Math.round((100 * n) / T.n)) : 0}%;height:100%;background:var(--bronze, #9C6B3F);border-radius:9px"></div></div><div style="width:52px;flex:none;text-align:right;font-family:var(--mono);font-size:18px;font-weight:600">${n}</div></div>`;
  const outcomeKnown = info.filter((x) => x.booked && (x.showed || x.noshow));
  const topLost = lostRows.find((r) => r[0] !== 'Χωρίς λόγο');
  const head = `<div class="card" style="padding:14px 18px;margin-bottom:14px">
      ${fstep(T.n, 'Leads μπήκαν', null)}${fstep(T.talk, 'Μιλήσαμε μαζί τους', T.n)}${fstep(T.book, 'Έκλεισαν ραντεβού', T.talk)}${fstep(T.show, 'Ήρθαν στο ραντεβού', T.book)}${fstep(T.won, 'Έγιναν πελάτες', T.show)}
      <div style="margin-top:10px;font-size:14.5px">Με απλά λόγια: <b>από κάθε 10 leads, μιλάμε με τα ${in10(T.talk, T.n)} και κλείνουν ραντεβού τα ${in10(T.book, T.n)}.</b></div></div>
    <div class="tiles" style="margin-bottom:18px">
      <div class="tile"><div class="lb">1η κλήση μετά τη φόρμα</div><div class="v ${fmed != null && fmed <= 30 ? 'pos' : fmed != null && fmed > 240 ? 'neg' : ''}">${csMins(fmed)}</div><div class="d">συνήθης χρόνος · μέσα σε 10′: ${fm.filter((m) => m < 10).length} από ${fm.length}</div></div>
      <div class="tile"><div class="lb">Σηκώνουν την 1η κλήση</div><div class="v">${csPct(c1, withCall.length)}</div><div class="d">${c1} από ${withCall.length} πρώτες κλήσεις</div></div>
      <div class="tile"><div class="lb">Κλείνουν ραντεβού</div><div class="v pos">${csPct(T.book, T.n)}</div><div class="d">${T.book} από ${T.n} leads</div></div>
      <div class="tile"><div class="lb">Έρχονται στο ραντεβού</div><div class="v">${csPct(outcomeKnown.filter((x) => x.showed).length, outcomeKnown.length)}</div><div class="d">από ${outcomeKnown.length} ραντεβού με γνωστό αποτέλεσμα</div></div>
      <div class="tile"><div class="lb">Χαμένα</div><div class="v ${lost.length ? 'neg' : ''}">${lost.length}</div><div class="d">${topLost ? 'συχνότερα: ' + topLost[0] : '—'}</div></div>
    </div>`;
  const lostBars = lostRows.map((r) => [r[0], r[1], pbar(r[1], lost.length)]);
  const two = (a, b) => `<div class="grid2" style="align-items:start">${`<div>${a}</div><div>${b}</div>`}</div>`;
  const TABS_CS = [['src', 'Κλινικές & καμπάνιες'], ['calls', 'Κλήσεις'], ['msgs', 'Μηνύματα'], ['rv', 'Ραντεβού'], ['lost', 'Γιατί χάνονται']];
  const nav = `<div class="clsubs" style="margin-bottom:14px">${TABS_CS.map(([k, lb]) => `<button data-cstab="${k}" class="${csTab === k ? 'on' : ''}">${lb}</button>`).join('')}</div>`;
  const cRows = S.clinics.filter((c) => teamClinic(c) && (!cid || c.id === cid)).map((c) => [esc(c.name), ...simple(info.filter((x) => x.l.clinicId === c.id))]).filter((r) => r[1]);
  if (!cid && cRows.length > 1) cRows.push(['<b>Σύνολο</b>', ...simple(info)]);
  const kRows = Object.entries(info.reduce((g, x) => { const k = x.l.campaign || '—'; (g[k] = g[k] || []).push(x); return g; }, {})).sort((a, b) => b[1].length - a[1].length).slice(0, 10).map(([k, xs]) => [esc(k), ...simple(xs)]);
  const G = {
    src: () => card('Ανά κλινική', '', csTable(['Κλινική', ...SIMPLE_HEAD], cRows))
      + card('Ανά καμπάνια', 'top 10', csTable(['Καμπάνια', ...SIMPLE_HEAD], kRows))
      + card('Ανά διαφήμιση', 'top 15', csTable(['Διαφήμιση', 'Leads', 'Μιλήσαμε', 'Ραντεβού', 'Ήρθαν', 'Πελάτες'], groupRows((l) => l.adName)))
      + (info.some((x) => leadAudience(x.l)) ? card('Ανά κοινό', 'ad set της διαφήμισης', csTable(['Κοινό', 'Leads', 'Μιλήσαμε', 'Ραντεβού', 'Ήρθαν', 'Πελάτες'], groupRows(leadAudience))) : '')
      + two(info.some((x) => leadArea(x.l)) ? card('Ανά σημείο', '«Πού σε βολεύει;» στη φόρμα', csTable(['Σημείο', 'Leads', 'Μιλήσαμε', 'Ραντεβού', 'Ήρθαν', 'Πελάτες'], groupRows(leadArea))) : '',
        card('Ανά πακέτο / προσφορά', '', csTable(['Πακέτο', 'Leads', 'Μιλήσαμε', 'Ραντεβού', 'Ήρθαν', 'Πελάτες'], groupRows(pkg)))),
    calls: () => two(card('Πόσο γρήγορα καλέσαμε → τι έγινε', 'από όσα leads καλέσαμε', csTable(['Καλέσαμε μετά από', 'Leads', 'Σήκωσαν την 1η', 'Μιλήσαμε τελικά', 'Έκλεισαν ραντεβού'], speedRows)),
        card('Τι έγινε σε κάθε κλήση', 'η 3η και η 4η από το 2ο τηλέφωνο', csTable(['Κλήση', 'Κλήσεις', OUT.answered, OUT.no_answer, OUT.closed, OUT.wrong], attRows)))
      + card('Πότε σηκώνουν', 'ποσοστό κλήσεων που απαντήθηκαν · σε παρένθεση πόσες κλήσεις έγιναν · πιο σκούρο = σηκώνουν πιο συχνά', heat)
      + card('Ξεχασμένα ανά ημέρα', 'leads 09:00–21:00 που δεν είχαν καμία επαφή σε 1 ώρα', csTable(['Ημέρα', 'Leads', '>1 ώρα χωρίς επαφή', 'Συνήθης χρόνος 1ης επαφής'], dayRows)),
    msgs: () => two(card('Απαντήσεις σε μηνύματα', '«↩ Απάντησε σε μήνυμα»', csTable(['Μήνυμα', 'Στάλθηκε', 'Απάντησε'], msgRows)),
        card('Πόση ώρα μετά το SMS να καλείς', '', csTable(['Καλέσαμε μετά το SMS', 'Leads', 'Σήκωσαν την 1η', 'Μιλήσαμε τελικά'], lagRows)))
      + card('Από πού στείλαμε το 1ο μήνυμα', '', csTable(['Κανάλι', 'Leads', 'Απάντησε στο μήνυμα', 'Σήκωσε την 1η κλήση', 'Μιλήσαμε τελικά'], chRows)),
    rv: () => two(card('Ραντεβού', '', csTable(['', 'Τιμή', ''], rvRows)),
        card('«Θέλει να το σκεφτεί»', 'τι απέγιναν', csTable(['', 'Leads', '%'], thRows, 'Κανείς δεν το είπε στην περίοδο.'))),
    lost: () => card('Γιατί χάνονται', `${lost.length} χαμένα`, csTable(['Λόγος', 'Leads', 'Μερίδιο'], lostBars, 'Κανένα χαμένο lead στην περίοδο.')),
  };
  $('callStats').innerHTML = head + learned + nav + (G[csTab] || G.src)();
}
let csTab = 'src';
$('callStats').addEventListener('click', (e) => { const b = e.target.closest('[data-cstab]'); if (!b) return; csTab = b.dataset.cstab; renderCallStats(); });
$('csClinic').addEventListener('change', renderCallStats);
$('csPeriod').addEventListener('change', renderCallStats);

/* ============ clinicgrowth ============ */
/* Ξεχωριστή δραστηριότητα (ιστοσελίδες για γιατρούς): δικά της leads (cg_leads, από τη φόρμα της landing clinicgrowth.gr/system/
   μέσω του function cg-lead ή με το χέρι) και δικά της οικονομικά (cg_finance). Τίποτα από εδώ δεν μπαίνει στα KPI,
   τις εκκαθαρίσεις ή τα Οικονομικά των κλινικών.
   Έσοδα = καθαρή αξία των leads που έγιναν «Πελάτης» (τον μήνα που έκλεισαν) + χειροκίνητες εγγραφές εσόδων. */
const CG_ST = [['neo', 'Νέο', 'neo'], ['noans', 'Δεν σήκωσε', 'noans'], ['talk', 'Μιλήσαμε', 'epik'], ['call', 'Κλήση παρουσίασης', 'rv'], ['meet', 'Ραντεβού από κοντά', 'meet'], ['offer', 'Προσφορά', 'think'], ['onb1', 'Onboarding', 'show'], ['won', 'Πελάτης', 'won'], ['lost', 'Χαμένο', 'lost']];
/* Onboarding σε δύο στάδια (οδηγία 7/12/2026): «Onboarding 1» = call με Πέτρο + Απόστολο για το offer, ΧΩΡΙΣ email· «Onboarding 2» = τα διαδικαστικά
   με τον Απόστολο, εκεί φεύγει το email έναρξης. Και τα δύο μετράνε ως κλεισμένη πώληση. Οι ώρες γράφονται στο ημερολόγιο της ομάδας (όχι Calendly, όχι Meet). */
const cgIsOnb = (l) => l.status === 'onb1'; // 9/12/2026: ένα στάδιο «Onboarding» ξανά (key onb1· τα onb2 πέρασαν στο onb1 — migration 0088)
const cgIsWon = (l) => l.status === 'won' || cgIsOnb(l);
/* Από το lead στην καρτέλα κλινικής (οδηγία 6/12/2026): μόλις κλείσει, ένα κουμπί ανοίγει τη φόρμα «Νέα κλινική» προσυμπληρωμένη (όνομα, email,
   τηλέφωνο, Πακέτο, 3.000 €). Αν υπάρχει ήδη κλινική με το ίδιο όνομα ή email, δείχνει ότι υπάρχει. Το «Email portal» μένει κενό: οι κωδικοί στέλνονται ζωντανά στο onboarding call. */
const cgClinicOf = (l) => { const n = normTxt(l.name || ''), em = String(l.email || '').trim().toLowerCase(); return S.clinics.find((c) => (n && normTxt(c.name || '') === n) || (em && String(c.email || '').trim().toLowerCase() === em)); };
const cgClinicBtn = (l) => (cgClinicOf(l) ? `<div class="tmeta" style="margin-top:4px">Καρτέλα κλινικής ✓</div>` : `<div style="margin-top:5px"><button class="btn small" data-cgclinic title="Ανοίγει τη φόρμα νέας κλινικής με τα στοιχεία αυτού του lead">＋ Καρτέλα κλινικής</button></div>`);
const CG_CATS = { expense: ['Διαφήμιση Meta', 'Εργαλεία / hosting', 'Εξωτερικοί συνεργάτες', 'Άλλο'], income: ['Συντήρηση / hosting', 'Πώληση εκτός lead', 'Άλλο'] };
const cgMonthOfLead = (l) => monthKey(l.createdAt);
const cgWonMonth = (l) => monthKey(l.closedAt || l.updatedAt || l.createdAt);
const cgReached = (l, sts) => sts.includes(l.status);
/* Διαφημιστική δαπάνη: έρχεται μόνη της από την καμπάνια Meta της clinicgrowth («WEBSITE 5.0», act_1425318201834932) —
   μία εγγραφή εξόδου ανά ημέρα (id cgmeta-ΗΜΕΡΑ), που ενημερώνεται όσο αλλάζει το ποσό. Ένα ερώτημα το πολύ κάθε 30′. */
const CG_CAMPAIGN = { id: '120246725678720705', name: 'ASTRA MC 1' }; // έως 3/12/2026 η καρτέλα ήταν «clinicgrowth» με την καμπάνια «WEBSITE 5.0» (εγγραφές cgmeta-*)· οι νέες εγγραφές δαπάνης είναι almeta-*
const CG_SPEND_FROM = '2026-12-04'; // η δαπάνη μετρά από την ημέρα που ξανάνοιξε η καμπάνια· τα παλιά (Οκτ 2026) δεν μας ενδιαφέρουν
let cgMetaBusy = false, cgMetaErr = '', cgMetaTried = 0;
const cgMetaLast = () => { try { return +localStorage.getItem('cg-meta-sync') || 0; } catch { return 0; } };
async function cgMetaSync(force) {
  const tok = SET().metaToken; if (!tok || cgMetaBusy || CONFIG.backend !== 'supabase') return;
  if (!force && Date.now() - Math.max(cgMetaLast(), cgMetaTried) < 30 * 60000) return;
  cgMetaBusy = true; cgMetaErr = ''; cgMetaTried = Date.now();   // και σε σφάλμα: όχι νέα προσπάθεια σε κάθε render
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${CG_CAMPAIGN.id}/insights?fields=spend&time_increment=1&time_range=${encodeURIComponent(JSON.stringify({ since: CG_SPEND_FROM, until: todayISO() }))}&limit=500&access_token=${encodeURIComponent(tok)}`);
    const j = await r.json(); if (j.error) throw new Error(j.error.message || 'σφάλμα Meta');
    for (const d of j.data || []) {
      const amount = +(+d.spend || 0).toFixed(2); const id = 'almeta-' + d.date_start; const ex = S.cgFin.find((x) => x.id === id);
      if (ex) { if (+ex.amount !== amount) { ex.amount = amount; await data.update('cg_finance', id, { amount }); } }
      else if (amount > 0) S.cgFin.unshift(await data.create('cg_finance', { date: d.date_start, kind: 'expense', category: 'Διαφήμιση Meta', description: CG_CAMPAIGN.name + ' · αυτόματα από Meta', amount }, id));
    }
    try { localStorage.setItem('cg-meta-sync', String(Date.now())); } catch { /* storage blocked */ }
  } catch (e) { cgMetaErr = e.message; }
  cgMetaBusy = false;
  if (activeTab === 'clinicgrowth') safeRender();
}
function updateCGBadge() {
  const el = $('cgCount'); if (!el) return;
  const n = S.cgLeads.filter((l) => l.status === 'neo').length;
  el.textContent = n; el.style.display = n ? '' : 'none';
}
function cgStats(inMonth) {
  const leads = S.cgLeads.filter((l) => inMonth(cgMonthOfLead(l)));
  const won = S.cgLeads.filter((l) => cgIsWon(l) && inMonth(cgWonMonth(l)));
  const fin = S.cgFin.filter((f) => inMonth(monthKey(f.date)));
  const sales = won.reduce((s, l) => s + (+l.amount || 0), 0);
  const otherInc = fin.filter((f) => f.kind === 'income').reduce((s, f) => s + (+f.amount || 0), 0);
  const exp = fin.filter((f) => f.kind === 'expense').reduce((s, f) => s + (+f.amount || 0), 0);
  const ads = fin.filter((f) => f.kind === 'expense' && f.category === 'Διαφήμιση Meta').reduce((s, f) => s + (+f.amount || 0), 0);
  const r2 = (n) => +n.toFixed(2);
  return { leads, won, fin, sales: r2(sales), income: r2(sales + otherInc), exp: r2(exp), ads: r2(ads), profit: r2(sales + otherInc - exp) };
}
/* ---- Κλήσεις σήμερα & αύριο → 🎙 voice note + 💬 μήνυμα με link (οδηγία 14/12/2026, για το show rate) ----
   Όλες οι κρατήσεις Calendly για σήμερα και αύριο. Για κάθε μία: 1) προσωπικό voice note στο WhatsApp/Viber (σενάριο εδώ,
   εγκρ. Cam's AI) και 2) μήνυμα με το link της κλήσης και την ώρα. Οι αυριανές το παίρνουν την προηγούμενη μέρα και ξανά
   το πρωί της κλήσης (μήνυμα «σήμερα»).
   Το link Google Meet το βάζει το Calendly στο γεγονός του ημερολογίου· το βρίσκουμε εκεί (ημερολόγιο ομάδας και κύριο ημερολόγιο
   του συνδεδεμένου λογαριασμού) με το email του lead ή, αλλιώς, με την ώρα. Αν το lead έχει ήδη meetingLink, μετράει πρώτο.
   Το «στάλθηκε» κρατιέται σε αυτή τη συσκευή· το μήνυμα γράφει και cg_leads.precall_sent_at. */
const cgGreet = () => (new Date().getHours() < 12 ? 'Καλημέρα' : 'Καλησπέρα');
/* «Κυρία Στέλλα» / «Κύριε Γιώργο»: από το πρώτο όνομα, κλητική για τα αρσενικά (-ος → -ο, -ας → -α, -ης → -η). Ελέγχεται πριν σταλεί. */
function cgSal(name) {
  let f = String(name || '').trim().split(/\s+/)[0] || '';
  if (!f) return '';
  f = f.charAt(0).toUpperCase() + f.slice(1).toLowerCase();
  const male = /(ς|s|μ|m|k|κ)$/i.test(f);
  if (!male) return 'Κυρία ' + f;
  return 'Κύριε ' + f.replace(/ος$/, 'ο').replace(/ός$/, 'ό').replace(/ας$/, 'α').replace(/άς$/, 'ά').replace(/ης$/, 'η').replace(/ής$/, 'ή').replace(/os$/i, 'o').replace(/as$/i, 'a').replace(/is$/i, 'i');
}
const cgDayWord = (day) => (day === todayISO() ? 'σήμερα' : 'αύριο');
const cgWaText = (r) => `${cgGreet()} σας ${cgSal(r.name)}, ο Πέτρος από την astra είμαι.\n${r.link || '[LINK]'}\nΤα λέμε ${cgDayWord(r.day)} στις ${r.time}!`;
const cgSite = (w) => String(w || '').replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
/* Έρευνα πριν το voice note (οδηγία 14/12/2026): ο sales agent διαβάζει το site κάθε κλήσης και γράφει στο precall-notes.json
   (id lead → τι laser έχουν). Αν λείπει, μένει [αγκύλη] να συμπληρωθεί. ~15″ voice note. */
let cgNotes = {}; let cgNotesAt = 0;
function cgNotesLoad(force) {
  if (!force && Date.now() - cgNotesAt < 5 * 60000) return; cgNotesAt = Date.now();
  fetch('/portal/precall-notes.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).then((j) => { cgNotes = j || {}; if (activeTab === 'clinicgrowth') cgRenderTomorrow(); }).catch(() => {});
}
/* Κείμενο Πέτρου 14/12/2026 (ίδιο για όλους· ελέγχθηκε από Cam's AI, κρατήθηκε η δομή του Πέτρου) */
const cgVoiceText = (r) => {
  const note = cgNotes[r.key] || ''; const dw = cgDayWord(r.day);
  return `${cgGreet()} σας ${cgSal(r.name)}, ο Πέτρος από την astra είμαι, έχουμε την κλήση μας ${dw} στις ${r.time}. `
    + `Είδα το site σας και βλέπω ότι ${note || '[τι laser έχουν και πού, π.χ. κάνετε αποτρίχωση με Αλεξανδρίτη Candela GentleLase Pro, στη Γλυφάδα]'}.\n\n`
    + `Για να ξέρετε τι θα κάνουμε ${dw}: θα κάνουμε μια συζήτηση, για να καταλάβετε με λεπτομέρεια τι ακριβώς κάνουμε, και για να καταλάβω κι εγώ πώς δουλεύετε μέχρι τώρα και τι έχετε δοκιμάσει στο παρελθόν. `
    + `Έτσι θα δείτε κι εσείς αν αυτό που κάνουμε σας ταιριάζει και αν υπάρχει περίπτωση συνεργασίας.\n\n`
    + `Σας στέλνω τώρα και το link για την κλήση, για να μπείτε ${dw} στις ${r.time}.`;
};
const cgLsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const cgLsMark = (store, k) => { try { const s = cgLsGet(store); if (!s.includes(k)) s.push(k); localStorage.setItem(store, JSON.stringify(s.slice(-400))); } catch { /* storage blocked */ } };
const cgWaSent = () => cgLsGet('cg-wa-sent');
const cgVnSent = () => cgLsGet('cg-vn-sent');
let cgTmrEvs = null, cgTmrBusy = false, cgTmrErr = '', cgTmrDay = '', cgVnOpen = '';
function cgTmrLoad(force) {
  const days = [todayISO(), addDays(1)];
  if (cgTmrBusy || (!force && cgTmrEvs && cgTmrDay === days[0])) return;
  if (!gcalKey() && !gcalClient()) { cgTmrEvs = []; cgTmrErr = 'Το Google Calendar δεν είναι συνδεδεμένο (Ρυθμίσεις) — τα links της κλήσης δεν βρίσκονται αυτόματα.'; return; }
  const mks = [...new Set(days.map(monthKey))]; const cals = [...new Set([gcalId(), gcalClient() ? 'primary' : ''].filter(Boolean))];
  if (force) cals.forEach((c) => mks.forEach((mk) => delete availCache[c + '|' + mk]));
  cgTmrBusy = true; cgTmrErr = '';
  Promise.allSettled(cals.flatMap((c) => mks.map((mk) => availEvents(c, mk)))).then((rs) => {
    const seen = new Set(); cgTmrEvs = []; cgTmrDay = days[0];
    rs.forEach((r) => { if (r.status === 'fulfilled') r.value.forEach((e) => { if (days.includes(e.date) && !e.allDay && !seen.has(e.id)) { seen.add(e.id); cgTmrEvs.push(e); } }); });
    if (rs.every((r) => r.status === 'rejected')) cgTmrErr = 'Δεν διαβάστηκε το ημερολόγιο: ' + (rs[0].reason && rs[0].reason.message || 'σφάλμα');
  }).finally(() => { cgTmrBusy = false; if (activeTab === 'clinicgrowth') cgRenderTomorrow(); });
}
const cgHM = (iso) => { const d = new Date(iso); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
function cgTomorrowRows() {
  const days = [todayISO(), addDays(1)];
  const evs = (cgTmrEvs || []).filter((e) => days.includes(e.date)); const used = new Set();
  const rows = S.cgLeads.filter((l) => l.meetingAt && days.includes(isoDate(new Date(l.meetingAt))) && l.status !== 'lost').map((l) => {
    const day = isoDate(new Date(l.meetingAt)); const time = cgHM(l.meetingAt); const em = String(l.email || '').trim().toLowerCase();
    const dayEvs = evs.filter((e) => e.date === day);
    const ev = dayEvs.find((e) => !used.has(e.id) && e.meet && em && e.attendees.some((a) => String(a).toLowerCase() === em))
      || dayEvs.find((e) => !used.has(e.id) && e.meet && e.start === time && /calendly/i.test(e.desc + e.title));
    if (ev) used.add(ev.id);
    return { key: l.id, lead: l.id, day, name: l.name || l.email || '—', phone: l.phone || '', website: l.website || '', time, link: l.meetingLink || (ev && ev.meet) || '' };
  });
  /* Κρατήσεις Calendly στο ημερολόγιο που δεν έχουν (ακόμη) lead: εμφανίζονται κι αυτές, με τηλέφωνο αν υπάρχει στην περιγραφή */
  evs.filter((e) => !used.has(e.id) && e.meet && /calendly/i.test(e.desc)).forEach((e) => {
    const ph = (String(e.desc).replace(/<[^>]+>/g, ' ').match(/(?:\+|00)?\d[\d\s().-]{8,}\d/) || [''])[0];
    rows.push({ key: 'ev-' + e.id, day: e.date, name: e.title || e.attendees[0] || '—', phone: ph, website: '', time: e.start, link: e.meet, cal: true });
  });
  /* οι σημερινές που έχουν ήδη περάσει (πάνω από 30') φεύγουν από τη λίστα */
  const cut = (() => { const d = new Date(Date.now() - 30 * 60000); return cgHM(d.toISOString()); })();
  return rows.filter((r) => r.day !== days[0] || r.time >= cut)
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
}
function cgRenderTomorrow() {
  const box = $('cgTomorrow'); if (!box) return;
  cgTmrLoad(false); cgNotesLoad(false);
  const rows = cgTomorrowRows(); const sent = cgWaSent(); const vsent = cgVnSent();
  $('cgTmrN').textContent = rows.length;
  const note = cgTmrBusy && !cgTmrEvs ? 'Διαβάζω το ημερολόγιο για τα links…' : cgTmrErr;
  const help = '<div class="tmeta" style="padding:8px 12px">Για κάθε κλήση: <b>1) 🎙 voice note</b> (πάτα «Σενάριο»: έχει ήδη τι laser έχουν από το site τους· γράψε στο WhatsApp/Viber) και <b>2) 💬 μήνυμα</b> με link + ώρα. Οι αυριανές ξαναπαίρνουν μήνυμα «σήμερα» το πρωί της κλήσης.</div>';
  box.innerHTML = help + (rows.length ? `<table><thead><tr><th>Πότε</th><th>Όνομα</th><th>Τηλέφωνο</th><th>Link κλήσης</th><th>🎙 Voice note</th><th>💬 Μήνυμα</th></tr></thead><tbody>${rows.map((r) => {
    const ph = intlPhone(r.phone); const k = r.key + '|' + r.day + '|' + todayISO(); const vk = r.key + '|' + r.day;
    const done = sent.includes(k); const vdone = vsent.includes(vk);
    /* WhatsApp: ανοίγει με έτοιμο κείμενο. Viber: δεν δέχεται κείμενο μαζί με αριθμό, οπότε αντιγράφει το μήνυμα και ανοίγει τη συνομιλία (επικόλληση). */
    const txt = cgWaText(r); const noLink = r.link ? '' : ' — δεν βρέθηκε link: στο μήνυμα μπαίνει [LINK], άλλαξέ το πριν το στείλεις';
    const msgBtn = ph ? `${done ? '<span class="chip plain" style="margin-right:6px">✓ Στάλθηκε</span>' : ''}<a class="btn small${done ? '' : ' primary'}" href="https://wa.me/${ph}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener" data-cgwa="${esc(k)}" data-cglead="${esc(r.lead || '')}" title="Ανοίγει το WhatsApp με το μήνυμα έτοιμο${noLink}">WhatsApp</a>
      <a class="btn small" href="viber://chat?number=%2B${ph}" data-cgwa="${esc(k)}" data-cglead="${esc(r.lead || '')}" data-cgviber="${esc(txt)}" title="Αντιγράφει το μήνυμα και ανοίγει το Viber — επικόλλησέ το${noLink}">Viber</a>` : '<span class="tmeta">χωρίς τηλέφωνο</span>';
    const vnBtn = `<button class="btn small" data-cgvnscript="${esc(vk)}" title="Το σενάριο του voice note, με το όνομα, την ώρα και το site τους">📝 Σενάριο</button>`
      + (ph ? ` <a class="btn small" href="https://wa.me/${ph}" target="_blank" rel="noopener" title="Ανοίγει τη συνομιλία στο WhatsApp για να γράψεις το voice note">WhatsApp</a> <a class="btn small" href="viber://chat?number=%2B${ph}" title="Ανοίγει τη συνομιλία στο Viber για να γράψεις το voice note">Viber</a>` : '')
      + ` <button class="btn small${vdone ? '' : ' primary'}" data-cgvn="${esc(vk)}" title="Σημείωσε ότι το voice note στάλθηκε">${vdone ? '✓ Στάλθηκε' : 'Το έστειλα'}</button>`;
    const when = `<b>${r.day === todayISO() ? 'Σήμερα' : 'Αύριο'} ${esc(r.time)}</b>`;
    const site = cgSite(r.website);
    const main = `<tr><td style="white-space:nowrap">${when}</td><td>${esc(r.name)}${r.cal ? '<div class="tmeta">μόνο στο ημερολόγιο</div>' : ''}${site ? `<div class="tmeta"><a href="${esc(/^https?:/.test(r.website) ? r.website : 'https://' + r.website)}" target="_blank" rel="noopener">${esc(site)}</a></div>` : ''}</td>
      <td style="white-space:nowrap">${r.phone ? esc(r.phone) : '—'}</td>
      <td>${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.link.replace(/^https?:\/\//, ''))}</a>` : `<span class="tmeta" style="color:var(--crit)">${cgTmrBusy ? 'ψάχνω…' : 'δεν βρέθηκε'}</span>`}</td>
      <td style="white-space:nowrap">${vnBtn}</td><td style="white-space:nowrap">${msgBtn}</td></tr>`;
    const script = cgVnOpen === vk ? `<tr><td colspan="6" style="background:var(--bg2, #f6f6f6)"><div style="max-width:760px;line-height:1.55;padding:6px 4px"><div class="tmeta" style="margin-bottom:4px">🎙 Σενάριο voice note (μίλα φυσικά, όχι διάβασμα). ${cgNotes[r.key] ? '✓ Έρευνα site έγινε.' : 'Δεν έχει γίνει έρευνα: συμπλήρωσε την [αγκύλη] από το site/Instagram τους.'}</div>${esc(cgVoiceText(r)).replace(/\n/g, '<br>')}</div></td></tr>` : '';
    return main + script;
  }).join('')}</tbody></table>`
    : `<div class="empty" style="padding:18px">Καμία κράτηση Calendly για σήμερα ή αύριο.</div>`)
    + (note ? `<div class="tmeta" style="padding:8px 12px">${esc(note)}</div>` : '');
}
$('cgTomorrow').addEventListener('click', (e) => {
  const sc = e.target.closest('[data-cgvnscript]');
  if (sc) { cgVnOpen = cgVnOpen === sc.dataset.cgvnscript ? '' : sc.dataset.cgvnscript; cgRenderTomorrow(); return; }
  const vn = e.target.closest('[data-cgvn]');
  if (vn) { cgLsMark('cg-vn-sent', vn.dataset.cgvn); cgRenderTomorrow(); return; }
  const a = e.target.closest('[data-cgwa]'); if (!a) return;
  if (a.dataset.cgviber) { try { navigator.clipboard.writeText(a.dataset.cgviber).catch(() => {}); } catch { /* ok */ } toast('Το μήνυμα αντιγράφηκε — επικόλλησέ το στο Viber.'); }
  cgLsMark('cg-wa-sent', a.dataset.cgwa);
  if (a.dataset.cglead) { const id = a.dataset.cglead; setTimeout(() => cgPatchLead(id, { precallSentAt: new Date().toISOString() }), 300); }
  else setTimeout(cgRenderTomorrow, 300);
});
$('cgTmrRefresh').onclick = () => { cgTmrLoad(true); cgNotesLoad(true); cgRenderTomorrow(); };
function renderCG() {
  updateCGBadge();
  cgRenderTomorrow();
  /* περίοδος */
  const sel = $('cgPeriod'); const cur = sel.value || 'all';
  const months = [...new Set([nowMonth(), ...S.cgLeads.map(cgMonthOfLead), ...S.cgFin.map((f) => monthKey(f.date))].filter(Boolean))].sort().reverse();
  sel.innerHTML = '<option value="all">Από την αρχή</option>' + months.map((m) => `<option value="${m}"${m === cur ? ' selected' : ''}>${mLabel(m)}</option>`).join('');
  const period = sel.value; const inMonth = (m) => period === 'all' || m === period;
  const st = cgStats(inMonth); const n = st.leads.length;
  /* tiles */
  /* «Έκλεισαν κλήση» (όχι «Μιλήσαμε»): οι περισσότεροι κλείνουν μόνοι τους στο Calendly, δεν τους έχουμε μιλήσει ακόμη (οδηγία 6/12/2026) */
  const booked = st.leads.filter((l) => !!l.meetingAt || cgReached(l, ['call', 'meet', 'offer', 'onb1', 'won'])  /* «Ραντεβού από κοντά» (9/12/2026) = booking όπως η κλήση, μπλε αντί μωβ */).length;
  const talkedDone = st.leads.filter((l) => cgReached(l, ['talk', 'meet', 'offer', 'onb1', 'won'])).length;
  const wonOfThese = st.leads.filter(cgIsWon).length;
  const tile = (lb, v, d, neg = false) => `<div class="tile"><div class="lb">${lb}</div><div class="v"${neg ? ' style="color:var(--crit)"' : ''}>${v}</div><div class="d">${d}</div></div>`;
  $('cgTiles').innerHTML = [
    tile('Leads', n, `${st.leads.filter((l) => l.status === 'neo').length} δεν έχουν κλείσει κλήση`),
    tile('Έκλεισαν κλήση', booked, n ? `${csPct(booked, n)} των leads` + (talkedDone ? ` · με ${talkedDone} μιλήσαμε` : '') : '—'),
    /* Show rate = showed ÷ (showed + no show). Τα rescheduled δεν μετράνε ούτε ως showed ούτε ως no show (οδηγία 7/12/2026). */
    (() => { const sh = st.leads.filter((l) => l.callShow === 'showed').length, ns = st.leads.filter((l) => l.callShow === 'noshow').length, rs = st.leads.filter((l) => l.callShow === 'resched').length;
      return tile('Show rate', sh + ns ? csPct(sh, sh + ns) : '—', sh + ns ? `${sh} showed · ${ns} no show` + (rs ? ` · ${rs} rescheduled (δεν μετράνε)` : '') : (rs ? `${rs} rescheduled (δεν μετράνε)` : 'συμπλήρωσε τη στήλη «Κλήση»')); })(),
    tile('Πελάτες', st.won.length, n ? `${csPct(wonOfThese, n)} των leads έκλεισαν` : '—'),
    tile('Έσοδα', eur(st.income), st.won.length ? `${eur(+(st.sales / st.won.length).toFixed(2))} ανά πώληση` : 'καθαρά, χωρίς ΦΠΑ'),
    tile('Έξοδα', eur(st.exp), st.ads ? `${eur(st.ads)} διαφήμιση` : 'διαφήμιση, εργαλεία κ.ά.'),
    tile('Κέρδος', eur(st.profit), st.exp ? `${(st.income / st.exp).toFixed(1).replace('.', ',')}× τα έξοδα` : 'έσοδα − έξοδα', st.profit < 0),
    tile('Κόστος ανά lead', n && st.ads ? eur(+(st.ads / n).toFixed(2)) : '—', 'διαφήμιση ÷ leads'),
    tile('Κόστος ανά πελάτη', st.won.length && st.ads ? eur(+(st.ads / st.won.length).toFixed(2)) : '—', 'διαφήμιση ÷ πελάτες'),
  ].join('');
  /* funnel */
  $('cgFunnel').innerHTML = n ? CG_ST.map(([k, label, cls]) => { const c = st.leads.filter((l) => l.status === k).length; return `<span class="chip ${cls}" style="${c ? '' : 'opacity:.45'}">${label} · ${c}</span>`; }).join('') : '';
  /* leads */
  $('cgLeadsN').textContent = n;
  const when = (d) => new Date(d).toLocaleString('el-GR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  $('cgLeadTable').classList.toggle('cgsheet', !!n && !isMob());
  $('cgLeadTable').innerHTML = n && !isMob() ? cgSheetHTML(st.leads) : n ? `<table><thead><tr><th>Ήρθε</th><th>Όνομα</th><th>Επικοινωνία</th><th>Meeting</th><th>Στάδιο</th><th class="num">Αξία πώλησης €</th><th>Σημειώσεις πελάτη · δικές μας</th><th></th></tr></thead><tbody>${st.leads.map((l) => `<tr data-cg="${esc(l.id)}"${cgRowCls(l)}>
      <td style="white-space:nowrap">${when(l.createdAt)}</td>
      <td><b>${esc(l.name || '—')}</b>${cgSiteHTML(l)}${l.source ? `<div class="tmeta">${esc(l.source)}</div>` : ''}</td>
      <td style="white-space:nowrap">${l.phone ? `${telLink(l.phone)} <button class="copybtn" data-copy="${esc(l.phone)}" title="Αντιγραφή τηλεφώνου" aria-label="Αντιγραφή τηλεφώνου">${COPY_ICON}</button>` : ''}${l.email ? `<div class="tmeta"><a href="mailto:${esc(l.email)}">${esc(l.email)}</a> <button class="copybtn" data-copy="${esc(l.email)}" title="Αντιγραφή email" aria-label="Αντιγραφή email">${COPY_ICON}</button></div>` : ''}</td>
      <td style="white-space:nowrap"><span class="tmeta">Meeting</span><input type="datetime-local" data-cgmeetdt value="${cgLocalDT(l.meetingAt)}" aria-label="Meeting">${l.meetingAt || l.callShow ? `<div style="margin-top:6px">${cgShowSel(l)}</div>` : ''}</td>
      <td><select data-cgst aria-label="Στάδιο">${CG_ST.map(([k, label]) => `<option value="${k}"${k === l.status ? ' selected' : ''}>${label}</option>`).join('')}</select>${l.status === 'meet' || l.meetAt ? `<div style="margin-top:6px"><span class="tmeta">Ραντεβού από κοντά</span>${cgMeetInput(l)}</div>` : ''}${cgIsWon(l) || l.onb1At ? `<div style="margin-top:6px"><span class="tmeta">Onboarding</span>${cgOnbInput(l, 1)}</div>` : ''}${l.status === 'onb1' ? (l.startMailAt ? `<div class="tmeta" style="margin-top:4px">✉ email έναρξης ✓ ${new Date(l.startMailAt).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' })}</div>` : `<div style="margin-top:5px"><button class="btn small primary" data-cgstart title="Μετά την υπογραφή και την πληρωμή: τι να έχουν έτοιμο για το onboarding call">✉ Email έναρξης</button></div>`) : ''}${cgIsWon(l) ? cgClinicBtn(l) : ''}</td>
      <td class="num"><input class="amt" data-cgamt inputmode="decimal" aria-label="Αξία πώλησης" value="${+l.amount ? String(+l.amount).replace('.', ',') : ''}" placeholder="Αξία €"></td>
      <td>${l.clientNotes ? `<div class="cgclient" title="Σημειώσεις πελάτη: ό,τι έγραψε ο ίδιος στη φόρμα και από πού ήρθε. Δεν αλλάζουν."><span>Πελάτης</span>${esc(l.clientNotes)}</div>` : ''}<input class="note" data-cgnote aria-label="Δικές μας σημειώσεις" placeholder="Δικές μας σημειώσεις…" value="${esc(l.notes || '')}"></td>
      <td><button class="btn small" data-cgdel title="Διαγραφή lead">✕</button></td></tr>`).join('')}</tbody></table>`
    : `<div class="empty" style="padding:18px">Δεν έχει έρθει ακόμη lead${period === 'all' ? '' : ' αυτόν τον μήνα'}. Όποιος συμπληρώσει τη φόρμα στη landing astramarketing.gr/landingpage/ εμφανίζεται εδώ αμέσως και έρχεται ειδοποίηση· όταν κλείσει κλήση, το στάδιο γίνεται «Κλήση παρουσίασης».</div>`;
  /* οικονομικά */
  $('cgFinTable').innerHTML = st.fin.length || st.won.length ? `<table><thead><tr><th>Ημερομηνία</th><th>Τύπος</th><th>Κατηγορία</th><th>Περιγραφή</th><th class="num">Καθαρό €</th><th></th></tr></thead><tbody>${[
    ...st.won.map((l) => ({ date: String(l.closedAt || l.updatedAt || l.createdAt).slice(0, 10), kind: 'income', category: 'Νέα συνεργασία', description: l.name, amount: +l.amount || 0, auto: true })),
    ...st.fin,
  ].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((f) => `<tr${f.auto ? '' : ` data-cgf="${esc(f.id)}"`}>
      <td style="white-space:nowrap">${new Date(f.date).toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: '2-digit' })}</td>
      <td><span class="chip ${f.kind === 'income' ? 'won' : 'lost'}">${f.kind === 'income' ? 'Έσοδο' : 'Έξοδο'}</span></td>
      <td>${esc(f.category || '')}</td><td>${esc(f.description || '')}${f.auto && !f.amount ? ' <span class="tmeta">— βάλε «Αξία πώλησης» στο lead</span>' : ''}</td>
      <td class="num">${eur(+f.amount || 0)}</td>
      <td>${f.auto ? '<span class="tmeta">από lead</span>' : /^(cg|al)meta-/.test(String(f.id)) ? '<span class="tmeta">από Meta</span>' : '<button class="btn small" data-cgfdel title="Διαγραφή εγγραφής">✕</button>'}</td></tr>`).join('')}</tbody></table>`
    : '<div class="empty" style="padding:18px">Καμία εγγραφή. Πρόσθεσε εδώ τη διαφημιστική δαπάνη και τα υπόλοιπα έξοδα· οι συνεργασίες μπαίνουν μόνες τους όταν ένα lead γίνει «Πελάτης».</div>';
  const last = cgMetaLast(); const note = $('cgMetaNote');
  note.textContent = cgMetaErr ? 'Meta: ' + cgMetaErr : SET().metaToken ? `Διαφήμιση: καμπάνια «${CG_CAMPAIGN.name}»${last ? ' · ενημέρωση ' + new Date(last).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }) : ''}` : '';
  note.style.display = note.textContent ? '' : 'none';
  cgMetaSync(false);
  /* ανά μήνα */
  const rows = [...months].map((m) => { const x = cgStats((k) => k === m); return [mLabel(m), x.leads.length, x.won.length, eur(x.income), eur(x.exp), `<b>${eur(x.profit)}</b>`]; });
  $('cgMonths').innerHTML = csTable(['Μήνας', 'Leads', 'Πελάτες', 'Έσοδα', 'Έξοδα', 'Κέρδος'], S.cgLeads.length || S.cgFin.length ? rows : []);
}
/* Meeting παρουσίασης: ανοίγει το ίδιο modal με το Ημερολόγιο (πραγματικό Google Calendar, πρόσκληση στο email του lead, Meet).
   Στο lead κρατάμε πότε είναι, το id του συμβάντος (για αλλαγή/ακύρωση) και τον σύνδεσμο Meet. */
function cgMeetLabel(iso) {
  const d = new Date(iso); const allDay = d.getHours() === 0 && d.getMinutes() === 0;
  return d.toLocaleString('el-GR', allDay ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
}
/* Ό,τι κλήση κλείνουμε ΕΜΕΙΣ με ένα astra lead (Strategy call, Onboarding 1, Onboarding 2) γράφεται στο lead ΚΑΙ ως γεγονός στο ημερολόγιο της ομάδας.
   Οδηγία 7/12/2026: όχι Calendly από εδώ, όχι σύνδεσμος Meet, όχι καλεσμένοι — απλώς μπαίνει στο calendar. Άδειο πεδίο = σβήνεται το γεγονός.
   (Οι κρατήσεις που κάνει ο ίδιος ο ενδιαφερόμενος στο Calendly συνεχίζουν να έρχονται μόνες τους από τον server.) */
const CG_CALLS = {
  strategy: { at: 'meetingAt', ev: 'meetingEventId', title: 'Strategy call', min: 30, desc: 'Κλήση παρουσίασης.' },
  meet: { at: 'meetAt', ev: 'meetEventId', title: 'Ραντεβού από κοντά', min: 60, desc: 'Συνάντηση από κοντά.' },
  1: { at: 'onb1At', ev: 'onb1EventId', title: 'Onboarding', min: 60, desc: 'Onboarding: offer, πρόσβαση στις διαφημίσεις, portal, ημερολόγιο.' },
};
async function cgSetCall(l, kind, value) {
  const k = CG_CALLS[kind]; if (!k) return;
  const patch = { [k.at]: value ? new Date(value).toISOString() : null };
  if (kind === 'meet' && value && ['neo', 'noans', 'talk', 'call'].includes(l.status)) patch.status = 'meet';
  if (kind === 'strategy') { patch.nextAction = value ? value.slice(0, 10) : null; if (value && ['neo', 'noans', 'talk'].includes(l.status)) patch.status = 'call'; }
  try {
    if (CONFIG.backend === 'supabase' && gcalClient()) {
      if (!value) { if (l[k.ev]) { try { await gcal.deleteEvent(gcalClient(), gcalId(), l[k.ev]); } catch { /* ήδη σβησμένο */ } patch[k.ev] = null; } }
      else {
        const d = new Date(value), p2 = (x) => String(x).padStart(2, '0'), e = new Date(d.getTime() + k.min * 60000);
        const ev = { title: `${k.title} · ${l.name || ''}`.trim(), desc: [l.phone ? 'Τηλέφωνο: ' + l.phone : '', l.email ? 'Email: ' + l.email : '', k.desc].filter(Boolean).join('\n'),
          date: `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, start: `${p2(d.getHours())}:${p2(d.getMinutes())}`, end: `${p2(e.getHours())}:${p2(e.getMinutes())}`, meet: false };
        let saved = null;
        if (l[k.ev]) { try { saved = await gcal.patchEvent(gcalClient(), gcalId(), l[k.ev], ev); } catch { saved = null; } }
        if (!saved) saved = await gcal.createEvent(gcalClient(), gcalId(), ev);
        if (saved && saved.id) patch[k.ev] = saved.id;
        Object.keys(gcalCache).forEach((x) => delete gcalCache[x]);
        toast(`${k.title}: ${cgOnbText(patch[k.at])} — μπήκε στο ημερολόγιο ✓` + (kind === 'strategy' && l.bookedKey ? ' Η παλιά κράτηση του Calendly μένει εκεί· ακύρωσέ την από το Calendly αν δεν ισχύει.' : ''));
      }
    }
  } catch (err) { toast('Η ώρα αποθηκεύτηκε, αλλά δεν γράφτηκε στο ημερολόγιο: ' + err.message); }
  await cgPatchLead(l.id, patch);
}
async function cgOpenMeeting(l) {
  if (l.meetingEventId) {
    const mk = monthKey(l.meetingAt);
    let ev = Object.values(gcalCache).filter(Array.isArray).flat().find((x) => x.id === l.meetingEventId);
    if (!ev) { try { ev = (await gcal.listEvents({ apiKey: gcalKey(), clientId: gcalClient() }, gcalId(), mk)).find((x) => x.id === l.meetingEventId); } catch { /* ανοίγει νέο από κάτω */ } }
    if (ev) { openEventModal(ev, null, { cgLead: l.id }); return; }
  }
  const d = l.meetingAt ? new Date(l.meetingAt) : null; const p2 = (x) => String(x).padStart(2, '0');
  openEventModal(null, d ? `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` : addDays(1), {
    cgLead: l.id, title: 'astra · ' + (l.name || 'lead') + ' — παρουσίαση', phone: l.phone || '', email: l.email || '', meet: true,
    start: d && (d.getHours() || d.getMinutes()) ? `${p2(d.getHours())}:${p2(d.getMinutes())}` : '', desc: l.notes || '',
  });
}
async function cgMeetingSaved(ev, saved) {
  const id = cgMeetLead; cgMeetLead = null;
  const l = id ? S.cgLeads.find((x) => x.id === id) : S.cgLeads.find((x) => x.meetingEventId && saved && x.meetingEventId === saved.id);
  if (!l) return;
  const patch = { meetingAt: new Date(`${ev.date}T${ev.start || '00:00'}:00`).toISOString(), meetingEventId: (saved && saved.id) || l.meetingEventId || null, meetingLink: ev.meet ? ((saved && saved.hangoutLink) || l.meetingLink || null) : null };
  if (['neo', 'noans', 'talk'].includes(l.status)) patch.status = 'call';
  await cgPatchLead(l.id, patch);
}
async function cgMeetingDeleted(eventId) {
  cgMeetLead = null;
  const l = S.cgLeads.find((x) => x.meetingEventId === eventId); if (!l) return;
  await cgPatchLead(l.id, { meetingAt: null, meetingEventId: null, meetingLink: null });
}
async function cgPatchLead(id, patch) {
  const l = S.cgLeads.find((x) => x.id === id); if (!l) return;
  const full = { ...patch, updatedAt: new Date().toISOString() };
  Object.assign(l, full);
  try { await data.update('cg_leads', id, full); } catch (e) { toast('Δεν αποθηκεύτηκε: ' + e.message); }
  renderAll();
}
/* ===== astra leads σαν φύλλο Google Sheets (οδηγία 7/12/2026, για τον Πέτρο που έχει συνηθίσει τα sheets) — μόνο σε υπολογιστή· στο κινητό μένουν οι κάρτες.
   Πλέγμα με γράμματα στηλών και αριθμούς γραμμών, κελιά που γράφεις απευθείας μέσα (όνομα, ιστοσελίδα, τηλέφωνο, email, αξία, σημειώσεις),
   στάδιο ως χρωματιστό dropdown, ταξινόμηση με κλικ στην επικεφαλίδα, Enter / ↑ ↓ για μετακίνηση στην ίδια στήλη. ===== */
let cgSort = { k: 'createdAt', dir: -1 };
/* Εμφανίστηκαν στην κλήση παρουσίασης; (cg_leads.call_show) — ξεχωριστό από το στάδιο */
const CG_SHOW = [['', '—', 'plain'], ['showed', 'Showed', 'won'], ['noshow', 'No show', 'lost'], ['resched', 'Rescheduled', 'noans']];
/* Onboarding call (cg_leads.onb_call_at): πεδίο ημέρας/ώρας που εμφανίζεται μόλις το στάδιο γίνει «Onboarding» (ή «Πελάτης») */
const cgLocalDT = (iso) => { if (!iso) return ''; const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const cgOnbInput = (l, n) => `<input type="datetime-local" data-cgonb="${n}" data-col="onb${n}At" value="${cgLocalDT(l['onb' + n + 'At'])}" aria-label="Onboarding ${n}" title="Πότε είναι το Onboarding ${n} — γράφεται και στο ημερολόγιο της ομάδας">`;
const cgMeetInput = (l) => `<input type="datetime-local" data-cgonb="meet" data-col="meetAt" value="${cgLocalDT(l.meetAt)}" aria-label="Ραντεβού από κοντά" title="Πότε είναι το ραντεβού από κοντά — γράφεται και στο ημερολόγιο της ομάδας">`;
/* Χρώμα γραμμής: μπλε = ραντεβού από κοντά, μωβ = κλήση στο Calendly */
const cgRowCls = (l) => (l.status === 'meet' || (l.meetAt && !cgIsWon(l) && l.status !== 'lost') ? ' class="cgmeet" title="Ραντεβού από κοντά"' : l.meetingAt ? ' class="cgbooked" title="Έκλεισε κλήση στο Calendly"' : '');
const cgOnbNeed = (l, n) => l.status === 'onb' + n && !l['onb' + n + 'At'];
const cgOnbText = (iso) => new Date(iso).toLocaleString('el-GR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const cgShowSel = (l, cls = '') => { const c = (CG_SHOW.find((x) => x[0] === (l.callShow || '')) || CG_SHOW[0])[2]; return `<select data-cgshow data-col="callShow" class="${cls} ${c}" aria-label="Εμφανίστηκε στην κλήση">${CG_SHOW.map(([k, lb]) => `<option value="${k}"${k === (l.callShow || '') ? ' selected' : ''}>${lb}</option>`).join('')}</select>`; };
const cgAd = (l) => ((String(l.clientNotes || '').match(/Διαφήμιση: ([^·]+)/) || [])[1] || '').trim();
const CG_COLS = [['createdAt', 'Ήρθε', 108], ['name', 'Όνομα', 190], ['website', 'Ιστοσελίδα', 170], ['phone', 'Τηλέφωνο', 140], ['email', 'Email', 210], ['meetingAt', 'Meeting', 150], ['callShow', 'Κλήση', 128],
  ['status', 'Στάδιο', 168], ['meetAt', 'Ραντεβού από κοντά', 190], ['onb1At', 'Onboarding', 190], ['amount', 'Αξία €', 86], ['ad', 'Διαφήμιση', 130], ['clientNotes', 'Σημειώσεις πελάτη', 260], ['notes', 'Δικές μας σημειώσεις', 260], ['', 'Ενέργειες', 190]];
function cgSheetHTML(leads) {
  const val = (l, k) => (k === 'callShow' ? CG_SHOW.findIndex((x) => x[0] === (l.callShow || '')) : k === 'ad' ? cgAd(l) : k === 'amount' ? +l.amount || 0 : k === 'status' ? CG_ST.findIndex((x) => x[0] === l.status) : String(l[k] || '').toLowerCase());
  const ls = [...leads].sort((a, b) => { const x = val(a, cgSort.k), y = val(b, cgSort.k); return (x < y ? -1 : x > y ? 1 : 0) * cgSort.dir || String(b.createdAt).localeCompare(String(a.createdAt)); });
  const when = (d) => new Date(d).toLocaleString('el-GR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const inp = (l, f, type = 'text', ph = '') => `<input data-cgf="${f}" data-col="${f}" type="${type}" value="${esc(l[f] || '')}" placeholder="${esc(ph)}" aria-label="${f}" autocomplete="off" spellcheck="false">`;
  const guess = (l) => ((String(l.clientNotes || '').match(/(?:Ιστοσελίδα|Σημείωση|έγραψε): ([^·]+)/) || [])[1] || '').trim();
  const head = `<tr class="sh-letters"><th class="sh-corner"></th>${CG_COLS.map((c, i) => `<th>${String.fromCharCode(65 + i)}</th>`).join('')}</tr>
    <tr class="sh-head"><th class="sh-num">1</th>${CG_COLS.map(([k, lb, w]) => `<th style="min-width:${w}px"${k ? ` data-cgsort="${k}" title="Κλικ για ταξινόμηση"` : ''}>${lb}${k && cgSort.k === k ? `<i>${cgSort.dir > 0 ? '▲' : '▼'}</i>` : ''}</th>`).join('')}</tr>`;
  const rows = ls.map((l, i) => { const cls = (CG_ST.find((x) => x[0] === l.status) || [])[2] || 'plain'; const site = l.website && /^https?:\/\//i.test(l.website) ? l.website : ''; const g = guess(l);
    return `<tr data-cg="${esc(l.id)}"${cgRowCls(l)}>
      <th class="sh-num">${i + 2}</th>
      <td class="ro">${when(l.createdAt)}</td>
      <td>${inp(l, 'name')}</td>
      <td class="lnk">${inp(l, 'website', 'text', g && g !== '—' ? g : '')}${site ? `<a href="${esc(site)}" target="_blank" rel="noopener" title="Άνοιγμα ιστοσελίδας" aria-label="Άνοιγμα ιστοσελίδας">↗</a>` : g && g !== '—' ? `<a href="https://www.google.com/search?q=${encodeURIComponent(g)}" target="_blank" rel="noopener" title="Αναζήτηση στο Google: δεν έχει επαληθευμένη ιστοσελίδα" aria-label="Αναζήτηση ιστοσελίδας">🔎</a>` : ''}</td>
      <td class="lnk">${inp(l, 'phone', 'tel')}${l.phone ? `<a href="tel:${esc(intlPhone(l.phone) ? '+' + intlPhone(l.phone) : l.phone)}" title="Κλήση" aria-label="Κλήση">${PHONE_ICON}</a><button class="copybtn" data-copy="${esc(l.phone)}" title="Αντιγραφή τηλεφώνου" aria-label="Αντιγραφή τηλεφώνου">${COPY_ICON}</button>` : ''}</td>
      <td class="lnk">${inp(l, 'email', 'email')}${l.email ? `<button class="copybtn" data-copy="${esc(l.email)}" title="Αντιγραφή email" aria-label="Αντιγραφή email">${COPY_ICON}</button>` : ''}</td>
      <td class="lnk"><input type="datetime-local" data-cgmeetdt data-col="meetingAt" value="${cgLocalDT(l.meetingAt)}" aria-label="Meeting" title="Ώρα κλήσης παρουσίασης — ό,τι βάλεις γράφεται και στο ημερολόγιο της ομάδας">${l.meetingLink ? `<a href="${esc(l.meetingLink)}" target="_blank" rel="noopener" title="Άνοιγμα συνδέσμου κλήσης" aria-label="Άνοιγμα συνδέσμου κλήσης">↗</a>` : ''}</td>
      <td>${cgShowSel(l, 'shst')}</td>
      <td><select data-cgst data-col="status" class="shst ${cls}" aria-label="Στάδιο">${CG_ST.map(([k, label]) => `<option value="${k}"${k === l.status ? ' selected' : ''}>${label}</option>`).join('')}</select></td>
      <td${l.status === 'meet' && !l.meetAt ? ' class="need" title="Βάλε πότε είναι το ραντεβού"' : ''}>${l.status === 'meet' || l.meetAt ? cgMeetInput(l) : ''}</td>
      <td${cgOnbNeed(l, 1) ? ' class="need" title="Βάλε πότε είναι το Onboarding"' : ''}>${cgIsWon(l) || l.onb1At ? cgOnbInput(l, 1) : ''}</td>
      <td><input class="num" data-cgamt data-col="amount" inputmode="decimal" aria-label="Αξία πώλησης" value="${+l.amount ? String(+l.amount).replace('.', ',') : ''}"></td>
      <td class="ro" title="${esc(cgAd(l) || l.source || '')}">${esc(cgAd(l) || l.source || '')}</td>
      <td class="ro clip" data-cgwrap title="${esc(l.clientNotes || '')}">${esc(l.clientNotes || '')}</td>
      <td><input data-cgnote data-col="notes" aria-label="Δικές μας σημειώσεις" value="${esc(l.notes || '')}"></td>
      <td class="ro btncell">${l.status === 'onb1' ? (l.startMailAt ? `<span class="shok">✉ έναρξης ✓</span>` : `<button class="shbtn pri" data-cgstart title="Μετά την υπογραφή και την πληρωμή: τι να έχουν έτοιμο για το onboarding call">✉ Email έναρξης</button>`) : ''}${cgIsWon(l) ? (cgClinicOf(l) ? '<span class="shok">Καρτέλα ✓</span>' : '<button class="shbtn" data-cgclinic title="Ανοίγει τη φόρμα νέας κλινικής με τα στοιχεία αυτού του lead">＋ Καρτέλα</button>') : ''}<button class="shbtn del" data-cgdel title="Διαγραφή lead" aria-label="Διαγραφή lead">✕</button></td>
    </tr>`; }).join('');
  return `<table class="sheet"><thead>${head}</thead><tbody>${rows}</tbody></table>`;
}
function cgFillCats() { $('cgf_cat').innerHTML = CG_CATS[$('cgf_kind').value].map((c) => `<option>${c}</option>`).join(''); }
$('cgPeriod').addEventListener('change', renderCG);
/* Φύλλο: Enter / ↓ / ↑ πάνε στο ίδιο κελί της επόμενης / προηγούμενης γραμμής, Esc αναιρεί ό,τι γράφτηκε */
$('cgLeadTable').addEventListener('keydown', (e) => {
  const el = e.target; if (!el.dataset || !el.dataset.col || !el.closest('table.sheet')) return;
  if (e.key === 'Escape' && el.tagName === 'INPUT') { el.value = el.defaultValue; el.blur(); return; }
  const down = e.key === 'Enter' || (e.key === 'ArrowDown' && el.tagName === 'INPUT'), up = e.key === 'ArrowUp' && el.tagName === 'INPUT';
  if (!down && !up) return;
  const tr = el.closest('tr'), to = down ? tr.nextElementSibling : tr.previousElementSibling; if (!to) return;
  const nx = to.querySelector(`[data-col="${el.dataset.col}"]`); if (!nx) return;
  e.preventDefault(); const id = to.dataset.cg, col = el.dataset.col;
  el.blur(); // αποθηκεύει (change) και ξαναζωγραφίζει → ξαναβρίσκουμε το κελί
  requestAnimationFrame(() => { const c = document.querySelector(`#cgLeadTable tr[data-cg="${CSS.escape(id)}"] [data-col="${col}"]`); if (c) { c.focus(); if (c.select) c.select(); } });
});
$('cgf_kind').addEventListener('change', cgFillCats);
$('tab-clinicgrowth').addEventListener('change', (e) => {
  const tr = e.target.closest('tr[data-cg]'); if (!tr) return; const id = tr.dataset.cg; const l = S.cgLeads.find((x) => x.id === id); if (!l) return;
  if (e.target.matches('[data-cgst]')) {
    const status = e.target.value;
    cgPatchLead(id, { status, closedAt: status === 'won' || status === 'onb1' ? (l.closedAt || new Date().toISOString()) : null });
    if (status === 'meet' && !l.meetAt) toast('Ραντεβού από κοντά: βάλε ημέρα και ώρα (στήλη «Ραντεβού από κοντά»).');
    else if (status === 'onb1') toast(!l.onb1At ? 'Onboarding: βάλε πότε είναι το call (στήλη «Onboarding») και μετά στείλε το email έναρξης.' : l.startMailAt ? 'Onboarding — το email έναρξης έχει ήδη σταλεί.' : l.email ? 'Onboarding: στείλε τώρα το email έναρξης.' : 'Onboarding: δεν υπάρχει email σε αυτό το lead για το email έναρξης.');
    else if (status === 'won' && !+l.amount) toast('Βάλε και την «Αξία πώλησης» για να μετρήσει στα έσοδα.');
  } else if (e.target.matches('[data-cgamt]')) cgPatchLead(id, { amount: parseNum(e.target.value) });
  else if (e.target.matches('[data-cgshow]')) cgPatchLead(id, { callShow: e.target.value });
  else if (e.target.matches('[data-cgonb]')) cgSetCall(l, e.target.dataset.cgonb, e.target.value);
  else if (e.target.matches('[data-cgmeetdt]')) cgSetCall(l, 'strategy', e.target.value);
  else if (e.target.matches('[data-cgnote]')) cgPatchLead(id, { notes: e.target.value.trim() });
  else if (e.target.matches('[data-cgf]')) { // κελιά του φύλλου: όνομα, ιστοσελίδα, τηλέφωνο, email
    const f = e.target.dataset.cgf; let v = e.target.value.trim();
    if (f === 'website' && v && !/^https?:\/\//i.test(v)) v = 'https://' + v.replace(/^\/+/, '');
    if (f === 'name' && !v) { toast('Το όνομα δεν μπορεί να μείνει κενό.'); e.target.value = l.name || ''; return; }
    cgPatchLead(id, { [f]: v });
  }
});
$('tab-clinicgrowth').addEventListener('click', async (e) => {
  const t = e.target;
  const sortTh = t.closest('[data-cgsort]');
  if (sortTh) { const k = sortTh.dataset.cgsort; cgSort = { k, dir: cgSort.k === k ? -cgSort.dir : (k === 'createdAt' || k === 'meetingAt' || k === 'amount' ? -1 : 1) }; renderCG(); return; }
  const wrapTd = t.closest('[data-cgwrap]'); if (wrapTd) { wrapTd.classList.toggle('open'); return; } // «Σημειώσεις πελάτη»: κλικ = ολόκληρο κείμενο
  if (t.closest('[data-cgclinic]')) { // κλεισμένο lead → φόρμα νέας κλινικής, προσυμπληρωμένη
    const tr = t.closest('tr[data-cg]'), l = tr && S.cgLeads.find((x) => x.id === tr.dataset.cg); if (!l) return;
    showTab('clinics'); $('btnNewClinic').click();
    $('cf_name').value = l.name || ''; $('cf_email').value = l.email || ''; $('cf_phone').value = l.phone || '';
    if (+l.amount > 0) $('cf_dealAmount').value = String(+l.amount);
    if ($('cf_notes')) $('cf_notes').value = [l.website ? 'Site: ' + l.website : '', l.clientNotes || '', l.notes || ''].filter(Boolean).join('\n');
    window.scrollTo({ top: 0 });
    toast('Διάλεξε τρόπο πληρωμής και αποθήκευσε. Το «Email portal» βάλ’ το στο onboarding call — τότε φεύγουν οι κωδικοί.');
    return;
  }
  if (t.closest('[data-cgstart]')) { // στάδιο Onboarding → email έναρξης στο lead
    const b = t.closest('[data-cgstart]'), tr = b.closest('tr[data-cg]'), l = tr && S.cgLeads.find((x) => x.id === tr.dataset.cg); if (!l) return;
    if (!l.email) { toast('Δεν υπάρχει email σε αυτό το lead.'); return; }
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Σίγουρα; → ' + l.email; setTimeout(() => { b.dataset.sure = ''; b.textContent = '✉ Email έναρξης'; }, 3500); return; }
    b.disabled = true;
    try { await sendEmail(gcalClient(), { to: l.email, ...startEmail({ clinicName: '', callAt: l.onb1At ? cgOnbText(l.onb1At) : '' }) }); await cgPatchLead(l.id, { startMailAt: new Date().toISOString() }); toast('Το email έναρξης στάλθηκε στο ' + l.email + ' ✓'); }
    catch (err) { toast('Δεν στάλθηκε: ' + err.message); b.disabled = false; b.dataset.sure = ''; b.textContent = '✉ Email έναρξης'; }
    return;
  }
  if (t.id === 'cgBtnLead') { $('cgLeadForm').hidden = !$('cgLeadForm').hidden; if (!$('cgLeadForm').hidden) $('cgl_name').focus(); return; }
  if (t.id === 'cgCancelLead') { $('cgLeadForm').hidden = true; return; }
  if (t.id === 'cgBtnFin') { $('cgFinForm').hidden = !$('cgFinForm').hidden; if (!$('cgFinForm').hidden) { cgFillCats(); if (!$('cgf_date').value) $('cgf_date').value = todayISO(); } return; }
  if (t.id === 'cgCancelFin') { $('cgFinForm').hidden = true; return; }
  if (t.id === 'cgBtnMeta') { toast('Ενημέρωση δαπάνης από Meta…'); await cgMetaSync(true); toast(cgMetaErr ? 'Meta: ' + cgMetaErr : 'Η δαπάνη Meta ενημερώθηκε ✓'); return; }
  if (t.id === 'cgSaveLead') {
    const name = $('cgl_name').value.trim(); if (!name) { toast('Γράψε όνομα.'); return; }
    const now = new Date().toISOString();
    try {
      const row = await data.create('cg_leads', { name, phone: $('cgl_phone').value.trim(), email: $('cgl_email').value.trim(), source: $('cgl_source').value.trim() || 'χειροκίνητα', status: 'neo', amount: 0, notes: '', createdAt: now, updatedAt: now }, 'cg-m' + uid());
      S.cgLeads.unshift(row); ['cgl_name', 'cgl_phone', 'cgl_email', 'cgl_source'].forEach((i) => { $(i).value = ''; }); $('cgLeadForm').hidden = true; renderAll();
    } catch (err) { toast('Δεν αποθηκεύτηκε: ' + err.message); }
    return;
  }
  if (t.id === 'cgSaveFin') {
    const amount = parseNum($('cgf_amount').value); if (!(amount > 0)) { toast('Γράψε ποσό.'); return; }
    try {
      const row = await data.create('cg_finance', { date: $('cgf_date').value || todayISO(), kind: $('cgf_kind').value, category: $('cgf_cat').value, description: $('cgf_desc').value.trim(), amount }, 'cgf-' + uid());
      S.cgFin.unshift(row); $('cgf_amount').value = ''; $('cgf_desc').value = ''; $('cgFinForm').hidden = true; renderAll();
    } catch (err) { toast('Δεν αποθηκεύτηκε: ' + err.message); }
    return;
  }
  const meet = t.closest('[data-cgmeet]');
  if (meet) { const l = S.cgLeads.find((x) => x.id === meet.closest('tr').dataset.cg); if (l) cgOpenMeeting(l); return; }
  const del = t.closest('[data-cgdel]'); const fdel = t.closest('[data-cgfdel]');
  if (del) {
    const id = del.closest('tr').dataset.cg; const l = S.cgLeads.find((x) => x.id === id);
    if (!l || !confirm(`Να σβηστεί το lead «${l.name}»;`)) return;
    try { await data.remove('cg_leads', id); S.cgLeads = S.cgLeads.filter((x) => x.id !== id); renderAll(); } catch (err) { toast('Δεν σβήστηκε: ' + err.message); }
  } else if (fdel) {
    const id = fdel.closest('tr').dataset.cgf;
    if (!confirm('Να σβηστεί η εγγραφή;')) return;
    try { await data.remove('cg_finance', id); S.cgFin = S.cgFin.filter((x) => x.id !== id); renderAll(); } catch (err) { toast('Δεν σβήστηκε: ' + err.message); }
  }
});

/* ============ GOALS + πρωινό παράθυρο (5/12/2026) ============
   Η ομάδα έχει κοινό λογαριασμό → κάθε συσκευή δηλώνει μία φορά ποιος τη χρησιμοποιεί (Απόστολος / Πέτρος).
   daily_log: μία γραμμή ανά μέρα και άτομο — άνοιγμα πρωινού παραθύρου, διάβασμα του document, gym, ώρες ύπνου. */
const PEOPLE = { apostolos: ['Απόστολος', 'Απόστολε'], petros: ['Πέτρος', 'Πέτρο'] };
const MORNING_DOC = 'https://docs.google.com/document/d/1VMf7umAJ31oB5eAHr4IebEpY-Z5ZQ-Ocm5bQbh0xk-Q/edit?tab=t.0';
const GOAL1 = { title: 'GOAL 1', label: '20.000 € cash collected · Δεκέμβριος 2026', month: '2026-12', target: 20000 };
let whoAmI = '';
try { whoAmI = localStorage.getItem('astra-who') || ''; } catch { /* storage blocked */ }
if (!PEOPLE[whoAmI]) whoAmI = '';
function setWho(w) { whoAmI = PEOPLE[w] ? w : ''; try { localStorage.setItem('astra-who', whoAmI); } catch { /* storage blocked */ } }
const dlogRow = (day, who) => (S.dlog || []).find((r) => r.id === day + '|' + who);
async function dlogSet(day, who, patch) {
  const id = day + '|' + who, ex = dlogRow(day, who), body = { ...patch, updatedAt: new Date().toISOString() };
  if (ex) { Object.assign(ex, body); await data.update('daily_log', id, body); return; }
  S.dlog = S.dlog || [];
  const local = { id, day, who, ...body }; S.dlog.unshift(local);
  try { await data.create('daily_log', { day, who, ...body }, id); }
  catch { await data.update('daily_log', id, body); } // την έφτιαξε στο μεταξύ άλλη συσκευή
}
const hm = (iso) => new Date(iso).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false });
/* Κλεισμένες πωλήσεις από τα astra leads (στάδιο Onboarding / Πελάτης με «Αξία πώλησης») που ΔΕΝ έχουν ακόμη καρτέλα κλινικής με συμφωνία —
   για να μετράνε στο Goal από τη στιγμή που κλείνουν, χωρίς να μετρηθούν δύο φορές όταν φτιαχτεί η καρτέλα (7/12/2026: Σπυριδάκη 1.000 €). */
const cgDealsIn = (mk) => S.cgLeads.filter((l) => cgIsWon(l) && +l.amount > 0 && cgWonMonth(l) === mk && !(cgClinicOf(l) && hasDeal(cgClinicOf(l))));
const cgDealsValue = (mk) => +cgDealsIn(mk).reduce((s, l) => s + +l.amount, 0).toFixed(2);
function goal1Now() { // 16/12/2026: ο στόχος μετράει CASH COLLECTED από συμφωνίες (δόσεις που εισπράχθηκαν) + αμοιβές ολοκληρωμένων ραντεβού του μήνα, όχι κλεισμένες συμφωνίες
  const mk = GOAL1.month, inM = (d) => String(d || '').slice(0, 7) === mk;
  const cl = clinicEarnings(mk).fees || 0, // αμοιβές από ραντεβού που ολοκληρώθηκαν μέσα στον μήνα (καθαρό ποσό, χωρίς να αφαιρείται διαφήμιση)
    cg = +S.clinics.filter(hasDeal).reduce((s, c) => s + dealInst(c).filter((i) => inM(i.paidAt)).reduce((t, i) => t + i.amount, 0), 0).toFixed(2); // δόσεις συμφωνιών που εισπράχθηκαν τον μήνα
  const got = +(cl + cg).toFixed(2), last = new Date(+GOAL1.month.slice(0, 4), +GOAL1.month.slice(5, 7), 0).getDate();
  const t = todayISO(), inMonth = t.slice(0, 7) === GOAL1.month, daysLeft = inMonth ? last - +t.slice(8, 10) + 1 : (t.slice(0, 7) < GOAL1.month ? last : 0);
  return { cl, cg, got, pct: Math.max(0, Math.min(100, (100 * got) / GOAL1.target)), left: Math.max(0, GOAL1.target - got), daysLeft };
}
/* Goal 2: 50.000 € τζίρος τον Ιανουάριο 2027 — κλειδωμένο μέχρι να βγει το Goal 1. */
const GOAL2 = { title: 'GOAL 2', label: '50.000 € · Ιανουάριος 2027', month: '2027-01', target: 50000 };
function goal2HTML(g1) {
  if (g1.got < GOAL1.target) return `<div class="card goalcard locked"><div class="gtop"><div><div class="glb">🔒 ${GOAL2.title} · κλειδωμένο</div><div class="gname">${GOAL2.label}</div></div></div>
    <div class="goalbar"><i style="width:0;min-width:0"></i></div>
    <div class="gmeta">Ξεκλειδώνει όταν βγουν τα ${eur(GOAL1.target)} του Goal 1 — μένουν <b>${eur(g1.left)}</b>.</div></div>`;
  const mk = GOAL2.month, got = +((clinicEarnings(mk).fees || 0) + dealsValue(mk) + cgDealsValue(mk)).toFixed(2);
  const g = { got, pct: Math.max(0, Math.min(100, (100 * got) / GOAL2.target)), left: Math.max(0, GOAL2.target - got) };
  return `<div class="card goalcard"><div class="gtop"><div><div class="glb">🔓 ${GOAL2.title}</div><div class="gname">${GOAL2.label}</div></div><div class="gnum"><b>${eur(g.got)}</b><span>${mLabel(mk)} · από ${eur(GOAL2.target)} · ${g.pct.toFixed(1)}%</span></div></div>
    ${goalBarHTML(g)}<div class="gmeta">${g.left ? `Μένουν <b>${eur(g.left)}</b>.` : '<b>Βγήκε! 🎉</b>'}</div></div>`;
}
function goalBarHTML(g) { return `<div class="goalbar"><i style="width:${g.pct.toFixed(1)}%"></i></div>`; }
/* --- πρωινό παράθυρο --- */
function maybeBrief() {
  return; // 12/12/2026: το πρωινό παράθυρο καταργήθηκε (οδηγία χρήστη)
  if (isCaller()) return;
  if (!whoAmI) { // άγνωστη συσκευή: αν έχουν ήδη ανοίξει το document και οι δύο σήμερα, δεν ανοίγει τίποτα (ούτε η ερώτηση «ποιος είσαι»)
    if (Object.keys(PEOPLE).every((w) => (dlogRow(todayISO(), w) || {}).docReadAt)) return;
    renderBrief(); $('briefModal').hidden = false; return;
  }
  const row = dlogRow(todayISO(), whoAmI);
  if (row && row.docReadAt) return; // ξαναβγαίνει σε κάθε άνοιγμα μέχρι να πατηθεί το document της ημέρας (οδηγία 5/12/2026)
  renderBrief(); $('briefModal').hidden = false;
  if (!(row && row.briefSeenAt)) dlogSet(todayISO(), whoAmI, { briefSeenAt: new Date().toISOString() }).catch(() => { /* δευτερεύον */ });
}
function renderBrief() {
  const el = $('briefBody');
  if (!whoAmI) {
    el.innerHTML = `<h3 id="briefTitle" class="bh">Ποιος είσαι;</h3><p class="bsub">Ρωτάω μία φορά σε αυτή τη συσκευή, για να ξέρω ποιος διάβασε το document και ποιος γράφει gym / ύπνο.</p>
      <div class="bwho">${Object.entries(PEOPLE).map(([k, v]) => `<button type="button" class="lcbtn call" data-who="${k}">${v[0]}</button>`).join('')}</div>`;
    return;
  }
  const t = todayISO(), mk = t.slice(0, 7), row = dlogRow(t, whoAmI) || {};
  loadGcalMonth(mk);
  const gc = gcalCache[mk];
  const evs = Array.isArray(gc) ? gc.filter((ev) => ev.date === t) : null;
  const meet = evs ? (evs.length ? evs.map((ev) => `<div class="brow"><span class="mono">${ev.start ? ev.start + (ev.end ? '–' + ev.end : '') : 'όλη μέρα'}</span><span>${esc(ev.title)}</span></div>`).join('') : '<div class="bnone">Κανένα meeting σήμερα.</div>')
    : `<div class="bnone">${gc === 'loading' ? 'Φόρτωση ημερολογίου…' : 'Το ημερολόγιο δεν είναι συνδεδεμένο σε αυτή τη συσκευή — δες την καρτέλα Ημερολόγιο.'}</div>`;
  const wl = workLeads(), nNew = wl.filter((l) => l.status === 'neo').length, nCall = wl.filter((l) => dueLead(l) || noDate(l)).length, nAppt = wl.filter((l) => isTodayAppt(l) && l.status === 'rv').length, nCg = S.cgLeads.filter((l) => l.status === 'neo').length;
  const g = goal1Now();
  el.innerHTML = `<h3 id="briefTitle" class="bh">Καλημέρα, ${PEOPLE[whoAmI][1]}</h3>
    <p class="bsub">${new Date().toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    <a class="bdoc${row.docReadAt ? ' done' : ''}" id="briefDoc" href="${MORNING_DOC}" target="_blank" rel="noopener"><b>📄 Το document της ημέρας</b><span>${row.docReadAt ? '✓ Το άνοιξες στις ' + hm(row.docReadAt) : 'Διάβασέ το πριν ξεκινήσεις — πάτα για άνοιγμα'}</span></a>
    <h4 class="bsec">Meetings σήμερα${evs && evs.length ? ` · ${evs.length}` : ''}</h4>${meet}
    <h4 class="bsec">Η μέρα με μια ματιά</h4>
    <div class="btiles">
      <button type="button" data-bgo="leads"><b class="${nNew ? 'hot' : ''}">${nNew}</b><span>νέα leads</span></button>
      <button type="button" data-bgo="leads"><b>${nCall}</b><span>τηλεφωνήματα</span></button>
      <button type="button" data-bgo="leads"><b>${nAppt}</b><span>ραντεβού κλινικών</span></button>
      <button type="button" data-bgo="clinicgrowth"><b class="${nCg ? 'hot' : ''}">${nCg}</b><span>νέα astra leads</span></button>
    </div>
    <button type="button" class="bgoal" data-bgo="goals"><span><b>${GOAL1.title}</b> · ${GOAL1.label}</span><span class="mono">${eur(g.got)} · ${g.pct.toFixed(1)}%</span>${goalBarHTML(g)}</button>`;
}
async function markDocRead() {
  if (!whoAmI) return;
  const t = todayISO(), row = dlogRow(t, whoAmI);
  if (row && row.docReadAt) return; // η πρώτη φορά της ημέρας μετράει
  try { await dlogSet(t, whoAmI, { docReadAt: new Date().toISOString() }); } catch (err) { toast('Δεν καταγράφηκε: ' + err.message); }
  if (!$('briefModal').hidden) renderBrief();
  if (activeTab === 'goals') renderGoals();
}
$('briefClose').onclick = () => { $('briefModal').hidden = true; };
$('briefModal').addEventListener('click', (e) => {
  if (e.target === $('briefModal') && whoAmI) { $('briefModal').hidden = true; return; }
  const w = e.target.closest('[data-who]');
  if (w) { setWho(w.dataset.who); $('briefModal').hidden = true; maybeBrief(); if (activeTab === 'goals') renderGoals(); return; }
  if (e.target.closest('#briefDoc')) { markDocRead(); return; } // το link ανοίγει κανονικά σε νέα καρτέλα
  const go = e.target.closest('[data-bgo]');
  if (go) { $('briefModal').hidden = true; showTab(go.dataset.bgo); }
});
/* --- καρτέλα GOALS --- */
let goalDay = '';
function renderGoals() {
  const el = $('goalsBody'), t = todayISO();
  if (!goalDay || goalDay > t) goalDay = t;
  const g = goal1Now();
  const goal = `<div class="card goalcard"><div class="gtop"><div><div class="glb">${GOAL1.title}</div><div class="gname">${GOAL1.label}</div></div><div class="gnum"><b>${eur(g.got)}</b><span>από ${eur(GOAL1.target)} · ${g.pct.toFixed(1)}%</span></div></div>
    ${goalBarHTML(g)}
    <div class="gmeta">${g.left ? '' : '<b>Βγήκε! 🎉</b> '}Μένουν <b>${eur(g.left)}</b>${g.daysLeft ? ` σε <b>${g.daysLeft}</b> ${g.daysLeft === 1 ? 'μέρα' : 'μέρες'} · χρειάζονται <b>${eur(g.left / g.daysLeft)}</b> τη μέρα` : ''}</div>
    <div class="gmeta soft">Μετράει: δόσεις συμφωνιών που εισπράχθηκαν μέσα στον μήνα ${eur(g.cg)} + αμοιβές από ραντεβού που ολοκληρώθηκαν ${eur(g.cl)}.</div></div>`;
  el.innerHTML = goal + goal2HTML(g); // 12/12/2026: μόνο οι χρηματικοί στόχοι· χωρίς check-in/ιστορικό (οδηγία χρήστη)
  return;
  if (!whoAmI) {
    el.innerHTML = goal + goal2HTML(g) + `<div class="card gcheck"><h3>Ποιος είσαι;</h3><div class="bwho">${Object.entries(PEOPLE).map(([k, v]) => `<button type="button" class="lcbtn call" data-who="${k}">${v[0]}</button>`).join('')}</div></div>`;
    return;
  }
  const row = dlogRow(goalDay, whoAmI) || {};
  const dl = (d) => new Date(d + 'T12:00:00').toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' });
  const sleepOpts = ['<option value="">—</option>'].concat(Array.from({ length: 17 }, (_, i) => 3 + i * 0.5).map((h) => `<option value="${h}"${+row.sleepHours === h ? ' selected' : ''}>${String(h).replace('.', ',')} ώρες</option>`)).join('');
  const check = `<div class="card gcheck">
    <div class="ghead"><h3>Check-in · ${PEOPLE[whoAmI][0]}</h3><button type="button" class="btn small" data-gact="switch">αλλαγή ατόμου</button><input type="date" id="goalDay" value="${goalDay}" max="${t}" aria-label="Ημέρα"></div>
    <div class="grow"><div><b>📄 Document της ημέρας</b><span>${row.docReadAt ? '✓ Ανοίχτηκε στις ' + hm(row.docReadAt) : (goalDay === t ? 'Δεν το άνοιξες ακόμη σήμερα' : 'Δεν ανοίχτηκε')}</span></div>${goalDay === t ? `<a class="lcbtn${row.docReadAt ? '' : ' call'}" id="goalDoc" href="${MORNING_DOC}" target="_blank" rel="noopener">Άνοιγμα</a>` : ''}</div>
    <div class="grow"><div><b>🏋 Gym</b><span>${row.gym === true ? 'Έγινε' : row.gym === false ? 'Δεν έγινε' : 'Δεν έχει γραφτεί'}</span></div><span class="gbtns"><button type="button" class="lcbtn${row.gym === true ? ' ok' : ''}" data-gact="gym1">Ναι</button><button type="button" class="lcbtn${row.gym === false ? ' danger' : ''}" data-gact="gym0">Όχι</button></span></div>
    <div class="grow"><div><b>😴 Ύπνος</b><span>${row.sleepHours ? 'Κοιμήθηκες ' + String(+row.sleepHours).replace('.', ',') + ' ώρες' : 'Πόσες ώρες κοιμήθηκες;'}</span></div><select id="goalSleep" aria-label="Ώρες ύπνου">${sleepOpts}</select></div></div>`;
  const days = Array.from({ length: 14 }, (_, i) => addDays(-i));
  const cell = (d, w) => { const r = dlogRow(d, w) || {}; return `<td class="gc">${r.docReadAt ? `<span class="gy" title="${hm(r.docReadAt)}">✓</span>` : '<span class="gn">·</span>'}</td><td class="gc">${r.gym === true ? '<span class="gy">✓</span>' : r.gym === false ? '<span class="gx">✕</span>' : '<span class="gn">·</span>'}</td><td class="gc mono">${r.sleepHours ? String(+r.sleepHours).replace('.', ',') : '<span class="gn">·</span>'}</td>`; };
  const who = Object.keys(PEOPLE);
  const sum = (w) => { const rs = (S.dlog || []).filter((r) => r.who === w && String(r.day).slice(0, 7) === t.slice(0, 7)); const sl = rs.filter((r) => +r.sleepHours); return `<td class="gc"><b>${rs.filter((r) => r.docReadAt).length}</b></td><td class="gc"><b>${rs.filter((r) => r.gym === true).length}</b></td><td class="gc mono"><b>${sl.length ? (sl.reduce((s, r) => s + +r.sleepHours, 0) / sl.length).toFixed(1).replace('.', ',') : '—'}</b></td>`; };
  const hist = `<h3 class="sectionhead">Ιστορικό 14 ημερών</h3><div class="card tablewrap"><table class="gtable"><thead><tr><th rowspan="2">Ημέρα</th>${who.map((w) => `<th colspan="3" class="gc">${PEOPLE[w][0]}</th>`).join('')}</tr><tr>${who.map(() => '<th class="gc" title="Document">📄</th><th class="gc" title="Gym">🏋</th><th class="gc" title="Ώρες ύπνου">😴</th>').join('')}</tr></thead><tbody>
    ${days.map((d) => `<tr${d === t ? ' class="gtoday"' : ''}><td style="white-space:nowrap">${dl(d)}${d === t ? ' · σήμερα' : ''}</td>${who.map((w) => cell(d, w)).join('')}</tr>`).join('')}
    <tr class="gsum"><td><b>${mLabel(t.slice(0, 7))}</b> · σύνολο / μ.ό. ύπνου</td>${who.map(sum).join('')}</tr></tbody></table></div>`;
  el.innerHTML = goal + goal2HTML(g) + check + hist;
}
$('goalsBody').addEventListener('click', async (e) => {
  const w = e.target.closest('[data-who]'); if (w) { setWho(w.dataset.who); renderGoals(); return; }
  if (e.target.closest('#goalDoc')) { markDocRead(); return; }
  const a = e.target.closest('[data-gact]'); if (!a) return;
  if (a.dataset.gact === 'switch') { setWho(''); renderGoals(); return; }
  const cur = (dlogRow(goalDay, whoAmI) || {}).gym, v = a.dataset.gact === 'gym1';
  try { await dlogSet(goalDay, whoAmI, { gym: cur === v ? null : v }); } catch (err) { toast('Δεν αποθηκεύτηκε: ' + err.message); }
  renderGoals();
});
$('goalsBody').addEventListener('change', async (e) => {
  if (e.target.id === 'goalDay') { goalDay = e.target.value || todayISO(); renderGoals(); return; }
  if (e.target.id === 'goalSleep') {
    try { await dlogSet(goalDay, whoAmI, { sleepHours: e.target.value ? +e.target.value : null }); toast('Ο ύπνος γράφτηκε.'); } catch (err) { toast('Δεν αποθηκεύτηκε: ' + err.message); }
    renderGoals();
  }
});
/* ============ Video ads: vault ιδεών + επιλογή ανά κλινική (11/12/2026) ============ */
/* Επιλογές στο settings.video_vault (JSON {clinicId: [ideaId,…]}), κοινές για όλη την ομάδα. */
let videoFilter = { clinic: '', q: '', onlyPicked: false };
function videoPicks() { try { return JSON.parse(SET().videoVault || '{}') || {}; } catch { return {}; } }
function videoClinics() { return (S.clinics || []).filter((c) => c.status === 'active' && !/^demo\b/i.test(String(c.name || ''))).sort((a, b) => String(a.name).localeCompare(String(b.name), 'el')); }
function renderVideoAds() {
  const el = $('videoBody'); if (!el) return;
  const picks = videoPicks(), cl = videoClinics();
  const byId = Object.fromEntries(VIDEO_IDEAS.map((i) => [i.id, i]));
  const f = videoFilter, q = f.q.trim().toLowerCase();
  const shown = VIDEO_IDEAS.filter((i) => {
    if (q && !(i.id + ' ' + i.title + ' ' + i.line + ' ' + i.fit + ' ' + i.who).toLowerCase().includes(q)) return false;
    if (f.onlyPicked && f.clinic && !(picks[f.clinic] || []).includes(i.id)) return false;
    return true;
  });
  const rules = `<div class="card vrules"><b>Κανόνες για κάθε video</b><ul>
    <li>Hook στα πρώτα 2″· κείμενα μέσα στις ασφαλείς ζώνες της Meta (9:16: y 270–1250 px), ποτέ πάνω σε πρόσωπα.</li>
    <li>Πάντα 9:16 και 4:5· στατική εκδοχή όπου γράφει «στατικό».</li>
    <li>Όχι «ιατρείο» στις διαφημίσεις. Ιδέες μηχανημάτων (Δ) και σκούρου δέρματος (Α5) μόνο αν το επιβεβαιώσει η κλινική.</li>
    <li>Testimonials / before-after μόνο με γραπτή άδεια· όλα εγκρίνονται από την κλινική πριν ανέβουν.</li>
    <li>Ανά ad set 8–12 δημιουργικά (~60 % στατικά / 40 % video), νέο πακέτο κάθε 2–3 εβδομάδες.</li></ul></div>`;
  const bar = `<div class="vbar">
    <select id="vClinic" aria-label="Κλινική"><option value="">Όλες οι κλινικές</option>${cl.map((c) => `<option value="${esc(c.id)}"${c.id === f.clinic ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <label style="font-size:13.5px"><input type="checkbox" id="vOnly"${f.onlyPicked ? ' checked' : ''}${f.clinic ? '' : ' disabled'}> μόνο τα επιλεγμένα</label>
    <input type="search" id="vQ" placeholder="Αναζήτηση (π.χ. πόνος, φοιτήτριες)" value="${esc(f.q)}" style="flex:1;min-width:200px">
    <span class="soft" style="font-size:13px">${shown.length} / ${VIDEO_IDEAS.length} ιδέες</span></div>`;
  const sumRows = cl.filter((c) => (picks[c.id] || []).some((x) => byId[x])).map((c) => { const ids = (picks[c.id] || []).filter((x) => byId[x]); return `<tr><td><b>${esc(c.name)}</b></td><td>${ids.length ? ids.map((x) => `${esc(x)} ${esc(byId[x].title)}`).join('<br>') : '<span class="soft">—</span>'}</td></tr>`; }).join('');
  const sum = `<h3 class="sectionhead">Επιλογές ανά κλινική</h3><div class="card tablewrap">${sumRows ? `<table class="vsum">${sumRows}</table>` : '<p class="soft" style="padding:12px 16px;margin:0">Δεν έχει επιλεγεί ακόμη τίποτα· πάτα το όνομα μιας κλινικής κάτω από μια ιδέα.</p>'}</div>`;
  let lastCat = '', cards = '';
  for (const i of shown) {
    if (i.cat !== lastCat) { cards += `<h3 class="vcat">${esc(i.cat)}</h3><p class="vcatd">${esc(VIDEO_CATS[i.cat] || '')}</p>`; lastCat = i.cat; }
    const who = f.clinic ? cl.filter((c) => c.id === f.clinic) : cl;
    cards += `<div class="card vcard"><div class="vhd"><span class="vid">${esc(i.id)}</span><h3>${esc(i.title)}</h3></div>
      <p class="vhook">${esc(i.line)}</p>
      <div class="vgrid"><div><b>Δομή</b><ol>${i.beats.map((b) => `<li>${esc(b)}</li>`).join('')}</ol></div>
      <div><p><b>Στην κάμερα:</b> ${esc(i.who)}</p><p><b>Μορφή:</b> ${esc(i.fmt)}</p><p><b>Τι χρειάζεται:</b> ${esc(i.needs)}</p><p><b>Ταιριάζει σε:</b> ${esc(i.fit)}</p><p><b>Εποχή:</b> ${esc(i.season)}</p></div></div>
      <div class="vpick"><b>Για:</b> ${who.map((c) => `<button type="button" data-vpick="${esc(c.id)}|${esc(i.id)}" class="${(picks[c.id] || []).includes(i.id) ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div></div>`;
  }
  el.innerHTML = rules + bar + sum + (cards || '<p class="soft">Καμία ιδέα με αυτά τα φίλτρα.</p>');
}
$('videoBody').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-vpick]'); if (!b) return;
  const [cid, iid] = b.dataset.vpick.split('|');
  const picks = videoPicks(), cur = new Set(picks[cid] || []);
  cur.has(iid) ? cur.delete(iid) : cur.add(iid);
  if (cur.size) picks[cid] = [...cur].sort((a, z) => VIDEO_IDEAS.findIndex((x) => x.id === a) - VIDEO_IDEAS.findIndex((x) => x.id === z)); else delete picks[cid];
  await saveSetting({ videoVault: JSON.stringify(picks) });
  renderVideoAds();
});
$('videoBody').addEventListener('change', (e) => {
  if (e.target.id === 'vClinic') { videoFilter.clinic = e.target.value; if (!videoFilter.clinic) videoFilter.onlyPicked = false; renderVideoAds(); }
  if (e.target.id === 'vOnly') { videoFilter.onlyPicked = e.target.checked; renderVideoAds(); }
});
$('videoBody').addEventListener('input', (e) => {
  if (e.target.id !== 'vQ') return;
  videoFilter.q = e.target.value; const pos = e.target.selectionStart;
  renderVideoAds(); const n = $('vQ'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
});
function renderAll() {
  updateTodayBadge(); updateCGBadge();
  if (activeTab === 'clinic') { renderClinicView(); return; }
  if (activeTab === 'today') renderToday();
  if (activeTab === 'tasks') renderTasks();
  if (activeTab === 'overview') renderOverview();
  if (activeTab === 'clinics') renderClinics();
  if (activeTab === 'leads') renderLeads();
  if (activeTab === 'calls') renderCallStats();
  if (activeTab === 'calendar') renderCalendar();
  if (activeTab === 'campaigns') { renderCamps(); renderCreatives(); }
  if (activeTab === 'finance') renderFin();
  if (activeTab === 'clinicgrowth') renderCG();
  if (activeTab === 'pipeline') renderPipeline();
  if (activeTab === 'goals') renderGoals();
  if (activeTab === 'videoads') renderVideoAds();
  if (activeTab === 'reports') { renderReport(); renderStatsArchive(); }
  if (activeTab === 'settings') renderSettings();
}
$('btnRefresh').onclick = refresh;
/* Σε cloud mode, ήπιο auto-refresh για να βλέπει η ομάδα τις αλλαγές των άλλων. */
if (CONFIG.backend === 'supabase') setInterval(refresh, 60_000);

initPipeline({ S, data, toast, esc, $ });
initTab();
renderAll();
refresh();

/* ---- Αλλαγή κωδικού ---- */
document.getElementById('pwSave').addEventListener('click', async () => {
  const a = document.getElementById('pw1').value, b = document.getElementById('pw2').value;
  const say = (m) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 4200); };
  if (a.length < 10 || !/[A-Za-zΑ-Ωα-ω]/.test(a) || !/\d/.test(a)) { say('Ο κωδικός θέλει τουλάχιστον 10 χαρακτήρες, με γράμματα και αριθμούς.'); return; }
  if (a !== b) { say('Οι δύο κωδικοί δεν ταιριάζουν.'); return; }
  try { await updatePassword(a); document.getElementById('pw1').value = ''; document.getElementById('pw2').value = ''; say('Ο κωδικός άλλαξε ✓'); }
  catch (e) { say(e.message); }
});
