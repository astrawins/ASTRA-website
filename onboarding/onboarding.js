// Φόρμα onboarding (astramarketing.gr/onboarding/?k=…): αυτόματη αποθήκευση, ανέβασμα αρχείων, υποβολή. Μιλάει μόνο με τη function onboarding-form.
import { CONFIG } from '/app/shared/config.js';
const FN = `${CONFIG.supabaseUrl}/functions/v1/onboarding-form`;
const k = new URLSearchParams(location.search).get('k') || '';
const PREVIEW = k === 'preview'; // προεπισκόπηση για την ομάδα: τίποτα δεν αποθηκεύεται
const $ = (id) => document.getElementById(id);
const form = $('obForm');
async function call(body) {
  if (PREVIEW) return body.action === 'load' ? { clinic: 'Όνομα κλινικής', form: {}, files: [] } : body.action === 'upload' ? { ok: true } : { ok: true, formAt: body.final ? new Date().toISOString() : null };
  const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Σφάλμα σύνδεσης — δοκιμάστε ξανά.');
  return j;
}
const values = () => Object.fromEntries([...form.elements].filter((e) => e.name).map((e) => [e.name, e.value.trim()]));
const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const addFile = (name, size, note = '') => { const li = document.createElement('li'); li.innerHTML = '<span></span><span></span>'; li.children[0].textContent = name; li.children[1].textContent = note || fmtSize(size); $('obFileList').appendChild(li); return li; };
let timer = null, dirty = false;
async function save(final = false) {
  clearTimeout(timer); dirty = false;
  $('obSaved').textContent = 'Αποθήκευση…';
  try { const j = await call({ action: 'save', form: values(), final }); $('obSaved').textContent = 'Αποθηκεύτηκε ✓'; return j; }
  catch (e) { $('obSaved').textContent = e.message; dirty = true; throw e; }
}
form.addEventListener('input', () => { dirty = true; $('obSaved').textContent = ''; clearTimeout(timer); timer = setTimeout(() => save().catch(() => {}), 1500); });
window.addEventListener('beforeunload', (e) => { if (dirty) { save().catch(() => {}); e.preventDefault(); } });
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('obSend'); b.disabled = true; b.textContent = 'Υποβολή…';
  try { await save(true); form.hidden = true; $('obDone').hidden = false; window.scrollTo({ top: 0 }); }
  catch { /* το μήνυμα φαίνεται δίπλα στο κουμπί */ }
  b.disabled = false; b.textContent = 'Υποβολή';
});
$('obEdit').onclick = () => { $('obDone').hidden = true; form.hidden = false; };
$('obFiles').addEventListener('change', async (e) => {
  for (const f of [...e.target.files]) {
    const li = addFile(f.name, f.size, 'ανέβασμα…');
    if (f.size > 12 * 1024 * 1024) { li.children[1].textContent = 'πάνω από 12 MB'; continue; }
    try {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
      await call({ action: 'upload', name: f.name, type: f.type || 'application/octet-stream', data });
      li.children[1].textContent = fmtSize(f.size) + ' ✓';
    } catch (err) { li.children[1].textContent = err.message; }
  }
  e.target.value = '';
});
(async () => {
  if (!k) { $('obState').textContent = 'Ο σύνδεσμος δεν είναι πλήρης. Ανοίξτε τον ξανά από το email μας.'; return; }
  try {
    const j = await call({ action: 'load' });
    $('obClinic').textContent = j.clinic || '';
    document.title = 'Onboarding — ' + (j.clinic || 'Astra');
    for (const [n, v] of Object.entries(j.form || {})) { const el = form.elements.namedItem(n); if (el && v) el.value = v; }
    (j.files || []).forEach((f) => addFile(f.name, f.size, fmtSize(f.size) + ' ✓'));
    $('obState').hidden = true;
    if (j.formAt) $('obDone').hidden = false; else form.hidden = false;
  } catch (e) { $('obState').textContent = e.message; }
})();
