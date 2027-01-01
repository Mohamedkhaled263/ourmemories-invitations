-- =====================================================================
-- الدعوة والطلب بقوا حاجة واحدة.
-- أول ما الدعوة تتنشر، بيتعمل لها طلب من نفس المحتوى، ورقم الطلب ده هو
-- اللي الردود بتتعلّق بيه. الطلب بياخد اسم صاحب الحساب ورقمه من حسابه.
-- لو مفيش رقم على الحساب، النشر بيكمل عادي وبيرجع إن الرقم ناقص — مش بنخترع رقم.
-- مفيش أي تغيير في جدول الردود ولا في سياساته ولا في بوابة الردود.
-- =====================================================================

alter table public.invitations
  add column if not exists order_id uuid references public.orders(id) on delete set null;

create index if not exists invitations_order_idx on public.invitations (order_id);

-- النشر: بينشر، وبيعمل الطلب مرة واحدة بس، وبيرجّع رقمه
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

  /* الطلب بيتعمل أول مرة بس، وأول ما الدعوة تتنشر */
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

  update public.invitations
     set published = v_on,
         published_at = case when v_on then coalesce(published_at, now()) else null end,
         updated_at = now()
   where id = inv.id
   returning * into inv;

  return jsonb_build_object('slug', inv.slug, 'published', inv.published,
                            'order_id', inv.order_id, 'reason', v_reason);
end $$;

-- دعواتي: الضيف محتاج رقم الطلب عشان اللينك يشتغل مع الردود
create or replace function public.om_inv_mine()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'slug', i.slug, 'title', i.title, 'template', i.template,
           'published', i.published, 'updated_at', i.updated_at, 'views', i.views,
           'order_id', i.order_id)
         order by i.updated_at desc), '[]'::jsonb)
    from public.invitations i
   where i.owner_id = auth.uid();
$$;

create or replace function public.om_inv_get(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where slug = p_slug and owner_id = auth.uid();
  if inv.id is null then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'slug', inv.slug, 'title', inv.title, 'template', inv.template,
                            'doc', inv.doc, 'published', inv.published, 'views', inv.views,
                            'order_id', inv.order_id);
end $$;

-- لينك الدعوة المنشورة بيرجّع رقم الطلب كمان
create or replace function public.om_inv_public(p_slug text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where slug = p_slug and published for update;
  if inv.id is null then return jsonb_build_object('ok', false); end if;
  update public.invitations set views = views + 1 where id = inv.id;
  return jsonb_build_object('ok', true, 'doc', inv.doc, 'template', inv.template,
                            'title', inv.title, 'order_id', inv.order_id);
end $$;

-- لينك الطلب: بيقف لو الدعوة اللي مربوطة بيه اتوقفت.
-- الطلبات اللي مش مربوطة بدعوة (اللي بتتعمل من صفحة الطلب) زي ما هي.
create or replace function public.om_order_invite(p_order uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if o.id is null then return jsonb_build_object('ok', false); end if;
  if o.status not in ('live','due','receipt_review','paid','delivered') then
    return jsonb_build_object('ok', false);
  end if;
  if exists (select 1 from public.invitations i where i.order_id = o.id and not i.published) then
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'doc', o.invitation_data,
                            'template', coalesce(nullif(o.template,''), '01-burgundy-gold'),
                            'order_id', o.id);
end $$;

grant execute on function public.om_inv_publish(text, boolean) to authenticated;
grant execute on function public.om_inv_mine() to authenticated;
grant execute on function public.om_inv_get(text) to authenticated;
grant execute on function public.om_inv_public(text) to anon, authenticated;
grant execute on function public.om_order_invite(uuid) to anon, authenticated;
revoke execute on function public.om_inv_publish(text, boolean) from public, anon;
revoke execute on function public.om_inv_mine() from public, anon;
revoke execute on function public.om_inv_get(text) from public, anon;

-- مسح الدعوة: مسموح طول ما مفيش طلب. لو بقى فيه طلب، الطلب هو اللي شايل
-- الدعوة والردود، فالمسح بيتقفل والبديل هو «وقفي اللينك».
create or replace function public.om_inv_delete(p_slug text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where slug = p_slug and owner_id = auth.uid() for update;
  if inv.id is null then return jsonb_build_object('deleted', false); end if;
  if inv.order_id is not null then
    raise exception 'الدعوة دي بقت طلب، فمش بنمسحها. اوقفي اللينك بدل المسح.' using errcode = 'P0001';
  end if;
  delete from public.invitations where id = inv.id;
  return jsonb_build_object('deleted', true);
end $$;

grant execute on function public.om_inv_delete(text) to authenticated;
revoke execute on function public.om_inv_delete(text) from public, anon;
