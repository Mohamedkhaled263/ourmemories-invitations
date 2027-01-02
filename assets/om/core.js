/* OUR MEMORIES — أساس مشترك لكل الشاشات: أدوات، حالات، تنبيهات، تهيئة. */
(function (w) {
  'use strict';
  var OM = w.OM = w.OM || {};

  /* ---------- مكان الموقع ---------- */
  var sc = document.currentScript && document.currentScript.src || '';
  OM.base = (w.OM_CONFIG && w.OM_CONFIG.siteBase) ||
            sc.replace(/assets\/om\/core\.js(\?.*)?$/, '') || './';
  OM.cfg = w.OM_CONFIG || {};

  /* ---------- DOM ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  OM.$ = $; OM.$$ = $$;
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  OM.esc = esc;

  /* ---------- أرقام وتواريخ ---------- */
  var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function fmtDate(v, withTime) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d)) return '—';
    var s = d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    if (withTime) {
      var h = d.getHours(), m = d.getMinutes();
      var ap = h < 12 ? 'ص' : 'م';
      var h12 = h % 12; if (h12 === 0) h12 = 12;
      s += ' · ' + h12 + ':' + (m < 10 ? '0' + m : m) + ' ' + ap;
    }
    return s;
  }
  function fromNow(v) {
    if (!v) return '';
    var ms = Date.now() - new Date(v).getTime();
    var min = Math.round(ms / 60000);
    if (min < 1) return 'دلوقتي';
    if (min < 60) return 'من ' + min + ' دقيقة';
    var hr = Math.round(min / 60);
    if (hr < 24) return 'من ' + hr + ' ساعة';
    var dd = Math.round(hr / 24);
    if (dd === 1) return 'من يوم';
    if (dd < 30) return 'من ' + dd + ' يوم';
    return fmtDate(v);
  }
  OM.fmtDate = fmtDate; OM.fromNow = fromNow;
  function money(n) {
    if (n == null || n === '') return '—';
    var v = Math.round(Number(n) * 100) / 100;
    var s = (v % 1 === 0 ? String(v) : v.toFixed(2));
    /* same digits as the public pages and the invitations: pricing.js prints
       prices with arNum(), so the app pages match it instead of using Latin. */
    return s.replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }) + ' جنيه';
  }
  OM.money = money;

  /* ---------- موبايل مصري ---------- */
  function normPhone(p) { return String(p || '').replace(/[^0-9]/g, ''); }
  function phoneOk(p) { return /^01[0125][0-9]{8}$/.test(normPhone(p)); }
  function phoneIntl(p) { var n = normPhone(p); return '20' + n.replace(/^0/, ''); }
  OM.normPhone = normPhone; OM.phoneOk = phoneOk; OM.phoneIntl = phoneIntl;

  /* ---------- لينك مطلق ---------- */
  function absLink(l) {
    if (!l) return '';
    if (/^https?:\/\//i.test(l)) return l;
    return OM.base + String(l).replace(/^\.?\//, '');
  }
  OM.absLink = absLink;

  /* ---------- واتساب ---------- */
  function waLink(phone, text) {
    var n = normPhone(phone);
    if (!n) return '';
    return 'https://wa.me/' + phoneIntl(n) + (text ? '?text=' + encodeURIComponent(text) : '');
  }
  OM.waLink = waLink;

  /* ---------- الحالات ---------- */
  var STATUS = {
    live: {
      ar: 'شغالة', short: 'الدعوة شغالة', who: 'عليها',
      desc: 'الدعوة اتنشرت والردود بتتجمع. أول ٥ ردود مجانية.',
      next: [{ to: 'paid', label: 'اتدفعت', tone: 'ok' },
             { to: 'cancelled', label: 'إلغاء', tone: 'danger' }]
    },
    due: {
      ar: 'مستحق', short: 'عدّت الخمسة ومستنية دفع', who: 'علينا',
      desc: 'الردود وصلت الحد المجاني والدعوة اتقفلت. أول ما تدفع، بترجع تفتح.',
      next: [{ to: 'receipt_review', label: 'استنى الإيصال', tone: 'ghost' },
             { to: 'paid', label: 'اتدفعت', tone: 'ok' },
             { to: 'cancelled', label: 'إلغاء', tone: 'danger' }]
    },
    receipt_review: {
      ar: 'إيصال قيد المراجعة', short: 'راجع الإيصال', who: 'علينا',
      desc: 'العميلة رفعت صورة التحويل. راجعها وقلّها صح ولا لأ.',
      next: [{ to: 'paid', label: 'الإيصال صح، فعّلها', tone: 'ok' },
             { to: 'due', label: 'ارفض الإيصال', tone: 'danger' },
             { to: 'cancelled', label: 'إلغاء', tone: 'danger' }]
    },
    paid: {
      ar: 'مدفوع', short: 'اتدفع', who: 'علينا',
      desc: 'الدفع اتأكد. الدعوة مفتوحة من غير حد للردود.',
      next: [{ to: 'delivered', label: 'تم التسليم', tone: 'ok' },
             { to: 'cancelled', label: 'إلغاء', tone: 'danger' }]
    },
    delivered: {
      ar: 'تم التسليم', short: 'وصلتلها', who: 'خلص',
      desc: 'الدعوة وصلت للعميلة وكل حاجة تمام.',
      next: [{ to: 'paid', label: 'رجّع لمدفوع', tone: 'ghost' }]
    },
    cancelled: {
      ar: 'ملغي', short: 'ملغي', who: 'خلص',
      desc: 'الطلب اتلغى.', next: []
    }
  };
  /* الحالات القديمة لسه بتتقري، عشان أي طلب أو لينك قديم ما يقعش */
  STATUS.pending_payment = STATUS.live;
  STATUS.paid_processing = STATUS.paid;
  STATUS.ready = STATUS.paid;
  STATUS.rejected = STATUS.due;
  var STATUS_ORDER = ['live','due','receipt_review','paid','delivered','cancelled'];
  OM.STATUS = STATUS; OM.STATUS_ORDER = STATUS_ORDER;
  function st(k) { return STATUS[k] || { ar: k, short: k, desc: '', next: [] }; }
  OM.st = st;
  function pill(k) {
    return '<span class="om-pill om-pill--' + esc(k) + '">' + esc(st(k).ar) + '</span>';
  }
  OM.pill = pill;

  var OCC = {
    wedding: 'فرح', katb: 'كتب كتاب', engagement: 'خطوبة', sebou: 'سبوع',
    birthday: 'عيد ميلاد', graduation: 'تخرج', opening: 'افتتاح'
  };
  OM.occName = function (id) { return OCC[id] || id || '—'; };

  /* ---------- تنبيه ---------- */
  var toastEl = null, toastT = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'om-toast';
      toastEl.innerHTML = '<span></span>';
      document.body.appendChild(toastEl);
    }
    toastEl.firstChild.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2400);
  }
  OM.toast = toast;

  /* ---------- نسخ (بيشتغل جوه واتساب كمان) ---------- */
  function copyText(text) {
    var t = String(text == null ? '' : text);
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = t;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
        document.body.appendChild(ta);
        ta.select(); ta.setSelectionRange(0, t.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText && w.isSecureContext) {
      return navigator.clipboard.writeText(t).then(function () { return true; })
        .catch(function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  }
  OM.copy = function (text, okMsg) {
    return copyText(text).then(function (ok) {
      toast(ok ? (okMsg || 'اتنسخ') : 'مقدرتش أنسخ، اضغطي مطوّل على الرقم وانسخيه');
      return ok;
    });
  };

  /* ---------- شيت ---------- */
  var sheetEl = null, veilEl = null;
  function sheet(title, html, opts) {
    opts = opts || {};
    if (!veilEl) {
      veilEl = document.createElement('div');
      veilEl.className = 'om-veil';
      document.body.appendChild(veilEl);
    }
    if (!sheetEl) {
      sheetEl = document.createElement('div');
      sheetEl.className = 'om-sheet';
      document.body.appendChild(sheetEl);
      veilEl.addEventListener('click', closeSheet);
    }
    sheetEl.innerHTML =
      '<div class="om-sheet-in"><div class="om-sheet-head"><b>' + esc(title) + '</b>' +
      '<button class="om-x" id="om-sheet-x" aria-label="إغلاق">✕</button></div>' +
      '<div class="om-sheet-body">' + html + '</div></div>';
    document.body.style.overflow = 'hidden';
    veilEl.hidden = false; veilEl.classList.add('on');
    sheetEl.hidden = false;
    requestAnimationFrame(function () { sheetEl.classList.add('on'); });
    $('#om-sheet-x').onclick = closeSheet;
    if (opts.after) opts.after(sheetEl);
    return sheetEl;
  }
  function closeSheet() {
    if (!sheetEl) return;
    sheetEl.classList.remove('on');
    veilEl.classList.remove('on');
    document.body.style.overflow = '';
    setTimeout(function () { if (sheetEl) sheetEl.hidden = true; veilEl.hidden = true; }, 260);
  }
  OM.sheet = sheet; OM.closeSheet = closeSheet;

  /* ---------- تأكيد ---------- */
  function confirmBox(msg, yes) {
    var s = sheet('تأكيد', '<p class="om-sub">' + esc(msg) + '</p>' +
      '<div class="om-btn-row" style="margin-top:16px">' +
      '<button class="om-btn om-btn--solid" id="om-yes">أيوه</button>' +
      '<button class="om-btn om-btn--ghost" id="om-no">لأ، رجوع</button></div>',
      { after: function (root) {
        $('#om-yes', root).onclick = function () { closeSheet(); yes(); };
        $('#om-no', root).onclick = closeSheet;
      } });
    return s;
  }
  OM.confirm = confirmBox;

  /* ---------- تسجيل الأخطاء ---------- */
  var errSent = 0;
  function logError(page, message, stack) {
    if (errSent > 5) return;
    errSent++;
    try {
      if (OM.db && OM.db.logError) {
        OM.db.logError({ page: page, message: String(message || '').slice(0, 900),
          stack: String(stack || '').slice(0, 3000),
          device: (navigator.userAgent || '').slice(0, 260) });
      }
    } catch (e) { }
  }
  OM.logError = logError;
  w.addEventListener('error', function (e) {
    logError(location.pathname, e.message, (e.error && e.error.stack) || '');
  });
  w.addEventListener('unhandledrejection', function (e) {
    logError(location.pathname, 'promise: ' + ((e.reason && e.reason.message) || e.reason), '');
  });

  /* ---------- تهيئة ---------- */
  OM.state = { settings: {}, occasions: [], session: null, mode: 'demo' };

  function applySettings(s) {
    OM.state.settings = s || {};
    var b = $('#om-banner');
    var txt = (OM.state.settings.banner || '').trim();
    if (b) {
      if (txt) { b.textContent = txt; b.hidden = false; } else { b.hidden = true; }
    }
    if (OM.state.settings.site_name) {
      $$('.om-brand').forEach(function (el) { el.innerHTML = '<b>' + esc(OM.state.settings.site_name) + '</b>'; });
    }
  }

  function maintenanceScreen() {
    document.body.innerHTML =
      '<div class="om-app" style="padding-top:22vh;text-align:center">' +
      '<div class="om-brand" style="font-size:13px">OUR MEMORIES</div>' +
      '<h1 class="om-h1" style="margin-top:18px">بنعمل صيانة سريعة</h1>' +
      '<p class="om-sub">الدعوات شغالة زي ما هي، بس الصفحة دي راجعة كمان شوية. جرّب تاني بعد ١٠ دقايق.</p>' +
      '<a class="om-btn om-btn--ghost" style="margin-top:18px" href="../">رجوع للرئيسية</a></div>';
  }

  /* boot: بيحمّل الإعدادات والمناسبة، وبيوقف على الصيانة لو شغالة */
  OM.boot = function (opts) {
    opts = opts || {};
    return OM.db.init().then(function (info) {
      OM.state.mode = info.mode;
      if (info.mode === 'demo') {
        var d = document.createElement('div');
        d.className = 'om-banner';
        d.style.margin = '10px 0 0';
        d.innerHTML = 'وضع تجريبي: مفيش قاعدة بيانات متوصلة، البيانات هنا على الجهاز بس ومش حقيقية.';
        var host = $('#om-demo-note');
        if (host) { host.appendChild(d); }
      }
      return OM.db.publicData();
    }).then(function (data) {
      OM.state.occasions = (data && data.occasions) || [];
      applySettings((data && data.settings) || {});
      var flags = OM.state.settings.flags || {};
      if (flags.maintenance && !opts.allowMaintenance) {
        return OM.db.session().then(function (s) {
          OM.state.session = s;
          if (!s || (s.role !== 'admin' && s.role !== 'developer')) { maintenanceScreen(); return Promise.reject('maint'); }
          return OM.db.session();
        });
      }
      return OM.db.session().then(function (s) { OM.state.session = s; return s; });
    }).then(function (s) {
      if (opts.needStaff) {
        if (!s) { return Promise.reject('auth'); }
        if (s.role !== 'admin' && s.role !== 'developer') {
          document.body.innerHTML = '<div class="om-app" style="padding-top:20vh;text-align:center">' +
            '<h1 class="om-h1">الصفحة دي للفريق بس</h1>' +
            '<p class="om-sub">الحساب ده مش عليه صلاحية. لو ده حسابك، رقّيه من Supabase بالأمر اللي في README.</p>' +
            '<div class="om-btn-row" style="justify-content:center;margin-top:16px">' +
            '<a class="om-btn om-btn--ghost" href="' + esc(OM.base) + 'account/">روح لحسابك</a>' +
            '<button class="om-btn om-btn--ghost" onclick="window.OM.db.signOut().then(function(){location.reload()})">خروج ودخول بحساب تاني</button></div></div>';
          return Promise.reject('role');
        }
      }
      return s;
    });
  };

  /* لو المحرر عايز يسجّل إن حد بدأ يعدّل (سطر واحد في صفحة المحرر) */
  OM.trackEdit = function (occasion) {
    try {
      var v = localStorage.getItem('om:visitor');
      if (!v) { v = 'v' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('om:visitor', v); }
      if (OM.db && OM.db.trackEdit) OM.db.trackEdit(v, occasion);
    } catch (e) { }
  };

  /* تحويل التاريخ لصيغة عربية زي اللي في المحرر */
  var DAYS = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  OM.arDate = function (iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  };

})(window);
