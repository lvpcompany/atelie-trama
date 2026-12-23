/*
 * Comportamento comum das páginas: textos da config, links com UTMs, CTA fixo e VSL.
 * Continua funcionando se tracking.js for bloqueado (ad blocker).
 */
(function (w, d) {
  'use strict';
  var cfg = w.FUNNEL_CONFIG || {};
  var T = w.Tracking || null;
  var query = new URLSearchParams(w.location.search);
  var isPreview = cfg.previewMode === true || query.get('preview') === '1';

  function all(sel, root) { return [].slice.call((root || d).querySelectorAll(sel)); }
  function get(path) {
    return path.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, cfg);
  }
  function money(n) {
    return 'R$\u00a0' + Number(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
  }

  /* ---------- textos vindos da config (o HTML já traz o valor de reserva) ---------- */
  all('[data-text]').forEach(function (el) {
    var v = get(el.getAttribute('data-text'));
    if (v) el.textContent = v;
  });
  all('[data-price]').forEach(function (el) {
    var v = get(el.getAttribute('data-price'));
    if (typeof v === 'number') el.textContent = money(v);
  });

  /* ---------- aviso discreto ---------- */
  var toastEl = d.createElement('div');
  var toastTimer;
  toastEl.className = 'toast';
  toastEl.setAttribute('role', 'status');
  d.body.appendChild(toastEl);
  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-visible'); }, 4500);
  }

  /* ---------- links ---------- */
  function linkParams() {
    if (T) return T.getLinkParams();
    var out = {};
    ((cfg.utm || {}).params || []).forEach(function (name) {
      if (query.get(name)) out[name] = query.get(name);
    });
    var own = d.body.getAttribute('data-ab');
    if (own) out.ab_variant = own;
    return out;
  }
  /** Acrescenta parâmetros sem alterar nem sobrescrever o que a URL já tem. */
  function appendParams(url, params) {
    var hashAt = url.indexOf('#');
    var hash = hashAt < 0 ? '' : url.slice(hashAt);
    var base = hashAt < 0 ? url : url.slice(0, hashAt);
    var queryAt = base.indexOf('?');
    var existing = new URLSearchParams(queryAt < 0 ? '' : base.slice(queryAt + 1));
    var extra = Object.keys(params).filter(function (k) {
      return params[k] && !existing.has(k);
    }).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    }).join('&');
    if (!extra) return url;
    var sep = queryAt < 0 ? '?' : /[?&]$/.test(base) ? '' : '&';
    return base + sep + extra + hash;
  }
  function isInternal(url) {
    try {
      var u = new URL(url, w.location.href);
      return u.protocol === w.location.protocol && u.host === w.location.host;
    } catch (e) { return false; }
  }
  function decorate(url) {
    var params = linkParams();
    if (isInternal(url)) {
      // Entre páginas do funil seguem também os modos de revisão e os dados da transação.
      var tc = cfg.tracking || {};
      ['debug', 'preview'].concat(tc.purchaseParamNames || [], tc.purchaseValueParamNames || [])
        .forEach(function (k) { if (query.get(k)) params[k] = query.get(k); });
    }
    return appendParams(url, params);
  }

  var ROUTES = {
    'entry': { path: 'checkout.checkoutUrl', kind: 'entry' },
    'upsell-accept': { path: 'upsell.acceptUrl', kind: 'upsell' },
    'upsell-decline': { path: 'upsell.declineUrl' },
    'downsell-accept': { path: 'downsell.acceptUrl', kind: 'downsell' },
    'downsell-decline': { path: 'downsell.declineUrl' }
  };
  all('a[data-checkout]').forEach(function (a) {
    var route = ROUTES[a.getAttribute('data-checkout')];
    if (!route) return;
    var url = String(get(route.path) || '').trim();
    // Recusa sem URL na config mantém o href do HTML.
    if (!url && !route.kind) url = a.getAttribute('href');
    if (url) a.setAttribute('href', decorate(url));
    if (!route.kind) return;
    a.addEventListener('click', function (ev) {
      // Sem link configurado, só registra InitiateCheckout em preview (evita evento falso no ar).
      if (T && (url || isPreview)) T.trackInitiateCheckout(route.kind);
      if (url) return;
      if (route.kind === 'entry') {
        // Mantém a rolagem até #oferta definida no HTML.
        if (isPreview) toast('Checkout Cakto ainda não configurado (preview)');
      } else if (isPreview) {
        ev.preventDefault();
        toast('Oferta de 1 clique ainda não configurada (preview)');
      } else {
        // Não trava o comprador: segue para a próxima etapa, sem cobrança.
        ev.preventDefault();
        w.location.href = decorate(String(get(route.kind + '.declineUrl') || a.getAttribute('href')));
      }
    });
  });

  /* ---------- código incorporado (VSL ou botão da Cakto) ---------- */
  function injectHtml(target, html) {
    target.innerHTML = html;
    // Scripts inseridos por innerHTML não executam; recriar cada um resolve.
    all('script', target).forEach(function (old) {
      var s = d.createElement('script');
      [].forEach.call(old.attributes, function (at) { s.setAttribute(at.name, at.value); });
      s.text = old.text;
      old.parentNode.replaceChild(s, old);
    });
  }
  all('[data-cakto-slot]').forEach(function (slot) {
    var kind = slot.getAttribute('data-cakto-slot');
    var html = get(kind + '.acceptHtml');
    if (!html) return;
    injectHtml(slot, html);
    // Links do código da Cakto também levam as UTMs (âncoras e javascript: ficam como estão).
    all('a[href]', slot).forEach(function (a) {
      var href = a.getAttribute('href');
      if (/^https?:$/.test(a.protocol) && href.charAt(0) !== '#') a.setAttribute('href', decorate(href));
    });
    slot.addEventListener('click', function (ev) {
      if (T && ev.target.closest('a,button,[role="button"]')) T.trackInitiateCheckout(kind);
    });
  });

  /* ---------- VSL: embed opcional e liberação do CTA (só na LP com VSL) ---------- */
  function setupVsl() {
    var frame = d.querySelector('[data-vsl="principal"]');
    if (!frame) return;
    var vsl = cfg.vsl || {};
    if (vsl.embedHtml) {
      injectHtml(frame, vsl.embedHtml);
    } else if (vsl.embedUrl) {
      var iframe = d.createElement('iframe');
      iframe.src = vsl.embedUrl;
      iframe.title = 'Vídeo de apresentação da Formação';
      iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
      iframe.allowFullscreen = true;
      frame.textContent = '';
      frame.appendChild(iframe);
    }

    var delay = Number(vsl.ctaDelaySeconds) || 0;
    // Só em preview: ?ctadelay=10 testa o atraso sem editar a config.
    if (isPreview && query.has('ctadelay')) delay = Number(query.get('ctadelay')) || 0;
    var gated = all('[data-vsl-gate]');
    var bar = d.querySelector('[data-preview-bar]');
    var button = bar && bar.querySelector('button');
    var status = bar && bar.querySelector('[data-preview-status]');
    var video = frame.querySelector('video');
    var started = false;
    var done = false;
    var timer;

    function reveal() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      gated.forEach(function (el) { el.hidden = false; });
      if (button) button.disabled = true;
      if (status) status.textContent = 'CTA visível (atraso configurado: ' + delay + ' s)';
    }
    if (bar) bar.hidden = !isPreview;
    if (button) button.addEventListener('click', reveal);
    if (!(delay > 0)) { reveal(); return; }

    gated.forEach(function (el) { el.hidden = true; });
    if (status) status.textContent = 'CTA oculto até ' + delay + ' s de vídeo';

    // Reserva: se o vídeo não tocar, libera pelo tempo de página.
    function fallback() {
      clearTimeout(timer);
      timer = setTimeout(reveal, Math.max(0, delay * 1000 - w.performance.now()));
    }
    if (!video) { fallback(); return; } // player externo
    video.addEventListener('timeupdate', function () {
      if (video.currentTime > 0 && !started) { started = true; clearTimeout(timer); }
      if (video.currentTime >= delay) reveal();
    });
    video.addEventListener('ended', reveal);
    video.addEventListener('error', function () { started = false; fallback(); });
    var source = video.querySelector('source');
    if (source) source.addEventListener('error', fallback);
    if (video.error || video.networkState === 3) fallback();
    else timer = setTimeout(function () { if (!started) fallback(); }, 8000);
  }
  setupVsl();

  /* ---------- CTA fixo no celular: some enquanto outro CTA principal está na tela ---------- */
  var sticky = d.querySelector('[data-sticky]');
  if (sticky && 'IntersectionObserver' in w) {
    var visible = [];
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        visible = visible.filter(function (el) { return el !== e.target; });
        if (e.isIntersecting) visible.push(e.target);
      });
      sticky.classList.toggle('is-visible', visible.length === 0);
    });
    all('[data-sticky-hide]').forEach(function (el) { observer.observe(el); });
  }

  w.Funnel = { appendParams: appendParams, decorate: decorate, toast: toast };
})(window, document);
