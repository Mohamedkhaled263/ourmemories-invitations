/* الوضع التجريبي: نفس واجهة قاعدة البيانات بالظبط، بس التخزين في المتصفح.
   بيتشغّل لما مفيش مفاتيح Supabase في config.js، عشان تقدر تشوف كل الشاشات
   وتجرّبها قبل ما تعمل الحساب. */
(function (w) {
  'use strict';
  var OM = w.OM;
  var KEY = 'om:demo:v1', SKEY = 'om:demo:session';

  function nowIso() { return new Date().toISOString(); }
  function uid() { return 'id-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function fresh() {
    var seed = OM.demoSeed();
    var st = {
      orders: seed.orders.map(function (o) { return clone(o); }),
      events: clone(seed.events),
      discounts: clone(seed.discounts),
      occasions: clone(seed.occasions),
      settings: clone(seed.settings),
      /* حساب الوضع التجريبي — على الجهاز بس، ومش بيوصل لأي سيرفر.
         الرقم والكلمة بيتغيروا من هنا لو حبيت. */
      users: [{ id: 'demo-dev', name: 'حساب تجريبي', phone: '01000000000', password: 'demo1234',
                role: 'developer', blocked: false }],
      audit: [], errors: [], sessions: [], seq: 100
    };
    st.orders.forEach(function (o) { o.guest_token = 'tok-' + o.code; });
    return st;
  }
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { }
    if (!raw) { var s = fresh(); save(s); return s; }
    try { return JSON.parse(raw); } catch (e) { var f = fresh(); save(f); return f; }
  }
  function save(st) {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {
      OM.toast('مساحة المتصفح اتملّت في الوضع التجريبي');
    }
  }
  function curUser(st) {
    var id = null;
    try { id = localStorage.getItem(SKEY); } catch (e) { }
    if (!id) return null;
    var u = (st.users || []).filter(function (x) { return x.id === id; })[0];
    return u || null;
  }
  function session(st) {
    var u = curUser(st);
    if (!u) return null;
    return { id: u.id, name: u.name, phone: u.phone, role: u.role || 'customer', blocked: !!u.blocked };
  }
  function needStaff(st) {
    var s = session(st);
    if (!s || (s.role !== 'admin' && s.role !== 'developer')) throw new Error('مش مسموح');
    return s;
  }
  function pushEvent(st, orderId, status, note, label) {
    st.events.push({ id: ++st.seq, order_id: orderId, status: status, note: note || '',
      actor_label: label || 'النظام', created_at: nowIso() });
  }
  function audit(st, action, target, details) {
    var s = session(st);
    st.audit.unshift({ id: ++st.seq, actor_label: (s && s.name) || 'النظام', action: action,
      target: target, details: details || {}, created_at: nowIso() });
    st.audit = st.audit.slice(0, 400);
  }
  function code6() {
    var a = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', s = '';
    for (var i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  }
  function occPrice(st, id) {
    var o = st.occasions.filter(function (x) { return x.id === id; })[0];
    return o ? Number(o.price) : 0;
  }
  function eventsOf(st, id) {
    return st.events.filter(function (e) { return e.order_id === id; })
      .sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
  }
  function strip(o) { var c = clone(o); delete c.guest_token; delete c.idem_key; return c; }

  var DEMO = {
    init: function () { load(); return Promise.resolve({ mode: 'demo' }); },
    mode: 'demo',

    publicData: function () {
      var st = load();
      return Promise.resolve({
        settings: clone(st.settings),
        occasions: clone(st.occasions.filter(function (o) { return o.active; }))
      });
    },

    quote: function (occ, code) {
      var st = load(), base = occPrice(st, occ), disc = 0, reason = null, used = null;
      if (code) {
        var d = st.discounts.filter(function (x) { return x.code === String(code).trim().toUpperCase(); })[0];
        if (!d) reason = 'الكود مش موجود';
        else if (!d.active) reason = 'الكود متوقف';
        else if (d.expires_at && new Date(d.expires_at) < new Date()) reason = 'الكود انتهت مدته';
        else if (d.usage_limit != null && d.used_count >= d.usage_limit) reason = 'الكود خلص عدد مراته';
        else {
          disc = d.type === 'percent' ? Math.round(base * d.value) / 100 : Math.min(d.value, base);
          used = d.code;
        }
      }
      return Promise.resolve({ price: base, discount: disc, total: Math.max(base - disc, 0), code: used, reason: reason });
    },

    createOrder: function (p) {
      var st = load();
      if (p.idem) {
        var same = st.orders.filter(function (o) { return o.idem_key === p.idem; })[0];
        if (same) return Promise.resolve({ id: same.id, code: same.code, token: same.guest_token,
          price: same.price, duplicate: true, status: same.status });
      }
      if (!OM.phoneOk(p.phone)) return Promise.reject(new Error('رقم الموبايل مش مظبوط، لازم ١١ رقم يبدأوا بـ 01'));
      var base = occPrice(st, p.occasion);
      if (!base) return Promise.reject(new Error('المناسبة دي مش متاحة'));
      var disc = 0, usedCode = null;
      if (p.discount_code) {
        var d = st.discounts.filter(function (x) { return x.code === String(p.discount_code).trim().toUpperCase(); })[0];
        if (d && d.active) {
          disc = d.type === 'percent' ? Math.round(base * d.value) / 100 : Math.min(d.value, base);
          usedCode = d.code; d.used_count = (d.used_count || 0) + 1;
        }
      }
      var me = curUser(st);
      var o = {
        id: uid(), code: code6(), guest_token: 'tok-' + uid(),
        customer_id: me ? me.id : null,
        guest_name: p.name, guest_phone: OM.normPhone(p.phone),
        occasion: p.occasion, template: p.template || st.settings.default_template,
        invitation_data: p.invitation_data || {}, invitation_link: p.invitation_link || null,
        price: Math.max(base - disc, 0), discount_code: usedCode, discount_value: disc,
        status: 'pending_payment', version: 1, created_at: nowIso(), idem_key: p.idem || null,
        customer_note: p.note || null
      };
      st.orders.unshift(o);
      pushEvent(st, o.id, 'pending_payment', 'الطلب اتسجل', o.guest_name);
      save(st);
      return Promise.resolve({ id: o.id, code: o.code, token: o.guest_token, price: o.price,
        status: o.status, discount: disc, duplicate: false });
    },

    payView: function (orderId, payToken) {
      var st = load();
      var o = st.orders.filter(function (x) { return x.id === orderId; })[0];
      if (!o || !payToken || payToken !== o.guest_token) return Promise.resolve({ valid: false });
      return Promise.resolve({ valid: true, code: o.code, price: o.price, status: o.status,
                               support: (st.settings || {}).support_whatsapp || '' });
    },
    payToken: function (orderId, guestToken) {
      var st = load();
      var o = st.orders.filter(function (x) { return x.id === orderId; })[0];
      return Promise.resolve(o && guestToken === o.guest_token ? { ok: true, pay_token: o.guest_token, status: o.status } : { ok: false });
    },
    attachReceiptPay: function (orderId, payToken, blob, name) {
      return this.attachReceipt(orderId, null, blob, name);
    },

    attachReceipt: function (orderId, token, blob, name) {
      var st = load();
      var o = st.orders.filter(function (x) { return x.id === orderId; })[0];
      if (!o) return Promise.reject(new Error('الطلب مش موجود'));
      o.receipt_path = 'demo/' + orderId + '/' + (name || 'receipt.jpg');
      if (blob && blob.dataUrl && blob.dataUrl.length < 300000) o.receipt_demo = blob.dataUrl;
      o.status = 'receipt_review'; o.updated_at = nowIso();
      pushEvent(st, o.id, 'receipt_review', 'العميلة رفعت الإيصال', o.guest_name);
      save(st);
      return Promise.resolve({ ok: true, status: 'receipt_review' });
    },

    track: function (code, phone) {
      var st = load();
      var ph = OM.normPhone(phone);
      var o = st.orders.filter(function (x) {
        return x.code === String(code || '').trim().toUpperCase() &&
          (x.guest_phone === ph || (x.customer_id && (st.users.filter(function (u) { return u.id === x.customer_id && u.phone === ph; })[0])));
      })[0];
      if (!o) return Promise.resolve({ found: false });
      return Promise.resolve({ found: true, order: strip(o),
        events: eventsOf(st, o.id).map(function (e) { return { status: e.status, note: e.note, at: e.created_at }; }) });
    },

    claimOrder: function (code, phone) {
      var st = load(), s = session(st);
      if (!s) return Promise.reject(new Error('لازم تدخلي الأول'));
      var ph = OM.normPhone(phone);
      if (OM.normPhone(s.phone) !== ph) return Promise.reject(new Error('الرقم ده مش رقم حسابك'));
      var o = st.orders.filter(function (x) {
        return x.code === String(code || '').trim().toUpperCase() && x.guest_phone === ph;
      })[0];
      if (!o) return Promise.resolve({ ok: false, reason: 'not_found' });
      if (o.customer_id && o.customer_id !== s.id) return Promise.resolve({ ok: false, reason: 'taken' });
      o.customer_id = s.id;
      save(st);
      return Promise.resolve({ ok: true, id: o.id, code: o.code });
    },

    signUp: function (p) {
      var st = load();
      if (!OM.phoneOk(p.phone)) return Promise.reject(new Error('رقم الموبايل مش مظبوط، لازم ١١ رقم يبدأوا بـ 01'));
      if (st.users.filter(function (u) { return u.phone === OM.normPhone(p.phone); })[0])
        return Promise.reject(new Error('الرقم ده معمول بيه حساب قبل كده، جرّب تدخل'));
      if (!p.password || p.password.length < 6) return Promise.reject(new Error('كلمة السر ٦ حروف على الأقل'));
      var u = { id: uid(), name: p.name || '', phone: OM.normPhone(p.phone), password: p.password, role: 'customer', blocked: false };
      st.users.push(u);
      // ربط طلباتها القديمة اللي عملتها كضيفة
      st.orders.forEach(function (o) {
        if (!o.customer_id && o.guest_phone === u.phone) o.customer_id = u.id;
      });
      save(st);
      try { localStorage.setItem(SKEY, u.id); } catch (e) { }
      return Promise.resolve(session(st));
    },

    signIn: function (p) {
      var st = load();
      var u = st.users.filter(function (x) { return x.phone === OM.normPhone(p.phone); })[0];
      if (!u || u.password !== p.password) return Promise.reject(new Error('الرقم أو كلمة السر مش مظبوطة'));
      if (u.blocked) return Promise.reject(new Error('الحساب ده متوقف، كلمي الدعم'));
      try { localStorage.setItem(SKEY, u.id); } catch (e) { }
      return Promise.resolve(session(st));
    },

    signOut: function () { try { localStorage.removeItem(SKEY); } catch (e) { } return Promise.resolve(); },
    session: function () { return Promise.resolve(session(load())); },
    myProfile: function () { return Promise.resolve(session(load())); },

    myOrders: function () {
      var st = load(), s = session(st);
      if (!s) return Promise.resolve([]);
      return Promise.resolve(st.orders.filter(function (o) { return o.customer_id === s.id; })
        .sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); })
        .map(function (o) { return { order: strip(o), events: eventsOf(st, o.id) }; }));
    },

    myRsvps: function () { return Promise.resolve([]); },

    cloneOrder: function (id, token) {
      var st = load(), me = curUser(st);
      var o = st.orders.filter(function (x) { return x.id === id; })[0];
      if (!o) return Promise.reject(new Error('الطلب مش موجود'));
      var paid = ['paid_processing', 'ready', 'delivered'].indexOf(o.status) > -1;
      var n = clone(o);
      n.id = uid(); n.code = code6(); n.guest_token = 'tok-' + uid();
      n.version = (o.version || 1) + 1; n.parent_order_id = o.id;
      n.status = paid ? 'paid_processing' : 'pending_payment';
      n.price = paid ? 0 : o.price;
      n.created_at = nowIso(); n.rating = null; n.feedback = null;
      delete n.receipt_path; delete n.delivered_link;
      if (me) n.customer_id = me.id;
      st.orders.unshift(n);
      pushEvent(st, n.id, n.status, 'نسخة جديدة من الطلب #' + o.code, o.guest_name);
      save(st);
      return Promise.resolve({ id: n.id, code: n.code, token: n.guest_token, paid: paid });
    },

    newVersion: function (p) {
      var st = load(), me = curUser(st);
      var o = st.orders.filter(function (x) { return x.id === p.parent; })[0];
      if (!o) return Promise.reject(new Error('الطلب الأصلي مش موجود'));
      var paid = ['paid_processing', 'ready', 'delivered'].indexOf(o.status) > -1;
      var n = clone(o);
      n.id = uid(); n.code = code6(); n.guest_token = 'tok-' + uid();
      n.version = (o.version || 1) + 1; n.parent_order_id = o.id;
      n.status = paid ? 'paid_processing' : 'pending_payment';
      n.price = paid ? 0 : o.price;
      n.invitation_data = p.data || o.invitation_data;
      n.invitation_link = p.link || o.invitation_link;
      n.template = p.template || o.template;
      n.created_at = nowIso(); n.rating = null; n.feedback = null; n.paid_at = paid ? nowIso() : null;
      delete n.receipt_path; delete n.delivered_link;
      if (me) n.customer_id = me.id;
      st.orders.unshift(n);
      pushEvent(st, n.id, n.status, 'نسخة جديدة من الطلب #' + o.code, o.name || 'العميلة');
      save(st);
      return Promise.resolve({ id: n.id, code: n.code, token: n.guest_token, paid: paid, status: n.status });
    },

    cancelOrder: function (id) {
      var st = load();
      var o = st.orders.filter(function (x) { return x.id === id; })[0];
      if (!o) return Promise.reject(new Error('الطلب مش موجود'));
      if (['pending_payment', 'receipt_review'].indexOf(o.status) === -1)
        return Promise.reject(new Error('مينفعش تلغي طلب بدأ يتجهز'));
      o.status = 'cancelled'; o.updated_at = nowIso();
      pushEvent(st, o.id, 'cancelled', 'إلغاء من العميلة', o.guest_name);
      save(st);
      return Promise.resolve({ ok: true });
    },

    rate: function (id, rating, feedback) {
      var st = load();
      var o = st.orders.filter(function (x) { return x.id === id; })[0];
      if (!o) return Promise.reject(new Error('الطلب مش موجود'));
      o.rating = rating; o.feedback = feedback || null;
      save(st);
      return Promise.resolve({ ok: true });
    },

    trackEdit: function (visitor, occ) {
      var st = load();
      if (!st.sessions.filter(function (s) { return s.visitor === visitor; })[0]) {
        st.sessions.push({ visitor: visitor, occasion: occ, created_at: nowIso() });
        save(st);
      }
      return Promise.resolve();
    },

    logError: function (e) {
      var st = load();
      st.errors.unshift({ id: ++st.seq, page: e.page, message: e.message, stack: e.stack,
        device: e.device, created_at: nowIso() });
      st.errors = st.errors.slice(0, 100);
      save(st);
      return Promise.resolve();
    },

    /* ------------------ الفريق ------------------ */
    staff: {
      stats: function () {
        var st = load(), s = session(st), today = new Date().toDateString();
        var month = new Date().getMonth(), year = new Date().getFullYear();
        var paid = ['paid_processing', 'ready', 'delivered'];
        var by = {}, occ = {}, todayRev = 0, monthRev = 0, monthOrders = 0, paidTotal = 0, stale = 0, awaiting = 0;
        st.orders.forEach(function (o) {
          by[o.status] = (by[o.status] || 0) + 1;
          occ[o.occasion] = (occ[o.occasion] || 0) + 1;
          if (new Date(o.created_at).getMonth() === month && new Date(o.created_at).getFullYear() === year) monthOrders++;
          if (paid.indexOf(o.status) > -1) {
            paidTotal++;
            var pd = o.paid_at ? new Date(o.paid_at) : null;
            if (pd && pd.toDateString() === today) todayRev += Number(o.price);
            if (pd && pd.getMonth() === month && pd.getFullYear() === year) monthRev += Number(o.price);
          }
          if (o.status === 'receipt_review') awaiting++;
          if (o.status === 'pending_payment' && (Date.now() - new Date(o.created_at)) > 24 * 3600 * 1000) stale++;
        });
        var ratings = st.orders.filter(function (o) { return o.rating; });
        var avg = ratings.length ? Math.round(ratings.reduce(function (a, o) { return a + o.rating; }, 0) / ratings.length * 10) / 10 : null;
        return Promise.resolve({
          today_orders: st.orders.filter(function (o) { return new Date(o.created_at).toDateString() === today; }).length,
          today_revenue: todayRev, month_revenue: monthRev, month_orders: monthOrders,
          by_status: by,
          top_occasions: Object.keys(occ).map(function (k) { return { occasion: k, n: occ[k] }; })
            .sort(function (a, b) { return b.n - a.n; }).slice(0, 5),
          editors: (st.sessions || []).length, editors_7d: (st.sessions || []).length,
          orders_7d: st.orders.length, paid_total: paidTotal, awaiting: awaiting, stale_unpaid: stale,
          rating_avg: avg, ratings: ratings.length
        });
      },

      orders: function (f) {
        f = f || {};
        var st = load();
        var list = st.orders.slice();
        if (f.status && f.status !== 'all') list = list.filter(function (o) { return o.status === f.status; });
        if (f.occasion && f.occasion !== 'all') list = list.filter(function (o) { return o.occasion === f.occasion; });
        if (f.q) {
          var q = String(f.q).trim().toLowerCase();
          list = list.filter(function (o) {
            return (o.guest_name || '').toLowerCase().indexOf(q) > -1 ||
              (o.guest_phone || '').indexOf(q) > -1 || (o.code || '').toLowerCase().indexOf(q) > -1;
          });
        }
        if (f.from) list = list.filter(function (o) { return new Date(o.created_at) >= new Date(f.from); });
        if (f.to) list = list.filter(function (o) { return new Date(o.created_at) <= new Date(f.to + 'T23:59:59'); });
        if (f.stale) list = list.filter(function (o) {
          return o.status === 'pending_payment' && (Date.now() - new Date(o.created_at)) > 24 * 3600 * 1000;
        });
        list.sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
        return Promise.resolve(list.map(function (o) { return { order: strip(o), events: eventsOf(st, o.id) }; }));
      },

      order: function (id) {
        var st = load();
        var o = st.orders.filter(function (x) { return x.id === id; })[0];
        if (!o) return Promise.reject(new Error('الطلب مش موجود'));
        return Promise.resolve({ order: strip(o), events: eventsOf(st, o.id) });
      },

      rsvps: function () { return Promise.resolve([]); },

      setStatus: function (id, status, note) {
        var st = load(); var me = needStaff(st);
        var o = st.orders.filter(function (x) { return x.id === id; })[0];
        if (!o) return Promise.reject(new Error('الطلب مش موجود'));
        var next = (OM.STATUS[o.status] || {}).next || [];
        if (o.status !== status && !next.filter(function (n) { return n.to === status; })[0])
          return Promise.reject(new Error('الانتقال من «' + OM.st(o.status).ar + '» لـ «' + OM.st(status).ar + '» مش مسموح'));
        var from = o.status;
        o.status = status; o.updated_at = nowIso();
        if (status === 'paid_processing' && !o.paid_at) o.paid_at = nowIso();
        if (status === 'ready') o.ready_at = nowIso();
        if (status === 'delivered') o.delivered_at = nowIso();
        pushEvent(st, o.id, status, note, me.name || me.phone);
        audit(st, 'status_change', o.code, { from: from, to: status, note: note || '' });
        save(st);
        return Promise.resolve(strip(o));
      },

      setNote: function (id, note) {
        var st = load(); needStaff(st);
        var o = st.orders.filter(function (x) { return x.id === id; })[0];
        if (!o) return Promise.reject(new Error('الطلب مش موجود'));
        o.admin_note = note;
        audit(st, 'note', o.code, { note: note });
        save(st); return Promise.resolve(true);
      },

      setDelivered: function (id, link) {
        var st = load(); needStaff(st);
        var o = st.orders.filter(function (x) { return x.id === id; })[0];
        if (!o) return Promise.reject(new Error('الطلب مش موجود'));
        o.delivered_link = link;
        audit(st, 'delivered_link', o.code, {});
        save(st); return Promise.resolve(true);
      },

      receiptUrl: function (o) {
        if (o && o.receipt_demo) return Promise.resolve(o.receipt_demo);
        return Promise.resolve('');
      },

      customers: function (q) {
        var st = load();
        var map = {};
        st.orders.forEach(function (o) {
          var ph = o.guest_phone || '';
          if (!ph) return;
          var k = ph;
          map[k] = map[k] || { phone: ph, name: o.guest_name, orders: 0, spent: 0, last: o.created_at, blocked: false, id: o.customer_id || null };
          map[k].orders++;
          if (['paid_processing', 'ready', 'delivered'].indexOf(o.status) > -1) map[k].spent += Number(o.price);
          if (new Date(o.created_at) > new Date(map[k].last)) { map[k].last = o.created_at; map[k].name = o.guest_name || map[k].name; }
        });
        (st.users || []).forEach(function (u) {
          map[u.phone] = map[u.phone] || { phone: u.phone, name: u.name, orders: 0, spent: 0, last: null, id: u.id };
          map[u.phone].id = u.id; map[u.phone].blocked = !!u.blocked; map[u.phone].has_account = true;
        });
        var list = Object.keys(map).map(function (k) { return map[k]; });
        if (q) {
          var s = String(q).trim().toLowerCase();
          list = list.filter(function (c) { return (c.name || '').toLowerCase().indexOf(s) > -1 || c.phone.indexOf(s) > -1; });
        }
        list.sort(function (a, b) { return new Date(b.last || 0) - new Date(a.last || 0); });
        return Promise.resolve(list);
      },

      updateCustomer: function (c) {
        var st = load(); needStaff(st);
        var u = (st.users || []).filter(function (x) { return x.phone === c.phone; })[0];
        if (u) {
          if (c.blocked != null) u.blocked = c.blocked;
          if (c.role) u.role = c.role;
        } else if (c.blocked) {
          st.users.push({ id: uid(), name: c.name || '', phone: c.phone, password: '', role: 'customer', blocked: true });
        }
        audit(st, 'customer', c.phone, { blocked: c.blocked, role: c.role });
        save(st); return Promise.resolve(true);
      },

      occasions: function () { return Promise.resolve(clone(load().occasions)); },
      saveOccasion: function (o) {
        var st = load(); needStaff(st);
        var i = -1;
        st.occasions.forEach(function (x, k) { if (x.id === o.id) i = k; });
        if (i > -1) st.occasions[i] = Object.assign({}, st.occasions[i], o);
        else st.occasions.push(o);
        audit(st, 'occasion', o.id, o);
        save(st); return Promise.resolve(true);
      },

      discounts: function () { return Promise.resolve(clone(load().discounts)); },
      saveDiscount: function (d) {
        var st = load(); needStaff(st);
        d.code = String(d.code || '').trim().toUpperCase();
        if (!d.code) return Promise.reject(new Error('اكتبي الكود'));
        var i = -1;
        st.discounts.forEach(function (x, k) { if (x.code === d.code) i = k; });
        if (i > -1) st.discounts[i] = Object.assign({}, st.discounts[i], d);
        else st.discounts.push(Object.assign({ used_count: 0 }, d));
        audit(st, 'discount', d.code, d);
        save(st); return Promise.resolve(true);
      },
      deleteDiscount: function (code) {
        var st = load(); needStaff(st);
        st.discounts = st.discounts.filter(function (x) { return x.code !== code; });
        audit(st, 'discount_delete', code, {});
        save(st); return Promise.resolve(true);
      },

      settings: function () { return Promise.resolve(clone(load().settings)); },
      saveSetting: function (key, value) {
        var st = load(); needStaff(st);
        st.settings[key] = value;
        audit(st, 'setting', key, { value: value });
        save(st); return Promise.resolve(true);
      },

      content: function () {
        var st = load();
        return Promise.resolve({
          templates: clone(st.templates || [{ id: '01-burgundy-gold', name_ar: 'عنابي وذهبي', path: 'kit/templates/01-burgundy-gold/index.html', active: true, sort: 1 }]),
          music: clone(st.music || []),
          palettes: clone(st.palettes || [
            { id: 'p-burgundy', name_ar: 'عنابي وذهبي', active: true },
            { id: 'p-rose', name_ar: 'عاجي وروز جولد', active: true },
            { id: 'p-emerald', name_ar: 'زمردي وذهبي', active: true },
            { id: 'p-midnight', name_ar: 'ليلي وفضي', active: true }
          ])
        });
      },
      saveContentRow: function (table, row) {
        var st = load(); needStaff(st);
        var key = table === 'templates' ? 'templates' : table === 'music_tracks' ? 'music' : 'palettes';
        var arr = st[key] || [];
        var i = -1;
        arr.forEach(function (x, k) { if (x.id === row.id) i = k; });
        if (i > -1) arr[i] = Object.assign({}, arr[i], row); else arr.push(row);
        st[key] = arr;
        audit(st, 'content', table + ':' + row.id, row);
        save(st); return Promise.resolve(true);
      },

      audit: function (limit) {
        needStaff(load());
        return Promise.resolve(clone(load().audit || []).slice(0, limit || 100));
      },
      errors: function (limit) {
        needStaff(load());
        return Promise.resolve(clone(load().errors || []).slice(0, limit || 100));
      },
      clearErrors: function () { needStaff(load()); var st = load(); st.errors = []; save(st); return Promise.resolve(true); },

      devStats: function () {
        var st = load();
        return Promise.resolve({
          db_size: 'تجريبي', db_bytes: JSON.stringify(st).length, storage_bytes: 0, storage_files: 0,
          orders: st.orders.length, profiles: (st.users || []).length, errors_24h: (st.errors || []).length,
          last_backup: st.settings.last_backup || null, version: '1.0.0-demo'
        });
      },

      seedDemo: function () {
        var st = load();
        var seed = OM.demoSeed();
        seed.orders.forEach(function (o) {
          if (st.orders.filter(function (x) { return x.code === o.code; })[0]) return;
          o.guest_token = 'tok-' + o.code; st.orders.push(o);
        });
        seed.events.forEach(function (e) { st.events.push(Object.assign({ id: ++st.seq }, e)); });
        save(st); return Promise.resolve(true);
      },

      clearTest: function () {
        var st = load();
        st.orders = st.orders.filter(function (o) { return !/^demo-/.test(o.id); });
        st.events = st.events.filter(function (e) { return st.orders.filter(function (o) { return o.id === e.order_id; })[0]; });
        save(st); return Promise.resolve(true);
      },

      backup: function () {
        var st = load();
        return Promise.resolve({
          exported_at: nowIso(), source: 'demo',
          settings: st.settings, occasions: st.occasions, discounts: st.discounts,
          orders: st.orders.map(strip)
        });
      },
      restore: function (b) {
        var st = load(); needStaff(st);
        if (b.orders) b.orders.forEach(function (o) {
          if (!st.orders.filter(function (x) { return x.code === o.code; })[0]) st.orders.push(o);
        });
        if (b.settings) st.settings = Object.assign(st.settings, b.settings);
        save(st); return Promise.resolve({ orders: (b.orders || []).length });
      },
      roles: function () {
        var st = load(); needStaff(st);
        return Promise.resolve((st.users || []).map(function (u) {
          return { id: u.id, name: u.name, phone: u.phone, role: u.role || 'customer', blocked: !!u.blocked };
        }));
      }
    }
  };

  OM._dbDemo = DEMO;
})(window);
