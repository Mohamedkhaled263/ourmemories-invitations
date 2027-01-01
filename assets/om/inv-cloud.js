/* سطر واحد في صفحة المحرر:
     <script src="../assets/om/inv-cloud.js" defer></script>
   بيحوّل «حفظ ومشاركة» من لينك طويل على الجهاز ده، للينك قصير محفوظ في حسابها
   ويفتح على أي جهاز. مش بيلمس كود المحرر ولا شكل الدعوة: بيقرا الدعوة من اللينك
   اللي المحرر بيبنيه، وبيسيب اللينك الطويل زي ما هو لو مش عايزة حساب. */
(function () {
  'use strict';
  var sc = document.currentScript && document.currentScript.src;
  var BASE = sc ? sc.replace(/assets\/om\/inv-cloud\.js(\?.*)?$/, '') : '../';
  var SB = null, session = null, booting = null, lastSlug = null;
  /* اللينك اللي بياخد ردود: بيتحدد بعد النشر بس. قبل كده مفيش لينك يتشارك. */
  var publishedUrl = null;

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function toast(t) {
    if (window.OM && window.OM.toast) { window.OM.toast(t); return; }
    /* المحرر مش بيحمّل OM، فبنستخدم شريط الرسائل بتاعه هو */
    var el = document.getElementById('ed-toast');
    if (!el) return;
    el.textContent = t;
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('on'); }, 3200);
  }
  function note(t) { return el('p', 'ed-note', t); }
  function ar(v) { return String(v).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function siteBase() {
    return location.origin + location.pathname.replace(/edit\/[^/]*$/, '');
  }
  function shortLink(q) { return siteBase() + 'i/' + q; }

  /* ---------- الحساب: نفس مكتبة الموقع ونفس التخزين، فالحساب واحد ---------- */
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function boot() {
    if (booting) return booting;
    booting = (window.OM_CONFIG ? Promise.resolve() : loadScript(BASE + 'assets/om/config.js'))
      .then(function () {
        return (window.supabase && window.supabase.createClient) ? null
          : loadScript(BASE + 'assets/om/vendor/supabase.js');
      })
      .then(function () {
        var c = window.OM_CONFIG || {};
        if (!c.supabaseUrl || !c.supabaseKey || !window.supabase) return null;
        SB = window.supabase.createClient(c.supabaseUrl, c.supabaseKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'om-auth' }
        });
        return SB.auth.getSession().then(function (r) {
          session = (r.data && r.data.session) || null;
          return session;
        });
      })
      .catch(function () { return null; });
    return booting;
  }

  function phoneOk(p) { return /^01[0-9]{9}$/.test(String(p || '').replace(/\D/g, '')); }
  function emailFor(phone) { return String(phone).replace(/\D/g, '') + '@phone.ourmemories.local'; }

  function signIn(phone, pass, name) {
    return SB.auth.signInWithPassword({ email: emailFor(phone), password: pass })
      .then(function (r) {
        if (r.error) throw r.error;
        session = r.data.session;
        return session;
      })
      .catch(function (e) {
        var m = (e && e.message) || '';
        if (!/Invalid login credentials/i.test(m)) throw new Error(arErr(m));
        /* مفيش حساب بالرقم ده: نعمله ونكمل */
        return SB.auth.signUp({ email: emailFor(phone), password: pass,
                                options: { data: { name: name || '', phone: String(phone).replace(/\D/g, '') } } })
          .then(function (r2) {
            if (r2.error) throw new Error(arErr(r2.error.message));
            if (r2.data.session) { session = r2.data.session; return session; }
            return SB.auth.signInWithPassword({ email: emailFor(phone), password: pass })
              .then(function (r3) {
                if (r3.error) throw new Error('الحساب اتعمل بس محتاج تفعيل. كلمينا على واتساب.');
                session = r3.data.session; return session;
              });
          });
      });
  }
  function arErr(m) {
    if (/Password should be at least/i.test(m)) return 'كلمة السر قصيرة، خليها ٦ حروف على الأقل';
    if (/rate limit|too many/i.test(m)) return 'محاولات كتير، استني شوية وجرّبي تاني';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'النت قطع، جرّبي تاني';
    return m || 'مش نافع، جرّبي تاني';
  }

  /* ---------- الحفظ ---------- */
  function saveInvitation(doc, tpl, title) {
    var slug = (doc && doc.cloud && doc.cloud.slug) || lastSlug || null;
    return SB.rpc('om_inv_save', { p_slug: slug, p_doc: doc, p_title: title, p_template: tpl })
      .then(function (r) {
        if (r.error) throw new Error(arErr(r.error.message));
        var out = r.data || {};
        lastSlug = out.slug;
        try { localStorage.setItem('om:inv:slug', out.slug); } catch (e) { }
        /* اللينك بيتخزن جوه الدعوة نفسها، عشان لما تفتحها من «دعواتي» على جهاز
           تاني تعدّل نفس الدعوة مش تعمل واحدة جديدة. */
        var again = Promise.resolve(true);
        if (doc && (!doc.cloud || doc.cloud.slug !== out.slug)) {
          doc.cloud = { slug: out.slug };
          try { window.InviteDoc.save(doc); } catch (e) { }
          again = SB.rpc('om_inv_save', { p_slug: out.slug, p_doc: doc, p_title: title, p_template: tpl })
            .then(function (r2) { if (r2.error) throw new Error(arErr(r2.error.message)); return true; });
        }
        return again.then(function () {
          return SB.rpc('om_inv_publish', { p_slug: out.slug, p_on: true })
            .then(function (p) {
              var d = p.error ? {} : (p.data || {});
              return { slug: out.slug, published: !p.error,
                       order_id: d.order_id || null, reason: d.reason || null };
            });
        });
      });
  }

  function packedAndDoc(link) {
    var i = link.indexOf('#d=');
    if (i < 0) return Promise.resolve(null);
    var packed = link.slice(i + 3);
    var tpl = (link.match(/templates\/([a-z0-9-]+)\//) || [])[1] || '01-burgundy-gold';
    return window.InviteDoc.decode(packed).then(function (doc) { return { doc: doc, tpl: tpl }; });
  }
  function titleOf(doc) {
    var c = (doc && doc.couple) || {};
    var g = c.groom && (c.groom.ar || c.groom.en);
    var b = c.bride && (c.bride.ar || c.bride.en);
    return [g, b].filter(Boolean).join(' و ') || 'دعوة';
  }

  /* ---------- الواجهة جوه شاشة الحفظ ---------- */
  function block(ta) {
    var wrap = el('div', 'ed-cloud');
    wrap.style.cssText = 'margin-top:12px;padding-top:12px;border-top:1px dashed rgba(200,162,74,.25)';

    function render() {
      wrap.innerHTML = '';
      if (!SB) {
        wrap.appendChild(note('لو عايزة اللينك القصير، افتحيه من نت ومحاولة تانية. اللينك الطويل فوق شغال عادي.'));
        return;
      }
      if (!session) {
        wrap.appendChild(note('<b>الضيوف مش هيقدروا يردوا على اللينك اللي فوق.</b> ' +
          'عشان الردود تشتغل، احفظي دعوتك في حسابك — دقيقة واحدة، وبعدها اللينك بياخد ردود ويشتغل من أي جهاز.'));
        var row = el('div', 'ed-row');
        row.style.cssText = 'display:flex;gap:8px;margin-top:8px';
        var ph = el('input'); ph.type = 'tel'; ph.dir = 'ltr'; ph.placeholder = '01xxxxxxxxx';
        ph.className = 'ed-input'; ph.style.cssText = 'flex:1;min-width:0';
        var pw = el('input'); pw.type = 'password'; pw.placeholder = 'كلمة السر'; pw.className = 'ed-input';
        pw.style.cssText = 'flex:1;min-width:0';
        row.appendChild(ph); row.appendChild(pw);
        wrap.appendChild(row);
        var b = el('button', 'ed-btn ed-btn--solid ed-btn--wide', 'سجّلي واحفظي الدعوة');
        b.style.marginTop = '8px';
        var err = el('p', 'ed-note'); err.style.color = '#F2A5A5';
        b.addEventListener('click', function () {
          err.textContent = '';
          if (!phoneOk(ph.value)) { err.textContent = 'رقم الموبايل لازم ١١ رقم يبدأوا بـ 01'; return; }
          if ((pw.value || '').length < 6) { err.textContent = 'كلمة السر ٦ حروف على الأقل'; return; }
          b.disabled = true; b.textContent = 'بنحفظ…';
          signIn(ph.value, pw.value).then(function () { return doSave(); })
            .then(function () { render(); })
            .catch(function (e) {
              b.disabled = false; b.textContent = 'سجّلي واحفظي الدعوة';
              err.textContent = e.message || 'مش نافع، جرّبي تاني';
            });
        });
        wrap.appendChild(b);
        wrap.appendChild(err);
        var alt = el('p', 'ed-note', 'عندك حساب بالفعل بنفس الرقم؟ اكتبي كلمة السر واضغطي نفس الزرار. ' +
          'ولو الحساب قديم ومش فاكرة كلمة السر، <a href="' + BASE + 'account/">من هنا</a>.');
        wrap.appendChild(alt);
        return;
      }

      wrap.appendChild(note('حسابك شغال. اضغطي تحت عشان الدعوة تتحفظ في حسابك ويطلع اللينك القصير.'));
      var b2 = el('button', 'ed-btn ed-btn--solid ed-btn--wide', 'احفظيها في حسابي وطلعي اللينك');
      b2.style.marginTop = '8px';
      b2.addEventListener('click', function () {
        b2.disabled = true; b2.textContent = 'بنحفظ…';
        doSave().then(function (r) { showLink(r); }).catch(function (e) {
          b2.disabled = false; b2.textContent = 'احفظيها في حسابي وطلعي اللينك';
          wrap.appendChild(note((e.message || 'مش نافع') + ''));
        });
      });
      wrap.appendChild(b2);
    }

    function doSave() {
      return packedAndDoc(ta.value).then(function (p) {
        if (!p || !p.doc) throw new Error('الدعوة لسه بتتجهز، استنى ثانية وجرّبي تاني');
        return saveInvitation(p.doc, p.tpl, titleOf(p.doc));
      });
    }

    function showLink(r) {
      var url = r.order_id ? shortLink('?o=' + r.order_id) : shortLink('?s=' + r.slug);
      if (r.order_id) publishedUrl = url;
      ta.value = url;                      /* زرار واتساب بياخد اللينك من هنا */
      var ta2 = document.querySelector('#ed-body textarea.ed-link[readonly] + textarea, #ed-body textarea.ed-link');
      var boxes = document.querySelectorAll('#ed-body textarea.ed-link');
      Array.prototype.forEach.call(boxes, function (t) { t.value = url; });
      wrap.innerHTML = '';
      wrap.appendChild(note('<b>الدعوة محفوظة في حسابك.</b> اللينك القصير ده هو اللي تبعته لضيوفك:'));
      var box = el('div', 'ed-link');
      box.style.cssText = 'direction:ltr;text-align:left;word-break:break-all;margin-top:8px;padding:10px;border:1px solid rgba(200,162,74,.3);border-radius:10px;font-size:13px';
      box.textContent = url;
      wrap.appendChild(box);
      var row = el('div', 'ed-row');
      row.style.cssText = 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap';
      var cp = el('button', 'ed-btn', 'انسخي اللينك');
      cp.addEventListener('click', function () {
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('اللينك اتنسخ'); }, function () { toast(url); });
        else toast(url);
      });
      var mine = el('a', 'ed-btn', 'دعواتي');
      mine.href = BASE + 'my/';
      row.appendChild(cp); row.appendChild(mine);
      wrap.appendChild(row);
      if (r.order_id) {
        wrap.appendChild(note('اللينك شغال لأي حد معاه، وردود ضيوفك بتتجمع عليه. تقدري توقفيه في أي وقت من «دعواتي».'));
      } else {
        wrap.appendChild(note('الدعوة اتحفظت واتنشرت، بس الردود لسه مش شغالة: محتاجين رقم موبايل على حسابك. ' +
          'ضيفيه من <a href="' + BASE + 'my/">حسابك</a> وبعدين احفظي تاني.'));
      }
    }

    render();
    return wrap;
  }

  /* مفيش مشاركة لينك قبل النشر: اللينك اللي المحرر بيبنيه بيفتح الدعوة بس ومش بياخد ردود */
  function guardShare() {
    document.addEventListener('click', function (ev) {
      if (publishedUrl) return;
      var b = ev.target && ev.target.closest ? ev.target.closest('#ed-body button, #ed-body a') : null;
      if (!b) return;
      var t = b.textContent || '';
      if (t.indexOf('شاركيها') < 0 && t.indexOf('انسخي اللينك') < 0) return;
      ev.preventDefault(); ev.stopPropagation();
      if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      var msg = 'اللينك اللي فوق بيفتح الدعوة بس ومش بياخد ردود. احفظيها في حسابك من هنا الأول، وبعدها ابعتيها.';
      toast(msg);
      var box = document.querySelector('#ed-body .ed-cloud');
      if (box) {
        var warn = box.querySelector('.ed-cloud-warn');
        if (!warn) {
          warn = document.createElement('p');
          warn.className = 'ed-note ed-cloud-warn';
          warn.style.color = '#F2A5A5';
          box.insertBefore(warn, box.firstChild);
        }
        warn.textContent = msg;
        if (box.scrollIntoView) box.scrollIntoView({ block: 'center' });
      }
    }, true);
  }

  function attach() {
    var body = document.getElementById('ed-body');
    if (!body) return;
    var ta = body.querySelector('textarea.ed-link');
    if (!ta || body.querySelector('.ed-cloud')) return;
    ta.insertAdjacentElement('afterend', block(ta));
  }

  function start() {
    guardShare();
    boot().then(function () {
      var body = document.getElementById('ed-body');
      if (!body) return;
      new MutationObserver(function () { try { attach(); } catch (e) { } })
        .observe(body, { childList: true, subtree: true });
      attach();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
