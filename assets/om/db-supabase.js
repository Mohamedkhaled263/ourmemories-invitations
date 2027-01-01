/* قاعدة البيانات الحقيقية: Supabase (Postgres + Auth + Storage).
   كل الوصول محكوم بـ Row Level Security، فمفتاح الـ anon هنا مش خطر. */
(function (w) {
  'use strict';
  var OM = w.OM;
  var client = null, profileCache = null;

  function emailFor(phone) { return OM.normPhone(phone) + '@phone.ourmemories.local'; }

  function fail(e) {
    if (!e) return new Error('حصلت مشكلة، جرّب تاني');
    var m = e.message || String(e);
    if (/duplicate key.*profiles_phone/i.test(m)) return new Error('الرقم ده معمول بيه حساب قبل كده، جرّب تدخل');
    if (/Invalid login credentials/i.test(m)) return new Error('الرقم أو كلمة السر مش مظبوطة');
    if (/Email not confirmed/i.test(m)) return new Error('الحساب محتاج تفعيل. كلمينا على واتساب وهنظبطهالك.');
    if (/User already registered/i.test(m)) return new Error('الرقم ده معمول بيه حساب قبل كده، جرّب تدخل');
    if (/Password should be at least/i.test(m)) return new Error('كلمة السر قصيرة، خليها ٦ حروف على الأقل');
    if (/rate limit|too many/i.test(m)) return new Error('محاولات كتير، استنى شوية وجرّب تاني');
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return new Error('النت قطع. اتأكد من الاتصال وجرّب تاني');
    if (/new row violates row-level security/i.test(m)) return new Error('مش مسموح بالعملية دي');
    return new Error(m);
  }

  function q(promise) {
    return promise.then(function (r) {
      if (r.error) throw fail(r.error);
      return r.data;
    });
  }

  async function loadProfile(uid) {
    if (!uid) return null;
    if (profileCache && profileCache.id === uid) return profileCache;
    var r = await client.from('profiles').select('id,name,phone,role,blocked').eq('id', uid).maybeSingle();
    if (r.error) return null;
    profileCache = r.data;
    return profileCache;
  }

  function settingsToObj(rows) {
    var o = {};
    (rows || []).forEach(function (r) { o[r.key] = r.value; });
    return o;
  }

  var DB = {
    mode: 'supabase',

    init: function () {
      if (!w.supabase || !w.supabase.createClient) return Promise.reject(new Error('مكتبة Supabase مش محمّلة'));
      client = w.supabase.createClient(OM.cfg.supabaseUrl, OM.cfg.supabaseKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'om-auth' }
      });
      DB._c = client;
      return Promise.resolve({ mode: 'supabase' });
    },

    publicData: function () {
      return Promise.all([
        q(client.from('settings').select('key,value').eq('is_public', true)),
        q(client.from('occasions').select('*').eq('active', true).order('sort'))
      ]).then(function (r) {
        return { settings: settingsToObj(r[0]), occasions: r[1] };
      });
    },

    quote: function (occ, code) {
      return q(client.rpc('om_quote', { p_occasion: occ, p_code: code || null }));
    },

    createOrder: function (p) {
      return q(client.rpc('om_create_order', { payload: {
        occasion: p.occasion, name: p.name, phone: OM.normPhone(p.phone),
        invitation_data: p.invitation_data || {}, invitation_link: p.invitation_link || null,
        template: p.template || null, discount_code: p.discount_code || null,
        note: p.note || null, idem: p.idem || null
      } }));
    },

    attachReceipt: function (orderId, token, blob, name) {
      var path = orderId + '/' + Date.now() + '-' + (name || 'receipt.jpg').replace(/[^\w.\-]/g, '_');
      var up = client.storage.from('receipts').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
      return up.then(function (r) {
        if (r.error) throw fail(r.error);
        return q(client.rpc('om_attach_receipt', { p_order: orderId, p_path: path, p_token: token || null }));
      });
    },

    payView: function (orderId, payToken) {
      return q(client.rpc('om_pay_view', { p_order: orderId, p_token: payToken }));
    },

    payToken: function (orderId, guestToken) {
      return q(client.rpc('om_pay_token', { p_order: orderId, p_guest_token: guestToken }));
    },

    attachReceiptPay: function (orderId, payToken, blob, name) {
      var path = orderId + '/' + Date.now() + '-' + (name || 'receipt.jpg').replace(/[^\w.\-]/g, '_');
      var up = client.storage.from('receipts').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
      return up.then(function (r) {
        if (r.error) throw fail(r.error);
        return q(client.rpc('om_attach_receipt_pay', { p_order: orderId, p_path: path, p_pay_token: payToken }));
      });
    },

    claimOrder: function (code, phone) {
      return q(client.rpc('om_claim_order', { p_code: String(code || '').trim(), p_phone: OM.normPhone(phone) }));
    },

    track: function (code, phone) {
      return q(client.rpc('om_track', { p_code: code, p_phone: OM.normPhone(phone) }));
    },

    signUp: async function (p) {
      if (!OM.phoneOk(p.phone)) throw new Error('رقم الموبايل مش مظبوط، لازم ١١ رقم يبدأوا بـ 01');
      if (!p.password || p.password.length < 6) throw new Error('كلمة السر ٦ حروف على الأقل');
      var email = emailFor(p.phone);
      var r = await client.auth.signUp({ email: email, password: p.password,
        options: { data: { name: p.name || '', phone: OM.normPhone(p.phone) } } });
      if (r.error) throw fail(r.error);
      if (!r.data.session) {
        var s = await client.auth.signInWithPassword({ email: email, password: p.password });
        if (s.error) {
          OM.logError('/account/', 'signup_no_session: ' + (s.error.message || ''), '');
          throw new Error('الحساب اتعمل بس محتاج تفعيل. كلمينا على واتساب وهنظبطهالك.');
        }
        profileCache = null;
        return DB.session();
      }
      profileCache = null;
      return DB.session();
    },

    signIn: async function (p) {
      var r = await client.auth.signInWithPassword({ email: emailFor(p.phone), password: p.password });
      if (r.error) throw fail(r.error);
      profileCache = null;
      var s = await DB.session();
      if (s && s.blocked) { await client.auth.signOut(); throw new Error('الحساب ده متوقف، كلمي الدعم'); }
      return s;
    },

    signOut: function () { profileCache = null; return client.auth.signOut().then(function () { }); },

    session: async function () {
      var r = await client.auth.getSession();
      var s = r.data && r.data.session;
      if (!s) return null;
      var p = await loadProfile(s.user.id);
      if (!p) return { id: s.user.id, name: '', phone: '', role: 'customer', blocked: false };
      return { id: p.id, name: p.name, phone: p.phone, role: p.role, blocked: p.blocked };
    },

    myProfile: function () { return DB.session(); },

    myOrders: function () {
      return q(client.from('orders')
        .select('*, order_events(status,note,created_at)')
        .order('created_at', { ascending: false }))
        .then(function (rows) {
          return (rows || []).map(function (o) {
            var ev = o.order_events || []; delete o.order_events;
            return { order: o, events: ev.sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); }) };
          });
        });
    },

    myRsvps: function (orderId) {
      return q(client.rpc('om_my_rsvps', { p_order: orderId })).then(function (rows) { return rows || []; });
    },

    newVersion: function (p) {
      return q(client.rpc('om_new_version', { p_parent: p.parent, p_token: p.token || null,
        p_data: p.data || {}, p_link: p.link || null, p_template: p.template || null }));
    },
    cloneOrder: function (id, token) {
      return q(client.rpc('om_clone_order', { p_order: id, p_token: token || null }));
    },
    cancelOrder: function (id) { return q(client.rpc('om_cancel_order', { p_order: id })); },
    rate: function (id, rating, feedback) {
      return q(client.rpc('om_rate', { p_order: id, p_rating: rating, p_feedback: feedback || null }));
    },
    trackEdit: function (visitor, occ) {
      return q(client.rpc('om_track_edit', { p_visitor: visitor, p_occasion: occ || null }));
    },
    logError: function (e) {
      return client.rpc('om_log_error', { p_page: e.page, p_message: e.message, p_stack: e.stack, p_device: e.device });
    },

    /* ------------------ الفريق ------------------ */
    staff: {
      stats: function () { return q(client.rpc('om_stats')); },

      orders: function (f) {
        f = f || {};
        var sel = client.from('orders').select('*, order_events(status,note,created_at)');
        if (f.status && f.status !== 'all') sel = sel.eq('status', f.status);
        if (f.occasion && f.occasion !== 'all') sel = sel.eq('occasion', f.occasion);
        if (f.q) {
          var s = String(f.q).trim().replace(/[%,()]/g, ' ');
          sel = sel.or('guest_name.ilike.%' + s + '%,guest_phone.ilike.%' + s + '%,code.ilike.%' + s + '%');
        }
        if (f.from) sel = sel.gte('created_at', f.from);
        if (f.to) sel = sel.lte('created_at', f.to + 'T23:59:59');
        if (f.stale) {
          sel = sel.eq('status', 'pending_payment')
            .lt('created_at', new Date(Date.now() - 24 * 3600 * 1000).toISOString());
        }
        return q(sel.order('created_at', { ascending: false }).limit(f.limit || 100))
          .then(function (rows) {
            return (rows || []).map(function (o) {
              var ev = o.order_events || []; delete o.order_events;
              return { order: o, events: ev.sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); }) };
            });
          });
      },

      order: function (id) {
        return q(client.from('orders').select('*, order_events(*)').eq('id', id).maybeSingle())
          .then(function (o) {
            if (!o) throw new Error('الطلب مش موجود');
            var ev = o.order_events || []; delete o.order_events;
            return { order: o, events: ev.sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); }) };
          });
      },

      rsvps: function (orderId) {
        return q(client.from('rsvps')
          .select('id,guest_name,attending,guests,phone,message,created_at')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false })
          .limit(500));
      },

      setStatus: function (id, status, note) {
        return q(client.rpc('om_set_status', { p_order: id, p_status: status, p_note: note || null }));
      },
      setNote: function (id, note) {
        return q(client.from('orders').update({ admin_note: note }).eq('id', id).select('id'));
      },
      setDelivered: function (id, link) {
        return q(client.from('orders').update({ delivered_link: link }).eq('id', id).select('id'));
      },

      receiptUrl: function (o) {
        if (!o || !o.receipt_path) return Promise.resolve('');
        return client.storage.from('receipts').createSignedUrl(o.receipt_path, 3600)
          .then(function (r) { return r.error ? '' : r.data.signedUrl; });
      },

      customers: function (filterQ) {
        return Promise.all([
          q(client.from('orders').select('guest_name,guest_phone,customer_id,price,status,created_at').limit(2000)),
          q(client.from('profiles').select('id,name,phone,role,blocked'))
        ]).then(function (r) {
          var orders = r[0] || [], profiles = r[1] || [];
          var map = {};
          orders.forEach(function (o) {
            var ph = o.guest_phone; if (!ph) return;
            var c = map[ph] || (map[ph] = { phone: ph, name: o.guest_name, orders: 0, spent: 0, last: o.created_at, blocked: false, id: o.customer_id });
            c.orders++;
            if (['paid_processing', 'ready', 'delivered'].indexOf(o.status) > -1) c.spent += Number(o.price || 0);
            if (!c.last || new Date(o.created_at) > new Date(c.last)) { c.last = o.created_at; c.name = o.guest_name || c.name; }
          });
          profiles.forEach(function (p) {
            var c = map[p.phone] || (map[p.phone] = { phone: p.phone, name: p.name, orders: 0, spent: 0, last: null });
            c.id = p.id; c.blocked = p.blocked; c.role = p.role; c.has_account = true;
            if (p.name) c.name = p.name;
          });
          var list = Object.keys(map).map(function (k) { return map[k]; });
          if (filterQ) {
            var s = String(filterQ).trim().toLowerCase();
            list = list.filter(function (c) { return (c.name || '').toLowerCase().indexOf(s) > -1 || c.phone.indexOf(s) > -1; });
          }
          list.sort(function (a, b) { return new Date(b.last || 0) - new Date(a.last || 0); });
          return list;
        });
      },

      updateCustomer: function (c) {
        if (!c.id) throw new Error('العميلة دي مسجّلتش حساب، الحظر بيحتاج حساب');
        var patch = {};
        if (c.blocked != null) patch.blocked = c.blocked;
        if (c.role) patch.role = c.role;
        return q(client.from('profiles').update(patch).eq('id', c.id).select('id'));
      },

      occasions: function () { return q(client.from('occasions').select('*').order('sort')); },
      saveOccasion: function (o) { return q(client.from('occasions').upsert(o).select('id')); },

      discounts: function () { return q(client.from('discount_codes').select('*').order('created_at', { ascending: false })); },
      saveDiscount: function (d) {
        var row = { code: String(d.code).trim().toUpperCase(), type: d.type, value: Number(d.value),
          expires_at: d.expires_at || null, usage_limit: d.usage_limit === '' || d.usage_limit == null ? null : Number(d.usage_limit),
          active: d.active !== false, note: d.note || null };
        return q(client.from('discount_codes').upsert(row, { onConflict: 'code' }).select('code'));
      },
      deleteDiscount: function (code) { return q(client.from('discount_codes').delete().eq('code', code)); },

      settings: function () { return q(client.from('settings').select('*').order('key')); },
      saveSetting: function (key, value) {
        return q(client.from('settings').upsert({ key: key, value: value, updated_at: new Date().toISOString() }, { onConflict: 'key' }).select('key'));
      },

      content: function () {
        return Promise.all([
          q(client.from('templates').select('*').order('sort')),
          q(client.from('music_tracks').select('*').order('sort')),
          q(client.from('palettes').select('*').order('sort'))
        ]).then(function (r) { return { templates: r[0], music: r[1], palettes: r[2] }; });
      },
      saveContentRow: function (table, row) {
        var t = table === 'music' ? 'music_tracks' : table;
        return q(client.from(t).upsert(row).select('id'));
      },

      audit: function (limit) {
        return q(client.from('audit_log').select('*').order('created_at', { ascending: false }).limit(limit || 100));
      },
      errors: function (limit) {
        return q(client.from('client_errors').select('*').order('created_at', { ascending: false }).limit(limit || 100));
      },
      clearErrors: function () { return q(client.from('client_errors').delete().gte('id', 0)); },

      devStats: function () { return q(client.rpc('om_dev_stats')); },

      seedDemo: function () {
        var seed = OM.demoSeed();
        var rows = seed.orders.map(function (o) {
          var c = Object.assign({}, o);
          delete c.id; delete c.guest_token; delete c.rating; delete c.feedback;
          return c;
        });
        return q(client.from('orders').insert(rows).select('id,code'));
      },

      clearTest: function () {
        var codes = OM.demoSeed().orders.map(function (o) { return o.code; });
        return q(client.from('orders').delete().in('code', codes).select('code'));
      },

      backup: function () {
        return Promise.all([
          q(client.from('orders').select('*').limit(5000)),
          q(client.from('settings').select('*')),
          q(client.from('occasions').select('*')),
          q(client.from('discount_codes').select('*')),
          q(client.from('profiles').select('id,name,phone,role,blocked,created_at'))
        ]).then(function (r) {
          return { exported_at: new Date().toISOString(), source: 'supabase',
            orders: r[0], settings: r[1], occasions: r[2], discount_codes: r[3], profiles: r[4] };
        });
      },
      restore: function (b) { return q(client.rpc('om_restore', { p: b })); },

      roles: function () {
        return q(client.from('profiles').select('id,name,phone,role,blocked,created_at').order('created_at'));
      }
    }
  };

  OM._dbSupabase = DB;
})(window);
