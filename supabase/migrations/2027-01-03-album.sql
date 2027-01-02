-- =====================================================================
-- ألبوم الضيوف (٣ يناير)
-- بيتشغّل مرة واحدة في SQL Editor بعد كل الميجريشنز اللي قبله. آمن لو اتشغّل
-- أكتر من مرة.
--
-- الفكرة:
--   الضيف بيفتح لينك الترابيزة (/album/upload/?o=<رقم الطلب>)، بيصوّر، والصورة
--   بتتصغّر على الموبايل قبل الرفع. الملف بيتحط في bucket اسمه album جوّه فولدر
--   رقم الطلب، وبعدها بيتسجّل في album_photos — والتسجيل هو اللي بيحسب الحدود.
--
-- الحدود بالبايت مش بالعدد (خطة المجاني جيجا واحدة للحساب كله، والملفات بتعيش
-- ٣٠ يوم، فكل فرح بياخد من نفس الجيجا):
--   ٣٠٠ صورة للفرح، والصورة بعد التصغير حوالي ٣٠٠ ك.ب  → حوالي ٩٠ ميجا
--   ١٠٠ ميجا فيديو للفرح، والملف الواحد ٢٠ ميجا كحد أقصى
--   ٢٠٠ ميجا سقف كلي للفرح الواحد، بيتقال للضيف بالكلام قبل ما يفشل
--   يعني حوالي ٥ فروح في نفس الـ٣٠ يوم على الخطة المجانية.
--
-- الحذف: كل صف معاه delete_after = يوم الفرح + ٣٠ يوم، ودالة om_album_purge
-- بتمسح الصفوف والملفات بعد التاريخ ده. لازم تتشغّل كل يوم (cron أو نداء يومي).
--
-- الخصوصية: الألبوم للعروسين بس. الضيف بيقدر يرفع ومش بيقدر يقرا، والقراءة
-- مفتوحة لصاحب الطلب بس عن طريق سياسة على storage.objects.
-- =====================================================================


-- 1) الجدول -------------------------------------------------------------------
create table if not exists public.album_photos (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  kind        text not null check (kind in ('photo', 'video')),
  path        text not null,                 -- مكان الملف في bucket album
  thumb_path  text,                          -- المصغّرة اللي اتعملت في المتصفح
  bytes       bigint not null default 0 check (bytes >= 0),
  by_name     text,                          -- اسم الضيف، للعروسين بس
  caption     text,
  created_at  timestamptz not null default now(),
  delete_after timestamptz not null
);
create index if not exists album_photos_order_idx on public.album_photos (order_id, created_at desc);
create index if not exists album_photos_purge_idx on public.album_photos (delete_after);

alter table public.album_photos enable row level security;


-- 2) الحدود في مكان واحد --------------------------------------------------------
create or replace function public.om_album_caps()
returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'photos',       300,
    'photo_bytes',  314572800,   -- 300 MB: السقف النظري للصور قبل التصغير
    'video_bytes',  104857600,   -- 100 MB فيديو للفرح
    'file_bytes',   20971520,    -- 20 MB للملف الواحد
    'total_bytes',  209715200    -- 200 MB سقف كلي للفرح
  );
$$;


-- 3) تاريخ الحذف: يوم الفرح + ٣٠ يوم، ولو مفيش تاريخ في الدعوة يبقى ٣٠ يوم من النهارده
create or replace function public.om_album_delete_after(p_doc jsonb)
returns timestamptz language plpgsql stable as $$
declare d timestamptz;
begin
  begin
    d := nullif(p_doc #>> '{event,dateISO}', '')::timestamptz;
  exception when others then d := null;
  end;
  if d is null then return now() + interval '30 days'; end if;
  return d + interval '30 days';
end $$;

-- 4) الطلب فاتح للألبوم؟ ---------------------------------------------------------
-- الألبوم بيفتح مع الدعوة (live أو ما بعدها) وبيقفل بعد يوم الفرح + ٣٠ يوم.
create or replace function public.om_album_open(p_order uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.orders o
     where o.id = p_order
       and o.status in ('live', 'due', 'receipt_review', 'paid', 'delivered')
       and now() < public.om_album_delete_after(o.invitation_data)
  );
$$;


-- 4) الحالة: الضيف بيسأل قبل ما يرفع، والصفحة بتوري الباقي -------------------------
create or replace function public.om_album_state(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  caps jsonb := public.om_album_caps();
  o public.orders;
  n_photos bigint; b_total bigint; b_video bigint;
begin
  select * into o from public.orders where id = p_order;
  if o.id is null then return jsonb_build_object('ok', false, 'reason', 'no_order'); end if;
  if not public.om_album_open(p_order) then
    return jsonb_build_object('ok', false, 'reason', 'closed',
                              'delete_after', public.om_album_delete_after(o.invitation_data));
  end if;

  select count(*) filter (where kind = 'photo'),
         coalesce(sum(bytes), 0),
         coalesce(sum(bytes) filter (where kind = 'video'), 0)
    into n_photos, b_total, b_video
    from public.album_photos where order_id = p_order;

  return jsonb_build_object(
    'ok', true,
    'photos_left', greatest(0, (caps->>'photos')::int - n_photos),
    'bytes_left',  greatest(0, (caps->>'total_bytes')::bigint - b_total),
    'video_bytes_left', greatest(0, (caps->>'video_bytes')::bigint - b_video),
    'file_bytes', (caps->>'file_bytes')::bigint,
    'delete_after', public.om_album_delete_after(o.invitation_data)
  );
end $$;


-- 5) التسجيل: بعد ما الملف يترفع، بنسجّله وبنحسب الحدود هنا ------------------------
-- التسجيل هو الحقيقة: لو الحد خلص، الصف مش بيتكتب، والصفحة بتمسح الملف اللي اترفع.
create or replace function public.om_album_add(
  p_order uuid, p_path text, p_thumb text, p_kind text,
  p_bytes bigint, p_name text default null, p_caption text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  caps jsonb := public.om_album_caps();
  o public.orders;
  n_photos bigint; b_total bigint; b_video bigint;
  v_kind text := case when p_kind = 'video' then 'video' else 'photo' end;
begin
  if p_path is null or p_path = '' then
    return jsonb_build_object('ok', false, 'reason', 'no_path');
  end if;
  if p_bytes is null or p_bytes < 0 then
    return jsonb_build_object('ok', false, 'reason', 'bad_size');
  end if;

  select * into o from public.orders where id = p_order for update;
  if o.id is null then return jsonb_build_object('ok', false, 'reason', 'no_order'); end if;
  if not public.om_album_open(p_order) then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;

  if p_bytes > (caps->>'file_bytes')::bigint then
    return jsonb_build_object('ok', false, 'reason', 'file_too_big',
                              'limit', (caps->>'file_bytes')::bigint);
  end if;

  select count(*) filter (where kind = 'photo'),
         coalesce(sum(bytes), 0),
         coalesce(sum(bytes) filter (where kind = 'video'), 0)
    into n_photos, b_total, b_video
    from public.album_photos where order_id = p_order;

  if v_kind = 'photo' and n_photos >= (caps->>'photos')::int then
    return jsonb_build_object('ok', false, 'reason', 'photos_full');
  end if;
  if v_kind = 'video' and b_video + p_bytes > (caps->>'video_bytes')::bigint then
    return jsonb_build_object('ok', false, 'reason', 'video_full',
                              'left', greatest(0, (caps->>'video_bytes')::bigint - b_video));
  end if;
  if b_total + p_bytes > (caps->>'total_bytes')::bigint then
    return jsonb_build_object('ok', false, 'reason', 'album_full',
                              'left', greatest(0, (caps->>'total_bytes')::bigint - b_total));
  end if;

  insert into public.album_photos (order_id, kind, path, thumb_path, bytes, by_name, caption, delete_after)
  values (p_order, v_kind, p_path, nullif(p_thumb, ''), p_bytes,
          nullif(trim(coalesce(p_name, '')), ''), nullif(trim(coalesce(p_caption, '')), ''),
          public.om_album_delete_after(o.invitation_data));

  return jsonb_build_object('ok', true, 'delete_after', public.om_album_delete_after(o.invitation_data));
end $$;


-- 6) القراءة: العروسين بس --------------------------------------------------------
-- بترجّع المسارات؛ الملفات نفسها بتتقرا من الـbucket بصلاحية صاحب الطلب (سياسة تحت).
create or replace function public.om_album_list(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o public.orders; rows jsonb;
begin
  select * into o from public.orders where id = p_order;
  if o.id is null or o.customer_id is distinct from auth.uid() then
    return jsonb_build_object('ok', false, 'reason', 'not_yours');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'kind', a.kind, 'path', a.path, 'thumb', a.thumb_path,
           'bytes', a.bytes, 'by', a.by_name, 'caption', a.caption,
           'created_at', a.created_at) order by a.created_at desc), '[]'::jsonb)
    into rows
    from public.album_photos a where a.order_id = p_order;

  return jsonb_build_object('ok', true, 'photos', rows,
                            'delete_after', public.om_album_delete_after(o.invitation_data));
end $$;


-- 7) المسح بعد ٣٠ يوم ------------------------------------------------------------
create or replace function public.om_album_purge()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n_files int := 0; n_rows int := 0;
begin
  with dead as (
    select path, thumb_path from public.album_photos where delete_after < now()
  ), files as (
    delete from storage.objects o
     using dead d
     where o.bucket_id = 'album'
       and (o.name = d.path or o.name = d.thumb_path)
    returning 1
  )
  select count(*) into n_files from files;

  delete from public.album_photos where delete_after < now();
  get diagnostics n_rows = row_count;

  return jsonb_build_object('ok', true, 'files', n_files, 'rows', n_rows);
end $$;


-- 8) الـbucket والسياسات ----------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('album', 'album', false, 20971520,
        array['image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime','video/webm'])
on conflict (id) do update
  set public = false,
      file_size_limit = 20971520,
      allowed_mime_types = excluded.allowed_mime_types;

-- أول فولدر في المسار هو رقم الطلب؛ بنقراه بأمان عشان سياسة الـbucket ما ترميش
-- خطأ على أي مسار تاني في نفس الجدول
create or replace function public.om_album_order_of(p_name text)
returns uuid language plpgsql immutable as $$
declare f text;
begin
  f := split_part(coalesce(p_name, ''), '/', 1);
  if f ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return f::uuid;
  end if;
  return null;
end $$;

-- صاحب الطلب بس هو اللي بيقرا
create or replace function public.om_album_mine(p_order uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.orders o where o.id = p_order and o.customer_id = auth.uid());
$$;

drop policy if exists album_guest_upload on storage.objects;
create policy album_guest_upload on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'album'
    and public.om_album_open(public.om_album_order_of(name))
  );

drop policy if exists album_couple_read on storage.objects;
create policy album_couple_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'album'
    and public.om_album_mine(public.om_album_order_of(name))
  );

drop policy if exists album_couple_delete on storage.objects;
create policy album_couple_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'album'
    and public.om_album_mine(public.om_album_order_of(name))
  );


-- 9) الصلاحيات -------------------------------------------------------------------
revoke execute on function public.om_album_caps() from public;
revoke execute on function public.om_album_state(uuid) from public;
revoke execute on function public.om_album_add(uuid, text, text, text, bigint, text, text) from public;
revoke execute on function public.om_album_list(uuid) from public, anon;
revoke execute on function public.om_album_purge() from public, anon, authenticated;
revoke execute on function public.om_album_open(uuid) from public;
revoke execute on function public.om_album_mine(uuid) from public;
revoke execute on function public.om_album_order_of(text) from public;

grant execute on function public.om_album_state(uuid) to anon, authenticated;
grant execute on function public.om_album_add(uuid, text, text, text, bigint, text, text) to anon, authenticated;
grant execute on function public.om_album_list(uuid) to authenticated;
grant execute on function public.om_album_caps() to anon, authenticated;
grant execute on function public.om_album_open(uuid) to anon, authenticated;
grant execute on function public.om_album_mine(uuid) to authenticated;
grant execute on function public.om_album_order_of(text) to anon, authenticated;

-- 10) المسح اليومي -----------------------------------------------------------------
-- لو pg_cron متاح (موجود على Supabase)، بنجدوله مرة كل يوم الساعة ٢:١٥ بالليل.
-- لو مش متاح، السطر ده بيتخطى بهدوء وحد تاني لازم ينادي om_album_purge كل يوم.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('om-album-purge')
      where exists (select 1 from cron.job where jobname = 'om-album-purge');
    perform cron.schedule('om-album-purge', '15 2 * * *', 'select public.om_album_purge();');
  end if;
exception when others then
  raise notice 'pg_cron مش متاح، جدول المسح اليومي بايد: %', sqlerrm;
end $$;


-- =====================================================================
-- بعد التشغيل:
--   - om_album_purge لازم تتشغّل كل يوم (cron أو نداء يومي) — لو المشروع نايم
--     أسبوع، المشروع نفسه بيتوقف على الخطة المجانية وبيحتاج إحياء يدوي.
--   - جرّب: select public.om_album_state('<order uuid>');
-- =====================================================================
