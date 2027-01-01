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

  /* section headings carry the English term over the Arabic, the way the cover
     already carries WEDDING INVITATION over the names */
  var HEAD_EN = {
    details: 'Time & Place', countdown: 'Countdown', schedule: 'The Day',
    photos: 'Album', story: 'Our Story', guestinfo: 'Guest Info',
    rsvp: 'RSVP', verse: 'Verse'
  };
  function heading(sec, ar, en) {
    var h = el('h2', 'inv-h');
    if (en) h.appendChild(el('span', 'inv-h-en', esc(en)));
    h.appendChild(el('span', 'inv-h-ar', esc(ar)));
    sec.appendChild(h);
    return h;
  }

  function dataPath() {
    var q = new URLSearchParams(location.search).get('data');
    if (q) return q;
    if (document.body.dataset.data) return document.body.dataset.data;
    return DEFAULT_DATA;
  }

  /* ---------- names: a couple, or one person / one place ---------- */
  function pair(d, lang) {
    var g = (d.couple.groom && d.couple.groom[lang]) || '';
    var b = (d.couple.bride && d.couple.bride[lang]) || '';
    return b ? { a: g, b: b, two: true } : { a: g, b: '', two: false };
  }
  function namesHtml(d, lang) {
    var n = pair(d, lang);
    if (!n.two) return esc(n.a);
    return esc(n.a) + (lang === 'en' ? ' <span class="inv-amp">&amp;</span> ' : ' &amp; ') + esc(n.b);
  }

  /* background photographs live next to this script, so the editor page and the
     template page resolve them the same way */
  var ASSET_BASE = (function () {
    var sc = document.currentScript && document.currentScript.src;
    if (!sc) return '../../assets/';
    return sc.replace(/invite\.js(\?.*)?$/, '');
  })();
  var SITE_BASE = ASSET_BASE.replace(/assets\/$/, '');
  function photoSrc(src) {
    if (!src) return '';
    if (/^(https?:|data:|\/\/)/.test(src)) return src;
    if (src.indexOf('photos/') === 0) return SITE_BASE + src;
    return src;
  }

  /* ---------- sections ---------- */
  function coverSection(d, root) {
    var c = d.copy, monogram = d.couple.monogram || '';
    var sec = el('section', 'inv-sec inv-sec--dark inv-cover');
    sec.id = 'cover';
    sec.appendChild(el('div', 'inv-frame'));
    var inner = el('div', 'inv-cover-inner');
    var copy = el('div', 'inv-cover-copy');
    copy.appendChild(el('span', 'inv-cover-greet', esc(c.greetingAr)));
    copy.appendChild(el('div', 'inv-cover-names', namesHtml(d, 'ar')));
    if (d.event && d.event.dateAr) copy.appendChild(el('div', 'inv-cover-date', esc(d.event.dateAr)));
    inner.appendChild(copy);

    var stage = el('div', 'inv-stage');
    var reveal = el('div', 'inv-reveal');
    reveal.appendChild(el('div', 'inv-shine', '<i></i>'));
    reveal.appendChild(el('div', 'inv-eyebrow', esc((d.event && d.event.invitationTypeEn) || 'WEDDING INVITATION')));
    reveal.appendChild(el('div', 'inv-rc-ar inv-rc-ar--lead', namesHtml(d, 'ar')));
    reveal.appendChild(el('div', 'inv-rc-names', namesHtml(d, 'en')));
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
    h1.innerHTML = namesHtml(d, 'en');
    box.appendChild(h1);
    box.appendChild(el('div', 'inv-ar', namesHtml(d, 'ar')));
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
    heading(sec, d.copy.detailsTitleAr, d.copy.detailsTitleEn || HEAD_EN.details);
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


  function fullMode() { return document.body.dataset.sections === 'full'; }

  function photosSection(d, root) {
    if (!d.photos || !d.photos.length) return;
    /* only the photos the client left in the album; the rest are placed inline */
    var album = d.photos.filter(function (p) { return p && (!p.where || p.where === 'album'); });
    if (!album.length) return;
    var sec = el('section', 'inv-sec inv-sec--light inv-photos-sec');
    sec.id = 'photos';
    sec.appendChild(el('div', 'inv-frame'));
    heading(sec, (d.copy && d.copy.photosTitleAr) || 'ألبوم الصور', d.copy.photosTitleEn || HEAD_EN.photos);
    var grid = el('div', 'inv-gallery');
    album.forEach(function (p, i) {
      var b = el('button', 'inv-shot');
      b.type = 'button';
      b.setAttribute('aria-label', p.alt || 'photo ' + (i + 1));
      var img = new Image(); img.src = photoSrc(p.src); img.alt = p.alt || ''; img.loading = 'lazy';
      var wrap = el('div', 'inv-shot__m');
      var f = p.focus || [50, 1.7];
      b.style.setProperty('--ox', f[0] + '%');
      b.style.setProperty('--z', f[1]);
      wrap.appendChild(img); b.appendChild(wrap);
      b.addEventListener('click', function () { openLightbox(photoSrc(p.src), p.alt || ''); });
      grid.appendChild(b);
    });
    sec.appendChild(grid);
    root.appendChild(sec);
  }

  /* ---------- photos the client placed inside the page ----------
     A photo can sit after any section, not only in the album. The album keeps
     the ones left on 'album'; every other photo is dropped in as a full-bleed
     band directly after the section it was pointed at. */
  function inlinePhotoBands(d, root) {
    var placed = (d.photos || []).filter(function (p) { return p && p.where === 'inline'; });
    placed.forEach(function (p) {
      var fig = el('figure', 'inv-band');
      var img = new Image();
      img.src = photoSrc(p.src); img.alt = p.alt || ''; img.loading = 'lazy';
      var f = p.focus || [50, 1.45];
      img.style.objectPosition = (f[0] || 50) + '% ' + (f[1] > 1 ? Math.round(50 - (f[1] - 1) * 40) : 42) + '%';
      fig.appendChild(img);
      if (p.caption) fig.appendChild(el('figcaption', null, esc(p.caption)));
      var anchor = p.after ? root.querySelector('#' + p.after) : null;
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(fig, anchor.nextSibling);
      else root.appendChild(fig);
    });
  }

  function openLightbox(src, alt) {
    var box = el('div', 'inv-lightbox');
    box.setAttribute('role', 'dialog');
    var img = new Image(); img.src = src; img.alt = alt;
    box.appendChild(img);
    function close() { box.remove(); document.documentElement.classList.remove('inv-locked'); }
    box.addEventListener('click', close);
    document.addEventListener('keydown', function esc(ev) { if (ev.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    document.body.appendChild(box);
    document.documentElement.classList.add('inv-locked');
  }

  function storySection(d, root) {
    if (!d.story) return;
    var s = d.story, sec = el('section', 'inv-sec inv-sec--dark inv-story');
    sec.id = 'story';
    sec.appendChild(el('div', 'inv-frame'));
    heading(sec, s.titleAr, s.titleEn || HEAD_EN.story);
    if (s.introAr) sec.appendChild(el('p', 'inv-story-intro', esc(s.introAr)));
    var list = el('div', 'inv-miles');
    (s.milestones || []).forEach(function (m) {
      var row = el('div', 'inv-mile');
      row.appendChild(el('div', 'inv-mile-date', esc(m.date)));
      var body = el('div', 'inv-mile-body');
      body.appendChild(el('div', 'inv-mile-title', esc(m.titleAr)));
      body.appendChild(el('div', 'inv-mile-text', esc(m.textAr)));
      row.appendChild(body);
      list.appendChild(row);
    });
    sec.appendChild(list);
    root.appendChild(sec);
  }

  function verseSection(d, root) {
    if (!d.verse || !d.verse.textAr) return;
    var sec = el('section', 'inv-sec inv-sec--dark inv-verse');
    sec.id = 'verse';
    sec.appendChild(el('div', 'inv-frame'));
    sec.appendChild(el('div', 'inv-verse-text', esc(d.verse.textAr)));
    if (d.verse.sourceAr) sec.appendChild(el('div', 'inv-verse-src', esc(d.verse.sourceAr)));
    root.appendChild(sec);
  }

  function guestInfoSection(d, root) {
    if (!d.guestInfo) return;
    var g = d.guestInfo, sec = el('section', 'inv-sec inv-sec--light inv-info');
    sec.id = 'guestinfo';
    sec.appendChild(el('div', 'inv-frame'));
    heading(sec, g.titleAr, g.titleEn || HEAD_EN.guestinfo);
    var wrap = el('div', 'inv-info-list');
    var icons = {
      dress: '<path d="M12 3l3 4-3 3 3 4-3 7-3-7 3-4-3-3z"/>',
      parking: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M10 16V8h3a2.5 2.5 0 0 1 0 5h-3"/>',
      gift: '<rect x="3" y="9" width="18" height="11" rx="1"/><path d="M3 13h18M12 9v11M8 9a2.5 2.5 0 1 1 0-5c1.8 0 4 5 4 5M16 9a2.5 2.5 0 1 0 0-5c-1.8 0-4 5-4 5"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      camera: '<path d="M3 8h4l2-2h6l2 2h4v11H3z"/><circle cx="12" cy="13" r="3.4"/>',
      cake: '<path d="M4 20h16M4 20v-7h16v7"/><path d="M12 13V9M12 6.5a1.2 1.2 0 1 0 0-.1"/>',
      ring: '<circle cx="12" cy="14" r="6"/><path d="M9 7l3-3 3 3-3 3z"/>',
      people: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14c3 .3 5 2.8 5 6"/>'
    };
    (g.items || []).forEach(function (it) {
      var row = el('div', 'inv-info-row');
      row.innerHTML = '<span class="inv-info-ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">' + (icons[it.icon] || icons.gift) + '</svg></span>' +
        '<span class="inv-info-body"><b>' + esc(it.titleAr) + '</b><em>' + esc(it.textAr) + '</em></span>';
      wrap.appendChild(row);
    });
    sec.appendChild(wrap);
    root.appendChild(sec);
  }

  function downloadIcs(d) {
    var dt = d.event.dateISO.replace(/[-:]/g, '').replace(/\.\d+/, '');
    var uid = 'invite-' + Math.random().toString(36).slice(2) + '@invitation';
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Invitation//AR//EN', 'BEGIN:VEVENT',
      'UID:' + uid, 'DTSTAMP:' + dt, 'DTSTART:' + dt,
      'SUMMARY:' + (pair(d, 'ar').two ? d.couple.groom.ar + ' و' + d.couple.bride.ar : d.couple.groom.ar),
      'LOCATION:' + (d.venue.nameAr + ' — ' + (d.venue.addressAr || '')).replace(/[,;]/g, ' '),
      'DESCRIPTION:' + (d.copy.inviteLineAr || ''), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = document.createElement('a');
    a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
    a.download = 'invitation.ics';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  function scrollReveal(root) {
    var targets = root.querySelectorAll('.inv-sec, .inv-reveal-on');
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    targets.forEach(function (t) { io.observe(t); });
  }

  function countdownSection(d, root) {
    var sec = el('section', 'inv-sec inv-sec--dark');
    sec.id = 'countdown';
    sec.appendChild(el('div', 'inv-frame'));
    heading(sec, d.copy.countdownTitleAr, d.copy.countdownTitleEn || HEAD_EN.countdown);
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
    heading(sec, d.copy.scheduleTitleAr, d.copy.scheduleTitleEn || HEAD_EN.schedule);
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
    heading(sec, c.rsvpTitleAr, c.rsvpTitleEn || HEAD_EN.rsvp);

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
    var ce = d.couple && String(d.couple.contactEmail || '').trim();
    if (ce) {
      var ceEl = el('div', 'inv-foot-contact');
      var ceA = document.createElement('a'); ceA.href = 'mailto:' + ce; ceA.textContent = ce; ceA.dir = 'ltr';
      ceEl.appendChild(ceA); sec.appendChild(ceEl);
    }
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
  var MOODS = {
    grand:  { notes: [440, 523.25, 659.25, 880, 659.25, 523.25, 493.88, 440], bass: [110, 164.81], beat: .8, gap: 6400, type: 'triangle' },
    soft:   { notes: [392, 466.16, 587.33, 698.46, 587.33, 466.16, 440, 392], bass: [98, 146.83], beat: .95, gap: 7600, type: 'sine' },
    bright: { notes: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 523.25], bass: [130.81, 196], beat: .55, gap: 4400, type: 'triangle' },
    quiet:  { notes: [261.63, 329.63, 392, 440, 392, 329.63, 293.66, 261.63], bass: [65.41, 98], beat: 1.15, gap: 9200, type: 'sine' }
  };

  function mountMusic(d, root) {
    var mode = (d.music && d.music.mode) || 'generated';
    var mood = MOODS[(d.music && d.music.mood) || 'grand'] || MOODS.grand;
    /* the couple's own choice: a track from our library, a link to their song.
       The path is relative to a template page, /kit/templates/<name>/. */
    var src = '';
    if (mode === 'library' && d.music.track) src = '../../../assets/om/audio/' + d.music.track + '.mp3';
    else if (mode === 'link' && d.music.url) src = String(d.music.url);
    else if (mode === 'file' && d.music.src) src = String(d.music.src);
    if (mode === 'off' || mode === 'silent') return;
    var btn = el('button', 'inv-music', '<span class="inv-dot"></span><span id="inv-music-label">' + esc((d.music && d.music.labelAr) || 'music') + '</span>');
    btn.type = 'button'; btn.setAttribute('aria-pressed', 'false');
    /* one pill only: the editor repaints on every edit, and each repaint used to
       leave its pill behind - dozens of stacked fixed layers over the page */
    Array.prototype.forEach.call(document.querySelectorAll('.inv-music'), function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    document.body.appendChild(btn);
    var ctx = null, timer = null, on = false, audio = null;
    function startMusic() {
      var label = document.getElementById('inv-music-label');
      if (on) return;
      if (src) {
        audio = audio || new Audio(src);
        audio.loop = true; audio.volume = .6; audio.play().catch(function () { });
      } else {
        try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); }
        catch (e) { if (label) label.textContent = '—'; return; }
        phrase();
        timer = setInterval(phrase, mood.gap);
      }
      on = true; btn.setAttribute('aria-pressed', 'true');
      if (label) label.textContent = 'إيقاف';
    }
    function stopMusic() {
      var label = document.getElementById('inv-music-label');
      if (audio) audio.pause();
      if (timer) { clearInterval(timer); timer = null; }
      on = false; btn.setAttribute('aria-pressed', 'false');
      if (label) label.textContent = (d.music && d.music.labelAr) || 'music';
    }
    btn.addEventListener('click', function () { if (on) stopMusic(); else startMusic(); });
    /* the guest's tap that opens the invitation is the interaction that lets the
       music start: the open button, or anywhere on the envelope cover */
    if (!document.body.classList.contains('ed')) {
      var opener = document.getElementById('inv-open');
      if (opener) opener.addEventListener('click', startMusic);
      var cover = document.getElementById('cover');
      if (cover) cover.addEventListener('pointerdown', function () { setTimeout(startMusic, 0); }, { once: true });
    }
    function phrase() {
      if (!ctx) return;
      var t0 = ctx.currentTime + .05;
      mood.notes.forEach(function (f, i) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = mood.type; o.frequency.value = f;
        var st = t0 + i * mood.beat;
        g.gain.setValueAtTime(0, st);
        g.gain.linearRampToValueAtTime(.055, st + .12);
        g.gain.exponentialRampToValueAtTime(.0008, st + 2.4);
        o.connect(g).connect(ctx.destination); o.start(st); o.stop(st + 2.5);
      });
      mood.bass.forEach(function (f) {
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
  var PALETTE_PROPS = ['--lattice', '--crest', '--div-a', '--div-b', '--div-c', '--corner-floral',
    '--corner-geo', '--corner-leaf', '--corner-star', '--frame-oct', '--frame-arch', '--inv-gold-grad'];

  function toRgb(hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function toHex(rgb) {
    return '#' + rgb.map(function (v) {
      var s = Math.max(0, Math.min(255, Math.round(v))).toString(16);
      return s.length < 2 ? '0' + s : s;
    }).join('').toUpperCase();
  }
  function shade(hex, p) {           // p<0 darken toward black, p>0 lighten toward white
    var c = toRgb(hex), t = p < 0 ? 0 : 255, k = Math.abs(p);
    return toHex(c.map(function (v) { return v + (t - v) * k; }));
  }
  function goldGrad(a, a2) {
    return 'linear-gradient(96deg,' + shade(a, -.45) + ' 0%,' + a + ' 18%,' + shade(a2, .25) +
      ' 34%,' + a + ' 52%,' + shade(a, -.3) + ' 68%,' + a2 + ' 86%,' + shade(a, -.2) + ' 100%)';
  }
  function rgba(hex, alpha) {
    var c = toRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alpha + ')';
  }

  function applyTheme(d) {
    var t = d.theme || {}, c = t.colors || {}, map = {
      bg: '--inv-bg', bg2: '--inv-bg-2', surface: '--inv-surface', surface2: '--inv-surface-2',
      ink: '--inv-ink', inkSoft: '--inv-ink-soft', accent: '--inv-accent', accent2: '--inv-accent-2'
    };
    if (!c || !c.accent) {
      Object.keys(map).forEach(function (k) { if (c[k]) document.documentElement.style.setProperty(map[k], c[k]); });
      return;
    }
    var root = document.documentElement, cs = getComputedStyle(root);
    var oldA = (cs.getPropertyValue('--inv-accent') || '').trim().toUpperCase();
    var oldA2 = (cs.getPropertyValue('--inv-accent-2') || '').trim().toUpperCase();
    var captured = {};
    PALETTE_PROPS.forEach(function (n) { captured[n] = (cs.getPropertyValue(n) || '').trim(); });

    Object.keys(map).forEach(function (k) { if (c[k]) root.style.setProperty(map[k], c[k]); });
    var A = String(c.accent).toUpperCase(), A2 = String(c.accent2 || c.accent).toUpperCase();
    root.style.setProperty('--inv-line', c.line || rgba(A, .55));
    root.style.setProperty('--inv-line-soft', c.lineSoft || rgba(A, .2));
    if (!oldA || oldA === A) return;          // the theme's own palette: nothing to rebind

    root.classList.add('inv-palette');
    Object.keys(captured).forEach(function (n) {
      var v = captured[n];
      if (!v) return;
      var out = v.replace(/#([0-9A-Fa-f]{6})/g, function (m, h) {
        var H = '#' + h.toUpperCase();
        return H === oldA ? A : (H === oldA2 ? A2 : m);
      }).replace(/%23([0-9A-Fa-f]{6})/gi, function (m, h) {
        var H = '#' + h.toUpperCase();
        return H === oldA ? '%23' + A.slice(1) : (H === oldA2 ? '%23' + A2.slice(1) : m);
      });
      root.style.setProperty(n, out);
    });
    root.style.setProperty('--inv-gold-grad', goldGrad(A, A2));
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

  /* ---------- gifts: drawn only when the couple left an InstaPay handle ---------- */
  function giftsSection(d, root) {
    var g = d.gifts || {};
    var handle = String(g.instapay || '').trim();
    if (!handle) return;                    /* nothing filled: no section at all */
    var c = d.copy || {};
    var sec = el('section', 'inv-sec');
    sec.id = 'gifts';
    sec.appendChild(el('div', 'inv-frame'));
    heading(sec, c.giftsTitleAr || 'هدية', c.giftsTitleEn || 'Gift');
    var line = el('p', 'inv-k', esc(c.giftsLineAr || 'وجودكم هو الهدية.'));
    line.style.cssText = 'text-align:center;line-height:1.9;margin:0 auto 18px;max-width:300px';
    sec.appendChild(line);

    var btn = el('button', 'inv-btn inv-btn--solid', esc(c.giftOpenAr || 'افتح الهدية'));
    btn.type = 'button'; btn.id = 'inv-gift-open';
    btn.style.cssText = 'display:block;margin:0 auto';
    var panel = el('div', 'inv-field');
    panel.id = 'inv-gift-panel';
    panel.hidden = true;
    panel.style.cssText = 'margin:16px auto 0;max-width:300px;text-align:center';
    panel.innerHTML = '<div style="font-size:15px;line-height:1.8;margin:0 0 10px">' + esc(c.giftCuteAr || 'ولو حبيتوا تفرحونا زيادة') + '</div>' +
      '<div class="inv-k" style="margin:0 0 6px">InstaPay · إنستاباي</div>' +
      '<div id="inv-gift-handle" dir="ltr" style="font-size:17px;line-height:1.7;word-break:break-all;margin:0 0 12px">' + esc(handle) + '</div>' +
      '<button type="button" class="inv-btn" id="inv-gift-copy">' + esc(c.giftCopyAr || 'انسخ العنوان') + '</button>';
    sec.appendChild(btn);
    sec.appendChild(panel);
    root.appendChild(sec);

    var openAr = c.giftOpenAr || 'افتح الهدية', closeAr = c.giftCloseAr || 'اقفل الهدية';
    btn.addEventListener('click', function () {
      panel.hidden = !panel.hidden;
      btn.textContent = panel.hidden ? openAr : closeAr;
    });
    var cp = panel.querySelector('#inv-gift-copy');
    cp.addEventListener('click', function () {
      var done = function () { cp.textContent = 'اتنسخ'; setTimeout(function () { cp.textContent = c.giftCopyAr || 'انسخ العنوان'; }, 1800); };
      if (navigator.clipboard) navigator.clipboard.writeText(handle).then(done, done); else done();
    });
  }

  /* ---------- the sections, by name, so the document can order them ---------- */
  var SECTIONS = {
    cover: coverSection, names: namesSection, details: detailsSection,
    countdown: countdownSection, schedule: scheduleSection, photos: photosSection,
    story: storySection, verse: verseSection, guestinfo: guestInfoSection, rsvp: rsvpSection,
    gifts: giftsSection
  };
  function defaultLayout() {
    return fullMode()
      ? ['cover', 'names', 'details', 'countdown', 'schedule', 'photos', 'story', 'guestinfo', 'rsvp']
      : ['cover', 'names', 'details', 'countdown', 'schedule', 'rsvp'];
  }

  function addBackgrounds(d, root) {
    var bgs = (d && d.backgrounds) || {};
    Array.prototype.forEach.call(root.querySelectorAll('.inv-sec'), function (sec) {
      var f = bgs[sec.id];
      if (f === 'none') sec.style.setProperty('--bg', 'none');
      else if (f) {
        sec.style.setProperty('--bg', 'url("' + ASSET_BASE + 'bg/' + f + '")');
        sec.classList.add('has-photo');
      }
      sec.insertBefore(el('div', 'inv-bg'), sec.firstChild);
    });
  }

  /* a photo as the background of a section, from the editor's sectionBg */
  var BG_IDS = { names: 'names', invite: null, det: 'details', day: 'schedule', info: 'guestinfo',
    story: 'story', gal: 'photos', cal: 'countdown', rsvp: 'rsvp' };
  function applySectionBg(d, root) {
    var sbs = (d && d.sectionBg) || {};
    Object.keys(BG_IDS).forEach(function (k) {
      var id = BG_IDS[k]; if (!id) return;
      var sec = root.querySelector('#' + id); if (!sec) return;
      var b = sbs[k]; if (!b || !b.src) return;
      var box = el('div', 'inv-sec-bg');
      var im = new Image(); im.src = photoSrc(b.src); im.alt = ''; im.loading = 'lazy';
      box.appendChild(im);
      var under = sec.querySelector(':scope > .inv-bg');
      if (under && under.nextSibling) sec.insertBefore(box, under.nextSibling);
      else if (under) sec.appendChild(box);
      else sec.insertBefore(box, sec.firstChild);
      sec.classList.add('has-sec-bg');
    });
  }

  /* ---------- boot ---------- */
  /* ---------- the page walks down by itself, slowly ---------- */
  /* The same drift as the guest page: it keeps moving whether or not the guest
     scrolls, so each section's own animation plays. A wheel, a touch, a key or a
     form field pauses it and it picks up after a few seconds of quiet; it stops at
     the end of the page. It never runs inside a frame, so the editor's phone
     preview stays still, and never inside the editor itself. */
  function autoWalk(d, root) {
    if (!window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.self !== window.top) return;
    if (document.body.classList.contains('ed')) return;
    var SPEED = 11, RESUME = 4500;
    var on = false, raf = 0, last = 0, holdUntil = 0, pos = 0;
    /* the kit pages scroll inside #invite, the guest page scrolls the document */
    var box = document.getElementById('invite');
    if (!(box && box.scrollHeight > box.clientHeight + 10 && /auto|scroll/.test(getComputedStyle(box).overflowY))) {
      box = document.scrollingElement || document.documentElement;
    }
    function top() { return box.scrollTop || 0; }
    function room() { return box.scrollHeight - box.clientHeight; }
    function move(y) { box.scrollTop = y; }
    function stop() { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    function hold(ms) { holdUntil = performance.now() + ms; last = 0; }
    function tick(ts) {
      if (!on) return;
      if (!last) last = ts;
      var dt = Math.min(0.25, Math.max(0, (ts - last) / 1000));
      last = ts;
      var y = top();
      var max = room();
      var ae = document.activeElement;
      var typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
      if (max < 40) { stop(); return; }
      if (typing || document.hidden || ts < holdUntil) {
        pos = y;                              /* paused: adopt the guest's own place */
      } else {
        /* the guest's own scroll moves the page away from where we left it; the
           browser's rounding does not, so the fraction survives and the rate holds
           on 60Hz and on 120Hz */
        if (Math.abs(y - pos) > 2) pos = y;
        if (pos >= max - 1) { stop(); return; }
        pos = Math.min(max, pos + SPEED * dt);
        move(pos);
      }
      raf = requestAnimationFrame(tick);
    }
    function start() {
      if (on) return;
      on = true; last = 0; pos = top();
      raf = requestAnimationFrame(tick);
    }
    window.addEventListener('wheel', function () { hold(RESUME); }, { passive: true });
    window.addEventListener('touchstart', function () { hold(RESUME); }, { passive: true });
    window.addEventListener('touchmove', function () { hold(RESUME); }, { passive: true });
    window.addEventListener('pointerdown', function () { hold(RESUME); }, { passive: true });
    window.addEventListener('keydown', function (e) {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].indexOf(e.key) < 0) return;
      hold(e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home' ? RESUME * 2 : RESUME);
    });
    document.addEventListener('focusin', function (e) {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) hold(60000);
    });
    document.addEventListener('input', function () { hold(60000); });
    document.addEventListener('visibilitychange', function () { last = 0; });
    /* the open button scrolls to the names smoothly: let that land first */
    var opener = document.getElementById('inv-open');
    if (opener) opener.addEventListener('click', function () { setTimeout(start, 1600); });
    else setTimeout(start, 2500);
    return { stop: stop };
  }

  function boot(d) {
    var root = document.getElementById('invite') || document.body;
    root.classList.add('inv');
    root.innerHTML = '';
    applyTheme(d);
    var layout = (d.layout && d.layout.length) ? d.layout : defaultLayout();
    layout.forEach(function (id) {
      var fn = SECTIONS[id];
      if (!fn) return;
      fn(d, root);
    });
    if (layout.indexOf('gifts') < 0 && d.gifts && String(d.gifts.instapay || '').trim()) {
      giftsSection(d, root);
    }
    inlinePhotoBands(d, root);
    addBackgrounds(d, root);
    applySectionBg(d, root);
    mountMusic(d, root);
    autoWalk(d, root);
    if (fullMode()) scrollReveal(root);
    document.documentElement.classList.add('inv-js');
    document.title = pair(d, 'ar').two
      ? d.couple.groom.ar + ' & ' + d.couple.bride.ar
      : d.couple.groom.ar;
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { orig = collect(); });
  }
  window.InviteRender = boot;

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
  function fromFile() {
    return fetch(dataPath()).then(function (r) {
      if (!r.ok) throw new Error('data ' + r.status);
      return r.json();
    }).catch(function (e) {
      // file:// or a blocked fetch: the same data ships as a .js copy next to the JSON
      return loadJs(dataPath()).then(function (d) { if (d) return d; throw e; });
    });
  }

  if (window.__edOwnsBoot) { window.InviteBoot = boot; return; }
  (window.InviteDoc ? window.InviteDoc.fromHash() : Promise.resolve(null))
    .then(function (d) { return d || fromFile(); })
    .then(boot)
    .catch(fail);
})();
