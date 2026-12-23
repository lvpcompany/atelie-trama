/*
 * Roteador A/B 50/50. Autônomo: não depende da config nem do tracking.
 * Prioridade: ?v=a|b > cookie > localStorage > sorteio.
 */
(function (w, d) {
  'use strict';
  var KEY = 'ab_variant';
  var DAYS = 30;
  var PAGES = { a: 'lp-a.html', b: 'lp-b.html' };

  function valid(v) {
    v = String(v || '').toLowerCase();
    return v === 'a' || v === 'b' ? v : '';
  }
  function fromCookie() {
    try {
      var m = d.cookie.match(/(?:^|;\s*)ab_variant=([^;]*)/);
      return m ? valid(m[1]) : '';
    } catch (e) { return ''; }
  }
  function fromStorage() {
    try {
      var o = JSON.parse(w.localStorage.getItem(KEY));
      return o && o.exp > Date.now() ? valid(o.v) : '';
    } catch (e) { return ''; }
  }
  function persist(v) {
    var ms = DAYS * 864e5;
    try {
      d.cookie = KEY + '=' + v + '; Max-Age=' + ms / 1000 + '; Path=/; SameSite=Lax' +
        (w.location.protocol === 'https:' ? '; Secure' : '');
    } catch (e) { /* cookies bloqueados */ }
    try {
      w.localStorage.setItem(KEY, JSON.stringify({ v: v, exp: Date.now() + ms }));
    } catch (e) { /* storage bloqueado */ }
  }
  function draw() {
    try { return w.crypto.getRandomValues(new Uint8Array(1))[0] < 128 ? 'a' : 'b'; }
    catch (e) { return Math.random() < 0.5 ? 'a' : 'b'; }
  }

  var search = w.location.search;
  var override = valid(new URLSearchParams(search).get('v'));
  var saved = fromCookie() || fromStorage();
  var variant = override || saved || draw();
  // Só grava em escolha nova, para o prazo de 30 dias não se renovar a cada visita.
  if (variant !== saved) persist(variant);

  // Repassa a query original sem reescrever nada; só o ab_variant é ajustado à variante servida.
  var parts = search.replace(/^\?/, '').split('&').filter(function (p) {
    return p && p.split('=')[0] !== KEY;
  });
  parts.push(KEY + '=' + variant);
  w.location.replace(PAGES[variant] + '?' + parts.join('&') + w.location.hash);
})(window, document);
