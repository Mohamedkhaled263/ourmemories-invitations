-- =====================================================================
-- صاحب الدعوة يقرأ ردود ضيوفه ورسائلهم من حسابه.
-- الردود لحد دلوقتي بتتقرأ من لوحة الفريق بس (rsvps_staff_read).
-- الدالة دي بترجّع ردود طلب واحد بس لصاحبه: الطلب لازم يكون بتاعه.
-- مش بترجّع رقم موبايل الضيف؛ الاسم والحضور والعدد والرسالة والوقت.
-- =====================================================================

create or replace function public.om_my_rsvps(p_order uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'guest_name', r.guest_name,
           'attending',  r.attending,
           'guests',     r.guests,
           'message',    r.message,
           'created_at', r.created_at
         ) order by r.created_at desc), '[]'::jsonb)
    from public.rsvps r
    join public.orders o on o.id = r.order_id
   where r.order_id = p_order
     and o.customer_id = auth.uid()
     and auth.uid() is not null;
$$;

revoke execute on function public.om_my_rsvps(uuid) from public, anon;
grant execute on function public.om_my_rsvps(uuid) to authenticated;
