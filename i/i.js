/* /i/?s=<slug> — لينك الدعوة القصير.
   بيجيب الدعوة المنشورة من السيرفر ويفتحها في نفس الصفحة، فاللينك اللي في العنوان
   بيفضل قصير ومحترم لو الضيف بعته لحد تاني. مفيش أي بيانات عن صاحب الدعوة هنا. */
(function () {
  'use strict';
  var frame = document.getElementById('frame');
  var boot = document.getElementById('boot');
  var cfg = window.OM_CONFIG || {};
  var slug = (location.search.match(/[?&]s=([A-Za-z0-9]+)/) || [])[1] || '';
  var order = (location.search.match(/[?&]o=([0-9a-fA-F-]{36})/) || [])[1] || '';
  var RPC = order ? 'om_order_invite' : 'om_inv_public';
  var BODY = order ? { p_order: order } : { p_slug: slug };

  function fail(title, body) {
    boot.hidden = false;
    boot.innerHTML = '<div class="card"><h1>' + title + '</h1><p>' + body + '</p>' +
      '<a href="../">OUR MEMORIES</a></div>';
  }

  if (!slug && !order) { fail('مفيش دعوة في اللينك', 'اتأكدي إن اللينك كامل زي ما وصلك.'); return; }
  if (!cfg.supabaseUrl || !cfg.supabaseKey) { fail('الدعوة مش متاحة دلوقتي', 'جرّبي تفتحي اللينك تاني بعد شوية.'); return; }

  fetch(String(cfg.supabaseUrl).replace(/\/$/, '') + '/rest/v1/rpc/' + RPC, {
    method: 'POST',
    headers: { apikey: cfg.supabaseKey, Authorization: 'Bearer ' + cfg.supabaseKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(BODY)
  }).then(function (r) { return r.ok ? r.json() : null; }).then(function (res) {
    if (!res || !res.ok) {
      fail('الدعوة دي مش متاحة', 'يمكن اللينك اتوقف أو الدعوة اتشالت. لو دي دعوتك، افتحي حسابك.');
      return;
    }
    if (res.title) document.title = res.title + ' — دعوة';
    var tpl = /^[a-z0-9-]+$/.test(res.template || '') ? res.template : '01-burgundy-gold';
    return window.InviteDoc.encode(res.doc || {}).then(function (packed) {
      frame.src = '../kit/templates/' + tpl + '/index.html#d=' + packed;
      frame.hidden = false;
      frame.addEventListener('load', function () { boot.hidden = true; });
      setTimeout(function () { boot.hidden = true; }, 2500);
    });
  }).catch(function () {
    fail('النت قطع', 'اتأكدي من الاتصال وجرّبي تحديث الصفحة.');
  });
})();
