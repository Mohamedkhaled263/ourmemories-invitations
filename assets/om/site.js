/* OUR MEMORIES — سلوك الموقع كله: القائمة، السعر، رقم الدعم، والظرف في أول شاشة. */
(function () {
  'use strict';

  var P = window.OM_PRICING;
  if (P) { P.render(); P.syncFromDb(); }

  /* ---------- الهيدر والقائمة ---------- */
  var hdr = document.getElementById('hdr');
  var burger = document.getElementById('burger');
  var drawer = document.getElementById('drawer');

  function onScroll() {
    if (!hdr) return;
    hdr.classList.toggle('on', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function closeDrawer() {
    if (!drawer || drawer.hidden) return;
    drawer.hidden = true;
    if (burger) burger.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }
  if (burger && drawer) {
    burger.addEventListener('click', function () {
      var open = drawer.hidden;
      drawer.hidden = !open;
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.style.overflow = open ? 'hidden' : '';
    });
    drawer.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') closeDrawer();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });
  }

  /* الصفحة الحالية في القائمة */
  var page = document.body.getAttribute('data-page');
  if (page) {
    var links = document.querySelectorAll('[data-nav]');
    Array.prototype.forEach.call(links, function (a) {
      if (a.getAttribute('data-nav') === page) a.classList.add('on');
    });
  }

  /* ---------- «دعواتي» في القائمة ----------
     بتتحط من هنا مرة واحدة بدل ما تتكتب في الهيدر بتاع كل صفحة،
     وبتاخد نفس شكل «حسابي» بالظبط لأنها نسخة منه. */
  (function () {
    function addAfter(scope) {
      var acc = document.querySelector(scope + ' a[data-nav="account"]');
      if (!acc) return;
      if (document.querySelector(scope + ' a[data-nav="invitations"]')) return;
      var a = acc.cloneNode(true);
      a.setAttribute('data-nav', 'invitations');
      a.textContent = 'دعواتي';
      a.classList.remove('on');
      var href = acc.getAttribute('href') || 'account/';
      a.setAttribute('href', href.replace(/account\/?$/, 'my/'));
      acc.insertAdjacentElement('afterend', a);
    }
    addAfter('.nav');
    addAfter('.drawer');
  })();

  /* ---------- الظرف (الصفحة الرئيسية بس) ---------- */
  var screen = document.getElementById('screen');
  var env = document.getElementById('env');
  var phone = document.getElementById('phone');
  if (screen && env) {
    var opened = false, START = 118, END = -126, drag = null;

    function setCard(y) { screen.style.setProperty('--card-y', y.toFixed(1) + 'px'); }

    function petals() {
      var host = document.getElementById('petals');
      if (!host || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      host.innerHTML = '';
      for (var i = 0; i < 14; i++) {
        var s = document.createElement('i');
        s.style.left = (6 + Math.random() * 86) + '%';
        s.style.setProperty('--dx', (Math.random() * 70 - 35).toFixed(0) + 'px');
        s.style.animationDelay = (Math.random() * 0.9).toFixed(2) + 's';
        s.style.animationDuration = (3.6 + Math.random() * 2).toFixed(2) + 's';
        s.style.width = s.style.height = (7 + Math.random() * 5).toFixed(0) + 'px';
        host.appendChild(s);
      }
      setTimeout(function () { host.innerHTML = ''; }, 7000);
    }

    var ctx = null;
    function sound() {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = ctx || new AC();
        if (ctx.state === 'suspended') ctx.resume();
        var t = ctx.currentTime, sr = ctx.sampleRate, dur = 0.4;
        var buf = ctx.createBuffer(1, Math.floor(sr * dur), sr), d = buf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.4);
        var src = ctx.createBufferSource(); src.buffer = buf;
        var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.8;
        var g = ctx.createGain(); g.gain.value = 0.13;
        src.connect(bp); bp.connect(g); g.connect(ctx.destination); src.start(t);
        [784, 1174.7].forEach(function (f, k) {
          var o = ctx.createOscillator(), og = ctx.createGain();
          o.type = 'sine'; o.frequency.value = f;
          var at = t + 0.16 + k * 0.1;
          og.gain.setValueAtTime(0.0001, at);
          og.gain.linearRampToValueAtTime(0.05, at + 0.05);
          og.gain.exponentialRampToValueAtTime(0.0001, at + 0.85);
          o.connect(og); og.connect(ctx.destination); o.start(at); o.stop(at + 0.9);
        });
      } catch (e) { }
    }

    function doOpen(withSound) {
      if (opened) return;
      opened = true;
      screen.classList.remove('drag');
      screen.classList.add('open');
      setCard(END);
      petals();
      if (withSound) sound();
      env.setAttribute('aria-label', 'الدعوة اتفتحت');
    }

    env.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doOpen(true); }
    });
    env.addEventListener('pointerdown', function (e) {
      if (opened) return;
      drag = { y: e.clientY, moved: 0 };
      screen.classList.add('drag');
      try { env.setPointerCapture(e.pointerId); } catch (err) { }
    });
    env.addEventListener('pointermove', function (e) {
      if (!drag || opened) return;
      var dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.abs(dy));
      setCard(Math.min(START, Math.max(END, START + dy)));
    });
    function release() {
      if (!drag || opened) { drag = null; return; }
      var cur = parseFloat(getComputedStyle(screen).getPropertyValue('--card-y')) || START;
      var progress = (START - cur) / (START - END);
      var wasTap = drag.moved < 8;
      drag = null;
      screen.classList.remove('drag');
      if (progress > 0.42 || wasTap) doOpen(true);
      else setCard(START);
    }
    env.addEventListener('pointerup', release);
    env.addEventListener('pointercancel', release);
    env.addEventListener('pointerleave', function () { if (drag && drag.moved > 8) release(); });

    var peek = document.getElementById('peek');
    if (peek) peek.addEventListener('click', function () {
      if (phone) phone.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(function () { doOpen(true); }, 420);
    });
  }

  /* ---------- رقم الدعم من إعدادات الموقع ---------- */
  var c = window.OM_CONFIG || {};
  var slots = document.querySelectorAll('[data-support]');
  if (c.supabaseUrl && c.supabaseKey && slots.length) {
    var url = String(c.supabaseUrl).replace(/\/$/, '') +
      '/rest/v1/settings?select=key,value&key=eq.support_whatsapp&is_public=eq.true';
    fetch(url, { headers: { apikey: c.supabaseKey, Authorization: 'Bearer ' + c.supabaseKey } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        var v = rows && rows[0] && rows[0].value;
        var num = String(v == null ? '' : v).replace(/[^0-9]/g, '');
        if (!num) return;
        Array.prototype.forEach.call(slots, function (a) {
          a.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent('عندي سؤال عن دعوة OUR MEMORIES');
          a.hidden = false;
          a.target = '_blank'; a.rel = 'noopener';
        });
      })
      .catch(function () { });
  }

  /* سنة الفوتر */
  var y = document.getElementById('year');
  if (y) y.textContent = String(new Date().getFullYear()).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
})();
