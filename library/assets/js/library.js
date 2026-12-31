/* ============================================================
   Our Memories — library behaviour
   filters · search · live preview · QR · colour switch
   ============================================================ */
(function () {
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[+d]; }); }

  var cards = [].slice.call(document.querySelectorAll('.card'));
  var countEl = document.querySelector('[data-count]');

  /* the one place the price lives: 350 EGP per invitation for couples.
     the 150 EGP shop rate never appears on this page. */
  var OM_PRICE = 350;
  var OM_CURRENCY = 'ج.م';

  (function renderPrice() {
    var slot = document.querySelector('[data-price]');
    if (!slot) return;
    slot.textContent = OM_PRICE
      ? ar(OM_PRICE) + ' ' + OM_CURRENCY + ' للدعوة'
      : 'سعر واحد للدعوة';
  })();

  /* --- thumbnails are the real scene, scaled --- */
  function fitTiles() {
    cards.forEach(function (c) {
      var tile = c.querySelector('.tile');
      var inner = c.querySelector('.tile-scale');
      if (!tile || !inner) return;
      var k = tile.clientWidth / 432;
      var dx = (tile.clientWidth - 390 * k) / 2;
      var dy = (tile.clientHeight - 392 * k) / 2;
      inner.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')';
    });
  }
  fitTiles();
  window.addEventListener('resize', fitTiles);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTiles);

  /* --- filter state --- */
  var state = { q: '', occ: null, colour: null, style: null };

  function apply() {
    var shown = 0;
    cards.forEach(function (c) {
      var ok = true;
      if (state.occ && c.dataset.occ.indexOf(state.occ) === -1) ok = false;
      if (state.colour && c.dataset.colour !== state.colour) ok = false;
      if (state.style && c.dataset.style !== state.style) ok = false;
      if (state.q) {
        var hay = (c.dataset.name + ' ' + c.dataset.colour + ' ' + c.dataset.style + ' ' + c.dataset.occ).toLowerCase();
        if (hay.indexOf(state.q.toLowerCase()) === -1) ok = false;
      }
      c.hidden = !ok;
      if (ok) shown++;
    });
    if (countEl) {
      var fams = {};
      cards.forEach(function (c) { if (!c.hidden) fams[c.dataset.style] = 1; });
      var famCount = Object.keys(fams).length;
      if (shown === 0) countEl.textContent = 'مفيش تصميم';
      else if (famCount === 1 && shown > 1) countEl.textContent = 'تصميم واحد، ' + ar(shown) + ' ألوان';
      else countEl.textContent = ar(shown) + (shown === 1 ? ' تصميم' : ' تصاميم');
    }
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

  /* --- preview modal --- */
  var modal = document.querySelector('[data-modal]');
  var frame = modal && modal.querySelector('iframe');
  var current = null;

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

  var currentCard = null;

  function familyCards(style) {
    return cards.filter(function (c) { return c.dataset.style === style; });
  }

  function paint(card) {
    currentCard = card;
    current = card.dataset.slug;
    modal.querySelector('[data-m-name]').textContent = card.dataset.name;
    var fam = familyCards(card.dataset.style);
    var cols = fam.map(function (c) { return c.dataset.colour; }).join(' / ');
    modal.querySelector('[data-m-sub]').textContent = card.dataset.style + ' • ' + cols;
    modal.querySelector('[data-m-url]').textContent = showUrl(card.dataset.slug);
    modal.querySelectorAll('[data-sw]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.sw === card.dataset.skin));
    });
    var phone = modal.querySelector('.phone');
    if (phone && card.dataset.hex) phone.style.setProperty('--bezel', card.dataset.hex);
    makeQR(absUrl(card.dataset.slug));
  }

  function buildSwatches(style) {
    var row = modal.querySelector('[data-sw-row]');
    if (!row) return;
    row.innerHTML = '';
    familyCards(style).forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'sw-btn';
      b.type = 'button';
      b.dataset.sw = c.dataset.skin;
      b.setAttribute('aria-pressed', 'false');
      var dot = document.createElement('span');
      dot.className = 'swatch-dot';
      dot.style.background = c.dataset.hex || '#000';
      var lbl = document.createElement('span');
      lbl.className = 'sw-lbl';
      lbl.textContent = c.dataset.colour;
      b.appendChild(dot);
      b.appendChild(lbl);
      b.addEventListener('click', function () {
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage({ OM: 'skin', skin: b.dataset.sw }, '*');
        }
        paint(c);
      });
      row.appendChild(b);
    });
  }

  function open(slug) {
    var card = cards.filter(function (c) { return c.dataset.slug === slug; })[0];
    if (!card || !modal) return;
    modal.classList.add('is-on');
    document.body.style.overflow = 'hidden';
    buildSwatches(card.dataset.style);
    paint(card);

    if (frame) {
      frame.src = 'd/' + slug + '.html';
      frame.onload = function () {
        var names = modal.querySelectorAll('[data-name]');
        if (names.length === 2) {
          frame.contentWindow.postMessage({
            OM: 'content',
            content: { groom: names[0].value || 'أحمد', bride: names[1].value || 'سارة' }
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
    current = null;
  }

  document.querySelectorAll('[data-open]').forEach(function (b) {
    b.addEventListener('click', function () { open(b.dataset.open); });
  });
  if (modal) {
    modal.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', close); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }

  if (modal) {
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
      var url = current ? absUrl(current) : modal.querySelector('[data-m-url]').textContent;
      navigator.clipboard.writeText(url).then(function () {
        copy.textContent = 'اتنسخ';
        setTimeout(function () { copy.textContent = 'انسخي اللينك'; }, 1600);
      });
    });
  }
})();
