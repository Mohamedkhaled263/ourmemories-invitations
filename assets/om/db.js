/* يختار قاعدة البيانات: Supabase لو المفاتيح متظبطة، وإلا الوضع التجريبي. */
(function (w) {
  'use strict';
  var OM = w.OM, c = OM.cfg || {};
  var real = !c.demo && !!c.supabaseUrl && !!c.supabaseKey;
  OM.db = real ? OM._dbSupabase : OM._dbDemo;
  OM.dbIsReal = !!real;
})(window);
