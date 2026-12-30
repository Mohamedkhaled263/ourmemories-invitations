/* بيانات تجريبية: بتتستخدم في الوضع التجريبي وفي زر "املا بيانات تجريبية" في صفحة المطوّر. */
(function (w) {
  'use strict';
  var OM = w.OM;
  var H = 3600 * 1000, D = 24 * H;

  function iso(msAgo) { return new Date(Date.now() - msAgo).toISOString(); }

  var OCCS = [
    { id: 'wedding', name_ar: 'فرح', price: 200, active: true, sort: 1 },
    { id: 'katb', name_ar: 'كتب كتاب', price: 200, active: true, sort: 2 },
    { id: 'engagement', name_ar: 'خطوبة', price: 200, active: true, sort: 3 },
    { id: 'sebou', name_ar: 'سبوع', price: 150, active: true, sort: 4 },
    { id: 'birthday', name_ar: 'عيد ميلاد', price: 150, active: true, sort: 5 },
    { id: 'graduation', name_ar: 'تخرج', price: 150, active: true, sort: 6 },
    { id: 'opening', name_ar: 'افتتاح', price: 250, active: true, sort: 7 }
  ];

  function data(occ, groom, bride, dateISO, venue) {
    return {
      occasion: occ,
      couple: { groom: { ar: groom }, bride: { ar: bride } },
      event: { type: occ, dateISO: dateISO },
      venue: { nameAr: venue, addressAr: 'القاهرة' }
    };
  }

  OM.demoSeed = function () {
    var orders = [
      {
        id: 'demo-1', code: 'N7K2QF', guest_name: 'نهى محمود', guest_phone: '01012345678',
        occasion: 'wedding', template: '01-burgundy-gold',
        invitation_data: data('wedding', 'أحمد', 'نهى', '2027-02-12T19:00:00+02:00', 'قاعة الأندلس، سميراميس'),
        price: 200, discount_code: null, discount_value: 0, status: 'delivered',
        rating: 5, feedback: 'الدعوة طلعت أحلى من اللي شفتها، والضيوف سألوني مين عملها.',
        created_at: iso(6 * D), paid_at: iso(6 * D - 2 * H), ready_at: iso(5 * D),
        delivered_at: iso(5 * D - 3 * H), version: 1
      },
      {
        id: 'demo-2', code: 'M4TP9A', guest_name: 'مي عبد الرحمن', guest_phone: '01198765432',
        occasion: 'katb', template: '01-burgundy-gold',
        invitation_data: data('katb', 'كريم', 'مي', '2027-01-08T20:00:00+02:00', 'مسجد النور، مدينة نصر'),
        price: 200, discount_code: 'NOUR10', discount_value: 20, status: 'ready',
        created_at: iso(2 * D), paid_at: iso(2 * D - 90 * 60 * 1000), ready_at: iso(8 * H), version: 1
      },
      {
        id: 'demo-3', code: 'Q8YH3R', guest_name: 'سارة إبراهيم', guest_phone: '01234567890',
        occasion: 'engagement', template: '01-burgundy-gold',
        invitation_data: data('engagement', 'مصطفى', 'سارة', '2026-12-31T21:00:00+02:00', 'فيلا العائلة، الشيخ زايد'),
        price: 200, discount_code: null, discount_value: 0, status: 'receipt_review',
        created_at: iso(20 * H), version: 1
      },
      {
        id: 'demo-4', code: 'B6LD5W', guest_name: 'هبة سمير', guest_phone: '01055512345',
        occasion: 'birthday', template: '01-burgundy-gold',
        invitation_data: data('birthday', 'يوسف', 'يوسف', '2026-12-24T18:00:00+02:00', 'بيت الجدة، المعادي'),
        price: 150, discount_code: null, discount_value: 0, status: 'pending_payment',
        created_at: iso(30 * H), version: 1
      },
      {
        id: 'demo-5', code: 'T3RC7M', guest_name: 'ياسمين فؤاد', guest_phone: '01555123456',
        occasion: 'graduation', template: '01-burgundy-gold',
        invitation_data: data('graduation', 'منة', 'منة', '2027-01-20T19:30:00+02:00', 'قاعة النيل، الزمالك'),
        price: 150, discount_code: null, discount_value: 0, status: 'paid_processing',
        created_at: iso(3 * D), paid_at: iso(3 * D - 5 * H), version: 1
      }
    ];

    var events = [];
    function ev(o, status, note, msAgo) {
      events.push({ order_id: o.id, status: status, note: note, actor_label: o.guest_name, created_at: iso(msAgo) });
    }
    var o1 = orders[0], o2 = orders[1], o3 = orders[2], o4 = orders[3], o5 = orders[4];

    ev(o1, 'pending_payment', 'الطلب اتسجل', 6 * D);
    ev(o1, 'receipt_review', 'العميلة رفعت الإيصال', 6 * D - 90 * 60 * 1000);
    ev(o1, 'paid_processing', 'التحويل وصل والدفع اتأكد', 6 * D - 2 * H);
    ev(o1, 'ready', 'الدعوة جاهزة', 5 * D);
    ev(o1, 'delivered', 'اتبعتت على واتساب', 5 * D - 3 * H);

    ev(o2, 'pending_payment', 'الطلب اتسجل', 2 * D);
    ev(o2, 'receipt_review', 'العميلة رفعت الإيصال', 2 * D - 60 * 60 * 1000);
    ev(o2, 'paid_processing', 'التحويل وصل والدفع اتأكد', 2 * D - 90 * 60 * 1000);
    ev(o2, 'ready', 'الدعوة جاهزة', 8 * H);

    ev(o3, 'pending_payment', 'الطلب اتسجل', 20 * H);
    ev(o3, 'receipt_review', 'العميلة رفعت الإيصال', 4 * H);

    ev(o4, 'pending_payment', 'الطلب اتسجل', 30 * H);

    ev(o5, 'pending_payment', 'الطلب اتسجل', 3 * D);
    ev(o5, 'receipt_review', 'العميلة رفعت الإيصال', 3 * D - 3 * H);
    ev(o5, 'paid_processing', 'التحويل وصل والدفع اتأكد', 3 * D - 5 * H);

    return {
      orders: orders,
      events: events,
      discounts: [
        { code: 'NOUR10', type: 'percent', value: 10, usage_limit: 20, used_count: 1, active: true, note: 'كود المتابعين' },
        { code: 'FRESH50', type: 'fixed', value: 50, usage_limit: 5, used_count: 0, active: true, note: 'أول ٥ طلبات' }
      ],
      occasions: OCCS,
      settings: {
        site_name: 'OUR MEMORIES',
        vodafone_cash: '01000000000',   /* placeholder — الأرقام الحقيقية في قاعدة البيانات بس */
        instapay: 'example@instapay',
        pay_name: 'محمد خالد',
        support_whatsapp: '200000000000',
        banner: '',
        price_from: 150,
        default_template: '01-burgundy-gold',
        flags: { photo_upload: true, music: true, rsvp: true, maintenance: false }
      }
    };
  };
})(window);
