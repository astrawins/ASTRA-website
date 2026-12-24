// Astra Stars · θέμα ανά κλινική. Το clinics.theme (jsonb) κρατά φόντο, γράμματα, έμφαση, γραμματοσειρά.
// Χωρίς θέμα η εφαρμογή μένει στην κλασική εμφάνιση. Οι ενδιάμεσες αποχρώσεις υπολογίζονται εδώ, ώστε τα γράμματα να διαβάζονται πάντα.
const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => '#' + a.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => hex(rgb(a).map((x, i) => x + (rgb(b)[i] - x) * t));
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const FONT_OK = /^[A-Za-z0-9 ]{2,40}$/;

// Καθαρίζει ό,τι ήρθε από τη βάση ή από την ανάγνωση της ιστοσελίδας. Επιστρέφει null αν δεν βγαίνει θέμα.
export function cleanTheme(t) {
  if (!t || typeof t !== 'object' || !HEX.test(t.bg || '')) return null;
  const bg = t.bg.toLowerCase(), dark = lum(bg) < 0.18;
  let ink = HEX.test(t.ink || '') ? t.ink.toLowerCase() : (dark ? '#ffffff' : '#1a1a1a');
  if (contrast(ink, bg) < 7) ink = dark ? '#ffffff' : '#141414';            // τα γράμματα πρέπει να διαβάζονται
  let accent = HEX.test(t.accent || '') ? t.accent.toLowerCase() : ink;
  if (contrast(accent, bg) < 3) accent = ink;                                // έμφαση που χάνεται στο φόντο δεν χρησιμεύει
  const font = FONT_OK.test(t.font || '') ? t.font.trim() : '';
  const weight = [200, 300, 400, 500].includes(+t.weight) ? +t.weight : 0;
  const radius = Number.isFinite(+t.radius) && t.radius !== '' && t.radius != null ? Math.max(0, Math.min(24, +t.radius)) : null;
  return { bg, ink, accent, font, googleFont: !!t.googleFont && !!font, weight, radius, caps: !!t.caps };
}

export function themeVars(t) {
  const dark = lum(t.bg) < 0.18, on = (c) => (contrast('#ffffff', c) >= contrast('#111111', c) ? '#ffffff' : '#111111');
  const surface = dark ? mix(t.bg, t.ink, 0.05) : (lum(t.bg) > 0.9 ? '#ffffff' : mix(t.bg, '#ffffff', 0.55));
  const ground = dark ? t.bg : (lum(t.bg) > 0.9 ? mix(t.bg, t.ink, 0.035) : t.bg);
  const accText = contrast(t.accent, surface) >= 4.5 ? t.accent : t.ink;      // έμφαση ως χρώμα γραμμάτων
  const red = dark ? '#ff8a7d' : '#a3261f', green = dark ? '#8fdcae' : '#2e6a48';
  const v = {
    '--ground': ground, '--surface': surface, '--ink': t.ink, '--soft': mix(t.ink, ground, 0.32), '--faint': mix(t.ink, ground, 0.52),
    '--line': `rgba(${rgb(t.ink)}, ${dark ? 0.16 : 0.12})`, '--gold': t.accent, '--gold-deep': accText, '--bronze': accText,
    '--night': ground, '--night-2': surface, '--night-line': `rgba(${rgb(t.ink)}, 0.14)`, '--moon': t.ink, '--moon-soft': mix(t.ink, ground, 0.32),
    '--red': red, '--green': green, '--red-wash': mix(surface, red, 0.14), '--green-wash': mix(surface, green, 0.14),
    '--shadow': dark ? `0 0 0 1px rgba(${rgb(t.ink)}, 0.14)` : `0 1px 2px rgba(${rgb(t.ink)}, 0.05), 0 10px 28px -14px rgba(${rgb(t.ink)}, 0.2)`,
    '--shadow-lift': dark ? `0 0 0 1px rgba(${rgb(t.ink)}, 0.3)` : `0 2px 4px rgba(${rgb(t.ink)}, 0.06), 0 22px 44px -18px rgba(${rgb(t.ink)}, 0.3)`,
    '--t-ink-rgb': rgb(t.ink).join(', '), '--t-surf-rgb': rgb(surface).join(', '), '--t-acc-rgb': rgb(t.accent).join(', '),
    '--t-red-rgb': rgb(red).join(', '), '--t-green-rgb': rgb(green).join(', '),
    '--t-wash': mix(surface, t.ink, dark ? 0.08 : 0.05), '--t-wash2': mix(surface, t.ink, dark ? 0.2 : 0.14),
    '--t-on-accent': on(t.accent), '--t-on-brand': t.ink, '--t-logo-bg': dark ? ground : '#ffffff',
  };
  if (t.font) { v['--font'] = `'${t.font}', 'Helvetica Neue', Arial, sans-serif`; v['--serif'] = v['--font']; }
  if (t.weight && t.weight <= 300) { v['--t-wt'] = String(t.weight); v['--t-wt-strong'] = String(Math.max(200, t.weight - 100)); }
  if (t.radius != null) v['--r'] = t.radius + 'px';
  return { vars: v, dark };
}

// Εφαρμόζει (ή αφαιρεί) το θέμα της κλινικής. Καλείται σε κάθε render: είναι φθηνό όταν δεν άλλαξε τίποτα.
let last = '';
export function applyTheme(clinic) {
  const t = cleanTheme(clinic?.theme), root = document.documentElement, key = JSON.stringify(t);
  if (key !== last) {
    last = key;
    let st = document.getElementById('clinicTheme');
    if (!t) { st?.remove(); root.classList.remove('themed', 't-dark', 't-thin', 't-caps', 't-sharp'); }
    else {
      const { vars, dark } = themeVars(t);
      if (!st) { st = document.createElement('style'); st.id = 'clinicTheme'; document.head.appendChild(st); }
      st.textContent = 'html.themed{' + Object.entries(vars).map(([k, val]) => `${k}:${val}`).join(';') + '}';
      root.classList.add('themed'); root.classList.toggle('t-dark', dark); root.classList.toggle('t-thin', !!t.weight && t.weight <= 300); root.classList.toggle('t-caps', t.caps); root.classList.toggle('t-sharp', t.radius != null && t.radius <= 6);
      if (t.googleFont) {
        const href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(t.font).replace(/%20/g, '+')}:wght@200;300;400;500;600&display=swap`;
        let l = document.getElementById('clinicFont');
        if (!l) { l = document.createElement('link'); l.id = 'clinicFont'; l.rel = 'stylesheet'; document.head.appendChild(l); }
        if (l.href !== href) l.href = href;
      }
    }
  }
  // Λογότυπο της κλινικής στη θέση του «astra stars» στην πλαϊνή στήλη
  const rb = document.querySelector('.rail-brand');
  if (rb) {
    const want = t && clinic.logo_data ? clinic.logo_data : '';
    if (want && rb.dataset.logo !== '1') { rb.dataset.std = rb.innerHTML; rb.dataset.logo = '1'; rb.classList.add('logo'); rb.replaceChildren(Object.assign(new Image(), { src: want, alt: clinic.name || '' })); }
    else if (want && rb.firstElementChild?.src !== want) rb.firstElementChild.src = want;
    else if (!want && rb.dataset.logo === '1') { rb.innerHTML = rb.dataset.std || ''; rb.dataset.logo = ''; rb.classList.remove('logo'); }
  }
}
