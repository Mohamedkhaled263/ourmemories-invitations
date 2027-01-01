/* صفحة المطوّر: حالة النظام، مفاتيح التشغيل، الأخطاء، الأدوات، الأدوار، التنبيهات. */
(function () {
  'use strict';
  var OM = window.OM;
  var S = { stats: null, settings: {}, errors: [], roles: [], orders: [] };
  function $(s, r) { return (r || document).querySelector(s); }
  function main(h) { $('#om-main').innerHTML = h; window.scrollTo(0, 0); }
  function toObj(rows) {
    if (Array.isArray(rows)) { var o = {}; rows.forEach(function (r) { o[r.key] = r.value; }); return o; }
    return rows || {};
  }

  function start() {
    OM.boot({ needStaff: true }).then(function (s) {
      if (s.role !== 'developer') {
        main('<div class="om-empty"><b>الصفحة دي للمطوّر بس</b>حسابك ' + OM.esc(s.role === 'admin' ? 'إدارة' : 'عميل') +
          '. لو لازم تدخل، رقّي حسابك من Supabase.</div>');
        return;
      }
      OM.db.staff.settings().then(function (rows) { S.settings = toObj(rows); render(); });
    }).catch(function (code) {
      if (code === 'auth') {
        main('<div class="om-empty"><b>الصفحة دي للمطوّر بس</b>سجّلي دخول من <a href="../dashboard/">لوحة الطلبات</a> وبعدها ارجعي هنا.</div>');
      }
    });
  }

  function render() {
    main(
      '<h1 class="om-h1">صفحة المطوّر</h1>' +
      '<p class="om-sub">حالة النظام، الأخطاء، النسخ الاحتياطي، والأدوار.</p>' +
      '<div id="d-status"><div class="om-skel"></div></div>' +
      '<div id="d-missing"></div>' +
      '<h2 class="om-h2">مفاتيح التشغيل</h2><div class="om-card" id="d-flags"></div>' +
      '<h2 class="om-h2">تنبيه تيليجرام (اختياري)</h2><div class="om-card" id="d-tg"></div>' +
      '<h2 class="om-h2">النسخ الاحتياطي</h2><div class="om-card" id="d-backup"></div>' +
      '<h2 class="om-h2">تصدير البيانات</h2><div class="om-card" id="d-export"></div>' +
      '<h2 class="om-h2">بيانات تجريبية</h2><div class="om-card" id="d-seed"></div>' +
      '<h2 class="om-h2">سجل الأخطاء</h2><div id="d-errors"></div>' +
      '<h2 class="om-h2">الأدوار والصلاحيات</h2><div id="d-roles"></div>'
    );
    loadStatus(); loadFlags(); loadTelegram(); loadBackup(); loadExport(); loadSeed(); loadErrors(); loadRoles();
  }

  /* ---------- الحالة ---------- */
  function loadStatus() {
    OM.db.staff.devStats().then(function (st) {
      S.stats = st;
      $('#d-status').innerHTML = '<div class="om-stats">' +
        card(st.db_size || '—', 'حجم قاعدة البيانات') +
        card(fmtBytes(st.storage_bytes), 'مساحة الإيصالات') +
        card(st.orders, 'طلبات') +
        card(st.profiles, 'حسابات') +
        card(st.errors_24h, 'أخطاء ٢٤ ساعة') +
        card(st.last_backup ? OM.fmtDate(st.last_backup, true) : 'لسه', 'آخر نسخة') +
        card(OM.esc(st.version || '—'), 'نسخة الموقع') +
        card(OM.dbIsReal ? 'Supabase' : 'تجريبي', 'قاعدة البيانات') +
        '</div>';
      checkMissing();
    }).catch(function (e) {
      $('#d-status').innerHTML = '<div class="om-empty"><b>مش قادرين نقرأ الحالة</b>' + OM.esc(e.message) + '</div>';
    });
  }
  function card(v, l) { return '<div class="om-stat"><b style="font-size:17px">' + v + '</b><span>' + l + '</span></div>'; }
  function fmtBytes(b) {
    b = Number(b || 0);
    if (!b) return '0';
    if (b < 1024 * 1024) return Math.round(b / 1024) + ' ك.ب';
    return (Math.round(b / 1024 / 1024 * 10) / 10) + ' م.ب';
  }

  function checkMissing() {
    var s = S.settings, miss = [];
    if (!s.vodafone_cash) miss.push('رقم فودافون كاش (العميلة مش هتعرف تحوّل)');
    if (!s.support_whatsapp) miss.push('رقم واتساب الدعم (زرار المساعدة مش هيظهر)');
    if (!OM.dbIsReal) miss.push('مفاتيح Supabase في assets/om/config.js');
    if (!miss.length) { $('#d-missing').innerHTML = ''; return; }
    $('#d-missing').innerHTML = '<div class="om-banner om-banner--bad" style="margin-top:14px"><b>لسه ناقص:</b><br>' +
      miss.map(function (m) { return '· ' + OM.esc(m); }).join('<br>') +
      '<br><a href="../dashboard/">ظبطها من اللوحة</a></div>';
  }

  /* ---------- المفاتيح ---------- */
  function loadFlags() {
    var f = S.settings.flags || {};
    function row(k, t, sub, on) {
      return '<div class="om-switch"><div><b>' + t + '</b><small>' + sub + '</small></div>' +
        '<button class="om-tog ' + (on ? 'on' : '') + '" data-flag="' + k + '" data-on="' + (on ? 1 : 0) + '"></button></div>';
    }
    $('#d-flags').innerHTML =
      row('photo_upload', 'رفع الصور', 'لو مقفول، الصور الجاهزة بس.', !!f.photo_upload) +
      row('music', 'الموسيقى', '', !!f.music) +
      row('rsvp', 'تأكيد الحضور', '', !!f.rsvp) +
      row('maintenance', 'وضع الصيانة', 'بيوقف صفحات العميلات، اللوحة شغالة.', !!f.maintenance) +
      '<button class="om-btn om-btn--solid om-btn--wide" id="d-flags-save" style="margin-top:14px">حفظ</button>';
    OM.$$('#d-flags [data-flag]').forEach(function (b) {
      b.onclick = function () {
        var on = b.dataset.on === '1';
        b.dataset.on = on ? '0' : '1';
        b.classList.toggle('on', !on);
      };
    });
    $('#d-flags-save').onclick = function () {
      var b = this; b.disabled = true;
      var flags = {};
      OM.$$('#d-flags [data-flag]').forEach(function (x) { flags[x.dataset.flag] = x.dataset.on === '1'; });
      OM.db.staff.saveSetting('flags', flags).then(function () {
        S.settings.flags = flags; b.disabled = false; OM.toast('اتحفظ');
      }).catch(function (e) { b.disabled = false; OM.toast(e.message); });
    };
  }

  /* ---------- تيليجرام ---------- */
  function loadTelegram() {
    var t = S.settings.telegram_token || '', c = S.settings.telegram_chat || '';
    $('#d-tg').innerHTML =
      '<p class="om-sub" style="margin-top:0">لو عايز إشعار على تليجرام لما يجي طلب أو إيصال جديد: اعمل بوت من BotFather، وحط التوكن والـ chat id هنا.</p>' +
      '<div class="om-field"><label>توكن البوت</label><input id="tg-token" class="ltr" value="' + OM.esc(t) + '" placeholder="123456:ABC…"></div>' +
      '<div class="om-field"><label>Chat ID</label><input id="tg-chat" class="ltr" value="' + OM.esc(c) + '" placeholder="123456789"></div>' +
      '<div class="om-btn-row"><button class="om-btn om-btn--solid" id="tg-save">حفظ</button>' +
      '<button class="om-btn om-btn--ghost" id="tg-test">ابعت تجربة</button></div>' +
      '<p class="om-tiny muted" style="margin-top:12px">التنبيه بيتبعت من المتصفح وهو فاتح اللوحة. لو عايز إشعار ٢٤ ساعة لازم دالة على السيرفر، وده مش في النسخة دي.</p>';
    $('#tg-save').onclick = function () {
      var b = this; b.disabled = true;
      Promise.all([
        OM.db.staff.saveSetting('telegram_token', $('#tg-token').value.trim()),
        OM.db.staff.saveSetting('telegram_chat', $('#tg-chat').value.trim())
      ]).then(function () { b.disabled = false; OM.toast('اتحفظ'); }).catch(function (e) { b.disabled = false; OM.toast(e.message); });
    };
    $('#tg-test').onclick = function () {
      var tok = $('#tg-token').value.trim(), chat = $('#tg-chat').value.trim();
      if (!tok || !chat) return OM.toast('حط التوكن والـ chat id الأول');
      fetch('https://api.telegram.org/bot' + encodeURIComponent(tok) + '/sendMessage', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text: 'تجربة من لوحة OUR MEMORIES. التنبيهات شغالة.' })
      }).then(function (r) { return r.json(); }).then(function (j) {
        OM.toast(j.ok ? 'وصلت التجربة على تيليجرام' : 'تيليجرام رفض: ' + (j.description || ''));
      }).catch(function () { OM.toast('مش قادرين نوصل تيليجرام من هنا'); });
    };
  }

  /* ---------- النسخ الاحتياطي ---------- */
  function loadBackup() {
    $('#d-backup').innerHTML =
      '<p class="om-sub" style="margin-top:0">النسخة فيها الطلبات والإعدادات والأسعار والأكواد. نزّلها مرة كل أسبوع، وخليها على درايف.</p>' +
      '<div class="om-btn-row"><button class="om-btn om-btn--solid" id="bk-dl">نزّل نسخة دلوقتي</button>' +
      '<label class="om-btn om-btn--ghost" style="position:relative;overflow:hidden">رجّع من نسخة' +
      '<input id="bk-file" type="file" accept="application/json,.json" style="position:absolute;inset:0;opacity:0"></label></div>' +
      '<p class="om-tiny muted" style="margin-top:12px">الاسترجاع بيضيف الطلبات الناقصة وبيرجّع الإعدادات والأسعار. مش بيمسح حاجة موجودة.</p>';
    $('#bk-dl').onclick = function () {
      var b = this; b.disabled = true;
      OM.db.staff.backup().then(function (data) {
        var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'ourmemories-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        b.disabled = false;
        return OM.db.staff.saveSetting('last_backup', new Date().toISOString())
          .then(function () { OM.toast('النسخة نزلت'); loadStatus(); });
      }).catch(function (e) { b.disabled = false; OM.toast(e.message); });
    };
    $('#bk-file').onchange = function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        var json;
        try { json = JSON.parse(fr.result); } catch (e) { return OM.toast('الملف مش JSON صالح'); }
        OM.confirm('استرجاع النسخة دي؟ الطلبات الناقصة هتتضاف.', function () {
          OM.db.staff.restore(json).then(function (r) {
            OM.toast('اتسترجع: ' + JSON.stringify(r)); loadStatus();
          }).catch(function (e) { OM.toast(e.message); });
        });
      };
      fr.readAsText(f);
    };
  }

  /* ---------- تصدير ---------- */
  function loadExport() {
    $('#d-export').innerHTML =
      '<p class="om-sub" style="margin-top:0">CSV بيفتح في إكسل أو جوجل شيت. عربي، وبيتحفظ بترميز UTF-8.</p>' +
      '<div class="om-btn-row"><button class="om-btn om-btn--ghost" id="ex-orders">الطلبات CSV</button>' +
      '<button class="om-btn om-btn--ghost" id="ex-cust">العملاء CSV</button></div>';
    $('#ex-orders').onclick = function () {
      var b = this; b.disabled = true;
      OM.db.staff.orders({ limit: 5000 }).then(function (rows) {
        b.disabled = false;
        var head = ['code', 'name', 'phone', 'occasion', 'status', 'price', 'discount', 'created_at', 'paid_at', 'delivered_at'];
        var lines = [head.join(',')];
        rows.forEach(function (r) {
          var o = r.order;
          lines.push([o.code, o.guest_name, o.guest_phone, OM.occName(o.occasion), OM.st(o.status).ar,
            o.price, o.discount_value || 0, o.created_at, o.paid_at || '', o.delivered_at || '']
            .map(csvCell).join(','));
        });
        download('orders-' + new Date().toISOString().slice(0, 10) + '.csv', lines.join('\n'), 'text/csv');
      }).catch(function (e) { b.disabled = false; OM.toast(e.message); });
    };
    $('#ex-cust').onclick = function () {
      var b = this; b.disabled = true;
      OM.db.staff.customers('').then(function (rows) {
        b.disabled = false;
        var lines = [['name', 'phone', 'orders', 'spent', 'last_order', 'blocked'].join(',')];
        rows.forEach(function (c) {
          lines.push([c.name, c.phone, c.orders, c.spent, c.last || '', c.blocked ? 'نعم' : 'لا'].map(csvCell).join(','));
        });
        download('customers-' + new Date().toISOString().slice(0, 10) + '.csv', lines.join('\n'), 'text/csv');
      }).catch(function (e) { b.disabled = false; OM.toast(e.message); });
    };
  }
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function download(name, text, mime) {
    var blob = new Blob(['\ufeff' + text], { type: mime + ';charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    OM.toast('نزل الملف');
  }

  /* ---------- بيانات تجريبية ---------- */
  function loadSeed() {
    $('#d-seed').innerHTML =
      '<p class="om-sub" style="margin-top:0">بيانات تجريبية للتدريب: ٥ طلبات بحالات مختلفة وأكواد خصم. استخدمها في Supabase تجريبي، مش في الحقيقي.</p>' +
      '<div class="om-btn-row"><button class="om-btn om-btn--ghost" id="sd-add">املا بيانات تجريبية</button>' +
      '<button class="om-btn om-btn--danger" id="sd-clear">امسح الطلبات التجريبية</button></div>';
    $('#sd-add').onclick = function () {
      var b = this; b.disabled = true;
      OM.db.staff.seedDemo().then(function () { b.disabled = false; OM.toast('اتضافت'); loadStatus(); })
        .catch(function (e) { b.disabled = false; OM.toast(e.message); });
    };
    $('#sd-clear').onclick = function () {
      OM.confirm('تمسح الطلبات التجريبية بس؟ الطلبات الحقيقية مش هتتأثر.', function () {
        OM.db.staff.clearTest().then(function () { OM.toast('اتمسحت'); loadStatus(); })
          .catch(function (e) { OM.toast(e.message); });
      });
    };
  }

  /* ---------- الأخطاء ---------- */
  function loadErrors() {
    OM.db.staff.errors(60).then(function (rows) {
      S.errors = rows || [];
      if (!S.errors.length) {
        $('#d-errors').innerHTML = '<div class="om-empty"><b>مفيش أخطاء مسجلة</b>ده مؤشر كويس.</div>';
        return;
      }
      $('#d-errors').innerHTML = '<div class="om-card">' + S.errors.map(function (e) {
        return '<div class="om-kv" style="flex-direction:column;align-items:flex-start;gap:4px">' +
          '<b style="max-width:100%;text-align:right;font-size:12.5px">' + OM.esc(e.message || '') + '</b>' +
          '<span class="om-tiny">' + OM.fmtDate(e.created_at, true) + ' · ' + OM.esc(e.page || '') + ' · ' +
          OM.esc((e.device || '').slice(0, 60)) + '</span></div>';
      }).join('') + '</div>' +
        '<button class="om-btn om-btn--danger om-btn--wide" id="er-clear" style="margin-top:12px">امسح السجل</button>';
      $('#er-clear').onclick = function () {
        OM.confirm('تمسح سجل الأخطاء؟', function () {
          OM.db.staff.clearErrors().then(function () { loadErrors(); }).catch(function (e) { OM.toast(e.message); });
        });
      };
    }).catch(function (e) {
      $('#d-errors').innerHTML = '<div class="om-empty"><b>مش قادرين نقرأ الأخطاء</b>' + OM.esc(e.message) + '</div>';
    });
  }

  /* ---------- الأدوار ---------- */
  function loadRoles() {
    OM.db.staff.roles().then(function (rows) {
      S.roles = rows || [];
      if (!S.roles.length) {
        $('#d-roles').innerHTML = '<div class="om-empty"><b>مفيش حسابات لسه</b>أول حساب بيتعمل من صفحة الحساب، وبعدها رقّيه من هنا.</div>';
        return;
      }
      $('#d-roles').innerHTML = '<div class="om-list">' + S.roles.map(function (r, i) {
        return '<div class="om-item"><div class="om-item-top">' +
          '<b class="om-item-name">' + OM.esc(r.name || 'بدون اسم') + (r.blocked ? ' · موقوف' : '') + '</b>' +
          '<span class="om-pill ' + (r.role === 'customer' ? 'om-pill--cancelled' : 'om-pill--delivered') + '">' +
          (r.role === 'developer' ? 'مطوّر' : r.role === 'admin' ? 'إدارة' : 'عميل') + '</span></div>' +
          '<div class="om-item-meta"><span class="ltr">' + OM.esc(r.phone) + '</span></div>' +
          '<div class="om-btn-row" style="margin-top:10px">' +
          (r.role !== 'admin' ? '<button class="om-btn om-btn--sm om-btn--ghost" data-role="admin" data-i="' + i + '">خلّيه إدارة</button>' : '') +
          (r.role !== 'developer' ? '<button class="om-btn om-btn--sm om-btn--ghost" data-role="developer" data-i="' + i + '">خلّيه مطوّر</button>' : '') +
          (r.role !== 'customer' ? '<button class="om-btn om-btn--sm om-btn--ghost" data-role="customer" data-i="' + i + '">رجّعه عميل</button>' : '') +
          '<button class="om-btn om-btn--sm ' + (r.blocked ? 'om-btn--ok' : 'om-btn--danger') + '" data-block="' + i + '">' +
          (r.blocked ? 'إلغاء الحظر' : 'إيقاف') + '</button>' +
          '</div></div>';
      }).join('') + '</div>';
      OM.$$('[data-role]').forEach(function (b) {
        b.onclick = function () {
          var r = S.roles[+b.dataset.i];
          b.disabled = true;
          OM.db.staff.updateCustomer({ id: r.id, phone: r.phone, role: b.dataset.role })
            .then(function () { OM.toast('الدور اتغيّر'); loadRoles(); })
            .catch(function (e) { b.disabled = false; OM.toast(e.message); });
        };
      });
      OM.$$('[data-block]').forEach(function (b) {
        b.onclick = function () {
          var r = S.roles[+b.dataset.block];
          b.disabled = true;
          OM.db.staff.updateCustomer({ id: r.id, phone: r.phone, blocked: !r.blocked })
            .then(function () { OM.toast('تم'); loadRoles(); })
            .catch(function (e) { b.disabled = false; OM.toast(e.message); });
        };
      });
    }).catch(function (e) {
      $('#d-roles').innerHTML = '<div class="om-empty"><b>مش قادرين نقرأ الحسابات</b>' + OM.esc(e.message) + '</div>';
    });
  }

  document.addEventListener('DOMContentLoaded', start);
})();
