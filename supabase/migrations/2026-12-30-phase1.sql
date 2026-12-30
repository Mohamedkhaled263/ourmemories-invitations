-- =====================================================================
-- OUR MEMORIES — تحديث ٣٠ ديسمبر (المرحلة الأولى)
-- بيتشغّل مرة واحدة في SQL Editor بعد schema.sql. آمن لو اتشغّل تاني.
-- =====================================================================

-- 1) المناسبات الناقصة: الحنة، وعقد القران (القوالب في kit/data/occasions.json فيها الاتنين)
insert into public.occasions (id, name_ar, price, active, sort) values
  ('henna', 'حنة',       150, true, 8),
  ('aqd',   'عقد قران',  200, true, 9)
on conflict (id) do nothing;

-- 2) ربط طلب قديم بحسابها: لازم تكون داخلة + الرقم بتاع حسابها + كود الطلب.
--    الكود هو السر: من غيره مفيش حد يقدر ياخد طلب حد تاني بمجرد إنه عارف رقمه.
create or replace function public.om_claim_order(p_code text, p_phone text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := auth.uid();
  my_phone text;
  v_phone text;
  o public.orders;
begin
  if me is null then
    raise exception 'لازم تدخلي الأول' using errcode = '42501';
  end if;

  v_phone := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  select phone into my_phone from public.profiles where id = me;
  if my_phone is null or my_phone <> v_phone then
    raise exception 'الرقم ده مش رقم حسابك' using errcode = '42501';
  end if;

  select * into o from public.orders
   where upper(code) = upper(trim(coalesce(p_code, '')))
     and guest_phone = v_phone
   for update;

  if o.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if o.customer_id is not null and o.customer_id <> me then
    return jsonb_build_object('ok', false, 'reason', 'taken');
  end if;
  if o.customer_id = me then
    return jsonb_build_object('ok', true, 'id', o.id, 'code', o.code, 'already', true);
  end if;

  update public.orders set customer_id = me, updated_at = now() where id = o.id;
  insert into public.order_events (order_id, status, note, actor, actor_label)
  values (o.id, o.status, 'الطلب اتربط بحساب العميلة', me, coalesce(nullif(o.guest_name, ''), 'العميلة'));

  return jsonb_build_object('ok', true, 'id', o.id, 'code', o.code);
end $$;

-- Postgres بيدي EXECUTE لـ PUBLIC على أي دالة جديدة، و anon واخد منها.
-- فالسطر ده هو اللي بيقفلها فعلاً؛ revoke from anon لوحده مش كفاية.
revoke all on function public.om_claim_order(text, text) from public;
grant execute on function public.om_claim_order(text, text) to authenticated;
