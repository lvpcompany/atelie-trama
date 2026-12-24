/*
 * Ateliê Trama — Motor leve de motion design e profundidade 3D.
 * - Scroll reveal com stagger via IntersectionObserver (fallback seguro para 100% de visibilidade)
 * - Efeito 3D tilt + brilho especular editorial em desktop (requestAnimationFrame)
 * - Barra hairline de progresso de leitura no topo
 * - Respeita integralmente prefers-reduced-motion
 */
(function (w, d) {
  'use strict';

  var reduceMotion = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = d.documentElement;

  function all(sel, ctx) {
    return [].slice.call((ctx || d).querySelectorAll(sel));
  }

  /* ---------- 1. Barra de progresso editorial no topo ---------- */
  var bar = d.createElement('div');
  bar.className = 'scroll-progress';
  bar.setAttribute('aria-hidden', 'true');
  var barFill = d.createElement('span');
  bar.appendChild(barFill);
  d.body.appendChild(bar);

  var scrollTicking = false;
  function updateScrollBar() {
    scrollTicking = false;
    var docH = d.documentElement.scrollHeight - w.innerHeight;
    var pct = docH > 0 ? Math.min(1, Math.max(0, w.scrollY / docH)) : 0;
    barFill.style.transform = 'scaleX(' + pct.toFixed(4) + ')';
  }
  w.addEventListener('scroll', function () {
    if (!scrollTicking) {
      scrollTicking = true;
      w.requestAnimationFrame(updateScrollBar);
    }
  }, { passive: true });
  updateScrollBar();

  if (reduceMotion) return;

  /* ---------- 2. Scroll Reveal com stagger seguro ---------- */
  var revealTargets = all(
    '.section .head, .card, .offer-card, .module-extra, .guarantee, .faq details, ' +
    '.steps li, .courses tr, .compare, .timeline, .visual, .sketch, [data-reveal]'
  );

  // Deduplica mantendo ordem do DOM
  var seen = [];
  revealTargets = revealTargets.filter(function (el) {
    if (seen.indexOf(el) !== -1) return false;
    seen.push(el);
    return true;
  });

  if (revealTargets.length && 'IntersectionObserver' in w) {
    root.classList.add('motion-ready');

    // Stagger leve entre irmãos diretos no mesmo container
    var parentCounters = new Map();
    revealTargets.forEach(function (el) {
      el.classList.add('reveal-item');
      var p = el.parentElement || d.body;
      var idx = parentCounters.get(p) || 0;
      parentCounters.set(p, idx + 1);
      var delay = Math.min(idx * 75, 300);
      el.style.setProperty('--reveal-delay', delay + 'ms');

      // Se já está visível ou acima da dobra inicial, revela imediatamente
      var rect = el.getBoundingClientRect();
      if (rect.top < w.innerHeight * 0.96) {
        el.classList.add('is-revealed');
      }
    });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.04, rootMargin: '0px 0px -20px 0px' });

    revealTargets.forEach(function (el) {
      if (!el.classList.contains('is-revealed')) {
        io.observe(el);
      }
    });

    // Fallback de segurança: garante que nada fique invisível em telas muito curtas ou saltos de âncora
    function revealVisibleNow() {
      var vh = w.innerHeight || 900;
      revealTargets.forEach(function (el) {
        if (el.classList.contains('is-revealed')) return;
        var rect = el.getBoundingClientRect();
        if (rect.top < vh * 1.05 && rect.bottom > -50) {
          el.classList.add('is-revealed');
          io.unobserve(el);
        }
      });
    }
    w.addEventListener('scroll', revealVisibleNow, { passive: true });
    w.addEventListener('hashchange', function () { w.setTimeout(revealVisibleNow, 120); });
    w.setTimeout(revealVisibleNow, 600);
  }

  /* ---------- 3. Efeito 3D Tilt + Brilho Especular (desktop mouse) ---------- */
  var canHover = w.matchMedia && w.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!canHover) return;

  function attachTilt(el, maxDeg, scale) {
    if (!el || el.dataset.tiltBound) return;
    el.dataset.tiltBound = '1';
    el.classList.add('tilt-3d');

    var rafId = null;
    var targetRx = 0, targetRy = 0;
    var curRx = 0, curRy = 0;
    var hovering = false;

    function animate() {
      curRx += (targetRx - curRx) * 0.16;
      curRy += (targetRy - curRy) * 0.16;
      el.style.setProperty('--rx', curRx.toFixed(2) + 'deg');
      el.style.setProperty('--ry', curRy.toFixed(2) + 'deg');
      el.style.setProperty('--tilt-scale', hovering ? String(scale) : '1');

      if (hovering || Math.abs(curRx) > 0.04 || Math.abs(curRy) > 0.04) {
        rafId = w.requestAnimationFrame(animate);
      } else {
        curRx = 0; curRy = 0;
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
        el.style.setProperty('--tilt-scale', '1');
        rafId = null;
      }
    }

    el.addEventListener('pointermove', function (ev) {
      if (ev.pointerType !== 'mouse') return;
      // Se for o palco VSL e o vídeo já estiver desbloqueado, mantém estável para leitura confortável
      if (el.classList.contains('vsl-frame-3d') && el.classList.contains('is-playing-sound')) {
        hovering = false;
        targetRx = 0;
        targetRy = 0;
        return;
      }
      var rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var px = (ev.clientX - rect.left) / rect.width;
      var py = (ev.clientY - rect.top) / rect.height;
      hovering = true;
      targetRy = (px - 0.5) * (maxDeg * 2);
      targetRx = (0.5 - py) * (maxDeg * 2);
      el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      el.classList.add('is-tilting');
      if (!rafId) rafId = w.requestAnimationFrame(animate);
    });

    el.addEventListener('pointerleave', function () {
      hovering = false;
      targetRx = 0;
      targetRy = 0;
      el.classList.remove('is-tilting');
      if (!rafId) rafId = w.requestAnimationFrame(animate);
    });
  }

  all('.card, .module-extra, .timeline > div').forEach(function (el) {
    attachTilt(el, 5.5, 1.015);
  });
  all('.offer-card').forEach(function (el) {
    attachTilt(el, 4.0, 1.012);
  });
  all('.vsl-frame-3d').forEach(function (el) {
    attachTilt(el, 3.8, 1.01);
    var unmute = el.querySelector('[data-vsl-unmute]');
    if (unmute) {
      unmute.addEventListener('click', function () {
        el.classList.add('is-playing-sound');
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
        el.style.setProperty('--tilt-scale', '1');
      });
    }
  });
  all('.visual-3d').forEach(function (el) {
    attachTilt(el, 5.0, 1.018);
  });
})(window, document);
