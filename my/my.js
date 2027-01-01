/* /my/ — دعواتي. حساب بسيط بالرقم وكلمة السر، وقائمة الدعوات المحفوظة.
   نفس الحساب اللي في /account/ بالظبط (نفس مكتبة Supabase ونفس التخزين). */
(function () {
  'use strict';
  var OM = window.OM, D = window.InviteDoc;
  var main = document.getElementById('om-main');
  var S = { session: null, list: [], mode: 'in', busy: false };

  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function ar(v) { return String(v).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function when(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      return ar(d.getDate()) + '/' + ar(d.getMonth() + 1) + '/' + ar(d.getFullYear());
    } catch (e) { return ''; }
  }
  function base() {
    return location.origin + location.pathname.replace(/my\/[^/]*$/, '');
  }
  function rpc(fn, body) {
    return OM.db._c.rpc(fn, body || {}).then(function (r) {
      if (r.error) throw new Error(r.error.message || 'حصلت مشكلة');
      return r.data;
    });
  }
  function toast(t) { if (OM.toast) OM.toast(t); }

  /* ---------------- الدخول ---------------- */
  function signInCard() {
    main.innerHTML =
      '<div class="om-card" style="max-width:460px;margin:18px auto">' +
      '<div class="om-card-h"><b>' + (S.mode === 'in' ? 'ادخلي على حسابك' : 'اعملي حساب') + '</b></div>' +
      '<p class="om-sub" style="margin:8px 0 14px">دعواتك محفوظة في حسابك، وتقدري تفتحيها وتعدّليها من أي موبايل أو لابتوب.</p>' +
      (S.mode === 'up' ? '<label class="om-label">اسمك</label><input id="f-name" class="om-input" type="text" autocomplete="name">' : '') +
      '<label class="om-label">رقم الموبايل</label>' +
      '<input id="f-phone" class="om-input" type="tel" inputmode="numeric" dir="ltr" placeholder="01xxxxxxxxx" autocomplete="tel">' +
      '<label class="om-label">كلمة السر</label>' +
      '<input id="f-pass" class="om-input" type="password" autocomplete="current-password">' +
      '<p class="om-tiny muted" id="f-err" style="color:#F2A5A5;min-height:18px;margin:8px 0 0"></p>' +
      '<button class="om-btn om-btn--solid om-btn--wide" id="f-go" style="margin-top:6px">' +
      (S.mode === 'in' ? 'دخول' : 'اعملي الحساب') + '</button>' +
      '<button class="om-btn om-btn--ghost om-btn--wide" id="f-switch" style="margin-top:8px">' +
      (S.mode === 'in' ? 'معنديش حساب — اعملي واحد' : 'عندي حساب — ادخلي') + '</button>' +
      '<p class="om-tiny muted" style="margin-top:14px">الحساب ده هو نفسه حساب طلباتك. ' +
      'لو نسيتي كلمة السر، كلمينا على واتساب من صفحة <a href="../account/">حسابي</a>.</p>' +
      '</div>';
    document.getElementById('f-switch').onclick = function () {
      S.mode = S.mode === 'in' ? 'up' : 'in'; signInCard();
    };
    document.getElementById('f-go').onclick = function () {
      var btn = this;
      var phone = (document.getElementById('f-phone').value || '').trim();
      var pass = document.getElementById('f-pass').value || '';
      var nameEl = document.getElementById('f-name');
      var errEl = document.getElementById('f-err');
      errEl.textContent = '';
      if (!OM.phoneOk(phone)) { errEl.textContent = 'رقم الموبايل لازم ١١ رقم يبدأوا بـ 01'; return; }
      if (pass.length < 6) { errEl.textContent = 'كلمة السر ٦ حروف على الأقل'; return; }
      btn.disabled = true; btn.textContent = 'لحظة…';
      var p = S.mode === 'in' ? OM.db.signIn({ phone: phone, password: pass })
                              : OM.db.signUp({ name: (nameEl && nameEl.value) || '', phone: phone, password: pass });
      p.then(function (s) {
        S.session = s; loadList();
      }).catch(function (e) {
        btn.disabled = false; btn.textContent = S.mode === 'in' ? 'دخول' : 'اعملي الحساب';
        errEl.textContent = (e && e.message) || 'مش نافع، جرّبي تاني';
      });
    };
  }

  /* ---------------- قائمة الدعوات ---------------- */
  function listCard() {
    var rows = S.list || [];
    var h = '<div class="om-card" style="max-width:620px;margin:18px auto">' +
      '<div class="om-card-h"><b>دعواتي</b><span class="om-tiny muted">' + ar(rows.length) + '</span></div>';
    if (!rows.length) {
      h += '<p class="om-sub" style="margin:10px 0 16px">لسه مفيش دعوة محفوظة. اعملي دعوتك الأول، وبعدين احفظيها هنا وهتلاقيها على أي جهاز.</p>' +
        '<a class="om-btn om-btn--solid om-btn--wide" href="../edit/">اعملي دعوة</a>';
    } else {
      h += '<div style="margin-top:10px">';
      rows.forEach(function (r) {
        h += '<div class="om-row" data-slug="' + esc(r.slug) + '" style="padding:14px 0;border-bottom:1px dashed rgba(200,162,74,.22)">' +
          '<div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline">' +
          '<b style="font-size:15.5px">' + esc(r.title || 'دعوة') + '</b>' +
          '<span class="om-tiny muted">' + when(r.updated_at) + '</span></div>' +
          '<div style="margin:8px 0 10px">' + (r.published
            ? '<span class="om-pill om-pill--ok">اللينك شغال</span>'
            : '<span class="om-pill">مش منشورة</span>') +
          (r.views ? ' <span class="om-tiny muted">' + ar(r.views) + ' فتحة</span>' : '') + '</div>' +
          '<div class="om-btn-row">' +
          '<button class="om-btn om-btn--solid om-btn--sm" data-act="open">افتحيها وعدّليها</button>' +
          '<button class="om-btn om-btn--ghost om-btn--sm" data-act="link"' + (r.published ? '' : ' disabled') + '>انسخي اللينك</button>' +
          '<button class="om-btn om-btn--ghost om-btn--sm" data-act="pub">' + (r.published ? 'وقفي اللينك' : 'شغّلي اللينك') + '</button>' +
          '<button class="om-btn om-btn--ghost om-btn--sm" data-act="del">امسحي</button>' +
          '</div></div>';
      });
      h += '</div>';
    }
    h += '<div class="om-btn-row" style="margin-top:16px">' +
      '<a class="om-btn om-btn--ghost" href="../edit/">دعوة جديدة</a>' +
      '<button class="om-btn om-btn--ghost" id="om-out">اطلعي من الحساب</button></div>' +
      '<p class="om-tiny muted" style="margin-top:14px">اسمك: ' + esc((S.session && S.session.name) || '') +
      ' · ' + esc((S.session && S.session.phone) || '') + '</p></div>';
    main.innerHTML = h;

    var out = document.getElementById('om-out');
    if (out) out.onclick = function () { OM.db.signOut().then(function () { location.reload(); }); };

    Array.prototype.forEach.call(main.querySelectorAll('.om-row'), function (row) {
      var slug = row.getAttribute('data-slug');
      var rec = rows.filter(function (x) { return x.slug === slug; })[0] || {};
      function act(name) { return row.querySelector('[data-act="' + name + '"]'); }
      act('open').onclick = function () {
        var b = this; b.disabled = true; b.textContent = 'بنجهّز…';
        rpc('om_inv_get', { p_slug: slug }).then(function (r) {
          if (!r || !r.ok) throw new Error('الدعوة مش موجودة');
          return D.encode(r.doc || {}).then(function (packed) {
            location.href = '../edit/#d=' + packed;
          });
        }).catch(function (e) {
          b.disabled = false; b.textContent = 'افتحيها وعدّليها'; toast(e.message || 'مش نافع');
        });
      };
      act('link').onclick = function () {
        var url = base() + 'i/' + (rec.order_id ? '?o=' + rec.order_id : '?s=' + slug);
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('اللينك اتنسخ'); }, function () { toast(url); });
        else toast(url);
      };
      act('pub').onclick = function () {
        var b = this; b.disabled = true;
        rpc('om_inv_publish', { p_slug: slug, p_on: !rec.published }).then(function () { loadList(); })
          .catch(function (e) { b.disabled = false; toast(e.message || 'مش نافع'); });
      };
      act('del').onclick = function () {
        if (!confirm('تمسحي الدعوة دي خالص؟ اللينك بتاعها هيقف.')) return;
        rpc('om_inv_delete', { p_slug: slug }).then(function () { loadList(); })
          .catch(function (e) { toast(e.message || 'مش نافع'); });
      };
    });
  }

  function loadList() {
    main.innerHTML = '<div class="om-skel"></div><div class="om-skel"></div>';
    rpc('om_inv_mine').then(function (rows) {
      S.list = Array.isArray(rows) ? rows : [];
      listCard();
    }).catch(function () {
      S.list = []; listCard();
    });
  }

  OM.boot({}).then(function () {
    S.session = OM.state.session;
    if (!S.session) { signInCard(); return; }
    loadList();
  }).catch(function () {
    main.innerHTML = '<div class="om-card" style="max-width:460px;margin:18px auto">' +
      '<p class="om-sub">مش قادرين نحمّل الحساب دلوقتي. جرّبي تحديث الصفحة.</p></div>';
  });
})();
