/* الدعوة المنشورة: الصفحة دي بتاخد محتواها من السيرفر بدل الأسامي المكتوبة جواها.
   بتتحط قبل السكربت الكبير:
     <script src="assets/published.js"></script>
   اللينك بيبقى invitation/?s=<slug> لدعوة منشورة، أو invitation/?o=<رقم الطلب> لطلب.
   ولينك المعاينة بيبقى invitation/#d=<الدعوة كاملة>، زي صفحات الكيت بالظبط.
   لو مفيش واحد منهم، الصفحة بتفضل زي ما هي بالظبط. */
(function () {
  'use strict';
  var cfg = window.OM_CONFIG || {};
  var q = new URLSearchParams(location.search);
  var slug = q.get('s') || '';
  var order = q.get('o') || '';
  var PUB = { ready: null, doc: null, ok: false };

  function targetMs() {
    var iso = PUB.doc && PUB.doc.event && PUB.doc.event.dateISO;
    var t = iso ? new Date(iso).getTime() : NaN;
    return isNaN(t) ? null : t;
  }
  PUB.targetMs = targetMs;

  function setText(sel, v) {
    if (!v) return;
    Array.prototype.forEach.call(document.querySelectorAll(sel), function (n) { n.textContent = v; });
  }

  function apply() {
    var d = PUB.doc;
    if (!d) return;
    var c = d.couple || {}, ev = d.event || {}, ven = d.venue || {};
    var g = (c.groom && (c.groom.ar || c.groom.en)) || '';
    var b = (c.bride && (c.bride.ar || c.bride.en)) || '';
    var ge = (c.groom && c.groom.en) || '', be = (c.bride && c.bride.en) || '';
    var arFull = [g, b].filter(Boolean).join(' و ');
    var enFull = [ge, be].filter(Boolean).join(' & ');
    var ini = [g.charAt(0), b.charAt(0)];

    if (arFull) {
      setText('.names h1', arFull);
      setText('.g-names', arFull);
      setText('.lc-names', arFull);
      Array.prototype.forEach.call(document.querySelectorAll('.seal-mono'), function (n) {
        n.innerHTML = '';
        ini.forEach(function (ch) { var i = document.createElement('i'); i.textContent = ch; n.appendChild(i); });
      });
      document.title = arFull + ' — دعوة الفرح';
      var envEl = document.querySelector('.env');
      if (envEl) envEl.setAttribute('aria-label', 'ظرف كبير عليه شمع بختم ' + arFull);
    }
    if (enFull) {
      setText('.g-names-en', enFull);
      setText('.latin', enFull);
      setText('.wl-names', enFull);
    } else if (arFull) {
      /* no English names set: the Arabic names stand in, so the Latin slots never keep
         the template's names over a couple who are not those people */
      setText('.g-names-en', arFull);
      setText('.latin', arFull);
      setText('.wl-names', arFull);
    }
    if (ev.dateAr) setText('.g-when', ev.dateAr);
    if (ev.dateShort) setText('.g-date-short', ev.dateShort);
    if (ven.nameAr) setText('#venue', ven.nameAr);
    if (ev.timeAr) setText('.hall', ev.timeAr);
    if (ven.addressAr) setText('#addr', ven.addressAr);
    var map = document.getElementById('maplink');
    if (map) {
      map.href = ven.mapUrl ||
        ('https://maps.google.com/?q=' + encodeURIComponent((ven.nameAr || '') + ' ' + (ven.addressAr || '')));
    }
    var big = d.copy && (d.copy.introAr || d.copy.inviteAr);
    if (big) setText('.invite .big', big);
    var cw = d.theme && d.theme.colourway;
    if (cw && /^[a-z-]+$/.test(cw)) document.documentElement.setAttribute('data-colourway', cw);
  }
  PUB.apply = apply;

  window.OM_PUB = PUB;

  /* a preview link carries the whole document in the fragment, the same way the kit
     pages do: the couple sees exactly the page the guest gets, without a server and
     without a second renderer that could disagree with this one */
  var packed = (function () {
    var h = (location.hash || '').replace(/^#/, '');
    if (!h) return '';
    if (h.indexOf('d=') === 0) return h.slice(2);
    try { return new URLSearchParams(h).get('d') || ''; } catch (e) { return ''; }
  })();

  if (!slug && !order && !packed) return;

  /* الصفحة دي مش بتحمّل config.js، فبنجيبه لو محتاجينه */
  function ensureCfg() {
    if (cfg.supabaseUrl && cfg.supabaseKey) return Promise.resolve(cfg);
    return new Promise(function (res) {
      var s = document.createElement('script');
      s.src = '../assets/om/config.js';
      s.onload = function () { cfg = window.OM_CONFIG || {}; res(cfg); };
      s.onerror = function () { res(cfg); };
      document.head.appendChild(s);
    });
  }

  var body = order ? { p_order: order } : { p_slug: slug };
  var rpc = order ? 'om_order_invite' : 'om_inv_public';

  PUB.ready = (packed && window.InviteDoc)
    ? window.InviteDoc.decode(packed).then(function (doc) {
        if (!doc) return false;
        PUB.doc = doc;
        PUB.ok = true;
        PUB.preview = true;
        var back = document.getElementById('om-back-editor');
        if (back) {
          back.hidden = false;
          back.addEventListener('click', function (e) {
            if (history.length > 1) { e.preventDefault(); history.back(); }
          });
        }
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
        else apply();
        return true;
      }).catch(function () { return false; })
    : ensureCfg().then(function (c) {
    var u = String(c.supabaseUrl || '').replace(/\/$/, '');
    if (!u || !c.supabaseKey) return false;
    return fetch(u + '/rest/v1/rpc/' + rpc, {
    method: 'POST',
    headers: { apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (res) {
      if (!res || !res.ok) return false;
      PUB.doc = res.doc || {};
      PUB.ok = true;
      PUB.orderId = res.order_id || null;
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
      else apply();
      return true;
    });
  }).catch(function () { return false; });
})();
