// portal/pipeline.js — Astra HQ · καρτέλα «Pipeline» (τα δικά μας prospects της astra).
// Δεδομένα: πίνακες cg_pipeline (ένα prospect ανά γραμμή) + cg_pipeline_events (ιστορικό).
// Τους γεμίζει ο pipeline agent του Πέτρου (Claude, /astra-pipeline)· η ομάδα μπορεί να αλλάξει
// στάδιο / επόμενη κίνηση / μήνυμα και να γράψει σημείωση από εδώ.

const STAGES = [
  ['new', 'Νέο, δεν μιλήσαμε', 'neo'], ['attempted', 'Προσπάθεια επαφής', 'noans'], ['booked', 'Κλεισμένο call', 'rv'],
  ['noshow', 'No show', 'noshow'], ['hot', 'Hot list', 'think'], ['followup', 'Follow-up κλεισμένο', 'meet'],
  ['onboarding', 'Onboarding', 'show'], ['closed', 'Πελάτης', 'won'], ['nurture', 'Long-term', 'epik'],
  ['lost', 'Χαμένο', 'lost'], ['dq', 'Disqualified', 'cancelx'],
];
const ST = Object.fromEntries(STAGES.map(([k, l, c]) => [k, { label: l, cls: c }]));
const OPEN = ['new', 'attempted', 'booked', 'noshow', 'hot', 'followup', 'onboarding'];
const CHANNELS = { phone: '📞 Τηλέφωνο', whatsapp: 'WhatsApp', viber: 'Viber', sms: 'SMS', email: 'Email', meet: 'Meet', in_person: 'Από κοντά' };
const EV = { lead: '🆕', call_attempt: '📵', call: '📞', sales_call: '🎯', msg_out: '💬→', msg_in: '💬←', email_out: '📧→', email_in: '📧←', meeting: '🤝', note: '📝', stage: '🔀' };

let ctx = null;          // { S, data, toast, esc, $ }
let filter = 'open';     // open | all | <stage>
let q = '';
let openId = null;

const tz = (iso) => (iso ? new Date(iso) : null);
const athensDay = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Athens' });
const athensHM = (d) => d.toLocaleTimeString('el-GR', { timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit' });
function when(iso, hasTime = true) {
  const d = tz(iso); if (!d) return '—';
  const s = d.toLocaleDateString('el-GR', { timeZone: 'Europe/Athens', weekday: 'short', day: 'numeric', month: 'numeric' });
  return hasTime ? `${s} ${athensHM(d)}` : s;
}
const digits = (s) => String(s || '').replace(/\D/g, '');
function waLink(p) { const d = digits(p.phone); return d ? `whatsapp://send?phone=${d}${p.nextMessage ? '&text=' + encodeURIComponent(p.nextMessage) : ''}` : ''; }
function viberLink(p) { const d = digits(p.phone); return d ? `viber://chat/?number=%2B${d}` : ''; }
const chip = (s) => `<span class="chip ${ST[s]?.cls || 'plain'}">${ST[s]?.label || s}</span>`;

export function initPipeline(c) {
  ctx = c;
  const { $ } = ctx;
  $('plFilter').addEventListener('click', (e) => { const b = e.target.closest('button[data-plf]'); if (!b) return; filter = b.dataset.plf; renderPipeline(); });
  $('plSearch').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); renderPipeline(); });
  $('plBody').addEventListener('click', onClick);
  $('plToday').addEventListener('click', onClick);
  $('plModal').addEventListener('click', (e) => { if (e.target.id === 'plModal' || e.target.closest('#plClose')) { $('plModal').hidden = true; openId = null; } else onClick(e); });
}

function rows() { return ctx.S.pipeline || []; }
function eventsOf(id) { return (ctx.S.pipelineEv || []).filter((e) => e.prospectId === id).sort((a, b) => String(a.at).localeCompare(String(b.at))); }

export function renderPipeline() {
  if (!ctx) return;
  const { $, esc } = ctx;
  const all = rows();
  if (!all.length) {
    $('plTiles').innerHTML = ''; $('plToday').innerHTML = ''; $('plFilter').innerHTML = '';
    $('plBody').innerHTML = '<div class="empty" style="padding:18px">Το pipeline είναι άδειο ή δεν έχουν φτιαχτεί ακόμη οι πίνακες <b>cg_pipeline</b> / <b>cg_pipeline_events</b> στη βάση (SQL στον Απόστολο). Μόλις υπάρχουν, ο pipeline agent ανεβάζει εδώ όλα τα prospects με το ιστορικό τους.</div>';
    return;
  }
  const todayS = athensDay(new Date());
  const day = (iso) => (iso ? athensDay(new Date(iso)) : '');
  const isOpen = (p) => OPEN.includes(p.stage) || p.stage === 'nurture';
  const due = all.filter((p) => isOpen(p) && p.nextActionAt && day(p.nextActionAt) <= todayS);
  const calls = all.filter((p) => p.salesCallAt && day(p.salesCallAt) === todayS && !['lost', 'dq'].includes(p.stage));
  const late = due.filter((p) => day(p.nextActionAt) < todayS);
  const noPlan = all.filter((p) => ['new', 'attempted', 'noshow', 'hot'].includes(p.stage) && !p.nextActionAt);
  const held = all.filter((p) => p.callShow === 'showed' || p.callShow === 'noshow');
  const showed = held.filter((p) => p.callShow === 'showed').length;
  const won = all.filter((p) => ['closed', 'onboarding'].includes(p.stage)).length;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—');
  const tile = (lb, v, d, neg) => `<div class="tile"><div class="lb">${lb}</div><div class="v"${neg ? ' style="color:var(--crit)"' : ''}>${v}</div><div class="d">${d}</div></div>`;
  $('plTiles').innerHTML = [
    tile('Ανοιχτά prospects', all.filter((p) => OPEN.includes(p.stage)).length, `${all.filter((p) => p.stage === 'hot').length} hot list · ${all.filter((p) => p.stage === 'followup').length} με follow-up`),
    tile('Σήμερα', due.length - late.length + calls.length, `${calls.length} calls · ${due.length - late.length} follow-ups`),
    tile('Καθυστερημένα', late.length, 'έπρεπε να γίνουν πριν από σήμερα', late.length > 0),
    tile('Χωρίς επόμενη κίνηση', noPlan.length, 'νέα / hot / no show χωρίς ημερομηνία', noPlan.length > 0),
    tile('Show rate', pct(showed, held.length), `${showed} showed · ${held.length - showed} no show`),
    tile('Close rate', pct(won, showed), `${won} πελάτες από ${showed} calls`),
  ].join('');

  /* Σήμερα: calls + follow-ups με ώρα + μέσα στη μέρα + καθυστερημένα */
  const items = [
    ...calls.map((p) => ({ p, t: p.salesCallAt, kind: 'call' })),
    ...due.filter((p) => !late.includes(p)).map((p) => ({ p, t: p.nextActionHasTime ? p.nextActionAt : null, kind: 'task' })),
  ].sort((a, b) => String(a.t || '9').localeCompare(String(b.t || '9')));
  const taskRow = ({ p, t, kind }, lateFlag) => `<div class="plt" data-plopen="${esc(p.id)}">
      <div class="plt-when">${kind === 'call' ? athensHM(new Date(t)) + '<div class="tmeta">call</div>' : t ? athensHM(new Date(t)) : lateFlag ? `<span style="color:var(--crit)">${when(p.nextActionAt, false)}</span>` : 'μέσα στη μέρα'}</div>
      <div class="plt-main"><b>${esc(p.name)}</b>${p.business ? ` <span class="tmeta">· ${esc(p.business)}</span>` : ''} ${chip(p.stage)}
        <div>${kind === 'call' ? 'Strategy / follow-up call' : esc(p.nextAction || '—')}${p.nextChannel ? ` <span class="tmeta">· ${CHANNELS[p.nextChannel] || esc(p.nextChannel)}</span>` : ''}</div>
        ${p.nextMessage && kind !== 'call' ? `<div class="plmsg">💬 <span class="tmeta">${p.nextMessageStatus === 'approved' ? 'εγκεκριμένο' : p.nextMessageStatus === 'sent' ? 'στάλθηκε' : 'πρόχειρο, θέλει έγκριση'}</span><br>${esc(p.nextMessage)}</div>` : ''}
      </div>
      <div class="plt-act">${p.phone ? `<a class="btn small" href="tel:${esc(digits(p.phone) ? '+' + digits(p.phone) : p.phone)}" data-stop>📞</a><a class="btn small" href="${waLink(p)}" data-stop>WA</a><a class="btn small" href="${viberLink(p)}" data-stop>Viber</a>` : ''}${p.nextMessage ? `<button class="btn small" data-plcopy="${esc(p.id)}">Αντιγραφή</button>` : ''}</div>
    </div>`;
  $('plToday').innerHTML = (items.length ? items.map((i) => taskRow(i)).join('') : '<div class="empty" style="padding:14px">Τίποτα για σήμερα.</div>')
    + (late.length ? `<div class="sectionhead" style="margin:14px 0 6px;font-size:14px">⚠️ Καθυστερημένα (${late.length})</div>` + late.sort((a, b) => String(a.nextActionAt).localeCompare(String(b.nextActionAt))).map((p) => taskRow({ p, t: null, kind: 'task' }, true)).join('') : '');

  /* φίλτρα */
  const cnt = (s) => all.filter((p) => p.stage === s).length;
  $('plFilter').innerHTML = [['open', `Ανοιχτά · ${all.filter((p) => OPEN.includes(p.stage)).length}`], ['all', `Όλα · ${all.length}`], ...STAGES.map(([k, l]) => [k, `${l} · ${cnt(k)}`])]
    .map(([k, l]) => `<button data-plf="${k}" class="${filter === k ? 'on' : ''}"${k !== 'open' && k !== 'all' && !cnt(k) ? ' style="opacity:.45"' : ''}>${l}</button>`).join('');

  /* πίνακας */
  let list = all.filter((p) => (filter === 'all' ? true : filter === 'open' ? OPEN.includes(p.stage) : p.stage === filter));
  if (q) list = list.filter((p) => [p.name, p.business, p.phone, p.email, p.city].join(' ').toLowerCase().includes(q) || digits(p.phone).includes(digits(q) || '§'));
  const order = STAGES.map(([k]) => k);
  list.sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage) || String(a.nextActionAt || '9').localeCompare(String(b.nextActionAt || '9')));
  $('plCount').textContent = list.length;
  $('plBody').innerHTML = list.length ? `<table><thead><tr><th>Prospect</th><th>Στάδιο</th><th>Τελευταία επαφή</th><th>Επόμενη κίνηση</th><th class="num">Αναπ.</th></tr></thead><tbody>${list.map((p) => `<tr data-plopen="${esc(p.id)}" style="cursor:pointer">
      <td><b>${esc(p.name)}</b>${p.business ? `<div class="tmeta">${esc(p.business)}${p.city ? ' · ' + esc(p.city) : ''}</div>` : ''}${p.phone ? `<div class="tmeta">${esc(p.phone)}</div>` : ''}</td>
      <td>${chip(p.stage)}${p.temperature ? `<div class="tmeta">${esc(p.temperature)}</div>` : ''}</td>
      <td><span class="tmeta">${when(p.lastContactAt)}</span><div style="max-width:320px">${esc(p.lastContact || '—')}</div></td>
      <td><b>${p.nextActionAt ? when(p.nextActionAt, p.nextActionHasTime) : '—'}</b>${p.nextChannel ? ` <span class="tmeta">${CHANNELS[p.nextChannel] || esc(p.nextChannel)}</span>` : ''}<div style="max-width:320px">${esc(p.nextAction || '')}</div></td>
      <td class="num">${p.unansweredAttempts || ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="padding:18px">Κανένα prospect εδώ.</div>';
  if (openId && !ctx.$('plModal').hidden) renderModal(openId);
}

function renderModal(id) {
  const { $, esc } = ctx;
  const p = rows().find((x) => x.id === id); if (!p) return;
  const evs = eventsOf(id);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const localDT = (iso, hasTime) => { if (!iso) return ''; const d = new Date(iso); const day = athensDay(d); return hasTime === false ? day + 'T' : `${day}T${d.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit' })}`; };
  $('plTitle').innerHTML = `${esc(p.name)} ${chip(p.stage)}`;
  $('plModalBody').innerHTML = `
    <div class="tmeta" style="margin-bottom:10px">${[p.business, p.city, p.phone, p.email, p.website, p.source].filter(Boolean).map(esc).join(' · ')}</div>
    ${p.profile ? `<p><b>Επιχείρηση:</b> ${esc(p.profile)}</p>` : ''}
    ${p.callSummary ? `<p><b>Sales call${p.salesCallAt ? ' (' + when(p.salesCallAt) + ')' : ''}:</b> ${esc(p.callSummary)}</p>` : ''}
    ${p.offerDiscussed ? `<p><b>Προσφορά:</b> ${esc(p.offerDiscussed)}</p>` : ''}
    ${arr(p.objections).length ? `<p><b>Αντιρρήσεις:</b> ${arr(p.objections).map(esc).join(' · ')}</p>` : ''}
    ${p.closedTerms ? `<p><b>Όροι:</b> ${esc(p.closedTerms)}</p>` : ''}${p.lostReason ? `<p><b>Γιατί χάθηκε:</b> ${esc(p.lostReason)}</p>` : ''}
    ${arr(p.openQuestions).length ? `<p><b>❓ Ανοιχτά:</b> ${arr(p.openQuestions).map(esc).join(' · ')}</p>` : ''}
    <div class="mgrid" style="margin-top:10px">
      <div class="f"><label>Στάδιο</label><select id="pl_stage">${STAGES.map(([k, l]) => `<option value="${k}"${k === p.stage ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="f"><label>Πότε</label><input id="pl_when" type="datetime-local" value="${localDT(p.nextActionAt, p.nextActionHasTime)}"></div>
      <div class="f"><label>Κανάλι</label><select id="pl_ch"><option value="">—</option>${Object.entries(CHANNELS).map(([k, l]) => `<option value="${k}"${k === p.nextChannel ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    </div>
    <div class="f"><label>Επόμενη κίνηση</label><input id="pl_next" value="${esc(p.nextAction || '')}"></div>
    <div class="f"><label>Επόμενο μήνυμα ${p.nextMessageStatus ? `<span class="tmeta">(${esc(p.nextMessageStatus)})</span>` : ''}</label><textarea id="pl_msg" rows="3">${esc(p.nextMessage || '')}</textarea></div>
    <div class="factions"><button class="btn primary" data-plsave="${esc(id)}">Αποθήκευση</button>${p.nextMessage ? `<button class="btn" data-plapprove="${esc(id)}">✓ Εγκρίνω το μήνυμα</button>` : ''}</div>
    <h4 style="margin:16px 0 6px">Ιστορικό (${evs.length})</h4>
    <div class="f" style="display:flex;gap:6px"><input id="pl_note" placeholder="Τι έγινε; π.χ. «μίλησα, θέλει να το δει με τη συνεργάτιδα»" style="flex:1"><button class="btn" data-plnote="${esc(id)}">+ Σημείωση</button></div>
    <div class="pltl">${evs.slice().reverse().map((e) => `<div><span class="tmeta">${when(e.at, e.hasTime !== false)}</span> ${EV[e.type] || '•'} ${e.channel ? `<span class="tmeta">${esc(e.channel)}</span> ` : ''}${esc(e.summary || '')}${e.outcome ? ` → <i>${esc(e.outcome)}</i>` : ''}</div>`).join('') || '<div class="tmeta">Κανένα ακόμη.</div>'}</div>`;
}

async function onClick(e) {
  const { $, data, toast, S } = ctx;
  if (e.target.closest('[data-stop]')) return;
  const cp = e.target.closest('[data-plcopy]');
  if (cp) { const p = rows().find((x) => x.id === cp.dataset.plcopy); try { await navigator.clipboard.writeText(p.nextMessage || ''); toast('Αντιγράφηκε ✓'); } catch { toast('Δεν αντιγράφηκε'); } return; }
  const sv = e.target.closest('[data-plsave]');
  if (sv) {
    const id = sv.dataset.plsave; const p = rows().find((x) => x.id === id);
    const v = $('pl_when').value; // "YYYY-MM-DDTHH:MM"
    const patch = { stage: $('pl_stage').value, nextAction: $('pl_next').value.trim() || null, nextChannel: $('pl_ch').value || null,
      nextActionAt: v ? new Date(v).toISOString() : null, nextActionHasTime: !!v, updatedAt: new Date().toISOString() };
    const msg = $('pl_msg').value.trim();
    if (msg !== (p.nextMessage || '')) { patch.nextMessage = msg || null; patch.nextMessageStatus = msg ? 'draft' : null; }
    try {
      const r = await data.update('cg_pipeline', id, patch); Object.assign(p, r || patch);
      toast('Αποθηκεύτηκε ✓'); renderPipeline();
    } catch (err) { toast('Δεν αποθηκεύτηκε: ' + err.message); }
    return;
  }
  const ap = e.target.closest('[data-plapprove]');
  if (ap) { const id = ap.dataset.plapprove; const p = rows().find((x) => x.id === id);
    try { await data.update('cg_pipeline', id, { nextMessageStatus: 'approved', updatedAt: new Date().toISOString() }); p.nextMessageStatus = 'approved'; toast('Εγκρίθηκε ✓'); renderPipeline(); } catch (err) { toast('Σφάλμα: ' + err.message); } return; }
  const nt = e.target.closest('[data-plnote]');
  if (nt) { const id = nt.dataset.plnote; const txt = $('pl_note').value.trim(); if (!txt) return;
    const ev = { id: 'ev-hq' + Date.now().toString(36), prospectId: id, at: new Date().toISOString(), hasTime: true, type: 'note', channel: null, summary: txt, outcome: null, createdBy: 'HQ' };
    try { const r = await data.create('cg_pipeline_events', ev); (S.pipelineEv = S.pipelineEv || []).push(r || ev); renderPipeline(); } catch (err) { toast('Δεν αποθηκεύτηκε: ' + err.message); } return; }
  const op = e.target.closest('[data-plopen]');
  if (op) { openId = op.dataset.plopen; renderModal(openId); $('plModal').hidden = false; }
}
