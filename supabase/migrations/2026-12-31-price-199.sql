-- =====================================================================
-- سعر واحد: ١٩٩ جنيه لكل تصميم وكل مناسبة.
-- ده تغيير في البيانات مش في الكود، عشان يترجع بسهولة.
-- الأسعار القديمة (قبل التغيير): فرح/كتب كتاب/خطوبة/عقد قران ٢٠٠،
--   حنة/سبوع/عيد ميلاد/تخرج ١٥٠، افتتاح ٢٥٠.
-- للرجوع: شغّل السطر المعلّق اللي في آخر الملف.
-- =====================================================================

update public.occasions set price = 199 where active;

-- مفتاح قديم كان فيه رقم ١٥٠، مش مستخدم في أي صفحة، بس بيتصفّى عشان ميفضلش رقم غلط في القاعدة
update public.settings set value = '199'::jsonb, updated_at = now() where key = 'price_from';

select id, price, active from public.occasions order by sort;
select key, value from public.settings where key = 'price_from';

/*
-- للرجوع للحالة القديمة، شيل العلامات من السطور دي وشغّلها:
update public.occasions as o set price = v.p
  from (values ('wedding',200),('katb',200),('engagement',200),('aqd',200),
               ('henna',150),('sebou',150),('birthday',150),('graduation',150),
               ('opening',250)) as v(id,p)
 where o.id = v.id;
update public.settings set value = '150'::jsonb where key = 'price_from';
*/
