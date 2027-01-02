-- =====================================================================
-- 2027-01-06 — المسح اليومي من غير مجدول.
--
-- pg_cron مش متثبت على المشروع، والمشروع على الخطة المجانية بينام. فبدل
-- مجدول، المسح بيحصل أول ما حد يفتح ألبوم أو يرفع صورة، وبس لو عدّى ٢٠ ساعة
-- على آخر مرة.
--
-- الشكل:
--   om_album_purge_due()  غلاف محمي، ممنوع على الكل (زي om_album_purge نفسها)
--   om_album_state / om_album_add  بينادوه جوه try، فلو المسح وقع، نداء
--                                  الألبوم بيكمل عادي والماركر ما بيتغيّرش
--
-- الحماية:
--   * pg_try_advisory_xact_lock بمفتاح ثابت: نداءين في نفس اللحظة، واحد بس
--     بيشتغل، والتاني بيرجع "locked" من غير ما يستنى.
--   * ماركر public.settings مفتاحه album_purge_last_run، نافذة ٢٠ ساعة،
--     وبيتكتب بعد نجاح المسح بس (أو بعد ما نتأكد إن مفيش حاجة مستحقة).
--   * سقف ٥٠٠ صف في المرة، عشان أول مسح بعد فترة طويلة ما يعلّقش طلب ضيف.
--   * مفيش باراميترات ومفيش "force".
--
-- وكمان: نشر الدعوة بيعيد حساب delete_after لصور الطلب من تاريخ الفرح
-- الجديد، فاللي بيأجّل فرحه بيتأجل معاه الحفظ، بدل ما الصور تفضل على التاريخ
-- القديم.
-- =====================================================================

-- 1) المسح نفسه: نفس المنطق، بس بسقف صفوف ------------------------------------
drop function if exists public.om_album_purge();

create or replace function public.om_album_purge(p_limit integer default 500)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  n_rows int := 0;
  n_files int := 0;
  k int;
  failed jsonb := '[]'::jsonb;
begin
  perform set_config('storage.allow_delete_query', 'true', true);

  begin
    for r in
      select id, order_id, path, thumb_path
        from public.album_photos
       where delete_after < now()
       order by delete_after
       limit coalesce(p_limit, 500)
    loop
      begin
        delete from storage.objects
         where bucket_id = 'album'
           and name = r.path;
        get diagnostics k = row_count;
        n_files := n_files + k;
        if r.thumb_path is not null then
          delete from storage.objects
           where bucket_id = 'album'
             and name = r.thumb_path;
          get diagnostics k = row_count;
          n_files := n_files + k;
        end if;

        delete from public.album_photos where id = r.id;
        n_rows := n_rows + 1;
      exception when others then
        failed := failed || jsonb_build_object('id', r.id, 'path', r.path, 'error', sqlerrm);
      end;
    end loop;

    perform set_config('storage.allow_delete_query', '', true);
  exception when others then
    perform set_config('storage.allow_delete_query', '', true);
    return jsonb_build_object('ok', false, 'rows', n_rows, 'files', n_files,
                              'failed', failed, 'error', sqlerrm);
  end;

  return jsonb_build_object('ok', true, 'rows', n_rows, 'files', n_files,
                            'failed', failed);
end $$;

revoke execute on function public.om_album_purge(integer) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.om_album_purge(integer) to service_role';
  end if;
end $$;


-- 2) الغلاف المحمي -------------------------------------------------------------
create or replace function public.om_album_purge_due()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_last timestamptz;
  v_due  bigint;
  v_res  jsonb;
begin
  /* مفتاح ثابت، قفل بيخلص مع نهاية الترنزاكشن، ومن غير انتظار */
  if not pg_try_advisory_xact_lock(741852963) then
    return jsonb_build_object('ran', false, 'reason', 'locked');
  end if;

  select nullif(value #>> '{}', '')::timestamptz
    into v_last
    from public.settings
   where key = 'album_purge_last_run';

  if v_last is not null and v_last > now() - interval '20 hours' then
    return jsonb_build_object('ran', false, 'reason', 'too_soon', 'last_run', v_last);
  end if;

  select count(*) into v_due from public.album_photos where delete_after < now();

  if v_due = 0 then
    insert into public.settings (key, value, is_public, updated_at)
    values ('album_purge_last_run', to_jsonb(now()), false, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
    return jsonb_build_object('ran', false, 'reason', 'nothing_due');
  end if;

  v_res := public.om_album_purge(500);

  if coalesce((v_res->>'ok')::boolean, false) then
    insert into public.settings (key, value, is_public, updated_at)
    values ('album_purge_last_run', to_jsonb(now()), false, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
    return jsonb_build_object('ran', true, 'due', v_due, 'result', v_res);
  end if;

  /* المسح رجع فاشل: الماركر ما بيتكتبش، فبيتجرّب تاني في أول نداء بعده */
  return jsonb_build_object('ran', false, 'reason', 'purge_failed', 'due', v_due, 'result', v_res);
end $$;

revoke execute on function public.om_album_purge_due() from public, anon, authenticated;


-- 3) نداء محمي من جوه الدوال اللي الضيف بيناديها -------------------------------
create or replace function public.om_album_state(p_order uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  caps jsonb := public.om_album_caps();
  o public.orders;
  n_photos bigint; b_total bigint; b_video bigint;
begin
  begin
    perform public.om_album_purge_due();
  exception when others then null;
  end;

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
  begin
    perform public.om_album_purge_due();
  exception when others then null;
  end;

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


-- 4) النشر بيعيد حساب تاريخ الحفظ لصور الطلب -----------------------------------
create or replace function public.om_inv_publish(p_slug text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  inv public.invitations;
  me uuid := auth.uid();
  v_on boolean := coalesce(p_on, true);
  v_name text; v_phone text; v_occ text; r jsonb; v_reason text;
begin
  select * into inv from public.invitations where slug = p_slug and owner_id = me for update;
  if inv.id is null then raise exception 'الدعوة دي مش موجودة' using errcode = 'P0002'; end if;

  if v_on and inv.order_id is null then
    select nullif(trim(coalesce(p.name, '')), ''), nullif(trim(coalesce(p.phone, '')), '')
      into v_name, v_phone
      from public.profiles p where p.id = me;

    if v_phone is null or not public.om_phone_ok(v_phone) then
      v_reason := 'phone_missing';
    else
      v_occ := coalesce(nullif(inv.doc->>'occasion', ''), nullif(inv.doc->'event'->>'type', ''), 'wedding');
      begin
        r := public.om_create_order(jsonb_build_object(
               'occasion',        v_occ,
               'name',            coalesce(v_name, inv.title, 'دعوة'),
               'phone',           v_phone,
               'template',        inv.template,
               'invitation_data', inv.doc));
        update public.invitations set order_id = (r->>'id')::uuid where id = inv.id;
      exception when others then
        v_reason := 'order_failed: ' || sqlerrm;
      end;
    end if;
  end if;

  if v_on and inv.order_id is not null then
    update public.orders
       set invitation_data = inv.doc,
           template = coalesce(nullif(inv.template, ''), template)
     where id = inv.order_id;

    /* الحفظ بيتحرك مع تاريخ الفرح الجديد، للصور اللي لسه موجودة */
    update public.album_photos
       set delete_after = public.om_album_delete_after(inv.doc)
     where order_id = inv.order_id
       and delete_after is distinct from public.om_album_delete_after(inv.doc);
  end if;

  update public.invitations
     set published = v_on,
         published_at = case when v_on then coalesce(published_at, now()) else null end,
         updated_at = now()
   where id = inv.id
   returning * into inv;

  return jsonb_build_object('slug', inv.slug, 'published', inv.published,
                            'order_id', inv.order_id, 'reason', v_reason);
end $$;

grant execute on function public.om_inv_publish(text, boolean) to authenticated;
revoke execute on function public.om_inv_publish(text, boolean) from public, anon;
