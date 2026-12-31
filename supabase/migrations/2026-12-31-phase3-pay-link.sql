-- =====================================================================
-- OUR MEMORIES — المرحلة الثالثة: لينك دفع آمن + تصليح حالتين قديمتين
-- بيتشغّل مرة واحدة في SQL Editor بعد المرحلتين اللي قبله. آمن لو اتشغّل تاني.
--
-- 1) عمود pay_token: توكن خاص بالدفع بس، بيتحط في لينك الدفع
-- 2) تصليح om_order_open و om_attach_receipt: كانوا لسه بيعرفوا الحالات القديمة،
--    فكان رفع الإيصال بيتقفل بعد ما الحالات اتغيّرت
-- 3) om_pay_view: بيرجّع كود الطلب والسعر والحالة وبس - مفيش اسم ولا رقم ولا ردود
-- 4) om_attach_receipt_pay: بيرفع الإيصال بتوكن الدفع
-- =====================================================================

alter table public.orders add column if not exists pay_token uuid not null default gen_random_uuid();

-- هل الطلب لسه بياخد إيصال؟ (بتستخدمها سياسة التخزين)
create or replace function public.om_order_open(p_order text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.orders o
    where o.id::text = p_order
      and o.status in ('live','due','receipt_review')
  );
$$;

-- رفع الإيصال: نفس المنطق، بالحالات الجديدة
create or replace function public.om_attach_receipt(p_order uuid, p_path text, p_token uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders; me uuid := auth.uid(); v_name text;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'الطلب مش موجود' using errcode = 'P0002'; end if;

  if o.customer_id is not null then
    if me is null or me <> o.customer_id then
      if not public.om_is_staff() then raise exception 'مش مسموح' using errcode = '42501'; end if;
    end if;
  else
    if p_token is null or p_token <> o.guest_token then
      if not public.om_is_staff() then raise exception 'مش مسموح' using errcode = '42501'; end if;
    end if;
  end if;

  if o.status not in ('live','due','receipt_review') then
    raise exception 'الطلب مش في مرحلة الدفع' using errcode = 'P0001';
  end if;

  update public.orders set receipt_path = p_path, updated_at = now() where id = p_order returning * into o;
  v_name := coalesce(nullif(o.guest_name,''), 'العميلة');
  perform public.om_apply_status(p_order, 'receipt_review', 'العميلة رفعت الإيصال', me, v_name);
  return jsonb_build_object('ok', true, 'status', 'receipt_review');
end $$;


-- اللي لينك الدفع بيشوفه: كود، سعر، حالة، رقم الدعم. وبس.
create or replace function public.om_pay_view(p_order uuid, p_token uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select case
           when o.id is null or o.pay_token is distinct from p_token then jsonb_build_object('valid', false)
           else jsonb_build_object(
                  'valid', true,
                  'code', o.code,
                  'price', o.price,
                  'status', o.status,
                  'support', coalesce((select value #>> '{}' from public.settings where key = 'support_whatsapp'), ''))
         end
    from (select * from public.orders where id = p_order) o;
$$;


-- رفع الإيصال من لينك الدفع
create or replace function public.om_attach_receipt_pay(p_order uuid, p_path text, p_pay_token uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'الطلب مش موجود' using errcode = 'P0002'; end if;
  if o.pay_token is distinct from p_pay_token then
    raise exception 'اللينك ده مش مظبوط' using errcode = '42501';
  end if;
  if o.status not in ('live','due','receipt_review') then
    raise exception 'الطلب مش مستني دفع' using errcode = 'P0001';
  end if;
  return public.om_attach_receipt(p_order, p_path, o.guest_token);
end $$;

grant execute on function public.om_pay_view(uuid, uuid) to anon, authenticated;
grant execute on function public.om_attach_receipt_pay(uuid, text, uuid) to anon, authenticated;

-- صاحب الطلب (اللي معاه guest_token) يقدر ياخد توكن الدفع بتاعه
create or replace function public.om_pay_token(p_order uuid, p_guest_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if o.id is null or p_guest_token is null or o.guest_token is distinct from p_guest_token then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'pay_token', o.pay_token, 'status', o.status);
end $$;

grant execute on function public.om_pay_token(uuid, uuid) to anon, authenticated;
