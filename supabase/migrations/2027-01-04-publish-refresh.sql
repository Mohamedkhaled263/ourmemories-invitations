-- =====================================================================
-- النشر بيحدّث نسخة الطلب.
-- اللينك اللي العروسين بعتوه هو /i/?o=<رقم الطلب>، والصفحة دي بتقرا
-- orders.invitation_data. أول نشر بيعمل الطلب من الدعوة، وبعد كده ما كانش
-- فيه حاجة بتحدّث النسخة دي، فالعروسين يعدّلوا وينشروا والضيف يشوف القديم.
-- الاختيار: النشر هو اللي بيوصل التغيير للينك، والحفظ مسودة ما بيلمسوش.
-- =====================================================================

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

  /* النسخة اللي الضيف بيقراها: بتتحدّث مع كل نشرة، ومعاها القالب.
     ما بنلمسش حالة الطلب ولا رقمه ولا أي حاجة تانية عليه. */
  if v_on and inv.order_id is not null then
    update public.orders
       set invitation_data = inv.doc,
           template = coalesce(nullif(inv.template, ''), template)
     where id = inv.order_id;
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
