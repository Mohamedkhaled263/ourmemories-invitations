/* سطر واحد في صفحة المحرر وخلاص:
     <script src="../assets/om/editor-hook.js" defer></script>
   بيضيف زرار «اطلب الدعوة» جوه شاشة الحفظ، وبيسجّل إن حد بدأ يعدّل
   (عشان لوحة التحكم تحسب التحويل). مش بيلمس كود المحرر ولا شكل الدعوة. */
(function () {
  'use strict';
  var sc = document.currentScript && document.currentScript.src;
  var BASE = sc ? sc.replace(/assets\/om\/editor-hook\.js(\?.*)?$/, '') : '../';

  function packedFromLink(v) {
    if (!v) return null;
    var i = v.indexOf('#d=');
    return i > -1 ? v.slice(i + 3) : null;
  }

  /* الموديل الجديد: التصميم والنشر مجانًا والدفع بعد أول ٥ ردود،
     فزرار «اطلب الدعوة» مش بيظهر في شاشة الحفظ. */
  function payNow() {
    var P = window.OM_PRICING;
    return !P || P.model !== 'after5';
  }

  function addButton() {
    if (!payNow()) return;
    var body = document.getElementById('ed-body');
    if (!body) return;
    var ta = body.querySelector('textarea.ed-link');
    if (!ta || body.querySelector('#om-order-btn')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'om-order-btn';
    btn.className = 'ed-btn ed-btn--solid ed-btn--wide';
    btn.style.marginTop = '10px';
    btn.textContent = 'اطلب الدعوة';
    btn.addEventListener('click', function () {
      var packed = packedFromLink(ta.value);
      if (!packed) { return; }
      location.href = BASE + 'order/#d=' + packed;
    });
    ta.insertAdjacentElement('afterend', btn);
    var note = document.createElement('p');
    note.className = 'ed-note';
    note.textContent = 'الطلب والدفع في صفحة لوحدها، والدعوة بتفضل زي ما هي.';
    btn.insertAdjacentElement('afterend', note);
  }

  function boot() {
    var body = document.getElementById('ed-body');
    if (!body) return;
    new MutationObserver(function () { try { addButton(); } catch (e) { } })
      .observe(body, { childList: true, subtree: true });
    addButton();
    track();
  }

  /* تسجيل جلسة تعديل: بيتبعت مباشرة لـ Supabase من غير ما نحمّل المكتبة كلها */
  function track() {
    var doc = null;
    try {
      var id = localStorage.getItem('inv:doc:last');
      doc = JSON.parse(localStorage.getItem('inv:doc:' + (id || 'current')) || 'null');
    } catch (e) { }
    if (!doc) return;
    var visitor;
    try {
      visitor = localStorage.getItem('om:visitor');
      if (!visitor) {
        visitor = 'v' + Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem('om:visitor', visitor);
      }
    } catch (e) { return; }
    if (window.OM_CONFIG && window.OM_CONFIG.supabaseUrl) { send(window.OM_CONFIG, doc, visitor); return; }
    var s = document.createElement('script');
    s.src = BASE + 'assets/om/config.js';
    s.onload = function () { send(window.OM_CONFIG || {}, doc, visitor); };
    document.head.appendChild(s);
  }
  function send(c, doc, visitor) {
    if (!c.supabaseUrl || !c.supabaseKey || c.demo) return;
    try {
      fetch(String(c.supabaseUrl).replace(/\/$/, '') + '/rest/v1/rpc/om_track_edit', {
        method: 'POST', keepalive: true,
        headers: { apikey: c.supabaseKey, Authorization: 'Bearer ' + c.supabaseKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_visitor: visitor, p_occasion: doc.occasion || null })
      }).catch(function () { });
    } catch (e) { }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
