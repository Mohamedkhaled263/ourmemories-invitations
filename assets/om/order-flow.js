/* حالات الطلب + تفاصيله.
   الحالات الستة اللي إحنا بنتكلم بيها، وكل واحدة ليها مقابلها في orders.status
   اللي موجود في قاعدة البيانات — مفيش جدول تاني ولا مفردات حالة موازية. */
(function (w) {
  'use strict';
  var OM = w.OM = w.OM || {};

  var STATES = [
    { key: 'draft',       ar: 'مسودة',            db: null },
    { key: 'submitted',   ar: 'اتسلّم',           db: 'pending_payment' },
    { key: 'paid',        ar: 'مدفوع',            db: 'paid_processing' },
    { key: 'in_progress', ar: 'شغالين عليه',      db: 'ready' },
    { key: 'delivered',   ar: 'اتسلّم لك',        db: 'delivered' }
  ];

  /* orders.status اللي في الداتابيز -> الحالة اللي بنكلّم بيها العميل */
  var FROM_DB = {
    pending_payment: 'submitted',
    receipt_review: 'submitted',
    paid_processing: 'paid',
    ready: 'in_progress',
    delivered: 'delivered',
    rejected: 'submitted',
    cancelled: 'draft'
  };

  function state(key) {
    return STATES.filter(function (s) { return s.key === key; })[0] || STATES[0];
  }

  var order = {
    STATES: STATES,

    /* orders.status -> مفتاح الحالة */
    fromStatus: function (dbStatus) { return FROM_DB[dbStatus] || 'submitted'; },

    /* مفتاح الحالة -> orders.status (للتحويلات) */
    toStatus: function (key) {
      var s = state(key);
      return s.db;
    },

    label: function (dbStatus) { return state(order.fromStatus(dbStatus)).ar; },

    /* شريط الحالات: بيوضّح فين الطلب دلوقتي */
    strip: function (dbStatus) {
      var at = order.fromStatus(dbStatus);
      var idx = STATES.map(function (s) { return s.key; }).indexOf(at);
      return '<ol class="om-states" aria-label="حالة الطلب">' + STATES.map(function (s, i) {
        var cls = i < idx ? 'done' : (i === idx ? 'on' : '');
        return '<li class="' + cls + '"><span class="dot" aria-hidden="true"></span>' + OM.esc(s.ar) + '</li>';
      }).join('') + '</ol>';
    },

    /* تفاصيل الطلب اللي بتتسجل مع الدعوة نفسها في invitation_data.order —
       من غير ما نزوّد عمود ولا نلمس الداتابيز. */
    extras: {
      read: function (doc) {
        var o = (doc && doc.order) || {};
        return {
          cover: o.cover || (doc && doc.theme && doc.theme.id) || '',
          album: o.album || 'none',
          deadlineISO: o.deadlineISO || ''
        };
      },
      write: function (doc, extra) {
        var out;
        try { out = JSON.parse(JSON.stringify(doc || {})); } catch (e) { out = {}; }
        out.order = {
          cover: (extra && extra.cover) || '',
          album: (extra && extra.album) || 'none',
          deadlineISO: (extra && extra.deadlineISO) || ''
        };
        return out;
      }
    },

    /* الألبوم بلغة العميل */
    ALBUMS: [
      { id: 'none',    ar: 'من غير ألبوم' },
      { id: 'digital', ar: 'ألبوم رقمي (PDF)' },
      { id: 'printed', ar: 'ألبوم مطبوع' }
    ],
    albumLabel: function (id) {
      var a = order.ALBUMS.filter(function (x) { return x.id === id; })[0];
      return a ? a.ar : '';
    }
  };

  OM.order = order;
})(window);
