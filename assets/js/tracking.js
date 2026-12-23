/*
 * Rastreamento: atribuição (UTMs), Meta Pixel e contexto para deduplicação com a CAPI.
 * Sem pixelId configurado, nada externo é carregado.
 * A página se identifica por <body data-page="..." data-ab="a|b">.
 */
(function (w, d) {
  'use strict';
  if (w.Tracking) return;

  var cfg = w.FUNNEL_CONFIG || {};
  var product = cfg.product || {};
  var tcfg = cfg.tracking || {};
  var ucfg = cfg.utm || {};
  var page = d.body.getAttribute('data-page') || '';
  var pageVariant = d.body.getAttribute('data-ab') || '';
  var query = new URLSearchParams(w.location.search);
  var isLanding = page === 'lp-a' || page === 'lp-b';
  var isPostPurchase = page === 'upsell' || page === 'downsell' || page === 'obrigado';
  var debug = tcfg.debug === true || query.get('debug') === '1';
  var eventIds = {};      // último event_id de cada evento
  var eventHistory = [];  // todos, inclusive repetidos (ex.: dois Purchase)
  var memory = {};

  /* ---------- armazenamento (com reserva em memória) ---------- */
  function load(key) {
    try {
      var raw = w.sessionStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw);
    } catch (e) { /* storage bloqueado ou valor inválido */ }
    return key in memory ? memory[key] : null;
  }
  function save(key, value) {
    memory[key] = value;
    try { w.sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* segue em memória */ }
  }
  function cookie(name) {
    try {
      var m = d.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) { return ''; }
  }

  function log() {
    if (!debug || !w.console) return;
    console.log.apply(console, ['[Tracking]'].concat([].slice.call(arguments)));
  }

  function uuid() {
    var c = w.crypto;
    if (c && c.randomUUID) return c.randomUUID();
    var b = new Uint8Array(16);
    if (c && c.getRandomValues) c.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 15) | 64;  // versão 4
    b[8] = (b[8] & 63) | 128; // variante RFC 4122
    var h = [].map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
  }

  /* ---------- atribuição: primeiro e último toque ---------- */
  var current = {};
  (ucfg.params || []).forEach(function (name) {
    var value = query.get(name);
    if (value && name !== 'ab_variant') current[name] = value;
  });
  var hasCurrent = Object.keys(current).length > 0;
  var firstTouch = (ucfg.persist !== false && load('fnl_first_touch')) || {};
  var lastTouch = (ucfg.persist !== false && load('fnl_last_touch')) || {};

  if (hasCurrent) {
    if (!Object.keys(firstTouch).length) firstTouch = current;
    // Na landing, uma nova campanha substitui a anterior por inteiro (não mistura campanhas).
    // No pós-compra, só completa: a Cakto pode devolver apenas parte dos parâmetros.
    lastTouch = isLanding ? current : Object.assign({}, lastTouch, current);
    if (ucfg.persist !== false) {
      save('fnl_first_touch', firstTouch);
      save('fnl_last_touch', lastTouch);
    }
  }

  function validVariant(v) { return v === 'a' || v === 'b' ? v : ''; }
  function storedVariant() {
    try {
      var o = JSON.parse(w.localStorage.getItem('ab_variant'));
      return o && o.exp > Date.now() ? validVariant(o.v) : '';
    } catch (e) { return ''; }
  }
  // Nas landings vale a página realmente vista; nas demais, URL > sessão > cookie > localStorage.
  var variant = validVariant(pageVariant) || validVariant(query.get('ab_variant')) ||
    validVariant(load('fnl_ab_variant')) || validVariant(cookie('ab_variant')) || storedVariant();
  if (variant) save('fnl_ab_variant', variant);

  /** Parâmetros não pessoais que podem ir para o checkout e para os links internos. */
  function getLinkParams() {
    var out = Object.assign({}, lastTouch);
    if (variant) out.ab_variant = variant;
    return out;
  }

  /* ---------- identificadores da Meta ---------- */
  function getFbclid() { return lastTouch.fbclid || ''; }
  function getFbc() {
    var fromCookie = cookie('_fbc');
    if (fromCookie) return fromCookie;
    var fbclid = getFbclid();
    if (!fbclid) return '';
    // Guardado na sessão para manter o mesmo timestamp; o cookie _fbc é gravado pelo próprio Pixel.
    var saved = load('fnl_fbc');
    if (!saved || saved.fbclid !== fbclid) {
      saved = { fbclid: fbclid, value: 'fb.1.' + Date.now() + '.' + fbclid };
      save('fnl_fbc', saved);
    }
    return saved.value;
  }

  /* ---------- Pixel ---------- */
  var pixelId = String(tcfg.pixelId || '').trim();
  var pixelOn = /^\d+$/.test(pixelId);
  if (pixelId && !pixelOn) console.warn('[Tracking] pixelId inválido: use somente números.');

  if (pixelOn) {
    if (!w.fbq) {
      var n = w.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!w._fbq) w._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      var s = d.createElement('script');
      s.async = true;
      s.src = 'https://connect.facebook.net/en_US/fbevents.js';
      d.head.appendChild(s);
    }
    w.fbq('init', pixelId);
  }

  /** Envia um evento padrão e devolve o event_id usado. */
  function track(name, params, eventID) {
    var id = eventID || uuid();
    var data = Object.assign({}, params);
    if (variant && !data.ab_variant) data.ab_variant = variant;
    eventIds[name] = id;
    eventHistory.push({ name: name, event_id: id, content_ids: data.content_ids || [] });
    if (pixelOn) {
      try { w.fbq('track', name, data, { eventID: id }); } catch (e) { log('falha no Pixel', e); }
    }
    sendCapi(name, id, data);
    log(name, { params: data, eventID: id, enviadoAoPixel: pixelOn });
    return id;
  }

  /* ---------- CAPI: repasse opcional a um endpoint próprio ---------- */
  // O token da Meta fica só no servidor. O mesmo event_id permite a deduplicação.
  function sendCapi(name, id, data) {
    var capi = tcfg.capi || {};
    if (!capi.enabled || !capi.endpoint) return;
    var body = JSON.stringify({
      event_name: name,
      event_id: id,
      event_source_url: w.location.href,
      fbp: cookie('_fbp'),
      fbc: getFbc(),
      custom_data: data
    });
    try {
      // sendBeacon sobrevive à troca de página; text/plain evita preflight de CORS.
      if (w.navigator.sendBeacon && w.navigator.sendBeacon(capi.endpoint, body)) return;
      w.fetch(capi.endpoint, { method: 'POST', body: body, keepalive: true }).catch(function () {});
    } catch (e) { log('falha no envio para a CAPI', e); }
  }

  /* ---------- eventos do funil ---------- */
  var OFFERS = {
    entry: { name: product.name, price: product.price, suffix: '' },
    upsell: { name: (cfg.upsell || {}).name, price: (cfg.upsell || {}).price, suffix: '-UPSELL' },
    downsell: { name: (cfg.downsell || {}).name, price: (cfg.downsell || {}).price, suffix: '-DOWNSELL' }
  };
  function offerParams(kind) {
    var o = OFFERS[kind] || OFFERS.entry;
    return {
      value: o.price,
      currency: product.currency || 'BRL',
      content_ids: [product.id + o.suffix],
      content_name: o.name,
      content_type: 'product',
      content_category: kind
    };
  }

  function trackInitiateCheckout(kind) {
    if (kind !== 'entry') save('fnl_last_accept', kind);
    return track('InitiateCheckout', offerParams(kind));
  }

  /* ---------- transações devolvidas pela Cakto ---------- */
  function firstParam(names) {
    for (var i = 0; i < (names || []).length; i++) {
      var v = (query.get(names[i]) || '').trim();
      if (v) return v.slice(0, 128);
    }
    return '';
  }
  function parseValue(raw) {
    var s = String(raw || '').replace(/[^\d.,]/g, '');
    if (s.indexOf(',') > s.indexOf('.')) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,56
    else s = s.replace(/,/g, '');                                                   // 1,234.56
    var num = parseFloat(s);
    if (!(num > 0)) return null;
    return tcfg.purchaseValueInCents ? num / 100 : num;
  }

  // O ID pode chegar já no upsell. Guardamos para o Purchase, que só dispara em obrigado.html.
  function captureTransaction() {
    var list = load('fnl_transactions') || [];
    var id = isPostPurchase ? firstParam(tcfg.purchaseParamNames) : '';
    if (!id) return list;
    var known = list.some(function (t) { return t.id === id; });
    if (!known) {
      var accepted = load('fnl_last_accept');
      list.push({
        id: id,
        value: parseValue(firstParam(tcfg.purchaseValueParamNames)),
        // Segundo ID após um aceite pertence ao upsell/downsell; os demais, à compra de entrada.
        kind: list.length && accepted ? accepted : 'entry'
      });
      save('fnl_transactions', list);
    }
    return list;
  }

  function sendPurchase(key, kind, value, orderId) {
    var lock = 'fnl_purchase_' + key;
    if (load(lock)) { log('Purchase ignorado: já enviado nesta sessão', key); return null; }
    var params = offerParams(kind);
    if (value) params.value = value;
    if (orderId) params.order_id = orderId;
    save(lock, true);
    var prefix = tcfg.purchaseEventIdPrefix === undefined ? 'purchase_' : tcfg.purchaseEventIdPrefix;
    return track('Purchase', params, orderId ? prefix + orderId : uuid());
  }

  function trackPurchase() {
    if (tcfg.browserPurchase === false) { log('Purchase do navegador desligado na config'); return; }
    if (transactions.length) {
      transactions.forEach(function (t) { sendPurchase(t.id, t.kind, t.value, t.id); });
    } else if (tcfg.requireTransactionId) {
      log('Purchase não enviado: URL sem ID de transação');
    } else {
      sendPurchase('sem_id', 'entry', parseValue(firstParam(tcfg.purchaseValueParamNames)), '');
    }
  }

  var transactions = captureTransaction();

  function getTrackingContext() {
    return {
      page: page,
      fbp: cookie('_fbp'),
      fbc: getFbc(),
      fbclid: getFbclid(),
      utms: Object.assign({}, lastTouch),
      first_touch: Object.assign({}, firstTouch),
      ab_variant: variant,
      event_ids: Object.assign({}, eventIds),
      event_history: eventHistory.slice()
    };
  }

  w.Tracking = {
    debug: debug,
    uuid: uuid,
    track: track,
    trackInitiateCheckout: trackInitiateCheckout,
    trackPurchase: trackPurchase,
    getLinkParams: getLinkParams,
    getTrackingContext: getTrackingContext
  };

  /* ---------- disparos automáticos ---------- */
  track('PageView');
  if (isLanding) track('ViewContent', offerParams('entry'));
  if (page === 'obrigado') trackPurchase();
  log('contexto', getTrackingContext());
})(window, document);
