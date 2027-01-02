/* شاشة الطلب: دعوتها اللي عملتها في المحرر → بياناتها → الدفع → تم. */
(function () {
  'use strict';
  var OM = window.OM, D = window.InviteDoc;
  var FREE_REPLIES = 5;
  /* printed in Arabic-Indic digits like every other number on the site */
  var FREE_TXT = String(FREE_REPLIES).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; });
  var S = {
    step: 1, packed: null, partial: null, occ: null, doc: null, template: null, link: null,
    quote: null, order: null, receipt: null, receiptPreview: '', busy: false,
    idem: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    session: null, code: '', pay: {}, from: null, token: null, payToken: null
  };
  function $(s, r) { return (r || document).querySelector(s); }
  function main(html) { $('#om-main').innerHTML = html; window.scrollTo(0, 0); }
  function busyBtn(btn, on, label) {
    if (!btn) return;
    btn.disabled = !!on;
    if (on) { btn._t = btn.innerHTML; btn.innerHTML = '<span class="om-spin"></span> ' + (label || 'لحظة…'); }
    else if (btn._t) { btn.innerHTML = btn._t; }
  }
  function err(msg) { OM.toast(msg); }

  /* عنوان واحد للدعوة، بيتحسب من رقم الطلب: i/?o=...
     الطلب نفسه هو اللي شايل الدعوة، فاللينك مايتغيرش لو الدعوة اتعدّلت. */
  function inviteLink(id) { return OM.base + 'i/?o=' + id; }

  /* ---------------- الإقلاع ---------------- */
  function rawPacked() {
    var h = (location.hash || '').replace(/^#/, '');
    if (!h) return null;
    var p = new URLSearchParams(h);
    var d = p.get('d');
    if (!d && h.indexOf('d=') === 0) d = h.slice(2);
    return d || null;
  }

  function start() {
    OM.boot({}).then(function () {
      S.session = OM.state.session;
      S.pay = OM.state.settings || {};
      var qs = new URLSearchParams(location.search || '');
      S.from = qs.get('from');
      S.token = qs.get('t');
      S.payToken = qs.get('k');
      S.packed = rawPacked();
      var payId = qs.get('pay');
      if (payId) { return openPay(payId); }
      if (!S.packed) { return noDoc(); }
      return D.decode(S.packed).then(function (partial) {
        if (!partial) return noDoc();
        S.partial = partial;
        S.occ = partial.occasion || (partial.event && partial.event.type) || 'wedding';
        S.template = S.pay.default_template || '01-burgundy-gold';
        return fetch(OM.base + 'kit/data/occasions.json').then(function (r) { return r.json(); })
          .then(function (j) {
            var occs = j.occasions || j;
            var occ = occs.filter(function (o) { return o.id === S.occ; })[0];
            /* ندمج تعديلاتها فوق الافتراضي بتاع المناسبة، عشان اللينك يفتح عند أي حد
               حتى لو الدعوة اللي جاية ناقصة قسم أو كلمة. */
            if (occ) {
              S.doc = D.merge(D.clone(occ.doc || {}), partial);
              if (!S.doc.layout) S.doc.layout = D.clone(occ.layout || []);
              if (!S.doc.occasion) S.doc.occasion = S.occ;
              if (occ.palette && (!S.doc.theme || !S.doc.theme.colors)) {
                S.doc.theme = S.doc.theme || {};
                S.doc.theme.colors = D.clone(occ.palette);
              }
            } else { S.doc = partial; }
            return D.encode(S.doc);
          }).then(function (packed) {
            S.link = OM.base + 'kit/templates/' + S.template + '/index.html#d=' + packed;
            return OM.db.quote(S.occ, '').then(function (q) { S.quote = q; renderStep1(); });
          }).catch(function () {
            S.link = OM.base + 'kit/templates/' + S.template + '/index.html#d=' + S.packed;
            S.doc = S.partial;
            return OM.db.quote(S.occ, '').then(function (q) { S.quote = q; renderStep1(); })
              .catch(function () { S.quote = { total: 0 }; renderStep1(); });
          });
      });
    }).catch(function () { /* الصيانة أو مشكلة في التهيئة: الشاشة اتغيّرت */ });
  }

  /* فتح شاشة الدفع لطلب موجود (من حسابها، لما الدعوة تقف) */
  function openPay(orderId) {
    /* لينك الدفع: الطلب والتوكن بس، من أي جهاز. بيشوف شاشة الدفع وبس. */
    if (S.payToken) {
      return OM.db.payView(orderId, S.payToken).then(function (v) {
        if (!v || !v.valid) return noDoc();
        return show({ id: orderId, code: v.code, price: v.price, status: v.status,
                      pay_token: S.payToken });
      }).catch(function () { noDoc(); });
    }
    function local() {
      try {
        var mine = JSON.parse(localStorage.getItem('om:myorders') || '[]');
        return mine.filter(function (x) { return x.id === orderId; })[0] || null;
      } catch (e) { return null; }
    }
    function show(o) {
      S.order = o; S.code = o.code;
      S.quote = { total: o.price };
      S.link = o.id ? inviteLink(o.id) : (o.invitation_link || '');
      if (o.status === 'due' || o.status === 'receipt_review') { return renderStep3(); }
      if (o.status === 'live') { return renderLive(); }
      return renderDone(o.status);
    }
    if (S.session) {
      return OM.db.myOrders().then(function (rows) {
        var hit = (rows || []).filter(function (r) { return (r.order || r).id === orderId; })[0];
        if (hit) return show(hit.order || hit);
        var l = local(); if (l) return OM.db.track(l.code, l.phone).then(function (r) {
          if (!r || !r.found) return noDoc();
          var o = r.order; o.token = l.token; return show(o);
        }).catch(function () { noDoc(); });
        return noDoc();
      }).catch(function () { noDoc(); });
    }
    /* من غير حساب: الطلب المحفوظ على جهازها */
    var l = local();
    if (!l) return noDoc();
    return OM.db.track(l.code, l.phone).then(function (r) {
      if (!r || !r.found) return noDoc();
      var o = r.order; o.token = l.token; return show(o);
    }).catch(function () { noDoc(); });
  }

  function noDoc() {
    /* الصفحة دي بتتفتح لوحدها كتير (حد بيدوس على /order/ من غير دعوة).
       بدل شاشة فاضية، بتقول اللي بيعمله إيه، وبتوري اللي بيتشرى. */
    var occs = (OM.state.occasions || []).filter(function (o) { return o && o.price != null && o.active !== false; });
    var low = occs.length ? Math.min.apply(null, occs.map(function (o) { return +o.price; })) : 0;
    var priceLine = low
      ? '<p class="om-tiny muted" style="margin:12px 0 0">الأسعار بتبدأ من ' + OM.money(low) + '، والسعر بيظهر جوه المحرر قبل ما تطلبي.</p>'
      : '';
    var covers = ['01-burgundy-gold', '09-marble-gold'].map(function (t) {
      return '<a href="../edit/" style="flex:1;display:block;border-radius:10px;overflow:hidden;' +
        'border:1px solid var(--line-2)"><img src="../templates/thumbs/' + t + '.webp" alt="تصميم دعوة" ' +
        'style="width:100%;display:block" loading="lazy"></a>';
    }).join('');
    main(
      '<h1 class="om-h1">صفحة الطلب بتفتح بدعوة جاهزة</h1>' +
      '<p class="om-sub">مفيش دعوة جوه اللينك اللي فتحته. الطلب بيمشي كده: بتعمل دعوتك في المحرر، وفي آخر شاشة بتضغط «اطلب الدعوة» — الزرار ده هو اللي بيفتح الصفحة دي بدعوتك جواها.</p>' +
      '<div class="om-card">' +
      '<b style="display:block;margin-bottom:10px">اللي بتشتريه</b>' +
      '<ul class="om-sub" style="padding-inline-start:18px;margin:0">' +
      '<li>لينك واحد تبعته على واتساب لكل الضيوف.</li>' +
      '<li>التصميم والنشر وأول ' + FREE_TXT + ' ردود مجانًا.</li>' +
      '<li>بعد كده الدعوة بتقف مؤقتًا لحد ما تدفعي، وبترجع تفتح على طول.</li>' +
      '<li>تعديل لحد يوم المناسبة، من غير أي فلوس زيادة.</li>' +
      '</ul>' + priceLine +
      '</div>' +
      '<div class="om-card" style="margin-top:12px">' +
      '<b style="display:block;margin-bottom:10px">شوفي الشكل قبل ما تبدأي</b>' +
      '<div style="display:flex;gap:8px">' + covers + '</div>' +
      '<a class="om-btn om-btn--solid om-btn--wide" href="../edit/" style="margin-top:14px">افتحي المحرر وابدأي دعوتك</a>' +
      '<a class="om-btn om-btn--ghost om-btn--wide" href="../account/" style="margin-top:10px">عندي طلب — أتابعه بكود</a>' +
      '<p class="om-tiny muted" style="margin:12px 0 0">لو اللينك وصلك ناقص، اطلب من اللي بعتهولك يبعته تاني كامل.</p>' +
      '</div>'
    );
    setStep(0);
  }

  function setStep(n) {
    S.step = n;
    OM.$$('#om-steps .om-tab').forEach(function (t) {
      t.classList.toggle('on', +t.dataset.step === n);
    });
    $('#om-steps').style.display = n === 0 ? 'none' : 'flex';
  }

  /* ---------------- ١ · مراجعة الدعوة ---------------- */
  function names() {
    var c = S.doc && S.doc.couple || {};
    var g = (c.groom && c.groom.ar) || '';
    var b = (c.bride && c.bride.ar) || '';
    if (!g && !b) return 'دعوة';
    return b ? g + ' و' + b : g;
  }
  function dateLine() {
    var e = S.doc && S.doc.event || {};
    return e.dateAr || OM.arDate(e.dateISO) || 'التاريخ لسه مش متحدد';
  }
  function venueLine() {
    var v = S.doc && S.doc.venue || {};
    return v.nameAr || 'المكان لسه مش متحدد';
  }

  /* ---------- تفاصيل الطلب: الغلاف والألبوم وآخر ميعاد ---------- */
  var COVERS = [
    ['wedding-02', 'فرح — بورجندي وذهبي'],
    ['khutuba-01', 'خطوبة'],
    ['katb-ketab-01', 'كتب كتاب'],
    ['aqd-quran-01', 'عقد قرآن'],
    ['henna-01', 'حنة'],
    ['graduation-01', 'تخرج'],
    ['birthday-01', 'عيد ميلاد'],
    ['sebou-01', 'سبوع'],
    ['opening-02', 'افتتاح']
  ];
  function knownCover(id) {
    var hit = COVERS.filter(function (c) { return c[0] === id; })[0];
    return hit ? hit[0] : COVERS[0][0];
  }
  function coverLabel(id) {
    var hit = COVERS.filter(function (c) { return c[0] === id; })[0];
    return hit ? hit[1] : COVERS[0][1];
  }
  function coverOptions(sel) {
    sel = knownCover(sel);
    return COVERS.map(function (c) {
      return '<option value="' + c[0] + '"' + (c[0] === sel ? ' selected' : '') + '>' + OM.esc(c[1]) + '</option>';
    }).join('');
  }
  function albumOptions(sel) {
    return OM.order.ALBUMS.map(function (a) {
      return '<option value="' + a.id + '"' + (a.id === sel ? ' selected' : '') + '>' + OM.esc(a.ar) + '</option>';
    }).join('');
  }
  function deadlineLine(iso) {
    if (!iso) return 'تاريخ المناسبة';
    try {
      var d = new Date(iso + 'T00:00:00');
      if (isNaN(d)) return iso;
      return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) { return iso; }
  }
  function extrasFromForm() {
    var cv = $('#f-cover'), al = $('#f-album'), dl = $('#f-deadline');
    return {
      cover: cv ? cv.value : '',
      album: al ? al.value : 'none',
      deadlineISO: dl ? dl.value : ''
    };
  }

  function renderStep1() {
    setStep(1);
    S.extra = S.extra || OM.order.extras.read(S.doc || S.partial || {});
    var price = S.quote && S.quote.total != null ? S.quote.total : 0;
    var bullets =
      '<ul class="om-sub" style="padding-inline-start:18px;margin:10px 0 0">' +
      '<li>لينك واحد تبعته على واتساب لكل الضيوف.</li>' +
      '<li>التصميم والنشر وأول <b>' + FREE_TXT + '</b> ردود مجانًا.</li>' +
      '<li>بعد كده الدعوة بتقف مؤقتًا لحد ما تدفعي، وبترجع تفتح على طول.</li>' +
      '<li>تعديل لحد يوم المناسبة، من غير أي فلوس زيادة.</li>' +
      '</ul>';
    main(
      '<h1 class="om-h1">دعوتك جاهزة</h1>' +
      '<p class="om-sub">بصّي عليها كده. لو عايزة تغيّري أي حاجة، ارجعي للمحرر الأول.</p>' +
      '<div class="om-frame"><iframe id="om-prev" title="معاينة الدعوة" src="' + OM.esc(S.link) + '"></iframe></div>' +
      '<div class="om-card" style="margin-top:16px">' +
      '<div class="om-kv"><span>المناسبة</span><b>' + OM.esc(OM.occName(S.occ)) + '</b></div>' +
      '<div class="om-kv"><span>الأسامي</span><b>' + OM.esc(names()) + '</b></div>' +
      '<div class="om-kv"><span>التاريخ</span><b>' + OM.esc(dateLine()) + '</b></div>' +
      '<div class="om-kv"><span>المكان</span><b>' + OM.esc(venueLine()) + '</b></div>' +
      '</div>' +
      '<div class="om-card" style="margin-top:12px">' +
      '<div class="om-card-h"><b>تفاصيل الطلب</b></div>' +
      '<div class="om-field"><label for="f-cover">الغلاف</label>' +
      '<select id="f-cover" class="om-select">' + coverOptions(S.extra.cover) + '</select>' +
      '<div class="om-hint">نفس الغلاف بيطلع على كارت الدعوة المطبوع وعلى خلفية الدعوة.</div></div>' +
      '<div class="om-field"><label for="f-album">الألبوم</label>' +
      '<select id="f-album" class="om-select">' + albumOptions(S.extra.album) + '</select>' +
      '<div class="om-hint">صور المناسبة مرتّبة زي الدعوة. تقدر تسيبه فاضي وتقرر بعدين.</div></div>' +
      '<div class="om-field" style="margin-bottom:0"><label for="f-deadline">آخر ميعاد محتاجين الدعوة فيه</label>' +
      '<input id="f-deadline" class="ltr" type="date" value="' + OM.esc(S.extra.deadlineISO) + '">' +
      '<div class="om-hint">لو سيبته فاضي، بنمشي على تاريخ المناسبة.</div>' +
      '<div class="om-err" id="e-deadline"></div></div>' +
      '</div>' +
      '<div class="om-card om-card--gold" style="margin-top:12px">' +
      '<div class="om-card-h"><b>سعر الدعوة</b><b style="font-size:19px">' + OM.money(price) + '</b></div>' +
      '<p class="om-tiny muted" style="margin:6px 0 0">مش بتدفعي دلوقتي. الدعوة بتشتغل وتتبعت لضيوفك، والدفع بيبقى مطلوب بعد الرد الخامس.</p>' +
      bullets +
      '<button class="om-btn om-btn--solid om-btn--wide" id="om-go2" style="margin-top:16px">' +
      (S.from ? 'احفظي النسخة الجديدة' : 'اطلب الدعوة') + '</button>' +
      '<a class="om-btn om-btn--ghost om-btn--wide" href="../edit/" style="margin-top:10px">أعدّل حاجة الأول</a>' +
      '</div>' +
      '<p class="om-tiny muted center" style="margin-top:16px">لما الدفع يبقى مطلوب: فودافون كاش أو إنستاباي، وبترفعي صورة التحويل. مفيش كارت ولا اشتراك.</p>'
    );
    $('#om-go2').onclick = function () { S.extra = extrasFromForm(); renderStep2(); };
  }

  /* ---------------- ٢ · بياناتها ---------------- */
  function renderStep2() {
    setStep(2);
    var s = S.session || {};
    main(
      '<h1 class="om-h1">بياناتك</h1>' +
      '<p class="om-sub">عشان نعرف نكلّمك على واتساب لو احتجتي حاجة.</p>' +
      '<div class="om-card">' +
      '<div class="om-field"><label for="f-name">الاسم</label>' +
      '<input id="f-name" type="text" autocomplete="name" placeholder="اسمك زي ما تحبي ننادي بيه" value="' + OM.esc(s.name || '') + '">' +
      '<div class="om-err" id="e-name"></div></div>' +
      '<div class="om-field"><label for="f-phone">رقم الموبايل (واتساب)</label>' +
      '<input id="f-phone" class="ltr" type="tel" inputmode="numeric" autocomplete="tel" maxlength="13" placeholder="01xxxxxxxxx" value="' + OM.esc(s.phone || '') + '">' +
      '<div class="om-hint">١١ رقم، زي 01012345678. عليه هنتواصل معاك.</div>' +
      '<div class="om-err" id="e-phone"></div></div>' +
      '<div class="om-field"><label for="f-instapay">إنستاباي بتاعكم (اختياري)</label>' +
      '<input id="f-instapay" class="ltr" type="text" autocomplete="off" placeholder="name@instapay" value="' + OM.esc((S.doc && S.doc.gifts && S.doc.gifts.instapay) || '') + '">' +
      '<div class="om-hint">لو كتبتيه، الضيوف بيلاقوا قسم هدايا في الدعوة فيه العنوان ده. لو سبتيه فاضي، القسم مش بيظهر.</div></div>' +
      '<div class="om-field"><label for="f-contact">إيميل التواصل للضيوف (اختياري)</label>' +
      '<input id="f-contact" class="ltr" type="email" autocomplete="off" placeholder="name@example.com" value="' + OM.esc((S.doc && S.doc.couple && S.doc.couple.contactEmail) || '') + '">' +
      '<div class="om-hint">لو كتبتيه، بيظهر سطر تواصل في آخر الدعوة. لو سبتيه فاضي، السطر مش بيظهر.</div>' +
      '<div class="om-err" id="e-contact"></div></div>' +
      (S.session ? '' :
        '<div class="om-field"><label for="f-pass">كلمة سر لمتابعة طلبك (اختياري)</label>' +
        '<input id="f-pass" type="password" autocomplete="new-password" placeholder="٦ حروف على الأقل">' +
        '<div class="om-hint">لو كتبتيها، بيتعملك حساب تتابعي منه الطلب وتشوفي الدعوة في أي وقت. لو سيبتيها فاضية، الطلب بيتسجل عادي وبتتابعيه بكود الطلب.</div></div>') +
      '</div>' +
      '<div class="om-card">' +
      '<div class="om-field" style="margin-bottom:6px"><label for="f-code">كود خصم (لو معاك)</label>' +
      '<div style="display:flex;gap:8px">' +
      '<input id="f-code" class="ltr" type="text" placeholder="CODE" style="flex:1">' +
      '<button class="om-btn om-btn--sm om-btn--ghost" id="f-apply" style="min-width:76px">طبّق</button></div>' +
      '<div class="om-hint" id="f-code-msg"></div></div>' +
      '<div class="om-kv" style="border-top:1px dashed var(--line-2);padding-top:12px"><span>السعر اللي هيتحسب بعد الرد الخامس</span><b id="f-total">' + OM.money(S.quote && S.quote.total) + '</b></div>' +
      '<p class="om-tiny muted" style="margin:8px 0 0">مفيش دفع دلوقتي. أول ' + FREE_TXT + ' ردود مجانية، وبعدها بنطلب منك الدفع وبنفتح الدعوة تاني.</p>' +
      '</div>' +
      '<button class="om-btn om-btn--solid om-btn--wide" id="om-go3" style="margin-top:14px">اعملي الدعوة</button>' +
      '<button class="om-btn om-btn--ghost om-btn--wide" id="om-back1" style="margin-top:10px">رجوع للمعاينة</button>'
    );
    $('#om-back1').onclick = function () { renderStep1(); };
    $('#f-apply').onclick = function () { applyCode(); };
    $('#f-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); applyCode(); } });
    $('#om-go3').onclick = function () { submitOrder(this); };
  }

  function applyCode() {
    var code = ($('#f-code').value || '').trim();
    var msg = $('#f-code-msg');
    if (!code) { msg.textContent = 'اكتبي الكود الأول'; return; }
    OM.db.quote(S.occ, code).then(function (q) {
      S.quote = q;
      $('#f-total').textContent = OM.money(q.total);
      if (q.code) { msg.style.color = 'var(--ok)'; msg.textContent = 'تمام، الكود اتطبّق: خصم ' + OM.money(q.discount); }
      else { msg.style.color = 'var(--bad)'; msg.textContent = q.reason || 'الكود مش مظبوط'; }
    }).catch(function (e) { msg.style.color = 'var(--bad)'; msg.textContent = e.message; });
  }

  function submitOrder(btn) {
    if (S.busy) return;
    var name = ($('#f-name').value || '').trim();
    var phone = OM.normPhone($('#f-phone').value);
    var passEl = $('#f-pass');
    var pass = passEl ? passEl.value : '';
    var code = ($('#f-code').value || '').trim();
    var instapay = ($('#f-instapay') ? $('#f-instapay').value : '').trim();
    var contact = ($('#f-contact') ? $('#f-contact').value : '').trim();
    var f = $('#f-cover') ? extrasFromForm() : null;
    if (f) S.extra = f;
    var extra = S.extra || { cover: '', album: 'none', deadlineISO: '' };
    $('#e-name').textContent = ''; $('#e-phone').textContent = '';
    if ($('#e-contact')) $('#e-contact').textContent = '';
    var bad = false;
    if (name.length < 2) { $('#e-name').textContent = 'اكتبي اسمك'; bad = true; }
    if (!OM.phoneOk(phone)) { $('#e-phone').textContent = 'الرقم لازم ١١ رقم ويبدأ بـ 01'; bad = true; }
    if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) { if ($('#e-contact')) $('#e-contact').textContent = 'الإيميل شكله مش مظبوط'; bad = true; }
    if (extra.deadlineISO) {
      var today = new Date(); today.setHours(0, 0, 0, 0);
      if (new Date(extra.deadlineISO + 'T00:00:00') < today) {
        if ($('#e-deadline')) $('#e-deadline').textContent = 'الميعاد اللي فات مش ينفع';
        bad = true;
      }
    }
    if (bad) return;
    S.extra = extra;
    S.phone = phone;

    S.busy = true;
    busyBtn(btn, true, 'بنسجّل الطلب…');

    var chain = Promise.resolve();
    if (pass && !S.session) {
      chain = OM.db.signUp({ name: name, phone: phone, password: pass })
        .then(function (s) { S.session = s; })
        .catch(function () {
          return OM.db.signIn({ phone: phone, password: pass })
            .then(function (s) { S.session = s; })
            .catch(function () { OM.toast('الطلب هيتسجل من غير حساب، وتقدري تتابعيه بالكود'); });
        });
    }
    var data = OM.order.extras.write(withContact(S.doc || S.partial, instapay, contact), extra);
    chain.then(function () {
      if (S.from && OM.db.newVersion) {
        return OM.db.newVersion({ parent: S.from, token: S.token, data: data,
          link: S.link, template: S.template }).then(function (v) {
          v.duplicate = false;
          return v;
        });
      }
      return OM.db.createOrder({
        occasion: S.occ, name: name, phone: phone, template: S.template,
        invitation_data: data, invitation_link: S.link,
        discount_code: code || null, idem: S.idem
      });
    }).then(function (r) {
      S.order = r;
      S.code = r.code;
      if (r && r.id) S.link = inviteLink(r.id);
      saveLocal(r, name, phone);
      S.busy = false;
      if (r.paid) { renderDone('paid'); return; }
      if ((r.status || 'live') === 'live') { renderDone('live'); return; }
      renderStep3();
    }).catch(function (e) {
      S.busy = false;
      busyBtn(btn, false);
      err(e.message || 'حصلت مشكلة، جرّبي تاني');
    });
  }

  /* the InstaPay handle rides with the invitation document, so the page that
     renders the couple's link finds it in the same place the editor writes it */
  function withContact(data, instapay, contact) {
    if (!instapay && !contact) return data;
    var out;
    try { out = JSON.parse(JSON.stringify(data || {})); } catch (err) { out = {}; }
    if (instapay) { out.gifts = out.gifts || {}; out.gifts.instapay = instapay; }
    if (contact) { out.couple = out.couple || {}; out.couple.contactEmail = contact; }
    return out;
  }

  function saveLocal(r, name, phone) {
    try {
      var a = JSON.parse(localStorage.getItem('om:myorders') || '[]');
      a = a.filter(function (x) { return x.id !== r.id; });
      a.unshift({ id: r.id, code: r.code, phone: phone, token: r.token, name: name, at: new Date().toISOString() });
      localStorage.setItem('om:myorders', JSON.stringify(a.slice(0, 20)));
    } catch (e) { }
  }

  /* ---------------- ٣ · الدفع ---------------- */
  function payNumbers() {
    var v = S.pay.vodafone_cash || '', i = S.pay.instapay || '', n = S.pay.pay_name || '';
    return { vodafone: v, instapay: i, name: n };
  }

  /* الشاشة بتسأل السجل بس. السجل فاضي، فالطلب بيقف على "بانتظار طريقة الدفع". */
  function payCtx() {
    var total = S.order && S.order.price != null ? S.order.price : (S.quote && S.quote.total);
    var ex = S.extra || OM.order.extras.read((S.order && S.order.invitation_data) || S.doc || S.partial || {});
    var st = (S.order && S.order.status) || 'pending_payment';
    return {
      order: S.order || {},
      code: S.code,
      phone: S.phone,
      total: total,
      pay: S.pay || {},
      stateLabel: OM.pay.awaiting() ? 'بانتظار طريقة الدفع' : OM.order.label(st),
      summary: [
        ['المناسبة', OM.esc(OM.occName(S.occ))],
        ['الغلاف', OM.esc(coverLabel(ex.cover))],
        ['الألبوم', OM.esc(OM.order.albumLabel(ex.album))],
        ['آخر ميعاد', OM.esc(deadlineLine(ex.deadlineISO))],
        ['السعر', OM.money(total)]
      ]
    };
  }

  function cardUrl() {
    var id = S.order && S.order.id;
    return id ? ('../card/index.html?o=' + encodeURIComponent(id)) : '';
  }

  function renderAwaitingPayment(step) {
    var ctx = payCtx();
    var cu = cardUrl();
    var support = (S.pay && S.pay.support_whatsapp) || '';
    var waHref = support ? OM.waLink(support, 'مرحبا، عندي طلب دعوة على OUR MEMORIES. كود الطلب: ' + S.code) : '';
    main(
      '<h1 class="om-h1">الدفع</h1>' +
      '<p class="om-sub">طلبك محفوظ. طريقة الدفع لسه متحددتش، فمفيش مبلغ مطلوب منك دلوقتي.</p>' +
      OM.order.strip((S.order && S.order.status) || 'pending_payment') +
      step.html +
      '<div class="om-card" style="margin-top:12px">' +
      '<div class="om-card-h"><b>كارت الدعوة</b></div>' +
      '<p class="om-sub" style="margin-top:0">نفس الدعوة على كارت ورقي، بغلافها وأسمائكم وميعادها، وفيه كود بيفتح الدعوة الرقمية. جاهز للطباعة A5 أو A6.</p>' +
      (cu ? '<a class="om-btn om-btn--ghost om-btn--wide" href="' + OM.esc(cu) + '">شوف الكارت واطبعه</a>' : '') +
      '</div>' +
      '<p class="om-tiny muted center" style="margin-top:16px">' +
      (waHref ? '<a href="' + OM.esc(waHref) + '" target="_blank" rel="noopener">محتاج مساعدة؟ كلّمنا على واتساب</a>' : '') +
      '</p>'
    );
    OM.$$('.om-copy', document).forEach(function (b) {
      b.onclick = function () { OM.copy(b.dataset.copy, 'الرقم اتنسخ'); };
    });
  }

  function renderStep3() {
    setStep(3);
    var step = OM.pay.step(payCtx());
    if (step.id !== 'manual') { renderAwaitingPayment(step); return; }
    var p = payNumbers();
    var total = S.order && S.order.price != null ? S.order.price : (S.quote && S.quote.total);
    var hasPay = !!(p.vodafone || p.instapay);
    var support = S.pay.support_whatsapp || '';
    var waHref = support ? OM.waLink(support, 'مرحبا، عندي طلب دعوة على OUR MEMORIES. كود الطلب: ' + S.code) : '';

    main(
      '<h1 class="om-h1">الدفع</h1>' +
      '<p class="om-sub">حوّلي <b class="gold">' + OM.money(total) + '</b> على أي رقم من دول، وبعدين ارفعي صورة التحويل.</p>' +
      '<div class="om-card" style="margin-bottom:14px">' +
      '<div class="om-kv"><span>كود الطلب</span><b class="ltr">' + OM.esc(S.code) + '</b></div>' +
      '<div class="om-kv"><span>الحالة</span><b>' + OM.pill(S.order.status || 'pending_payment') + '</b></div>' +
      '</div>' +
      (hasPay ? paymentBlock(p) :
        '<div class="om-banner om-banner--bad">الدفع لسه مش متظبط في الموقع. ' +
        (waHref ? 'كلّمينا على واتساب ونرتبها معاك.' : 'كلّمينا على واتساب ونرتبها معاك.') + '</div>') +
      '<div class="om-card" style="margin-top:14px">' +
      '<div class="om-card-h"><b>صورة التحويل</b></div>' +
      '<p class="om-sub" style="margin-top:0">صورة من تطبيق المحفظة فيها المبلغ والتاريخ. أي صورة من الكاميرا أو المعرض.</p>' +
      '<input id="f-receipt" type="file" accept="image/*" style="display:none">' +
      '<button class="om-btn om-btn--ghost om-btn--wide" id="f-pick">اختاري صورة الإيصال</button>' +
      '<div id="f-prev" hidden style="margin-top:12px"><img class="om-thumb" id="f-prev-img" alt="الإيصال"></div>' +
      '<div class="om-err" id="e-receipt"></div>' +
      '<button class="om-btn om-btn--solid om-btn--wide" id="f-send" style="margin-top:12px" disabled>أرسل الإيصال</button>' +
      '</div>' +
      '<div class="om-card" style="margin-top:12px">' +
      '<p class="om-sub" style="margin:0 0 12px">مش جاهزة تحوّلي دلوقتي؟ الطلب محفوظ، وتقدري ترجعي تكمل الدفع في أي وقت بنفس الكود.</p>' +
      '<button class="om-btn om-btn--ghost om-btn--wide" id="om-later">هحوّل بعدين</button>' +
      '</div>' +
      '<p class="om-tiny muted center" style="margin-top:16px">' + (waHref ? '<a href="' + OM.esc(waHref) + '" target="_blank" rel="noopener">محتاجة مساعدة؟ كلّمينا على واتساب</a>' : '') + '</p>'
    );

    var fileEl = $('#f-receipt');
    $('#f-pick').onclick = function () { fileEl.click(); };
    fileEl.onchange = function () {
      var f = this.files && this.files[0];
      if (!f) return;
      $('#e-receipt').textContent = '';
      busyBtn($('#f-pick'), true, 'بنضغط الصورة…');
      compressImage(f).then(function (blob) {
        S.receipt = blob;
        S.receiptPreview = URL.createObjectURL(blob);
        $('#f-prev-img').src = S.receiptPreview;
        $('#f-prev').hidden = false;
        $('#f-send').disabled = false;
        busyBtn($('#f-pick'), false);
        $('#f-pick').textContent = 'غيّري الصورة';
      }).catch(function (e) {
        busyBtn($('#f-pick'), false);
        $('#e-receipt').textContent = e.message;
      });
    };
    $('#f-send').onclick = function () {
      if (!S.receipt) return;
      var b = this;
      busyBtn(b, true, 'بنرفع الإيصال…');
      (S.order.pay_token
        ? OM.db.attachReceiptPay(S.order.id, S.order.pay_token, S.receipt, 'receipt.jpg')
        : OM.db.attachReceipt(S.order.id, S.order.token, S.receipt, 'receipt.jpg'))
        .then(function () { renderDone('receipt_review'); })
        .catch(function (e) { busyBtn(b, false); $('#e-receipt').textContent = e.message || 'الرفع مش نافع، جرّبي تاني'; });
    };
    $('#om-later').onclick = function () { renderDone('due'); };
    OM.$$('.om-copy', document).forEach(function (b) {
      b.onclick = function () { OM.copy(b.dataset.copy, 'الرقم اتنسخ'); };
    });
  }

  function paymentBlock(p) {
    var h = '<div class="om-card">';
    if (p.vodafone) {
      h += '<div class="om-pay"><div><span>فودافون كاش</span><b>' + OM.esc(p.vodafone) + '</b>' +
        (p.name ? '<span style="display:block;margin-top:2px">باسم ' + OM.esc(p.name) + '</span>' : '') + '</div>' +
        '<button class="om-copy" data-copy="' + OM.esc(p.vodafone) + '">انسخ</button></div>';
    }
    if (p.instapay) {
      h += '<div class="om-pay"><div><span>إنستاباي</span><b>' + OM.esc(p.instapay) + '</b>' +
        (p.name ? '<span style="display:block;margin-top:2px">باسم ' + OM.esc(p.name) + '</span>' : '') + '</div>' +
        '<button class="om-copy" data-copy="' + OM.esc(p.instapay) + '">انسخ</button></div>';
    }
    h += '<p class="om-tiny muted" style="margin:8px 0 0">حوّلي المبلغ بالظبط، وصوّري شاشة التحويل. لو الكود بيطلب اسم، اكتبي اسمك زي الطلب.</p>';
    h += '</div>';
    return h;
  }

  /* ---------------- ٤ · تم ---------------- */
  /* ---------------- ٤ · الدعوة شغالة (بعد الإنشاء، من غير دفع) ---------------- */
  function renderLive() {
    var price = S.order && S.order.price != null ? S.order.price : (S.quote && S.quote.total);
    var link = S.link || (S.order && S.order.invitation_link) || '';
    var support = (S.pay && S.pay.support_whatsapp) || '';
    var waHref = support ? OM.waLink(support, 'مرحبا، عندي سؤال عن دعوتي على OUR MEMORIES. كود الطلب: ' + S.code) : '';
    main(
      '<div class="center" style="padding-top:10px">' +
      '<div style="width:66px;height:66px;border-radius:50%;border:1px solid var(--gold);display:grid;place-items:center;margin:0 auto 14px;color:var(--gold2);font-size:26px">✓</div>' +
      '<h1 class="om-h1">دعوتك شغالة</h1>' +
      '<p class="om-sub">ابعتيهالي على واتساب لكل ضيوفك من دلوقتي. مفيش أي دفع في الخطوة دي.</p>' +
      '</div>' +
      (link ? '<div class="om-card om-card--gold"><div class="om-card-h"><b>لينك دعوتك</b></div>' +
        '<div class="om-btn-row" style="margin-top:10px">' +
        '<a class="om-btn om-btn--solid" href="' + OM.esc(OM.absLink(link)) + '" target="_blank" rel="noopener">افتحي الدعوة</a>' +
        '<button class="om-btn om-btn--ghost" id="om-copy-link">انسخي اللينك</button></div>' +
        '<p class="om-tiny muted" style="margin:10px 0 0">ده نفس اللينك اللي هتلاقيه في حسابك في أي وقت.</p></div>' : '') +
      '<div class="om-card" style="margin-top:12px">' +
      '<div class="om-card-h"><b>إزاي الحساب بيمشي</b><b style="font-size:19px">' + OM.money(price) + '</b></div>' +
      '<ul class="om-sub" style="padding-inline-start:18px;margin:10px 0 0">' +
      '<li>أول <b>' + FREE_TXT + '</b> ردود من ضيوفك مجانية بالكامل.</li>' +
      '<li>لما الردود توصل ' + FREE_TXT + '، الدعوة بتقف مؤقتًا — الضيوف بيلاقوا صفحة بتقول إنها متوقفة، مش صفحة بايظة.</li>' +
      '<li>بتدفعي ' + OM.money(price) + ' على فودافون كاش أو إنستاباي، وبترفعي صورة التحويل، وأول ما نتأكد الدعوة بترجع تفتح وكل الردود بتكمل.</li>' +
      '</ul></div>' +
      '<div class="om-card center" style="margin-top:12px">' +
      '<span class="om-tiny muted">كود الطلب</span>' +
      '<div class="ltr" style="font-family:var(--latin);font-size:26px;letter-spacing:.16em;color:var(--gold2);margin:4px 0 10px">' + OM.esc(S.code) + '</div>' +
      '<div style="margin-bottom:10px">' + OM.pill('live') + '</div>' +
      '<button class="om-btn om-btn--ghost om-btn--sm" id="om-copy-code">انسخي الكود</button>' +
      '</div>' +
      '<div class="om-card" id="om-paylink" hidden style="margin-top:12px"></div>' +
      '<div class="om-btn-row" style="margin-top:14px">' +
      '<a class="om-btn om-btn--ghost" href="../account/#track">تابعي طلبك</a>' +
      (waHref ? '<a class="om-btn om-btn--ghost" href="' + OM.esc(waHref) + '" target="_blank" rel="noopener">محتاجة مساعدة؟</a>' : '') +
      '</div>' +
      '<p class="om-tiny muted center" style="margin-top:16px">هنبعتلك رسالة على واتساب أول ما الدعوة تحتاج دفع.</p>'
    );
    $('#om-copy-code').onclick = function () { OM.copy(S.code, 'الكود اتنسخ'); };
    var cl = $('#om-copy-link'); if (cl) cl.onclick = function () { OM.copy(OM.absLink(link), 'اللينك اتنسخ'); };
    /* لينك الدفع: لو هتكمّلي من جهاز تاني أو من لابتوب */
    if (S.order && S.order.token) {
      OM.db.payToken(S.order.id, S.order.token).then(function (r) {
        var box = $('#om-paylink'); if (!box || !r || !r.ok) return;
        var url = location.origin + location.pathname + '?pay=' + S.order.id + '&k=' + r.pay_token;
        box.innerHTML = '<div class="om-card-h"><b>لينك الدفع</b></div>' +
          '<p class="om-sub" style="margin:8px 0 10px">لما الردود توصل ' + FREE_TXT + ' هتحتاجي تدفعي، واللينك ده بيفتح شاشة الدفع من أي جهاز. احتفظي بيه لو هتكمّلي من موبايل تاني أو من لابتوب.</p>' +
          '<div class="om-btn-row">' +
          '<a class="om-btn om-btn--ghost om-btn--sm" href="' + OM.esc(url) + '">افتحي شاشة الدفع</a>' +
          '<button class="om-btn om-btn--ghost om-btn--sm" id="om-copy-pay">انسخي اللينك</button></div>';
        box.hidden = false;
        $('#om-copy-pay').onclick = function () { OM.copy(url, 'لينك الدفع اتنسخ'); };
      }).catch(function () { });
    }
  }

  function renderDone(status) {
    setStep(0);
    if (status === 'live') { return renderLive(); }
    var p = payNumbers();
    var support = p.support_whatsapp || S.pay.support_whatsapp || '';
    var waHref = support ? OM.waLink(support, 'مرحبا، عندي طلب دعوة على OUR MEMORIES. كود الطلب: ' + S.code) : '';
    var st = status || 'pending_payment';
    main(
      '<div class="center" style="padding-top:14px">' +
      '<div style="width:66px;height:66px;border-radius:50%;border:1px solid var(--gold);display:grid;place-items:center;margin:0 auto 16px;color:var(--gold2);font-size:26px">✓</div>' +
      '<h1 class="om-h1">' + (st === 'receipt_review' ? 'وصلنا الإيصال' : 'الطلب اتسجل') + '</h1>' +
      '<p class="om-sub">' + (st === 'receipt_review'
        ? 'بنراجع التحويل وبنفعّل دعوتك. مش هياخد وقت طويل، وهنكلمك على واتساب أول ما تبقى جاهزة.'
        : 'احفظي الكود ده، بيه تقدري تتابعي طلبك أو تكمّلي الدفع في أي وقت.') + '</p>' +
      '</div>' +
      '<div class="om-card om-card--gold center" style="margin-top:8px">' +
      '<span class="om-tiny muted">كود الطلب</span>' +
      '<div class="ltr" style="font-family:var(--latin);font-size:30px;letter-spacing:.16em;color:var(--gold2);margin:6px 0 12px">' + OM.esc(S.code) + '</div>' +
      '<div style="margin-bottom:12px">' + OM.pill(st) + '</div>' +
      '<button class="om-btn om-btn--ghost om-btn--sm" id="om-copy-code">انسخي الكود</button>' +
      '</div>' +
      '<div class="om-btn-row" style="margin-top:14px">' +
      (waHref ? '<a class="om-btn om-btn--solid" href="' + OM.esc(waHref) + '" target="_blank" rel="noopener">كلّمينا على واتساب</a>' : '') +
      '<a class="om-btn om-btn--ghost" href="../account/#track">تابعي طلبك</a>' +
      '</div>' +
      '<p class="om-tiny muted center" style="margin-top:18px">لينك الدعوة هتلاقيه هنا في حسابك، وهنبعتهولك على واتساب أول ما تخلص.</p>'
    );
    $('#om-copy-code').onclick = function () { OM.copy(S.code, 'الكود اتنسخ'); };
  }

  /* ---------------- ضغط صورة الإيصال ---------------- */
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      if (!/^image\//.test(file.type)) {
        return reject(new Error('الملف ده مش صورة. ارفعي صورة من المعرض أو سكرين شوت.'));
      }
      if (file.size > 25 * 1024 * 1024) {
        return reject(new Error('الصورة كبيرة أوي. خدي سكرين شوت وارفعيه بدالها.'));
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1600;
        var scale = Math.min(1, max / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        var ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        var tries = [0.85, 0.7, 0.55, 0.4];
        var i = 0;
        function next() {
          cv.toBlob(function (blob) {
            if (!blob) return reject(new Error('مقدرناش نقرأ الصورة، جرّبي صورة تانية'));
            if (blob.size <= 4.6 * 1024 * 1024 || i >= tries.length - 1) {
              if (blob.size > 5 * 1024 * 1024) return reject(new Error('الصورة كبيرة أوي بعد الضغط، جرّبي سكرين شوت'));
              blob.name = 'receipt.jpg';
              resolve(blob);
            } else { i++; next(); }
          }, 'image/jpeg', tries[i]);
        }
        next();
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('الصورة دي مش بتتفتح هنا. خدي سكرين شوت للإيصال وارفعيه.'));
      };
      img.src = url;
    });
  }

  document.addEventListener('DOMContentLoaded', start);
})();
