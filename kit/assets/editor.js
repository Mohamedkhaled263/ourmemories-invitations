/* The customer's editor.
   One document in, one document out: every control writes into the same JSON the
   renderer reads, and the renderer is called again. Nothing is stored anywhere
   except this phone and the link she keeps. */
(function () {
  'use strict';

  var D = window.InviteDoc;
  /* everything the editor reaches sits beside this script: <site>/assets/editor.js */
  var KIT = (function () {
    var sc = document.currentScript && document.currentScript.src;
    return sc ? sc.replace(/assets\/editor\.js(\?.*)?$/, '') : './';
  })();
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var state = { doc: null, occ: null, occasions: [], tab: 'cover', busy: false };

  /* ---------- the ten designs ---------- */
  var TEMPLATES = [
    { id: '01-burgundy-gold', cover: 'envelope', n: 'عنابي وذهبي', c: { bg: '#2E050E', bg2: '#5E1022', surface: '#F8F0E4', surface2: '#FFFDF7', ink: '#2A0A12', inkSoft: '#5A4038', accent: '#C8A24A', accent2: '#F0DCA2' } },
    { id: '02-ivory-rose', cover: 'arch', n: 'عاجي وروز جولد', c: { bg: '#3E2422', bg2: '#6B3A34', surface: '#FBF3EE', surface2: '#FFFCFA', ink: '#3A2320', inkSoft: '#7A5A54', accent: '#C08A7E', accent2: '#F0D7CE' } },
    { id: '03-emerald-gold', cover: 'curtain', n: 'زمردي وذهبي', c: { bg: '#04211B', bg2: '#0C4A3A', surface: '#F4EFE2', surface2: '#FBF7EC', ink: '#12281F', inkSoft: '#4C6157', accent: '#C9A227', accent2: '#E8D48A' } },
    { id: '04-midnight-silver', cover: 'monogram', n: 'ليلي وفضي', c: { bg: '#070E1A', bg2: '#16263C', surface: '#F2F3F5', surface2: '#FFFFFF', ink: '#101826', inkSoft: '#5A6472', accent: '#A9B6C4', accent2: '#E6EDF3' } },
    { id: '05-terracotta-sand', cover: 'arch', n: 'طيني ورملي', c: { bg: '#4A1F12', bg2: '#8A3D24', surface: '#F6E9DC', surface2: '#FCF4EA', ink: '#3E2317', inkSoft: '#7C5A45', accent: '#C97B4A', accent2: '#F2CFAE' } },
    { id: '06-noir-gold', cover: 'seal', n: 'أسود وذهبي', c: { bg: '#070707', bg2: '#1A1A1A', surface: '#F5F1E8', surface2: '#FCFAF4', ink: '#141414', inkSoft: '#5E5A52', accent: '#D4AF37', accent2: '#F0DFA0' } },
    { id: '07-sage-ivory', cover: 'curtain', n: 'سيج وعاجي', c: { bg: '#2C3628', bg2: '#4A5A42', surface: '#F3F1E7', surface2: '#FBF9F1', ink: '#26301F', inkSoft: '#626B58', accent: '#8A9A78', accent2: '#DCE5D2' } },
    { id: '08-dusty-blue', cover: 'arch', n: 'أزرق باهت', c: { bg: '#1B2E38', bg2: '#3A5A6B', surface: '#F2F0EA', surface2: '#FBFAF6', ink: '#1F2E36', inkSoft: '#5C6B72', accent: '#9DB4C0', accent2: '#DCE7EC' } },
    { id: '09-marble-gold', cover: 'envelope', n: 'رخام وذهبي', c: { bg: '#1C1A16', bg2: '#3A362E', surface: '#FAF7F0', surface2: '#FFFFFF', ink: '#24211B', inkSoft: '#6B6558', accent: '#B99647', accent2: '#EBDCAE' } },
    { id: '10-kraft-wax', cover: 'seal', n: 'كرافت وشمع', c: { bg: '#2A2018', bg2: '#4A3A28', surface: '#F1E8D8', surface2: '#F8F1E3', ink: '#33261A', inkSoft: '#6E5A46', accent: '#8E2F2A', accent2: '#C97A66' } },
    { id: '11-golden-hour', cover: 'envelope', n: 'الساعة الذهبية', c: { bg: '#F3EAD8', bg2: '#E9DDC3', surface: '#FBF6EA', surface2: '#FFFCF4', ink: '#3B2C16', inkSoft: '#6D5A3A', accent: '#B8934A', accent2: '#D9BE7C' } }
  ];
  function tplId() {
    var q = new URLSearchParams(location.search).get('t');
    return (state.doc && state.doc.template) || q || '01-burgundy-gold';
  }
  function tplLink() {
    return [].slice.call(document.querySelectorAll('link[rel=stylesheet]')).filter(function (l) {
      return /templates\//.test(l.getAttribute('href') || '');
    })[0];
  }
  function syncTemplate() {
    var id = tplId(), link = tplLink();
    if (link && (link.getAttribute('href') || '').indexOf('/' + id + '/') === -1) link.href = KIT + 'templates/' + id + '/theme.css';
    document.body.dataset.theme = id;
    var t = TEMPLATES.filter(function (x) { return x.id === id; })[0];
    if (t && t.cover) document.body.dataset.cover = t.cover;
  }
  function setTemplate(id, quiet) {
    if (!id) return;
    state.doc.template = id;
    var t = TEMPLATES.filter(function (x) { return x.id === id; })[0];
    if (t) {
      state.doc.theme = state.doc.theme || {};
      state.doc.theme.colors = D.clone(t.c);
      /* the design brings its own photographic grounds; her own picks start fresh */
      state.doc.backgrounds = {};
    }
    syncTemplate();
    if (!quiet) { touch(); toast('التصميم: ' + (t ? t.n : id)); }
  }

  var SEC = {
    cover: 'الغلاف', names: 'الأسماء', details: 'الزمان والمكان', countdown: 'العد التنازلي',
    schedule: 'ترتيب اليوم', photos: 'ألبوم الصور', story: 'الحكاية', verse: 'آية أو اقتباس',
    guestinfo: 'معلومات للضيوف', rsvp: 'تأكيد الحضور', gifts: 'الهدايا'
  };
  var ADDABLE = ['verse', 'photos', 'story', 'guestinfo', 'schedule', 'countdown', 'gifts'];

  var SAMPLE = {
    wedding: 'أحمد وسارة', katb: 'أحمد وسارة', engagement: 'أحمد وسارة',
    sebou: 'يوسف', birthday: 'يوسف', graduation: 'منة', opening: 'دار القهوة'
  };
  var SAMPLE_DATE = 'الجمعة ١٢ يونيو';

  function miniCard(o) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ed-occ';
    var bg = (o.backgrounds && o.backgrounds.cover) || 'cover-aisle.webp';
    var pal = o.palette || {};
    b.innerHTML =
      '<span class="ed-art" style="background-image:url(\'' + KIT + 'assets/bg/' + bg + '\');' +
        '--mini-accent:' + (pal.accent || '#C8A24A') + ';--mini-accent2:' + (pal.accent2 || '#F0DCA2') + '">' +
        '<span class="ed-art-frame"></span>' +
        '<span class="ed-art-names">' + (SAMPLE[o.id] || o.nameAr) + '</span>' +
        '<span class="ed-art-date">' + SAMPLE_DATE + '</span>' +
      '</span>' +
      '<b>' + o.nameAr + '</b>';
    return b;
  }

  var BGS = [
    { f: 'cover-aisle.webp', n: 'ممر الفرح' },
    { f: 'cover-hall.webp', n: 'قاعة' },
    { f: 'details-onyx.webp', n: 'حجر داكن' },
    { f: 'countdown-bokeh.webp', n: 'أنوار' },
    { f: 'names-crystal.webp', n: 'كريستال' },
    { f: 'photos-silk.webp', n: 'حرير' },
    { f: 'rsvp-velvet.webp', n: 'قطيفة' },
    { f: 'story-candle.webp', n: 'شموع' },
    { f: 'info-marble.webp', n: 'رخام' }
  ];

  var PALS = [
    { n: 'عنابي وذهبي', c: { bg: '#2E050E', bg2: '#5E1022', surface: '#F8F0E4', surface2: '#FFFDF7', ink: '#2A0A12', inkSoft: '#5A4038', accent: '#C8A24A', accent2: '#F0DCA2' } },
    { n: 'عاجي وروز جولد', c: { bg: '#5B2A26', bg2: '#7E4038', surface: '#FBF3EE', surface2: '#FFFCFA', ink: '#4A2E2B', inkSoft: '#8A6B65', accent: '#C08A7E', accent2: '#F0D7CE' } },
    { n: 'زمردي وذهبي', c: { bg: '#04211B', bg2: '#0C4A3A', surface: '#F4EFE2', surface2: '#FBF7EC', ink: '#12281F', inkSoft: '#4C6157', accent: '#C9A227', accent2: '#E8D48A' } },
    { n: 'ليلي وفضي', c: { bg: '#0B1524', bg2: '#24384F', surface: '#F2F3F5', surface2: '#FFFFFF', ink: '#101826', inkSoft: '#5A6472', accent: '#8E9AA8', accent2: '#E6EDF3' } },
    { n: 'طيني ورملي', c: { bg: '#6E2C17', bg2: '#B4552F', surface: '#F6E9DC', surface2: '#FCF4EA', ink: '#4A2A1C', inkSoft: '#8A6650', accent: '#C97B4A', accent2: '#F2CFAE' } },
    { n: 'أسود وذهبي', c: { bg: '#0A0A0A', bg2: '#1F1F1F', surface: '#F5F1E8', surface2: '#FCFAF4', ink: '#141414', inkSoft: '#5E5A52', accent: '#D4AF37', accent2: '#F0DFA0' } },
    { n: 'سيج وعاجي', c: { bg: '#3A4636', bg2: '#5A6B52', surface: '#F3F1E7', surface2: '#FBF9F1', ink: '#2E3A29', inkSoft: '#6A7563', accent: '#7E9070', accent2: '#DCE5D2' } },
    { n: 'أزرق باهت', c: { bg: '#223A47', bg2: '#41667A', surface: '#F2F0EA', surface2: '#FBFAF6', ink: '#22323B', inkSoft: '#5F7078', accent: '#9DB4C0', accent2: '#DCE7EC' } }
  ];

  /* ---------- tiny path access ---------- */
  function get(p) { return p.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, state.doc); }
  function set(p, v) {
    var ks = p.split('.'), o = state.doc;
    for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = v;
    touch();
  }

  var t = null;
  function touch() {
    clearTimeout(t);
    t = setTimeout(function () {
      D.save(state.doc);
      repaint();
      pushHash();
    }, 120);
  }
  function repaint() {
    syncTemplate();
    document.documentElement.classList.remove('inv-palette');
    ['--inv-bg','--inv-bg-2','--inv-surface','--inv-surface-2','--inv-ink','--inv-ink-soft',
     '--inv-accent','--inv-accent-2','--inv-line','--inv-line-soft'].forEach(function (n) {
      document.documentElement.style.removeProperty(n);
    });
    var box = $('#invite');
    var top = box ? box.scrollTop : 0;
    window.InviteRender(state.doc);
    if (box) box.scrollTop = top;
  }
  function pushHash() {
    D.encode(state.doc).then(function (packed) {
      try { history.replaceState(null, '', '#d=' + packed); } catch (e) { }
    });
  }

  function toast(msg) {
    var el = $('#ed-toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('on'); }, 2200);
  }

  /* ---------- form bits ---------- */
  function field(label, path, opts) {
    opts = opts || {};
    var wrap = document.createElement('div');
    wrap.className = 'ed-field';
    var lab = document.createElement('label');
    lab.textContent = label;
    wrap.appendChild(lab);
    var input;
    if (opts.area) { input = document.createElement('textarea'); }
    else { input = document.createElement('input'); input.type = opts.type || 'text'; }
    input.value = get(path) == null ? '' : get(path);
    if (opts.ph) input.placeholder = opts.ph;
    if (opts.ltr) { input.dir = 'ltr'; input.style.textAlign = 'left'; }
    input.addEventListener('input', function () { set(path, input.value); });
    wrap.appendChild(input);
    return wrap;
  }
  function group(title, tools) {
    var g = document.createElement('div');
    g.className = 'ed-group';
    if (title) {
      var h = document.createElement('h3');
      h.textContent = title;
      if (tools) { var tw = document.createElement('span'); tw.className = 'ed-tools'; tw.appendChild(tools); h.appendChild(tw); }
      g.appendChild(h);
    }
    return g;
  }
  function btn(label, fn, cls) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ed-btn ' + (cls || ''); b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  }
  function mini(label, fn, disabled) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ed-mini'; b.textContent = label; b.disabled = !!disabled;
    b.addEventListener('click', fn);
    return b;
  }

  /* ---------- sheet plumbing ---------- */
  var SHEET_TITLES = {
    occasion: 'المناسبة', bg: 'الخلفية', music: 'الموسيقى',
    text: 'الكلام والأفكار', colors: 'الألوان', save: 'حفظ ومشاركة',
    design: 'التصميم'
  };
  var SHEET_BUILDERS = { occasion: sheetOccasion, bg: sheetBg, music: sheetMusic,
    text: sheetText, colors: sheetColors, save: sheetSave, design: sheetDesign };
  function openSheet(kind, section) {
    var body = $('#ed-body');
    body.innerHTML = '';
    /* a section id opens the text sheet straight at that section, so a section
       can never land on a sheet that does not exist and show an empty body */
    if (!SHEET_BUILDERS[kind]) { section = section || kind; kind = 'text'; }
    $('#ed-title').textContent = (section && SEC[section]) ? SEC[section] : (SHEET_TITLES[kind] || '');
    (SHEET_BUILDERS[kind] || function () {})(body, section);
    $('#ed-sheet').hidden = false;
    $('#ed-veil').hidden = false;
    $('#ed-sheet').scrollTop = 0;
  }
  function closeSheet() { $('#ed-sheet').hidden = true; $('#ed-veil').hidden = true; }

  /* ---------- occasion ---------- */
  function sheetOccasion(body) {
    var p = document.createElement('p');
    p.className = 'ed-hint';
    p.textContent = 'لو غيّرت المناسبة، الأقسام والكلام والألوان هتتغيّر للمناسبة الجديدة، والأسماء والتاريخ هيفضلوا زي ما هما.';
    body.appendChild(p);
    var grid = document.createElement('div');
    grid.className = 'ed-occs';
    state.occasions.forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-occ';
      b.setAttribute('aria-pressed', state.doc.occasion === o.id ? 'true' : 'false');
      b.innerHTML = '<b dir="ltr">' + o.nameEn + ' | ' + o.nameAr + '</b><span>' + (o.typeAr || '') + '</span>';
      b.addEventListener('click', function () {
        var keep = { couple: D.clone(state.doc.couple), event: D.clone(state.doc.event), venue: D.clone(state.doc.venue), rsvp: D.clone(state.doc.rsvp) };
        var d = D.fromOccasion(o, keep);
        d.id = state.doc.id;
        d.music.labelAr = state.doc.music && state.doc.music.labelAr || d.music.labelAr;
        state.doc = d;
        touch(); closeSheet(); openSheet('occasion');
        toast('اتغيّرت لمناسبة ' + o.nameAr);
      });
      grid.appendChild(b);
    });
    body.appendChild(grid);
  }

  /* ---------- design ---------- */
  function sheetDesign(body) {
    var p = document.createElement('p');
    p.className = 'ed-hint';
    p.textContent = 'عشرة تصاميم. اختاري واحد، ودعوتك بتفتح بيه بنفس الأسماء والتاريخ والكلام. التصميم بيمشي مع الدعوة في اللينك وفي الطلب.';
    body.appendChild(p);
    var grid = document.createElement('div');
    grid.className = 'ed-designs';
    TEMPLATES.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-design';
      b.setAttribute('aria-pressed', tplId() === t.id ? 'true' : 'false');
      b.innerHTML = '<img src="' + KIT + 'assets/thumbs/' + t.id + '.png" alt="" loading="lazy">' +
        '<span>' + t.n + '</span>';
      b.addEventListener('click', function () {
        setTemplate(t.id);
        closeSheet();
      });
      grid.appendChild(b);
    });
    body.appendChild(grid);
  }

  /* ---------- background ---------- */
  function sheetBg(body) {
    var layout = state.doc.layout || [];
    var tabs = document.createElement('div');
    tabs.className = 'ed-tabs';
    if (layout.indexOf(state.tab) < 0) state.tab = layout[0];
    layout.forEach(function (id) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-tab'; b.textContent = SEC[id] || id;
      b.setAttribute('aria-pressed', state.tab === id ? 'true' : 'false');
      b.addEventListener('click', function () { state.tab = id; sheetBgBody(); });
      tabs.appendChild(b);
    });
    body.appendChild(tabs);

    var holder = document.createElement('div');
    holder.id = 'ed-bg-holder';
    body.appendChild(holder);
    body.appendChild(btn('طبّق الخلفية دي على كل الأقسام', function () {
      var cur = (state.doc.backgrounds || {})[state.tab];
      state.doc.backgrounds = state.doc.backgrounds || {};
      layout.forEach(function (id) { state.doc.backgrounds[id] = cur; });
      touch(); toast('اتطبّقت على كل الأقسام');
    }, 'ed-btn--wide'));
    sheetBgBody();

    function sheetBgBody() {
      holder.innerHTML = '';
      var grid = document.createElement('div');
      grid.className = 'ed-bgs';
      var cur = (state.doc.backgrounds || {})[state.tab] || '';
      var none = document.createElement('button');
      none.type = 'button'; none.className = 'ed-bg ed-bg--none';
      none.setAttribute('aria-pressed', cur === 'none' ? 'true' : 'false');
      none.innerHTML = '<span>لون فقط</span>';
      none.addEventListener('click', function () { pick('none'); });
      grid.appendChild(none);
      BGS.forEach(function (b) {
        var el = document.createElement('button');
        el.type = 'button'; el.className = 'ed-bg';
        el.style.backgroundImage = 'url("' + KIT + 'assets/bg/' + b.f + '")';
        el.setAttribute('aria-pressed', cur === b.f ? 'true' : 'false');
        el.innerHTML = '<span>' + b.n + '</span>';
        el.addEventListener('click', function () { pick(b.f); });
        grid.appendChild(el);
      });
      holder.appendChild(grid);
      function pick(f) {
        state.doc.backgrounds = state.doc.backgrounds || {};
        state.doc.backgrounds[state.tab] = f;
        touch(); sheetBgBody();
      }
    }
  }

  /* ---------- music ---------- */
  function sheetMusic(body) {
    var moods = [['grand', 'Grand · وقور'], ['soft', 'Soft · هادي'], ['bright', 'Bright · مبهج'], ['quiet', 'Quiet · ساكن']];
    var g = group('نغمة الدعوة');
    var row = document.createElement('div');
    row.className = 'ed-row';
    moods.forEach(function (m) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-btn';
      b.style.flex = '1';
      b.textContent = m[1];
      b.setAttribute('aria-pressed', (state.doc.music && state.doc.music.mood) === m[0] ? 'true' : 'false');
      if (b.getAttribute('aria-pressed') === 'true') b.classList.add('ed-btn--solid');
      b.addEventListener('click', function () {
        state.doc.music = state.doc.music || {};
        state.doc.music.mode = 'generated'; state.doc.music.mood = m[0];
        touch(); sheetMusicRefresh();
      });
      row.appendChild(b);
    });
    g.appendChild(row);
    body.appendChild(g);
    var holder = document.createElement('div');
    body.appendChild(holder);
    body.appendChild(btn('من غير موسيقى', function () {
      state.doc.music = state.doc.music || {};
      state.doc.music.mode = state.doc.music.mode === 'silent' ? 'generated' : 'silent';
      touch(); sheetMusicRefresh();
    }, 'ed-btn--wide'));
    sheetMusicRefresh();

    function sheetMusicRefresh() {
      holder.innerHTML = '';
      var g2 = group('نص الشريط');
      g2.appendChild(field('الكلمة اللي بتظهر على شريط الموسيقى', 'music.labelAr', { ph: 'موسيقى' }));
      var st = document.createElement('p');
      st.className = 'ed-note';
      st.textContent = state.doc.music && state.doc.music.mode === 'silent'
        ? 'الموسيقى مقفولة: الشريط مش هيظهر خالص.'
        : 'النغمة بتتولّد في المتصفح، مفيش ملف صوت بيتحمّل. الضيف بيدوس على الشريط عشان يسمعها.';
      g2.appendChild(st);
      holder.appendChild(g2);
      body.lastChild.textContent = state.doc.music && state.doc.music.mode === 'silent' ? 'رجّع الموسيقى' : 'من غير موسيقى';
    }
  }

  /* ---------- colours ---------- */
  function sheetColors(body) {
    var p = document.createElement('p');
    p.className = 'ed-hint';
    p.textContent = 'اللون بيمشي على الدعوة كلها: الإطار، الأسماء، الأزرار، الفواصل، والنغمة الذهبية.';
    body.appendChild(p);
    var grid = document.createElement('div');
    grid.className = 'ed-pals';
    PALS.forEach(function (pal) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-pal';
      var cur = (state.doc.theme && state.doc.theme.colors) || {};
      b.setAttribute('aria-pressed', cur.accent && cur.accent.toLowerCase() === pal.c.accent.toLowerCase() ? 'true' : 'false');
      var dots = '<span class="ed-dots"><i style="background:' + pal.c.bg + '"></i><i style="background:' +
        pal.c.surface + '"></i><i style="background:' + pal.c.accent + '"></i></span>';
      b.innerHTML = dots + '<span>' + pal.n + '</span>';
      b.addEventListener('click', function () {
        state.doc.theme = state.doc.theme || {};
        state.doc.theme.colors = D.clone(pal.c);
        touch(); sheetColorsBody();
      });
      grid.appendChild(b);
    });
    body.appendChild(grid);

    var holder = document.createElement('div');
    body.appendChild(holder);
    sheetColorsBody();

    function sheetColorsBody() {
      holder.innerHTML = '';
      var c = (state.doc.theme && state.doc.theme.colors) || {};
      var g = group('ضبط دقيق');
      var row = document.createElement('div');
      row.className = 'ed-row';
      [['accent', 'اللون الأساسي'], ['accent2', 'اللون الفاتح'], ['bg', 'الخلفية الغامقة'], ['surface', 'الخلفية الفاتحة']].forEach(function (k) {
        var w = document.createElement('div');
        w.className = 'ed-field';
        var l = document.createElement('label'); l.textContent = k[1];
        var i = document.createElement('input');
        i.type = 'color'; i.value = c[k[0]] || '#C8A24A';
        i.style.height = '38px'; i.style.padding = '2px';
        i.addEventListener('input', function () {
          state.doc.theme = state.doc.theme || {};
          state.doc.theme.colors = state.doc.theme.colors || {};
          state.doc.theme.colors[k[0]] = i.value;
          touch();
        });
        w.appendChild(l); w.appendChild(i); row.appendChild(w);
      });
      g.appendChild(row);
      holder.appendChild(g);
    }
  }

  /* ---------- her own photo: one photo, downscaled, hard budget ---------- */
  var PHOTO_MAX_BYTES = 38000;
  function shrinkPhoto(file, done) {
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var steps = [[760, .68], [760, .55], [640, .5], [560, .45], [480, .4]], i = 0;
        (function attempt() {
          var long = Math.max(img.width, img.height);
          var sc = Math.min(1, steps[i][0] / long);
          var w = Math.round(img.width * sc), h = Math.round(img.height * sc);
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          var url = cv.toDataURL('image/jpeg', steps[i][1]);
          var bytes = Math.round((url.length - 23) * 3 / 4);
          if (bytes <= PHOTO_MAX_BYTES || i === steps.length - 1) done(url, Math.round(bytes / 1024), bytes <= PHOTO_MAX_BYTES);
          else { i++; attempt(); }
        })();
      };
      img.onerror = function () { done(null, 0, false); };
      img.src = fr.result;
    };
    fr.onerror = function () { done(null, 0, false); };
    fr.readAsDataURL(file);
  }

  /* ---------- save ---------- */
  function sheetSave(body) {
    var g = group('ابعتي دعوتك');
    var ta = document.createElement('textarea');
    ta.className = 'ed-link'; ta.readOnly = true; ta.value = '…';
    ta.hidden = true;                       /* اللينك الطويل مش بنوريه للعميلة */
    g.appendChild(ta);

    /* رسالة واتساب جاهزة بالعربي: المناسبة والأسماء وبعدها اللينك */
    function shareMsg() {
      var d = state.doc || {}, c = d.couple || {};
      var n = [c.groom && c.groom.ar, c.bride && c.bride.ar].filter(Boolean).join(' و ');
      var occ = (state.occ && state.occ.nameAr) || (d.event && d.event.invitationTypeAr) || 'دعوة';
      var head = n ? (occ + ' ' + n) : occ;
      return head + ' — دي دعوتنا، مستنيينك ❤️\n' + ta.value;
    }
    var share = btn('شاركيها على واتساب', function () {
      if (!ta.value || ta.value === '…') { toast('استنى ثانية واللينك بيجهز'); return; }
      var url = 'https://wa.me/?text=' + encodeURIComponent(shareMsg());
      try { window.open(url, '_blank'); } catch (e) { location.href = url; }
    }, 'ed-btn--solid ed-btn--wide');
    g.appendChild(share);

    var row = document.createElement('div');
    row.className = 'ed-row';
    row.style.marginTop = '8px';
    row.appendChild(btn('اعرضي الدعوة', function () { if (ta.value) window.open(ta.value, '_blank'); }));

    /* خيارات تانية: النسخ واللينك نفسه لمين عايز تشوفه */
    var more = document.createElement('details');
    more.className = 'ed-more';
    more.style.cssText = 'flex:1;min-width:0';
    var sum = document.createElement('summary');
    sum.textContent = 'خيارات تانية';
    sum.style.cssText = 'cursor:pointer;font-size:13px;opacity:.75;padding:10px 2px;list-style:none';
    more.appendChild(sum);
    var box = document.createElement('div');
    box.style.marginTop = '8px';
    box.appendChild(btn('انسخي اللينك', function () {
      ta.select();
      if (navigator.clipboard) navigator.clipboard.writeText(ta.value).then(function () { toast('اتنسخ'); }, fallback);
      else fallback();
      function fallback() { try { document.execCommand('copy'); toast('اتنسخ'); } catch (e) { toast('اختاري اللينك وانسخيه'); } }
    }));
    var ta2 = document.createElement('textarea');
    ta2.className = 'ed-link'; ta2.readOnly = true; ta2.value = '…';
    ta2.style.marginTop = '8px';
    box.appendChild(ta2);
    more.appendChild(box);
    row.appendChild(more);
    g.appendChild(row);

    var note = document.createElement('p');
    note.className = 'ed-note';
    note.textContent = 'اللينك هو الدعوة نفسها، وكل تعديل بتعمليه بيبقى جواه. ابعتيها لنفسك على واتساب كنسخة.';
    g.appendChild(note);
    body.appendChild(g);

    var g2 = group('نسخة على الجهاز');
    g2.appendChild(btn('نزّل ملف الدعوة', function () {
      var blob = new Blob([JSON.stringify(state.doc, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'invitation-' + (state.doc.id || 'copy') + '.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    }, 'ed-btn--wide'));
    var n2 = document.createElement('p');
    n2.className = 'ed-note';
    n2.textContent = 'الملف ده نسخة احتياطية. لو المتصفح اتمسح، ارجّعه من نفس الشاشة.';
    g2.appendChild(n2);
    body.appendChild(g2);

    var g3 = group('السعر');
    if (window.OM_PRICING) {
      var occId = (state.occ && state.occ.id) || (state.doc && state.doc.occasion);
      var priceTxt = window.OM_PRICING.priceText(occId);
      var line = document.createElement('p');
      line.className = 'ed-note';
      line.style.cssText = 'font-size:13.5px;line-height:1.9;margin:0 0 6px';
      var free5 = window.OM_PRICING.model === 'after5';
      line.innerHTML = (priceTxt
        ? (free5
            ? 'مجانًا لحد أول ' + window.OM_PRICING.arNum(window.OM_PRICING.freeReplies) + ' ردود، وبعدها <b style="color:#F0DCA2">' + priceTxt + '</b> مرة واحدة للمناسبة. '
            : '<b style="color:#F0DCA2">' + priceTxt + '</b> مرة واحدة للمناسبة. ')
        : '') + window.OM_PRICING.ruleShort();
      g3.appendChild(line);
      var rule = document.createElement('p');
      rule.className = 'ed-note';
      rule.textContent = window.OM_PRICING.rule();
      g3.appendChild(rule);
      body.appendChild(g3);
    }

    D.encode(state.doc).then(function (packed) {
      var base = KIT + 'templates/' + tplId() + '/index.html';
      var link = base + '#d=' + packed;
      ta.value = link;
      if (ta2) ta2.value = link;
      var size = document.createElement('p');
      size.className = 'ed-note'; size.style.cssText = 'margin-top:8px';
      if (link.length > 60000) { size.style.color = '#B3261E'; size.textContent = 'اللينك بقى ' + Math.round(link.length / 1024) + ' كيلو، وواتساب ممكن يقطعه. شيل صورتك أو صغرها.'; }
      else if (link.length > 30000) { size.textContent = 'اللينك ' + Math.round(link.length / 1024) + ' كيلو. بيمشي على واتساب، بس متزوديش صور.'; }
      else { size.textContent = 'اللينك ' + Math.round(link.length / 1024) + ' كيلو. تمام.'; }
      g.appendChild(size);
    });
  }
  window.__edSheetSave = sheetSave;

  /* ---------- text and ideas ---------- */
  var MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function setDate(iso) {
    var dt = new Date(iso);
    if (isNaN(dt)) return;
    state.doc.event.dateISO = iso;
    state.doc.event.dateAr = DAYS_AR[dt.getDay()] + ' ' + arNum(dt.getDate()) + ' ' + MONTHS_AR[dt.getMonth()] + ' ' + arNum(dt.getFullYear());
    state.doc.event.dateEn = DAYS_EN[dt.getDay()] + ' · ' + dt.getDate() + ' ' + MONTHS_EN[dt.getMonth()] + ' ' + dt.getFullYear();
    state.doc.event.dateShort = pad2(dt.getDate()) + ' · ' + pad2(dt.getMonth() + 1) + ' · ' + dt.getFullYear();
    touch();
  }

  /* The text sheet is a list, not one long scroll.
     Two reasons: 80 fields in one scroller is unusable on a phone, and the
     content grew to ~8300px, past what the browser can paint as one layer -
     which is why the sheet went blank while she was typing. One section opens
     at a time now, so the sheet body stays a few hundred pixels tall. */
  function sheetText(body, initial) {
    var view = initial ? 'sec:' + initial : null;   // null = the list; otherwise the section being edited
    renderText();

    function renderText() {
      body.innerHTML = '';
      body.scrollTop = 0;
      var sh = document.getElementById('ed-sheet');
      if (sh) sh.scrollTop = 0;
      if (view) renderEditor(view); else renderList();
    }

    function renderList() {
      var intro = document.createElement('p');
      intro.className = 'ed-hint';
      intro.textContent = 'اختاري اللي عايزة تعدليه. الأقسام دي هي اللي الضيف بيشوفها، وبالترتيب اللي تحت ده.';
      body.appendChild(intro);

      body.appendChild(navRow('أسماء العروسين', [get('couple.groom.ar'), get('couple.bride.ar')].filter(Boolean).join(' و '),
        function () { view = 'names'; renderText(); }));
      body.appendChild(navRow('التاريخ والمكان', [(state.doc.event || {}).dateAr, (state.doc.venue || {}).nameAr].filter(Boolean).join(' · '),
        function () { view = 'when'; renderText(); }));

      (state.doc.layout || []).forEach(function (id, i) {
        body.appendChild(navRow(SEC[id] || id, sectionSummary(id),
          function () { view = 'sec:' + id; renderText(); }));
      });

      /* add an idea */
      var missing = ADDABLE.filter(function (id) { return (state.doc.layout || []).indexOf(id) < 0; });
      if (missing.length) {
        var g2 = group('ضيف فكرة');
        var r3 = document.createElement('div'); r3.className = 'ed-row'; r3.style.flexWrap = 'wrap';
        missing.forEach(function (id) {
          var b = btn('+ ' + (SEC[id] || id), function () {
            seed(id);
            state.doc.layout.push(id); touch(); renderText(); toast('اتضاف ' + (SEC[id] || id));
          });
          b.style.flex = '1 1 45%';
          r3.appendChild(b);
        });
        g2.appendChild(r3);
        body.appendChild(g2);
      }
    }

    function renderEditor(key) {
      var head = document.createElement('div');
      head.className = 'ed-editor-head';
      var back = btn('‹ كل الأقسام', function () { view = null; renderText(); }, 'ed-back');
      head.appendChild(back);
      body.appendChild(head);

      if (key === 'names') {
        body.appendChild(namesGroup());
      } else if (key === 'when') {
        body.appendChild(whenGroup());
      } else {
        var id = key.replace(/^sec:/, '');
        var g = group(SEC[id] || id);
        buildSection(g, id);
        body.appendChild(g);
        body.appendChild(orderGroup(id));
      }
    }

    /* reorder and remove belong to the section itself, not to the list:
       one set of big buttons instead of a strip of tiny ones on every line */
    function orderGroup(id) {
      var g = group('ترتيب القسم');
      var row = document.createElement('div');
      row.className = 'ed-row';
      var i = function () { return (state.doc.layout || []).indexOf(id); };
      row.appendChild(btn('↑ فوق', function () { move(i(), -1); }, 'ed-btn'));
      row.appendChild(btn('↓ تحت', function () { move(i(), 1); }, 'ed-btn'));
      g.appendChild(row);
      g.appendChild(btn('✕ احذف القسم', function () {
        state.doc.layout.splice(i(), 1);
        view = null; touch(); renderText();
        toast('اتشال — تقدر ترجّعه من «ضيف فكرة»');
      }, 'ed-btn ed-btn--wide'));
      return g;
    }

    /* one line per section: what it says now, and a way in */
    function navRow(title, sub, fn, tools) {
      var row = document.createElement('div');
      row.className = 'ed-nav-row';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ed-nav';
      var t = document.createElement('span');
      t.className = 'ed-nav-t'; t.textContent = title;
      b.appendChild(t);
      if (sub) {
        var s = document.createElement('span');
        s.className = 'ed-nav-s'; s.textContent = sub;
        b.appendChild(s);
      }
      var c = document.createElement('b');
      c.textContent = '‹';
      b.appendChild(c);
      b.addEventListener('click', fn);
      row.appendChild(b);
      if (tools) row.appendChild(tools);
      return row;
    }

    function sectionSummary(id) {
      var d = state.doc;
      if (id === 'cover') return get('copy.greetingAr') || '';
      if (id === 'names') return get('copy.honorAr') || '';
      if (id === 'details') return [get('venue.nameAr'), get('event.dateAr')].filter(Boolean).join(' · ');
      if (id === 'countdown') return get('copy.countdownTitleAr') || '';
      if (id === 'schedule') return (d.schedule || []).map(function (s) { return s.titleAr; }).filter(Boolean).join(' · ');
      if (id === 'photos') return (d.photos || []).length + ' صورة';
      if (id === 'story') return (d.story && d.story.titleAr) || '';
      if (id === 'gifts') return get('gifts.instapay') || 'لسه فاضي — مش بيظهر';
      if (id === 'verse') return (d.verse && d.verse.sourceAr) || '';
      if (id === 'guestinfo') return (d.guestInfo && d.guestInfo.titleAr) || '';
      if (id === 'rsvp') return get('rsvp.titleAr') || '';
      return '';
    }

    function namesGroup() {
      var gn = group('الأسماء');
      var r1 = document.createElement('div'); r1.className = 'ed-row';
      var w1 = document.createElement('div'); w1.style.flex = '1';
      w1.appendChild(field('العريس / صاحب المناسبة (عربي)', 'couple.groom.ar'));
      r1.appendChild(w1);
      var w2 = document.createElement('div'); w2.style.flex = '1';
      w2.appendChild(field('English', 'couple.groom.en', { ltr: true }));
      r1.appendChild(w2);
      gn.appendChild(r1);
      var r2 = document.createElement('div'); r2.className = 'ed-row';
      var w3 = document.createElement('div'); w3.style.flex = '1';
      w3.appendChild(field('العروسة (سيبها فاضية لو مش عروسين)', 'couple.bride.ar'));
      r2.appendChild(w3);
      var w4 = document.createElement('div'); w4.style.flex = '1';
      w4.appendChild(field('English', 'couple.bride.en', { ltr: true }));
      r2.appendChild(w4);
      gn.appendChild(r2);
      gn.appendChild(field('الحروف اللي على الخاتم أو المونوجرام', 'couple.monogram', { ph: 'A&S' }));
      return gn;
    }

    function whenGroup() {
      var dt = group('الموعد والمكان');
      var ev = state.doc.event || (state.doc.event = {});
      var cur = new Date(ev.dateISO || Date.now());
      var row = document.createElement('div'); row.className = 'ed-row';
      var dW = document.createElement('div'); dW.className = 'ed-field';
      dW.innerHTML = '<label>التاريخ</label>';
      var dIn = document.createElement('input'); dIn.type = 'date';
      dIn.value = pad2(cur.getFullYear()) === '00' ? '' : cur.getFullYear() + '-' + pad2(cur.getMonth() + 1) + '-' + pad2(cur.getDate());
      dIn.style.direction = 'ltr';
      dW.appendChild(dIn); row.appendChild(dW);
      var tW = document.createElement('div'); tW.className = 'ed-field';
      tW.innerHTML = '<label>الساعة</label>';
      var tIn = document.createElement('input'); tIn.type = 'time'; tIn.value = pad2(cur.getHours()) + ':' + pad2(cur.getMinutes());
      tIn.style.direction = 'ltr';
      tW.appendChild(tIn); row.appendChild(tW);
      dt.appendChild(row);
      function reDate() {
        var d = dIn.value || '2027-05-21', t = tIn.value || '19:00';
        setDate(d + 'T' + t + ':00+02:00');
        renderText();
      }
      dIn.addEventListener('change', reDate);
      tIn.addEventListener('change', reDate);
      dt.appendChild(field('التاريخ بالعربي (بيتكتب لوحده من التاريخ فوق)', 'event.dateAr'));
      dt.appendChild(field('سطر الوقت (زي: استقبال ٧ · بداية ٨:٣٠)', 'event.timeAr'));
      dt.appendChild(field('المكان', 'venue.nameAr'));
      dt.appendChild(field('العنوان', 'venue.addressAr'));
      dt.appendChild(field('لينك الخريطة', 'venue.mapUrl', { ltr: true }));
      return dt;
    }

    function seed(id) {
      var d = state.doc;
      if (id === 'verse' && !(d.verse && d.verse.textAr)) {
        d.verse = { textAr: '﴿ وَجَعَلَ بَيْنَكُم مَّوَدَّةً وَرَحْمَةً ﴾', sourceAr: 'سورة الروم · الآية ٢١' };
      }
      if (id === 'story' && !d.story) {
        d.story = { titleAr: 'حكايتنا', introAr: 'كل حكاية ليها بداية.', milestones: [{ date: '', titleAr: 'أول مرة', textAr: '' }] };
      }
      if (id === 'guestinfo' && !d.guestInfo) {
        d.guestInfo = { titleAr: 'معلومات للضيوف', items: [{ icon: 'clock', titleAr: 'الميعاد', textAr: '' }] };
      }
      if (id === 'schedule' && !(d.schedule && d.schedule.length)) {
        d.schedule = [{ time: '', titleAr: 'استقبال', noteAr: '' }];
      }
      if (id === 'photos' && !(d.photos && d.photos.length)) {
        d.photos = [{ src: KIT + 'photos/01.jpg', alt: 'صورة', focus: [50, 1.45] }];
      }
    }

    function move(i, dir) {
      var l = state.doc.layout, j = i + dir;
      if (j < 0 || j >= l.length) return;
      var x = l[i]; l[i] = l[j]; l[j] = x;
      touch(); renderText();
    }

    function buildSection(g, id) {
      var d = state.doc;
      if (id === 'cover') {
        g.appendChild(field('السطر الصغير فوق', 'copy.greetingAr'));
        g.appendChild(field('سطر الدعوة', 'copy.inviteLineAr', { area: true }));
        g.appendChild(field('نص الزر', 'copy.openCtaAr'));
        g.appendChild(field('تحت الزر', 'copy.scrollHintAr'));
        g.appendChild(field('الكلمة الإنجليزية الصغيرة على الكارت', 'event.invitationTypeEn', { ltr: true }));
      } else if (id === 'names') {
        g.appendChild(field('السطر اللي فوق الأسماء', 'copy.honorAr'));
      } else if (id === 'details') {
        g.appendChild(field('عنوان القسم', 'copy.detailsTitleAr'));
        g.appendChild(field('كلمة الزمان', 'copy.timeLabelAr'));
        g.appendChild(field('كلمة المكان', 'copy.venueLabelAr'));
        g.appendChild(field('نص زر الخريطة', 'copy.mapCtaAr'));
      } else if (id === 'countdown') {
        g.appendChild(field('عنوان القسم', 'copy.countdownTitleAr'));
        g.appendChild(field('السطر تحت العد', 'copy.countdownNoteAr', { area: true }));
      } else if (id === 'schedule') {
        g.appendChild(field('عنوان القسم', 'copy.scheduleTitleAr'));
        (d.schedule || []).forEach(function (it, i) {
          var sub = document.createElement('div');
          sub.className = 'ed-group'; sub.style.background = 'rgba(200,162,74,.05)';
          var h = document.createElement('h3');
          h.textContent = 'فقرة ' + (i + 1);
          var tw = document.createElement('span'); tw.className = 'ed-tools';
          tw.appendChild(mini('✕', function () { d.schedule.splice(i, 1); touch(); renderText(); }));
          h.appendChild(tw); sub.appendChild(h);
          var r = document.createElement('div'); r.className = 'ed-row';
          var a = document.createElement('div'); a.style.flex = '0 0 90px';
          a.appendChild(field('الساعة', 'schedule.' + i + '.time', { ltr: true }));
          r.appendChild(a);
          var b = document.createElement('div'); b.style.flex = '1';
          b.appendChild(field('العنوان', 'schedule.' + i + '.titleAr'));
          r.appendChild(b);
          sub.appendChild(r);
          sub.appendChild(field('سطر صغير', 'schedule.' + i + '.noteAr'));
          g.appendChild(sub);
        });
        g.appendChild(btn('+ ضيف فقرة', function () {
          d.schedule = d.schedule || [];
          d.schedule.push({ time: '', titleAr: '', noteAr: '' });
          touch(); renderText();
        }, 'ed-add'));
      } else if (id === 'gifts') {
        g.appendChild(field('إنستاباي بتاعكم', 'gifts.instapay', { ltr: true }));
        var gn = document.createElement('p');
        gn.className = 'ed-note';
        gn.textContent = 'اكتبي عنوان إنستاباي اللي الضيوف يحوّلوا عليه. لو سبتيه فاضي، قسم الهدايا مش بيظهر خالص في الدعوة.';
        g.appendChild(gn);
      } else if (id === 'photos') {
        g.appendChild(field('عنوان القسم', 'copy.photosTitleAr'));
        (d.photos || []).forEach(function (ph, i) {
          var sub = document.createElement('div');
          sub.className = 'ed-group'; sub.style.background = 'rgba(200,162,74,.05)';
          var h = document.createElement('h3');
          h.textContent = 'صورة ' + (i + 1);
          var tw = document.createElement('span'); tw.className = 'ed-tools';
          tw.appendChild(mini('✕', function () { d.photos.splice(i, 1); touch(); renderText(); }));
          h.appendChild(tw); sub.appendChild(h);
          var sel = document.createElement('div'); sel.className = 'ed-field';
          sel.innerHTML = '<label>الصورة</label>';
          var s = document.createElement('select');
          ['01', '02', '03', '04', '05', '06'].forEach(function (n) {
            var o = document.createElement('option');
            o.value = KIT + 'photos/' + n + '.jpg'; o.textContent = 'صورة ' + n;
            if ((ph.src || '').indexOf(n + '.jpg') > -1) o.selected = true;
            s.appendChild(o);
          });
          s.addEventListener('change', function () { ph.src = s.value; touch(); });
          sel.appendChild(s); sub.appendChild(sel);
          var pl = document.createElement('div'); pl.className = 'ed-field';
          pl.innerHTML = '<label>الصورة دي تتحط فين؟</label>';
          var ps = document.createElement('select');
          var o0 = document.createElement('option');
          o0.value = 'album'; o0.textContent = 'في الألبوم';
          ps.appendChild(o0);
          (state.doc.layout || []).forEach(function (id) {
            if (id === 'photos') return;
            var o = document.createElement('option');
            o.value = 'inline:' + id;
            o.textContent = 'صورة كبيرة بعد: ' + (SEC[id] || id);
            ps.appendChild(o);
          });
          ps.value = (ph.where === 'inline' && ph.after) ? 'inline:' + ph.after : 'album';
          ps.addEventListener('change', function () {
            if (ps.value === 'album') { delete ph.where; delete ph.after; }
            else { ph.where = 'inline'; ph.after = ps.value.split(':')[1]; }
            touch();
            toast('الصورة هتتحط ' + (ps.value === 'album' ? 'في الألبوم' : 'بعد القسم اللي اخترتيه'));
          });
          pl.appendChild(ps); sub.appendChild(pl);
          var fz = document.createElement('div'); fz.className = 'ed-field';
          fz.innerHTML = '<label>الاقتراب من الوش (تكبير الصورة)</label>';
          var rg = document.createElement('input');
          rg.type = 'range'; rg.min = '1'; rg.max = '2.2'; rg.step = '.05';
          rg.value = (ph.focus && ph.focus[1]) || 1.45;
          rg.addEventListener('input', function () {
            ph.focus = [ph.focus && ph.focus[0] || 50, parseFloat(rg.value)]; touch();
          });
          fz.appendChild(rg); sub.appendChild(fz);
          g.appendChild(sub);
        });
        var own = document.createElement('div'); own.className = 'ed-field';
        own.style.cssText = 'margin-top:10px;padding-top:10px;border-top:1px solid rgba(0,0,0,.12)';
        own.innerHTML = '<label>صورتك انت (صورة واحدة بس تدخل اللينك)</label>';
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*';
        inp.style.cssText = 'width:100%;font:12px/1.6 system-ui;color:inherit';
        inp.addEventListener('change', function () {
          var f = inp.files && inp.files[0];
          if (!f) return;
          toast('بنجهز صورتك…');
          shrinkPhoto(f, function (url, kb, ok) {
            if (!url) { toast('الصورة دي مش راضية تتقرا، جربي صورة تانية'); return; }
            d.photos = d.photos || [];
            if (!d.photos.length) d.photos.push({ src: url, alt: 'صورة', focus: [50, 1.45] });
            else d.photos[0].src = url;
            d.photos[0].own = true;
            touch(); renderText();
            toast((ok ? 'صورتك دخلت — ' : 'صورتك دخلت على أضيق حجم — ') + kb + ' كيلو');
          });
        });
        own.appendChild(inp);
        var note = document.createElement('p');
        note.className = 'ed-note'; note.style.marginTop = '6px';
        note.textContent = 'صورة واحدة بس تقدر تمشي في اللينك، والألبوم لسه صور جاهزة.';
        own.appendChild(note);
        g.appendChild(own);

        g.appendChild(btn('+ ضيف صورة', function () {
          d.photos = d.photos || [];
          d.photos.push({ src: KIT + 'photos/0' + (d.photos.length % 6 + 1) + '.jpg', alt: 'صورة', focus: [50, 1.45] });
          touch(); renderText();
        }, 'ed-add'));
      } else if (id === 'story') {
        d.story = d.story || { titleAr: '', introAr: '', milestones: [] };
        g.appendChild(field('عنوان القسم', 'story.titleAr'));
        g.appendChild(field('المقدمة', 'story.introAr', { area: true }));
        (d.story.milestones || []).forEach(function (m, i) {
          var sub = document.createElement('div');
          sub.className = 'ed-group'; sub.style.background = 'rgba(200,162,74,.05)';
          var h = document.createElement('h3');
          h.textContent = 'محطة ' + (i + 1);
          var tw = document.createElement('span'); tw.className = 'ed-tools';
          tw.appendChild(mini('✕', function () { d.story.milestones.splice(i, 1); touch(); renderText(); }));
          h.appendChild(tw); sub.appendChild(h);
          var r = document.createElement('div'); r.className = 'ed-row';
          var a = document.createElement('div'); a.style.flex = '0 0 90px';
          a.appendChild(field('السنة', 'story.milestones.' + i + '.date'));
          r.appendChild(a);
          var b = document.createElement('div'); b.style.flex = '1';
          b.appendChild(field('العنوان', 'story.milestones.' + i + '.titleAr'));
          r.appendChild(b);
          sub.appendChild(r);
          sub.appendChild(field('الكلام', 'story.milestones.' + i + '.textAr', { area: true }));
          g.appendChild(sub);
        });
        g.appendChild(btn('+ ضيف محطة', function () {
          d.story.milestones = d.story.milestones || [];
          d.story.milestones.push({ date: '', titleAr: '', textAr: '' });
          touch(); renderText();
        }, 'ed-add'));
      } else if (id === 'verse') {
        d.verse = d.verse || { textAr: '', sourceAr: '' };
        g.appendChild(field('الآية أو الاقتباس', 'verse.textAr', { area: true }));
        g.appendChild(field('المصدر', 'verse.sourceAr'));
      } else if (id === 'guestinfo') {
        d.guestInfo = d.guestInfo || { titleAr: '', items: [] };
        g.appendChild(field('عنوان القسم', 'guestInfo.titleAr'));
        (d.guestInfo.items || []).forEach(function (it, i) {
          var sub = document.createElement('div');
          sub.className = 'ed-group'; sub.style.background = 'rgba(200,162,74,.05)';
          var h = document.createElement('h3');
          h.textContent = 'معلومة ' + (i + 1);
          var tw = document.createElement('span'); tw.className = 'ed-tools';
          tw.appendChild(mini('✕', function () { d.guestInfo.items.splice(i, 1); touch(); renderText(); }));
          h.appendChild(tw); sub.appendChild(h);
          var sel = document.createElement('div'); sel.className = 'ed-field';
          sel.innerHTML = '<label>العلامة</label>';
          var s = document.createElement('select');
          [['dress', 'لبس'], ['parking', 'باركينج'], ['gift', 'هدية'], ['clock', 'وقت'], ['camera', 'تصوير'], ['cake', 'تورتة'], ['ring', 'خاتم'], ['people', 'ناس']].forEach(function (o) {
            var op = document.createElement('option');
            op.value = o[0]; op.textContent = o[1];
            if (it.icon === o[0]) op.selected = true;
            s.appendChild(op);
          });
          s.addEventListener('change', function () { it.icon = s.value; touch(); });
          sel.appendChild(s); sub.appendChild(sel);
          sub.appendChild(field('العنوان', 'guestInfo.items.' + i + '.titleAr'));
          sub.appendChild(field('الكلام', 'guestInfo.items.' + i + '.textAr', { area: true }));
          g.appendChild(sub);
        });
        g.appendChild(btn('+ ضيف معلومة', function () {
          d.guestInfo.items = d.guestInfo.items || [];
          d.guestInfo.items.push({ icon: 'clock', titleAr: '', textAr: '' });
          touch(); renderText();
        }, 'ed-add'));
      } else if (id === 'rsvp') {
        g.appendChild(field('عنوان القسم', 'copy.rsvpTitleAr'));
        g.appendChild(field('السؤال', 'copy.attendQAr'));
        var r = document.createElement('div'); r.className = 'ed-row';
        var a = document.createElement('div'); a.style.flex = '1';
        a.appendChild(field('زر الإيجاب', 'copy.yesAr'));
        r.appendChild(a);
        var b = document.createElement('div'); b.style.flex = '1';
        b.appendChild(field('زر الاعتذار', 'copy.noAr'));
        r.appendChild(b);
        g.appendChild(r);
        g.appendChild(field('نص زر الإرسال', 'copy.submitAr'));
        g.appendChild(field('رسالة الشكر', 'copy.thanksYesAr', { area: true }));
        g.appendChild(field('رسالة الاعتذار', 'copy.thanksNoAr', { area: true }));
        g.appendChild(field('رقم واتساب للتأكيد (اختياري)', 'rsvp.whatsapp', { ltr: true, ph: '201012345678' }));
        g.appendChild(field('إيميل التواصل للضيوف (اختياري)', 'couple.contactEmail', { ltr: true, ph: 'name@example.com' }));
        var ce = document.createElement('p');
        ce.className = 'ed-note';
        ce.textContent = 'لو كتبتيه، بيظهر سطر تواصل صغير في آخر الدعوة تحت الأسماء. لو سبتيه فاضي، السطر مش بيظهر خالص.';
        g.appendChild(ce);
        g.appendChild(field('أقصى عدد أفراد', 'rsvp.maxGuests', { type: 'number' }));
      }
    }
  }

  /* ---------- the three free opens, then the lock ---------- */
  /* ---------- the free-open gate: built, tested, and OFF ----------
     Turn it on by setting enabled to true (or by opening the editor with ?gate=1).
     freeOpens is how many times she may open the editor before the lock appears. */
  /* رقم الدفع الحقيقي في إعدادات الموقع (public.settings) ومش بيتكتب في الريبو.
     لو فاضي، الشاشة بتخفي الرقم وبتقول للعميلة تكلم الدعم. */
  var GATE = { enabled: false, freeOpens: 3, priceAr: '', payNumber: '' };
  if (location.search.indexOf('gate=1') > -1) GATE.enabled = true;

  var OPEN_KEY = 'inv:opens', PAID_KEY = 'inv:paid';
  var PRICE_AR = GATE.priceAr;
  var PAY_NUMBER = GATE.payNumber;

  function bumpOpens() {
    var n = 0;
    try { n = (+localStorage.getItem(OPEN_KEY) || 0) + 1; localStorage.setItem(OPEN_KEY, n); } catch (e) { }
    return n;
  }
  function isPaid() { try { return localStorage.getItem(PAID_KEY) === '1'; } catch (e) { return false; } }
  function unlockCode(id) {
    var h = 2166136261 >>> 0, s2 = String(id || 'invite') + 'OM2027', i;
    for (i = 0; i < s2.length; i++) { h ^= s2.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(36).toUpperCase().slice(-6);
  }

  function showLock(doc) {
    var box = $('#ed-start');
    box.hidden = false;
    $('#ed-bar').hidden = true;
    var wrap = document.createElement('div');
    wrap.className = 'ed-lock';
    wrap.innerHTML =
      '<div class="ed-lock-kicker">OUR MEMORIES</div>' +
      '<h2>خلصت الـ' + GATE.freeOpens + ' مرات المجانية</h2>' +
      '<p>دعوتك محفوظة زي ما هي. عشان تفتحها وتاخد اللينك النهائي، الدعوة بـ <b>' + PRICE_AR + '</b>:</p>' +
      '<ul class="ed-lock-list">' +
      '<li>لينك واحد تشيليه على واتساب</li>' +
      '<li>تعديلات لحد يوم الفرح</li>' +
      '<li>ردود الضيوف توصل على واتسابك</li></ul>' +
      '<div class="ed-lock-pay">' +
      (PAY_NUMBER ? '<span>فودافون كاش أو إنستاباي</span><b dir="ltr">' + PAY_NUMBER + '</b></div>' : '<span>الدفع بيتم من صفحة الطلب</span>') +
      '<a class="ed-start-cta" id="ed-lock-wa" target="_blank" rel="noopener">بعد التحويل، ابعتيلنا على واتساب</a>' +
      '<div class="ed-lock-code"><label>عندك كود التفعيل؟</label>' +
      '<div class="ed-row"><input id="ed-code" type="text" dir="ltr" placeholder="XXXXXX">' +
      '<button class="ed-btn ed-btn--solid" id="ed-code-go">فعّلي</button></div>' +
      '<span class="ed-lock-err" id="ed-code-err"></span></div>' +
      '<p class="ed-lock-honest">العدّ محفوظ في المتصفح ده. لو مسحتي بيانات الموقع هيرجع من الأول، إحنا بنعتمد على كلمتك.</p>';
    box.innerHTML = '';
    box.appendChild(wrap);

    D.encode(doc || {}).then(function (packed) {
      var pub = KIT + 'templates/' + tplId() + '/index.html#d=' + packed;
      var msg = 'عايزة أفعّل دعوتي على OUR MEMORIES. اللينك: ' + pub;
      if (PAY_NUMBER) $('#ed-lock-wa').href = 'https://wa.me/2' + PAY_NUMBER.replace(/^0/, '') + '?text=' + encodeURIComponent(msg);
      else $('#ed-lock-wa').hidden = true;
    });

    $('#ed-code-go').addEventListener('click', function () {
      var v = ($('#ed-code').value || '').trim().toUpperCase();
      if (v && v === unlockCode(doc && doc.id)) {
        try { localStorage.setItem(PAID_KEY, '1'); } catch (e) { }
        box.hidden = true;
        $('#ed-bar').hidden = false;
        begin(doc || state.doc);
        toast('اتفتحت — بالتوفيق');
      } else {
        $('#ed-code-err').textContent = 'الكود مش مظبوط. راجعيه أو ابعتيلي على واتساب.';
      }
    });
  }

  /* ---------- boot ---------- */
  function showStart(resume, onResume) {
    $('#ed-start').hidden = false;
    $('#ed-bar').hidden = true;
    var grid = $('#ed-occs');
    grid.innerHTML = '';
    state.occasions.forEach(function (o) {
      var b = miniCard(o);
      b.addEventListener('click', function () { start(o); });
      grid.appendChild(b);
    });
    var begin = $('#ed-begin');
    if (begin) begin.onclick = function () {
      var y = grid.getBoundingClientRect().top + window.scrollY - 24;
      window.scrollTo({ top: y, behavior: 'smooth' });
    };
    var r = $('#ed-start-resume');
    r.hidden = !resume;
    r.onclick = onResume || function () { };
  }

  function start(o) {
    var d = D.fromOccasion(o, null);
    d.template = new URLSearchParams(location.search).get('t') || '01-burgundy-gold';
    d.id = 'inv-' + Date.now().toString(36);
    state.doc = d;
    state.tab = 'cover';
    $('#ed-start').hidden = true;
    $('#ed-bar').hidden = false;
    document.body.classList.add('ed');
    repaint(); D.save(d); pushHash();
    toast('اختارت ' + o.nameAr + ' — عدّل براحتك');
  }

  function begin(doc) {
    state.doc = doc;
    if (!doc.template) doc.template = new URLSearchParams(location.search).get('t') || '01-burgundy-gold';
    state.tab = (doc.layout && doc.layout[0]) || 'cover';
    $('#ed-start').hidden = true;
    $('#ed-bar').hidden = false;
    document.body.classList.add('ed');
    repaint();
  }

  function init() {
    fetch(KIT + 'data/occasions.json').then(function (r) { return r.json(); }).then(function (o) {
      state.occasions = o.occasions || o;
      var saved = D.load();
      D.fromHash().then(function (hd) {
        var opens = bumpOpens();
        var locked = GATE.enabled && opens > GATE.freeOpens && !isPaid();
        if (hd) {
          if (locked) { showLock(hd); return; }
          begin(hd); return;
        }
        if (locked) { showLock(saved || null); return; }
        var wantOcc = new URLSearchParams(location.search).get('occ');
        if (wantOcc) {
          var picked = state.occasions.filter(function (o) { return o.id === wantOcc; })[0];
          if (picked) { start(picked); return; }
        }
        showStart(!!saved, function () { begin(saved); });
      });
    }).catch(function () {
      /* never leave a blank screen: the start panel is static HTML, show it */
      var st = $('#ed-start');
      if (st) st.hidden = false;
      var inv = $('#invite');
      if (!inv || !inv.children.length) {
        var line = document.querySelector('.ed-hero-line');
        if (line) line.textContent = 'مش قادرين نحمّل المناسبات دلوقتي. جرّبي تحديث الصفحة.';
      }
    });
  }

  function addDesignChip() {
    var bar = $('#ed-bar');
    if (!bar || bar.querySelector('[data-sheet="design"]')) return;
    var c = document.createElement('button');
    c.type = 'button';
    c.className = 'ed-chip';
    c.dataset.sheet = 'design';
    c.innerHTML = '<i>\u25C8</i><b>Design</b><span>التصميم</span>';
    c.addEventListener('click', function () { openSheet('design'); });
    bar.insertBefore(c, bar.firstChild);
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.ed-chip').forEach(function (c) {
      c.addEventListener('click', function () { openSheet(c.dataset.sheet); });
    });
    addDesignChip();
    /* fail-safe: boot waits on a network fetch; if it stalls, show the start panel
       instead of leaving a blank screen (the panel is plain HTML and needs nothing) */
    setTimeout(function () {
      var st = $('#ed-start');
      if (!st || !st.hidden) return;
      var bar = $('#ed-bar');
      var inv = $('#invite');
      if ((!bar || bar.hidden) && (!inv || !inv.children.length)) st.hidden = false;
    }, 2500);
    $('#ed-close').addEventListener('click', closeSheet);
    $('#ed-veil').addEventListener('click', closeSheet);
    init();
  });
  window.__ed = { state: state, openSheet: openSheet, set: set, touch: touch, field: field, group: group, btn: btn, mini: mini, SEC: SEC, ADDABLE: ADDABLE, setTemplate: setTemplate, TEMPLATES: TEMPLATES, repaint: repaint, KIT: KIT };
})();
