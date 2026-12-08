// shared/gmail.js — αποστολή email μέσω Gmail API με τη μόνιμη σύνδεση Google της ομάδας.
// Το email φεύγει από τον λογαριασμό Google που έκανε τη σύνδεση.
import { ensureToken } from './gcal.js';

const b64url = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encHeader = (s) => '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(s))) + '?=';

export async function sendEmail(clientId, { to, subject, html }) {
  const token = await ensureToken(clientId);
  const mime = [
    'To: ' + to,
    'Subject: ' + encHeader(subject),
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    btoa(unescape(encodeURIComponent(html))),
  ].join('\r\n');
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: b64url(mime) }),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 403) throw new Error('Το Gmail δεν έχει δοθεί — πάτα «Επανασύνδεση Google» στις Ρυθμίσεις (τσέκαρε και το Gmail).');
  if (!r.ok) throw new Error(j.error && j.error.message ? 'Gmail: ' + j.error.message : 'Η αποστολή email απέτυχε (' + r.status + ')');
  return j.id;
}

/* Email έναρξης (οδηγία 6/12/2026): φεύγει μόλις ο πελάτης υπογράψει και πληρώσει, ΠΡΙΝ από το onboarding call. Λέει μόνο τι πρέπει
   να έχει έτοιμο (AnyDesk, Google, Facebook, ήσυχος χώρος) — όχι τι θα γίνει στο call. Υπογραφή: η ομάδα, όχι όνομα. */
export function startEmail({ clinicName, callAt = '' }) { // callAt: «Τρίτη 9 Δεκεμβρίου, 17:00» — αν έχει οριστεί το onboarding call
  const subject = 'Astra Marketing — Ξεκινάμε: το onboarding call';
  const html = `<!DOCTYPE html><html lang="el"><body style="margin:0;padding:0;background:#EDDBC4;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="background:#221A12;border-radius:14px 14px 0 0;padding:22px 28px;">
      <span style="color:#FDFBF7;font-size:22px;font-weight:bold;letter-spacing:-0.5px;">astra</span>
    </div>
    <div style="background:#FDFBF7;border-radius:0 0 14px 14px;padding:30px 28px;color:#2A2118;">
      <p style="font-size:17px;font-weight:bold;margin:0 0 6px;">Ξεκινάμε${clinicName ? ' — ' + clinicName : ''}</p>
      <p style="font-size:14px;line-height:1.6;color:#5A4936;margin:0 0 22px;">Λάβαμε το υπογεγραμμένο συμφωνητικό και την πληρωμή σας. Σας ευχαριστούμε για την εμπιστοσύνη. Το επόμενο βήμα είναι το onboarding call που κανονίσαμε${callAt ? ' για <b style="color:#2A2118;">' + callAt + '</b>' : ''}, διάρκειας 15–20 λεπτών.</p>
      <div style="background:#F4E9D4;border-radius:10px;padding:18px 20px;margin:0 0 22px;">
        <p style="margin:0 0 10px;font-size:12px;letter-spacing:1px;color:#8F5B1C;font-weight:bold;">ΤΙ ΝΑ ΕΧΕΤΕ ΕΤΟΙΜΟ</p>
        <p style="margin:0 0 6px;font-size:14px;line-height:1.5;"><b>1.</b> Το AnyDesk εγκατεστημένο στον υπολογιστή σας (anydesk.com).</p>
        <p style="margin:0 0 6px;font-size:14px;line-height:1.5;"><b>2.</b> Συνδεδεμένο τον λογαριασμό Google που έχει το Google Calendar των ραντεβού σας.</p>
        <p style="margin:0 0 6px;font-size:14px;line-height:1.5;"><b>3.</b> Συνδεδεμένο τον λογαριασμό Facebook της κλινικής.</p>
        <p style="margin:0;font-size:14px;line-height:1.5;"><b>4.</b> Έναν ήσυχο χώρο και καλή σύνδεση στο internet για 15–20 λεπτά.</p>
      </div>
      <p style="font-size:14px;line-height:1.6;color:#2A2118;margin:0 0 22px;">Χαιρόμαστε πολύ που ξεκινάμε μαζί. Ανυπομονούμε να δούμε τα πρώτα ραντεβού να μπαίνουν στο ημερολόγιό σας.</p>
      <p style="font-size:12.5px;line-height:1.6;color:#5A4936;margin:0;">Για οτιδήποτε χρειαστείτε μέχρι τότε, απαντήστε σε αυτό το email.<br>Με εκτίμηση,<br><b style="color:#2A2118;">Η ομάδα της Astra Marketing</b> · astramarketing.gr</p>
    </div>
  </div></body></html>`;
  return { subject, html };
}

/* Οδηγίες βίντεο (οδηγία 6/12/2026): τι βίντεο χρειαζόμαστε από την κλινική για τις διαφημίσεις, μέσα στο email και σε PDF,
   μαζί με τον προσωπικό της φάκελο Google Drive όπου τα ανεβάζει. samples: [{ label, url }] — βίντεο σημερινών πελατών ως δείγματα. */
export const VIDEO_PDF_URL = 'https://astramarketing.gr/assets/astra-odigies-video.pdf';
export function videoEmail({ clinicName, driveUrl, samples = [] }) {
  const subject = 'Astra Marketing — Τα βίντεο που χρειαζόμαστε από εσάς';
  const h = (t) => `<p style="margin:0 0 8px;font-size:12px;letter-spacing:1px;color:#8F5B1C;font-weight:bold;">${t}</p>`;
  const li = (n, b, t) => `<p style="font-size:14px;line-height:1.55;color:#2A2118;margin:0 0 7px;"><b>${n}. ${b}</b> ${t}</p>`;
  const esc = (v) => String(v || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<!DOCTYPE html><html lang="el"><body style="margin:0;padding:0;background:#EDDBC4;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="background:#221A12;border-radius:14px 14px 0 0;padding:22px 28px;">
      <span style="color:#FDFBF7;font-size:22px;font-weight:bold;letter-spacing:-0.5px;">astra</span>
    </div>
    <div style="background:#FDFBF7;border-radius:0 0 14px 14px;padding:30px 28px;color:#2A2118;">
      <p style="font-size:17px;font-weight:bold;margin:0 0 6px;">Τα βίντεο που χρειαζόμαστε${clinicName ? ' — ' + esc(clinicName) : ''}</p>
      <p style="font-size:14px;line-height:1.6;color:#5A4936;margin:0 0 18px;">Οι διαφημίσεις που φέρνουν ραντεβού είναι απλά βίντεο από κινητό, όχι «επαγγελματικά». Χρειαζόμαστε λίγα πράγματα, και ένα από αυτά μετράει περισσότερο από όλα τα άλλα.</p>
      <div style="background:#221A12;border-radius:10px;padding:18px 20px;margin:0 0 22px;">
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;color:#E3C79A;font-weight:bold;">ΤΟ ΠΙΟ ΣΗΜΑΝΤΙΚΟ</p>
        <p style="margin:0 0 8px;font-size:17px;line-height:1.3;font-weight:bold;color:#FDFBF7;">Ένας πελάτης ή μια πελάτισσά σας που μιλάει για την εμπειρία του</p>
        <p style="margin:0;font-size:14px;line-height:1.55;color:#EFE4D2;">20–40 δευτερόλεπτα, με δικά του λόγια, κοιτώντας την κάμερα. Δεν χρειάζεται κείμενο ούτε πρόβα· όσο πιο φυσικό, τόσο καλύτερα. Αρκεί να πει γιατί ήρθε, πώς ήταν η θεραπεία και αν θα το πρότεινε. Αν έχετε δύο ή τρεις πρόθυμους, ακόμα καλύτερα.</p>
      </div>
      ${h('ΑΝ ΜΠΟΡΕΙΤΕ, ΚΑΙ ΑΥΤΑ')}
      ${li(1, 'Η θεραπεία σε εξέλιξη.', 'Η κεφαλή του laser πάνω σε πόδι ή χέρι, 10–15 δευτερόλεπτα.')}
      <p style="font-size:14px;line-height:1.55;color:#2A2118;margin:0 0 22px;"><b>2. Ο χώρος σας.</b> Υποδοχή και καμπίνα θεραπείας, σαν να μπαίνει πελάτης.</p>
      ${h('ΠΩΣ ΤΡΑΒΑΜΕ')}
      <p style="font-size:14px;line-height:1.6;color:#5A4936;margin:0 0 22px;">Κινητό όρθιο, πολύ φως (απέναντι από παράθυρο ή με όλα τα φώτα ανοιχτά) και ησυχία όσο μιλάει. Χωρίς φίλτρα, κείμενα ή μουσική· τα βάζουμε εμείς. Όποιος φαίνεται ή ακούγεται πρέπει να έχει συμφωνήσει να χρησιμοποιηθεί το βίντεο σε διαφήμιση.</p>
      ${samples.length ? h('ΔΕΙΓΜΑΤΑ') + `<p style="font-size:14px;line-height:1.7;margin:0 0 22px;">${samples.map((x) => `<a href="${esc(x.url)}" style="color:#6B4526;">▶ ${esc(x.label)}</a>`).join('<br>')}</p>` : ''}
      <div style="background:#F4E9D4;border-radius:10px;padding:18px 20px;margin:0 0 22px;">
        <p style="margin:0 0 10px;font-size:12px;letter-spacing:1px;color:#8F5B1C;font-weight:bold;">ΠΩΣ ΜΑΣ ΤΑ ΣΤΕΛΝΕΤΕ</p>
        <p style="margin:0 0 14px;font-size:14px;line-height:1.55;">Ανεβάστε τα αρχικά αρχεία από τη συλλογή του κινητού στον φάκελό σας στο Google Drive. Μην τα στείλετε μέσω Viber, Messenger ή WhatsApp: τα συμπιέζουν και χαλάει η εικόνα.</p>
        <table cellpadding="0" cellspacing="0"><tr><td style="background:#6B4526;border-radius:99px;">
          <a href="${esc(driveUrl)}" style="display:inline-block;padding:12px 28px;color:#FDFBF7;font-size:14px;font-weight:bold;text-decoration:none;">Ανεβάστε τα βίντεο εδώ</a>
        </td></tr></table>
      </div>
      <p style="font-size:13px;line-height:1.6;color:#5A4936;margin:0 0 22px;">Τις ίδιες οδηγίες θα τις βρείτε και σε μία σελίδα για εκτύπωση: <a href="${VIDEO_PDF_URL}" style="color:#6B4526;">Οδηγίες βίντεο (PDF)</a>.</p>
      <p style="font-size:12.5px;line-height:1.6;color:#5A4936;margin:0;">Για οτιδήποτε, απαντήστε σε αυτό το email.<br>Με εκτίμηση,<br><b style="color:#2A2118;">Η ομάδα της Astra Marketing</b> · astramarketing.gr</p>
    </div>
  </div></body></html>`;
  return { subject, html };
}

/* Φόρμα onboarding (οδηγία 8/12/2026): φεύγει αμέσως μετά την υπογραφή και την πληρωμή, πριν από το Onboarding 1. */
export function onboardingFormEmail({ clinicName, url }) {
  const subject = 'Astra Marketing — Τα στοιχεία που χρειαζόμαστε για να ξεκινήσουμε';
  const esc = (v) => String(v || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<!DOCTYPE html><html lang="el"><body style="margin:0;padding:0;background:#EDDBC4;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="background:#221A12;border-radius:14px 14px 0 0;padding:22px 28px;">
      <span style="color:#FDFBF7;font-size:22px;font-weight:bold;letter-spacing:-0.5px;">astra</span>
    </div>
    <div style="background:#FDFBF7;border-radius:0 0 14px 14px;padding:30px 28px;color:#2A2118;">
      <p style="font-size:17px;font-weight:bold;margin:0 0 6px;">Καλωσορίσατε${clinicName ? ' — ' + esc(clinicName) : ''}!</p>
      <p style="font-size:14px;line-height:1.6;color:#5A4936;margin:0 0 22px;">Λάβαμε το υπογεγραμμένο συμφωνητικό και την πληρωμή σας. Σας ευχαριστούμε για την εμπιστοσύνη. Πριν από το πρώτο μας call, συμπληρώστε τα βασικά στοιχεία της κλινικής σας στη φόρμα παρακάτω. Χρειάζονται 10–15 λεπτά, και έτσι το call θα αφιερωθεί στην κλινική σας και όχι σε ερωτήσεις.</p>
      <table cellpadding="0" cellspacing="0" style="margin:0 0 22px;"><tr><td style="background:#6B4526;border-radius:99px;">
        <a href="${esc(url)}" style="display:inline-block;padding:13px 30px;color:#FDFBF7;font-size:15px;font-weight:bold;text-decoration:none;">Συμπλήρωση φόρμας</a>
      </td></tr></table>
      <p style="font-size:13px;line-height:1.6;color:#5A4936;margin:0 0 22px;">Ό,τι γράφετε αποθηκεύεται αυτόματα· μπορείτε να συνεχίσετε αργότερα από τον ίδιο σύνδεσμο. Μόλις την υποβάλετε, θα επικοινωνήσουμε μαζί σας για το πρώτο call.</p>
      <p style="font-size:14px;line-height:1.6;color:#2A2118;margin:0 0 22px;">Χαιρόμαστε πολύ που ξεκινάμε μαζί.</p>
      <p style="font-size:12.5px;line-height:1.6;color:#5A4936;margin:0;">Για οτιδήποτε, απαντήστε σε αυτό το email.<br>Με εκτίμηση,<br><b style="color:#2A2118;">Η ομάδα της Astra Marketing</b> · astramarketing.gr</p>
    </div>
  </div></body></html>`;
  return { subject, html };
}

/* Το πρότυπο καλωσορίσματος πελάτη στο Client Portal — Astra branding. */
export function welcomeEmail({ clinicName, email, password, portalUrl, reset = false }) {
  const subject = reset ? 'Astra Marketing — Ο νέος σας κωδικός' : 'Astra Marketing — Πρόσβαση στον χώρο σας';
  const html = `<!DOCTYPE html><html lang="el"><body style="margin:0;padding:0;background:#EDDBC4;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="background:#221A12;border-radius:14px 14px 0 0;padding:22px 28px;">
      <span style="color:#FDFBF7;font-size:22px;font-weight:bold;letter-spacing:-0.5px;">astra</span>
      <span style="color:#BCAC90;font-size:11px;letter-spacing:3px;margin-left:8px;">CLIENT PORTAL</span>
    </div>
    <div style="background:#FDFBF7;border-radius:0 0 14px 14px;padding:30px 28px;color:#2A2118;">
      <p style="font-size:17px;font-weight:bold;margin:0 0 6px;">${reset ? 'Ο νέος σας κωδικός' : 'Καλωσήρθατε'}${clinicName ? ' — ' + clinicName : ''}${reset ? '' : '!'}</p>
      <p style="font-size:14px;line-height:1.6;color:#5A4936;margin:0 0 22px;">
        ${reset ? 'Ορίσαμε νέο κωδικό για τον χώρο σας· ο προηγούμενος δεν ισχύει πια.' : 'Χαιρόμαστε που ξεκινάμε μαζί. Σας ετοιμάσαμε τον προσωπικό σας χώρο στο Client Portal της Astra. Για να ξεκινήσουν τα ραντεβού χρειαζόμαστε δύο πράγματα από εσάς, που παίρνουν περίπου δύο λεπτά.'}
      </p>
      <div style="background:#F4E9D4;border-radius:10px;padding:18px 20px;margin:0 0 22px;">
        <p style="margin:0 0 10px;font-size:12px;letter-spacing:1px;color:#8F5B1C;font-weight:bold;">ΣΤΟΙΧΕΙΑ ΣΥΝΔΕΣΗΣ</p>
        <p style="margin:0 0 6px;font-size:14px;">Σύνδεσμος: <a href="${portalUrl}" style="color:#6B4526;">${portalUrl}</a></p>
        <p style="margin:0 0 6px;font-size:14px;">Email: <b>${email}</b></p>
        <p style="margin:0;font-size:14px;">Κωδικός: <b style="font-family:monospace;font-size:15px;">${password}</b></p>
      </div>
      <table cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr><td style="background:#6B4526;border-radius:99px;">
        <a href="${portalUrl}" style="display:inline-block;padding:12px 28px;color:#FDFBF7;font-size:14px;font-weight:bold;text-decoration:none;">Είσοδος στον χώρο σας</a>
      </td></tr></table>
      ${reset ? '' : `<p style="margin:0 0 8px;font-size:12px;letter-spacing:1px;color:#8F5B1C;font-weight:bold;">ΤΑ ΔΥΟ ΒΗΜΑΤΑ</p>
      <p style="font-size:14px;line-height:1.6;color:#2A2118;margin:0 0 8px;"><b>1. Συνδέστε το Google Calendar σας.</b> Μόλις μπείτε, θα το δείτε στην πρώτη οθόνη. Βλέπουμε μόνο ποιες ώρες είναι ελεύθερες — όχι ονόματα ασθενών, όχι το περιεχόμενο των ραντεβού σας. Ό,τι κλείνουμε εμείς μπαίνει σε ξεχωριστό ημερολόγιο «Ραντεβού Astra».</p>
      <p style="font-size:14px;line-height:1.6;color:#2A2118;margin:0 0 22px;"><b>2. Αλλάξτε τον κωδικό σας</b> από την καρτέλα «Λογαριασμός».</p>
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:1px;color:#8F5B1C;font-weight:bold;">ΤΙ ΑΚΟΛΟΥΘΕΙ</p>
      <p style="font-size:14px;line-height:1.6;color:#5A4936;margin:0 0 22px;">Ετοιμάζουμε τη σελίδα και τις διαφημίσεις σας και σας τις στέλνουμε για έγκριση. Μόλις ξεκινήσουν, καλούμε εμείς όσους ενδιαφερθούν και κλείνουμε τα ραντεβού στο ημερολόγιό σας. Μετά από κάθε ραντεβού σημειώνετε στο portal αν ο πελάτης ήρθε, για να ξέρουμε ποιους να ξανακαλέσουμε. Αν χρειαστείτε οτιδήποτε, το κουμπί «Χρειάζεστε βοήθεια;» μέσα στο portal φτάνει κατευθείαν σε εμάς.</p>`}
      <p style="font-size:12.5px;line-height:1.6;color:#5A4936;margin:0;">
        Τα στοιχεία είναι προσωπικά — μη τα κοινοποιείτε. Για οποιαδήποτε απορία, απαντήστε σε αυτό το email
        ή καλέστε μας. Με εκτίμηση,<br><b style="color:#2A2118;">Η ομάδα της Astra Marketing</b> · astramarketing.gr
      </p>
    </div>
  </div></body></html>`;
  return { subject, html };
}

/* Email μηνιαίας χρέωσης: ραντεβού × αμοιβή, με λίστα ονομάτων (απόδειξη). */
export function billingEmail({ clinicName, monthLabel, appts, fee, feeText, total, vat, gross, names, portalUrl }) {
  const subject = `Astra Marketing — Εκκαθάριση ${monthLabel}: ${appts} ραντεβού`;
  const rows = names.map((n, i) => `<tr><td style="padding:4px 10px;font-size:12.5px;color:#5A4936;">${i + 1}.</td><td style="padding:4px 10px;font-size:12.5px;">${n.name}</td><td style="padding:4px 10px;font-size:12.5px;color:#5A4936;">${n.date}</td></tr>`).join('');
  const html = `<!DOCTYPE html><html lang="el"><body style="margin:0;padding:0;background:#EDDBC4;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="background:#221A12;border-radius:14px 14px 0 0;padding:22px 28px;"><span style="color:#FDFBF7;font-size:22px;font-weight:bold;">astra</span><span style="color:#BCAC90;font-size:11px;letter-spacing:3px;margin-left:8px;">ΕΚΚΑΘΑΡΙΣΗ</span></div>
    <div style="background:#FDFBF7;border-radius:0 0 14px 14px;padding:30px 28px;color:#2A2118;">
      <p style="font-size:16px;font-weight:bold;margin:0 0 4px;">${clinicName} — ${monthLabel}</p>
      <p style="font-size:13.5px;color:#5A4936;margin:0 0 18px;">Συνοπτικά τα ραντεβού που κλείστηκαν μέσω των καμπανιών μας:</p>
      <div style="background:#F4E9D4;border-radius:10px;padding:16px 20px;margin:0 0 18px;">
        <p style="margin:0;font-size:15px;"><b>${feeText && /\+/.test(feeText) ? feeText + ' ραντεβού' : `${appts} ραντεβού × ${fee}€`} = ${total.toFixed(2)}€</b></p>
        <p style="margin:6px 0 0;font-size:13px;color:#5A4936;">ΦΠΑ 24%: ${vat.toFixed(2)}€ &nbsp;·&nbsp; Σύνολο: <b>${gross.toFixed(2)}€</b></p>
      </div>
      <table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 20px;">${rows}</table>
      <p style="font-size:12.5px;color:#5A4936;margin:0;">Αναλυτικά στοιχεία στον χώρο σας: <a href="${portalUrl}" style="color:#6B4526;">${portalUrl}</a><br>Με εκτίμηση, <b style="color:#2A2118;">Astra Marketing</b></p>
    </div></div></body></html>`;
  return { subject, html };
}

/* Email μηνιαίας αναφοράς προς τον γιατρό. */
export function reportEmail({ clinicName, monthLabel, s, fee, portalUrl }) {
  const subject = `Astra Marketing — Αναφορά ${monthLabel} · ${clinicName}`;
  const row = (a, b) => `<tr><td style="padding:7px 12px;font-size:13.5px;color:#5A4936;border-bottom:1px solid #EDE2CF;">${a}</td><td style="padding:7px 12px;font-size:14px;font-weight:bold;text-align:right;border-bottom:1px solid #EDE2CF;">${b}</td></tr>`;
  const html = `<!DOCTYPE html><html lang="el"><body style="margin:0;padding:0;background:#EDDBC4;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="background:#221A12;border-radius:14px 14px 0 0;padding:22px 28px;"><span style="color:#FDFBF7;font-size:22px;font-weight:bold;">astra</span><span style="color:#BCAC90;font-size:11px;letter-spacing:3px;margin-left:8px;">ΜΗΝΙΑΙΑ ΑΝΑΦΟΡΑ</span></div>
    <div style="background:#FDFBF7;border-radius:0 0 14px 14px;padding:30px 28px;color:#2A2118;">
      <p style="font-size:16px;font-weight:bold;margin:0 0 14px;">${clinicName} — ${monthLabel}</p>
      <table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 20px;">
        ${row('Νέα ενδιαφερόμενα άτομα', s.leads)}
        ${row('Πληρωμένα ραντεβού', s.rv)}
        ${row('Ήρθαν στο ιατρείο', s.shows)}
        ${row('Νέοι ασθενείς', s.sales)}
        ${row('Έσοδα από νέους ασθενείς', s.revenue.toFixed(0) + '€')}
        ${row('Διαφημιστική δαπάνη', s.spend.toFixed(0) + '€')}
        ${s.spend > 0 ? row('Απόδοση (ROAS)', s.roas.toFixed(2) + '×') : ''}
      </table>
      <table cellpadding="0" cellspacing="0"><tr><td style="background:#6B4526;border-radius:99px;">
        <a href="${portalUrl}" style="display:inline-block;padding:12px 26px;color:#FDFBF7;font-size:14px;font-weight:bold;text-decoration:none;">Δείτε αναλυτικά</a></td></tr></table>
      <p style="font-size:12.5px;color:#5A4936;margin:18px 0 0;">Με εκτίμηση, <b style="color:#2A2118;">Η ομάδα της Astra Marketing</b> · astramarketing.gr</p>
    </div></div></body></html>`;
  return { subject, html };
}
