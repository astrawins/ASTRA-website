// portal/portal.js — προβολή στατιστικών ΜΟΝΟ της κλινικής του συνδεδεμένου πελάτη.
// Η βάση (RLS) εγγυάται ότι βλέπει αποκλειστικά τα δικά του monthly_stats & campaigns.
import { currentSession, sessionRole, logout } from '/app/shared/auth.js';
import { rest, updatePassword, callFunction, getSession } from '/app/shared/supabase.js';
import { esc, eur, num, mLabel, nowMonth, todayISO, addDays } from '/app/shared/util.js';
import * as gcal from '/app/shared/gcal.js';
gcal.useClientAuth(); // ο πελάτης συνδέει το ΔΙΚΟ του Google Calendar (client-gcal-auth), όχι της ομάδας

if (!currentSession()) location.replace('/login/');
const role = sessionRole();
if (role.role !== 'client') location.replace('/portal/');
else document.documentElement.classList.add('authed');

document.getElementById('btnLogout').onclick = () => { logout(); location.href = '/login/'; };
document.getElementById('pClinic').textContent = role.clinicName || 'Η κλινική σας';

const toCamel = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), v]));

function delta(cur, prev) {
  if (prev == null || !(+prev)) return '';
  const d = Math.round(100 * ((+cur) - (+prev)) / (+prev));
  if (!isFinite(d) || d === 0) return '';
  return ` <span title="σε σχέση με το ίδιο διάστημα του προηγούμενου μήνα" class="${d > 0 ? 'up' : 'down'}" style="color:${d > 0 ? 'var(--good)' : 'var(--crit)'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}%</span>`;
}
function tile(lb, v, d) {
  return `<div class="tile"><div class="lb">${lb}</div><div class="v">${v}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`;
}

/* Μικρό grouped bar chart σε καθαρό SVG — μία κλίμακα, hover titles. */
function bars(labels, series, fmt) {
  const W = 560, H = 200, padL = 40, padR = 8, padT = 10, padB = 24;
  const iw = W - padL - padR, ih = H - padT - padB;
  const max = Math.max(1, ...series.flatMap((s) => s.vals));
  const p = Math.pow(10, Math.floor(Math.log10(max))); const d0 = max / p;
  const nice = (d0 <= 1 ? 1 : d0 <= 2 ? 2 : d0 <= 4 ? 4 : d0 <= 5 ? 5 : d0 <= 8 ? 8 : 10) * p;
  const y = (v) => padT + ih - (v / nice) * ih;
  const gw = iw / labels.length;
  const bw = Math.min(24, (gw - 10) / series.length);
  let grid = '', out = '', lab = '';
  for (let g = 0; g <= 4; g++) {
    const v = nice * g / 4; const yy = y(v);
    grid += `<line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="var(--hair2)"/><text x="${padL - 5}" y="${yy + 4}" text-anchor="end">${v >= 1000 ? (v / 1000) + 'k' : Math.round(v)}</text>`;
  }
  labels.forEach((m, i) => {
    const cx = padL + gw * i + gw / 2;
    lab += `<text x="${cx}" y="${H - 6}" text-anchor="middle">${esc(m)}</text>`;
    series.forEach((s, j) => {
      const v = s.vals[i];
      const x = cx - (series.length * bw + 2 * (series.length - 1)) / 2 + j * (bw + 2);
      out += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${Math.max(v > 0 ? 2 : 0, (v / nice) * ih)}" rx="3" fill="${s.color}"><title>${esc(m + ' · ' + s.name + ': ' + fmt(v))}</title></rect>`;
    });
  });
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img">${grid}${out}${lab}</svg>`;
}

/* Funnel πορείας: leads → ραντεβού → ήρθαν → ασθενείς */
function funnel(s) {
  const steps = [
    ['Ενδιαφερόμενοι', +s.leads, 'var(--c2)'],
    ['Ραντεβού', +s.rv, 'var(--chip-rv)'],
    ['Ήρθαν', +s.shows, 'var(--chip-show)'],
    ['Νέοι ασθενείς', +s.sales, 'var(--good)'],
  ];
  const max = Math.max(1, steps[0][1]);
  return `<div style="display:flex;flex-direction:column;gap:8px;padding:14px 16px">` + steps.map(([lb, v], i) => {
    const pct = steps[0][1] ? Math.round(100 * v / steps[0][1]) : 0;
    return `<div style="display:flex;align-items:center;gap:10px;font-size:12.5px">
      <span style="width:110px;color:var(--soft)">${lb}</span>
      <span style="flex:1;height:18px;background:var(--card2);border-radius:6px;overflow:hidden">
        <span style="display:block;height:100%;width:${Math.max(v > 0 ? 4 : 0, 100 * v / max)}%;background:${steps[i][2]};border-radius:6px"></span></span>
      <b class="mono" style="width:60px;text-align:right">${num(v)}</b>
      <span class="mono" style="width:44px;text-align:right;color:var(--soft)">${i ? pct + '%' : ''}</span>
    </div>`;
  }).join('') + '</div>';
}

/* Στάδια με λόγια πελάτη */
const P_STAGE = {
  neo: ['Νέα επικοινωνία', 'neo'], noans: ['Δεν απάντησε', 'noans'], epik: ['Σε επικοινωνία', 'epik'], think: ['Το σκέφτεται', 'epik'],
  rv: ['Ραντεβού κλεισμένο', 'rv'], noshow: ['Δεν ήρθε στο ραντεβού', 'lost'], cancel: ['Ακύρωσε το ραντεβού', 'lost'], show: ['Ήρθε στο ιατρείο', 'won'],
  won: ['Ήρθε στο ιατρείο', 'won'], lost: ['Δεν προχώρησε', 'lost'],
};
let pTab = 'stats';
let LEADS_ONLY = false, leadsOnlyInit = false;
let UPS = []; // upsells: ό,τι επιπλέον αγόρασαν οι ασθενείς που φέραμε (client_upsells)
/* Χωρίς αμοιβή ανά ραντεβού: «μόνο leads» και «πακέτο» (σταθερή συμφωνία, π.χ. τρίμηνο 3.000 €) — το ορίζει η ομάδα στην καρτέλα της κλινικής. */
const noFee = () => !!D.clinic && ['leads', 'package'].includes(D.clinic.billingModel);
let D = { stats: [], camps: [], leads: [] };
document.getElementById('pTabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ptab]'); if (!b) return;
  pTab = b.dataset.ptab;
  document.querySelectorAll('#pTabs button').forEach((x) => x.classList.toggle('on', x.dataset.ptab === pTab));
  renderRoot();
});

async function load() {
  const body = document.getElementById('pBody');
  let stats, camps, leads, bills = [], clinic = null, archive = [], noshows = null;
  try {
    [stats, camps, leads] = await Promise.all([
      rest('monthly_stats?select=*&order=month.desc&limit=24'),
      rest('campaigns?select=*&order=month.desc&limit=100'),
      rest('client_leads?select=*&order=created_time.desc&limit=500'),
    ]);
    /* Οφειλές: προαιρετικά — αν ο server δεν τα δίνει ακόμα, το tab απλώς δεν εμφανίζεται. */
    try {
      [bills, clinic] = await Promise.all([rest('billing?select=*&period=eq.week&order=period_start.desc&limit=60'), rest('client_clinic?select=*')]);
      clinic = clinic && clinic[0] ? toCamel(clinic[0]) : null;
    } catch { bills = []; clinic = null; }
    /* Αρχείο παλιών leads που κάλεσε η astra: προαιρετικό — χωρίς view ή χωρίς εγγραφές, το tab δεν εμφανίζεται. */
    try { archive = await rest('client_archive?select=*&order=created_time.desc.nullslast&limit=2000'); } catch { archive = []; }
    /* Ποιοι δεν ήρθαν / ακύρωσαν και πότε (ιστορικό): προαιρετικό — χωρίς το view πέφτουμε στο τωρινό στάδιο των leads. */
    try { noshows = await rest('client_noshows?select=*&order=at.desc&limit=1000'); } catch { noshows = null; }
    try { UPS = (await rest('client_upsells?select=*&order=sale_date.desc,created_at.desc&limit=1000')).map(toCamel); } catch { UPS = []; }
  } catch (e) {
    if (String(e.message).includes('session')) { location.href = '/login/'; return; }
    body.innerHTML = '<div class="card empty">Πρόβλημα φόρτωσης: ' + esc(e.message) + '</div>';
    return;
  }
  stats = stats.map(toCamel); camps = camps.map(toCamel);
  D = { stats, camps, leads: leads.map(toCamel), bills: (bills || []).map(toCamel), clinic, archive: (archive || []).map(toCamel).filter((r) => !String(r.source || '').startsWith('rebook')), rebooks: (archive || []).map(toCamel).filter((r) => String(r.source || '').startsWith('rebook')), noshows: Array.isArray(noshows) ? noshows.map(toCamel) : null };
  document.getElementById('archiveTab').hidden = !D.archive.length;
  document.getElementById('rebooksTab').hidden = !D.rebooks.length;
  const open = D.bills.filter((b) => (b.payStatus || 'pending') !== 'paid').length;
  document.getElementById('billsTab').hidden = !clinic || clinic.billingModel === 'package';
  if (clinic && clinic.billingModel === 'package' && pTab === 'bills') pTab = 'stats';
  /* Κλινική «μόνο leads» (billing_model = 'leads'): η γραμματεία διαχειρίζεται η ίδια τα leads — Στατιστικά Meta χωρίς αμοιβή/οφειλές astra. */
  LEADS_ONLY = !!(clinic && clinic.billingModel === 'leads');
  if (LEADS_ONLY) {
    ['appts', 'journey', 'bills'].forEach((t) => { const b = document.querySelector(`#pTabs [data-ptab="${t}"]`); if (b) b.hidden = true; });
    const lt = document.getElementById('leadsTab'); lt.hidden = false;
    lt.parentNode.insertBefore(lt, document.querySelector('#pTabs [data-ptab="stats"]')); // Leads πρώτο tab
    if (!leadsOnlyInit) { leadsOnlyInit = true; if (pTab === 'stats') pTab = 'leads'; } // πρώτη φόρτωση → Leads· μετά μένει όπου είναι
    if (['appts', 'journey', 'bills'].includes(pTab)) pTab = 'leads';
    document.querySelectorAll('#pTabs button').forEach((x) => x.classList.toggle('on', x.dataset.ptab === pTab));
    const nb = document.getElementById('newBadge'); const nn = D.leads.filter((l) => l.status === 'neo').length;
    nb.textContent = nn; nb.style.display = nn ? '' : 'none';
    document.title = 'Leads — ' + (role.clinicName || 'Astra');
  }
  const bb = document.getElementById('billBadge'); bb.textContent = open; bb.style.display = open ? '' : 'none';
  startTabSetup();
  const pend = D.leads.filter((l) => l.status === 'rv').length;
  const bd = document.getElementById('apptBadge');
  bd.textContent = pend; bd.style.display = pend ? '' : 'none';
  renderRoot();
}

/* Τρέχων μήνας ΖΩΝΤΑΝΑ από τα leads/καμπάνιες (ώστε το «Έγινε» να φαίνεται αμέσως)· η αμοιβή astra από τις
   εκκαθαρίσεις του μήνα + την εκτίμηση της τρέχουσας εβδομάδας. Έσοδα = ό,τι πλήρωσαν όσοι ήρθαν ή πήραν πακέτο. */
function liveMonth(mk, base) {
  const inM = (d) => String(d || '').slice(0, 7) === mk;
  const ls = D.leads.filter((l) => inM(l.createdTime));
  const paying = D.leads.filter((l) => ['show', 'won'].includes(l.status) && (+l.amount || 0) > 0 && inM(l.saleDate || l.attendedAt || l.createdTime));
  const revenue = paying.reduce((s, l) => s + (+l.amount || 0), 0);
  const cps = D.camps.filter((x) => x.month === mk);
  const spend = cps.length ? cps.reduce((s, x) => s + (+x.spend || 0), 0) : (base ? +base.spend || 0 : 0);
  const est = currentWeekEstimate();
  const agencyIncome = D.bills.filter((b) => inM(b.periodEnd)).reduce((s, b) => s + (+b.total || 0), 0) + (est ? est.net : 0);
  const rv = ls.filter((l) => ['rv', 'show', 'won'].includes(l.status) || !!l.attendedAt).length; // + όσοι ήρθαν χωρίς αγορά
  return { ...(base || {}), month: mk, leads: ls.length, rv, shows: ls.filter((l) => ['show', 'won'].includes(l.status) || !!l.attendedAt).length, // ήρθαν = και όσοι ήρθαν χωρίς αγορά (Χαμένο με ημερομηνία προσέλευσης)
    sales: D.leads.filter((l) => l.status === 'won' && inM(l.saleDate || l.createdTime)).length,
    impressions: cps.length ? cps.reduce((s, x) => s + (+x.impressions || 0), 0) : (base ? +base.impressions || 0 : 0),
    clicks: cps.length ? cps.reduce((s, x) => s + (+x.clicks || 0), 0) : (base ? +base.clicks || 0 : 0),
    revenue: +revenue.toFixed(2), spend: +spend.toFixed(2), cpl: ls.length && spend ? spend / ls.length : 0, roas: spend > 0 ? revenue / spend : 0,
    agencyIncome: +agencyIncome.toFixed(2) };
}
/* Κέρδος κλινικής (χωρίς ΦΠΑ): έσοδα νέων ασθενών ÷ 1,24 − διαφημιστική δαπάνη − αμοιβή astra. */
const netRev = (s) => (+s.revenue || 0) / 1.24;
const profitOf = (s) => +(netRev(s) - (+s.spend || 0) - (+s.agencyIncome || 0)).toFixed(2);
const profitColor = (p) => (p >= 0 ? 'var(--good)' : 'inherit'); // αρνητικό κέρδος δεν δείχνεται πράσινο
const roiOf = (s) => { const cost = (+s.spend || 0) + (+s.agencyIncome || 0); return cost > 0 ? profitOf(s) / cost : 0; };
function profitBlock(list, title) {
  const rev = list.reduce((a, s) => a + netRev(s), 0), spend = list.reduce((a, s) => a + (+s.spend || 0), 0), fee = list.reduce((a, s) => a + (+s.agencyIncome || 0), 0);
  const profit = rev - spend - fee, cost = spend + fee;
  if (!rev && !spend) return '';
  const row = (lb, v, cls) => `<div class="todayrow" style="justify-content:space-between"><span${cls ? ` style="${cls}"` : ''}>${lb}</span><b class="mono"${cls ? ` style="${cls}"` : ''}>${v}</b></div>`;
  return `<h3 class="sectionhead">${title}</h3>
    <div class="card section">
      ${row('Έσοδα από νέους ασθενείς (χωρίς ΦΠΑ)', eur(rev))}
      ${row('− Διαφημιστική δαπάνη', '− ' + eur(spend))}
      ${noFee() ? '' : row('− Αμοιβή astra', '− ' + eur(fee))}
      ${row('= Καθαρό κέρδος σας', eur(profit), 'color:' + profitColor(profit) + ';font-size:16px')}
      ${cost > 0 ? row(noFee() ? 'Για κάθε 1 € διαφήμισης' : 'Για κάθε 1 € που επενδύσατε (δαπάνη + αμοιβή)', 'πήρατε πίσω ' + (1 + profit / cost).toFixed(2) + ' €') : ''}
    </div>`;
}
/* Σύγκριση με το ΙΔΙΟ διάστημα του προηγούμενου μήνα (οδηγία 8/12/2026): 1–8 Δεκ. ↔ 1–8 Νοε., όχι με όλο τον Νοέμβριο —
   αλλιώς στις αρχές του μήνα όλα φαίνονται αρνητικά. Από τα leads, με τους ίδιους ορισμούς που έχει το liveMonth. */
function prevSamePeriod(mk) {
  const [y, m] = mk.split('-').map(Number); const pd = new Date(Date.UTC(y, m - 2, 1));
  const pk = pd.toISOString().slice(0, 7); const day = new Date().getDate();
  const lastDay = new Date(Date.UTC(pd.getUTCFullYear(), pd.getUTCMonth() + 1, 0)).getUTCDate();
  const upTo = pk + '-' + String(Math.min(day, lastDay)).padStart(2, '0');
  const inP = (d) => { const x = String(d || '').slice(0, 10); return x.slice(0, 7) === pk && x <= upTo; };
  const ls = D.leads.filter((l) => inP(l.createdTime));
  if (!D.leads.some((l) => String(l.createdTime || '').slice(0, 7) <= pk)) return null; // δεν υπήρχαμε τότε → καμία σύγκριση
  return { leads: ls.length, rv: ls.filter((l) => ['rv', 'show', 'won'].includes(l.status) || !!l.attendedAt).length,
    sales: D.leads.filter((l) => l.status === 'won' && inP(l.saleDate || l.createdTime)).length };
}
function render() {
  const { stats, camps } = D;
  const body = document.getElementById('pBody');
  const mk = nowMonth();
  const cur = stats.find((s) => s.month === mk);
  const past = stats.filter((s) => s.month < mk);
  if (cur && cur.computedAt) {
    document.getElementById('pUpdated').textContent = 'Τελευταία ενημέρωση: '
      + new Date(cur.computedAt).toLocaleDateString('el-GR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  }

  const hasAnything = (cur && (cur.leads || cur.spend)) || past.some((s) => s.leads || s.spend) || camps.length;
  if (!hasAnything) {
    body.innerHTML = `<div class="card empty" style="padding:56px 28px">
      <div class="big">Η συνεργασία μας ξεκινά! 🚀</div>
      Μόλις τρέξουν οι πρώτες καμπάνιες, εδώ θα βλέπετε ζωντανά:
      νέα ενδιαφερόμενα άτομα, ραντεβού, νέους ασθενείς, έσοδα και την απόδοση κάθε ευρώ διαφήμισης.
    </div>
    <p style="color:var(--soft);font-size:12.5px;margin-top:26px;text-align:center">Η ομάδα της Astra Marketing · info@astramarketing.gr</p>`;
    return;
  }

  const c = liveMonth(mk, cur);
  const pp = prevSamePeriod(mk); // ίδιο διάστημα προηγούμενου μήνα
  const tiles = `<div class="tiles section">
      ${tile('Νέα ενδιαφερόμενα · ' + mLabel(mk), num(c.leads) + delta(c.leads, pp && pp.leads), '')}
      ${tile('Ραντεβού', num(c.rv) + delta(c.rv, pp && pp.rv), c.leads ? Math.round(100 * c.rv / c.leads) + '% των ενδιαφερομένων' : '')}
      ${tile('Ήρθαν στο ιατρείο', num(c.shows), c.rv ? Math.round(100 * c.shows / c.rv) + '% των ραντεβού' : '')}
      ${tile('Νέοι ασθενείς', num(c.sales) + delta(c.sales, pp && pp.sales), '')}
      ${tile('Έσοδα από νέους ασθενείς', eur(c.revenue), 'επισκέψεις + πακέτα')}
      ${tile('Διαφημιστική δαπάνη', eur(c.spend), '')}
      ${tile('Κόστος ανά ενδιαφερόμενο', c.cpl ? eur(c.cpl) : '—', 'Cost per Lead')}
      ${tile('Κόστος ανά ραντεβού', c.rv && c.spend ? eur(c.spend / c.rv) : '—', 'Cost per Booking')}
      ${tile('Απόδοση (ROAS)', c.spend > 0 ? (+c.roas).toFixed(2) + '×' : '—', 'έσοδα ÷ δαπάνη')}
      ${tile('Καθαρό κέρδος σας · ' + mLabel(mk), `<span style="color:${profitColor(profitOf(c))}">${eur(profitOf(c))}</span>`, noFee()
        ? (c.revenue ? 'έσοδα (χωρίς ΦΠΑ) − διαφημιστική δαπάνη' : 'γράψτε το ποσό στο «Ήρθε ✓» για να υπολογιστεί')
        : (c.revenue ? 'μετά τη δαπάνη και την αμοιβή astra' : 'δεν έχουν καταγραφεί έσοδα ακόμη · έσοδα − δαπάνη − αμοιβή astra'))}
      ${LEADS_ONLY ? tile('Προβολές · Clicks', num(c.impressions || 0) + ' · ' + num(c.clicks || 0), c.impressions ? 'CTR ' + (100 * (c.clicks || 0) / c.impressions).toFixed(2) + '%' + (c.clicks && c.spend ? ' · ' + eur(c.spend / c.clicks) + '/click' : '') : '') : ''}
      ${(() => { const e = currentWeekEstimate(); const open = D.bills.filter((b) => (b.payStatus || 'pending') !== 'paid').reduce((s, b) => s + (+b.gross || 0), 0); return D.clinic && !noFee() ? tile('Οφειλή προς astra', eur(open + (e ? e.gross : 0)), (open ? eur(open) + ' ανοιχτό' : 'τίποτα ανοιχτό') + (e ? ' · ' + eur(e.gross) + ' τρέχουσα εβδ.' : '')) : ''; })()}
    </div>`;

  const funnelHtml = `<h3 class="sectionhead">Η πορεία του μήνα</h3><div class="card section">${funnel(c)}</div>`
    + profitBlock([c, ...past], 'Η συνεργασία μας σε αριθμούς · από την αρχή'); // τρέχων μήνας ζωντανά (ίδια νούμερα με τα κουτιά πάνω), παλιοί μήνες από το αρχείο

  // Γράφημα 6 μηνών (παρελθόν + τρέχων)
  const last6 = [...past.slice(0, 5)].reverse().concat(cur ? [cur] : []);
  const chartHtml = last6.length >= 2 ? `<h3 class="sectionhead">Εξέλιξη</h3>
    <div class="card section"><div class="charthead"><h3>Ενδιαφερόμενοι & νέοι ασθενείς ανά μήνα</h3>
      <div class="legend"><span><i style="background:var(--c2)"></i>Ενδιαφερόμενοι</span><span><i style="background:var(--c3)"></i>Νέοι ασθενείς</span></div></div>
      <div style="padding:4px 10px 10px">${bars(last6.map((s) => mLabel(s.month)),
        [{ name: 'Ενδιαφερόμενοι', vals: last6.map((s) => +s.leads || 0), color: 'var(--c2)' },
         { name: 'Νέοι ασθενείς', vals: last6.map((s) => +s.sales || 0), color: 'var(--c3)' }], (v) => num(v))}</div></div>` : '';

  const hist = past.length ? `<h3 class="sectionhead">Ιστορικό ανά μήνα</h3>
    <div class="card tablewrap section"><table><thead><tr><th>Μήνας</th><th class="num">Ενδιαφ.</th><th class="num">Ραντεβού</th><th class="num">Ήρθαν</th><th class="num">Ασθενείς</th><th class="num">Έσοδα</th><th class="num">Κέρδος σας</th><th class="num">Δαπάνη</th><th class="num">€/Lead</th><th class="num">€/Ραντ.</th><th class="num">ROAS</th></tr></thead><tbody>
      ${past.map((s) => `<tr><td class="mono"><b>${mLabel(s.month)}</b></td><td class="num">${s.leads}</td><td class="num">${s.rv}</td><td class="num">${s.shows}</td><td class="num">${s.sales}</td><td class="num">${eur(s.revenue)}</td><td class="num" style="color:${profitColor(profitOf(s))}"><b>${eur(profitOf(s))}</b></td><td class="num">${eur(s.spend)}</td><td class="num">${s.cpl ? eur(s.cpl) : '—'}</td><td class="num">${s.rv && s.spend ? eur(s.spend / s.rv) : '—'}</td><td class="num">${s.spend > 0 ? (+s.roas).toFixed(2) + '×' : '—'}</td></tr>`).join('')}
    </tbody></table></div>` : '';

  const campsHtml = camps.length ? `<h3 class="sectionhead">Οι καμπάνιες σας</h3>
    <div class="card tablewrap"><table><thead><tr><th>Καμπάνια</th><th>Μήνας</th><th class="num">Δαπάνη</th><th class="num">Προβολές</th><th class="num">Clicks</th></tr></thead><tbody>
      ${camps.slice(0, 20).map((x) => `<tr><td><b>${esc(x.name)}</b><div style="font-size:11.5px;color:var(--soft)">${esc(x.platform || '')}</div></td><td class="mono">${x.month ? mLabel(x.month) : '—'}</td><td class="num">${eur(x.spend)}</td><td class="num">${num(x.impressions)}</td><td class="num">${num(x.clicks)}</td></tr>`).join('')}
    </tbody></table></div>` : '';

  body.innerHTML = tiles + funnelHtml + chartHtml + hist + campsHtml
    + '<p style="color:var(--soft);font-size:12.5px;margin-top:26px">Τα στοιχεία ενημερώνονται από την ομάδα της Astra Marketing. Για οτιδήποτε χρειαστείτε: info@astramarketing.gr</p>';
}

const hhmm = (t) => (t ? String(t).slice(0, 5) : '');
/* ---- Tab «Ραντεβού»: επιβεβαίωση ποιος ήρθε ---- */
function renderAppts() {
  const body = document.getElementById('pBody');
  const _n = new Date(); const today = _n.getFullYear() + '-' + String(_n.getMonth() + 1).padStart(2, '0') + '-' + String(_n.getDate()).padStart(2, '0');
  const rv = D.leads.filter((l) => l.status === 'rv').sort((a, b) => String(a.nextAction || '9999').localeCompare(String(b.nextAction || '9999')));
  const weeks = weeksData();
  const row = (l) => `<div class="todayrow" data-id="${l.id}">
      <div class="who"><b>${esc(l.name)}</b><div class="sub">${esc(l.phone || '')}</div></div>
      <span class="due ${l.nextAction && l.nextAction < today ? 'over' : ''}">${l.nextAction ? new Date(l.nextAction).toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' }) + (l.apptTime ? ' · ' + hhmm(l.apptTime) : '') : 'χωρίς ημερομηνία'}</span>
      ${l.confirmedAt ? '<span class="chip show" title="Ο ασθενής επιβεβαίωσε τηλεφωνικά">Επιβεβαιωμένο ✓</span>' : ''}
      <div class="acts">
        <input class="amt" inputmode="decimal" placeholder="Πλήρωσε €" title="Ποσό που πλήρωσε ο ασθενής (προαιρετικό)" style="width:92px;padding:6px 8px;border:1px solid var(--hair);border-radius:8px;background:var(--card);font:inherit">
        <button class="btn small primary" data-mark="1">✓ Έγινε</button>
        <button class="btn small" data-mark="0" data-kind="noshow" title="Δεν εμφανίστηκε στο ραντεβού χωρίς να ειδοποιήσει">No show</button>
        <button class="btn small" data-mark="0" data-kind="cancel" title="Ειδοποίησε ότι δεν θα έρθει">Ακύρωσε</button>
      </div></div>`;
  body.innerHTML = `
    <h3 class="sectionhead" style="margin-top:0">Κλεισμένα ραντεβού <span class="chip rv">${rv.length}</span></h3>
    <p style="color:var(--soft);font-size:13px;margin:-4px 0 12px">Επιβεβαιώστε ποιοι προσήλθαν — ${noFee() ? '' : 'η αμοιβή της astra χρεώνεται μόνο για τα ραντεβού που έγιναν, και '}η ομάδα μας κάνει follow-up σε όσους δεν ήρθαν. Αν γράψετε και το ποσό που πλήρωσε ο ασθενής, υπολογίζεται το καθαρό σας κέρδος.</p>
    <div class="card section">${rv.length ? rv.map(row).join('') : '<div class="empty">Κανένα εκκρεμές ραντεβού.</div>'}</div>
    ${upsellBlock()}
    ${weeks.length ? `<h3 class="sectionhead">Ραντεβού ανά εβδομάδα</h3>
    <p style="color:var(--soft);font-size:13px;margin:-4px 0 12px">${noFee() ? 'Πατήστε μια εβδομάδα για να δείτε ποιοι ήρθαν και ποιοι δεν ήρθαν.' : 'Πατήστε μια εβδομάδα για να δείτε ποιοι ήρθαν, ποιοι δεν ήρθαν και πώς βγαίνει η αμοιβή της astra για κάθε ραντεβού.'}</p>
    ${weeks.map((w, i) => weekBlock(w, i === 0)).join('')}` : ''}`;
}
/* ---- Upsells: επιπλέον αγορές ασθενών που ήρθαν από την astra (πέρα από το πρώτο ραντεβού). Δεν αλλάζουν καμία χρέωση. ---- */
function upsellBlock() {
  const came = D.leads.filter((l) => ['show', 'won'].includes(l.status) || !!l.attendedAt).sort((a, b) => String(b.attendedAt || b.saleDate || '').localeCompare(String(a.attendedAt || a.saleDate || '')));
  if (!came.length && !UPS.length) return '';
  const total = UPS.reduce((s, u) => s + (+u.amount || 0), 0); const nm = (id) => (D.leads.find((l) => l.id === id) || {}).name || '—';
  const people = new Set(UPS.map((u) => u.leadId)).size;
  return `<h3 class="sectionhead">Upsells</h3>
    <div class="card section upcard">
      <div class="uphead">
        <div><div class="uptotal">${eur(total)}</div><div class="upsub">${UPS.length ? `επιπλέον έσοδα από ${people} ${people === 1 ? 'ασθενή' : 'ασθενείς'} που ήρθαν μέσω astra` : 'επιπλέον έσοδα από ασθενείς που ήρθαν μέσω astra'}</div></div>
        <p class="uphint">Αγόρασε κάποιος ασθενής κάτι επιπλέον μετά το πρώτο ραντεβού — πακέτο, δεύτερη θεραπεία, προϊόν; Καταγράψτε το εδώ.</p>
      </div>
      ${came.length ? `<div class="upform">
        <div class="f upfind"><label for="upLeadQ">Ασθενής</label><input id="upLeadQ" autocomplete="off" placeholder="Όνομα ή τηλέφωνο" role="combobox" aria-expanded="false" aria-controls="upLeadList"><input type="hidden" id="upLead"><div class="uplist-pop" id="upLeadList" role="listbox" hidden></div></div>
        <div class="f"><label for="upAmt">Ποσό</label><input id="upAmt" inputmode="decimal" placeholder="€"></div>
        <div class="f"><label for="upNote">Τι αγόρασε</label><input id="upNote" placeholder="π.χ. πακέτο 6 συνεδριών"></div>
        <button class="btn primary" id="upAdd">Καταχώριση</button></div>` : ''}
      ${UPS.length ? `<div class="uplist">${UPS.map((u) => `<div class="uprow"><div class="upwho"><b>${esc(nm(u.leadId))}</b>${u.note ? `<span>${esc(u.note)}</span>` : ''}</div><span class="update">${dShort(u.saleDate)}</span><b class="upamt">+ ${eur(+u.amount)}</b></div>`).join('')}</div>
      <div class="upfoot">Χρειάζεται διόρθωση σε κάποια καταχώριση; Πατήστε «Χρειάζεστε βοήθεια;» επάνω και θα το φροντίσουμε.</div>` : '<div class="upempty">Δεν έχει καταχωριστεί upsell ακόμη.</div>'}
    </div>`;
}
/* Αναζήτηση ασθενούς με όνομα ή τηλέφωνο (οδηγία 8/12/2026): αντί για μεγάλη λίστα, γράφουν και διαλέγουν */
const upNorm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ');
function upCame() { return D.leads.filter((l) => ['show', 'won'].includes(l.status) || !!l.attendedAt); }
function upShow(q) {
  const box = document.getElementById('upLeadList'), inp = document.getElementById('upLeadQ'); if (!box) return;
  const t = upNorm(q).trim(), dig = String(q || '').replace(/\D/g, '');
  const hits = upCame().filter((l) => !t || upNorm(l.name).includes(t) || (dig.length >= 3 && String(l.phone || '').replace(/\D/g, '').includes(dig)))
    .sort((a, b) => String(b.attendedAt || b.saleDate || '').localeCompare(String(a.attendedAt || a.saleDate || ''))).slice(0, 8);
  box.innerHTML = hits.length ? hits.map((l) => `<button type="button" role="option" data-uppick="${esc(l.id)}"><b>${esc(l.name)}</b><span>${esc(l.phone || '')}${l.attendedAt ? ' · ' + dShort(l.attendedAt) : ''}</span></button>`).join('') : '<div class="upnone">Δεν βρέθηκε ασθενής</div>';
  box.hidden = false; inp.setAttribute('aria-expanded', 'true');
}
function upHide() { const box = document.getElementById('upLeadList'); if (box) { box.hidden = true; document.getElementById('upLeadQ')?.setAttribute('aria-expanded', 'false'); } }
document.getElementById('pBody').addEventListener('input', (e) => { if (e.target.id !== 'upLeadQ') return; document.getElementById('upLead').value = ''; upShow(e.target.value); });
document.getElementById('pBody').addEventListener('focusin', (e) => { if (e.target.id === 'upLeadQ' && !document.getElementById('upLead').value) upShow(e.target.value); });
document.addEventListener('click', (e) => { if (!e.target.closest('.upfind')) upHide(); });
document.getElementById('pBody').addEventListener('click', (e) => {
  const b = e.target.closest('[data-uppick]'); if (!b) return;
  const l = D.leads.find((x) => x.id === b.dataset.uppick); if (!l) return;
  document.getElementById('upLead').value = l.id; document.getElementById('upLeadQ').value = l.name + (l.phone ? ' · ' + l.phone : ''); upHide();
  document.getElementById('upAmt').focus();
});
document.getElementById('pBody').addEventListener('click', async (e) => {
  const add = e.target.closest('#upAdd'); if (!add) return;
  const id = document.getElementById('upLead').value, amt = parseFloat(String(document.getElementById('upAmt').value).replace(',', '.')) || 0;
  if (!id) return alertBox('Γράψτε όνομα ή τηλέφωνο και διαλέξτε ασθενή από τη λίστα.');
  if (!(amt > 0)) return alertBox('Γράψτε το ποσό.');
  add.disabled = true;
  try {
    await rest('rpc/client_add_upsell', { method: 'POST', body: { p_lead_id: id, p_amount: amt, p_note: document.getElementById('upNote').value.trim() } });
    alertBox('Το upsell καταγράφηκε ✓');
    await load();
  } catch (err) { alertBox(err.message); add.disabled = false; }
});
/* ---- «Χρειάζεστε βοήθεια;» → φόρμα → email στην ομάδα (function client-help) ---- */
document.getElementById('btnHelp').onclick = () => { document.getElementById('helpModal').hidden = false; document.getElementById('help_msg').focus(); };
document.getElementById('helpClose').onclick = () => { document.getElementById('helpModal').hidden = true; };
document.getElementById('helpModal').addEventListener('click', (e) => { if (e.target.id === 'helpModal') e.target.hidden = true; });
document.getElementById('helpSend').onclick = async (e) => {
  const b = e.currentTarget, msg = document.getElementById('help_msg').value.trim();
  if (msg.length < 3) return alertBox('Γράψτε το μήνυμά σας.');
  b.disabled = true;
  try {
    await callFunction('client-help', { message: msg, phone: document.getElementById('help_phone').value.trim() });
    document.getElementById('help_msg').value = ''; document.getElementById('helpModal').hidden = true;
    alertBox('Το μήνυμά σας στάλθηκε ✓ — θα επικοινωνήσουμε σύντομα.');
  } catch (err) { alertBox(err.message); }
  b.disabled = false;
};
document.getElementById('pBody').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-mark]'); if (!b) return;
  const id = b.closest('[data-id]').dataset.id;
  const attended = b.dataset.mark === '1', kind = b.dataset.kind === 'cancel' ? 'cancel' : 'noshow', label = b.textContent;
  const amtEl = b.closest('[data-id]').querySelector('.amt');
  const amount = attended && amtEl ? parseFloat(String(amtEl.value).replace(',', '.')) || 0 : 0;
  b.disabled = true; b.textContent = '…';
  try {
    await rest('rpc/client_mark_attended', { method: 'POST', body: { p_lead_id: id, p_attended: attended, p_amount: amount > 0 ? amount : null, p_kind: attended ? null : kind } });
    callFunction('push-send', { action: 'attended', leadId: id, attended, kind }).catch(() => { /* η ειδοποίηση είναι προαιρετική */ });
    alertBox(attended ? 'Καταγράφηκε: ήρθε ✓ — η ομάδα της astra ενημερώθηκε.' : kind === 'cancel' ? 'Καταγράφηκε: ακύρωσε — η ομάδα της astra θα τον καλέσει για νέο ραντεβού.' : 'Καταγράφηκε: no show — η ομάδα της astra θα κάνει follow-up.');
    await load();
  } catch (err) {
    alertBox(err.message); b.disabled = false; b.textContent = label;
  }
});
function alertBox(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 4000);
}

/* Στοιχεία που άφησε το lead στη φόρμα (προσφορά, πότε θέλει να έρθει, αν μπορεί…) + σημείωση της ομάδας astra. */
function leadDetails(l) {
  const bits = String(l.sheetNotes || '').split(' · ').map((x) => x.trim()).filter(Boolean)
    .map((x) => { const i = x.indexOf(': '); return i > 0 ? `<span style="color:var(--soft)">${esc(x.slice(0, i))}:</span> ${esc(x.slice(i + 2))}` : esc(x); });
  if (l.amount && ['show', 'won'].includes(l.status)) bits.push(`<span style="color:var(--soft)">Πλήρωσε:</span> ${eur(l.amount)}`);
  const note = String(l.notes || '').trim();
  return (bits.length ? `<div style="line-height:1.5">${bits.join('<br>')}</div>` : '')
    + (note ? `<div style="margin-top:4px;padding:5px 8px;border-left:3px solid var(--c2);background:rgba(0,0,0,.035);border-radius:0 6px 6px 0;line-height:1.45"><span style="color:var(--soft);font-size:11px">astra:</span> ${esc(note)}</div>` : '')
    || '<span style="color:var(--soft)">—</span>';
}
/* ---- Tab «Πορεία ενδιαφερομένων» ---- */
let journeyQ = '', journeyF = '';
/* Κάθε chip είναι κουμπί-φίλτρο, όπως στο εσωτερικό dashboard: κλικ δείχνει μόνο αυτά, ξανά κλικ (ή «Ενεργά») τα καθαρίζει.
   Χωρίς φίλτρο φαίνονται όλα εκτός από όσα δεν προχώρησαν. */
const J_STAGES = [['neo', 'neo', 'Νέα επικοινωνία', ['neo']], ['noans', 'noans', 'Δεν απάντησε', ['noans']], ['epik', 'epik', 'Σε επικοινωνία', ['epik', 'think']],
  ['rv', 'rv', 'Ραντεβού κλεισμένο', ['rv']], ['noshow', 'noshow', 'Δεν ήρθε · ξανακαλούμε', ['noshow']], ['cancel', 'cancel', 'Ακύρωσε · ξανακαλούμε', ['cancel']],
  ['won', 'won', 'Ήρθε στο ιατρείο', ['show', 'won']], ['lost', 'lost', 'Δεν προχώρησε', ['lost']]];
const J_APPTS = [['rvtoday', '📅 Ραντεβού σήμερα', 0, 0], ['rv1', '📞 Αύριο', 1, 1], ['rv2', '📅 Μεθαύριο', 2, 2], ['rv3', '📅 Σε 3 μέρες', 3, 3], ['rvweek', '📅 Εβδομάδα', 0, 7]];
const jMatch = (k) => {
  const s = J_STAGES.find((x) => x[0] === k); if (s) return (l) => s[3].includes(l.status);
  const a = J_APPTS.find((x) => x[0] === k); if (a) { const from = addDays(a[2]), to = addDays(a[3]); return (l) => l.status === 'rv' && !!l.nextAction && String(l.nextAction).slice(0, 10) >= from && String(l.nextAction).slice(0, 10) <= to; }
  return (l) => l.status !== 'lost';
};
function renderJourney() {
  const body = document.getElementById('pBody');
  const isAppt = J_APPTS.some((x) => x[0] === journeyF);
  let ls = D.leads.filter(jMatch(journeyF));
  if (journeyQ) ls = ls.filter((l) => (l.name + ' ' + (l.phone || '')).toLowerCase().includes(journeyQ.toLowerCase()));
  if (isAppt) ls = [...ls].sort((a, b) => (String(a.nextAction || '') + (hhmm(a.apptTime) || '99')).localeCompare(String(b.nextAction || '') + (hhmm(b.apptTime) || '99')));
  const chip = (k, cls, label, n) => `<button type="button" class="chip ${cls}${journeyF === k ? ' on' : ''}" data-jf="${k}" title="${journeyF === k ? 'Κλικ για όλα' : 'Κλικ: μόνο αυτά'}">${label} · ${n}</button>`;
  const counts = J_STAGES.map(([k, cls, label]) => chip(k, cls, label, D.leads.filter(jMatch(k)).length)).join('')
    + J_APPTS.map(([k, label]) => { const x = D.leads.filter(jMatch(k)); return chip(k, 'rv', label, x.length); }).join('')
    + `<button type="button" class="chip plain${journeyF ? '' : ' on'}" data-jf="" title="Όλα εκτός από όσα δεν προχώρησαν">Ενεργά ${D.leads.filter((l) => l.status !== 'lost').length}</button>`;
  const apptTable = () => {
    const conf = ls.filter((l) => l.confirmedAt).length;
    return `<div style="padding:12px 16px;border-bottom:1px solid var(--hair)"><b>${esc((J_APPTS.find((x) => x[0] === journeyF) || [])[1] || '')}</b> · ${ls.length} σύνολο · <span style="color:var(--good)">${conf} επιβεβαιωμένα τηλεφωνικά</span></div>`
      + (ls.length ? `<table><thead><tr><th>Ημέρα</th><th>Ώρα</th><th>Ασθενής</th><th>Τηλέφωνο</th><th>Στοιχεία & σχόλια</th><th>Επιβεβαίωση</th></tr></thead><tbody>${ls.map((l) => `<tr>
          <td style="white-space:nowrap">${dShort(l.nextAction)}</td><td class="mono"><b>${hhmm(l.apptTime) || '—'}</b></td><td><b>${esc(l.name)}</b></td>
          <td class="mono" style="font-size:12.5px">${l.phone ? `<a href="tel:${esc(telHref(l.phone))}">${esc(l.phone)}</a>` : '—'}</td>
          <td style="font-size:12.5px;max-width:300px">${leadDetails(l)}</td>
          <td style="white-space:nowrap">${l.confirmedAt ? '<span class="chip show">Επιβεβαιωμένο ✓</span>' : '<span class="chip plain">Ανεπιβεβαίωτο</span>'}</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty">Κανένα ραντεβού εδώ.</div>');
  };
  if (isAppt) {
    body.innerHTML = `<div class="pill-row">${counts}</div>
      <div class="filters"><input id="jSearch" placeholder="Αναζήτηση ονόματος ή τηλεφώνου…" value="${esc(journeyQ)}" style="min-width:240px"></div>
      <div class="card tablewrap">${apptTable()}</div>`;
    const sa = document.getElementById('jSearch');
    sa.addEventListener('input', () => { journeyQ = sa.value; renderJourney(); const s2 = document.getElementById('jSearch'); s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); });
    return;
  }
  body.innerHTML = `
    <div class="pill-row">${counts}</div>
    <div class="filters"><input id="jSearch" placeholder="Αναζήτηση ονόματος ή τηλεφώνου…" value="${esc(journeyQ)}" style="min-width:240px"></div>
    <div class="card tablewrap"><table><thead><tr><th>Ενδιαφερόμενος</th><th>Ήρθε από</th><th>Ημ/νία</th><th>Στοιχεία & σχόλια</th><th>Στάδιο επικοινωνίας</th><th>Επόμενο βήμα</th></tr></thead><tbody>
      ${ls.length ? ls.map((l) => {
        const st = P_STAGE[l.status] || [l.status, 'plain'];
        const d = l.createdTime ? new Date(l.createdTime) : null;
        return `<tr><td><b>${esc(l.name)}</b><div style="font-size:11.5px;color:var(--soft)" class="mono">${esc(l.phone || '')}</div></td>
          <td style="font-size:12.5px">${esc((l.campaign || '—').replace('Demo — ', ''))}</td>
          <td class="mono">${d && !isNaN(d) ? d.toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) : '—'}</td>
          <td style="font-size:12.5px;max-width:300px">${leadDetails(l)}</td>
          <td><span class="chip ${st[1]}">${st[0]}</span></td>
          <td style="font-size:12.5px;color:var(--soft)">${l.status === 'rv' && l.nextAction ? 'Ραντεβού ' + new Date(l.nextAction).toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) + (l.apptTime ? ' ' + hhmm(l.apptTime) : '') : l.status === 'won' ? (l.amount ? eur(l.amount) : '') : l.status === 'lost' ? '—' : 'Η ομάδα μας επικοινωνεί'}</td></tr>`;
      }).join('') : '<tr><td colspan="6" class="empty">Τίποτα ακόμα.</td></tr>'}
    </tbody></table></div>`;
  const si = document.getElementById('jSearch');
  si.addEventListener('input', () => { journeyQ = si.value; renderJourney(); const s2 = document.getElementById('jSearch'); s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); });
}

/* ---- Tab «Leads» (κλινικές «μόνο leads»): η γραμματεία καλεί, αλλάζει στάδιο, κλείνει ραντεβού, γράφει σημειώσεις ---- */
const M_STAGES = [['neo', 'Νέο — δεν έχουμε καλέσει'], ['noans', 'Δεν απάντησε'], ['epik', 'Μιλήσαμε'], ['rv', 'Ραντεβού κλεισμένο'],
  ['won', 'Ήρθε ✓'], ['noshow', 'Δεν ήρθε'], ['cancel', 'Ακύρωσε'], ['lost', 'Δεν ενδιαφέρεται']];
const M_FILTERS = [['open', 'Προς κλήση', (l) => ['neo', 'noans', 'epik', 'think'].includes(l.status)], ['rv', 'Ραντεβού', (l) => l.status === 'rv'],
  ['done', 'Ολοκληρωμένα', (l) => ['won', 'noshow', 'cancel', 'lost'].includes(l.status)], ['all', 'Όλα', () => true]];
let mFilter = 'open', mQ = '';
const telHref = (p) => { const d = String(p || '').replace(/[^\d+]/g, '').replace(/^00/, '+'); return d.startsWith('+') ? d : (d.length === 10 ? '+30' + d : d); };
function renderLeadsMgr() {
  const body = document.getElementById('pBody');
  const today = todayISO();
  const f = M_FILTERS.find((x) => x[0] === mFilter) || M_FILTERS[0];
  let ls = D.leads.filter(f[2]);
  if (mQ) ls = ls.filter((l) => (l.name + ' ' + (l.phone || '') + ' ' + (l.email || '')).toLowerCase().includes(mQ.toLowerCase()));
  ls = mFilter === 'rv' ? ls.sort((a, b) => (String(a.nextAction || '9999') + hhmm(a.apptTime)).localeCompare(String(b.nextAction || '9999') + hhmm(b.apptTime)))
    : ls.sort((a, b) => (a.status === 'neo' ? 0 : 1) - (b.status === 'neo' ? 0 : 1) || String(b.createdTime).localeCompare(String(a.createdTime)));
  const nNew = D.leads.filter((l) => l.status === 'neo').length;
  const nToday = D.leads.filter((l) => l.status === 'rv' && l.nextAction === today).length;
  const card = (l) => {
    const d = l.createdTime ? new Date(l.createdTime) : null;
    const opts = M_STAGES.map(([k, t]) => `<option value="${k}"${k === l.status ? ' selected' : ''}>${t}</option>`).join('');
    const times = '<option value="">—</option>' + TIMES.map((t) => `<option${t === hhmm(l.apptTime) ? ' selected' : ''}>${t}</option>`).join('');
    return `<div class="card section" data-lid="${esc(l.id)}" style="margin-bottom:10px;padding:14px 16px${l.status === 'neo' ? ';border-left:4px solid var(--crit)' : ''}">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline">
        <div><b style="font-size:15px">${esc(l.name || '—')}</b>
          ${l.phone ? ` · <a href="tel:${esc(telHref(l.phone))}" class="mono" style="font-weight:600">📞 ${esc(l.phone)}</a>` : ''}
          ${l.email ? `<div style="font-size:12px;color:var(--soft)">${esc(l.email)}</div>` : ''}</div>
        <span class="mono" style="font-size:12px;color:var(--soft)">${d && !isNaN(d) ? d.toLocaleString('el-GR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</span>
      </div>
      <div style="font-size:12.5px;margin:8px 0">${leadDetails({ ...l, notes: '' })}</div>
      <div class="fgrid" style="align-items:end">
        <div class="f"><label>Στάδιο</label><select data-k="status">${opts}</select></div>
        <div class="f"><label>Ημ/νία ραντεβού</label><input type="date" data-k="date" value="${esc(l.nextAction || '')}"></div>
        <div class="f"><label>Ώρα</label><select data-k="time">${times}</select></div>
        <div class="f"><label title="Μόνο με «Ήρθε ✓» — για τα έσοδα και το κέρδος στα Στατιστικά">Πλήρωσε € (στο «Ήρθε»)</label><input data-k="amount" inputmode="decimal" placeholder="π.χ. 60" value="${(+l.amount || 0) > 0 ? esc(String(l.amount)) : ''}"></div>
      </div>
      <div class="f" style="margin-top:8px"><label>Σημειώσεις</label><textarea data-k="notes" rows="2" placeholder="π.χ. καλέστε μετά τις 5 / θέλει πακέτο…">${esc(l.notes || '')}</textarea></div>
      <div style="margin-top:8px;display:flex;gap:8px;align-items:center"><button class="btn small primary" data-save="1">Αποθήκευση</button><span class="fhint" data-msg></span></div>
    </div>`;
  };
  body.innerHTML = `
    <div class="tiles" style="margin-bottom:12px">${tile('Νέα — προς κλήση', num(nNew), nNew ? 'καλέστε τα το συντομότερο' : 'όλα έχουν κληθεί ✓')}${tile('Ραντεβού σήμερα', num(nToday), '')}</div>
    <div class="pill-row">${M_FILTERS.map(([k, t, fn]) => `<button class="btn small${k === mFilter ? ' primary' : ''}" data-mf="${k}">${t} · ${D.leads.filter(fn).length}</button>`).join('')}</div>
    <div class="filters"><input id="mSearch" placeholder="Αναζήτηση ονόματος, τηλεφώνου ή email…" value="${esc(mQ)}" style="min-width:240px"></div>
    ${ls.length ? ls.map(card).join('') : '<div class="card empty">Δεν υπάρχουν leads εδώ.</div>'}`;
  const si = document.getElementById('mSearch');
  si.addEventListener('input', () => { mQ = si.value; renderLeadsMgr(); const s2 = document.getElementById('mSearch'); s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); });
}
document.getElementById('pBody').addEventListener('click', (e) => {
  if (pTab !== 'journey') return;
  const b = e.target.closest('[data-jf]'); if (!b) return;
  journeyF = journeyF === b.dataset.jf ? '' : b.dataset.jf; renderJourney();
});
document.getElementById('pBody').addEventListener('click', async (e) => {
  if (pTab !== 'leads') return;
  const fb = e.target.closest('[data-mf]'); if (fb) { mFilter = fb.dataset.mf; renderLeadsMgr(); return; }
  const sb = e.target.closest('[data-save]'); if (!sb) return;
  const box = sb.closest('[data-lid]'); const v = (k) => box.querySelector(`[data-k="${k}"]`).value;
  const st = v('status'), date = v('date'), time = v('time');
  const msg = box.querySelector('[data-msg]');
  if (st === 'rv' && !date) { msg.textContent = 'Βάλτε ημερομηνία ραντεβού.'; return; }
  const amount = parseFloat(String(v('amount')).replace(',', '.')) || 0;
  sb.disabled = true; sb.textContent = '…';
  try {
    const rb = { p_lead_id: box.dataset.lid, p_status: st, p_next_action: date || null, p_appt_time: time || null, p_notes: v('notes') };
    if (st === 'won' && amount > 0) rb.p_amount = amount; // ποσό μόνο στο «Ήρθε ✓» → έσοδα/κέρδος στα Στατιστικά
    await rest('rpc/client_update_lead', { method: 'POST', body: rb });
    alertBox('Αποθηκεύτηκε ✓');
    await load();
  } catch (err) { msg.textContent = err.message; sb.disabled = false; sb.textContent = 'Αποθήκευση'; }
});

/* ---- Tab «Οφειλές»: τι χρωστά η κλινική στην astra — κλείνει κάθε Δευτέρα για την προηγούμενη εβδομάδα ---- */
const isoDay = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function thisWeek() {
  const s = new Date(); s.setHours(12, 0, 0, 0); s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  const e = new Date(s); e.setDate(s.getDate() + 6);
  return { start: isoDay(s), end: isoDay(e) };
}
const wkText = (a, b) => { const f = (x) => new Date(x + 'T12:00:00').toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }); return f(a) + ' – ' + f(b); };
const PAY = { pending: ['Προς πληρωμή', 'epik'], processing: ['Σε επεξεργασία', 'rv'], paid: ['Πληρώθηκε ✓', 'show'], failed: ['Απέτυχε η χρέωση', 'lost'] };
/* Εκτίμηση τρέχουσας εβδομάδας από τα leads (ίδιος κανόνας με το κλείσιμο της Δευτέρας). */
/* Αμοιβή ανά ραντεβού: ανά πακέτο αν η κλινική έχει fee_options (επιλογή της ομάδας ή από την «Προσφορά»), αλλιώς appt_fee. */
function leadFee(c, l) {
  if ((+l.amount || 0) > 0 && !c.feeFixed) return +((+l.amount) / 1.24 / 2).toFixed(2); // 50 % της καθαρής αξίας (ποσό ÷ 1,24) αυτού που πληρώθηκε· feeFixed = σταθερή αμοιβή
  if (c.feeNoAmountZero && !c.feeFixed) return 0; // χωρίς ποσό = ήρθε αλλά δεν ολοκλήρωσε → χωρίς αμοιβή
  const os = Array.isArray(c.feeOptions) ? c.feeOptions : [];
  if (!os.length) return +c.apptFee || 50;
  const off = ((String(l.sheetNotes || '').match(/Προσφορά:\s*([^·]*)/) || [])[1] || '').trim();
  const o = os.find((x) => x.key === l.feeOption) || (off && os.find((x) => x.match && new RegExp(x.match, 'i').test(off))) || os[0];
  return +o.fee;
}
function currentWeekEstimate() {
  const c = D.clinic; if (!c || noFee()) return null; // «μόνο leads»: καμία αμοιβή astra
  const w = thisWeek(); const share = (c.billingModel || 'appointment') === 'share';
  const inWeek = (d) => d && String(d).slice(0, 10) >= w.start && String(d).slice(0, 10) <= w.end;
  const items = share
    ? D.leads.filter((l) => l.status === 'won' && (+l.amount || 0) > 0 && inWeek(l.saleDate || l.createdTime))
    : D.leads.filter((l) => ['show', 'won'].includes(l.status) && inWeek(l.attendedAt || l.saleDate || l.createdTime)); // μόνο όσα ΕΓΙΝΑΝ, με ημερομηνία επιβεβαίωσης
  const net = share ? items.reduce((s, l) => s + (+l.amount || 0) / 1.24, 0) * ((+c.sharePct || 50) / 100) : items.reduce((s, l) => s + leadFee(c, l), 0);
  return { w, share, n: items.length, net: +net.toFixed(2), gross: +(net * 1.24).toFixed(2), pct: +c.sharePct || 50, fee: +c.apptFee || 50, opts: Array.isArray(c.feeOptions) ? c.feeOptions : [] };
}
/* ---- Ραντεβού ανά εβδομάδα (Δευ–Κυρ): ποιοι ήρθαν (με τον υπολογισμό της αμοιβής ανά ραντεβού) και ποιοι δεν ήρθαν.
   Ίδιο μπλοκ στα tabs «Ραντεβού» και «Οφειλές». Κλεισμένη εβδομάδα → τα ραντεβού της εκκαθάρισης (billing.lead_ids). ---- */
const weekOf = (day) => { const s = new Date(String(day).slice(0, 10) + 'T12:00:00'); s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); const e = new Date(s); e.setDate(s.getDate() + 6); return { start: isoDay(s), end: isoDay(e) }; };
const validDay = (d) => /^\d{4}-\d{2}-\d{2}/.test(String(d || ''));
const dShort = (x) => (validDay(x) ? new Date(String(x).slice(0, 10) + 'T12:00:00').toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' }) : '—');
const isShareModel = () => !!D.clinic && D.clinic.billingModel === 'share';
/* Αμοιβή astra για ένα ραντεβού: 50 % (ή share_pct) του ποσού ΧΩΡΙΣ ΦΠΑ (ποσό ÷ 1,24)· χωρίς ποσό / σταθερή αμοιβή → leadFee. */
const astraFee = (l) => { const c = D.clinic || {}; return isShareModel() ? +(((+l.amount || 0) / 1.24) * ((+c.sharePct || 50) / 100)).toFixed(2) : leadFee(c, l); };
function weeksData() {
  const W = {};
  const get = (day) => { const w = weekOf(day); return W[w.start] || (W[w.start] = { ...w, came: [], free: [], missed: [], bill: null }); };
  const billed = {};
  D.bills.forEach((b) => { if (!validDay(b.periodStart)) return; const w = get(b.periodStart); w.bill = b; (b.leadIds || []).forEach((id) => { billed[id] = w.start; }); });
  D.leads.forEach((l) => {
    if (['show', 'won'].includes(l.status)) {
      const day = l.attendedAt || l.saleDate || l.createdTime;
      if (billed[l.id]) W[billed[l.id]].came.push(l); else if (validDay(day)) get(day).came.push(l);
    } else if (l.status === 'lost' && validDay(l.attendedAt)) get(l.attendedAt).free.push(l); // ήρθε χωρίς αγορά — χωρίς χρέωση
  });
  const ev = D.noshows
    ? D.noshows.map((n) => ({ id: n.leadId, name: n.name, day: isoDay(new Date(n.at)), kind: n.kind }))
    : D.leads.filter((l) => ['noshow', 'cancel'].includes(l.status) && validDay(l.nextAction)).map((l) => ({ id: l.id, name: l.name, day: String(l.nextAction).slice(0, 10), kind: l.status }));
  ev.forEach((x) => { if (!validDay(x.day)) return; const w = get(x.day); if (!w.missed.some((m) => m.id === x.id)) w.missed.push(x); });
  const day = (l) => String(l.attendedAt || l.saleDate || l.createdTime || '');
  return Object.values(W).map((w) => {
    const here = new Set([...w.came, ...w.free].map((l) => l.id)); // ακύρωσε/δεν ήρθε αλλά τελικά ήρθε την ίδια εβδομάδα → μόνο στους «ήρθαν»
    return { ...w, came: w.came.sort((a, b) => day(a).localeCompare(day(b))), missed: w.missed.filter((m) => !here.has(m.id)).sort((a, b) => a.day.localeCompare(b.day)) };
  }).filter((w) => w.bill || w.came.length || w.free.length || w.missed.length).sort((a, b) => b.start.localeCompare(a.start));
}
function weekBlock(w, open) {
  const c = noFee() ? null : D.clinic; const b = w.bill; const cur = w.start === thisWeek().start; // πακέτο / μόνο leads: χωρίς στήλες αμοιβής
  const share = isShareModel(); const pct = share ? (+c.sharePct || 50) : 50;
  const net = b ? +b.total : +w.came.reduce((s, l) => s + astraFee(l), 0).toFixed(2);
  const vat = b ? +b.vat : +(net * 0.24).toFixed(2); const gross = b ? +b.gross : +(net + vat).toFixed(2);
  const pc = b ? (PAY[b.payStatus || 'pending'] || PAY.pending) : null;
  const nCame = w.came.length + w.free.length;
  const cameRows = w.came.map((l) => {
    const amt = +l.amount || 0; const byAmt = amt > 0 && (share || !(c && c.feeFixed));
    return `<tr><td><b>${esc(l.name)}</b></td><td class="mono" style="white-space:nowrap">${dShort(l.attendedAt || l.saleDate || l.createdTime)}</td>
      <td class="num">${amt > 0 ? eur(amt) : '—'}</td>
      ${c ? `<td class="num">${byAmt ? eur(amt / 1.24) : '—'}</td>
      <td class="num"><b>${eur(astraFee(l))}</b>${byAmt ? '' : `<div style="font-size:11px;font-weight:400;color:var(--soft)">${c.feeFixed ? 'σταθερή αμοιβή' : c.feeNoAmountZero ? 'ήρθε, δεν ολοκλήρωσε' : 'δεν έχει καταχωρηθεί ποσό'}</div>`}</td>` : ''}</tr>`;
  }).join('') + w.free.map((l) => `<tr><td><b>${esc(l.name)}</b></td><td class="mono" style="white-space:nowrap">${dShort(l.attendedAt)}</td><td class="num">—</td>${c ? '<td class="num">—</td><td class="num"><b>' + eur(0) + '</b><div style="font-size:11px;font-weight:400;color:var(--soft)">ήρθε χωρίς αγορά</div></td>' : ''}</tr>`).join('');
  const foot = c && w.came.length ? `<tr><td colspan="4" style="text-align:right;color:var(--soft)">Αμοιβή astra (καθαρό)</td><td class="num"><b>${eur(net)}</b></td></tr>
      <tr><td colspan="4" style="text-align:right;color:var(--soft)">ΦΠΑ 24%</td><td class="num">${eur(vat)}</td></tr>
      <tr><td colspan="4" style="text-align:right"><b>Σύνολο ${b ? 'εκκαθάρισης' : '(εκτίμηση)'}</b></td><td class="num"><b>${eur(gross)}</b></td></tr>` : '';
  return `<details class="card wk"${open ? ' open' : ''}>
    <summary><b class="mono">${wkText(w.start, w.end)}</b>
      <span class="chip won">${nCame} ${nCame === 1 ? 'ήρθε' : 'ήρθαν'}</span>
      <span class="chip ${w.missed.length ? 'lost' : 'plain'}">${w.missed.length} δεν ${w.missed.length === 1 ? 'ήρθε' : 'ήρθαν'}</span>
      ${c ? `<span class="wkamt mono"><b>${eur(gross)}</b></span>` : ''}
      ${pc ? `<span class="chip ${pc[1]}">${pc[0]}</span>` : (cur ? '<span class="chip plain">τρέχουσα · κλείνει τη Δευτέρα</span>' : '')}</summary>
    <div class="wkbody">
      <h4>Ήρθαν <span class="chip won">${nCame}</span></h4>
      ${nCame ? `<div class="tablewrap"><table><thead><tr><th>Ασθενής</th><th>Ημέρα</th><th class="num">Πλήρωσε</th>${c ? `<th class="num">Χωρίς ΦΠΑ (÷ 1,24)</th><th class="num">Αμοιβή astra (${pct}%)</th>` : ''}</tr></thead><tbody>${cameRows}${foot}</tbody></table></div>` : '<div class="wkempty">Κανένα ραντεβού που να έγινε αυτή την εβδομάδα.</div>'}
      <h4>Δεν ήρθαν <span class="chip ${w.missed.length ? 'lost' : 'plain'}">${w.missed.length}</span></h4>
      ${w.missed.length ? w.missed.map((m) => `<div class="todayrow"><div class="who"><b>${esc(m.name)}</b></div><span class="due">${dShort(m.day)}</span><span class="chip ${m.kind === 'cancel' ? 'cancel' : 'noshow'}" style="margin-left:auto">${m.kind === 'cancel' ? 'Ακύρωσε' : 'Δεν ήρθε'}</span></div>`).join('')
        + '<div class="wkempty" style="padding-top:6px">Χωρίς χρέωση — η ομάδα της astra τους ξανακαλεί για νέο ραντεβού.</div>' : '<div class="wkempty">Κανείς ✓</div>'}
    </div></details>`;
}
function renderBills() {
  const body = document.getElementById('pBody');
  const est = currentWeekEstimate();
  const open = D.bills.filter((b) => (b.payStatus || 'pending') !== 'paid');
  const due = open.reduce((s, b) => s + (+b.gross || 0), 0);
  const tiles = `<div class="tiles section">
      ${tile('Ανοιχτό υπόλοιπο', eur(due), open.length ? open.length + ' εκκαθαρίσεις προς πληρωμή' : 'Όλα εξοφλημένα ✓')}
      ${est ? tile('Τρέχουσα εβδομάδα (εκτίμηση)', eur(est.gross), (est.share ? `${est.n} πωλήσεις × ${est.pct}% επί καθαρού` : `${est.n} ραντεβού που έγιναν` + (est.opts.length ? '' : ` × ${eur(est.fee)}`)) + ' · κλείνει τη Δευτέρα') : ''}
      ${tile('Πληρωμένα συνολικά', eur(D.bills.filter((b) => b.payStatus === 'paid').reduce((s, b) => s + (+b.gross || 0), 0)), '')}
    </div>`;
  const how = est ? `<p style="color:var(--soft);font-size:13px;margin:-4px 0 14px">${est.share
    ? `Η αμοιβή της astra είναι ${est.pct}% επί του καθαρού ποσού (χωρίς ΦΠΑ) κάθε πώλησης που κλείνει. Κάθε Δευτέρα κλείνει η εκκαθάριση της προηγούμενης εβδομάδας· τα ποσά παρακάτω περιλαμβάνουν ΦΠΑ 24%.`
    : `Η αμοιβή της astra είναι το 50% της καθαρής αξίας (χωρίς ΦΠΑ) όσων πληρώθηκαν σε κάθε ραντεβού που πραγματοποιήθηκε (αν δεν έχει καταχωρηθεί ακόμη ποσό: ${est.opts.length ? est.opts.map((o) => `${esc(o.label)}: ${eur(o.fee)}`).join(' · ') : eur(est.fee)}) (το επιβεβαιώνετε με «Έγινε» στην καρτέλα Ραντεβού). Κάθε Δευτέρα κλείνει η εκκαθάριση της προηγούμενης εβδομάδας· τα ποσά παρακάτω περιλαμβάνουν ΦΠΑ 24%.`}</p>` : '';
  /* Κάθε εβδομάδα = κουμπί που ανοίγει: ποιοι ήρθαν (πλήρωσε → χωρίς ΦΠΑ → 50 %), ποιοι δεν ήρθαν, σύνολο εκκαθάρισης. */
  const weeks = weeksData().filter((w) => w.bill || w.came.length);
  body.innerHTML = tiles + `<h3 class="sectionhead">Εβδομαδιαίες εκκαθαρίσεις</h3>` + how
    + (weeks.length ? weeks.map((w, i) => weekBlock(w, i === 0)).join('') : '<div class="card empty">Καμία εκκαθάριση ακόμα — η πρώτη κλείνει την επόμενη Δευτέρα.</div>')
    + `<p style="color:var(--soft);font-size:12.5px;margin-top:22px">Η πληρωμή γίνεται αυτόματα με την πάγια εντολή SEPA, ή με τραπεζική κατάθεση αν δεν έχει ενεργοποιηθεί. Για οτιδήποτε: info@astramarketing.gr</p>`;
}
/* ---- Tab «Ξεκίνημα»: το μόνο που κάνει ο νέος πελάτης μόνος του είναι η σύνδεση του ημερολογίου (οδηγία 6/12/2026 — στοιχεία, πληρωμή και
   Meta γίνονται στο onboarding call). Εμφανίζεται σε κλινικές με συμφωνία, μέχρι να συνδεθεί το ημερολόγιο. ---- */
let startInit = false;
function startTabSetup() {
  const c = D.clinic, tab = document.getElementById('startTab'); if (!tab) return;
  const on = !!(c && c.dealAmount != null && !c.calConnected);
  tab.hidden = !on;
  if (!on) { if (pTab === 'start') pTab = 'stats'; }
  else if (!startInit) { startInit = true; if (pTab === 'stats') pTab = 'start'; }
  document.querySelectorAll('#pTabs button').forEach((x) => x.classList.toggle('on', x.dataset.ptab === pTab));
}
function renderStart() {
  const body = document.getElementById('pBody');
  body.innerHTML = `<div class="obwrap">
      <div class="obintro"><div class="big">Καλώς ήρθατε</div>Ένα βήμα για να ξεκινήσουμε: συνδέστε το ημερολόγιό σας, ώστε να κλείνουμε ραντεβού μόνο σε ώρες που είστε ελεύθεροι. Χρειάζεται ένα λεπτό.</div>
      <div class="card setcard" id="obCal"></div>
    </div>`;
  renderAvailInto(document.getElementById('obCal'));
}
/* ---- Διαθεσιμότητα για ραντεβού (clinic-cal): η astra βλέπει ΜΟΝΟ ποιες ώρες είναι πιασμένες, όχι τα ραντεβού.
   Τρεις στενές άδειες Google: διαθεσιμότητα · ονόματα ημερολογίων · δικό της ημερολόγιο «Ραντεβού Astra» για ό,τι κλείνει η ίδια. ---- */
const AV = { st: null, cals: null };
const AV_DAYS = [[1, 'Δευτέρα'], [2, 'Τρίτη'], [3, 'Τετάρτη'], [4, 'Πέμπτη'], [5, 'Παρασκευή'], [6, 'Σάββατο'], [0, 'Κυριακή']];
async function avStatus(force) {
  if (AV.st && !force) return AV.st;
  try { AV.st = await callFunction('clinic-cal', { action: 'status' }); } catch (e) { AV.st = { error: e.message }; }
  return AV.st;
}
function avConnect(st) {
  return new Promise((resolve, reject) => {
    if (!st.clientId) return reject(new Error('Η σύνδεση Google δεν έχει ρυθμιστεί ακόμη — ενημερώστε την astra.'));
    if (!gcal.gisReady()) return reject(new Error('Το Google δεν φόρτωσε — ανανεώστε τη σελίδα.'));
    google.accounts.oauth2.initCodeClient({
      client_id: st.clientId, scope: [...st.scopes, 'https://www.googleapis.com/auth/userinfo.email'].join(' '), ux_mode: 'popup',
      callback: async (resp) => {
        if (resp.error) return reject(new Error('Η σύνδεση δεν ολοκληρώθηκε.'));
        try { resolve(await callFunction('clinic-cal', { action: 'save', code: resp.code })); } catch (e) { reject(e); }
      },
      error_callback: () => reject(new Error('Η σύνδεση ακυρώθηκε.')),
    }).requestCode();
  });
}
async function renderAvailInto(el) {
  el.innerHTML = '<div class="desc">Φόρτωση…</div>';
  const st = await avStatus();
  if (st.error) { el.innerHTML = `<div class="desc">Μη διαθέσιμο αυτή τη στιγμή (${esc(st.error)}).</div>`; return; }
  if (!st.connected) {
    el.innerHTML = `<h3>Διαθεσιμότητα για ραντεβού</h3>
      <div class="desc">Συνδέστε μία φορά το Google Calendar σας, ώστε να κλείνουμε ραντεβού μόνο σε ώρες που είστε ελεύθεροι.</div>
      <ul class="avlist">
        <li><b>Βλέπουμε μόνο ποιες ώρες είναι πιασμένες.</b> Όχι ονόματα ασθενών, όχι τίτλους, όχι σημειώσεις — η Google δεν μας τα δίνει με αυτή την άδεια.</li>
        <li><b>Γράφουμε μόνο σε ένα ξεχωριστό ημερολόγιο «Ραντεβού Astra»</b> που δημιουργείται στον λογαριασμό σας. Τα δικά σας ραντεβού δεν αγγίζονται.</li>
        <li>Αφαιρείτε την πρόσβαση όποτε θέλετε, από εδώ.</li>
      </ul>
      <button class="btn primary" id="avConnect">Σύνδεση με Google</button>
      <div class="fhint" style="margin-top:10px">Στην οθόνη της Google αφήστε τσεκαρισμένα και τα τρία κουτάκια.</div>`;
    el.querySelector('#avConnect').onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Σύνδεση…';
      try { await avConnect(st); AV.st = null; AV.cals = null; alertBox('Το ημερολόγιό σας συνδέθηκε ✓'); if (D.clinic) D.clinic.calConnected = true; if (pTab === 'start') { pTab = 'calendar'; startTabSetup(); renderRoot(); } else renderAvailInto(el); }
      catch (err) { alertBox(err.message); b.disabled = false; b.textContent = 'Σύνδεση με Google'; }
    };
    return;
  }
  if (!AV.cals) { try { const r = await callFunction('clinic-cal', { action: 'calendars' }); AV.cals = r.calendars || []; if (r.tz) st.tz = r.tz; } catch { AV.cals = []; } }
  const busy = new Set(st.busyCalendars || ['primary']); const h = st.hours || {};
  el.innerHTML = `<h3>Διαθεσιμότητα για ραντεβού</h3>
    <div class="desc">Συνδεδεμένο${st.email ? ' (' + esc(st.email) + ')' : ''} ✓ — βλέπουμε μόνο πιασμένες ώρες· τα ραντεβού που κλείνουμε μπαίνουν στο ημερολόγιό σας «Ραντεβού Astra».</div>
    ${AV.cals.length ? `<div class="avsec"><b>Ποια ημερολόγια δείχνουν ότι είστε απασχολημένοι;</b>
      ${AV.cals.map((c) => `<label class="avrow"><input type="checkbox" data-avcal="${esc(c.id)}"${busy.has(c.id) ? ' checked' : ''}> ${esc(c.name)}${c.primary ? ' <span class="tmeta">(κύριο)</span>' : ''}</label>`).join('')}</div>` : ''}
    <div class="avsec"><b>Ώρες που δέχεστε ραντεβού</b>
      ${AV_DAYS.map(([d, n]) => { const v = h[d]; return `<div class="avday"><label class="avrow"><input type="checkbox" data-avon="${d}"${v ? ' checked' : ''}> ${n}</label>
        <input type="time" data-avfrom="${d}" value="${v ? v[0] : '10:00'}" step="900"><span>–</span><input type="time" data-avto="${d}" value="${v ? v[1] : '20:00'}" step="900"></div>`; }).join('')}</div>
    <div class="avsec"><b>Ζώνη ώρας</b>
      <select id="avTz">${(() => { let zs = []; try { zs = Intl.supportedValuesOf('timeZone'); } catch { zs = ['Europe/Athens', 'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Europe/Madrid', 'Europe/Rome', 'Europe/Nicosia', 'Asia/Dubai', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney']; }
        const cur = st.tz || 'Europe/Athens'; if (!zs.includes(cur)) zs = [cur, ...zs];
        return zs.map((z) => `<option value="${esc(z)}"${z === cur ? ' selected' : ''}>${esc(z.replace(/_/g, ' '))}</option>`).join(''); })()}</select>
      <div class="fhint" id="avTzNow"></div></div>
    <div class="avsec"><b>Διάρκεια ραντεβού</b>
      <select id="avSlot">${[15, 20, 30, 45, 60, 90, 120].map((m) => `<option value="${m}"${+st.slotMinutes === m ? ' selected' : ''}>${m} λεπτά</option>`).join('')}</select></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button class="btn small primary" id="avSave">Αποθήκευση</button><button class="btn small" id="avOff">Αποσύνδεση</button></div>
    <div class="avsec" id="avPrev"><b>Τι βλέπει η astra</b><div class="fhint">Φόρτωση…</div></div>`;
  const prev = async () => {
    const box = el.querySelector('#avPrev'); if (!box) return;
    try {
      const r = await callFunction('clinic-cal', { action: 'slots', days: 7 });
      const day = (d) => new Date(d + 'T12:00').toLocaleDateString('el-GR', { weekday: 'short', day: 'numeric', month: 'short' });
      box.innerHTML = '<b>Τι βλέπει η astra</b><div class="fhint">Μόνο αυτές τις ελεύθερες ώρες των επόμενων 7 ημερών:</div>'
        + (r.days.length ? r.days.map((x) => `<div class="avprev"><span>${day(x.date)}</span><span>${x.times.join(' · ')}</span></div>`).join('') : '<div class="fhint">Καμία ελεύθερη ώρα τις επόμενες 7 μέρες.</div>');
    } catch (e) { box.innerHTML = `<b>Τι βλέπει η astra</b><div class="fhint">Δεν διαβάζεται η διαθεσιμότητα (${esc(e.message)}).</div>`; }
  };
  const tzNow = () => { const z = el.querySelector('#avTz').value; try { el.querySelector('#avTzNow').textContent = 'Η ώρα εκεί τώρα: ' + new Date().toLocaleTimeString('el-GR', { timeZone: z, hour: '2-digit', minute: '2-digit' }) + ' — οι ώρες και τα ραντεβού υπολογίζονται σε αυτή τη ζώνη.'; } catch { /* ok */ } };
  tzNow(); el.querySelector('#avTz').onchange = tzNow;
  prev();
  el.querySelector('#avSave').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true;
    const hours = {}; AV_DAYS.forEach(([d]) => { hours[d] = el.querySelector(`[data-avon="${d}"]`).checked ? [el.querySelector(`[data-avfrom="${d}"]`).value, el.querySelector(`[data-avto="${d}"]`).value] : null; });
    const cals = [...el.querySelectorAll('[data-avcal]:checked')].map((x) => x.dataset.avcal);
    try { await callFunction('clinic-cal', { action: 'settings', hours, tz: el.querySelector('#avTz').value, slotMinutes: +el.querySelector('#avSlot').value, busyCalendars: cals.length ? cals : ['primary'] }); AV.st = null; alertBox('Αποθηκεύτηκε ✓'); renderAvailInto(el); }
    catch (err) { alertBox(err.message); b.disabled = false; }
  };
  el.querySelector('#avOff').onclick = async (e) => {
    const b = e.currentTarget;
    if (!txtIs(b, 'Σίγουρα;')) { b.textContent = 'Σίγουρα;'; setTimeout(() => { b.textContent = 'Αποσύνδεση'; }, 2500); return; }
    b.disabled = true;
    try { await callFunction('clinic-cal', { action: 'disconnect' }); AV.st = null; AV.cals = null; alertBox('Η πρόσβαση αφαιρέθηκε.'); renderAvailInto(el); }
    catch (err) { alertBox(err.message); b.disabled = false; }
  };
}
/* ---- Tab «Ημερολόγιο»: το Google Calendar της κλινικής μέσα στο portal — σύνδεση ΜΙΑ φορά, μετά για πάντα ---- */
const CAL = { status: null, offset: 0, cache: {}, loading: false };
const calMonth = () => { const d = new Date(); const x = new Date(d.getFullYear(), d.getMonth() + CAL.offset, 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); };
const TIMES = (() => { const o = []; for (let h = 8; h <= 21; h++) for (const m of ['00', '30']) o.push(String(h).padStart(2, '0') + ':' + m); return o; })();
async function calStatus() {
  if (CAL.status) return CAL.status;
  try { CAL.status = await callFunction('client-gcal-auth', { action: 'status' }); }
  catch (e) { CAL.status = { error: e.message }; }
  return CAL.status;
}
function loadCalMonth(mk) {
  if (CAL.cache[mk]) return;
  CAL.cache[mk] = 'loading';
  gcal.listEvents({ clientId: CAL.status.clientId }, CAL.status.calendarId || 'primary', mk)
    .then((evs) => { CAL.cache[mk] = evs; if (pTab === 'calendar') renderCal(); })
    .catch((e) => { CAL.cache[mk] = e.code === 'connect_needed' ? 'connect' : 'error'; if (pTab === 'calendar') renderCal(); });
}
async function renderCal() {
  const body = document.getElementById('pBody');
  const st = await calStatus();
  if (pTab !== 'calendar') return;
  if (st.error) { body.innerHTML = `<div class="card empty">Το ημερολόγιο δεν είναι διαθέσιμο αυτή τη στιγμή (${esc(st.error)}).</div>`; return; }
  if (!st.connected) { // χωρίς την παλιά (πλήρη) σύνδεση: μόνο η σύνδεση διαθεσιμότητας — η astra δεν βλέπει τα ραντεβού
    body.innerHTML = '<div class="card setcard" id="avCalCard" style="max-width:640px"></div>';
    renderAvailInto(document.getElementById('avCalCard'));
    return;
  }
  const mk = calMonth(); loadCalMonth(mk);
  const today = todayISO(), tomorrow = addDays(1);
  const [y, m] = mk.split('-').map(Number);
  const first = new Date(y, m - 1, 1), daysIn = new Date(y, m, 0).getDate(), startDow = (first.getDay() + 6) % 7;
  const gc = CAL.cache[mk];
  const byDate = {};
  if (Array.isArray(gc)) gc.forEach((ev) => { (byDate[ev.date] = byDate[ev.date] || []).push({ ...ev, kind: 'g' }); });
  /* Ραντεβού που έκλεισε η astra από τα leads (ημερομηνία + ώρα αν έχει οριστεί) — εμφανίζονται ως ένδειξη, δεν επεξεργάζονται εδώ */
  D.leads.filter((l) => l.status === 'rv' && l.nextAction && String(l.nextAction).slice(0, 7) === mk)
    .forEach((l) => { const k = String(l.nextAction).slice(0, 10); (byDate[k] = byDate[k] || []).push({ id: 'lead-' + l.id, title: (l.apptTime ? hhmm(l.apptTime) + ' ' : '') + 'astra: ' + l.name, start: hhmm(l.apptTime), kind: 'lead' }); });
  const chip = (ev) => ev.kind === 'lead'
    ? `<span class="calev act" title="${esc(ev.title)}">${esc(ev.title)}</span>`
    : `<button class="calev gev" data-gev="${esc(ev.id)}" title="${esc(ev.title + (ev.start ? ' · ' + ev.start : ''))}">${ev.start ? `<span class="mono">${ev.start}</span> ` : ''}${esc(ev.title)}</button>`;
  let cells = '';
  for (let i = 0; i < startDow; i++) cells += '<div class="calday dim"></div>';
  for (let d = 1; d <= daysIn; d++) {
    const key = `${mk}-${String(d).padStart(2, '0')}`; const evs = (byDate[key] || []).sort((a, b) => String(a.start).localeCompare(String(b.start)));
    cells += `<div class="calday${key === today ? ' today' : ''}" data-date="${key}"><div class="dn">${d}</div>${evs.slice(0, 5).map(chip).join('')}${evs.length > 5 ? `<div class="calmore">+${evs.length - 5} ακόμα</div>` : ''}${evs.length > 2 ? `<div class="calmore m">+${evs.length - 2}</div>` : ''}</div>`;
  }
  for (let t = startDow + daysIn; t % 7 !== 0; t++) cells += '<div class="calday dim"></div>';
  const days = Object.keys(byDate).filter((k) => k >= today).sort();
  const agenda = days.length ? days.map((k) => `<div class="taskday${k === today ? ' today' : ''}">${new Date(k + 'T12:00:00').toLocaleDateString('el-GR', { weekday: 'long', day: 'numeric', month: 'long' })}${k === today ? ' · σήμερα' : k === tomorrow ? ' · αύριο' : ''}</div>`
    + byDate[k].sort((a, b) => String(a.start).localeCompare(String(b.start))).map((ev) => ev.kind === 'lead'
      ? `<div class="agrow" style="cursor:default"><span class="mono">ραντεβού</span><span>${esc(ev.title)}</span></div>`
      : `<button class="agrow" data-gev="${esc(ev.id)}"><span class="mono">${ev.start ? ev.start + (ev.end ? '–' + ev.end : '') : 'όλη μέρα'}</span><span>${esc(ev.title)}</span></button>`).join('')).join('')
    : '<div class="empty">Κανένα επόμενο ραντεβού αυτόν τον μήνα.</div>';
  body.innerHTML = `
    <div class="filters" style="align-items:center">
      <button class="btn small" id="calPrev">‹</button><b class="mono" id="calTitle" style="min-width:90px;text-align:center">${mLabel(mk)}</b><button class="btn small" id="calNext">›</button>
      <button class="btn small" id="calToday">Σήμερα</button>
      <button class="btn primary small" id="calNew" style="margin-left:auto">+ Ραντεβού</button>
    </div>
    <p style="color:var(--soft);font-size:12.5px;margin:-4px 0 12px">${gc === 'loading' ? 'Φόρτωση από το Google Calendar…' : gc === 'error' ? 'Σφάλμα ανάγνωσης — δοκιμάστε ανανέωση.' : gc === 'connect' ? 'Η σύνδεση Google χρειάζεται ανανέωση — ξανασυνδεθείτε από το tab «Λογαριασμός».' : 'Συνδεδεμένο με το Google Calendar σας' + (st.email ? ' (' + esc(st.email) + ')' : '') + ' · κλικ σε μέρα = νέο ραντεβού, κλικ σε ραντεβού = αλλαγή.'}</p>
    <div class="card" id="calGrid" style="overflow:hidden"><div class="calhead"><div>Δευ</div><div>Τρί</div><div>Τετ</div><div>Πέμ</div><div>Παρ</div><div>Σάβ</div><div>Κυρ</div></div><div class="calgrid">${cells}</div></div>
    <div class="card" id="calAgenda">${agenda}</div>`;
  document.getElementById('calPrev').onclick = () => { CAL.offset--; renderCal(); };
  document.getElementById('calNext').onclick = () => { CAL.offset++; renderCal(); };
  document.getElementById('calToday').onclick = () => { CAL.offset = 0; renderCal(); };
  document.getElementById('calNew').onclick = () => openCev(null, today);
}
document.getElementById('pBody').addEventListener('click', (e) => {
  if (pTab !== 'calendar') return;
  const g = e.target.closest('[data-gev]');
  if (g) { const ev = Object.values(CAL.cache).filter(Array.isArray).flat().find((x) => x.id === g.dataset.gev); if (ev) openCev(ev); return; }
  const day = e.target.closest('.calday:not(.dim)');
  if (day && !e.target.closest('.calev')) openCev(null, day.dataset.date);
});
/* ---- modal ραντεβού ---- */
let cevId = null;
const fillTimes = (sel, v) => { sel.innerHTML = '<option value="">—</option>' + TIMES.map((t) => `<option${t === v ? ' selected' : ''}>${t}</option>`).join(''); };
function openCev(ev, date) {
  cevId = ev ? ev.id : null;
  document.getElementById('cevTitle').textContent = ev ? 'Αλλαγή ραντεβού' : 'Νέο ραντεβού';
  document.getElementById('cev_title').value = ev ? ev.title : '';
  document.getElementById('cev_date').value = ev ? ev.date : (date || todayISO());
  fillTimes(document.getElementById('cev_start'), ev ? ev.start : '10:00'); fillTimes(document.getElementById('cev_end'), ev ? ev.end : '10:30');
  const phone = ev && /Τηλ:\s*(.+)/.exec(ev.desc || ''); document.getElementById('cev_phone').value = phone ? phone[1].trim() : '';
  document.getElementById('cev_desc').value = ev ? (ev.desc || '').replace(/Τηλ:.*\n?/, '').trim() : '';
  document.getElementById('cevDelete').hidden = !ev;
  document.getElementById('cevModal').hidden = false;
  document.getElementById('cev_title').focus();
}
document.getElementById('cevClose').onclick = () => { document.getElementById('cevModal').hidden = true; };
document.getElementById('cev_start').addEventListener('change', (e) => { const i = TIMES.indexOf(e.target.value); const end = document.getElementById('cev_end'); if (i >= 0 && (!end.value || end.value <= e.target.value)) end.value = TIMES[Math.min(i + 1, TIMES.length - 1)]; });
document.getElementById('cevSave').onclick = async () => {
  const title = document.getElementById('cev_title').value.trim(); if (!title) { alertBox('Γράψτε τίτλο.'); return; }
  const phone = document.getElementById('cev_phone').value.trim(); const notes = document.getElementById('cev_desc').value.trim();
  const ev = { title, date: document.getElementById('cev_date').value || todayISO(), start: document.getElementById('cev_start').value, end: document.getElementById('cev_end').value, desc: (phone ? 'Τηλ: ' + phone + '\n' : '') + notes };
  const b = document.getElementById('cevSave'); b.disabled = true;
  try {
    const cal = CAL.status.calendarId || 'primary';
    if (cevId) await gcal.patchEvent(CAL.status.clientId, cal, cevId, ev); else await gcal.createEvent(CAL.status.clientId, cal, ev);
    delete CAL.cache[ev.date.slice(0, 7)]; delete CAL.cache[calMonth()];
    document.getElementById('cevModal').hidden = true; alertBox(cevId ? 'Το ραντεβού ενημερώθηκε ✓' : 'Το ραντεβού προστέθηκε στο Google Calendar σας ✓'); renderCal();
  } catch (e) { alertBox(e.message); }
  b.disabled = false;
};
document.getElementById('cevDelete').onclick = async () => {
  const b = document.getElementById('cevDelete');
  if (!txtIs(b, 'Σίγουρα;')) { b.textContent = 'Σίγουρα;'; setTimeout(() => { b.textContent = 'Διαγραφή'; }, 2500); return; }
  b.disabled = true;
  try { await gcal.deleteEvent(CAL.status.clientId, CAL.status.calendarId || 'primary', cevId); CAL.cache = {}; document.getElementById('cevModal').hidden = true; alertBox('Το ραντεβού διαγράφηκε.'); renderCal(); }
  catch (e) { alertBox(e.message); }
  b.disabled = false; b.textContent = 'Διαγραφή';
};
async function renderAccount() {
  const av = document.getElementById('avCard'); if (av) renderAvailInto(av);
  const st = await calStatus(); const el = document.getElementById('gcState'); const b = document.getElementById('gcDisconnect');
  el.textContent = st.error ? 'Μη διαθέσιμο αυτή τη στιγμή.' : st.connected ? `Συνδεδεμένο${st.email ? ' (' + st.email + ')' : ''} — τα ραντεβού σας φαίνονται στο tab «Ημερολόγιο».` : 'Δεν έχει συνδεθεί. Η σύνδεση γίνεται από το tab «Ημερολόγιο».';
  document.getElementById('gcOldCard').hidden = !st.connected; // η παλιά πλήρης σύνδεση φαίνεται μόνο σε όποιον την έχει ήδη
  b.hidden = !st.connected;
  b.onclick = async () => {
    if (!txtIs(b, 'Σίγουρα;')) { b.textContent = 'Σίγουρα;'; setTimeout(() => { b.textContent = 'Αποσύνδεση Google'; }, 2500); return; }
    b.disabled = true;
    try { await callFunction('client-gcal-auth', { action: 'disconnect' }); gcal.dropTok(); CAL.status = null; CAL.cache = {}; alertBox('Το Google Calendar αποσυνδέθηκε.'); renderAccount(); }
    catch (e) { alertBox(e.message); }
    b.disabled = false; b.textContent = 'Αποσύνδεση Google';
  };
}
/* ---- Tab «Αρχείο leads»: παλιά leads της κλινικής που κάλεσε η ομάδα της astra και το αποτέλεσμα ---- */
const AR_MISTAKE = /κατά λάθος/i;
function arOutcome(r) {
  if (r.astraStage === 'noans') return ['Δεν απάντησε', 'epik'];
  if (r.astraStage === 'lost') return AR_MISTAKE.test(r.ourNotes || '') ? ['Συμπλήρωσε τη φόρμα κατά λάθος', 'plain'] : ['Δεν ενδιαφέρεται', 'lost'];
  if (r.astraStage === 'think' || r.astraStage === 'epik') return ['Απάντησε · θα το σκεφτεί', 'rv'];
  if (r.astraStage === 'rv') return ['Ραντεβού κλεισμένο', 'rv'];
  if (r.astraStage === 'won' || r.astraStage === 'show') return ['Ήρθε στο ιατρείο', 'won'];
  return ['Σε επικοινωνία', 'plain'];
}
let archiveF = '';
function renderArchive() {
  const body = document.getElementById('pBody');
  const all = D.archive || [];
  const groups = {}; all.forEach((r) => { const k = arOutcome(r)[0]; groups[k] = (groups[k] || 0) + 1; });
  const order = Object.entries(groups).sort((a, b) => b[1] - a[1]);
  const ls = archiveF ? all.filter((r) => arOutcome(r)[0] === archiveF) : all;
  const pct = (n) => Math.round((n / (all.length || 1)) * 100) + '%';
  body.innerHTML = `
    <div class="tiles section">
      ${tile('Leads που καλέσαμε', String(all.length), 'από το αρχείο σας, τα πιο πρόσφατα')}
      ${order.slice(0, 3).map(([k, n]) => tile(esc(k), String(n), pct(n) + ' των κλήσεων')).join('')}
    </div>
    <p style="color:var(--soft);font-size:13px;margin:-4px 0 14px">Η ομάδα της astra κάλεσε τα πιο πρόσφατα leads του αρχείου σας (με βάση την ημερομηνία που ήρθαν). Όσοι απάντησαν και θέλουν να το σκεφτούν μένουν σε επικοινωνία μαζί μας.</p>
    <div class="pill-row"><button type="button" class="chip ${archiveF ? 'plain' : 'rv'}" data-arf="" style="cursor:pointer;border:0">Όλα · ${all.length}</button>${order.map(([k, n]) => `<button type="button" class="chip ${archiveF === k ? 'rv' : 'plain'}" data-arf="${esc(k)}" style="cursor:pointer;border:0">${esc(k)} · ${n}</button>`).join('')}</div>
    <div class="card tablewrap"><table><thead><tr><th>Ενδιαφερόμενος</th><th>Υπηρεσία</th><th>Ήρθε το lead</th><th>Κλήση</th><th>Αποτέλεσμα</th></tr></thead><tbody>
      ${ls.map((r) => {
        const o = arOutcome(r);
        const d = r.createdTime ? new Date(r.createdTime) : null, c = r.calledAt ? new Date(r.calledAt) : null;
        return `<tr><td><b>${esc(r.name)}</b></td><td style="font-size:12.5px">${esc(r.category || '—')}</td>
          <td class="mono">${d && !isNaN(d) ? d.toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td>
          <td class="mono" style="font-size:12.5px">${c && !isNaN(c) ? c.toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) : '—'}${(+r.calls || 0) > 1 ? ` <span style="color:var(--soft)">· ${r.calls} κλήσεις</span>` : ''}</td>
          <td><span class="chip ${o[1]}">${esc(o[0])}</span></td></tr>`;
      }).join('') || '<tr><td colspan="5" class="empty">Τίποτα ακόμα.</td></tr>'}
    </tbody></table></div>`;
  body.querySelectorAll('[data-arf]').forEach((b) => b.addEventListener('click', () => { archiveF = b.dataset.arf; renderArchive(); }));
}

/* Rebooks: ραντεβού του ημερολογίου της κλινικής που δεν ήρθαν ποτέ — τους καλεί η astra για νέο ραντεβού. */
const rbOutcome = (r) => (r.astraStage ? arOutcome(r) : ['Δεν έχει κληθεί ακόμη', 'plain']);
let rebookF = '';
function renderRebooks() {
  const body = document.getElementById('pBody');
  const all = [...(D.rebooks || [])].sort((a, b) => String(a.createdTime || '').localeCompare(String(b.createdTime || '')));
  const groups = {}; all.forEach((r) => { const k = rbOutcome(r)[0]; groups[k] = (groups[k] || 0) + 1; });
  const order = Object.entries(groups).sort((a, b) => b[1] - a[1]);
  const ls = rebookF ? all.filter((r) => rbOutcome(r)[0] === rebookF) : all;
  const called = all.filter((r) => r.astraStage).length, booked = all.filter((r) => ['rv', 'won', 'show'].includes(r.astraStage)).length;
  body.innerHTML = `
    <div class="tiles section">
      ${tile('Ραντεβού που δεν ήρθαν', String(all.length), 'από το ημερολόγιό σας')}
      ${tile('Τους καλέσαμε', String(called), 'από ' + all.length)}
      ${tile('Νέο ραντεβού', String(booked), 'ξανακλείστηκαν')}
    </div>
    <p style="color:var(--soft);font-size:13px;margin:-4px 0 14px">Πελάτες που είχαν κλείσει ραντεβού και δεν ήρθαν ποτέ. Η ομάδα της astra τους καλεί για να κλείσουν νέο ραντεβού.</p>
    <div class="pill-row"><button type="button" class="chip ${rebookF ? 'plain' : 'rv'}" data-rbf="" style="cursor:pointer;border:0">Όλα · ${all.length}</button>${order.map(([k, n]) => `<button type="button" class="chip ${rebookF === k ? 'rv' : 'plain'}" data-rbf="${esc(k)}" style="cursor:pointer;border:0">${esc(k)} · ${n}</button>`).join('')}</div>
    <div class="card tablewrap"><table><thead><tr><th>Πελάτης</th><th>Θεραπεία</th><th>Ραντεβού που χάθηκε</th><th>Κλήση</th><th>Αποτέλεσμα</th><th>Σημειώσεις</th></tr></thead><tbody>
      ${ls.map((r) => {
        const o = rbOutcome(r); const c = r.calledAt ? new Date(r.calledAt) : null;
        const tel = String(r.phone || '').replace(/[^\d+]/g, '');
        return `<tr><td><b>${esc(r.name)}</b>${tel ? `<div class="mono" style="font-size:12px"><a href="tel:${esc(tel)}">${esc(r.phone)}</a></div>` : ''}</td><td style="font-size:12.5px">${esc(r.category || '—')}</td>
          <td class="mono" style="font-size:12.5px">${esc(r.appt || '—')}</td>
          <td class="mono" style="font-size:12.5px">${c && !isNaN(c) ? c.toLocaleDateString('el-GR', { day: 'numeric', month: 'short' }) : '—'}${(+r.calls || 0) > 1 ? ` <span style="color:var(--soft)">· ${r.calls} κλήσεις</span>` : ''}</td>
          <td><span class="chip ${o[1]}">${esc(o[0])}</span></td>
          <td style="font-size:12.5px;max-width:280px;white-space:normal">${esc(r.ourNotes || '—')}</td></tr>`;
      }).join('') || '<tr><td colspan="6" class="empty">Τίποτα ακόμα.</td></tr>'}
    </tbody></table></div>`;
  body.querySelectorAll('[data-rbf]').forEach((b) => b.addEventListener('click', () => { rebookF = b.dataset.rbf; renderRebooks(); }));
}

function renderRoot() {
  document.getElementById('pAccount').hidden = pTab !== 'account';
  document.getElementById('pBody').hidden = pTab === 'account';
  if (pTab === 'account') return renderAccount();
  if (pTab === 'start') return renderStart();
  if (pTab === 'appts') return renderAppts();
  if (pTab === 'journey') return renderJourney();
  if (pTab === 'bills') return renderBills();
  if (pTab === 'calendar') return renderCal();
  if (pTab === 'archive') return renderArchive();
  if (pTab === 'rebooks') return renderRebooks();
  if (pTab === 'leads') return renderLeadsMgr();
  return render();
}
document.getElementById('pTabs').addEventListener('click', () => {}); // (κρατά τη σειρά των listeners)
load();

/* ---- Αλλαγή κωδικού ---- */
// Κλινικές χωρίς δυνατότητα αλλαγής κωδικού (τον κρατά η Astra): Jorge: Wellness - Aesthetics
const NO_PW_CHANGE = ['9fbb7482-027b-4195-ae95-9f95582dca16'];
const pwLocked = NO_PW_CHANGE.includes(((getSession() || {}).user || {}).app_metadata?.clinic_id);
if (pwLocked) document.getElementById('pwCard').remove();
else document.getElementById('pwSave').addEventListener('click', async () => {
  const a = document.getElementById('pw1').value, b = document.getElementById('pw2').value;
  const say = (m) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 4200); };
  if (a.length < 10 || !/[A-Za-zΑ-Ωα-ω]/.test(a) || !/\d/.test(a)) { say('Ο κωδικός θέλει τουλάχιστον 10 χαρακτήρες, με γράμματα και αριθμούς.'); return; }
  if (a !== b) { say('Οι δύο κωδικοί δεν ταιριάζουν.'); return; }
  try { await updatePassword(a); document.getElementById('pw1').value = ''; document.getElementById('pw2').value = ''; say('Ο κωδικός άλλαξε ✓'); }
  catch (e) { say(e.message); }
});
