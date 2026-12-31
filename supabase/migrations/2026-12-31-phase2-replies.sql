-- =====================================================================
-- OUR MEMORIES — المرحلة الثانية: الردود، والقفل بعد ٥ ردود (٣١ ديسمبر)
-- بيتشغّل مرة واحدة في SQL Editor بعد schema.sql والمرحلة الأولى.
-- آمن لو اتشغّل أكتر من مرة.
--
-- اللي بيعمله:
--   1. إعدادات جديدة: gate_mode (invitation | rsvp | none) و free_replies
--   2. أعمدة الردود على الطلبات: replies_count و free_replies
--   3. حالات جديدة: live · due · receipt_review · paid · delivered · cancelled
--   4. جدول public.rsvps + الصلاحيات + دالة om_rsvp_open
--   5. om_invite_state: السؤال اللي صفحة الدعوة بتسأله (ظاهرة / متوقفة)
--   6. تريجر العدّ: أول ما الردود توصل الحد، الطلب يبقى due والدعوة تقف
-- =====================================================================


-- 1) الإعدادات -----------------------------------------------------------------
insert into public.settings (key, value, is_public) values
  ('gate_mode',    '"invitation"'::jsonb, true),
  ('free_replies', '5'::jsonb, true)
on conflict (key) do nothing;


-- 2) أعمدة الردود على الطلب ------------------------------------------------------
alter table public.orders add column if not exists replies_count int not null default 0;
alter table public.orders add column if not exists free_replies int not null default 5;


-- 3) الحالات الجديدة ------------------------------------------------------------
alter table public.orders drop constraint if exists orders_status_check;
update public.orders set status = case status
    when 'pending_payment' then 'live'
    when 'paid_processing' then 'paid'
    when 'ready'           then 'paid'
    when 'rejected'        then 'due'
    else status end
 where status in ('pending_payment','paid_processing','ready','rejected');
alter table public.orders add constraint orders_status_check
  check (status in ('live','due','receipt_review','paid','delivered','cancelled'));


-- 4) الانتقالات المسموحة ---------------------------------------------------------
create or replace function public.om_transition_ok(p_from text, p_to text)
returns boolean language sql immutable as $$
  select case
    when p_from = p_to then true
    when p_from = 'live'           and p_to in ('due','receipt_review','paid','cancelled') then true
    when p_from = 'due'            and p_to in ('receipt_review','paid','cancelled') then true
    when p_from = 'receipt_review' and p_to in ('paid','due','cancelled') then true
    when p_from = 'paid'           and p_to in ('delivered','receipt_review','cancelled') then true
    when p_from = 'delivered'      and p_to in ('paid') then true   -- تصحيح نادر، للمطوّر
    else false
  end;
$$;


-- 5) الدوال اللي كانت بتتكلم على الحالات القديمة ----------------------------------
create or replace function public.om_apply_status(
  p_order uuid, p_status text, p_note text default null,
  p_actor uuid default null, p_actor_label text default null
) returns public.orders
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'الطلب مش موجود' using errcode = 'P0002'; end if;
  if not public.om_transition_ok(o.status, p_status) then
    raise exception 'الانتقال من % لـ % مش مسموح', o.status, p_status using errcode = 'P0001';
  end if;
  if o.status <> p_status then
    update public.orders set
      status = p_status,
      updated_at = now(),
      paid_at   = case when p_status = 'paid' and paid_at is null then now() else paid_at end,
      ready_at  = case when p_status = 'ready' and ready_at is null then now() else ready_at end,
      delivered_at = case when p_status = 'delivered' and delivered_at is null then now() else delivered_at end
    where id = p_order returning * into o;

    insert into public.order_events (order_id, status, note, actor, actor_label)
    values (p_order, p_status, p_note, p_actor, coalesce(p_actor_label, 'النظام'));

    insert into public.audit_log (actor, actor_label, action, target, details)
    values (p_actor, coalesce(p_actor_label,'النظام'), 'status_change', o.code,
            jsonb_build_object('from', (select status from public.order_events where order_id = p_order
                                        and status <> p_status order by created_at desc limit 1),
                               'to', p_status, 'note', p_note));
  elsif p_note is not null then
    insert into public.order_events (order_id, status, note, actor, actor_label)
    values (p_order, p_status, p_note, p_actor, coalesce(p_actor_label, 'النظام'));
  end if;
  return o;
end $$;

create or replace function public.om_set_status(p_order uuid, p_status text, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.profiles;
begin
  if not public.om_is_staff() then raise exception 'مش مسموح' using errcode = '42501'; end if;
  select * into me from public.profiles where id = auth.uid();
  if p_status = 'delivered' then
    -- التسليم لازم يكون بعد الدفع والتجهيز
    if (select status from public.orders where id = p_order) not in ('paid') then
      raise exception 'مينفعش تسلّم طلب لسه مجهّزش' using errcode = 'P0001';
    end if;
  end if;
  return public.om_apply_status(p_order, p_status, p_note, me.id, coalesce(nullif(me.name,''), me.phone));
end $$;

create or replace function public.om_create_order(payload jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := auth.uid();
  v_phone text; v_name text;
  v_occ text; v_price numeric; v_disc numeric := 0; v_code text := null;
  v_q jsonb; v_idem text; v_data jsonb; v_link text; v_template text;
  o public.orders; v_code_new text;
begin
  v_occ := nullif(payload->>'occasion','');
  if v_occ is null then raise exception 'المناسبة مطلوبة' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.occasions where id = v_occ and active) then
    raise exception 'المناسبة دي مش متاحة' using errcode = 'P0001';
  end if;

  v_phone := regexp_replace(coalesce(payload->>'phone',''), '[^0-9]', '', 'g');
  if not public.om_phone_ok(v_phone) then
    raise exception 'رقم الموبايل مش مظبوط — لازم ١١ رقم يبدأوا بـ 01' using errcode = 'P0001';
  end if;
  v_name := nullif(trim(coalesce(payload->>'name','')), '');
  if v_name is null then raise exception 'الاسم مطلوب' using errcode = 'P0001'; end if;

  v_data := coalesce(payload->'invitation_data', '{}'::jsonb);
  if octet_length(v_data::text) > 300000 then
    raise exception 'بيانات الدعوة كبيرة أوي' using errcode = 'P0001';
  end if;
  v_link := nullif(payload->>'invitation_link','');
  v_template := nullif(payload->>'template','');
  v_idem := nullif(payload->>'idem','');

  -- ضغط مرتين على الزرار: نرجّع نفس الطلب
  if v_idem is not null then
    select * into o from public.orders where idem_key = v_idem;
    if o.id is not null then
      return jsonb_build_object('id', o.id, 'code', o.code, 'token', o.guest_token,
                                'status', o.status, 'price', o.price, 'duplicate', true);
    end if;
  end if;

  v_q := public.om_quote(v_occ, payload->>'discount_code');
  v_price := (v_q->>'price')::numeric;
  v_disc  := (v_q->>'discount')::numeric;
  v_code  := v_q->>'code';

  loop
    v_code_new := public.om_code();
    exit when not exists (select 1 from public.orders where code = v_code_new);
  end loop;

  insert into public.orders (code, customer_id, guest_name, guest_phone, occasion, template,
                             invitation_data, invitation_link, price, discount_code, discount_value,
                             status, idem_key, customer_note)
  values (v_code_new, me, v_name, v_phone, v_occ, v_template, v_data, v_link,
          greatest(v_price - v_disc, 0), v_code, v_disc, 'live', v_idem,
          nullif(trim(coalesce(payload->>'note','')), ''))
  returning * into o;

  if v_code is not null then
    update public.discount_codes set used_count = used_count + 1 where code = v_code;
  end if;

  insert into public.order_events (order_id, status, note, actor, actor_label)
  values (o.id, 'live', 'الطلب اتسجل', me, v_name);

  return jsonb_build_object('id', o.id, 'code', o.code, 'token', o.guest_token,
                            'status', o.status, 'price', o.price, 'discount', v_disc,
                            'reason', v_q->>'reason', 'duplicate', false);
end $$;

create or replace function public.om_new_version(
  p_parent uuid, p_token uuid default null, p_data jsonb default null,
  p_link text default null, p_template text default null
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.orders; n public.orders; me uuid := auth.uid();
  v_code text; v_paid boolean; v_data jsonb; v_link text;
begin
  select * into o from public.orders where id = p_parent;
  if o.id is null then raise exception 'الطلب الأصلي مش موجود' using errcode = 'P0002'; end if;
  if not (o.customer_id = me
          or public.om_is_staff()
          or (o.customer_id is null and p_token is not null and p_token = o.guest_token)) then
    raise exception 'مش مسموح' using errcode = '42501';
  end if;
  if o.status = 'cancelled' then raise exception 'الطلب ملغي' using errcode = 'P0001'; end if;

  v_data := coalesce(p_data, o.invitation_data);
  if octet_length(v_data::text) > 300000 then
    raise exception 'بيانات الدعوة كبيرة أوي' using errcode = 'P0001';
  end if;
  v_link := coalesce(p_link, o.invitation_link);
  v_paid := o.status in ('paid','delivered');

  loop
    v_code := public.om_code();
    exit when not exists (select 1 from public.orders where code = v_code);
  end loop;

  insert into public.orders (code, customer_id, guest_name, guest_phone, occasion, template,
                             invitation_data, invitation_link, price, status, version, parent_order_id, paid_at)
  values (v_code, o.customer_id, o.guest_name, o.guest_phone, o.occasion,
          coalesce(p_template, o.template), v_data, v_link,
          case when v_paid then 0 else o.price end,
          case when v_paid then 'paid' else 'live' end,
          o.version + 1, o.id, case when v_paid then now() else null end)
  returning * into n;

  insert into public.order_events (order_id, status, note, actor, actor_label)
  values (n.id, n.status, 'نسخة جديدة من الطلب #' || o.code, me, coalesce(nullif(o.guest_name,''),'العميلة'));

  return jsonb_build_object('id', n.id, 'code', n.code, 'token', n.guest_token,
                            'paid', v_paid, 'status', n.status, 'price', n.price);
end $$;

create or replace function public.om_clone_order(p_order uuid, p_token uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders; me uuid := auth.uid(); n public.orders; v_code text; v_paid boolean;
begin
  select * into o from public.orders where id = p_order;
  if o.id is null then raise exception 'الطلب مش موجود' using errcode = 'P0002'; end if;
  if not (o.customer_id = me
          or public.om_is_staff()
          or (o.customer_id is null and p_token is not null and p_token = o.guest_token)) then
    raise exception 'مش مسموح' using errcode = '42501';
  end if;
  v_paid := o.status in ('paid','delivered');
  loop
    v_code := public.om_code();
    exit when not exists (select 1 from public.orders where code = v_code);
  end loop;
  insert into public.orders (code, customer_id, guest_name, guest_phone, occasion, template,
                             invitation_data, invitation_link, price, status, version, parent_order_id,
                             paid_at)
  values (v_code, o.customer_id, o.guest_name, o.guest_phone, o.occasion, o.template,
          o.invitation_data, o.invitation_link, case when v_paid then 0 else o.price end,
          case when v_paid then 'paid' else 'live' end,
          o.version + 1, o.id, case when v_paid then now() else null end)
  returning * into n;
  insert into public.order_events (order_id, status, note, actor, actor_label)
  values (n.id, n.status, 'نسخة جديدة من الطلب #' || o.code, me, coalesce(nullif(o.guest_name,''),'العميلة'));
  return jsonb_build_object('id', n.id, 'code', n.code, 'token', n.guest_token, 'paid', v_paid);
end $$;

create or replace function public.om_stats()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not public.om_is_staff() then raise exception 'مش مسموح' using errcode = '42501'; end if;
  select jsonb_build_object(
    'today_orders',   (select count(*) from public.orders where created_at::date = current_date),
    'today_revenue',  (select coalesce(sum(price),0) from public.orders
                        where paid_at::date = current_date and status in ('paid','delivered')),
    'month_revenue',  (select coalesce(sum(price),0) from public.orders
                        where date_trunc('month', paid_at) = date_trunc('month', current_date)
                          and status in ('paid','delivered')),
    'month_orders',   (select count(*) from public.orders where date_trunc('month', created_at) = date_trunc('month', current_date)),
    'by_status',      (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                        from (select status, count(*) n from public.orders group by status) s),
    'top_occasions',  (select coalesce(jsonb_agg(jsonb_build_object('occasion', occasion, 'n', n) order by n desc), '[]'::jsonb)
                        from (select occasion, count(*) n from public.orders group by occasion order by n desc limit 5) s),
    'editors',        (select count(distinct visitor) from public.edit_sessions),
    'editors_7d',     (select count(distinct visitor) from public.edit_sessions where created_at > now() - interval '7 days'),
    'orders_7d',      (select count(*) from public.orders where created_at > now() - interval '7 days'),
    'due_count',      (select count(*) from public.orders where status = 'due'),
    'due_amount',     (select coalesce(sum(price),0) from public.orders where status = 'due'),
    'paid_total',     (select count(*) from public.orders where status in ('paid','delivered')),
    'awaiting',       (select count(*) from public.orders where status = 'receipt_review'),
    'stale_unpaid',   (select count(*) from public.orders where status = 'live' and created_at < now() - interval '24 hours'),
    'rating_avg',     (select round(avg(rating)::numeric, 1) from public.orders where rating is not null),
    'ratings',        (select count(*) from public.orders where rating is not null)
  ) into r;
  return r;
end $$;

-- 6) الردود -------------------------------------------------------------------
create table if not exists public.rsvps (
  id         bigserial primary key,
  order_id   uuid not null references public.orders(id) on delete cascade,
  guest_name text not null,
  attending  boolean not null default true,
  guests     int not null default 1 check (guests between 0 and 20),
  phone      text,
  message    text,
  created_at timestamptz not null default now()
);
create index if not exists rsvps_order_idx on public.rsvps (order_id, created_at desc);
alter table public.rsvps enable row level security;

-- هل الطلب لسه بياخد ردود؟
create or replace function public.om_rsvp_open(p_order uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order
       and o.status in ('live','due','receipt_review','paid','delivered')
       and (
         coalesce((select value from public.settings where key = 'gate_mode'), '"invitation"'::jsonb) = '"none"'::jsonb
         or o.status in ('paid','delivered')
         or o.replies_count < o.free_replies
       )
  );
$$;


-- السؤال اللي صفحة الدعوة بتسأله: أعرض الدعوة، ولا أعرض شاشة "متوقفة"؟
create or replace function public.om_invite_state(p_order uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'state', case
               when o.status = 'cancelled' then 'closed'
               when o.status in ('paid','delivered') then 'live'
               when coalesce((select value from public.settings where key = 'gate_mode'), '"invitation"'::jsonb) = '"invitation"'::jsonb
                    and o.replies_count >= o.free_replies then 'paused'
               else 'live' end,
    'replies', o.replies_count,
    'free',    o.free_replies,
    'status',  o.status,
    'amount',  o.price,
    'support', coalesce((select value #>> '{}' from public.settings where key = 'support_whatsapp'), '')
  )
  from public.orders o
 where o.id = p_order;
$$;


-- العدّ: كل رد بيزوّد الرقم، وأول ما يوصل الحد والطلب لسه live بيقفل
create or replace function public.om_rsvp_count()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  update public.orders set replies_count = replies_count + 1, updated_at = now()
   where id = new.order_id
   returning * into o;
  if o.id is null then return new; end if;

  if o.status = 'live' and o.replies_count >= o.free_replies then
    perform public.om_apply_status(
      o.id, 'due',
      'وصل الحد المجاني (' || o.free_replies || ' ردود) — الدعوة اتقفلت لحد الدفع');
  end if;
  return new;
end $$;

drop trigger if exists om_on_rsvp on public.rsvps;
create trigger om_on_rsvp after insert on public.rsvps
  for each row execute function public.om_rsvp_count();


-- 7) الصلاحيات ---------------------------------------------------------------
grant execute on function public.om_rsvp_open(uuid)   to anon, authenticated;
grant execute on function public.om_invite_state(uuid) to anon, authenticated;


-- الصلاحيات على الجدول (بعد الدوال، لأن السياسة بتتحقق منها)
drop policy if exists rsvps_public_insert on public.rsvps;
create policy rsvps_public_insert on public.rsvps for insert to anon, authenticated
  with check (public.om_rsvp_open(order_id));

drop policy if exists rsvps_staff_read on public.rsvps;
create policy rsvps_staff_read on public.rsvps for select to authenticated
  using (public.om_is_staff());

drop policy if exists rsvps_own_read on public.rsvps;
create policy rsvps_own_read on public.rsvps for select to authenticated
  using (order_id in (select id from public.orders where customer_id = auth.uid()));
