/* shared/i18n.js — αγγλική εμφάνιση του client portal και της σελίδας σύνδεσης (οδηγία 6/12/2026: ξένοι πελάτες + έλεγχος Google).
   Ο κώδικας μένει ελληνικός· εδώ μεταφράζεται ό,τι εμφανίζεται (κείμενα, placeholder, title) από το λεξικό /app/shared/i18n-en.json,
   και ό,τι προστεθεί αργότερα στη σελίδα (MutationObserver). Γλώσσα ανά συσκευή: localStorage «astra-lang» (el | en).
   Είσοδος: /loginEN/ ή ?lang=en · επιστροφή: ?lang=el. Κλασικό script (όχι module) ώστε να τρέχει πριν ζωγραφιστεί η σελίδα. */
(function () {
  var KEY = 'astra-lang', lang = 'el';
  try { lang = localStorage.getItem(KEY) || 'el'; } catch (e) { /* storage blocked */ }
  var q = /[?&]lang=(en|el)\b/.exec(location.search);
  if (/^\/loginen\/?$/i.test(location.pathname)) { try { localStorage.setItem(KEY, 'en'); } catch (e) { /* ok */ } location.replace('/login/?lang=en'); return; }
  if (q) { lang = q[1]; try { localStorage.setItem(KEY, lang); } catch (e) { /* ok */ } }
  /* Σύγκριση με το ΑΡΧΙΚΟ (ελληνικό) κείμενο ενός κουμπιού — ο κώδικας ρωτά π.χ. «γράφει ήδη "Σίγουρα;";» και μετά τη μετάφραση το textContent είναι αγγλικό. */
  window.txtIs = function (el, s) { return ((el && el.dataset && el.dataset.i18nSrc) || (el && el.textContent)) === s; };
  window.ASTRA_LANG = lang === 'en' ? 'en' : 'el';
  if (lang !== 'en') return;

  document.documentElement.lang = 'en';
  var hide = document.createElement('style'); hide.textContent = 'body{visibility:hidden}'; document.documentElement.appendChild(hide);
  var show = function () { if (hide.parentNode) hide.parentNode.removeChild(hide); };
  setTimeout(show, 2500); // ποτέ κενή σελίδα αν αργήσει το λεξικό

  /* Ημερομηνίες και ποσά: el-GR → en-GB («Δευ 7 Δεκ» → «Mon 7 Dec») */
  var swap = function (l) { return l === 'el-GR' || l === 'el' ? 'en-GB' : l; };
  ['toLocaleDateString', 'toLocaleTimeString', 'toLocaleString'].forEach(function (m) { var o = Date.prototype[m]; Date.prototype[m] = function (l, opt) { return o.call(this, swap(l), opt); }; });
  ['DateTimeFormat', 'NumberFormat'].forEach(function (n) { var O = Intl[n]; var W = function (l, opt) { return new O(swap(l), opt); }; W.prototype = O.prototype; W.supportedLocalesOf = O.supportedLocalesOf; Intl[n] = W; });

  var GR = /[Ͱ-Ͽἀ-῿]/, GRL = '\\u0370-\\u03FF\\u1F00-\\u1FFF', WJ = '⁠';
  var EDGE_L = /^[\s\d€%·•—–\-:;,.()\[\]|/+*✓✗☎✉▲↺>]+/, EDGE_R = /[\s\d€%·•—–\-:;,.()\[\]|/+*>…✓]+$/;
  var exact = null, rx = null, mine = new WeakMap();
  /* Ελληνικό που ΜΕΝΕΙ μέσα σε μετάφραση (π.χ. το όνομα ημερολογίου «Ραντεβού Astra») δεν πρέπει να ξαναμεταφραστεί στο επόμενο πέρασμα */
  var protect = function (v) { return v.replace(new RegExp('([' + GRL + '])(?=[' + GRL + '])', 'g'), '$1' + WJ); };
  function build(dict) {
    exact = {}; var phrases = [];
    Object.keys(dict).forEach(function (k) { var v = protect(String(dict[k])); exact[k] = v; if (k.length >= 6 || k.indexOf(' ') > 0) phrases.push(k); });
    phrases.sort(function (a, b) { return b.length - a.length; });
    var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var gl = new RegExp('^[' + GRL + ']'), gr = new RegExp('[' + GRL + ']$');
    rx = new RegExp(phrases.map(function (p) { return (gl.test(p) ? '(?<![' + GRL + WJ + '])' : '') + esc(p) + (gr.test(p) ? '(?![' + GRL + WJ + '])' : ''); }).join('|'), 'g');
  }
  function tr(text) {
    if (!text || !GR.test(text) || text.indexOf(WJ) >= 0) return text;
    var l = (EDGE_L.exec(text) || [''])[0], rest = text.slice(l.length), r = (EDGE_R.exec(rest) || [''])[0], core = r ? rest.slice(0, rest.length - r.length) : rest;
    var norm = core.replace(/\s+/g, ' ');
    var q = function (x) { return x.replace(/([A-Za-z'"”)])\s?;(?=\s|$)/g, '$1?'); }; // ελληνικό ερωτηματικό «;» → «?»
    if (Object.prototype.hasOwnProperty.call(exact, norm)) return q(l + exact[norm] + r);
    var out = text.replace(rx, function (m) { return exact[m]; });
    return out === text ? text : q(out);
  }
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1 };
  function textNode(n) {
    var p = n.parentNode; if (!p || SKIP[p.nodeName] || (p.closest && p.closest('[data-noi18n],[contenteditable="true"]'))) return;
    var v = n.nodeValue; if (mine.get(n) === v) return;
    if (p.nodeName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.value); // η τιμή της επιλογής μένει η ελληνική (γράφεται στη βάση)
    var t = tr(v);
    if (t !== v) { mine.set(n, t); n.nodeValue = t; if (p.childNodes.length === 1 && p.dataset) p.dataset.i18nSrc = v; }
    else if (p.dataset && p.dataset.i18nSrc && p.childNodes.length === 1) delete p.dataset.i18nSrc; // νέο κείμενο που δεν μεταφράστηκε
  }
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  function attrs(el) {
    for (var i = 0; i < ATTRS.length; i++) { var a = el.getAttribute(ATTRS[i]); if (a && GR.test(a)) { var t = tr(a); if (t !== a) el.setAttribute(ATTRS[i], t); } }
  }
  function walk(root) {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    attrs(root);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null), n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) textNode(n); else attrs(n); }
  }
  function start(dict) {
    build(dict);
    var go = function () {
      if (GR.test(document.title)) document.title = tr(document.title);
      walk(document.documentElement);
      new MutationObserver(function (ms) {
        for (var i = 0; i < ms.length; i++) {
          var m = ms[i];
          if (m.type === 'characterData') textNode(m.target);
          else if (m.type === 'attributes') attrs(m.target);
          else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
        }
      }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
      show();
    };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  }
  fetch('/app/shared/i18n-en.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(start).catch(show);
})();
