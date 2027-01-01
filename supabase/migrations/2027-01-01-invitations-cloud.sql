-- =====================================================================
-- الدعوات المحفوظة: دعوة ليها صاحب، ولينك قصير بيتفتح لأي ضيف.
-- مفيش وصول مباشر للجدول من المتصفح: كل حاجة من الدوال اللي تحت.
-- =====================================================================

create table if not exists public.invitations (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  slug         text not null unique,
  title        text,
  template     text,
  doc          jsonb not null default '{}'::jsonb,
  published    boolean not null default false,
  published_at timestamptz,
  views        int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists invitations_owner_idx on public.invitations (owner_id, updated_at desc);

alter table public.invitations enable row level security;
revoke all on public.invitations from anon, authenticated;

-- سلاج عشوائي: ١٠ حروف، مش سهل يتخمّن
create or replace function public.om_inv_slug()
returns text language sql volatile as $$
  select lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
$$;

-- حفظ دعوة (جديدة أو موجودة) لصاحبها
create or replace function public.om_inv_save(p_slug text, p_doc jsonb, p_title text default null, p_template text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); inv public.invitations; v_slug text;
begin
  if me is null then raise exception 'لازم تدخلي بحسابك الأول' using errcode = '42501'; end if;
  if octet_length(coalesce(p_doc, '{}'::jsonb)::text) > 400000 then
    raise exception 'الدعوة كبيرة أوي' using errcode = 'P0001';
  end if;

  if p_slug is null or p_slug = '' then
    loop
      v_slug := public.om_inv_slug();
      exit when not exists (select 1 from public.invitations where slug = v_slug);
    end loop;
    insert into public.invitations (owner_id, slug, title, template, doc)
    values (me, v_slug, nullif(trim(coalesce(p_title,'')),''), nullif(trim(coalesce(p_template,'')),''), coalesce(p_doc,'{}'::jsonb))
    returning * into inv;
  else
    select * into inv from public.invitations where slug = p_slug and owner_id = me for update;
    if inv.id is null then raise exception 'الدعوة دي مش موجودة' using errcode = 'P0002'; end if;
    update public.invitations
       set doc = coalesce(p_doc, doc),
           title = coalesce(nullif(trim(coalesce(p_title,'')),''), title),
           template = coalesce(nullif(trim(coalesce(p_template,'')),''), template),
           updated_at = now()
     where id = inv.id
     returning * into inv;
  end if;

  return jsonb_build_object('slug', inv.slug, 'published', inv.published, 'updated_at', inv.updated_at);
end $$;

-- كل دعواتي
create or replace function public.om_inv_mine()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'slug', i.slug, 'title', i.title, 'template', i.template,
           'published', i.published, 'updated_at', i.updated_at, 'views', i.views)
         order by i.updated_at desc), '[]'::jsonb)
    from public.invitations i
   where i.owner_id = auth.uid();
$$;

-- دعوة واحدة لصاحبها (بأي حالة)
create or replace function public.om_inv_get(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where slug = p_slug and owner_id = auth.uid();
  if inv.id is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'slug', inv.slug, 'title', inv.title, 'template', inv.template,
                            'doc', inv.doc, 'published', inv.published, 'views', inv.views);
end $$;

-- نشر / إلغاء نشر
create or replace function public.om_inv_publish(p_slug text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where slug = p_slug and owner_id = auth.uid() for update;
  if inv.id is null then raise exception 'الدعوة دي مش موجودة' using errcode = 'P0002'; end if;
  update public.invitations
     set published = coalesce(p_on, true),
         published_at = case when coalesce(p_on,true) then coalesce(published_at, now()) else null end,
         updated_at = now()
   where id = inv.id
   returning * into inv;
  return jsonb_build_object('slug', inv.slug, 'published', inv.published);
end $$;

-- مسح دعوة
create or replace function public.om_inv_delete(p_slug text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare inv public.invitations;
begin
  delete from public.invitations where slug = p_slug and owner_id = auth.uid() returning * into inv;
  return jsonb_build_object('deleted', inv.id is not null);
end $$;

-- اللي الضيف بياخده: الدعوة المنشورة بس، ومن غير أي بيانات عن صاحبها
create or replace function public.om_inv_public(p_slug text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where slug = p_slug and published for update;
  if inv.id is null then return jsonb_build_object('ok', false); end if;
  update public.invitations set views = views + 1 where id = inv.id;
  return jsonb_build_object('ok', true, 'doc', inv.doc, 'template', inv.template, 'title', inv.title);
end $$;

grant execute on function public.om_inv_save(text, jsonb, text, text) to authenticated;
grant execute on function public.om_inv_mine() to authenticated;
grant execute on function public.om_inv_get(text) to authenticated;
grant execute on function public.om_inv_publish(text, boolean) to authenticated;
grant execute on function public.om_inv_delete(text) to authenticated;
grant execute on function public.om_inv_public(text) to anon, authenticated;

-- الدوال دي لصاحب الدعوة بس: نشيل صلاحية النداء الافتراضية عن الكل
revoke execute on function public.om_inv_save(text, jsonb, text, text) from public, anon;
revoke execute on function public.om_inv_mine() from public, anon;
revoke execute on function public.om_inv_get(text) from public, anon;
revoke execute on function public.om_inv_publish(text, boolean) from public, anon;
revoke execute on function public.om_inv_delete(text) from public, anon;
revoke execute on function public.om_inv_slug() from public, anon, authenticated;

-- =====================================================================
-- لينك الدعوة بتاع الطلب: i/?o=<رقم الطلب>
-- بيرجّع محتوى الدعوة وبس. مفيش اسم ولا رقم ولا سعر ولا ردود.
-- =====================================================================
create or replace function public.om_order_invite(p_order uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if o.id is null then return jsonb_build_object('ok', false); end if;
  if o.status not in ('live','due','receipt_review','paid','delivered') then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'doc', o.invitation_data,
                            'template', coalesce(nullif(o.template,''), '01-burgundy-gold'));
end $$;

grant execute on function public.om_order_invite(uuid) to anon, authenticated;
