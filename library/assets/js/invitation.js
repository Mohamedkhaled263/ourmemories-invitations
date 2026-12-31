/* ============================================================
   Our Memories — invitation layout engine
   ONE layout. Many skins. A skin = colour tokens + motif layer.
   Content never lives in a skin, so switching keeps every word
   and every photo exactly as the couple typed it.
   ============================================================ */
(function (root) {
  var OM = root.OM || (root.OM = {});

  /* every asset path resolves from where invitation.js actually sits,
     so the same files work at any base path or folder depth */
  var OM_BASE = (function () {
    var s = document.currentScript && document.currentScript.src;
    if (!s) {
      var all = document.getElementsByTagName('script');
      for (var i = all.length - 1; i >= 0; i--) {
        if (/invitation\.js/.test(all[i].src)) { s = all[i].src; break; }
      }
    }
    return s ? s.replace(/assets\/js\/invitation\.js.*$/, '') : '';
  })();

  /* ---------- colourways: family 1, عنابي ودانتيل ---------- */
  OM.SKINS = {
    anabi: {
      id: 'anabi',
      family: 'dantel',
      name: 'عنابي',
      en: 'BURGUNDY',
      swatch: '#4B0F1B',
      tokens: {
        '--env': '#4B0F1B',
        '--env-deep': '#2C060E',
        '--env-line': 'rgba(255,232,196,.16)',
        '--ink': '#3A0B14',
        '--ink-soft': '#6B4A48',
        '--paper': '#F6EDDF',
        '--paper-2': '#EFE2CF',
        '--gold': '#B08A4B',
        '--gold-soft': 'rgba(176,138,75,.42)',
        '--seal': '#5E1119'
      }
    },
    kohly: {
      id: 'kohly',
      family: 'dantel',
      name: 'كحلي',
      en: 'NAVY',
      swatch: '#182741',
      tokens: {
        '--env': '#182741',
        '--env-deep': '#0B1424',
        '--env-line': 'rgba(226,238,255,.16)',
        '--ink': '#16233C',
        '--ink-soft': '#4E5A70',
        '--paper': '#F4EFE6',
        '--paper-2': '#EAE2D4',
        '--gold': '#B08A4B',
        '--gold-soft': 'rgba(176,138,75,.42)',
        '--seal': '#1C2C4C'
      }
    },
    zomorrody: {
      id: 'zomorrody',
      family: 'dantel',
      name: 'زمردي',
      en: 'EMERALD',
      swatch: '#12382C',
      tokens: {
        '--env': '#12382C',
        '--env-deep': '#07201A',
        '--env-line': 'rgba(224,245,232,.16)',
        '--ink': '#10322A',
        '--ink-soft': '#4A6157',
        '--paper': '#F5EFE2',
        '--paper-2': '#EBE3D2',
        '--gold': '#B08A4B',
        '--gold-soft': 'rgba(176,138,75,.42)',
        '--seal': '#16443A'
      }
    }
  };

  OM.SKIN_ORDER = ['anabi', 'kohly', 'zomorrody'];

  /* ---------- helpers ---------- */
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  OM.ar = function (v) {
    return String(v).replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; });
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  OM.esc = esc;

  /* ---------- the envelope scene ---------- */
  /* state: 'closed' | 'open' ; mini: thumbnail variant */
  OM.renderScene = function (content, opts) {
    opts = opts || {};
    var names = content.names || {};
    var groom = esc(names.groom || 'أحمد');
    var bride = esc(names.bride || 'سارة');
    var initials = esc(content.initials || initialsOf(names));
    var dateLine = esc(content.dateLine || 'الجمعة ٢١ مايو ٢٠٢٧');

    return [
      '<div class="scene' + (opts.state === 'open' ? ' is-open' : '') + (opts.mini ? ' is-mini' : '') + '">',
      '  <div class="stage">',
      '  <div class="env" data-env>',
      '    <div class="env-back"></div>',
      '    <div class="card-emerge">',
      '      <div class="card-paper"></div>',
      '      <div class="card-lace" aria-hidden="true"></div>',
      '      <div class="card-inner">',
      '        <div class="card-rule" aria-hidden="true"></div>',
      '        <div class="card-names">' + groom + ' <span class="amp">و</span> ' + bride + '</div>',
      '        <div class="card-date">' + dateLine + '</div>',
      '      </div>',
      '    </div>',
      '    <div class="env-flap">',
      '      <div class="flap-face"></div>',
      '      <div class="hairline hairline--l hairline--fold" aria-hidden="true"></div>',
      '      <div class="hairline hairline--r hairline--fold" aria-hidden="true"></div>',
      '    </div>',
      '    <div class="env-pocket-shadow" aria-hidden="true"></div>',
      '    <div class="env-pocket">',
      '      <div class="lace-strip lace-strip--l" aria-hidden="true"></div>',
      '      <div class="lace-strip lace-strip--r" aria-hidden="true"></div>',
      '      <div class="hairline hairline--l" aria-hidden="true"></div>',
      '      <div class="hairline hairline--r" aria-hidden="true"></div>',
      '    </div>',
      '    <div class="seal" aria-hidden="true">',
      '      <div class="seal-wax"></div>',
      '      <div class="seal-stamp"><span class="seal-ring"></span><span class="seal-initials">' + initials + '</span></div>',
      '    </div>',
      '  </div>',
      '  </div>',
      opts.mini ? '' : [
       '  <div class="gate-cta">',
       '    <div class="gate-h">OPEN THE INVITATION</div>',
       '    <div class="gate-ar">' + esc(content.gateLine || 'دوسوا تفتحوا الدعوة') + '</div>',
       '  </div>'].join('\n'),
      '</div>'
    ].join('\n');
  };

  function initialsOf(names) {
    var g = (names.groom || 'أحمد').trim().charAt(0);
    var b = (names.bride || 'سارة').trim().charAt(0);
    return g + ' · ' + b;
  }
  OM.initialsOf = initialsOf;

  /* ---------- one section: English caps heading + one Arabic line ---------- */
  function section(id, en, ar, body, mod) {
    return [
      '<section class="sec sec--' + id + (mod ? ' ' + mod : '') + '" id="' + id + '">',
      '  <h2 class="sec-h">' + esc(en) + '</h2>',
      '  <p class="sec-ar">' + esc(ar) + '</p>',
      body,
      '</section>'
    ].join('\n');
  }

  /* ---------- the invitation ---------- */
  OM.renderInvitation = function (content, skinId) {
    var c = content;
    var skin = OM.SKINS[skinId] || OM.SKINS.anabi;
    var vars = Object.keys(skin.tokens).map(function (k) {
      return k + ':' + skin.tokens[k];
    }).join(';');

    var d = c.date || {};
    var v = c.venue || {};
    var gallery = (c.gallery || []).map(function (g, i) {
      return '<figure class="shot"><img src="' + esc(g.src) + '" alt="' + esc(g.alt || '') + '" loading="lazy">' +
        (g.example ? '<figcaption class="shot-chip">مثال</figcaption>' : '') + '</figure>';
    }).join('');
    var swatches = (c.dress || []).map(function (s) {
      return '<li class="sw"><span class="sw-dot" style="--c:' + esc(s.hex) + '"></span><span class="sw-name">' + esc(s.name) + '</span></li>';
    }).join('');

    return [
      '<div class="inv skin-' + skin.id + '" data-skin="' + skin.id + '" style="' + vars + '">',
      '  <div class="gate" id="gate">',
      OM.renderScene(c, { state: 'closed' }),
      '  </div>',
      '  <main class="sheet">',
      section('save', 'SAVE THE DATE', c.copy.saveAr || 'احجزوا يومكم',
        ['<div class="save-block">',
         '  <div class="save-names">' + esc((c.names || {}).groom || '') + ' <span class="amp">و</span> ' + esc((c.names || {}).bride || '') + '</div>',
         '  <div class="save-rule" aria-hidden="true"></div>',
         '  <div class="save-date">' + esc(d.fullAr || 'الجمعة ٢١ مايو ٢٠٢٧') + '</div>',
         '</div>'].join('\n'), 'sec--paper sec--first'),
      section('countdown', 'COUNTDOWN', c.copy.countdownAr || 'فاضل كام يوم على الفرح',
        ['<div class="cd" data-cd data-target="' + esc(d.iso || '2027-05-21T19:30:00+02:00') + '">',
         '  <div class="cd-cell"><b data-cd-d>٠</b><i>يوم</i></div>',
         '  <div class="cd-cell"><b data-cd-h>٠</b><i>ساعة</i></div>',
         '  <div class="cd-cell"><b data-cd-m>٠</b><i>دقيقة</i></div>',
         '  <div class="cd-cell"><b data-cd-s>٠</b><i>ثانية</i></div>',
         '</div>'].join('\n'), 'sec--deep'),
      section('place', 'TIME & PLACE', c.copy.placeAr || 'مكان الفرح وميعاده',
        ['<div class="place">',
         '  <div class="place-name">' + esc(v.name || 'قاعة النيل') + '</div>',
         '  <div class="place-addr">' + esc(v.address || 'جاردن سيتي، القاهرة') + '</div>',
         '  <div class="place-time">' + esc(v.timeAr || 'الجمعة ٢١ مايو ٢٠٢٧ · ٧:٣٠ مساءً') + '</div>',
         '  <a class="btn-line" href="' + esc(v.mapUrl || 'https://maps.google.com/?q=Garden+City+Cairo') + '" target="_blank" rel="noopener">افتحوا الخريطة</a>',
         '</div>'].join('\n'), 'sec--paper'),
      section('gallery', 'PHOTO GALLERY', c.copy.galleryAr || 'صور من حكايتنا',
        '<div class="gallery">' + gallery + '</div>', 'sec--paper'),
      section('dress', 'DRESS CODE', c.copy.dressAr || 'ألوان اللبس',
        '<ul class="swatches">' + swatches + '</ul>', 'sec--paper'),
      section('rsvp', 'RSVP', c.copy.rsvpAr || 'قولولنا هتيجوا ولا لأ',
        ['<form class="rsvp" data-rsvp>',
         '  <input class="rsvp-name" type="text" name="name" placeholder="اسمك" autocomplete="name">',
         '  <div class="rsvp-row">',
         '    <button type="button" class="rsvp-btn" data-rsvp-yes>هحضر</button>',
         '    <button type="button" class="rsvp-btn rsvp-btn--no" data-rsvp-no>مش هقدر</button>',
         '  </div>',
         '  <p class="rsvp-note" data-rsvp-note></p>',
         '</form>'].join('\n'), 'sec--deep'),
      '  </main>',
      '  <footer class="foot">',
      '    <div class="foot-mark">OUR MEMORIES</div>',
      '    <div class="foot-ar">' + esc(c.copy.footAr || 'دعوة من القلب') + '</div>',
      '    <button class="foot-reopen" type="button" data-reopen>RE-OPEN ENVELOPE</button>',
      '  </footer>',
      '</div>'
    ].join('\n');
  };

  /* ---------- behaviour ---------- */
  OM.mount = function (rootEl) {
    var inv = rootEl.querySelector('.inv') || rootEl;
    var gate = inv.querySelector('#gate');
    var scene = inv.querySelector('.scene');
    var env = inv.querySelector('[data-env]');
    var sheet = inv.querySelector('.sheet');

    /* lace + hairline geometry: laid along the pocket's two top edges */
    function fit() {
      if (!env) return;
      var w = env.clientWidth, h = env.clientHeight;
      if (!w || !h) return;
      var flapH = h * 0.5;
      var half = w / 2;
      var ang = Math.atan2(flapH, half) * 180 / Math.PI;
      var len = Math.sqrt(half * half + flapH * flapH);
      env.style.setProperty('--pocket-angle', ang.toFixed(2) + 'deg');
      env.style.setProperty('--pocket-len', len.toFixed(1) + 'px');
      env.style.setProperty('--flap-h', flapH.toFixed(1) + 'px');
    }
    fit();
    if (root.ResizeObserver) new ResizeObserver(fit).observe(env);

    /* envelope open */
    function open() {
      if (!gate || gate.classList.contains('is-open')) return;
      gate.classList.add('is-open');
      if (sheet) sheet.classList.add('is-revealed');
      setTimeout(function () {
        if (scene) scene.classList.add('settled');
      }, 1400);
      /* the gate is a full screen: take the guest to the invitation itself */
      if (sheet) setTimeout(function () {
        sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 1200);
    }
    if (gate) {
      gate.addEventListener('click', open);
      gate.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
      });
      gate.setAttribute('tabindex', '0');
      gate.setAttribute('role', 'button');
      gate.setAttribute('aria-label', 'افتح الدعوة');
    }
    var reopen = inv.querySelector('[data-reopen]');
    if (reopen) reopen.addEventListener('click', function () {
      if (sheet) sheet.classList.remove('is-revealed');
      if (gate) gate.classList.remove('is-open');
      if (scene) scene.classList.remove('settled');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    /* countdown */
    var cd = inv.querySelector('[data-cd]');
    if (cd) {
      var target = new Date(cd.getAttribute('data-target')).getTime();
      var tick = function () {
        var ms = Math.max(0, target - Date.now());
        var s = Math.floor(ms / 1000);
        var set = function (sel, v) {
          var el = cd.querySelector(sel);
          if (el) el.textContent = OM.ar(String(v).padStart(2, '0'));
        };
        set('[data-cd-d]', Math.floor(s / 86400));
        set('[data-cd-h]', Math.floor(s % 86400 / 3600));
        set('[data-cd-m]', Math.floor(s % 3600 / 60));
        set('[data-cd-s]', s % 60);
      };
      tick();
      setInterval(tick, 1000);
    }

    /* rsvp (visual only in the library preview) */
    var rsvp = inv.querySelector('[data-rsvp]');
    if (rsvp) {
      var note = rsvp.querySelector('[data-rsvp-note]');
      var pick = function (yes) {
        rsvp.querySelectorAll('.rsvp-btn').forEach(function (b) { b.classList.remove('is-on'); });
        var btn = rsvp.querySelector(yes ? '[data-rsvp-yes]' : '[data-rsvp-no]');
        if (btn) btn.classList.add('is-on');
        var name = (rsvp.querySelector('.rsvp-name') || {}).value || '';
        if (note) note.textContent = yes
          ? ('تم، مستنيينك' + (name ? ' يا ' + name : ''))
          : ('وصلنا، شكرًا إنك قلت' + (name ? ' يا ' + name : ''));
      };
      rsvp.querySelector('[data-rsvp-yes]').addEventListener('click', function () { pick(true); });
      rsvp.querySelector('[data-rsvp-no]').addEventListener('click', function () { pick(false); });
    }

    /* live skin + content swap from the library preview (postMessage) */
    window.addEventListener('message', function (e) {
      var m = e.data || {};
      if (m.OM === 'skin' && OM.SKINS[m.skin]) {
        var sk = OM.SKINS[m.skin];
        Object.keys(sk.tokens).forEach(function (k) {
          inv.style.setProperty(k, sk.tokens[k]);
        });
        inv.setAttribute('data-skin', sk.id);
        inv.className = inv.className.replace(/skin-[\w-]+/, 'skin-' + sk.id);
      }
      if (m.OM === 'content' && m.content) {
        var c = m.content;
        var nm = inv.querySelector('.card-names');
        if (nm) nm.innerHTML = esc(c.groom) + ' <span class="amp">و</span> ' + esc(c.bride);
        var sn = inv.querySelector('.save-names');
        if (sn) sn.innerHTML = esc(c.groom) + ' <span class="amp">و</span> ' + esc(c.bride);
        var ini = inv.querySelector('.seal-initials');
        if (ini) ini.textContent = initialsOf(c);
      }
    });
  };

  /* ---------- demo content ---------- */
  OM.DEMO = {
    names: { groom: 'أحمد', bride: 'سارة' },
    date: {
      iso: '2027-05-21T19:30:00+02:00',
      fullAr: 'الجمعة ٢١ مايو ٢٠٢٧'
    },
    venue: {
      name: 'قاعة النيل',
      address: 'جاردن سيتي، القاهرة',
      timeAr: 'الجمعة ٢١ مايو ٢٠٢٧ · ٧:٣٠ مساءً',
      mapUrl: 'https://maps.google.com/?q=Garden+City+Cairo'
    },
    gallery: [
      { src: OM_BASE + 'assets/img/rings.webp', alt: 'دبل على دانتيل', example: true },
      { src: OM_BASE + 'assets/img/roses-cream.webp', alt: 'ورد كريمي', example: true },
      { src: OM_BASE + 'assets/img/roses-red.webp', alt: 'ورد أحمر', example: true }
    ],
    dress: [
      { name: 'عنابي', hex: '#4B0F1B' },
      { name: 'كريمي', hex: '#F0E3CF' },
      { name: 'ذهبي', hex: '#B08A4B' }
    ],
    copy: {}
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
