/* حساب العميلة: دخول، تسجيل، طلباتها، ومتابعة طلب بكود. */
(function () {
  'use strict';
  var OM = window.OM, D = window.InviteDoc;
  var S = { profile: null, orders: [], tab: 'login', busy: false };
  function $(s, r) { return (r || document).querySelector(s); }
  function main(h) { $('#om-main').innerHTML = h; window.scrollTo(0, 0); }
  function err(id, msg) { var e = $(id); if (e) e.textContent = msg || ''; }

  function start() {
    OM.boot({}).then(function () {
      S.profile = OM.state.session;
      if (location.hash === '#track') { S.tab = 'track'; }
      if (S.profile) return loadOrders();
      renderAuth();
    }).catch(function () { });
  }

  /* ---------------- داخل الحساب ---------------- */
  function loadOrders() {
    main('<div class="om-skel"></div><div class="om-skel"></div><div class="om-skel"></div>');
    OM.db.myOrders().then(function (rows) {
      S.orders = rows || [];
      S.albums = {};
      renderApp();
    }).catch(function (e) {
      main('<div class="om-empty"><b>مش قادرين نجيب طلباتك</b>' + OM.esc(e.message || '') +
        '<div style="margin-top:14px"><button class="om-btn om-btn--ghost" id="retry">جرّب تاني</button></div></div>');
      $('#retry').onclick = loadOrders;
    });
  }

  function orderTitle(o) {
    var d = o.invitation_data || {};
    var c = d.couple || {};
    var g = (c.groom && c.groom.ar) || '';
    var b = (c.bride && c.bride.ar) || '';
    var n = b ? g + ' و' + b : g;
    return OM.occName(o.occasion) + (n ? ' · ' + n : '');
  }

  function renderApp() {
    var p = S.profile;
    var staff = p.role === 'admin' || p.role === 'developer';
    var h = '<div class="om-card om-card--gold">' +
      '<div class="om-card-h"><b>' + OM.esc(p.name || 'أهلاً') + '</b>' +
      '<button class="om-btn om-btn--sm om-btn--ghost" id="out">خروج</button></div>' +
      '<div class="om-kv"><span>الموبايل</span><b class="ltr">' + OM.esc(p.phone || '') + '</b></div>' +
      (staff ? '<a class="om-btn om-btn--sm om-btn--ghost" style="margin-top:12px" href="../dashboard/">لوحة الإدارة</a>' : '') +
      '</div>';

    h += '<h2 class="om-h2">طلباتي</h2>';
    if (!S.orders.length) {
      h += '<div class="om-empty"><b>لسه مفيش طلبات</b>اعملي دعوتك الأول، وبعدها اطلبيها من هنا.' +
        '<div style="margin-top:16px"><a class="om-btn om-btn--solid" href="../edit/">اعملي دعوتك</a></div></div>';
    } else {
      h += '<div class="om-list">';
      S.orders.forEach(function (row) { h += orderCard(row); });
      h += '</div>';
    }
    h += '<div id="om-albums"></div>';
    h += '<h2 class="om-h2">طلب تاني</h2>' +
      '<p class="om-sub">عندك كود طلب من غير حساب؟ اكتبه هنا مع رقمك.</p>' +
      '<button class="om-btn om-btn--ghost om-btn--wide" id="go-track">تابعي طلب بالكود</button>';
    main(h);
    $('#out').onclick = function () {
      OM.db.signOut().then(function () { location.reload(); });
    };
    $('#go-track').onclick = function () { S.tab = 'track'; renderAuth(true); };
    bindCards();
    paintAlbums();
    /* every re-render after auth asks the album again, so the row is there the
       moment the account is signed in, not after a reload */
    loadAlbums();
  }

  /* ---------- ألبوم الصور ----------
     الضيوف بيرفعوا صور على الطلب، والعروسين بيشوفوها في /album/?o=<id>.
     مفيش باب ليها من الحساب قبل كده، فبنحط هنا كل طلب فيه صور. */
  function token() {
    try {
      var v = JSON.parse(localStorage.getItem('om-auth') || 'null');
      if (!v) return null;
      return v.access_token || (v.currentSession && v.currentSession.access_token) || null;
    } catch (e) { return null; }
  }
  function albumList(orderId) {
    var t = token();
    if (!t || !OM.cfg.supabaseUrl) return Promise.resolve(null);
    return fetch(OM.cfg.supabaseUrl + '/rest/v1/rpc/om_album_list', {
      method: 'POST',
      headers: { apikey: OM.cfg.supabaseKey, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_order: orderId })
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  /* Arabic counts: 1 صورة، 2 صورتين، 3-10 صور، 11+ صورة */
  function photoCount(n) {
    if (n === 1) return 'صورة';
    if (n === 2) return 'صورتين';
    if (n >= 3 && n <= 10) return n + ' صور';
    return n + ' صورة';
  }
  function loadAlbums() {
    S.albums = {};
    var orders = S.orders.filter(function (row) { return row.order && row.order.id; });
    Promise.all(orders.map(function (row) {
      return albumList(row.order.id).then(function (res) {
        if (res && res.ok) S.albums[row.order.id] = (res.photos || []);
      });
    })).then(paintAlbums);
  }
  function paintAlbums() {
    var box = $('#om-albums');
    if (!box) return;
    var withPhotos = S.orders.filter(function (row) {
      return S.albums && S.albums[row.order.id] && S.albums[row.order.id].length;
    });
    if (!withPhotos.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<h2 class="om-h2">ألبوم الصور</h2>' +
      '<p class="om-sub">الصور والفيديوهات اللي بعتها ضيوفكم.</p>' +
      '<div class="om-list">' + withPhotos.map(function (row) {
        var o = row.order, n = S.albums[o.id].length;
        return '<a class="om-item om-item--album" href="../album/?o=' + OM.esc(o.id) + '">' +
          '<div class="om-item-top"><b class="om-item-name">' + OM.esc(orderTitle(o)) + '</b>' +
          '<span class="om-pill om-pill--paid">' + photoCount(n) + '</span></div>' +
          '<div class="om-item-meta"><span>افتحي الألبوم</span></div></a>';
      }).join('') + '</div>';
  }

  function orderCard(row) {
    var o = row.order;
    return '<div class="om-item" data-id="' + OM.esc(o.id) + '">' +
      '<div class="om-item-top"><b class="om-item-name">' + OM.esc(orderTitle(o)) + '</b>' + OM.pill(o.status) + '</div>' +
      '<div class="om-item-meta"><span class="ltr">#' + OM.esc(o.code) + '</span>' +
      '<span>' + OM.fmtDate(o.created_at) + '</span>' +
      '<span>' + OM.money(o.price) + '</span>' +
      (o.version > 1 ? '<span>نسخة ' + o.version + '</span>' : '') + '</div>' +
      '</div>';
  }

  function bindCards() {
    OM.$$('.om-item[data-id]').forEach(function (el) {
      el.onclick = function () {
        var row = S.orders.filter(function (r) { return r.order.id === el.dataset.id; })[0];
        if (row) openOrder(row);
      };
    });
  }

  function rsvpListHtml(rows) {
    if (!rows.length) return '<p class="om-sub">لسه مفيش ردود من الضيوف.</p>';
    var yes = rows.filter(function (r) { return r.attending; });
    var heads = yes.reduce(function (n, r) { return n + (+r.guests || 1); }, 0);
    return '<p class="om-sub" style="margin:0 0 8px">' + yes.length + ' أكّدوا · ' + heads + ' فرد متوقع · ' +
      (rows.length - yes.length) + ' اعتذروا</p>' +
      '<div class="om-list">' + rows.map(function (r) {
        return '<div class="om-item"><div class="om-item-top"><b class="om-item-name">' + OM.esc(r.guest_name || 'بدون اسم') + '</b>' +
          '<span class="om-pill ' + (r.attending ? 'om-pill--paid' : 'om-pill--cancelled') + '">' +
          (r.attending ? 'هيحضر' : 'مش هيحضر') + '</span></div>' +
          '<div class="om-item-meta">' + (r.attending ? '<span>' + (+r.guests || 1) + ' أفراد</span>' : '') +
          (r.created_at ? '<span>' + OM.fromNow(r.created_at) + '</span>' : '') + '</div>' +
          (r.message ? '<p class="om-sub" style="margin:6px 0 0">' + OM.esc(r.message) + '</p>' : '') +
          '</div>';
      }).join('') + '</div>';
  }

  function openOrder(row) {
    var o = row.order, ev = row.events || [];
    var support = (OM.state.settings.support_whatsapp || '');
    var waHref = support ? OM.waLink(support, 'مرحبا، عندي طلب على OUR MEMORIES. كود الطلب: ' + o.code) : '';
    var canEdit = ['pending_payment', 'receipt_review', 'paid_processing', 'ready', 'delivered'].indexOf(o.status) > -1 && o.status !== 'cancelled';
    var h = '<div style="margin-bottom:14px">' + OM.pill(o.status) + '</div>' +
      '<p class="om-sub">' + OM.esc(OM.st(o.status).desc) + '</p>' +
      '<div class="om-card" style="margin-top:10px">' +
      '<div class="om-kv"><span>كود الطلب</span><b class="ltr">' + OM.esc(o.code) + '</b></div>' +
      '<div class="om-kv"><span>المناسبة</span><b>' + OM.esc(OM.occName(o.occasion)) + '</b></div>' +
      '<div class="om-kv"><span>السعر</span><b>' + OM.money(o.price) + '</b></div>' +
      '<div class="om-kv"><span>اتعمل</span><b>' + OM.fmtDate(o.created_at, true) + '</b></div>' +
      (o.discount_code ? '<div class="om-kv"><span>كود الخصم</span><b class="ltr">' + OM.esc(o.discount_code) + '</b></div>' : '') +
      (o.admin_note ? '<div class="om-kv"><span>ملاحظة</span><b>' + OM.esc(o.admin_note) + '</b></div>' : '') +
      '</div>';

    if (o.status === 'delivered' && o.delivered_link) {
      h += '<div class="om-card om-card--gold" style="margin-top:12px">' +
        '<b class="gold">لينك دعوتك النهائي</b>' +
        '<p class="om-sub" style="margin:6px 0 12px">ده اللينك اللي تبعته لضيوفك.</p>' +
        '<div class="om-btn-row"><a class="om-btn om-btn--solid" href="' + OM.esc(OM.absLink(o.delivered_link)) + '" target="_blank" rel="noopener">افتحي الدعوة</a>' +
        '<button class="om-btn om-btn--ghost" id="d-copy">انسخي اللينك</button></div></div>';
    }

    h += '<h2 class="om-h2" style="margin-top:22px">الخط الزمني</h2><div class="om-tl">';
    ev.forEach(function (e) {
      h += '<div class="om-tl-item"><b>' + OM.esc(OM.st(e.status).ar) + '</b>' +
        '<span>' + OM.fmtDate(e.created_at, true) + '</span>' +
        (e.note ? '<p>' + OM.esc(e.note) + '</p>' : '') + '</div>';
    });
    h += '</div>';

    h += '<h2 class="om-h2" style="margin-top:22px">ردود الضيوف</h2><div id="d-rsvps"><p class="om-sub">بنجيب الردود…</p></div>';

    if (o.status === 'due' || o.status === 'receipt_review') {
      h += '<div class="om-card om-card--gold" style="margin-top:12px">' +
        '<b class="gold">' + (o.status === 'due' ? 'الدعوة واقفة لحد الدفع' : 'الإيصال قيد المراجعة') + '</b>' +
        '<p class="om-sub" style="margin:6px 0 12px">' +
        (o.status === 'due'
          ? 'الردود وصلت الحد المجاني، فالدعوة بتقف مؤقتًا. حوّلي ' + OM.money(o.price) + ' وارفعي صورة التحويل، وأول ما نتأكد بترجع تفتح على طول.'
          : 'بنراجع التحويل. أول ما نتأكد الدعوة بترجع تفتح لوحدها.') + '</p>' +
        '<a class="om-btn om-btn--solid om-btn--wide" href="../order/?pay=' + OM.esc(o.id) + (o.pay_token ? '&k=' + OM.esc(o.pay_token) : '') + '">' +
        (o.status === 'due' ? 'ادفعي وكمّلي' : 'شوفي حالة الإيصال') + '</a></div>';
    }

    h += '<div class="om-btn-row" style="margin-top:18px">';
    if (o.id) h += '<a class="om-btn om-btn--ghost" href="' + OM.esc(OM.absLink('i/?o=' + o.id)) + '" target="_blank" rel="noopener">معاينة</a>';
    if (canEdit) h += '<button class="om-btn om-btn--ghost" id="d-edit">عدّلي الدعوة</button>';
    h += '<button class="om-btn om-btn--ghost" id="d-dl">نزّلي نسخة</button>';
    if (waHref) h += '<a class="om-btn om-btn--ghost" href="' + OM.esc(waHref) + '" target="_blank" rel="noopener">الدعم</a>';
    h += '</div>';
    if (o.status === 'delivered') {
      h += '<div style="margin-top:12px"><button class="om-btn om-btn--solid om-btn--wide" id="d-rate">' +
        (o.rating ? 'قيّمي تاني (' + o.rating + '/5)' : 'قيّمي الدعوة') + '</button></div>';
      if (o.feedback) h += '<p class="om-tiny muted" style="margin-top:8px">تقييمك: ' + OM.esc(o.feedback) + '</p>';
    }
    if (['pending_payment', 'receipt_review'].indexOf(o.status) > -1) {
      h += '<div style="margin-top:12px"><button class="om-btn om-btn--danger om-btn--wide" id="d-cancel">إلغاء الطلب</button></div>';
    }

    OM.sheet(orderTitle(o), h, { after: function (root) {
      var rb = $('#d-rsvps', root);
      if (rb && o.id) {
        OM.db.myRsvps(o.id).then(function (rows) {
          rb.innerHTML = rsvpListHtml(rows || []);
        }).catch(function () {
          rb.innerHTML = '<p class="om-sub">مش قادرين نجيب الردود دلوقتي.</p>';
        });
      }
      var c = $('#d-copy', root); if (c) c.onclick = function () { OM.copy(OM.absLink(o.delivered_link), 'اللينك اتنسخ'); };
      var e = $('#d-edit', root); if (e) e.onclick = function () { editAgain(o); };
      var dl = $('#d-dl', root); if (dl) dl.onclick = function () { downloadCopy(o); };
      var rt = $('#d-rate', root); if (rt) rt.onclick = function () { rateSheet(o); };
      var cc = $('#d-cancel', root); if (cc) cc.onclick = function () {
        OM.confirm('تلغي الطلب ده؟ مش هينفع ترجعيه تاني.', function () {
          OM.db.cancelOrder(o.id).then(function () { OM.closeSheet(); OM.toast('الطلب اتلغى'); loadOrders(); })
            .catch(function (er) { OM.toast(er.message); });
        });
      };
    } });
  }

  function editAgain(o) {
    D.encode(o.invitation_data || {}).then(function (packed) {
      var t = tokenFor(o.id);
      location.href = '../order/?from=' + encodeURIComponent(o.id) + (t ? '&t=' + encodeURIComponent(t) : '') + '#d=' + packed;
    }).catch(function () { OM.toast('مش قادرين نفتح النسخة، جرّبي تاني'); });
  }

  function tokenFor(id) {
    try {
      var a = JSON.parse(localStorage.getItem('om:myorders') || '[]');
      var hit = a.filter(function (x) { return x.id === id; })[0];
      return hit && hit.token;
    } catch (e) { return null; }
  }

  function downloadCopy(o) {
    var payload = { order: o.code, occasion: o.occasion, status: o.status,
      exported_at: new Date().toISOString(), invitation_data: o.invitation_data || {} };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'invitation-' + o.code + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    OM.toast('النسخة نزلت');
  }

  function rateSheet(o) {
    var h = '<p class="om-sub">إيه رأيك في الدعوة؟ رأيك بيساعدنا نعمل أحسن.</p>' +
      '<div id="r-stars" style="display:flex;gap:10px;justify-content:center;margin:14px 0 18px">' +
      [1, 2, 3, 4, 5].map(function (i) {
        return '<button class="om-x" data-r="' + i + '" style="width:46px;height:46px;font-size:22px;color:rgba(200,162,74,.35)">★</button>';
      }).join('') + '</div>' +
      '<div class="om-field"><label for="r-text">كلمة (اختياري)</label>' +
      '<textarea id="r-text" rows="3" placeholder="اكتبي أي حاجة تحبي تقوليها">' + OM.esc(o.feedback || '') + '</textarea></div>' +
      '<button class="om-btn om-btn--solid om-btn--wide" id="r-send">ابعتي التقييم</button>';
    var chosen = o.rating || 0;
    OM.sheet('تقييم الدعوة', h, { after: function (root) {
      function paint() {
        OM.$$('#r-stars button', root).forEach(function (b) {
          b.style.color = +b.dataset.r <= chosen ? 'var(--gold2)' : 'rgba(200,162,74,.35)';
        });
      }
      OM.$$('#r-stars button', root).forEach(function (b) {
        b.onclick = function () { chosen = +b.dataset.r; paint(); };
      });
      paint();
      $('#r-send', root).onclick = function () {
        if (!chosen) return OM.toast('اختاري كام نجمة');
        var b = this; b.disabled = true;
        OM.db.rate(o.id, chosen, ($('#r-text', root).value || '').trim())
          .then(function () { OM.closeSheet(); OM.toast('شكراً لتقييمك'); loadOrders(); })
          .catch(function (er) { b.disabled = false; OM.toast(er.message); });
      };
    } });
  }

  /* ---------------- بره الحساب ---------------- */
  function renderAuth(forceTrack) {
    if (forceTrack) S.tab = 'track';
    var tab = S.tab;
    var h = '<h1 class="om-h1">حسابك</h1>' +
      '<p class="om-sub">من هنا تتابعي طلباتك وتشوفي دعواتك في أي وقت.</p>' +
      '<div class="om-tabs">' +
      '<button class="om-tab ' + (tab === 'login' ? 'on' : '') + '" data-t="login">دخول</button>' +
      '<button class="om-tab ' + (tab === 'signup' ? 'on' : '') + '" data-t="signup">حساب جديد</button>' +
      '<button class="om-tab ' + (tab === 'track' ? 'on' : '') + '" data-t="track">تابعي بالكود</button>' +
      '</div><div id="auth-body"></div>';
    main(h);
    OM.$$('.om-tab').forEach(function (b) {
      b.onclick = function () { S.tab = b.dataset.t; renderAuth(); };
    });
    if (tab === 'signup') authSignup();
    else if (tab === 'track') authTrack();
    else authLogin();
  }

  function authLogin() {
    $('#auth-body').innerHTML =
      '<div class="om-card">' +
      '<div class="om-field"><label for="l-phone">رقم الموبايل</label>' +
      '<input id="l-phone" class="ltr" type="tel" inputmode="numeric" maxlength="13" placeholder="01xxxxxxxxx"></div>' +
      '<div class="om-field"><label for="l-pass">كلمة السر</label>' +
      '<input id="l-pass" type="password" autocomplete="current-password"></div>' +
      '<div class="om-err" id="l-err"></div>' +
      '<button class="om-btn om-btn--solid om-btn--wide" id="l-go" style="margin-top:8px">دخول</button>' +
      '</div>' +
      '<p class="om-tiny muted center" style="margin-top:16px">نسيتي كلمة السر؟ كلمينا على واتساب ونظبطها.</p>';
    $('#l-go').onclick = function () {
      var b = this, phone = $('#l-phone').value, pass = $('#l-pass').value;
      err('#l-err', '');
      if (!OM.phoneOk(phone)) return err('#l-err', 'الرقم لازم ١١ رقم ويبدأ بـ 01');
      if (!pass) return err('#l-err', 'اكتبي كلمة السر');
      b.disabled = true; b.innerHTML = '<span class="om-spin"></span> بنسجّل دخول…';
      OM.db.signIn({ phone: phone, password: pass }).then(function () {
        location.href = '../account/';
      }).catch(function (e) {
        b.disabled = false; b.textContent = 'دخول';
        err('#l-err', e.message);
      });
    };
  }

  function authSignup() {
    $('#auth-body').innerHTML =
      '<div class="om-card">' +
      '<div class="om-field"><label for="s-name">الاسم</label><input id="s-name" type="text" autocomplete="name"></div>' +
      '<div class="om-field"><label for="s-phone">رقم الموبايل</label>' +
      '<input id="s-phone" class="ltr" type="tel" inputmode="numeric" maxlength="13" placeholder="01xxxxxxxxx">' +
      '<div class="om-hint">حسابك بيتعمل برقمك. لو عندك طلب قديم عملتيه من غير حساب، هتضيفيه لحسابك من «تابعي طلب بالكود».</div></div>' +
      '<div class="om-field"><label for="s-pass">كلمة السر</label>' +
      '<input id="s-pass" type="password" autocomplete="new-password" placeholder="٦ حروف على الأقل"></div>' +
      '<div class="om-err" id="s-err"></div>' +
      '<button class="om-btn om-btn--solid om-btn--wide" id="s-go" style="margin-top:8px">اعملي حساب</button>' +
      '</div>';
    $('#s-go').onclick = function () {
      var b = this, name = $('#s-name').value.trim(), phone = $('#s-phone').value, pass = $('#s-pass').value;
      err('#s-err', '');
      if (name.length < 2) return err('#s-err', 'اكتبي اسمك');
      if (!OM.phoneOk(phone)) return err('#s-err', 'الرقم لازم ١١ رقم ويبدأ بـ 01');
      if (pass.length < 6) return err('#s-err', 'كلمة السر ٦ حروف على الأقل');
      b.disabled = true; b.innerHTML = '<span class="om-spin"></span> بنعمل الحساب…';
      OM.db.signUp({ name: name, phone: phone, password: pass }).then(function () {
        location.href = '../account/';
      }).catch(function (e) {
        b.disabled = false; b.textContent = 'اعملي حساب';
        err('#s-err', e.message);
      });
    };
  }

  function authTrack() {
    $('#auth-body').innerHTML =
      '<div class="om-card">' +
      '<div class="om-field"><label for="t-code">كود الطلب</label>' +
      '<input id="t-code" class="ltr" type="text" placeholder="ABC123" maxlength="10"></div>' +
      '<div class="om-field"><label for="t-phone">رقم الموبايل اللي طلبتي بيه</label>' +
      '<input id="t-phone" class="ltr" type="tel" inputmode="numeric" maxlength="13" placeholder="01xxxxxxxxx"></div>' +
      '<div class="om-err" id="t-err"></div>' +
      '<button class="om-btn om-btn--solid om-btn--wide" id="t-go" style="margin-top:8px">هاتي طلبي</button>' +
      '</div><div id="t-res" style="margin-top:16px"></div>';
    var last = null;
    try { last = JSON.parse(localStorage.getItem('om:myorders') || '[]')[0]; } catch (e) { }
    if (last) { $('#t-code').value = last.code || ''; $('#t-phone').value = last.phone || ''; }
    $('#t-go').onclick = function () {
      var b = this, code = $('#t-code').value.trim(), phone = $('#t-phone').value;
      err('#t-err', ''); $('#t-res').innerHTML = '';
      if (!code) return err('#t-err', 'اكتبي كود الطلب');
      if (!OM.phoneOk(phone)) return err('#t-err', 'الرقم لازم ١١ رقم ويبدأ بـ 01');
      b.disabled = true; b.innerHTML = '<span class="om-spin"></span> بندوّر…';
      OM.db.track(code, phone).then(function (r) {
        b.disabled = false; b.textContent = 'هاتي طلبي';
        if (!r || !r.found) {
          err('#t-err', 'مفيش طلب بالكود والرقم دول. راجعي الكود تاني.');
          return;
        }
        var o = r.order, ev = r.events || [];
        var h = '<div class="om-card om-card--gold">' +
          '<div class="om-card-h"><b>' + OM.esc(orderTitle(o)) + '</b>' + OM.pill(o.status) + '</div>' +
          '<div class="om-kv"><span>كود الطلب</span><b class="ltr">' + OM.esc(o.code) + '</b></div>' +
          '<div class="om-kv"><span>السعر</span><b>' + OM.money(o.price) + '</b></div>' +
          '<div class="om-kv"><span>اتعمل</span><b>' + OM.fmtDate(o.created_at, true) + '</b></div>' +
          '</div>';
        h += '<div class="om-card" style="margin-top:12px"><p class="om-sub" style="margin:0 0 10px">' + OM.esc(OM.st(o.status).desc) + '</p>' +
          '<div class="om-tl">';
        ev.forEach(function (e) {
          h += '<div class="om-tl-item"><b>' + OM.esc(OM.st(e.status).ar) + '</b>' +
            '<span>' + OM.fmtDate(e.at, true) + '</span>' + (e.note ? '<p>' + OM.esc(e.note) + '</p>' : '') + '</div>';
        });
        h += '</div></div>';
        if (o.status === 'due' || o.status === 'receipt_review') {
          h += '<div class="om-card om-card--gold" style="margin-top:12px">' +
            '<b class="gold">' + (o.status === 'due' ? 'الدعوة واقفة لحد الدفع' : 'الإيصال قيد المراجعة') + '</b>' +
            '<p class="om-sub" style="margin:6px 0 12px">' +
            (o.status === 'due'
              ? 'الردود وصلت الحد المجاني، فالدعوة وقفت مؤقتًا. حوّلي ' + OM.money(o.price) + ' على فودافون كاش أو إنستاباي، وابعتيلنا صورة التحويل على واتساب مع كود الطلب.'
              : 'بنراجع التحويل، وأول ما نتأكد الدعوة بترجع تفتح لوحدها.') + '</p>' +
            (OM.state.settings.support_whatsapp ? '<a class="om-btn om-btn--solid om-btn--wide" href="' +
              OM.esc(OM.waLink(OM.state.settings.support_whatsapp, 'مرحبا، عايزة أكمّل دفع الطلب ' + o.code)) +
              '" target="_blank" rel="noopener">كلّمينا على واتساب</a>' : '') + '</div>';
        }
        if (o.delivered_link) {
          h += '<div style="margin-top:12px"><a class="om-btn om-btn--solid om-btn--wide" href="' +
            OM.esc(OM.absLink(o.delivered_link)) + '" target="_blank" rel="noopener">افتحي دعوتك</a></div>';
        }
        if (S.profile && !o.customer_id) {
          h += '<button class="om-btn om-btn--ghost om-btn--wide" id="t-claim" style="margin-top:12px">ضيفي الطلب ده لحسابي</button>';
        }
        $('#t-res').innerHTML = h;
        var cl = $('#t-claim');
        if (cl) cl.onclick = function () {
          cl.disabled = true; cl.innerHTML = '<span class="om-spin"></span> بنضيفه…';
          OM.db.claimOrder(code, phone).then(function (r) {
            if (r && r.ok) { OM.toast('الطلب بقى في حسابك'); location.href = '../account/'; }
            else if (r && r.reason === 'taken') { cl.disabled = false; cl.textContent = 'الطلب ده مربوط بحساب تاني'; OM.toast('الطلب ده مربوط بحساب تاني، كلمينا على واتساب'); }
            else { cl.disabled = false; cl.textContent = 'ضيفي الطلب ده لحسابي'; OM.toast('مقدرناش نضيفه، جرّبي تاني'); }
          }).catch(function (e) {
            cl.disabled = false; cl.textContent = 'ضيفي الطلب ده لحسابي';
            OM.toast(e.message || 'مقدرناش نضيفه، جرّبي تاني');
          });
        };
      }).catch(function (e) {
        b.disabled = false; b.textContent = 'هاتي طلبي';
        err('#t-err', e.message || 'حصلت مشكلة، جرّبي تاني');
      });
    };
  }

  document.addEventListener('DOMContentLoaded', start);
})();
