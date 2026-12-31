-- =====================================================================
-- OUR MEMORIES — نظام الطلبات والإدارة
-- Supabase (Postgres). الصق الملف كله مرة واحدة في SQL Editor.
-- آمن لو شغّلته أكتر من مرة: بيستخدم if not exists / or replace.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. الجداول
-- ---------------------------------------------------------------------

-- ملفات الناس: كل حساب ليه صف هنا. الدور: customer / admin / developer
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  name        text not null default '',
  phone       text not null,
  role        text not null default 'customer' check (role in ('customer','admin','developer')),
  blocked     boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index if not exists profiles_phone_key on public.profiles (phone);

-- المناسبات: السعر والتفعيل من غير كود
create table if not exists public.occasions (
  id        text primary key,
  name_ar   text not null,
  price     numeric(10,2) not null default 199 check (price >= 0),
  active    boolean not null default true,
  sort      int not null default 0
);

-- القوالب (01-burgundy-gold … 10-kraft-wax)
create table if not exists public.templates (
  id       text primary key,
  name_ar  text not null,
  path     text not null,
  active   boolean not null default true,
  sort     int not null default 0
);

-- مقاطع الموسيقى المتاحة
create table if not exists public.music_tracks (
  id      text primary key,
  name_ar text not null,
  file    text,
  active  boolean not null default true,
  sort    int not null default 0
);

-- لوحات الألوان الجاهزة
create table if not exists public.palettes (
  id       text primary key,
  name_ar  text not null,
  colors   jsonb not null default '{}'::jsonb,
  active   boolean not null default true,
  sort     int not null default 0
);

-- الطلبات
create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique,
  customer_id    uuid references public.profiles(id) on delete set null,
  guest_name     text,
  guest_phone    text,
  guest_token    uuid not null default gen_random_uuid(),
  occasion       text not null references public.occasions(id),
  template       text,
  invitation_data jsonb not null default '{}'::jsonb,
  invitation_link text,
  price          numeric(10,2) not null default 0 check (price >= 0),
  discount_code  text,
  discount_value numeric(10,2) not null default 0,
  status         text not null default 'pending_payment'
                 check (status in ('pending_payment','receipt_review','paid_processing','ready','delivered','rejected','cancelled')),
  receipt_path   text,
  admin_note     text,
  customer_note  text,
  delivered_link text,
  version        int not null default 1,
  parent_order_id uuid references public.orders(id) on delete set null,
  idem_key       text unique,
  rating         int check (rating between 1 and 5),
  feedback       text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  paid_at        timestamptz,
  ready_at       timestamptz,
  delivered_at   timestamptz
);
create index if not exists orders_status_idx   on public.orders (status, created_at desc);
create index if not exists orders_created_idx  on public.orders (created_at desc);
create index if not exists orders_customer_idx on public.orders (customer_id, created_at desc);
create index if not exists orders_phone_idx    on public.orders (guest_phone);

-- خط زمني لكل طلب
create table if not exists public.order_events (
  id         bigserial primary key,
  order_id   uuid not null references public.orders(id) on delete cascade,
  status     text not null,
  note       text,
  actor      uuid,
  actor_label text,
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on public.order_events (order_id, created_at);

-- أكواد الخصم
create table if not exists public.discount_codes (
  code       text primary key,
  type       text not null check (type in ('percent','fixed')),
  value      numeric(10,2) not null check (value > 0),
  expires_at timestamptz,
  usage_limit int,
  used_count int not null default 0,
  active     boolean not null default true,
  note       text,
  created_at timestamptz not null default now()
);

-- الإعدادات: أرقام الدفع، رقم الدعم، اسم الموقع، بانر، مفاتيح التشغيل
create table if not exists public.settings (
  key        text primary key,
  value      jsonb not null default 'null'::jsonb,
  is_public  boolean not null default false,
  updated_at timestamptz not null default now()
);

-- سجل التغييرات
create table if not exists public.audit_log (
  id          bigserial primary key,
  actor       uuid,
  actor_label text,
  action      text not null,
  target      text,
  details     jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists audit_log_created_idx on public.audit_log (created_at desc);

-- أخطاء المتصفح
create table if not exists public.client_errors (
  id         bigserial primary key,
  page       text,
  message    text,
  stack      text,
  device     text,
  created_at timestamptz not null default now()
);
create index if not exists client_errors_created_idx on public.client_errors (created_at desc);

-- جلسات المحرر (لحساب التحويل: بدأت تعدّل → طلبت → دفعت)
create table if not exists public.edit_sessions (
  id         bigserial primary key,
  visitor    text,
  occasion   text,
  created_at timestamptz not null default now()
);
create index if not exists edit_sessions_created_idx on public.edit_sessions (created_at desc);

-- ---------------------------------------------------------------------
-- 2. دوال مساعدة
-- ---------------------------------------------------------------------

-- هل المستخدم الحالي من الفريق؟
create or replace function public.om_is_staff()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('admin','developer') and p.blocked = false
  );
$$;

create or replace function public.om_is_dev()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'developer' and p.blocked = false
  );
$$;

-- رقم موبايل مصري: 01 + (0/1/2/5) + 8 أرقام
create or replace function public.om_phone_ok(p text)
returns boolean language sql immutable as $$
  select p ~ '^01[0125][0-9]{8}$';
$$;

-- كود طلب قصير مقروء (6 حروف/أرقام من غير المتشابه)
create or replace function public.om_code()
returns text language plpgsql volatile as $$
declare
  alphabet text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  out text := '';
  i int;
begin
  for i in 1..6 loop
    out := out || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return out;
end $$;

-- سعر المناسبة
create or replace function public.om_price(p_occasion text)
returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select price from public.occasions where id = p_occasion and active), 0);
$$;

-- قراءة إعداد عام/خاص
create or replace function public.om_setting(p_key text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select value from public.settings where key = p_key;
$$;

-- ---------------------------------------------------------------------
-- 3. قواعد الانتقال بين الحالات (مفيش قفز من غير دفع للتسليم)
-- ---------------------------------------------------------------------
create or replace function public.om_transition_ok(p_from text, p_to text)
returns boolean language sql immutable as $$
  select case
    when p_from = p_to then true
    when p_from = 'pending_payment' and p_to in ('receipt_review','paid_processing','cancelled') then true
    when p_from = 'receipt_review'  and p_to in ('paid_processing','rejected','cancelled','pending_payment') then true
    when p_from = 'rejected'        and p_to in ('receipt_review','pending_payment','cancelled') then true
    when p_from = 'paid_processing' and p_to in ('ready','cancelled') then true
    when p_from = 'ready'           and p_to in ('delivered','paid_processing') then true
    when p_from = 'delivered'       and p_to in ('ready') then true   -- تصحيح نادر، للمطوّر
    else false
  end;
$$;

-- تطبيق حالة + تسجيل الحدث + السجل. يُستخدم من الدوال فقط.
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
      paid_at   = case when p_status = 'paid_processing' and paid_at is null then now() else paid_at end,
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

-- تغيير الحالة من الفريق (اللوحة)
create or replace function public.om_set_status(p_order uuid, p_status text, p_note text default null)
returns public.orders language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.profiles;
begin
  if not public.om_is_staff() then raise exception 'مش مسموح' using errcode = '42501'; end if;
  select * into me from public.profiles where id = auth.uid();
  if p_status = 'delivered' then
    -- التسليم لازم يكون بعد الدفع والتجهيز
    if (select status from public.orders where id = p_order) not in ('ready') then
      raise exception 'مينفعش تسلّم طلب لسه مجهّزش' using errcode = 'P0001';
    end if;
  end if;
  return public.om_apply_status(p_order, p_status, p_note, me.id, coalesce(nullif(me.name,''), me.phone));
end $$;

-- ---------------------------------------------------------------------
-- 4. دورة العميل: إنشاء طلب، إيصال، متابعة
-- ---------------------------------------------------------------------

-- عرض سعر + كود خصم قبل الطلب
create or replace function public.om_quote(p_occasion text, p_code text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  base numeric; d public.discount_codes; disc numeric := 0; why text := null;
begin
  base := public.om_price(p_occasion);
  if base is null or base = 0 then
    raise exception 'المناسبة دي مش متاحة' using errcode = 'P0001';
  end if;
  if p_code is not null and length(trim(p_code)) > 0 then
    select * into d from public.discount_codes where code = upper(trim(p_code));
    if d.code is null then why := 'الكود مش موجود';
    elsif not d.active then why := 'الكود متوقف';
    elsif d.expires_at is not null and d.expires_at < now() then why := 'الكود انتهت مدته';
    elsif d.usage_limit is not null and d.used_count >= d.usage_limit then why := 'الكود خلص عدد مراته';
    else
      disc := case when d.type = 'percent' then round(base * d.value / 100.0, 2)
                   else least(d.value, base) end;
    end if;
  end if;
  return jsonb_build_object(
    'price', base, 'discount', disc, 'total', greatest(base - disc, 0),
    'code', case when why is null and disc > 0 then upper(trim(p_code)) else null end,
    'reason', why
  );
end $$;

-- إنشاء الطلب. بتحميها من الضغط مرتين بـ idem_key، وبتحسب السعر من السيرفر.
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
          greatest(v_price - v_disc, 0), v_code, v_disc, 'pending_payment', v_idem,
          nullif(trim(coalesce(payload->>'note','')), ''))
  returning * into o;

  if v_code is not null then
    update public.discount_codes set used_count = used_count + 1 where code = v_code;
  end if;

  insert into public.order_events (order_id, status, note, actor, actor_label)
  values (o.id, 'pending_payment', 'الطلب اتسجل', me, v_name);

  return jsonb_build_object('id', o.id, 'code', o.code, 'token', o.guest_token,
                            'status', o.status, 'price', o.price, 'discount', v_disc,
                            'reason', v_q->>'reason', 'duplicate', false);
end $$;

-- هل الطلب ده لسه مفتوح لرفع إيصال؟ (بتستخدمها سياسة التخزين)
create or replace function public.om_order_open(p_order text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.orders o
    where o.id::text = p_order
      and o.status in ('pending_payment','receipt_review','rejected')
  );
$$;

-- بعد رفع صورة الإيصال: نسجّل المسار وننقل الحالة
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

  if o.status not in ('pending_payment','receipt_review','rejected') then
    raise exception 'الطلب مش في مرحلة الدفع' using errcode = 'P0001';
  end if;

  update public.orders set receipt_path = p_path, updated_at = now() where id = p_order returning * into o;
  v_name := coalesce(nullif(o.guest_name,''), 'العميلة');
  perform public.om_apply_status(p_order, 'receipt_review', 'العميلة رفعت الإيصال', me, v_name);
  return jsonb_build_object('ok', true, 'status', 'receipt_review');
end $$;

-- متابعة طلب من غير حساب: كود الطلب + رقم الموبايل
create or replace function public.om_track(p_code text, p_phone text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  o public.orders; v_phone text; ev jsonb;
begin
  v_phone := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
  select * into o from public.orders
   where upper(code) = upper(trim(coalesce(p_code,'')))
     and (guest_phone = v_phone
          or customer_id in (select id from public.profiles where phone = v_phone))
   limit 1;
  if o.id is null then
    return jsonb_build_object('found', false);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('status', e.status, 'note', e.note, 'at', e.created_at)
                            order by e.created_at), '[]'::jsonb) into ev
    from public.order_events e where e.order_id = o.id;
  return jsonb_build_object('found', true, 'order', to_jsonb(o) - 'guest_token' - 'idem_key', 'events', ev);
end $$;

-- العميلة تلغي طلبها قبل ما تدفع
create or replace function public.om_cancel_order(p_order uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders; me uuid := auth.uid();
begin
  select * into o from public.orders where id = p_order;
  if o.id is null then raise exception 'الطلب مش موجود' using errcode = 'P0002'; end if;
  if not (o.customer_id = me or public.om_is_staff()) then raise exception 'مش مسموح' using errcode = '42501'; end if;
  if o.status not in ('pending_payment','receipt_review') then
    raise exception 'مينفعش تلغي طلب بدأ يتجهز — كلمي الدعم' using errcode = 'P0001';
  end if;
  perform public.om_apply_status(p_order, 'cancelled', 'إلغاء من العميلة', me, coalesce(nullif(o.guest_name,''),'العميلة'));
  return jsonb_build_object('ok', true);
end $$;

-- نسخة جديدة بتعديلاتها (زر «عدّلي الدعوة»): لو الأصل مدفوع، النسخة مجانية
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
  v_paid := o.status in ('paid_processing','ready','delivered');

  loop
    v_code := public.om_code();
    exit when not exists (select 1 from public.orders where code = v_code);
  end loop;

  insert into public.orders (code, customer_id, guest_name, guest_phone, occasion, template,
                             invitation_data, invitation_link, price, status, version, parent_order_id, paid_at)
  values (v_code, o.customer_id, o.guest_name, o.guest_phone, o.occasion,
          coalesce(p_template, o.template), v_data, v_link,
          case when v_paid then 0 else o.price end,
          case when v_paid then 'paid_processing' else 'pending_payment' end,
          o.version + 1, o.id, case when v_paid then now() else null end)
  returning * into n;

  insert into public.order_events (order_id, status, note, actor, actor_label)
  values (n.id, n.status, 'نسخة جديدة من الطلب #' || o.code, me, coalesce(nullif(o.guest_name,''),'العميلة'));

  return jsonb_build_object('id', n.id, 'code', n.code, 'token', n.guest_token,
                            'paid', v_paid, 'status', n.status, 'price', n.price);
end $$;

-- تعديل تاني = نسخة جديدة، والقديمة بتفضل زي ما هي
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
  v_paid := o.status in ('paid_processing','ready','delivered');
  loop
    v_code := public.om_code();
    exit when not exists (select 1 from public.orders where code = v_code);
  end loop;
  insert into public.orders (code, customer_id, guest_name, guest_phone, occasion, template,
                             invitation_data, invitation_link, price, status, version, parent_order_id,
                             paid_at)
  values (v_code, o.customer_id, o.guest_name, o.guest_phone, o.occasion, o.template,
          o.invitation_data, o.invitation_link, case when v_paid then 0 else o.price end,
          case when v_paid then 'paid_processing' else 'pending_payment' end,
          o.version + 1, o.id, case when v_paid then now() else null end)
  returning * into n;
  insert into public.order_events (order_id, status, note, actor, actor_label)
  values (n.id, n.status, 'نسخة جديدة من الطلب #' || o.code, me, coalesce(nullif(o.guest_name,''),'العميلة'));
  return jsonb_build_object('id', n.id, 'code', n.code, 'token', n.guest_token, 'paid', v_paid);
end $$;

-- تقييم بعد التسليم
create or replace function public.om_rate(p_order uuid, p_rating int, p_feedback text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if o.id is null then raise exception 'الطلب مش موجود' using errcode = 'P0002'; end if;
  if o.status <> 'delivered' then raise exception 'التقييم بعد التسليم بس' using errcode = 'P0001'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'التقييم من ١ لـ ٥' using errcode = 'P0001'; end if;
  update public.orders set rating = p_rating, feedback = nullif(trim(coalesce(p_feedback,'')),''), updated_at = now()
   where id = p_order;
  insert into public.audit_log (actor, actor_label, action, target, details)
  values (auth.uid(), coalesce(o.guest_name,'العميلة'), 'rating', o.code,
          jsonb_build_object('rating', p_rating));
  return jsonb_build_object('ok', true);
end $$;

-- تتبّع جلسة تعديل (لحساب التحويل)
create or replace function public.om_track_edit(p_visitor text, p_occasion text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_visitor is null or length(p_visitor) < 6 then return; end if;
  if exists (select 1 from public.edit_sessions
             where visitor = p_visitor and created_at::date = current_date) then return; end if;
  insert into public.edit_sessions (visitor, occasion) values (left(p_visitor, 64), left(p_occasion, 32));
end $$;

-- تسجيل خطأ من المتصفح
create or replace function public.om_log_error(p_page text, p_message text, p_stack text default null, p_device text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.client_errors (page, message, stack, device)
  values (left(coalesce(p_page,''), 200), left(coalesce(p_message,''), 1000),
          left(coalesce(p_stack,''), 4000), left(coalesce(p_device,''), 300));
end $$;

-- ---------------------------------------------------------------------
-- 5. حماية الملفات (العميلة متغيّرش دورها بنفسها)
-- ---------------------------------------------------------------------
create or replace function public.om_profiles_guard()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if current_setting('om.bypass', true) = '1' then return new; end if;
  if (new.role is distinct from old.role or new.blocked is distinct from old.blocked
      or new.phone is distinct from old.phone) and not public.om_is_staff() then
    raise exception 'مش مسموح تغيّر الدور أو الحظر' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists om_profiles_guard_trg on public.profiles;
create trigger om_profiles_guard_trg before update on public.profiles
  for each row execute function public.om_profiles_guard();

-- تحديث updated_at للطلبات
create or replace function public.om_touch()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists om_orders_touch on public.orders;
create trigger om_orders_touch before update on public.orders
  for each row execute function public.om_touch();

-- حساب جديد = ملف تلقائي (الاسم والموبايل من بيانات التسجيل)
create or replace function public.om_new_user()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_phone text; v_name text;
begin
  v_phone := regexp_replace(coalesce(new.raw_user_meta_data->>'phone', split_part(new.email,'@',1)), '[^0-9]', '', 'g');
  v_name  := coalesce(new.raw_user_meta_data->>'name', '');
  perform set_config('om.bypass','1',true);
  insert into public.profiles (id, name, phone, role)
  values (new.id, v_name, v_phone, 'customer')
  on conflict (id) do update set name = excluded.name, phone = excluded.phone;
  return new;
end $$;
drop trigger if exists om_on_auth_user on auth.users;
create trigger om_on_auth_user after insert on auth.users
  for each row execute function public.om_new_user();

-- ---------------------------------------------------------------------
-- 6. صلاحيات القراءة/الكتابة (RLS)
-- ---------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.orders         enable row level security;
alter table public.order_events   enable row level security;
alter table public.discount_codes enable row level security;
alter table public.settings       enable row level security;
alter table public.audit_log      enable row level security;
alter table public.client_errors  enable row level security;
alter table public.edit_sessions  enable row level security;
alter table public.occasions      enable row level security;
alter table public.templates      enable row level security;
alter table public.music_tracks   enable row level security;
alter table public.palettes       enable row level security;

-- profiles
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select
  using (id = auth.uid() or public.om_is_staff());
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists profiles_staff_write on public.profiles;
create policy profiles_staff_write on public.profiles for all
  using (public.om_is_staff()) with check (public.om_is_staff());

-- orders: العميلة بتشوف بتاعها بس، الفريق بيشوف الكل
drop policy if exists orders_own_read on public.orders;
create policy orders_own_read on public.orders for select
  using (customer_id = auth.uid() or public.om_is_staff());
drop policy if exists orders_staff_insert on public.orders;
create policy orders_staff_insert on public.orders for insert
  with check (public.om_is_staff());
drop policy if exists orders_staff_write on public.orders;
create policy orders_staff_write on public.orders for update
  using (public.om_is_staff()) with check (public.om_is_staff());
drop policy if exists orders_staff_delete on public.orders;
create policy orders_staff_delete on public.orders for delete
  using (public.om_is_staff());
-- مفيش insert مباشر: الطلب بيتعمل من om_create_order بس

-- order_events
drop policy if exists order_events_read on public.order_events;
create policy order_events_read on public.order_events for select
  using (public.om_is_staff() or order_id in (select id from public.orders where customer_id = auth.uid()));

-- discount_codes: الفريق بس
drop policy if exists discounts_staff on public.discount_codes;
create policy discounts_staff on public.discount_codes for all
  using (public.om_is_staff()) with check (public.om_is_staff());

-- settings: العام للكل، والباقي للفريق
drop policy if exists settings_public_read on public.settings;
create policy settings_public_read on public.settings for select
  using (is_public or public.om_is_staff());
drop policy if exists settings_staff_write on public.settings;
create policy settings_staff_write on public.settings for all
  using (public.om_is_staff()) with check (public.om_is_staff());

-- audit_log / client_errors: الفريق
drop policy if exists audit_staff_read on public.audit_log;
create policy audit_staff_read on public.audit_log for select using (public.om_is_staff());
drop policy if exists errors_dev_read on public.client_errors;
create policy errors_dev_read on public.client_errors for select using (public.om_is_dev());
drop policy if exists errors_dev_delete on public.client_errors;
create policy errors_dev_delete on public.client_errors for delete using (public.om_is_dev());

-- edit_sessions: الفريق بيقرأ، والكتابة من الدالة
drop policy if exists edit_sessions_staff on public.edit_sessions;
create policy edit_sessions_staff on public.edit_sessions for select using (public.om_is_staff());

-- المحتوى: الكل بيقرأ، الفريق بيعدّل
do $$
declare t text;
begin
  foreach t in array array['occasions','templates','music_tracks','palettes'] loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select using (true)', t, t);
    execute format('drop policy if exists %I_staff on public.%I', t, t);
    execute format('create policy %I_staff on public.%I for all using (public.om_is_staff()) with check (public.om_is_staff())', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 7. التخزين: باكت خاص للإيصالات (صور بس، ٥ ميجا)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts','receipts', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- رفع إيصال لطلب مفتوح: مسار receipts/<order_id>/<file>
drop policy if exists receipts_upload on storage.objects;
create policy receipts_upload on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'receipts'
    and public.om_order_open((storage.foldername(name))[1])
  );

-- الفريق بيقرأ كل الإيصالات، العميلة بتقرأ بتاعها
drop policy if exists receipts_staff_read on storage.objects;
create policy receipts_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.om_is_staff());

drop policy if exists receipts_own_read on storage.objects;
create policy receipts_own_read on storage.objects for select to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] in (select id::text from public.orders where customer_id = auth.uid())
  );

-- ---------------------------------------------------------------------
-- 8. إحصائيات اللوحة والمطوّر
-- ---------------------------------------------------------------------
create or replace function public.om_stats()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not public.om_is_staff() then raise exception 'مش مسموح' using errcode = '42501'; end if;
  select jsonb_build_object(
    'today_orders',   (select count(*) from public.orders where created_at::date = current_date),
    'today_revenue',  (select coalesce(sum(price),0) from public.orders
                        where paid_at::date = current_date and status in ('paid_processing','ready','delivered')),
    'month_revenue',  (select coalesce(sum(price),0) from public.orders
                        where date_trunc('month', paid_at) = date_trunc('month', current_date)
                          and status in ('paid_processing','ready','delivered')),
    'month_orders',   (select count(*) from public.orders where date_trunc('month', created_at) = date_trunc('month', current_date)),
    'by_status',      (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                        from (select status, count(*) n from public.orders group by status) s),
    'top_occasions',  (select coalesce(jsonb_agg(jsonb_build_object('occasion', occasion, 'n', n) order by n desc), '[]'::jsonb)
                        from (select occasion, count(*) n from public.orders group by occasion order by n desc limit 5) s),
    'editors',        (select count(distinct visitor) from public.edit_sessions),
    'editors_7d',     (select count(distinct visitor) from public.edit_sessions where created_at > now() - interval '7 days'),
    'orders_7d',      (select count(*) from public.orders where created_at > now() - interval '7 days'),
    'paid_total',     (select count(*) from public.orders where status in ('paid_processing','ready','delivered')),
    'awaiting',       (select count(*) from public.orders where status = 'receipt_review'),
    'stale_unpaid',   (select count(*) from public.orders where status = 'pending_payment' and created_at < now() - interval '24 hours'),
    'rating_avg',     (select round(avg(rating)::numeric, 1) from public.orders where rating is not null),
    'ratings',        (select count(*) from public.orders where rating is not null)
  ) into r;
  return r;
end $$;

create or replace function public.om_dev_stats()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.om_is_dev() then raise exception 'مش مسموح' using errcode = '42501'; end if;
  return jsonb_build_object(
    'db_size', pg_size_pretty(pg_database_size(current_database())),
    'db_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum((metadata->>'size')::bigint) from storage.objects where bucket_id = 'receipts'), 0),
    'storage_files', (select count(*) from storage.objects where bucket_id = 'receipts'),
    'orders', (select count(*) from public.orders),
    'profiles', (select count(*) from public.profiles),
    'errors_24h', (select count(*) from public.client_errors where created_at > now() - interval '24 hours'),
    'last_backup', (select value from public.settings where key = 'last_backup'),
    'version', (select value from public.settings where key = 'build_version')
  );
end $$;

-- أول مطوّر: لو مفيش فريق خالص، بيرقّي الرقم ده
create or replace function public.om_bootstrap_dev(p_phone text)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  select count(*) into n from public.profiles where role in ('admin','developer');
  if n > 0 then return 'فيه فريق بالفعل — عدّل الأدوار من اللوحة'; end if;
  perform set_config('om.bypass','1',true);
  update public.profiles set role = 'developer'
   where phone = regexp_replace(p_phone, '[^0-9]', '', 'g');
  get diagnostics n = row_count;
  if n = 0 then return 'مفيش حساب بالرقم ده — سجّل الأول'; end if;
  return 'تمام، بقى مطوّر';
end $$;

-- استرجاع نسخة احتياطية (مطوّر)
create or replace function public.om_restore(p jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n_orders int := 0; n_settings int := 0; n_occ int := 0; n_codes int := 0; rec jsonb;
begin
  if not public.om_is_dev() then raise exception 'مش مسموح' using errcode = '42501'; end if;

  for rec in select * from jsonb_array_elements(coalesce(p->'occasions','[]'::jsonb)) loop
    insert into public.occasions (id, name_ar, price, active, sort)
    values (rec->>'id', rec->>'name_ar', coalesce((rec->>'price')::numeric, 200),
            coalesce((rec->>'active')::boolean, true), coalesce((rec->>'sort')::int, 0))
    on conflict (id) do update set name_ar = excluded.name_ar, price = excluded.price,
      active = excluded.active, sort = excluded.sort;
    n_occ := n_occ + 1;
  end loop;

  for rec in select * from jsonb_array_elements(coalesce(p->'settings','[]'::jsonb)) loop
    insert into public.settings (key, value, is_public)
    values (rec->>'key', rec->'value', coalesce((rec->>'is_public')::boolean, false))
    on conflict (key) do update set value = excluded.value, is_public = excluded.is_public, updated_at = now();
    n_settings := n_settings + 1;
  end loop;

  for rec in select * from jsonb_array_elements(coalesce(p->'discount_codes','[]'::jsonb)) loop
    insert into public.discount_codes (code, type, value, expires_at, usage_limit, used_count, active, note)
    values (rec->>'code', rec->>'type', (rec->>'value')::numeric,
            nullif(rec->>'expires_at','')::timestamptz,
            nullif(rec->>'usage_limit','')::int, coalesce((rec->>'used_count')::int, 0),
            coalesce((rec->>'active')::boolean, true), rec->>'note')
    on conflict (code) do update set type = excluded.type, value = excluded.value,
      expires_at = excluded.expires_at, usage_limit = excluded.usage_limit,
      used_count = excluded.used_count, active = excluded.active;
    n_codes := n_codes + 1;
  end loop;

  for rec in select * from jsonb_array_elements(coalesce(p->'orders','[]'::jsonb)) loop
    if exists (select 1 from public.orders where code = rec->>'code') then continue; end if;
    insert into public.orders (code, guest_name, guest_phone, occasion, template, invitation_data,
                               invitation_link, price, discount_code, discount_value, status,
                               admin_note, delivered_link, rating, feedback, created_at, paid_at)
    values (rec->>'code', rec->>'guest_name', rec->>'guest_phone',
            coalesce(rec->>'occasion','wedding'), rec->>'template',
            coalesce(rec->'invitation_data','{}'::jsonb), rec->>'invitation_link',
            coalesce((rec->>'price')::numeric, 0), rec->>'discount_code',
            coalesce((rec->>'discount_value')::numeric, 0),
            coalesce(rec->>'status','pending_payment'), rec->>'admin_note', rec->>'delivered_link',
            nullif(rec->>'rating','')::int, rec->>'feedback',
            coalesce(nullif(rec->>'created_at','')::timestamptz, now()),
            nullif(rec->>'paid_at','')::timestamptz);
    n_orders := n_orders + 1;
  end loop;

  insert into public.audit_log (actor, actor_label, action, target, details)
  values (auth.uid(), 'مطوّر', 'restore', 'backup',
          jsonb_build_object('orders', n_orders, 'settings', n_settings, 'occasions', n_occ, 'codes', n_codes));
  return jsonb_build_object('orders', n_orders, 'settings', n_settings, 'occasions', n_occ, 'codes', n_codes);
end $$;

-- ---------------------------------------------------------------------
-- 9. الصلاحيات على الدوال والجداول
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

revoke all on function public.om_is_staff() from public;
revoke all on function public.om_is_dev() from public;
revoke all on function public.om_apply_status(uuid, text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.om_order_open(text) from public;
grant execute on function public.om_is_staff() to anon, authenticated;
grant execute on function public.om_is_dev() to authenticated;
grant execute on function public.om_order_open(text) to anon, authenticated;
grant execute on function public.om_quote(text, text) to anon, authenticated;
grant execute on function public.om_create_order(jsonb) to anon, authenticated;
grant execute on function public.om_attach_receipt(uuid, text, uuid) to anon, authenticated;
grant execute on function public.om_track(text, text) to anon, authenticated;
grant execute on function public.om_cancel_order(uuid) to authenticated;
grant execute on function public.om_clone_order(uuid, uuid) to anon, authenticated;
grant execute on function public.om_new_version(uuid, uuid, jsonb, text, text) to anon, authenticated;
grant execute on function public.om_rate(uuid, int, text) to anon, authenticated;
grant execute on function public.om_track_edit(text, text) to anon, authenticated;
grant execute on function public.om_log_error(text, text, text, text) to anon, authenticated;
grant execute on function public.om_set_status(uuid, text, text) to authenticated;
grant execute on function public.om_stats() to authenticated;
grant execute on function public.om_dev_stats() to authenticated;
grant execute on function public.om_bootstrap_dev(text) to authenticated;
grant execute on function public.om_restore(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 10. الإعدادات الافتراضية (الفاضي منها بيتظبط من اللوحة)
-- ---------------------------------------------------------------------
insert into public.settings (key, value, is_public) values
  ('site_name',      '"OUR MEMORIES"'::jsonb, true),
  ('vodafone_cash',  '""'::jsonb, true),
  ('instapay',       '""'::jsonb, true),
  ('pay_name',       '""'::jsonb, true),
  ('support_whatsapp', '""'::jsonb, true),
  ('banner',         '""'::jsonb, true),
  ('price_from',     '199'::jsonb, true),
  ('default_template', '"01-burgundy-gold"'::jsonb, true),
  ('flags',          '{"photo_upload": true, "music": true, "rsvp": true, "maintenance": false}'::jsonb, true),
  ('telegram_token', '""'::jsonb, false),
  ('telegram_chat',  '""'::jsonb, false),
  ('last_backup',    'null'::jsonb, false),
  ('build_version',  '"1.0.0"'::jsonb, false)
on conflict (key) do nothing;

insert into public.occasions (id, name_ar, price, active, sort) values
  ('wedding','فرح',200,true,1),
  ('katb','كتب كتاب',200,true,2),
  ('engagement','خطوبة',200,true,3),
  ('sebou','سبوع',150,true,4),
  ('birthday','عيد ميلاد',150,true,5),
  ('graduation','تخرج',150,true,6),
  ('opening','افتتاح',250,true,7)
on conflict (id) do nothing;

insert into public.templates (id, name_ar, path, active, sort) values
  ('01-burgundy-gold','عنابي وذهبي','kit/templates/01-burgundy-gold/index.html',true,1)
on conflict (id) do nothing;

insert into public.palettes (id, name_ar, colors, active, sort) values
  ('p-burgundy','عنابي وذهبي','{"bg":"#2E050E","bg2":"#5E1022","accent":"#C8A24A","accent2":"#F0DCA2"}'::jsonb,true,1),
  ('p-rose','عاجي وروز جولد','{"bg":"#5B2A26","bg2":"#7E4038","accent":"#C08A7E","accent2":"#F0D7CE"}'::jsonb,true,2),
  ('p-emerald','زمردي وذهبي','{"bg":"#04211B","bg2":"#0C4A3A","accent":"#C9A227","accent2":"#E8D48A"}'::jsonb,true,3),
  ('p-midnight','ليلي وفضي','{"bg":"#0B1524","bg2":"#24384F","accent":"#8E9AA8","accent2":"#E6EDF3"}'::jsonb,true,4),
  ('p-terracotta','طيني ورملي','{"bg":"#6E2C17","bg2":"#B4552F","accent":"#C97B4A","accent2":"#F2CFAE"}'::jsonb,true,5)
on conflict (id) do nothing;
