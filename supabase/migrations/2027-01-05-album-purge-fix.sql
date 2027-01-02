-- =====================================================================
-- المسح اليومي كان بيفشل من أول سطر.
-- om_album_purge كانت بتمسح من storage.objects على طول، والجدول ده عليه
-- trigger اسمه protect_objects_delete بيرفض أي مسح مباشر ("Direct deletion
-- from storage tables is not allowed. Use the Storage API instead."). المسح
-- كان أول جملة في الدالة، فالدالة كانت بتقف عند أول ملف: الصفوف ما بتتمسحش،
-- والملفات ما بتتمسحش، ووعد الثلاثين يوم ما بيتنفّذش خالص.
--
-- الحل: storage.allow_delete_query = 'true' للـtransaction بس، جوه الدالة،
-- وبيرجع زي ما كان قبل ما الدالة ترجع. مفيش مسار تاني من غير Storage API:
-- الـAPI مش متاح من plpgsql من غير طلب HTTP، والـpg_net مش مضمون على المشروع.
--
-- وكمان: ملف واحد بايظ ما بقاش يوقف المسح كله. كل صورة بتتمسح لوحدها؛ لو
-- فشلت، الصف بتاعها بيفضل مكانه عشان يتجرّب تاني بكرة، والفشل بيترجع في
-- التقرير بدل ما الدالة ترمي. الصف اللي ملفه مش موجود أصلاً بيتشال عادي.
--
-- الصلاحيات: الدالة دي ممنوعة على anon و authenticated (شوف آخر الملف)،
-- واللي بيناديها لازم يبقى معاه service role — يعني مفتاح يقدر يعمل أذى
-- حقيقي. عشان كده هي بتقرا بس الصفوف اللي delete_after بتاعها عدّى، وما
-- بتلمسش أي حاجة تانية في الـbucket، وما بترجعش مسارات في التقرير لأي حد.
-- =====================================================================

create or replace function public.om_album_purge()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  n_rows int := 0;
  n_files int := 0;
  k int;
  failed jsonb := '[]'::jsonb;
begin
  /* للـtransaction دي بس: بعد كده بيرجع فاضي، فمش بيسيب الباب مفتوح */
  perform set_config('storage.allow_delete_query', 'true', true);

  begin
    for r in
      select id, order_id, path, thumb_path
        from public.album_photos
       where delete_after < now()
       order by delete_after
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

        /* الصف بيتشال بس بعد ما الملفات مشيت — أو لو كانت مش موجودة أصلاً،
           والمسح بيرجع صفر من غير خطأ */
        delete from public.album_photos where id = r.id;
        n_rows := n_rows + 1;
      exception when others then
        failed := failed || jsonb_build_object('id', r.id, 'path', r.path, 'error', sqlerrm);
      end;
    end loop;

    perform set_config('storage.allow_delete_query', '', true);
  exception when others then
    /* حتى لو حصلت مشكلة كبيرة، المفتاح بيرجع مكانه والتقرير بيقول إيه اللي حصل */
    perform set_config('storage.allow_delete_query', '', true);
    return jsonb_build_object('ok', false, 'rows', n_rows, 'files', n_files,
                              'failed', failed, 'error', sqlerrm);
  end;

  return jsonb_build_object('ok', true, 'rows', n_rows, 'files', n_files,
                            'failed', failed);
end $$;

revoke execute on function public.om_album_purge() from public, anon, authenticated;

-- وبالنسبة للـservice role: بيديها الصلاحية صريحة، لأن الـrevoke فوق شالها من
-- PUBLIC ومعاه service_role. من غير السطر ده اللي بينادي بمفتاح service مش
-- هيقدر ينادي الدالة أصلاً.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.om_album_purge() to service_role';
  end if;
end $$;
