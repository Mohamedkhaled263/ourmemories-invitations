/* Instinct e-invitation renderer.
   Reads one couple's JSON and builds the whole page. Holds no copy of its own:
   every string, colour and date comes from the data file. */
(function () {
  'use strict';

  var DEFAULT_DATA = '../../data/ahmed-sara.json';

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(tpl, vars) {
    return String(tpl || '').replace(/\{(\w+)\}/g, function (m, k) {
      return vars[k] != null ? vars[k] : m;
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function dataPath() {
    var q = new URLSearchParams(location.search).get('data');
    if (q) return q;
    if (document.body.dataset.data) return document.body.dataset.data;
    return DEFAULT_DATA;
  }

  /* ---------- sections ---------- */
  function coverSection(d, root) {
    var c = d.copy, monogram = d.couple.monogram || '';
    var sec = el('section', 'inv-sec inv-sec--dark inv-cover');
    sec.id = 'cover';
    sec.appendChild(el('div', 'inv-frame'));
    var inner = el('div', 'inv-cover-inner');
    inner.appendChild(el('div', 'inv-crest', esc(monogram)));
    var copy = el('div', 'inv-cover-copy');
    copy.appendChild(el('span', null, esc(c.greetingAr)));
    copy.appendChild(el('p', null, esc(c.inviteLineAr)));
    inner.appendChild(copy);

    var stage = el('div', 'inv-stage');
    var reveal = el('div', 'inv-reveal');
    reveal.appendChild(el('div', 'inv-shine', '<i></i>'));
    reveal.appendChild(el('div', 'inv-eyebrow', 'WEDDING INVITATION'));
    reveal.appendChild(el('div', 'inv-rc-names', esc(d.couple.groom.en) + ' &amp; ' + esc(d.couple.bride.en)));
    reveal.appendChild(el('div', 'inv-rc-ar', esc(d.couple.groom.ar) + ' &amp; ' + esc(d.couple.bride.ar)));
    reveal.appendChild(el('div', 'inv-orn', '<i></i><b>&#9670;</b><i></i>'));
    reveal.appendChild(el('div', 'inv-rc-date', esc(d.event.dateShort || '')));
    stage.appendChild(reveal);

    var env = el('div', 'inv-envelope');
    env.appendChild(el('div', 'inv-shine', '<i></i>'));
    var svg = '<svg class="inv-folds" viewBox="0 0 286 196" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M0 196 L143 96 M286 196 L143 96" fill="none" stroke="currentColor" stroke-opacity=".3" stroke-width="1"/></svg>';
    env.insertAdjacentHTML('beforeend', svg);
    env.appendChild(el('div', 'inv-flap'));
    stage.appendChild(env);

    stage.appendChild(el('div', 'inv-seal', '<span>' + esc(monogram) + '</span>'));
    stage.appendChild(el('div', 'inv-shadow'));
    stage.appendChild(el('div', 'inv-panel inv-panel--l'));
    stage.appendChild(el('div', 'inv-panel inv-panel--r'));
    inner.appendChild(stage);

    var open = el('button', 'inv-btn inv-btn--solid', esc(c.openCtaAr));
    open.type = 'button';
    open.id = 'inv-open';
    open.addEventListener('click', function () {
      var t = document.getElementById('names');
      if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    inner.appendChild(open);
    inner.appendChild(el('div', 'inv-hint', esc(c.scrollHintAr)));
    sec.appendChild(inner);
    root.appendChild(sec);
  }

  function namesSection(d, root) {
    var sec = el('section', 'inv-sec inv-sec--light');
    sec.id = 'names';
    sec.appendChild(el('div', 'inv-frame'));
    var box = el('div', 'inv-names');
    box.appendChild(el('div', 'inv-pre', esc(d.copy.honorAr)));
    var h1 = el('h1', 'inv-latin');
    h1.innerHTML = esc(d.couple.groom.en) + ' <span class="inv-amp">&amp;</span> ' + esc(d.couple.bride.en);
    box.appendChild(h1);
    box.appendChild(el('div', 'inv-ar', esc(d.couple.groom.ar) + ' &amp; ' + esc(d.couple.bride.ar)));
    box.appendChild(el('div', 'inv-orn', '<i></i><b>&#9670;</b><i></i>'));
    if (d.event.dateEn) box.appendChild(el('div', 'inv-dline', esc(d.event.dateEn)));
    box.appendChild(el('div', 'inv-dar', esc(d.event.dateAr)));
    sec.appendChild(box);
    root.appendChild(sec);
  }

  function detailsSection(d, root) {
    var sec = el('section', 'inv-sec inv-sec--light');
    sec.id = 'details';
    sec.appendChild(el('div', 'inv-frame'));
    sec.appendChild(el('h2', 'inv-h', esc(d.copy.detailsTitleAr)));
    var t = el('div', 'inv-card');
    t.appendChild(el('div', 'inv-k', esc(d.copy.timeLabelAr)));
    t.appendChild(el('div', 'inv-v', esc(d.event.dateAr)));
    if (d.event.timeAr) t.appendChild(el('div', 'inv-s', esc(d.event.timeAr)));
    sec.appendChild(t);
    var v = el('div', 'inv-card');
    v.appendChild(el('div', 'inv-k', esc(d.copy.venueLabelAr)));
    v.appendChild(el('div', 'inv-v', esc(d.venue.nameAr)));
    if (d.venue.addressAr) v.appendChild(el('div', 'inv-s', esc(d.venue.addressAr)));
    if (d.venue.mapUrl) {
      var a = el('a', 'inv-map', '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg> ' + esc(d.copy.mapCtaAr));
      a.href = d.venue.mapUrl; a.target = '_blank'; a.rel = 'noopener';
      v.appendChild(a);
    }
    sec.appendChild(v);
    root.appendChild(sec);
  }

  function countdownSection(d, root) {
    var sec = el('section', 'inv-sec inv-sec--dark');
    sec.id = 'countdown';
    sec.appendChild(el('div', 'inv-frame'));
    sec.appendChild(el('h2', 'inv-h', esc(d.copy.countdownTitleAr)));
    var units = d.copy.countdownUnitsAr || ['days', 'hours', 'minutes', 'seconds'];
    var cd = el('div', 'inv-cd');
    cd.innerHTML = '<div class="inv-cd-cell"><b id="inv-d">00</b><i>' + esc(units[0]) + '</i></div>' +
      '<div class="inv-cd-cell"><b id="inv-h">00</b><i>' + esc(units[1]) + '</i></div>' +
      '<div class="inv-cd-cell"><b id="inv-m">00</b><i>' + esc(units[2]) + '</i></div>' +
      '<div class="inv-cd-cell"><b id="inv-s">00</b><i>' + esc(units[3]) + '</i></div>';
    sec.appendChild(cd);
    sec.appendChild(el('div', 'inv-orn', '<i></i><b>&#9670;</b><i></i>'));
    sec.appendChild(el('div', 'inv-note', esc(d.copy.countdownNoteAr)));
    root.appendChild(sec);

    var target = new Date(d.event.dateISO).getTime();
    function tick() {
      var left = Math.max(0, target - Date.now()), s = Math.floor(left / 1000);
      var dd = document.getElementById('inv-d'), hh = document.getElementById('inv-h'),
          mm = document.getElementById('inv-m'), ss = document.getElementById('inv-s');
      if (!dd) return;
      dd.textContent = pad(Math.floor(s / 86400));
      hh.textContent = pad(Math.floor(s % 86400 / 3600));
      mm.textContent = pad(Math.floor(s % 3600 / 60));
      ss.textContent = pad(s % 60);
    }
    tick(); setInterval(tick, 1000);
  }

  function scheduleSection(d, root) {
    if (!d.schedule || !d.schedule.length) return;
    var sec = el('section', 'inv-sec inv-sec--light');
    sec.id = 'schedule';
    sec.appendChild(el('div', 'inv-frame'));
    sec.appendChild(el('h2', 'inv-h', esc(d.copy.scheduleTitleAr)));
    var tl = el('div', 'inv-tl');
    d.schedule.forEach(function (s) {
      var item = el('div', 'inv-tl-item');
      item.appendChild(el('div', 'inv-tl-time', esc(s.time)));
      item.appendChild(el('div', 'inv-tl-title', esc(s.titleAr)));
      if (s.noteAr) item.appendChild(el('div', 'inv-tl-note', esc(s.noteAr)));
      tl.appendChild(item);
    });
    sec.appendChild(tl);
    root.appendChild(sec);
  }

  function rsvpSection(d, root) {
    var c = d.copy, sec = el('section', 'inv-sec inv-sec--dark');
    sec.id = 'rsvp';
    sec.appendChild(el('div', 'inv-frame'));
    sec.appendChild(el('h2', 'inv-h', esc(c.rsvpTitleAr)));

    if (d.photos && d.photos.length) {
      var ph = el('div', 'inv-photos');
      d.photos.slice(0, 2).forEach(function (p) {
        var img = new Image(); img.src = p.src; img.alt = p.alt || '';
        ph.appendChild(img);
      });
      sec.appendChild(ph);
    }

    var form = el('form', 'inv-form');
    form.id = 'inv-form';
    form.innerHTML =
      '<div class="inv-field"><label for="inv-name">' + esc(c.nameLabelAr) + '</label>' +
      '<input id="inv-name" type="text" placeholder="' + esc(c.namePlaceholderAr) + '"></div>' +
      '<div class="inv-field"><label>' + esc(c.attendQAr) + '</label>' +
      '<div class="inv-seg"><button type="button" id="inv-yes" aria-pressed="true">' + esc(c.yesAr) + '</button>' +
      '<button type="button" id="inv-no" aria-pressed="false">' + esc(c.noAr) + '</button></div></div>' +
      '<div class="inv-field" id="inv-guests-field"><label>' + esc(c.guestsLabelAr) + '</label>' +
      '<div class="inv-stepper"><button type="button" id="inv-minus">&minus;</button>' +
      '<span id="inv-count">2</span><button type="button" id="inv-plus">+</button></div></div>' +
      '<div class="inv-field"><label for="inv-msg">' + esc(c.messageLabelAr) + '</label>' +
      '<input id="inv-msg" type="text" placeholder="' + esc(c.messagePlaceholderAr) + '"></div>' +
      '<button class="inv-btn inv-btn--solid" type="button" id="inv-send">' + esc(c.submitAr) + '</button>';
    sec.appendChild(form);

    var thanks = el('div', 'inv-thanks');
    thanks.id = 'inv-thanks';
    thanks.innerHTML = '<div class="inv-tt">' + esc(c.thanksTitleAr) + '</div>' +
      '<div class="inv-ts" id="inv-thanks-text"></div>';
    sec.appendChild(thanks);
    sec.appendChild(el('div', 'inv-foot', esc(c.brandAr)));
    root.appendChild(sec);

    var attending = true, guests = 2, max = (d.rsvp && d.rsvp.maxGuests) || 6;
    function setAttend(v) {
      attending = v;
      document.getElementById('inv-yes').setAttribute('aria-pressed', v ? 'true' : 'false');
      document.getElementById('inv-no').setAttribute('aria-pressed', v ? 'false' : 'true');
      document.getElementById('inv-guests-field').style.display = v ? 'block' : 'none';
    }
    document.getElementById('inv-yes').addEventListener('click', function () { setAttend(true); });
    document.getElementById('inv-no').addEventListener('click', function () { setAttend(false); });
    document.getElementById('inv-minus').addEventListener('click', function () {
      guests = Math.max(1, guests - 1);
      document.getElementById('inv-count').textContent = guests;
    });
    document.getElementById('inv-plus').addEventListener('click', function () {
      guests = Math.min(max, guests + 1);
      document.getElementById('inv-count').textContent = guests;
    });

    document.getElementById('inv-send').addEventListener('click', function () {
      var name = (document.getElementById('inv-name').value || '').trim();
      if (!name) { document.getElementById('inv-name').focus(); return; }
      var msg = (document.getElementById('inv-msg').value || '').trim();
      var entry = { name: name, attending: attending, guests: attending ? guests : 0, message: msg, at: new Date().toISOString() };
      try {
        var key = 'invite-rsvp:' + (d.couple.groom.en + '-' + d.couple.bride.en).toLowerCase();
        var all = JSON.parse(localStorage.getItem(key) || '[]');
        all.push(entry);
        localStorage.setItem(key, JSON.stringify(all));
      } catch (e) { /* storage blocked: the confirmation still shows */ }

      var n = attending ? guests.toLocaleString('ar-EG') : '';
      var body = attending ? fmt(c.thanksYesAr, { name: name, n: n }) : fmt(c.thanksNoAr, { name: name });
      document.getElementById('inv-thanks-text').innerHTML = esc(body) + '<br>' + esc(c.thanksSubAr || '');
      form.style.display = 'none';
      thanks.style.display = 'block';

      var wa = (d.rsvp && d.rsvp.whatsapp || '').replace(/\D/g, '');
      if (wa) {
        var text = encodeURIComponent(name + ' — ' + (attending ? (c.yesAr + ' (' + guests + ')') : c.noAr) + (msg ? ' — ' + msg : ''));
        window.open('https://wa.me/' + wa + '?text=' + text, '_blank');
      }
    });
  }

  /* ---------- music: a generated instrumental, no audio file ---------- */
  function mountMusic(d, root) {
    var mode = (d.music && d.music.mode) || 'generated';
    if (mode === 'silent') return;
    var btn = el('button', 'inv-music', '<span class="inv-dot"></span><span id="inv-music-label">' + esc((d.music && d.music.labelAr) || 'music') + '</span>');
    btn.type = 'button'; btn.setAttribute('aria-pressed', 'false');
    document.body.appendChild(btn);
    var ctx = null, timer = null, on = false, audio = null;
    btn.addEventListener('click', function () {
      var label = document.getElementById('inv-music-label');
      if (!on) {
        if (mode === 'file' && d.music.src) {
          audio = audio || new Audio(d.music.src);
          audio.loop = true; audio.volume = .6; audio.play().catch(function () { });
        } else {
          try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); }
          catch (e) { label.textContent = '—'; return; }
          phrase();
          timer = setInterval(phrase, 6400);
        }
        on = true; btn.setAttribute('aria-pressed', 'true'); label.textContent = 'إيقاف';
      } else {
        if (audio) audio.pause();
        if (timer) { clearInterval(timer); timer = null; }
        on = false; btn.setAttribute('aria-pressed', 'false');
        label.textContent = (d.music && d.music.labelAr) || 'music';
      }
    });
    function phrase() {
      if (!ctx) return;
      var t0 = ctx.currentTime + .05;
      [440, 523.25, 659.25, 880, 659.25, 523.25, 493.88, 440].forEach(function (f, i) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        var st = t0 + i * .8;
        g.gain.setValueAtTime(0, st);
        g.gain.linearRampToValueAtTime(.055, st + .12);
        g.gain.exponentialRampToValueAtTime(.0008, st + 2.4);
        o.connect(g).connect(ctx.destination); o.start(st); o.stop(st + 2.5);
      });
      [110, 164.81].forEach(function (f) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(.035, t0 + 1.2);
        g.gain.linearRampToValueAtTime(0, t0 + 6.2);
        o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + 6.3);
      });
    }
  }

  /* ---------- theme tokens from data ---------- */
  function applyTheme(d) {
    var t = d.theme || {}, c = t.colors || {}, map = {
      bg: '--inv-bg', bg2: '--inv-bg-2', surface: '--inv-surface', surface2: '--inv-surface-2',
      ink: '--inv-ink', inkSoft: '--inv-ink-soft', accent: '--inv-accent', accent2: '--inv-accent-2'
    };
    Object.keys(map).forEach(function (k) {
      if (c[k]) document.documentElement.style.setProperty(map[k], c[k]);
    });
  }

  /* ---------- frame capture hook (used to render previews) ---------- */
  var orig = null;
  function collect() {
    var out = [];
    document.querySelectorAll('.inv *').forEach(function (n) {
      var cs = getComputedStyle(n);
      if (cs.animationName && cs.animationName !== 'none') out.push({ n: n, d: cs.animationDelay });
    });
    return out;
  }
  window.__seek = function (t) {
    if (!orig) orig = collect();
    orig.forEach(function (it) {
      it.n.style.animationDelay = it.d.split(',').map(function (x) {
        return ((parseFloat(x) || 0) - t).toFixed(3) + 's';
      }).join(',');
      it.n.style.animationPlayState = 'paused';
    });
  };
  window.__reset = function () { orig = collect(); };

  /* ---------- boot ---------- */
  function boot(d) {
    var root = document.getElementById('invite') || document.body;
    root.classList.add('inv');
    root.innerHTML = '';
    applyTheme(d);
    coverSection(d, root);
    namesSection(d, root);
    detailsSection(d, root);
    countdownSection(d, root);
    scheduleSection(d, root);
    rsvpSection(d, root);
    mountMusic(d, root);
    document.title = d.couple.groom.ar + ' & ' + d.couple.bride.ar;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { orig = collect(); });
  }

  function fail(e) {
    document.body.innerHTML = '<pre style="padding:24px;color:#fff;font:14px monospace">' +
      'Could not load the invitation data.\n' + esc(String(e && e.message || e)) +
      '\n\nPass ?data=path/to/couple.json, and open the folder through a web server\n' +
      '(python3 -m http.server) or the sibling .js copy of the data.</pre>';
  }
  function loadJs(path) {
    return new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = path.replace(/\.json(\?.*)?$/, '.js');
      sc.onload = function () { resolve(window.INVITE_DATA); };
      sc.onerror = function () { reject(new Error('no data file at ' + sc.src)); };
      document.head.appendChild(sc);
    });
  }
  fetch(dataPath()).then(function (r) {
    if (!r.ok) throw new Error('data ' + r.status);
    return r.json();
  }).then(boot).catch(function (e) {
    // file:// or a blocked fetch: the same data ships as a .js copy next to the JSON
    loadJs(dataPath()).then(function (d) { if (d) boot(d); else fail(e); }).catch(function () { fail(e); });
  });
})();
