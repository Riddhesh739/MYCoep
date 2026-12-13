begin;

grant update (semester) on public.subjects to authenticated;

update public.subjects
set semester = 6
where semester = 5
  and (upper(trim(course_code)) = 'CT-25006'
       or lower(trim(title)) in ('computer network', 'computer networks', 'computer network course'));

create function public.third_year_library()
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
    select jsonb_build_object('subjects', coalesce((
        select jsonb_agg(
            jsonb_build_object(
                'id', s.id, 'semester', s.semester, 'course_code', s.course_code, 'title', s.title,
                'resources', coalesce((
                    select jsonb_agg(to_jsonb(r) - 'subject_id' - 'archived_at'
                        order by r.updated_at desc, r.id)
                    from public.resources r
                    where r.subject_id = s.id and r.archived_at is null
                ), '[]'::jsonb)
            ) order by s.semester, s.display_order, s.title, s.id
        )
        from public.subjects s
        where s.semester in (5, 6) and s.archived_at is null
    ), '[]'::jsonb))
    where exists (select 1 from public.student_profiles where user_id = (select auth.uid()));
$$;

revoke all on function public.third_year_library() from public, anon, authenticated;
grant execute on function public.third_year_library() to authenticated;

commit;
