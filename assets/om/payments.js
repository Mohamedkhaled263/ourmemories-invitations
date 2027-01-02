/* طريقة الدفع — خطوة واحدة، بتتركب من برّه.
   المسجّل دلوقتي: التحويل اليدوي (فودافون كاش / إنستاباي)، يعني اللي الطلب
   بيعمله النهاردة زي ما هو بالحرف. أول ما طريقة تانية تتحدد، بتتسجل في السطر
   اللي تحت وبتاخد مكانها في الشاشة من غير ما يتلمس باقي الفلو:
       OM.pay.register({ id:'x', label:'…', state:'…', render(ctx){ … } });
   ولو السجل فضل فاضي (مفيش طريقة مسجّلة)، الطلب بيقف على
   "بانتظار طريقة الدفع" — الحالة النضيفة اللي جوه الملف ده، مش شاشة تانية. */
(function (w) {
  'use strict';
  var OM = w.OM = w.OM || {};
  var methods = [];

  var pay = {
    /* الأسماء اللي الشاشة بتعرضها للحالة */
    AWAITING: 'awaiting_method',

    register: function (m) {
      if (!m || !m.id || typeof m.render !== 'function') throw new Error('طريقة الدفع محتاجة id و render');
      methods = methods.filter(function (x) { return x.id !== m.id; });
      methods.push(m);
      return pay;
    },
    unregister: function (id) {
      methods = methods.filter(function (x) { return x.id !== id; });
      return pay;
    },
    list: function () { return methods.slice(); },
    current: function () { return methods[0] || null; },
    /* السؤال الوحيد المفتوح في البناء ده */
    awaiting: function () { return methods.length === 0; },
    /* الشاشة بتنادي دي وبس. اللي راجع: { html, wire? } */
    step: function (ctx) {
      var m = pay.current();
      if (!m) return { id: pay.AWAITING, html: pay.awaitingHtml(ctx), wire: null };
      return { id: m.id, state: m.state || m.id, html: m.render(ctx), wire: m.wire || null };
    },

    /* الحالة النضيفة اللي الطلب بيقف عليها دلوقتي */
    awaitingHtml: function (ctx) {
      var o = ctx.order || {};
      var rows = ctx.summary || [];
      var h = '<div class="om-card om-card--gold">' +
        '<div class="om-card-h"><b>حالة الطلب</b><b>' + OM.esc(ctx.stateLabel || 'بانتظار طريقة الدفع') + '</b></div>' +
        '<p class="om-sub" style="margin:8px 0 0">طلبك اتسجل ومحفوظ بكود <b class="ltr">' + OM.esc(o.code || ctx.code || '') + '</b>. ' +
        'طريقة الدفع لسه متحددتش، فمفيش أي مبلغ مطلوب منك دلوقتي ومفيش حاجة هتتخصم.</p>' +
        '</div>';
      if (rows.length) {
        h += '<div class="om-card" style="margin-top:12px">' + rows.map(function (r) {
          return '<div class="om-kv"><span>' + OM.esc(r[0]) + '</span><b>' + r[1] + '</b></div>';
        }).join('') + '</div>';
      }
      h += '<div class="om-card" style="margin-top:12px">' +
        '<p class="om-sub" style="margin:0">أول ما طريقة الدفع تتحدد، هنكلّمك على واتساب' +
        (ctx.phone ? ' على <b class="ltr">' + OM.esc(ctx.phone) + '</b>' : '') +
        ' ونكمّل من نفس الكود. مش محتاج تعمل حاجة دلوقتي.</p>' +
        '</div>';
      return h;
    },

    /* التحويل اليدوي القديم — موجود وجاهز، مش مسجّل. سطر واحد بيرجّعه. */
    builtins: {
      manual: {
        id: 'manual',
        label: 'تحويل يدوي',
        state: 'awaiting_transfer',
        render: function (ctx) {
          var p = ctx.pay || {};
          var hasPay = !!(p.vodafone_cash || p.instapay);
          var h = '<div class="om-card">' +
            '<div class="om-kv"><span>المطلوب</span><b class="gold">' + OM.money(ctx.total) + '</b></div>' +
            '</div>';
          if (!hasPay) {
            h += '<div class="om-banner om-banner--bad">الدفع لسه مش متظبط في الموقع.</div>';
            return h;
          }
          h += '<div class="om-card" style="margin-top:12px">';
          if (p.vodafone_cash) {
            h += '<div class="om-pay"><div><span>فودافون كاش</span><b>' + OM.esc(p.vodafone_cash) + '</b>' +
              (p.pay_name ? '<span style="display:block;margin-top:2px">باسم ' + OM.esc(p.pay_name) + '</span>' : '') + '</div>' +
              '<button class="om-copy" data-copy="' + OM.esc(p.vodafone_cash) + '">انسخ</button></div>';
          }
          if (p.instapay) {
            h += '<div class="om-pay"><div><span>إنستاباي</span><b>' + OM.esc(p.instapay) + '</b>' +
              (p.pay_name ? '<span style="display:block;margin-top:2px">باسم ' + OM.esc(p.pay_name) + '</span>' : '') + '</div>' +
              '<button class="om-copy" data-copy="' + OM.esc(p.instapay) + '">انسخ</button></div>';
          }
          h += '<p class="om-tiny muted" style="margin:8px 0 0">حوّل المبلغ بالظبط، وصوّر شاشة التحويل.</p></div>';
          return h;
        }
      }
    }
  };

  /* الطريقة الشغالة النهاردة. تتشال أو تتستبدل لما يتحدد غيرها. */
  pay.register(pay.builtins.manual);

  OM.pay = pay;
})(window);
