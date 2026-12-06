// shared/util.js — μορφοποίηση, σταθερές, μικρά UI helpers.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const eur = (n) => new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR', maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n || 0);
export const num = (n) => new Intl.NumberFormat('el-GR').format(n || 0);
export const parseNum = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.').replace(/[^\d.-]/g, '')); return isNaN(n) ? 0 : n; };

/* Τοπική ημερομηνία συσκευής (Ελλάδα) — ΟΧΙ toISOString(), που είναι UTC και «γυρίζει» μέρα 00:00–03:00. */
export const localISO = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const todayISO = () => localISO(new Date());
export const monthKey = (d) => String(d || '').slice(0, 7);
export const nowMonth = () => localISO(new Date()).slice(0, 7);
export const GR_MONTHS = ['Ιαν', 'Φεβ', 'Μάρ', 'Απρ', 'Μάι', 'Ιούν', 'Ιούλ', 'Αύγ', 'Σεπ', 'Οκτ', 'Νοέ', 'Δεκ'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const mLabel = (k) => { const [y, m] = String(k).split('-'); return ((typeof window !== 'undefined' && window.ASTRA_LANG === 'en') ? EN_MONTHS : GR_MONTHS)[+m - 1] + ' ’' + String(y).slice(2); }; // αγγλικά στο client portal όταν η γλώσσα είναι en (shared/i18n.js)
export function lastMonths(n) {
  const out = []; const d = new Date(); d.setDate(1);
  for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(localISO(x).slice(0, 7)); }
  return out;
}

export const STATUS = { neo: 'Νέο', noans: 'Δεν απάντησε', epik: 'Επικοινωνία', think: 'Θα το σκεφτεί', rv: 'Ραντεβού', noshow: 'No show', cancel: 'Ακύρωση', won: 'Πελάτης', lost: 'Χαμένο' };
export const CATS = {
  income: ['Αμοιβή διαχείρισης', 'Χρέωση ad spend', 'Setup fee', 'Δημιουργικό / Παραγωγή', 'Άλλο έσοδο'],
  expense: ['Διαφημιστική δαπάνη (Meta)', 'Διαφημιστική δαπάνη (Google)', 'Εργαλεία / Συνδρομές', 'Μισθοδοσία / Συνεργάτες', 'Λογιστής', 'Ενοίκιο / Λειτουργικά', 'Γραφείο / Αναλώσιμα', 'Ταξίδι', 'Διαμονή', 'Μετακίνηση', 'Γεύματα', 'Επαγγελματικά γεύματα', 'Άλλο έξοδο'],
};

/* Expense report του λογιστή (ένα Excel ανά μήνα): οι 9 κατηγορίες του και η αντιστοίχιση από τις δικές μας. */
export const ACC_CATEGORIES = ['Accommodation', 'Meals', 'Business Meals', 'Travel', 'Transport', 'Office Expenses', 'Software', 'Marketing', 'Other'];
export const ACC_CAT_MAP = {
  'Διαφημιστική δαπάνη (Meta)': 'Marketing', 'Διαφημιστική δαπάνη (Google)': 'Marketing', 'Εργαλεία / Συνδρομές': 'Software',
  'Μισθοδοσία / Συνεργάτες': 'Other', 'Λογιστής': 'Office Expenses', 'Ενοίκιο / Λειτουργικά': 'Office Expenses', 'Γραφείο / Αναλώσιμα': 'Office Expenses',
  'Ταξίδι': 'Travel', 'Διαμονή': 'Accommodation', 'Μετακίνηση': 'Transport', 'Γεύματα': 'Meals', 'Επαγγελματικά γεύματα': 'Business Meals', 'Άλλο έξοδο': 'Other',
};
export const accCategory = (c) => ACC_CAT_MAP[c] || 'Other';
export const PAY_METHODS = ['Εταιρική κάρτα', 'Προσωπική κάρτα', 'Μετρητά', 'Τραπεζική μεταφορά', 'PayPal', 'Άλλο'];
export const FX_RATES = { EUR: 1, USD: 0.92, GBP: 1.17, RSD: 0.0085 }; // από το SETTINGS του λογιστή — ισοτιμία προς EUR
/* Κώδικας ΦΠΑ άρθρο 30 παρ. 4: ο ΦΠΑ σε εστίαση, φιλοξενία/διαμονή και διασκέδαση ΔΕΝ εκπίπτει (μετράει ως κόστος). */
export const NO_VAT_DEDUCT = ['Γεύματα', 'Επαγγελματικά γεύματα', 'Διαμονή'];
export const deductibleVat = (f) => (NO_VAT_DEDUCT.includes(f.category) ? 0 : (+f.vat || 0));
export const DOC_TYPES = { invoice: 'Τιμολόγιο στο όνομά μας', receipt: 'Απόδειξη χωρίς τιμολόγιο' };

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

let toastT = null;
export function toast(msg) {
  let t = document.querySelector('.toast'); if (t) t.remove();
  t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 4200);
}

export function quarterOf(dateStr) {
  const d = new Date(dateStr); if (isNaN(d)) return null;
  return d.getFullYear() + '-Q' + (Math.floor(d.getMonth() / 3) + 1);
}
export function inQuarter(dateStr, qk) { return quarterOf(dateStr) === qk; }

export function addDays(days) {
  const d = new Date(); d.setDate(d.getDate() + days);
  return localISO(d);
}

/* Κατέβασμα CSV με BOM ώστε το Excel να διαβάζει σωστά τα ελληνικά. */
export function downloadCSV(filename, header, rows) {
  const cell = (v) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
