/* The editor's controls, laid out as the direction mock: one cream column in the
   order المناسبة → اللون → الأسماء والتاريخ → الكلام → الموسيقى → الصور → الردود.
   Every control writes into the same document the invitation is rendered from. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var ED = null, doc = null, built = false, saveT = null;
  var KIT = '../kit/';

  function setSaved(t) {
    var el = $('#ed-saved'); if (el) el.textContent = t;
  }
  function markEditing() {
    setSaved('بيتحفظ…');
    clearTimeout(saveT);
    saveT = setTimeout(function () { setSaved('اتحفظت'); }, 700);
  }
  function set(path, v) {
    var ks = path.split('.'), o = ED.state.doc;
    for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = v;
    ED.touch(); markEditing();
  }
  function get(path) {
    return path.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, ED.state.doc);
  }

  function sec(label) {
    var d = document.createElement('div'); d.className = 'ed-sec';
    if (label) { var p = document.createElement('p'); p.className = 'ed-label'; p.textContent = label; d.appendChild(p); }
    return d;
  }
  function field(label, path, opts) {
    opts = opts || {};
    var w = document.createElement('div'); w.className = 'field';
    var l = document.createElement('label'); l.textContent = label; w.appendChild(l);
    var i = document.createElement(opts.area ? 'textarea' : 'input');
    if (!opts.area) i.type = opts.type || 'text';
    if (opts.area) i.rows = opts.rows || 2;
    if (opts.ltr) i.dir = 'ltr';
    i.value = get(path) == null ? '' : get(path);
    i.addEventListener('input', function () { set(path, i.value); });
    i.addEventListener('focus', function () { revealFor(path); });
    w.appendChild(i); return w;
  }

  function revealFor(path) {
    var sec = null;
    if (/^couple|^copy/.test(path)) sec = 'names';
    else if (/^event|^venue/.test(path)) sec = 'details';
    else if (/^rsvp/.test(path)) sec = 'rsvp';
    var box = $('#invite'), t = sec && box && box.querySelector('#' + sec);
    if (t && box) box.scrollTo({ top: t.offsetTop - box.offsetTop, behavior: 'smooth' });
  }

  function build() {
    var box = $('#ed-controls'); if (!box) return;
    box.innerHTML = '';

    /* 1. المناسبة */
    var s = sec('المناسبة'); var pills = document.createElement('div'); pills.className = 'ed-pills';
    (ED.state.occasions || []).forEach(function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ed-pill';
      b.textContent = o.nameAr;
      if (ED.state.doc.occasion === o.id) b.classList.add('on');
      b.onclick = function () { switchOccasion(o); };
      pills.appendChild(b);
    });
    s.appendChild(pills); box.appendChild(s);

    /* 2. اللون */
    s = sec('اللون');
    var nm = document.createElement('p'); nm.className = 'cw-name-big';
    var cur = (ED.TEMPLATES.filter(function (t) { return t.id === ED.state.doc.template; })[0] || {}).n || '';
    nm.textContent = cur; s.appendChild(nm);
    var row = document.createElement('div'); row.className = 'cw-row';
    ED.TEMPLATES.forEach(function (t) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'cw-mini';
      if (ED.state.doc.template === t.id) b.classList.add('on');
      b.innerHTML = '<img src="' + KIT + 'assets/thumbs/' + t.id + '.png" alt="' + t.n + '" loading="lazy">';
      b.title = t.n;
      b.onclick = function () { ED.setTemplate(t.id); nm.textContent = t.n; markEditing();
        row.querySelectorAll('.cw-mini').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); };
      row.appendChild(b);
    });
    s.appendChild(row); box.appendChild(s);

    /* 3. الأسماء والتاريخ */
    s = sec('الأسماء والتاريخ');
    var two = document.createElement('div'); two.className = 'two';
    two.appendChild(field('الاسم الأول', 'couple.groom.ar'));
    two.appendChild(field('الاسم التاني', 'couple.bride.ar'));
    s.appendChild(two);
    two = document.createElement('div'); two.className = 'two';
    two.appendChild(field('التاريخ', 'event.dateAr'));
    two.appendChild(field('الساعة', 'event.timeAr'));
    s.appendChild(two);
    s.appendChild(field('القاعة', 'venue.nameAr'));
    s.appendChild(field('العنوان', 'venue.addressAr'));
    s.appendChild(field('لينك المكان', 'venue.mapUrl', { ltr: true }));
    box.appendChild(s);

    /* 4. الكلام */
    s = sec('الكلام');
    s.appendChild(field('المقدمة', 'copy.greetingAr', { area: true, rows: 2 }));
    s.appendChild(field('الدعوة', 'copy.inviteLineAr', { area: true, rows: 3 }));
    s.appendChild(field('الخاتمة', 'copy.honorAr', { area: true, rows: 2 }));
    box.appendChild(s);

    /* 5. الموسيقى */
    s = sec('الموسيقى');
    var moods = [['grand', 'ليلة الفرح'], ['soft', 'دقّات قلب'], ['bright', 'فرح'], ['quiet', 'هادي']];
    moods.forEach(function (m) {
      var t = document.createElement('button'); t.type = 'button'; t.className = 'track';
      var on = ED.state.doc.music && ED.state.doc.music.mode !== 'silent' && ED.state.doc.music.mood === m[0];
      if (on) t.classList.add('on');
      t.innerHTML = '<span class="play">▶</span><span>' + m[1] + '</span>' + (on ? '<span class="dot"></span>' : '');
      t.onclick = function () {
        ED.state.doc.music = ED.state.doc.music || {};
        ED.state.doc.music.mode = 'generated'; ED.state.doc.music.mood = m[0];
        ED.touch(); markEditing(); build();
      };
      s.appendChild(t);
    });
    var silent = document.createElement('button'); silent.type = 'button'; silent.className = 'track';
    var isSilent = ED.state.doc.music && ED.state.doc.music.mode === 'silent';
    silent.innerHTML = '<span class="play">✕</span><span>من غير موسيقى</span>' + (isSilent ? '<span class="dot"></span>' : '');
    silent.onclick = function () {
      ED.state.doc.music = ED.state.doc.music || {};
      ED.state.doc.music.mode = isSilent ? 'generated' : 'silent';
      ED.touch(); markEditing(); build();
    };
    s.appendChild(silent); box.appendChild(s);

    /* 6. الصور */
    s = sec('الصور');
    var slots = document.createElement('div'); slots.className = 'slots';
    var caps = ['صورة الظرف', 'الصورة الأولى', 'الصورة التانية'];
    var photos = ED.state.doc.photos || [];
    caps.forEach(function (cap, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'slot';
      var ph = photos[i];
      var mask = document.createElement('div'); mask.className = 'mask';
      if (ph && ph.src) mask.style.backgroundImage = 'url("' + (/^photos\//.test(ph.src) ? KIT + ph.src : ph.src) + '")';
      else mask.textContent = 'حطي صورة';
      var c = document.createElement('div'); c.className = 'cap'; c.textContent = cap;
      b.appendChild(mask); b.appendChild(c);
      b.onclick = function () { ED.openSheet('photos'); };
      slots.appendChild(b);
    });
    s.appendChild(slots); box.appendChild(s);

    /* 7. الردود */
    s = sec('الردود');
    var layout = ED.state.doc.layout || [];
    var rsvpOn = layout.indexOf('rsvp') > -1;
    var tg = document.createElement('button'); tg.type = 'button'; tg.className = 'toggle-row';
    tg.innerHTML = '<span>تأكيد الحضور</span><span class="sw' + (rsvpOn ? ' on' : '') + '"></span>';
    tg.onclick = function () {
      var L = ED.state.doc.layout || [];
      if (rsvpOn) ED.state.doc.layout = L.filter(function (x) { return x !== 'rsvp'; });
      else ED.state.doc.layout = L.concat(['rsvp']);
      ED.touch(); markEditing(); build();
    };
    s.appendChild(tg);
    s.appendChild(field('آخر ميعاد للرد', 'rsvp.deadlineAr'));
    s.appendChild(field('أقصى عدد مرافقين', 'rsvp.maxGuests', { type: 'number' }));
    box.appendChild(s);

    built = true;
  }

  function switchOccasion(o) {
    var D = window.InviteDoc;
    var keep = { couple: D.clone(ED.state.doc.couple), event: D.clone(ED.state.doc.event),
      venue: D.clone(ED.state.doc.venue), rsvp: D.clone(ED.state.doc.rsvp) };
    var d = D.fromOccasion(o, keep);
    d.id = ED.state.doc.id;
    d.template = ED.state.doc.template;
    d.music.labelAr = ED.state.doc.music && ED.state.doc.music.labelAr || d.music.labelAr;
    ED.state.doc = d;
    ED.touch(); markEditing(); build();
  }

  function showEditor(on) {
    var w = $('#ed-wrap'), b = $('#ed-bottom'), st = $('#ed-start');
    if (w) w.hidden = !on;
    if (b) b.hidden = !on;
    if (st && on) st.hidden = true;
  }

  function openPreview() {
    var d = ED.state.doc;
    window.InviteDoc.encode(d).then(function (packed) {
      window.open(KIT + 'templates/' + (d.template || '01-burgundy-gold') + '/index.html#d=' + packed, '_blank');
    });
  }

  function wire() {
    var p1 = $('#ed-publish'), p2 = $('#ed-publish2');
    if (p1) p1.onclick = function () { ED.openSheet('save'); };
    if (p2) p2.onclick = function () { ED.openSheet('save'); };
    var v1 = $('#ed-preview-btn'), v2 = $('#ed-preview-btn2');
    if (v1) v1.onclick = openPreview;
    if (v2) v2.onclick = openPreview;
    setSaved('');
  }

  function tick() {
    if (!window.__ed || !window.__ed.state) return;
    ED = window.__ed;
    var d = ED.state.doc;
    if (d && !built) { showEditor(true); build(); wire(); }
    if (d && !$('#ed-wrap').hidden === false) showEditor(true);
  }

  document.addEventListener('DOMContentLoaded', function () {
    wire();
    var iv = setInterval(function () {
      tick();
      if (ED && ED.state.doc && built) clearInterval(iv);
    }, 250);
    tick();
  });
})();
