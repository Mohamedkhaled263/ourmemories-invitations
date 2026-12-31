/* ============================================================
   Our Memories — library behaviour
   one card per design · colourways live inside the card
   filters · live preview · QR · colour switch
   ============================================================ */
(function () {
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[+d]; }); }

  var cards = [].slice.call(document.querySelectorAll('.card'));
  var countEl = document.querySelector('[data-count]');

  /* the price is never written here: it comes from the site's pricing.js,
     loaded with config.js so the numbers match the dashboard, the order page
     and the home page. if that file never arrives, no price is shown. */
  function pricing() { return window.OM_PRICING || null; }

  /* --- colourways. a design owns its colours; they are never separate designs --- */
  var SKINS = {
    anabi:     { name: 'عنابي', hex: '#4B0F1B', vars: '--env:#4B0F1B;--env-deep:#2C060E;--env-line:rgba(255,232,196,.16);--ink:#3A0B14;--ink-soft:#6B4A48;--paper:#F6EDDF;--paper-2:#EFE2CF;--gold:#B08A4B;--gold-soft:rgba(176,138,75,.42);--seal:#5E1119' },
    kohly:     { name: 'كحلي',  hex: '#182741', vars: '--env:#182741;--env-deep:#0B1424;--env-line:rgba(226,238,255,.16);--ink:#16233C;--ink-soft:#4E5A70;--paper:#F4EFE6;--paper-2:#EAE2D4;--gold:#B08A4B;--gold-soft:rgba(176,138,75,.42);--seal:#1C2C4C' },
    zomorrody: { name: 'زمردي', hex: '#12382C', vars: '--env:#12382C;--env-deep:#07201A;--env-line:rgba(224,245,232,.16);--ink:#10322A;--ink-soft:#4A6157;--paper:#F5EFE2;--paper-2:#EBE3D2;--gold:#B08A4B;--gold-soft:rgba(176,138,75,.42);--seal:#16443A' }
  };

  function skinOf(card) { return card.dataset.skin || 'anabi'; }
  function slugOf(card, skin) { return (card.dataset.design || 'dantel') + '-' + skin; }

  /* --- thumbnails are the real scene, scaled --- */
  function fitTiles() {
    cards.forEach(function (c) {
      var tile = c.querySelector('.tile');
      var inner = c.querySelector('.tile-scale');
      if (!tile || !inner) return;
      /* fill the tile edge to edge: no band of page colour around the envelope */
      var k = Math.max(tile.clientWidth / 390, tile.clientHeight / 392);
      var dx = (tile.clientWidth - 390 * k) / 2;
      var dy = (tile.clientHeight - 392 * k) / 2;
      inner.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')';
    });
  }
  fitTiles();
  window.addEventListener('resize', fitTiles);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTiles);

  /* --- paint a card in one of its colourways --- */
  function paintCard(card, skin) {
    var s = SKINS[skin];
    if (!s) return;
    card.dataset.skin = skin;
    card.dataset.slug = slugOf(card, skin);
    var inner = card.querySelector('.tile-scale');
    if (inner) {
      inner.setAttribute('data-skin', skin);
      inner.setAttribute('style', s.vars);
    }
    var tileEl = card.querySelector('.tile');
    if (tileEl) { tileEl.setAttribute('data-skin', skin); tileEl.setAttribute('style', s.vars); }
    var lbl = card.querySelector('[data-card-colour]');
    if (lbl) lbl.textContent = s.name;
    var open = card.querySelector('[data-open]');
    if (open) open.setAttribute('data-open', card.dataset.slug);
    card.querySelectorAll('.card-sw').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.sw === skin));
    });
    fitTiles();
  }

  cards.forEach(function (card) {
    card.querySelectorAll('.card-sw').forEach(function (b) {
      b.addEventListener('click', function () { paintCard(card, b.dataset.sw); });
    });
    paintCard(card, skinOf(card));
  });

  /* --- filter state --- */
  var state = { q: '', occ: null, colour: null, style: null };

  function apply() {
    var shown = 0;
    cards.forEach(function (c) {
      var ok = true;
      if (state.occ && c.dataset.occ.indexOf(state.occ) === -1) ok = false;
      if (state.colour && (c.dataset.colours || '').indexOf(state.colour) === -1) ok = false;
      if (state.style && c.dataset.style !== state.style) ok = false;
      if (state.q) {
        var hay = (c.dataset.name + ' ' + c.dataset.colours + ' ' + c.dataset.style + ' ' + c.dataset.occ).toLowerCase();
        if (hay.indexOf(state.q.toLowerCase()) === -1) ok = false;
      }
      c.hidden = !ok;
      if (ok) shown++;
    });
    if (countEl) {
      if (shown === 0) countEl.textContent = 'مفيش تصميم';
      else if (shown === 1) countEl.textContent = 'تصميم واحد';
      else if (shown === 2) countEl.textContent = 'تصميمان';
      else if (shown <= 10) countEl.textContent = ar(shown) + ' تصاميم';
      else countEl.textContent = ar(shown) + ' تصميم';
    }
    var grid = document.querySelector('.grid');
    if (grid) grid.classList.toggle('grid--single', shown === 1);
    if (countEl) countEl.classList.toggle('count--single', shown === 1);
    var empty = document.querySelector('[data-empty]');
    if (empty) empty.hidden = shown !== 0;
  }

  document.querySelectorAll('.chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var group = chip.dataset.group, val = chip.dataset.value;
      state[group] = (state[group] === val) ? null : val;
      document.querySelectorAll('.chip[data-group="' + group + '"]').forEach(function (c) {
        c.setAttribute('aria-pressed', String(c.dataset.value === state[group]));
      });
      apply();
    });
  });

  var search = document.querySelector('[data-search]');
  if (search) search.addEventListener('input', function () {
    state.q = search.value.trim();
    apply();
  });

  apply();

  /* the price file arrives after this script: repaint the open preview then */
  document.addEventListener('om-pricing-ready', function () {
    if (window.OM_PRICING && window.OM_PRICING.render) window.OM_PRICING.render(document);
    if (currentCard) paintModalPrice(currentCard);
  });

  /* --- preview modal --- */
  var modal = document.querySelector('[data-modal]');
  var frame = modal && modal.querySelector('iframe');
  var currentCard = null;

  function absUrl(slug) {
    return new URL('d/' + slug + '.html', location.href).href;
  }
  function showUrl(slug) {
    var u = new URL(absUrl(slug));
    var local = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/.test(u.hostname);
    return local ? '\u2026' + u.pathname : u.href;
  }

  function makeQR(url) {
    var box = modal.querySelector('[data-qr]');
    if (!box || typeof qrcode === 'undefined') return;
    try {
      var qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
    } catch (e) { box.textContent = ''; }
  }

  function paintModalPrice(card) {
    if (!modal || !card) return;
    var priceEl = modal.querySelector('[data-m-price]');
    if (!priceEl) return;
    var P = pricing();
    var occ = card.dataset.occasion;
    var name = (occ && P && P.occasions) ? (P.occasions.filter(function (o) { return o.id === occ; })[0] || {}).ar : null;
    var ptxt = (occ && P && P.priceText) ? P.priceText(occ) : '';
    priceEl.textContent = (name && ptxt) ? name + ' — ' + ptxt : '';
  }

  function paintModal(card) {
    var skin = skinOf(card);
    var s = SKINS[skin];
    modal.querySelector('[data-m-name]').textContent = card.dataset.name + ' — ' + s.name;
    var names = Object.keys(SKINS).map(function (k) { return SKINS[k].name; }).join(' / ');
    modal.querySelector('[data-m-sub]').textContent = ar(Object.keys(SKINS).length) + ' ألوان · ' + names;
    modal.querySelector('[data-m-url]').textContent = showUrl(card.dataset.slug);
    modal.querySelectorAll('[data-sw]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.sw === skin));
    });
    paintModalPrice(card);
    var phone = modal.querySelector('.phone');
    if (phone) phone.style.setProperty('--bezel', s.hex);
    makeQR(absUrl(card.dataset.slug));
  }

  function open(card) {
    if (!card || !modal) return;
    currentCard = card;
    modal.classList.add('is-on');
    document.body.style.overflow = 'hidden';
    paintModal(card);

    if (frame) {
      frame.src = 'd/' + card.dataset.slug + '.html';
      frame.onload = function () {
        var inputs = modal.querySelectorAll('[data-name]');
        if (inputs.length === 2) {
          frame.contentWindow.postMessage({
            OM: 'content',
            content: { groom: inputs[0].value || 'أحمد', bride: inputs[1].value || 'سارة' }
          }, '*');
        }
      };
    }
  }

  function close() {
    if (!modal) return;
    modal.classList.remove('is-on');
    document.body.style.overflow = '';
    if (frame) frame.src = 'about:blank';
    currentCard = null;
  }

  cards.forEach(function (card) {
    var btn = card.querySelector('[data-open]');
    if (btn) btn.addEventListener('click', function () { open(card); });
  });

  if (modal) {
    modal.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', close); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

    /* colour switch inside the preview: switches the whole design, and the card follows */
    modal.querySelectorAll('[data-sw]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!currentCard) return;
        paintCard(currentCard, b.dataset.sw);
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage({ OM: 'skin', skin: b.dataset.sw }, '*');
        }
        paintModal(currentCard);
        if (frame) frame.src = 'd/' + currentCard.dataset.slug + '.html';
      });
    });

    /* live name edit — proof that content survives a skin change */
    var inputs = modal.querySelectorAll('[data-name]');
    function pushNames() {
      if (!frame || !frame.contentWindow) return;
      frame.contentWindow.postMessage({
        OM: 'content',
        content: { groom: inputs[0].value || 'أحمد', bride: inputs[1].value || 'سارة' }
      }, '*');
    }
    inputs.forEach(function (i) { i.addEventListener('input', pushNames); });

    var copy = modal.querySelector('[data-copy]');
    if (copy) copy.addEventListener('click', function () {
      var url = currentCard ? absUrl(currentCard.dataset.slug) : modal.querySelector('[data-m-url]').textContent;
      navigator.clipboard.writeText(url).then(function () {
        copy.textContent = 'اتنسخ';
        setTimeout(function () { copy.textContent = 'انسخي اللينك'; }, 1600);
      });
    });
  }
})();
