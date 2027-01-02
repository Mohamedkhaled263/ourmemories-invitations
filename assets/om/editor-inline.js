/* The editor's controls, laid out as the direction mock: one cream column in the
   order المناسبة → اللون → الأسماء والتاريخ → الكلام → الموسيقى → الصور → الردود.
   Every control writes into the same document the invitation is rendered from. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var ED = null, doc = null, built = false, saveT = null;
  var KIT = '../kit/';
  /* the ten colourways, in the gallery's order, mapped to the kit template
     that paints them. Names and previews are the gallery's own. */
  var COLOURWAYS = [
    { id: '01-burgundy-gold', slug: 'burgundy-letter', n: 'العنابي' },
    { id: '03-emerald-gold', slug: 'emerald-palace', n: 'الزمردي' },
    { id: '02-ivory-rose', slug: 'ivory-blush', n: 'الوردي' },
    { id: '04-midnight-silver', slug: 'midnight-nile', n: 'الليلي' },
    { id: '06-noir-gold', slug: 'black-tie', n: 'الأسود' },
    { id: '07-sage-ivory', slug: 'olive-grove', n: 'الزيتوني' },
    { id: '05-terracotta-sand', slug: 'terracotta-sand', n: 'الطيني' },
    { id: '08-dusty-blue', slug: 'dusty-blue', n: 'المغبّر' },
    { id: '09-marble-gold', slug: 'marble-gold', n: 'الرخام' },
    { id: '10-kraft-wax', slug: 'kraft-wax', n: 'الكرافت' },
    { id: '11-golden-hour', slug: 'golden-hour', n: 'الساعة الذهبية' }
  ];

  /* the covers: one picture per occasion. The id is the file name under
     assets/om/img/covers/ and the value the document stores in `cover`.
     Swapping an occasion's keeper for its alternate is this line only. */
  var COVERS = [
    { id: 'wedding-02',    occ: 'wedding',    n: 'فرح' },
    { id: 'katb-ketab-01', occ: 'katb',       n: 'كتب كتاب' },
    { id: 'aqd-quran-01',  occ: 'aqd',        n: 'عقد قران' },
    { id: 'khutuba-01',    occ: 'engagement', n: 'خطوبة وشبكة' },
    { id: 'henna-01',      occ: 'henna',      n: 'حنة' },
    { id: 'sebou-01',      occ: 'sebou',      n: 'سبوع' },
    { id: 'birthday-01',   occ: 'birthday',   n: 'عيد ميلاد' },
    { id: 'graduation-01', occ: 'graduation', n: 'تخرج' },
    { id: 'opening-02',    occ: 'opening',    n: 'افتتاح' }
  ];
  function coverForOccasion(occ) {
    for (var i = 0; i < COVERS.length; i++) if (COVERS[i].occ === occ) return COVERS[i].id;
    return null;
  }
  function isCoverArt(v) {
    for (var i = 0; i < COVERS.length; i++) if (COVERS[i].id === v) return true;
    return false;
  }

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

  /* ---------- one date, every representation ----------
     The date used to be a free text field that wrote event.dateAr and nothing else, so
     the Arabic line said one day while the English line, the short date, the countdown
     and the calendar kept the template's. A couple picks a day now, and every string the
     page can print is derived from that one value. */
  var MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function toAscii(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }); }

  /* a wedding day has no timezone: build it from the parts, never from a UTC parse,
     which lands on the day before for anyone west of Greenwich */
  function dateBits(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], da = +m[3];
    var dt = new Date(y, mo - 1, da);
    if (isNaN(dt) || dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== da) return null;
    return {
      iso: m[1] + '-' + m[2] + '-' + m[3],
      ar: DAYS_AR[dt.getDay()] + ' ' + arNum(da) + ' ' + MONTHS_AR[mo - 1] + ' ' + arNum(y),
      en: DAYS_EN[dt.getDay()] + ' · ' + da + ' ' + MONTHS_EN[mo - 1] + ' ' + y,
      short: pad2(da) + ' · ' + pad2(mo) + ' · ' + y
    };
  }

  /* reads a day, a month name and a year out of the Arabic line, so a document
     whose only real date is the Arabic one keeps the day the couple actually set */
  function parseArDate(s) {
    var t = toAscii(s);
    var y = /(\d{4})/.exec(t);
    var mon = -1;
    for (var i = 0; i < MONTHS_AR.length; i++) if (t.indexOf(MONTHS_AR[i]) > -1) { mon = i; break; }
    if (!y || mon < 0) return null;
    var day = null, re = /(\d{1,2})/g, m;
    while ((m = re.exec(t))) { if (m[1] !== y[1]) { day = +m[1]; break; } }
    if (!day || day < 1 || day > 31) return null;
    return dateBits(y[1] + '-' + pad2(mon + 1) + '-' + pad2(day));
  }

  function writeDate(b, alsoEn) {
    if (!b) return;
    ED.state.doc.event.dateISO = b.iso;
    ED.state.doc.event.dateAr = b.ar;
    if (alsoEn) { ED.state.doc.event.dateEn = b.en; ED.state.doc.event.dateShort = b.short; }
  }

  /* on open: if the Arabic line holds a real date, every other field is rebuilt from
     it; if it does not, the ISO day is the source and the strings follow it */
  /* a deadline is often written without a year — «قبل ١ مايو» — so the wedding's
     year is assumed for it; only used to tell whether it falls after the wedding */
  function dateNoYear(s, year) {
    var t = toAscii(s), mon = -1;
    for (var i = 0; i < MONTHS_AR.length; i++) if (t.indexOf(MONTHS_AR[i]) > -1) { mon = i; break; }
    if (mon < 0) return null;
    var m = /(\d{1,2})/.exec(t);
    if (!m) return null;
    var day = +m[1];
    if (day < 1 || day > 31) return null;
    return dateBits(year + '-' + pad2(mon + 1) + '-' + pad2(day));
  }

  function syncDates() {
    if (!ED.state.doc.event) ED.state.doc.event = {};
    var b = parseArDate(get('event.dateAr')) || dateBits(get('event.dateISO'));
    if (!b) return;
    var changed = get('event.dateISO') !== b.iso || get('event.dateAr') !== b.ar ||
                  get('event.dateEn') !== b.en || get('event.dateShort') !== b.short;
    if (changed) { writeDate(b, true); ED.touch(); }
    /* a deadline the couple never set is not a deadline. Only the picker writes
       deadlineISO, so text without one is the template's date left behind: drop it and
       let the editor offer a day instead of the invitation inventing one. */
    if (!ED.state.doc.rsvp) ED.state.doc.rsvp = {};
    if (get('rsvp.deadlineAr') && !get('rsvp.deadlineISO')) {
      ED.state.doc.rsvp.deadlineAr = '';
      ED.touch();
    }
    /* a deadline that falls after the wedding is not a deadline either */
    var dl = parseArDate(get('rsvp.deadlineAr')) || dateBits(get('rsvp.deadlineISO')) ||
             dateNoYear(get('rsvp.deadlineAr'), b.iso.slice(0, 4));
    if (dl && dl.iso > b.iso) {
      ED.state.doc.rsvp.deadlineAr = '';
      ED.state.doc.rsvp.deadlineISO = '';
      ED.touch();
    }
  }

  function dateField(label, isoPath, arPath, alsoEn) {
    var w = document.createElement('div'); w.className = 'field';
    var l = document.createElement('label'); l.textContent = label; w.appendChild(l);
    var i = document.createElement('input'); i.type = 'date'; i.dir = 'ltr';
    var note = document.createElement('p'); note.className = 'ed-note';
    function paintNote() {
      var b = dateBits(i.value);
      note.textContent = b ? b.ar : 'اختاري اليوم، والباقي بيتكتب لوحده.';
    }
    var start = dateBits(get(isoPath));
    if (start) i.value = start.iso;
    paintNote();
    i.addEventListener('change', function () {
      var b = dateBits(i.value);
      if (!b) { set(isoPath, ''); set(arPath, ''); paintNote(); return; }
      set(isoPath, b.iso); set(arPath, b.ar);
      if (alsoEn) { set('event.dateEn', b.en); set('event.dateShort', b.short); }
      paintNote();
    });
    w.appendChild(i); w.appendChild(note);
    return w;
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
    /* a document that still carries the old envelope/curtain gets the cover of its
       own occasion, so the picker always opens on a real picture */
    if (!isCoverArt(ED.state.doc.cover)) {
      var def = coverForOccasion(ED.state.doc.occasion);
      if (def) { ED.state.doc.cover = def; ED.touch(); }
    }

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

    /* 2. اللون — the ten colourways the gallery sells, under their own names
       and their own rendered previews (not the old kit template thumbs) */
    s = sec('اللون');
    var nm = document.createElement('p'); nm.className = 'cw-name-big';
    var cur = (COLOURWAYS.filter(function (t) { return t.id === ED.state.doc.template; })[0] || {}).n || '';
    nm.textContent = cur; s.appendChild(nm);
    var row = document.createElement('div'); row.className = 'cw-row';
    COLOURWAYS.forEach(function (t) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'cw-mini';
      if (ED.state.doc.template === t.id) b.classList.add('on');
      b.innerHTML = '<img src="../assets/om/img/colourways/' + t.slug + '.webp" alt="' + t.n + '" loading="lazy">';
      b.title = t.n;
      b.onclick = function () { ED.setTemplate(t.id); nm.textContent = t.n; markEditing();
        row.querySelectorAll('.cw-mini').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); };
      row.appendChild(b);
    });
    s.appendChild(row);

    /* the cover: our own occasion covers, one picture per occasion. The slot for
       an occasion is its line in COVERS at the top of this file, so swapping the
       keeper for the alternate is one line and nothing else moves. */
    var cvs = document.createElement('p'); cvs.className = 'ed-label'; cvs.style.marginTop = '16px'; cvs.textContent = 'الغلاف';
    s.appendChild(cvs);
    var cvRow = document.createElement('div'); cvRow.className = 'cw-row ed-covers';
    COVERS.forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ed-cover';
      if (ED.state.doc.cover === c.id) b.classList.add('on');
      b.innerHTML = '<img src="../assets/om/img/covers/thumbs/' + c.id + '.webp" alt="' + c.n + '" loading="lazy">' +
        '<span>' + c.n + '</span>';
      b.title = c.n;
      b.onclick = function () { set('cover', c.id); build(); };
      cvRow.appendChild(b);
    });
    s.appendChild(cvRow);
    box.appendChild(s);

    /* 3. الأسماء والتاريخ */
    s = sec('الأسماء والتاريخ');
    var two = document.createElement('div'); two.className = 'two';
    two.appendChild(field('الاسم الأول', 'couple.groom.ar'));
    two.appendChild(field('الاسم التاني', 'couple.bride.ar'));
    s.appendChild(two);
    two = document.createElement('div'); two.className = 'two';
    two.appendChild(field('الاسم الأول بالإنجليزي', 'couple.groom.en', { ltr: true }));
    two.appendChild(field('الاسم التاني بالإنجليزي', 'couple.bride.en', { ltr: true }));
    s.appendChild(two);
    two = document.createElement('div'); two.className = 'two';
    two.appendChild(dateField('التاريخ', 'event.dateISO', 'event.dateAr', true));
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
      var on = ED.state.doc.music && (ED.state.doc.music.mode === 'generated' || !ED.state.doc.music.mode) && ED.state.doc.music.mood === m[0];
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
    s.appendChild(silent);

    /* the couple's own choice: one of our licensed tracks, or a link to their song */
    var libLabel = document.createElement('p'); libLabel.className = 'ed-label'; libLabel.style.marginTop = '16px';
    libLabel.textContent = 'أو مقطوعة من مكتبتنا'; s.appendChild(libLabel);
    [['track-01', 'ليلة زفاف'], ['track-02', 'دخول العروسين'], ['track-03', 'بيانو حنين'],
      ['track-04', 'زفة فرح'], ['track-05', 'حكايتنا']].forEach(function (t) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'track';
      var on = ED.state.doc.music && ED.state.doc.music.mode === 'library' && ED.state.doc.music.track === t[0];
      if (on) b.classList.add('on');
      b.innerHTML = '<span class="play">▶</span><span>' + t[1] + '</span>' + (on ? '<span class="dot"></span>' : '');
      b.onclick = function () {
        ED.state.doc.music = Object.assign({}, ED.state.doc.music || {}, { mode: 'library', track: t[0] });
        ED.touch(); markEditing(); build();
      };
      s.appendChild(b);
    });
    var linkLabel = document.createElement('p'); linkLabel.className = 'ed-label'; linkLabel.style.marginTop = '16px';
    linkLabel.textContent = 'أو لينك أغنية'; s.appendChild(linkLabel);
    var linkIn = document.createElement('input'); linkIn.type = 'url'; linkIn.className = 'ed-input';
    linkIn.placeholder = 'https://…';
    linkIn.value = (ED.state.doc.music && ED.state.doc.music.mode === 'link' && ED.state.doc.music.url) || '';
    linkIn.style.width = '100%'; linkIn.style.marginTop = '8px'; linkIn.style.height = '48px';
    linkIn.style.borderRadius = '14px'; linkIn.style.border = '1px solid var(--line)'; linkIn.style.direction = 'ltr';
    linkIn.onchange = function () {
      var v = linkIn.value.trim();
      ED.state.doc.music = Object.assign({}, ED.state.doc.music || {}, { mode: v ? 'link' : 'generated', url: v });
      ED.touch(); markEditing(); build();
    };
    s.appendChild(linkIn);
    var muNote = document.createElement('p'); muNote.className = 'ed-note';
    muNote.textContent = (ED.state.doc.music && ED.state.doc.music.mode === 'silent')
      ? 'الدعوة هتفتح من غير موسيقى.'
      : 'الموسيقى بتبدأ لوحدها أول ما الضيف يفتح الظرف، وفيه زرار يوقفها.';
    s.appendChild(muNote);
    box.appendChild(s);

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
    s.appendChild(slots);

    /* a photo as the background of a section, with a veil that cannot be turned off */
    var bgLabel = document.createElement('p'); bgLabel.className = 'ed-label'; bgLabel.style.marginTop = '16px';
    bgLabel.textContent = 'خلفية قسم'; s.appendChild(bgLabel);
    var SECS = [['names', 'الأسماء'], ['invite', 'الدعوة'], ['det', 'الزمان والمكان'], ['day', 'اليوم'],
      ['info', 'معلومات الضيوف'], ['story', 'الحكاية'], ['gal', 'الصور'], ['cal', 'الموعد'], ['rsvp', 'تأكيد الحضور']];
    var bgs = ED.state.doc.sectionBg || {};
    var secSel = document.createElement('select'); secSel.className = 'ed-input'; secSel.style.width = '100%';
    secSel.style.height = '48px'; secSel.style.borderRadius = '14px'; secSel.style.border = '1px solid var(--line)';
    var none = document.createElement('option'); none.value = ''; none.textContent = 'بدون خلفية'; secSel.appendChild(none);
    SECS.forEach(function (it) {
      var o = document.createElement('option'); o.value = it[0]; o.textContent = it[1];
      if (bgs[it[0]]) o.selected = true;
      secSel.appendChild(o);
    });
    secSel.onchange = function () {
      var k = secSel.value;
      ED.state.doc.sectionBg = ED.state.doc.sectionBg || {};
      if (!k) delete ED.state.doc.sectionBg[k];
      else {
        var cur = ED.state.doc.sectionBg[k];
        var src = cur && cur.src ? cur.src : (photos[0] && photos[0].src) || '';
        if (src) ED.state.doc.sectionBg[k] = { src: src, veil: 0.65 };
      }
      ED.touch(); markEditing(); build();
    };
    s.appendChild(secSel);
    var chosen = secSel.value;
    if (chosen && photos.length) {
      var phSel = document.createElement('select'); phSel.className = 'ed-input'; phSel.style.width = '100%';
      phSel.style.marginTop = '10px'; phSel.style.height = '48px'; phSel.style.borderRadius = '14px'; phSel.style.border = '1px solid var(--line)';
      photos.forEach(function (ph, i) {
        var o = document.createElement('option'); o.value = ph.src || ''; o.textContent = 'الصورة ' + (i + 1);
        if (bgs[chosen] && bgs[chosen].src === ph.src) o.selected = true;
        phSel.appendChild(o);
      });
      phSel.onchange = function () {
        ED.state.doc.sectionBg = ED.state.doc.sectionBg || {};
        ED.state.doc.sectionBg[chosen] = { src: phSel.value, veil: 0.65 };
        ED.touch(); markEditing(); build();
      };
      s.appendChild(phSel);
    }
    var bgNote = document.createElement('p'); bgNote.className = 'ed-note';
    bgNote.textContent = photos.length ? 'الغلاف الشفاف ثابت عند ٦٥٪ عشان الكلام يفضل مقروء.' : 'حطي صورة الأول عشان تختارها خلفية.';
    s.appendChild(bgNote);
    box.appendChild(s);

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
    s.appendChild(dateField('آخر ميعاد للرد', 'rsvp.deadlineISO', 'rsvp.deadlineAr', false));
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
    /* the cover follows the occasion: each occasion has its own picture */
    var cc = coverForOccasion(o.id);
    if (cc) d.cover = cc;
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

  function dressPhotoSheet() {
    var body = $('#ed-body');
    if (!body) return;
    var inp = $('input[type=file]', body);
    if (!inp || inp.getAttribute('data-dressed')) return;
    inp.setAttribute('data-dressed', '1');
    inp.setAttribute('aria-label', 'ارفعي صورة من جهازك');
    var own = inp.parentNode;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ed-add'; b.textContent = 'ارفعي صورة من جهازك';
    b.onclick = function () { inp.click(); };
    own.insertBefore(b, inp);
    inp.style.position = 'absolute'; inp.style.width = '1px'; inp.style.height = '1px';
    inp.style.opacity = '0'; inp.style.overflow = 'hidden';
  }

  function watchSheet() {
    var body = $('#ed-body');
    if (!body || body.__watched) return;
    body.__watched = true;
    var mo = new MutationObserver(function () { dressPhotoSheet(); });
    mo.observe(body, { childList: true, subtree: true });
    dressPhotoSheet();
  }

  function wrapSheet() {
    if (window.__ed && window.__ed.openSheet && !window.__ed.__sheetWrapped) {
      var origSheet = window.__ed.openSheet;
      window.__ed.openSheet = function (id) {
        var r = origSheet.apply(this, arguments);
        watchSheet();
        setTimeout(dressPhotoSheet, 0);
        return r;
      };
      window.__ed.__sheetWrapped = true;
    }
  }

  function wire() {
    wrapSheet();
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
    wrapSheet();
    var d = ED.state.doc;
    if (d && !built) { syncDates(); showEditor(true); build(); wire(); }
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
