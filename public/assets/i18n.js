(function () {
  var KEY = 'pg_lang', LANGS = ['en', 'fr', 'es', 'ar'], dicts = {}, cur = 'en', busy = false;
  var orig = new WeakMap(), setVal = new WeakMap();
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function skip(el) { return !el || el.closest('script,style,[data-no-tr]'); }
  function trText(n) {
    if (skip(n.parentElement)) return;
    if (!orig.has(n) || (setVal.has(n) && n.nodeValue !== setVal.get(n))) orig.set(n, n.nodeValue);
    var o = orig.get(n), key = o.trim(); if (!key) return;
    var d = dicts[cur], v = (cur !== 'en' && d && d[key]) ? o.replace(key, d[key]) : o;
    if (n.nodeValue !== v) n.nodeValue = v;
    setVal.set(n, v);
  }
  function trAttr(el) {
    if (skip(el)) return;
    if (!el.hasAttribute('data-ph-en')) el.setAttribute('data-ph-en', el.getAttribute('placeholder'));
    var o = el.getAttribute('data-ph-en'), d = dicts[cur];
    el.setAttribute('placeholder', (cur !== 'en' && d && d[o]) ? d[o] : o);
  }
  function walk(root) {
    if (root.nodeType === 3) { trText(root); return; }
    if (root.nodeType !== 1 || skip(root)) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) trText(n);
    if (root.matches && root.matches('[placeholder]')) trAttr(root);
    root.querySelectorAll && root.querySelectorAll('[placeholder]').forEach(trAttr);
  }
  function mark() {
    document.querySelectorAll('.lang-btn').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === cur)); });
    document.documentElement.lang = cur; document.documentElement.dir = cur === 'ar' ? 'rtl' : 'ltr';
  }
  function load(l) {
    if (l === 'en' || dicts[l]) return Promise.resolve();
    return fetch('/i18n/' + l + '.json').then(function (r) { return r.json(); }).then(function (j) { dicts[l] = j; });
  }
  function setLang(l, remember) {
    if (LANGS.indexOf(l) < 0) l = 'en';
    load(l).then(function () { cur = l; if (remember) save(l); busy = true; walk(document.body); busy = false; mark(); }).catch(function () { cur = 'en'; mark(); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.lang-btn'); if (!b) return;
    e.preventDefault(); setLang(b.getAttribute('data-lang'), true);
  });
  new MutationObserver(function (list) {
    if (cur === 'en') return;
    busy = true;
    list.forEach(function (m) {
      if (m.type === 'characterData') trText(m.target);
      else m.addedNodes.forEach(walk);
    });
    busy = false; mark();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  var q = (location.search.match(/[?&]lang=(en|fr|es|ar)/) || [])[1];
  var nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  var pathLang = (location.pathname.match(/^\/(fr|es|ar)\//) || [])[1];
  var start = q || pathLang || saved() || (LANGS.indexOf(nav) >= 0 ? nav : 'en');
  function init() { if (document.querySelector('.lang-btn')) setLang(start, !!q); else setTimeout(init, 60); }
  init();
})();
