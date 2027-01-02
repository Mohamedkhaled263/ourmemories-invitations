/* The printed card.
   It carries the same invitation the site shows, read through the same resolver:
     ?o=<order id>  the order's own document, through om_order_invite (published.js)
     ?s=<slug>      a published invitation, same resolver
     #d=<packed>    a whole document in the link (the order screen and the editor)
     ?doc=<url>     any document file, for design work
   With none of them the card shows nothing to print — it never falls back to the
   sample document, because a card with another couple's names on it looks correct
   at a glance and is the one thing a guest holds in their hand. */
(function () {
  var q = new URLSearchParams(location.search);
  var hashQ = new URLSearchParams((location.hash || '').replace(/^#/, ''));
  var packed  = hashQ.get('d') || q.get('d') || '';
  var orderId = q.get('o') || '';
  var slug    = q.get('s') || '';
  var docUrl  = q.get('doc') || '';

  function inviteUrl() {
    var u = new URL('../i/', location.href);
    if (orderId) u.searchParams.set('o', orderId);
    else if (slug) u.searchParams.set('s', slug);
    else if (packed) u.searchParams.set('d', packed);
    return u.href;
  }

  function drawQR(url) {
    var qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    var box = document.getElementById('qr');
    box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    var svg = box.querySelector('svg');
    if (svg) { svg.removeAttribute('width'); svg.removeAttribute('height'); }
    box.setAttribute('data-url', url);
  }

  /* the one place the card gets a document from */
  function resolve() {
    if (packed) {
      if (!window.InviteDoc) return Promise.reject(new Error('no-doc-model'));
      return window.InviteDoc.decode(packed).then(function (d) {
        if (!d) throw new Error('bad-document');
        return d;
      });
    }
    if (orderId || slug) {
      /* published.js is the invitation page's own resolver: same RPC, same answer */
      if (!window.OM_PUB || !window.OM_PUB.ready) return Promise.reject(new Error('no-resolver'));
      return window.OM_PUB.ready.then(function (ok) {
        if (ok && window.OM_PUB.doc) return window.OM_PUB.doc;
        throw new Error('not-found');
      });
    }
    if (docUrl) return fetch(docUrl).then(function (r) { return r.json(); });
    /* no source at all: design work only, never a customer's card */
    return Promise.reject(new Error('no-source'));
  }

  function clear() {
    ['names', 'mono', 'date', 'time', 'venue'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.textContent = '';
    });
    document.getElementById('art').style.backgroundImage = 'none';
    document.getElementById('art').style.background = 'linear-gradient(160deg,#43121F,#26080F)';
  }

  function fail() {
    clear();
    document.getElementById('names').textContent = 'الدعوة مش متاحة';
    document.getElementById('date').textContent = 'مقدرناش نجيب بيانات الدعوة من الطلب.';
    var pr = document.getElementById('print');
    if (pr) { pr.disabled = true; pr.textContent = 'مفيش حاجة تتطبع'; }
    var sheet = document.querySelector('.sheet');
    if (sheet) sheet.setAttribute('data-state', 'failed');
    /* a refusal card prints no code: a QR here would lead to an invitation that
       does not exist */
    var qbox = document.getElementById('qr');
    if (qbox) { qbox.innerHTML = ''; qbox.hidden = true; qbox.removeAttribute('data-url'); }
    var qline = document.querySelector('.qrline');
    if (qline) qline.hidden = true;
    document.title = 'الدعوة مش متاحة — OUR MEMORIES';
  }

  var COVERS = ['wedding-01', 'wedding-02', 'khutuba-01', 'katb-ketab-01', 'aqd-quran-01',
    'henna-01', 'graduation-01', 'birthday-01', 'sebou-01', 'opening-02'];

  function coverOf(doc) {
    var chosen = (doc.order && doc.order.cover) || doc.cover || '';
    if (chosen && COVERS.indexOf(chosen) >= 0) return chosen;
    var occ = (doc.event && doc.event.type) || '';
    if (occ && COVERS.indexOf(occ + '-01') >= 0) return occ + '-01';
    return 'wedding-02';
  }

  function paint(doc) {
    var c = doc.couple || {}, e = doc.event || {}, v = doc.venue || {};
    var g = (c.groom && (c.groom.ar || c.groom.en)) || '';
    var b = (c.bride && (c.bride.ar || c.bride.en)) || '';
    if (!g && !b) return fail();
    document.getElementById('names').textContent = (g && b) ? (g + ' و' + b) : (g || b);
    document.getElementById('mono').textContent = c.monogram || '';
    document.getElementById('date').textContent = e.dateAr || e.dateEn || '';
    document.getElementById('time').textContent = e.timeAr || '';
    document.getElementById('venue').textContent = v.nameAr || v.nameEn || '';
    document.title = ((g && b) ? g + ' و' + b : (g || b)) + ' — كارت الدعوة';

    var art = document.getElementById('art');
    var cover = coverOf(doc);
    art.setAttribute('data-cover', cover);
    var im = new Image();
    im.onload = function () { art.style.backgroundImage = 'url("../assets/om/img/covers/' + cover + '.webp")'; };
    im.onerror = function () { art.style.background = 'linear-gradient(160deg,#5A1626,#2A0A12)'; };
    im.src = '../assets/om/img/covers/' + cover + '.webp';
  }

  function boot() {
    drawQR(inviteUrl());
    var open = document.getElementById('open-invite');
    if (open) open.href = inviteUrl();
    var pr = document.getElementById('print');
    if (pr) pr.addEventListener('click', function () { window.print(); });
    resolve().then(paint).catch(fail);
  }

  boot();
})();
