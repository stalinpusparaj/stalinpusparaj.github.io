// Languages: the page is written in English and translated where it shows. Each language is a dictionary of the English
// text to its translation (i18n/<code>.js); text the game writes later is translated as it appears, so game.js needs no
// changes. "{0}", "{1}"… in a key stand for numbers or names the game fills in. Choosing a language reloads the page.
(() => {
  const LANGS = [
    ['auto', 'Phone language'], ['en', 'English'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['mr', 'मराठी'], ['te', 'తెలుగు'],
    ['ta', 'தமிழ்'], ['gu', 'ગુજરાતી'], ['kn', 'ಕನ್ನಡ'], ['ml', 'മലയാളം'], ['pa', 'ਪੰਜਾਬੀ'],
    // The game only for now: Event Sky's pages (their own dictionaries in i18n/event/) don't have these yet.
    ...(window.LUTS_I18N_DIR ? [] : [['es', 'Español'], ['pt', 'Português'], ['id', 'Bahasa Indonesia'], ['de', 'Deutsch'],
      ['fr', 'Français'], ['it', 'Italiano'], ['tr', 'Türkçe'], ['ru', 'Русский'], ['ar', 'العربية'], ['ja', '日本語'],
      ['ko', '한국어'], ['zh-CN', '简体中文'], ['zh-TW', '繁體中文'], ['vi', 'Tiếng Việt'], ['th', 'ไทย']]),
  ];
  const RTL = ['ar']; // written right to left: the page turns round (i18n/rtl.css keeps the sky and its numbers as they are)
  const KEY = window.LUTS_I18N_KEY || 'luts:lang'; // Event Sky pages keep their own choice (luts:es-lang)
  const codes = LANGS.slice(1).map(([c]) => c);
  // English until you choose: a language you pick (or "Phone language") is stored and kept from then on.
  let saved = 'en';
  try { saved = localStorage.getItem(KEY) || 'en'; } catch (e) { /* storage blocked: English */ }
  // A phone tag to one of ours: zh-TW, zh-HK and zh-Hant read Traditional Chinese, other Chinese Simplified.
  const code = (tag) => {
    const t = String(tag).toLowerCase().replace(/_/g, '-'), base = t.split('-')[0];
    if (base === 'zh') return /-(hant|tw|hk|mo)\b/.test(t) ? 'zh-TW' : 'zh-CN';
    return base;
  };
  const phone = (navigator.languages || [navigator.language || 'en']).map(code).find((l) => codes.includes(l)) || 'en';
  const forced = codes.includes(window.LUTS_I18N_LANG) ? window.LUTS_I18N_LANG : ''; // an event page's default (?l=, the game's)
  const lang = codes.includes(saved) ? saved : (forced || phone);
  // The locale numbers and dates are written in, for the page's language l. India keeps its own grouping and date order
  // ("1,00,000", "31 December 2026") in that language: "<l>-IN". Elsewhere, the country the player picked (country.js
  // on the game's pages; luts:country, the same origin, on Event Sky's, which don't load it) as the region, else the
  // phone's own style. Never picked anywhere: an Indian time zone still means India.
  function locale(l = lang) {
    const base = /^[a-z]{2,3}/i.test(l || '') ? String(l).slice(0, 2).toLowerCase() : 'en';
    let c = '';
    try { c = window.LUTSCountry ? LUTSCountry.code() : localStorage.getItem('luts:country') || ''; } catch (e) { /* storage blocked */ }
    if (!c) { try { if (/^Asia\/(Kolkata|Calcutta)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '')) c = 'IN'; } catch (e) { /* old browser */ } }
    if (c === 'IN') return /^[a-z]{2}$/.test(l || '') ? `${l}-IN` : 'en-IN'; // (as it always was)
    if (/^[A-Z]{2}$/.test(c) && c !== 'XX') return `${base}-${c}`;
    const phone = (navigator.languages && navigator.languages[0]) || navigator.language || 'en-US';
    return base === 'en' || phone.slice(0, 2).toLowerCase() === base ? phone : base;
  }
  window.LUTSLang = { langs: LANGS, chosen: codes.includes(saved) ? saved : 'auto', lang, locale,
    choose(code) { try { localStorage.setItem(KEY, code); } catch (e) { /* not saved */ } location.reload(); },
    t: (s) => s };
  document.documentElement.lang = lang;
  if (lang === 'en') return;
  if (RTL.includes(lang)) {
    document.documentElement.dir = 'rtl';
    document.write(`<link rel="stylesheet" href="${window.LUTS_I18N_DIR || 'i18n/'}rtl.css">`);
  }
  // Synchronous, so the dictionary is there before game.js runs and the page is first drawn.
  document.write(`<script src="${window.LUTS_I18N_DIR || 'i18n/'}${lang}.js"><\/script><script>LUTSLang._start()<\/script>`);

  const ATTRS = ['aria-label', 'placeholder', 'title', 'alt', 'data-cap'];
  const cache = new Map();
  let dict = null, holes = [];
  const compile = () => {
    dict = window.LUTS_I18N || {};
    // Keys with holes become patterns, longest first so the most specific wins.
    holes = Object.keys(dict).filter((k) => /\{\d+\}/.test(k)).sort((a, b) => b.length - a.length).map((k) => {
      const order = [];
      const src = k.split(/(\{\d+\})/).map((p) => {
        const m = /^\{(\d+)\}$/.exec(p);
        if (m) { order.push(+m[1]); return '(.+?)'; }
        return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('');
      return { re: new RegExp(`^${src}$`, 's'), order, to: dict[k] };
    });
  };
  const lookup = (s, depth = 0) => {
    if (Object.prototype.hasOwnProperty.call(dict, s)) return dict[s];
    if (depth > 2) return null;
    for (const h of holes) {
      const m = h.re.exec(s);
      if (!m) continue;
      const vals = [];
      h.order.forEach((n, i) => { vals[n] = m[i + 1]; });
      return h.to.replace(/\{(\d+)\}/g, (_, n) => { const v = vals[n] ?? ''; return lookup(v, depth + 1) ?? v; });
    }
    return null;
  };
  const translate = (text) => {
    if (cache.has(text)) return cache.get(text);
    const core = text.replace(/\s+/g, ' ').trim();
    let out = null;
    if (core && /[A-Za-z]/.test(core)) {
      const t = lookup(core);
      if (t != null && t !== core) out = text.slice(0, text.length - text.trimStart().length) + t + text.slice(text.trimEnd().length);
    }
    if (cache.size > 4000) cache.clear();
    cache.set(text, out);
    return out;
  };
  const skip = (el) => el && el.closest && el.closest('script,style,textarea,[contenteditable],[data-no-i18n]');
  const doText = (node) => {
    if (skip(node.parentElement)) return;
    const t = translate(node.nodeValue);
    if (t != null) node.nodeValue = t;
  };
  const doEl = (el) => {
    if (skip(el)) return;
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (v) { const t = translate(v); if (t != null) el.setAttribute(a, t); }
    }
  };
  const walk = (root) => {
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 || skip(root)) return;
    doEl(root);
    const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) (n.nodeType === 3 ? doText : doEl)(n);
  };
  const start = () => {
    compile();
    walk(document.body);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doEl(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  window.LUTSLang._start = start;
  window.LUTSLang.t = (s) => { if (!dict) compile(); return translate(s) ?? s; };
})();
