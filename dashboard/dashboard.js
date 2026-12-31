/* لوحة الطلبات: نظرة عامة، الطلبات، العملاء، الأسعار والأكواد، المحتوى، الإعدادات، السجل. */
(function () {
  'use strict';
  var OM = window.OM, D = window.InviteDoc;
  var S = {
    tab: 'overview', stats: null, orders: [], customers: [], settings: {}, occasions: [],
    discounts: [], content: null, audit: [], busy: false,
    filter: { status: 'all', q: '', occasion: 'all', from: '', to: '', stale: false }
  };
  function $(s, r) { return (r || document).querySelector(s); }
  function main(h) { $('#om-main').innerHTML = h; }
  function toObj(rows) {
    if (Array.isArray(rows)) { var o = {}; rows.forEach(function (r) { o[r.key] = r.value; }); return o; }
    return rows || {};
  }

  /* ---------------- الإقلاع ---------------- */
  function start() {
    OM.boot({ needStaff: true }).then(function (s) {
      $('#om-who').innerHTML = OM.esc((s.name || 'الفريق')) + ' · ' +
        (s.role === 'developer' ? 'مطوّر' : 'إدارة') +
        ' · <a href="#" id="om-out">خروج</a>';
      $('#om-out').onclick = function (e) { e.preventDefault(); OM.db.signOut().then(function () { location.reload(); }); };
      OM.db.staff.settings().then(function (rows) { S.settings = toObj(rows); });
      OM.db.staff.occasions().then(function (o) { S.occasions = o || []; });
      go('overview');
    }).catch(function (code) {
      if (code === 'auth') renderLogin();
    });
  }

  function renderLogin() {
    $('#om-nav').hidden = true;
    main(
      '<div style="max-width:380px;margin:8vh auto 0">' +
      '<h1 class="om-h1 center">لوحة الطلبات</h1>' +
      '<p class="om-sub center">للفريق بس. دخول بالرقم وكلمة السر.</p>' +
      '<div class="om-card">' +
      '<div class="om-field"><label for="g-phone">رقم الموبايل</label>' +
      '<input id="g-phone" class="ltr" type="tel" inputmode="numeric" maxlength="13" placeholder="01xxxxxxxxx"></div>' +
      '<div class="om-field"><label for="g-pass">كلمة السر</label>' +
      '<input id="g-pass" type="password" autocomplete="current-password"></div>' +
      '<div class="om-err" id="g-err"></div>' +
      '<button class="om-btn om-btn--solid om-btn--wide" id="g-go">دخول</button>' +
      '</div>' +
      '<p class="om-tiny muted center" style="margin-top:18px">لو ده أول مرة: سجّل حساب عادي من <a href="../account/">صفحة الحساب</a>، وبعدها رقّيه من Supabase بالأمر اللي في README.</p>' +
      '</div>'
    );
    $('#g-go').onclick = function () {
      var b = this;
      $('#g-err').textContent = '';
      b.disabled = true; b.innerHTML = '<span class="om-spin"></span> بنسجّل دخول…';
      OM.db.signIn({ phone: $('#g-phone').value, password: $('#g-pass').value })
        .then(function (s) {
          if (s.role !== 'admin' && s.role !== 'developer') {
            b.disabled = false; b.textContent = 'دخول';
            $('#g-err').textContent = 'الحساب ده مش من الفريق. رقّيه من Supabase.';
            OM.db.signOut();
            return;
          }
          location.reload();
        })
        .catch(function (e) { b.disabled = false; b.textContent = 'دخول'; $('#g-err').textContent = e.message; });
    };
  }

  /* ---------------- الهيكل ---------------- */
  var TABS = [
    { id: 'overview', icon: '◈', label: 'نظرة' },
    { id: 'orders', icon: '☰', label: 'الطلبات' },
    { id: 'customers', icon: '◍', label: 'العملاء' },
    { id: 'pricing', icon: '◇', label: 'الأسعار' },
    { id: 'content', icon: '▤', label: 'المحتوى' },
    { id: 'settings', icon: '⚙', label: 'الإعدادات' },
    { id: 'audit', icon: '⌚', label: 'السجل' }
  ];

  function paintNav(badge) {
    var nav = $('#om-nav');
    nav.hidden = false;
    nav.innerHTML = TABS.map(function (t) {
      return '<button data-t="' + t.id + '" class="' + (S.tab === t.id ? 'on' : '') + '">' +
        '<i>' + t.icon + '</i>' + t.label +
        (t.id === 'orders' && badge ? '<span class="om-badge">' + badge + '</span>' : '') + '</button>';
    }).join('');
    OM.$$('#om-nav button').forEach(function (b) { b.onclick = function () { go(b.dataset.t); }; });
  }

  function go(tab) {
    S.tab = tab;
    paintNav(badgeCount(S.stats));
    main('<div class="om-skel" style="height:80px"></div><div class="om-skel"></div>');
    ({ overview: tabOverview, orders: tabOrders, customers: tabCustomers, pricing: tabPricing,
       content: tabContent, settings: tabSettings, audit: tabAudit }[tab] || tabOverview)();
  }

  /* ---------------- نظرة عامة ---------------- */
  function tabOverview() {
    OM.db.staff.stats().then(function (st) {
      S.stats = st;
      paintNav(badgeCount(st));
      var bs = st.by_status || {};
      var maxN = 1;
      Object.keys(bs).forEach(function (k) { if (bs[k] > maxN) maxN = bs[k]; });
      var bars = OM.STATUS_ORDER.filter(function (k) { return bs[k]; }).map(function (k) {
        return '<div class="om-bar"><span>' + OM.esc(OM.st(k).ar) + '</span>' +
          '<i style="width:' + Math.max(6, Math.round(bs[k] / maxN * 100)) + '%"></i>' +
          '<em>' + bs[k] + '</em></div>';
      }).join('') || '<p class="om-sub" style="margin:0">لسه مفيش طلبات.</p>';

      var occMax = 1;
      (st.top_occasions || []).forEach(function (o) { if (o.n > occMax) occMax = o.n; });
      var occBars = (st.top_occasions || []).map(function (o) {
        return '<div class="om-bar"><span>' + OM.esc(OM.occName(o.occasion)) + '</span>' +
          '<i style="width:' + Math.max(6, Math.round(o.n / occMax * 100)) + '%"></i><em>' + o.n + '</em></div>';
      }).join('');

      var conv = '';
      if (st.editors_7d) {
        conv = '<div class="om-kv"><span>بدأوا يعدّلوا (٧ أيام)</span><b>' + st.editors_7d + '</b></div>' +
          '<div class="om-kv"><span>طلبوا</span><b>' + st.orders_7d + ' (' +
          Math.round(st.orders_7d / st.editors_7d * 100) + '%)</b></div>' +
          '<div class="om-kv"><span>دفعوا</span><b>' + st.paid_total + '</b></div>';
      } else {
        conv = '<p class="om-sub" style="margin:0">تتبّع التحويل بيبدأ لما المحرر يبعت إشارة كل ما حد يبدأ يعدّل. لو الأرقام فاضية، السطر ده لسه مش متوصل في صفحة المحرر.</p>';
      }

      var alerts = '';
      if (st.due_count) alerts += '<a class="om-item" href="#" data-jump="due"><div class="om-item-top">' +
        '<b class="om-item-name">' + st.due_count + ' طلب عدّى الخمسة ردود ومستني دفع</b>' +
        '<span class="om-pill om-pill--due">مستحق</span></div>' +
        '<div class="om-item-meta"><span>' + OM.money(st.due_amount || 0) + ' مستنية</span></div></a>';
      if (st.awaiting) alerts += '<a class="om-item" href="#" data-jump="review"><div class="om-item-top">' +
        '<b class="om-item-name">' + st.awaiting + ' إيصال مستني مراجعة</b><span class="om-pill om-pill--receipt_review">راجع</span></div>' +
        '<div class="om-item-meta"><span>افتح الطلبات واتأكد من التحويل</span></div></a>';
      if (st.stale_unpaid) alerts += '<a class="om-item" href="#" data-jump="stale"><div class="om-item-top">' +
        '<b class="om-item-name">' + st.stale_unpaid + ' طلب من غير دفع من ٢٤ ساعة</b><span class="om-pill om-pill--pending_payment">متابعة</span></div>' +
        '<div class="om-item-meta"><span>ابعتلها تذكير على واتساب</span></div></a>';

      var dueBanner = st.due_count ? (
        '<button class="om-card om-card--gold" id="due-banner" style="width:100%;text-align:right;margin-bottom:14px">' +
        '<div style="font-size:30px;line-height:1.2;font-weight:600">' + st.due_count + '</div>' +
        '<div style="font-size:15px;margin-top:2px">' + (st.due_count === 1 ? 'طلب مقفول' : 'طلبات مقفولة') +
        ' ومستنية دفع · ' + OM.money(st.due_amount || 0) + '</div>' +
        '<div class="om-tiny muted" style="margin-top:6px">الدعوة بتفضل مقفولة لحد ما يدفعوا</div>' +
        '</button>') : '';

      main(
        dueBanner +
        (alerts ? '<h2 class="om-h2">محتاج منك دلوقتي</h2><div class="om-list">' + alerts + '</div>' : '') +
        '<h2 class="om-h2">الأرقام</h2>' +
        '<div class="om-stats">' +
        stat(st.today_orders, 'طلبات النهارده') +
        stat(OM.money(st.today_revenue), 'إيراد النهارده') +
        stat(OM.money(st.month_revenue), 'إيراد الشهر') +
        stat(st.awaiting, 'إيصالات مستنية') +
        '</div>' +
        '<div class="om-card" style="margin-top:12px">' +
        '<div class="om-kv"><span>طلبات الشهر</span><b>' + st.month_orders + '</b></div>' +
        '<div class="om-kv"><span>متوسط التقييم</span><b>' + (st.rating_avg ? '<span class="ltr">' + st.rating_avg + ' / 5</span> (' + st.ratings + ')' : 'لسه مفيش') + '</b></div>' +
        conv +
        '</div>' +
        '<h2 class="om-h2">الطلبات بالحالة</h2><div class="om-card"><div class="om-bars">' + bars + '</div></div>' +
        '<h2 class="om-h2">أكتر المناسبات</h2><div class="om-card"><div class="om-bars">' + (occBars || '<p class="om-sub" style="margin:0">لسه مفيش.</p>') + '</div></div>'
      );
      var db = $('#due-banner');
      if (db) db.onclick = function () { S.filter.status = 'due'; S.filter.stale = false; go('orders'); };
      OM.$$('[data-jump]').forEach(function (a) {
        a.onclick = function (e) {
          e.preventDefault();
          if (a.dataset.jump === 'review') { S.filter.status = 'receipt_review'; S.filter.stale = false; }
          else if (a.dataset.jump === 'due') { S.filter.status = 'due'; S.filter.stale = false; }
          else { S.filter.status = 'all'; S.filter.stale = true; }
          go('orders');
        };
      });
    }).catch(function (e) {
      main('<div class="om-empty"><b>مش قادرين نجيب الأرقام</b>' + OM.esc(e.message) +
        '<div style="margin-top:14px"><button class="om-btn om-btn--ghost" onclick="location.reload()">جرّب تاني</button></div></div>');
    });
  }
  function badgeCount(st) {
    if (!st) return 0;
    return (st.awaiting || 0) + (st.due_count || 0);
  }
  function stat(v, label) { return '<div class="om-stat"><b>' + v + '</b><span>' + label + '</span></div>'; }

  /* ---------------- الطلبات ---------------- */
  function tabOrders() {
    var f = S.filter;
    main(
      '<h2 class="om-h2">الطلبات</h2>' +
      '<div class="om-field" style="margin-bottom:10px">' +
      '<input id="o-q" type="search" placeholder="دوّر بالاسم أو الرقم أو كود الطلب" value="' + OM.esc(f.q) + '"></div>' +
      '<div class="om-tabs" id="o-status">' +
      ['all'].concat(OM.STATUS_ORDER).map(function (k) {
        return '<button class="om-tab ' + (f.status === k ? 'on' : '') + '" data-s="' + k + '">' +
          (k === 'all' ? 'الكل' : OM.st(k).ar) + '</button>';
      }).join('') +
      '<button class="om-tab ' + (f.stale ? 'on' : '') + '" data-s="__stale">محتاج متابعة</button>' +
      '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">' +
      '<select id="o-occ" class="om-field" style="flex:1;min-width:130px;padding:10px;border-radius:10px;background:rgba(255,253,248,.05);color:var(--ink);border:1px solid var(--line-2)">' +
      '<option value="all">كل المناسبات</option>' +
      S.occasions.map(function (o) {
        return '<option value="' + OM.esc(o.id) + '"' + (f.occasion === o.id ? ' selected' : '') + '>' + OM.esc(o.name_ar) + '</option>';
      }).join('') + '</select>' +
      '<input id="o-from" type="date" value="' + OM.esc(f.from) + '" style="flex:1;min-width:130px;padding:10px;border-radius:10px;background:rgba(255,253,248,.05);color:var(--ink);border:1px solid var(--line-2)">' +
      '</div>' +
      '<div id="o-list"><div class="om-skel"></div><div class="om-skel"></div></div>'
    );
    $('#o-q').addEventListener('input', debounce(function () { S.filter.q = this.value; loadOrders(); }, 350));
    OM.$$('#o-status .om-tab').forEach(function (b) {
      b.onclick = function () {
        var v = b.dataset.s;
        if (v === '__stale') { S.filter.stale = true; S.filter.status = 'all'; }
        else { S.filter.stale = false; S.filter.status = v; }
        tabOrders();
      };
    });
    $('#o-occ').onchange = function () { S.filter.occasion = this.value; loadOrders(); };
    $('#o-from').onchange = function () { S.filter.from = this.value; loadOrders(); };
    loadOrders();
  }

  /* ---------------- الردود ---------------- */
  function renderRsvps(box, rows) {
    if (!box) return;
    if (!rows.length) { box.innerHTML = '<p class="om-sub" style="margin:10px 0 0">مفيش ردود لسه.</p>'; return; }
    var yes = rows.filter(function (r) { return r.attending; });
    var heads = yes.reduce(function (n, r) { return n + (+r.guests || 1); }, 0);
    box.innerHTML = '<p class="om-sub" style="margin:10px 0 8px">' + yes.length + ' أكّدوا · ' + heads + ' فرد متوقع · ' +
      (rows.length - yes.length) + ' اعتذروا</p>' +
      '<div class="om-list">' + rows.map(function (r) {
        return '<div class="om-item"><div class="om-item-top"><b class="om-item-name">' + OM.esc(r.guest_name || 'بدون اسم') + '</b>' +
          '<span class="om-pill ' + (r.attending ? 'om-pill--paid' : 'om-pill--cancelled') + '">' +
          (r.attending ? 'هيحضر' : 'مش هيحضر') + '</span></div>' +
          '<div class="om-item-meta">' + (r.attending ? '<span>' + (+r.guests || 1) + ' أفراد</span>' : '') +
          (r.phone ? '<span class="ltr">' + OM.esc(r.phone) + '</span>' : '') +
          '<span>' + OM.fromNow(r.created_at) + '</span></div>' +
          (r.message ? '<p class="om-sub" style="margin:6px 0 0">' + OM.esc(r.message) + '</p>' : '') +
          '</div>';
      }).join('') + '</div>';
  }

  function csvCell(v) {
    var t = (v == null ? '' : String(v)).replace(/"/g, '""');
    return '"' + t + '"';
  }

  function downloadRsvpsCsv(o, rows) {
    var head = ['الاسم', 'الحضور', 'عدد الأفراد', 'الموبايل', 'الرسالة', 'الوقت'];
    var lines = [head.map(csvCell).join(',')];
    rows.forEach(function (r) {
      lines.push([r.guest_name, r.attending ? 'هيحضر' : 'مش هيحضر', (+r.guests || 0),
        r.phone || '', r.message || '', OM.fmtDate(r.created_at, true)].map(csvCell).join(','));
    });
    /* BOM عشان إكسل يفتح العربي صح */
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var name = 'ردود-' + (o.guest_name || o.code || 'طلب').replace(/[\\/:*?"<>|]/g, '-') +
      '-' + (o.created_at ? String(o.created_at).slice(0, 10) : '') + '.csv';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    OM.toast('نزل الملف');
  }

  function debounce(fn, ms) {
    var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); };
  }

  function loadOrders() {
    var box = $('#o-list'); if (!box) return;
    box.innerHTML = '<div class="om-skel"></div><div class="om-skel"></div>';
    OM.db.staff.orders(S.filter).then(function (rows) {
      S.orders = rows || [];
      if (!S.orders.length) {
        box.innerHTML = '<div class="om-empty"><b>مفيش طلبات بالفلتر ده</b>غيّر الفلتر أو امسح البحث.</div>';
        return;
      }
      box.innerHTML = '<div class="om-list">' + S.orders.map(function (row) {
        var o = row.order;
        var stale = o.status === 'live' && (Date.now() - new Date(o.created_at)) > 24 * 3600 * 1000;
        var rc = o.replies_count == null ? null : +o.replies_count;
        var lim = o.free_replies == null ? 5 : +o.free_replies;
        var repliesChip = rc == null ? '' : '<span' + (rc >= lim ? ' style="color:var(--warn)"' : '') + '>' + rc + ' / ' + lim + ' ردود</span>';
        return '<button class="om-item" data-id="' + OM.esc(o.id) + '">' +
          '<div class="om-item-top"><b class="om-item-name">' + OM.esc(o.guest_name || 'بدون اسم') + '</b>' + OM.pill(o.status) + '</div>' +
          '<div class="om-item-meta"><span class="ltr">#' + OM.esc(o.code) + '</span>' +
          '<span>' + OM.esc(OM.occName(o.occasion)) + '</span>' +
          '<span>' + OM.money(o.price) + '</span>' +
          repliesChip +
          '<span>' + OM.fromNow(o.created_at) + '</span>' +
          (stale ? '<span style="color:var(--warn)">محتاج متابعة</span>' : '') + '</div></button>';
      }).join('') + '</div>';
      OM.$$('#o-list .om-item').forEach(function (b) {
        b.onclick = function () { openOrder(b.dataset.id); };
      });
    }).catch(function (e) {
      box.innerHTML = '<div class="om-empty"><b>مش قادرين نجيب الطلبات</b>' + OM.esc(e.message) + '</div>';
    });
  }

  /* ---------------- تفاصيل الطلب ---------------- */
  function openOrder(id) {
    OM.db.staff.order(id).then(function (res) {
      var o = res.order, ev = res.events || [];
      var next = OM.st(o.status).next || [];
      var cust = o.guest_phone || '';
      var waCust = cust ? OM.waLink(cust, deliveryMsg(o)) : '';
      var sup = S.settings.support_whatsapp || '';

      var h =
        '<div class="om-card" style="margin-bottom:12px">' +
        '<div class="om-card-h"><b>' + OM.esc(o.guest_name || 'بدون اسم') + '</b>' + OM.pill(o.status) + '</div>' +
        '<div class="om-kv"><span>الموبايل</span><b class="ltr">' + OM.esc(cust || '—') + '</b></div>' +
        '<div class="om-kv"><span>كود الطلب</span><b class="ltr">' + OM.esc(o.code) + '</b></div>' +
        '<div class="om-kv"><span>المناسبة</span><b>' + OM.esc(OM.occName(o.occasion)) + '</b></div>' +
        '<div class="om-kv"><span>السعر</span><b>' + OM.money(o.price) + (o.discount_value ? ' (خصم ' + OM.money(o.discount_value) + ')' : '') + '</b></div>' +
        '<div class="om-kv"><span>اتعمل</span><b>' + OM.fmtDate(o.created_at, true) + '</b></div>' +
        (o.paid_at ? '<div class="om-kv"><span>اتدفع</span><b>' + OM.fmtDate(o.paid_at, true) + '</b></div>' : '') +
        (o.version > 1 ? '<div class="om-kv"><span>نسخة</span><b>' + o.version + '</b></div>' : '') +
        '</div>' +

        (function () {
          var rc = o.replies_count == null ? 0 : +o.replies_count;
          var lim = o.free_replies == null ? 5 : +o.free_replies;
          var left = Math.max(0, lim - rc);
          return '<div class="om-card" style="margin-bottom:12px">' +
            '<div class="om-card-h"><b>الردود</b><b class="ltr" style="font-size:19px">' + rc + ' / ' + lim + '</b></div>' +
            '<div class="om-bars" style="margin-top:8px"><div class="om-bar">' +
            '<span>' + (rc >= lim ? 'وصلت الحد' : 'فاضل ' + left + (left === 1 ? ' رد' : ' ردود')) + '</span>' +
            '<i style="width:' + Math.min(100, Math.round(rc / Math.max(lim, 1) * 100)) + '%"></i><em>' + rc + '</em></div></div>' +
            '<div id="s-rsvps"><p class="om-sub" style="margin:10px 0 0">بنجيب الردود…</p></div>' +
            '<div class="om-btn-row" style="margin-top:12px">' +
            '<button class="om-btn om-btn--ghost" id="s-csv">نزّل الردود (CSV)</button></div>' +
            '</div>';
        })() +

        '<div class="om-btn-row" style="margin-bottom:12px">' +
        (waCust ? '<a class="om-btn om-btn--solid" href="' + OM.esc(waCust) + '" target="_blank" rel="noopener">واتساب العميلة</a>' : '') +
        '<button class="om-btn om-btn--ghost" id="s-copy-code">انسخ الكود</button>' +
        '<a class="om-btn om-btn--ghost" href="tel:' + OM.esc(cust) + '">اتصل</a>' +
        '</div>' +

        '<h2 class="om-h2" style="margin-top:18px">تغيير الحالة</h2>' +
        '<div class="om-card"><p class="om-sub" style="margin-top:0">' + OM.esc(OM.st(o.status).desc) + '</p>' +
        (next.length ? '<div class="om-btn-row">' + next.map(function (n) {
          return '<button class="om-btn ' + (n.tone === 'ok' ? 'om-btn--solid' : n.tone === 'danger' ? 'om-btn--danger' : 'om-btn--ghost') +
            '" data-to="' + n.to + '">' + OM.esc(n.label) + '</button>';
        }).join('') + '</div>' : '<p class="om-tiny muted" style="margin:0">مفيش خطوة بعد كده.</p>') +
        '</div>' +

        '<h2 class="om-h2">الإيصال</h2>' +
        '<div class="om-card" id="s-receipt"><p class="om-sub" style="margin:0">بندوّر على صورة الإيصال…</p></div>' +

        '<h2 class="om-h2">الدعوة</h2>' +
        '<div class="om-card">' +
        (o.invitation_link ? '<div class="om-frame" style="max-width:280px"><iframe src="' + OM.esc(OM.absLink(o.invitation_link)) + '" title="معاينة"></iframe></div>' : '<p class="om-sub">مفيش لينك دعوة محفوظ.</p>') +
        (o.invitation_link ? '<div class="om-btn-row" style="margin-top:12px"><a class="om-btn om-btn--ghost" href="' + OM.esc(OM.absLink(o.invitation_link)) + '" target="_blank" rel="noopener">افتح الدعوة</a>' +
          '<button class="om-btn om-btn--ghost" id="s-copy-inv">انسخ لينك الدعوة</button></div>' : '') +
        '</div>' +

        '<h2 class="om-h2">لينك التسليم</h2>' +
        '<div class="om-card">' +
        '<p class="om-sub" style="margin-top:0">ده اللينك اللي بيتبعت للعميلة وبيظهر في حسابها.</p>' +
        '<div class="om-field"><input id="s-link" class="ltr" type="url" placeholder="https://…" value="' + OM.esc(OM.absLink(o.delivered_link || o.invitation_link || '')) + '"></div>' +
        '<div class="om-btn-row"><button class="om-btn om-btn--ghost" id="s-save-link">حفظ اللينك</button>' +
        (waCust ? '<a class="om-btn om-btn--solid" href="' + OM.esc(waCust) + '" target="_blank" rel="noopener">ابعتها واتساب</a>' : '') + '</div>' +
        '</div>' +

        '<h2 class="om-h2">ملاحظة داخلية</h2>' +
        '<div class="om-card">' +
        '<div class="om-field"><textarea id="s-note" rows="3" placeholder="ملاحظة للفريق بس، العميلة مش بتشوفها">' + OM.esc(o.admin_note || '') + '</textarea></div>' +
        '<button class="om-btn om-btn--ghost om-btn--wide" id="s-save-note">حفظ الملاحظة</button>' +
        '</div>' +

        '<h2 class="om-h2">الخط الزمني</h2>' +
        '<div class="om-card"><div class="om-tl">' + ev.map(function (e) {
          return '<div class="om-tl-item"><b>' + OM.esc(OM.st(e.status).ar) + '</b>' +
            '<span>' + OM.fmtDate(e.created_at, true) + (e.actor_label ? ' · ' + OM.esc(e.actor_label) : '') + '</span>' +
            (e.note ? '<p>' + OM.esc(e.note) + '</p>' : '') + '</div>';
        }).join('') + '</div></div>' +
        (sup ? '<p class="om-tiny muted center" style="margin-top:16px">الدعم على ' + OM.esc(sup) + '</p>' : '');

      OM.sheet(o.guest_name || 'الطلب', h, { after: function (root) {
        $('#s-copy-code', root).onclick = function () { OM.copy(o.code, 'الكود اتنسخ'); };
        var ci = $('#s-copy-inv', root); if (ci) ci.onclick = function () { OM.copy(OM.absLink(o.invitation_link), 'اللينك اتنسخ'); };

        var rsvpBox = $('#s-rsvps', root);
        var rsvpRows = [];
        OM.db.staff.rsvps(o.id).then(function (rows) {
          rsvpRows = rows || [];
          renderRsvps(rsvpBox, rsvpRows);
        }).catch(function (e) {
          if (rsvpBox) rsvpBox.innerHTML = '<p class="om-sub" style="margin:10px 0 0">مش قادرين نجيب الردود: ' + OM.esc(e.message) + '</p>';
        });
        var csvBtn = $('#s-csv', root);
        if (csvBtn) csvBtn.onclick = function () {
          if (!rsvpRows.length) { OM.toast('مفيش ردود لسه'); return; }
          downloadRsvpsCsv(o, rsvpRows);
        };

        OM.$$('[data-to]', root).forEach(function (b) {
          b.onclick = function () {
            var to = b.dataset.to;
            askNote(to, function (note) {
              b.disabled = true;
              OM.db.staff.setStatus(o.id, to, note).then(function () {
                OM.closeSheet(); OM.toast('الحالة اتغيّرت لـ ' + OM.st(to).ar);
                go(S.tab);
              }).catch(function (e) { b.disabled = false; OM.toast(e.message); });
            });
          };
        });

        OM.db.staff.receiptUrl(o).then(function (url) {
          var box = $('#s-receipt', root);
          if (!box) return;
          if (!o.receipt_path) { box.innerHTML = '<p class="om-sub" style="margin:0">مفيش إيصال مرفوع لسه.</p>'; return; }
          if (!url) { box.innerHTML = '<p class="om-sub" style="margin:0">الإيصال مرفوع بس مش قادرين نفتحه دلوقتي (' + OM.esc(o.receipt_path) + ').</p>'; return; }
          box.innerHTML = '<a class="om-receipt" href="' + OM.esc(url) + '" target="_blank" rel="noopener">' +
            '<img src="' + OM.esc(url) + '" alt="الإيصال"></a>' +
            '<p class="om-tiny muted" style="margin:8px 0 0">اضغط على الصورة تفتح بحجمها.</p>';
        });

        $('#s-save-link', root).onclick = function () {
          var v = $('#s-link', root).value.trim();
          var b = this; b.disabled = true;
          OM.db.staff.setDelivered(o.id, v).then(function () {
            b.disabled = false; OM.toast('اللينك اتحفظ'); o.delivered_link = v;
          }).catch(function (e) { b.disabled = false; OM.toast(e.message); });
        };
        $('#s-save-note', root).onclick = function () {
          var b = this; b.disabled = true;
          OM.db.staff.setNote(o.id, $('#s-note', root).value.trim()).then(function () {
            b.disabled = false; OM.toast('الملاحظة اتحفظت');
          }).catch(function (e) { b.disabled = false; OM.toast(e.message); });
        };
      } });
    }).catch(function (e) { OM.toast(e.message || 'مش قادرين نفتح الطلب'); });
  }

  function deliveryMsg(o) {
    var link = OM.absLink(o.delivered_link || o.invitation_link || '');
    return 'أهلاً ' + (o.guest_name || '') + '، دعوتك على OUR MEMORIES جاهزة.\n\n' + link +
      '\n\nابعتي اللينك ده لكل الضيوف على واتساب. لو محتاجة أي تعديل، كلميني.';
  }

  function askNote(to, done) {
    var h = '<p class="om-sub">تحب تضيف ملاحظة على الخطوة دي؟ (اختياري)</p>' +
      '<div class="om-field"><textarea id="n-text" rows="2" placeholder="مثال: التحويل وصل من رقم تاني"></textarea></div>' +
      '<div class="om-btn-row"><button class="om-btn om-btn--solid" id="n-ok">تمام، ' + OM.esc(OM.st(to).ar) + '</button>' +
      '<button class="om-btn om-btn--ghost" id="n-no">رجوع</button></div>';
    OM.sheet('تأكيد', h, { after: function (root) {
      $('#n-ok', root).onclick = function () { var v = $('#n-text', root).value.trim(); OM.closeSheet(); done(v); };
      $('#n-no', root).onclick = OM.closeSheet;
    } });
  }

  /* ---------------- العملاء ---------------- */
  function tabCustomers() {
    main('<h2 class="om-h2">العملاء</h2>' +
      '<div class="om-field"><input id="c-q" type="search" placeholder="دوّر بالاسم أو الرقم"></div>' +
      '<div id="c-list"><div class="om-skel"></div></div>');
    $('#c-q').addEventListener('input', debounce(loadCustomers, 350));
    loadCustomers();
  }
  function loadCustomers() {
    var q = $('#c-q') ? $('#c-q').value : '';
    var box = $('#c-list'); if (!box) return;
    OM.db.staff.customers(q).then(function (rows) {
      if (!rows || !rows.length) { box.innerHTML = '<div class="om-empty"><b>مفيش عملاء</b>لسه محصلش أي طلب.</div>'; return; }
      S.customers = rows;
      box.innerHTML = '<div class="om-list">' + rows.map(function (c, i) {
        return '<button class="om-item" data-i="' + i + '"><div class="om-item-top">' +
          '<b class="om-item-name">' + OM.esc(c.name || 'بدون اسم') + (c.blocked ? ' · موقوف' : '') + '</b>' +
          '<span class="om-tiny muted">' + c.orders + ' طلب</span></div>' +
          '<div class="om-item-meta"><span class="ltr">' + OM.esc(c.phone) + '</span>' +
          '<span>' + OM.money(c.spent) + '</span>' +
          (c.last ? '<span>' + OM.fromNow(c.last) + '</span>' : '') + '</div></button>';
      }).join('') + '</div>';
      OM.$$('#c-list .om-item').forEach(function (b) {
        b.onclick = function () { openCustomer(S.customers[+b.dataset.i]); };
      });
    }).catch(function (e) { box.innerHTML = '<div class="om-empty"><b>مش قادرين نجيب العملاء</b>' + OM.esc(e.message) + '</div>'; });
  }
  function openCustomer(c) {
    var h = '<div class="om-card">' +
      '<div class="om-kv"><span>الاسم</span><b>' + OM.esc(c.name || '—') + '</b></div>' +
      '<div class="om-kv"><span>الموبايل</span><b class="ltr">' + OM.esc(c.phone) + '</b></div>' +
      '<div class="om-kv"><span>الطلبات</span><b>' + c.orders + '</b></div>' +
      '<div class="om-kv"><span>إجمالي المدفوع</span><b>' + OM.money(c.spent) + '</b></div>' +
      '<div class="om-kv"><span>آخر طلب</span><b>' + (c.last ? OM.fmtDate(c.last) : '—') + '</b></div>' +
      '<div class="om-kv"><span>حساب</span><b>' + (c.id ? 'مسجّل' : 'من غير حساب') + '</b></div>' +
      '</div>' +
      '<div class="om-btn-row" style="margin-top:12px">' +
      (c.phone ? '<a class="om-btn om-btn--solid" href="' + OM.esc(OM.waLink(c.phone, 'أهلاً ' + (c.name || '') + '، بخصوص طلبك على OUR MEMORIES')) + '" target="_blank" rel="noopener">واتساب</a>' : '') +
      (c.id ? '<button class="om-btn ' + (c.blocked ? 'om-btn--ok' : 'om-btn--danger') + '" id="c-block">' +
        (c.blocked ? 'إلغاء الحظر' : 'حظر الحساب') + '</button>' : '') +
      '</div>';
    OM.sheet(c.name || c.phone, h, { after: function (root) {
      var b = $('#c-block', root);
      if (b) b.onclick = function () {
        var to = !c.blocked;
        b.disabled = true;
        OM.db.staff.updateCustomer({ id: c.id, phone: c.phone, blocked: to })
          .then(function () { OM.closeSheet(); OM.toast(to ? 'الحساب اتحظر' : 'الحظر اتلغى'); go('customers'); })
          .catch(function (e) { b.disabled = false; OM.toast(e.message); });
      };
    } });
  }

  /* ---------------- الأسعار والأكواد ---------------- */
  function tabPricing() {
    Promise.all([OM.db.staff.occasions(), OM.db.staff.discounts()]).then(function (r) {
      S.occasions = r[0] || []; S.discounts = r[1] || [];
      main(
        '<h2 class="om-h2">سعر كل مناسبة</h2>' +
        '<div class="om-card"><p class="om-sub" style="margin-top:0">السعر ده اللي بيظهر للعميلة في شاشة الطلب. غيّره واتحفظ على طول.</p>' +
        S.occasions.map(function (o) {
          return '<div class="om-switch"><div><b>' + OM.esc(o.name_ar) + '</b>' +
            '<small>' + (o.active ? 'متاحة' : 'مقفولة') + '</small></div>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
            '<input class="ltr" data-price="' + OM.esc(o.id) + '" type="number" min="0" step="10" value="' + o.price + '" ' +
            'style="width:92px;padding:9px;border-radius:9px;background:rgba(255,253,248,.06);border:1px solid var(--line-2);color:var(--ink)">' +
            '<button class="om-tog ' + (o.active ? 'on' : '') + '" data-occ="' + OM.esc(o.id) + '" data-active="' + (o.active ? 1 : 0) + '"></button>' +
            '</div></div>';
        }).join('') + '</div>' +

        '<h2 class="om-h2">أكواد الخصم</h2>' +
        '<div class="om-list" id="d-list">' + (S.discounts.length ? S.discounts.map(function (d) {
          return '<div class="om-item"><div class="om-item-top"><b class="om-item-name ltr">' + OM.esc(d.code) + '</b>' +
            '<span class="om-pill ' + (d.active ? 'om-pill--ready' : 'om-pill--cancelled') + '">' + (d.active ? 'شغال' : 'متوقف') + '</span></div>' +
            '<div class="om-item-meta"><span>' + (d.type === 'percent' ? d.value + '%' : OM.money(d.value)) + '</span>' +
            '<span>استُخدم ' + (d.used_count || 0) + (d.usage_limit ? ' من ' + d.usage_limit : '') + '</span>' +
            (d.expires_at ? '<span>لحد ' + OM.fmtDate(d.expires_at) + '</span>' : '') + '</div>' +
            '<div class="om-btn-row" style="margin-top:10px">' +
            '<button class="om-btn om-btn--sm om-btn--ghost" data-toggle="' + OM.esc(d.code) + '">' + (d.active ? 'وقّف' : 'شغّل') + '</button>' +
            '<button class="om-btn om-btn--sm om-btn--danger" data-del="' + OM.esc(d.code) + '">امسح</button>' +
            '</div></div>';
        }).join('') : '<div class="om-empty"><b>مفيش أكواد</b>زوّد كود من تحت.</div>') + '</div>' +

        '<div class="om-card" style="margin-top:14px">' +
        '<div class="om-card-h"><b>كود جديد</b></div>' +
        '<div class="om-field"><label>الكود</label><input id="nd-code" class="ltr" placeholder="NOUR10"></div>' +
        '<div class="om-field"><label>النوع</label><select id="nd-type"><option value="percent">نسبة %</option><option value="fixed">مبلغ ثابت</option></select></div>' +
        '<div class="om-field"><label>القيمة</label><input id="nd-value" class="ltr" type="number" min="1" placeholder="10"></div>' +
        '<div class="om-field"><label>آخر يوم (اختياري)</label><input id="nd-exp" type="date"></div>' +
        '<div class="om-field"><label>أقصى عدد استخدامات (اختياري)</label><input id="nd-limit" class="ltr" type="number" min="1"></div>' +
        '<button class="om-btn om-btn--solid om-btn--wide" id="nd-save">احفظ الكود</button>' +
        '</div>'
      );

      OM.$$('[data-price]').forEach(function (inp) {
        inp.onchange = function () {
          var id = inp.dataset.price, occ = S.occasions.filter(function (x) { return x.id === id; })[0];
          OM.db.staff.saveOccasion({ id: id, name_ar: occ.name_ar, price: Number(inp.value), active: occ.active, sort: occ.sort })
            .then(function () { OM.toast('السعر اتحدّث'); })
            .catch(function (e) { OM.toast(e.message); });
        };
      });
      OM.$$('[data-occ]').forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.occ, on = b.dataset.active === '1';
          var occ = S.occasions.filter(function (x) { return x.id === id; })[0];
          OM.db.staff.saveOccasion({ id: id, name_ar: occ.name_ar, price: occ.price, active: !on, sort: occ.sort })
            .then(function () { OM.toast(!on ? 'المناسبة اتفعّلت' : 'المناسبة اتقفلت'); go('pricing'); })
            .catch(function (e) { OM.toast(e.message); });
        };
      });
      OM.$$('[data-toggle]').forEach(function (b) {
        b.onclick = function () {
          var code = b.dataset.toggle;
          var d = S.discounts.filter(function (x) { return x.code === code; })[0];
          OM.db.staff.saveDiscount(Object.assign({}, d, { active: !d.active }))
            .then(function () { go('pricing'); }).catch(function (e) { OM.toast(e.message); });
        };
      });
      OM.$$('[data-del]').forEach(function (b) {
        b.onclick = function () {
          var code = b.dataset.del;
          OM.confirm('تمسح الكود ' + code + '؟', function () {
            OM.db.staff.deleteDiscount(code).then(function () { go('pricing'); }).catch(function (e) { OM.toast(e.message); });
          });
        };
      });
      $('#nd-save').onclick = function () {
        var b = this; b.disabled = true;
        OM.db.staff.saveDiscount({
          code: $('#nd-code').value, type: $('#nd-type').value,
          value: Number($('#nd-value').value), expires_at: $('#nd-exp').value || null,
          usage_limit: $('#nd-limit').value || null, active: true
        }).then(function () { OM.toast('الكود اتحفظ'); go('pricing'); })
          .catch(function (e) { b.disabled = false; OM.toast(e.message); });
      };
    }).catch(function (e) {
      main('<div class="om-empty"><b>مش قادرين نفتح الأسعار</b>' + OM.esc(e.message) + '</div>');
    });
  }

  /* ---------------- المحتوى ---------------- */
  function tabContent() {
    OM.db.staff.content().then(function (c) {
      S.content = c;
      function rows(title, list, table, extra) {
        return '<h2 class="om-h2">' + title + '</h2><div class="om-card">' +
          (list && list.length ? list.map(function (r) {
            return '<div class="om-switch"><div><b>' + OM.esc(r.name_ar || r.id) + '</b>' +
              (extra ? '<small>' + OM.esc(r[extra] || '') + '</small>' : '') + '</div>' +
              '<button class="om-tog ' + (r.active ? 'on' : '') + '" data-t="' + table + '" data-id="' + OM.esc(r.id) + '" data-a="' + (r.active ? 1 : 0) + '"></button></div>';
          }).join('') : '<p class="om-sub" style="margin:0">مفيش صفوف.</p>') + '</div>';
      }
      main(
        '<h2 class="om-h2">إيه اللي بيظهر للعميلة</h2>' +
        '<p class="om-sub">القفل هنا بيشيل الحاجة من المحرر من غير كود. القوالب الجديدة بتتضاف من الريبو.</p>' +
        rows('القوالب', c.templates, 'templates', 'path') +
        rows('الموسيقى', c.music, 'music_tracks', 'file') +
        rows('لوحات الألوان', c.palettes, 'palettes', '') +
        '<p class="om-tiny muted" style="margin-top:16px">لو قفلت قالب بيستخدمه طلب موجود، الطلبات القديمة بتفضل شغالة، بس مش هيظهر للجديد.</p>'
      );
      OM.$$('[data-t]').forEach(function (b) {
        b.onclick = function () {
          var table = b.dataset.t, id = b.dataset.id, on = b.dataset.a === '1';
          var list = table === 'templates' ? c.templates : table === 'music_tracks' ? c.music : c.palettes;
          var row = list.filter(function (x) { return x.id === id; })[0];
          var patch = Object.assign({}, row, { active: !on });
          OM.db.staff.saveContentRow(table, patch)
            .then(function () { OM.toast(!on ? 'اتفعّل' : 'اتقفل'); go('content'); })
            .catch(function (e) { OM.toast(e.message); });
        };
      });
    }).catch(function (e) {
      main('<div class="om-empty"><b>مش قادرين نفتح المحتوى</b>' + OM.esc(e.message) + '</div>');
    });
  }

  /* ---------------- الإعدادات ---------------- */
  function tabSettings() {
    var s = S.settings, f = s.flags || {};
    main(
      '<h2 class="om-h2">الدفع</h2>' +
      '<div class="om-card">' +
      '<div class="om-field"><label for="st-vod">رقم فودافون كاش</label>' +
      '<input id="st-vod" class="ltr" inputmode="numeric" value="' + OM.esc(s.vodafone_cash || '') + '" placeholder="01xxxxxxxxx">' +
      '<div class="om-hint">ده اللي بيظهر للعميلة في شاشة الدفع مع زرار نسخ.</div></div>' +
      '<div class="om-field"><label for="st-inst">إنستاباي</label>' +
      '<input id="st-inst" class="ltr" value="' + OM.esc(s.instapay || '') + '" placeholder="name@instapay"></div>' +
      '<div class="om-field"><label for="st-name">الاسم اللي بيظهر مع التحويل</label>' +
      '<input id="st-name" value="' + OM.esc(s.pay_name || '') + '"></div>' +
      '</div>' +
      '<h2 class="om-h2">التواصل والموقع</h2>' +
      '<div class="om-card">' +
      '<div class="om-field"><label for="st-wa">رقم واتساب الدعم</label>' +
      '<input id="st-wa" class="ltr" inputmode="numeric" value="' + OM.esc(s.support_whatsapp || '') + '" placeholder="2010xxxxxxxx">' +
      '<div class="om-hint">بصيغة دولية من غير +، مثال 201012345678.</div></div>' +
      '<div class="om-field"><label for="st-site">اسم الموقع</label>' +
      '<input id="st-site" value="' + OM.esc(s.site_name || 'OUR MEMORIES') + '"></div>' +
      '<div class="om-field"><label for="st-banner">شريط إعلان فوق الصفحات (اختياري)</label>' +
      '<input id="st-banner" value="' + OM.esc(s.banner || '') + '" placeholder="مثال: عرض ٢٥ ديسمبر، خصم ٢٠٪"></div>' +
      '</div>' +
      '<h2 class="om-h2">مفاتيح التشغيل</h2>' +
      '<div class="om-card">' +
      tog('photo_upload', 'رفع صور في المحرر', 'لو مقفول، العميلة بتستخدم صور جاهزة بس.', !!f.photo_upload) +
      tog('music', 'الموسيقى', 'مقاطع الموسيقى في المحرر.', !!f.music) +
      tog('rsvp', 'تأكيد الحضور', 'قسم ردود الضيوف.', !!f.rsvp) +
      tog('maintenance', 'وضع الصيانة', 'بيوقف كل صفحات العميلات برسالة عربي. اللوحة بتفضل شغالة.', !!f.maintenance) +
      '</div>' +
      '<button class="om-btn om-btn--solid om-btn--wide" id="st-save" style="margin-top:16px">حفظ الإعدادات</button>' +
      '<p class="om-tiny muted center" style="margin-top:14px">تنبيه تيليجرام وتفاصيل النظام في <a href="../developer/">صفحة المطوّر</a>.</p>'
    );
    OM.$$('[data-flag]').forEach(function (b) {
      b.onclick = function () {
        var on = b.dataset.on === '1';
        b.dataset.on = on ? '0' : '1';
        b.classList.toggle('on', !on);
      };
    });
    $('#st-save').onclick = function () {
      var b = this; b.disabled = true;
      var flags = {};
      OM.$$('[data-flag]').forEach(function (x) { flags[x.dataset.flag] = x.dataset.on === '1'; });
      var jobs = [
        ['vodafone_cash', $('#st-vod').value.trim()],
        ['instapay', $('#st-inst').value.trim()],
        ['pay_name', $('#st-name').value.trim()],
        ['support_whatsapp', OM.normPhone($('#st-wa').value)],
        ['site_name', $('#st-site').value.trim()],
        ['banner', $('#st-banner').value.trim()],
        ['flags', flags]
      ].map(function (kv) { return OM.db.staff.saveSetting(kv[0], kv[1]); });
      Promise.all(jobs).then(function () {
        S.settings = { vodafone_cash: $('#st-vod').value.trim(), instapay: $('#st-inst').value.trim(),
          pay_name: $('#st-name').value.trim(), support_whatsapp: OM.normPhone($('#st-wa').value),
          site_name: $('#st-site').value.trim(), banner: $('#st-banner').value.trim(), flags: flags };
        b.disabled = false; OM.toast('الإعدادات اتحفظت');
      }).catch(function (e) { b.disabled = false; OM.toast(e.message); });
    };
  }
  function tog(key, title, sub, on) {
    return '<div class="om-switch"><div><b>' + title + '</b><small>' + sub + '</small></div>' +
      '<button class="om-tog ' + (on ? 'on' : '') + '" data-flag="' + key + '" data-on="' + (on ? 1 : 0) + '"></button></div>';
  }

  /* ---------------- السجل ---------------- */
  function tabAudit() {
    OM.db.staff.audit(80).then(function (rows) {
      main('<h2 class="om-h2">آخر التغييرات</h2>' +
        (!rows || !rows.length ? '<div class="om-empty"><b>السجل فاضي</b>أي تغيير حالة أو سعر بيتسجل هنا.</div>' :
          '<div class="om-card">' + rows.map(function (r) {
            return '<div class="om-kv"><span>' + OM.fmtDate(r.created_at, true) + ' · ' + OM.esc(r.actor_label || '—') + '</span>' +
              '<b>' + OM.esc(actionLabel(r.action)) + ' ' + OM.esc(r.target || '') + '</b></div>';
          }).join('') + '</div>'));
    }).catch(function (e) {
      main('<div class="om-empty"><b>مش قادرين نفتح السجل</b>' + OM.esc(e.message) + '</div>');
    });
  }
  function actionLabel(a) {
    return ({ status_change: 'غيّر حالة', note: 'كتب ملاحظة', delivered_link: 'حفظ لينك تسليم',
      setting: 'عدّل إعداد', occasion: 'عدّل مناسبة', discount: 'عدّل كود', discount_delete: 'مسح كود',
      customer: 'عدّل عميل', rating: 'تقييم جديد', restore: 'استرجاع نسخة', content: 'عدّل محتوى' })[a] || a;
  }

  document.addEventListener('DOMContentLoaded', start);
})();
