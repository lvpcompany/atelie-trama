/*
 * Player de VSL estilo VTurb: começa sozinho no mudo; o aviso central ativa o som
 * e reinicia do 0:00. Sem controles nativos e sem avançar; depois do som ativado,
 * um toque no vídeo pausa ou retoma. Se o arquivo não carregar, a capa permanece.
 */
(function (w, d) {
  'use strict';
  [].slice.call(d.querySelectorAll('video[data-vsl-autoplay]')).forEach(function (video) {
    var wrap = video.parentElement;
    var overlay = wrap.querySelector('[data-vsl-unmute]');
    var fill = wrap.querySelector('[data-vsl-progress]');
    var message = wrap.querySelector('[data-vsl-message]');
    var source = video.querySelector('source');
    if (!overlay) return;
    var unlocked = false;
    var failed = false;
    var position = 0; // último ponto reproduzido normalmente

    video.controls = false;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;

    function play() {
      var p = video.play();
      // Autoplay bloqueado: o aviso continua na tela e o toque inicia o vídeo.
      if (p && p.catch) p.catch(function () {});
    }

    function fail() {
      failed = true;
      wrap.classList.add('is-failed');
      overlay.hidden = false;
      overlay.classList.remove('is-hidden');
      overlay.removeAttribute('aria-hidden');
    }
    if (source) source.addEventListener('error', fail);
    video.addEventListener('error', fail);
    if (video.error || video.networkState === 3) fail();

    function unlock(ev) {
      if (ev) ev.preventDefault();
      // Arquivo ainda indisponível: mantém a capa e o aviso, sem mensagem de erro.
      if (failed) return;
      if (unlocked) return;
      unlocked = true;
      video.muted = false;
      position = 0;
      try { video.currentTime = 0; } catch (e) { /* ainda sem metadados */ }
      play();
      overlay.classList.add('is-hidden');
      overlay.setAttribute('aria-hidden', 'true');
      video.tabIndex = 0;
      video.focus({ preventScroll: true });
      w.setTimeout(function () { if (!failed) overlay.hidden = true; }, 300);
    }
    overlay.addEventListener('click', unlock);
    overlay.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') unlock(ev);
    });

    function toggle() {
      if (!unlocked) return;
      if (video.paused) play();
      else video.pause();
    }
    video.addEventListener('click', toggle);
    video.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(); }
      else if (/^(Arrow|Page|Home|End)/.test(ev.key)) ev.preventDefault();
    });
    video.addEventListener('pause', function () {
      wrap.classList.toggle('is-paused', unlocked && !video.ended);
    });
    video.addEventListener('play', function () { wrap.classList.remove('is-paused'); });
    video.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

    // Bloqueio de avanço: qualquer salto volta para onde a pessoa estava.
    video.addEventListener('timeupdate', function () {
      if (!video.seeking && video.currentTime - position < 1.5) position = video.currentTime;
      else if (!video.seeking) video.currentTime = position;
      if (fill && video.duration) fill.style.width = (position / video.duration * 100) + '%';
    });
    video.addEventListener('seeking', function () {
      if (Math.abs(video.currentTime - position) > 1.5 && video.currentTime !== 0) video.currentTime = position;
    });
    video.addEventListener('ratechange', function () {
      if (video.playbackRate !== 1) video.playbackRate = 1;
    });
    video.addEventListener('ended', function () { position = 0; });
    if ('mediaSession' in w.navigator) {
      ['seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack'].forEach(function (action) {
        try { w.navigator.mediaSession.setActionHandler(action, function () {}); } catch (e) { /* sem suporte */ }
      });
    }

    if (!failed) play();
  });
})(window, document);
