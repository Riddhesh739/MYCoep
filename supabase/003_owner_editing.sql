begin;

create table public.library_owners (
    user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.library_owners enable row level security;
revoke all on public.library_owners from public, anon, authenticated;

create function public.is_library_owner()
returns boolean
language sql stable security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.library_owners
        where user_id = (select auth.uid())
    ) and exists (
        select 1 from public.student_profiles
        where user_id = (select auth.uid())
    );
$$;
revoke all on function public.is_library_owner() from public, anon, authenticated;
grant execute on function public.is_library_owner() to authenticated;

alter table public.subjects add column updated_at timestamptz not null default now();

create function public.touch_library_row()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
    return new;
end;
$$;

create trigger touch_subject before update on public.subjects
    for each row execute function public.touch_library_row();
create trigger touch_resource before update on public.resources
    for each row execute function public.touch_library_row();

grant insert (id, semester, course_code, title, display_order),
    update (course_code, title, display_order, archived_at) on public.subjects to authenticated;
grant insert (subject_id, kind, title, exam_year, exam_type, storage_path),
    update (kind, title, exam_year, exam_type, storage_path, archived_at) on public.resources to authenticated;

create policy "Owner can read all subjects" on public.subjects for select to authenticated
    using ((select public.is_library_owner()));
create policy "Owner can add subjects" on public.subjects for insert to authenticated
    with check ((select public.is_library_owner()));
create policy "Owner can update subjects" on public.subjects for update to authenticated
    using ((select public.is_library_owner())) with check ((select public.is_library_owner()));

create policy "Owner can read all resources" on public.resources for select to authenticated
    using ((select public.is_library_owner()));
create policy "Owner can add resources" on public.resources for insert to authenticated
    with check ((select public.is_library_owner()));
create policy "Owner can update resources" on public.resources for update to authenticated
    using ((select public.is_library_owner())) with check ((select public.is_library_owner()));

create policy "Owner can upload library PDFs" on storage.objects for insert to authenticated
    with check (
        bucket_id = 'study-resources' and (select public.is_library_owner())
        and name ~ '^[a-z0-9]+(-[a-z0-9]+)*/[0-9a-f-]{36}\.pdf$'
    );
create policy "Owner can read library PDFs" on storage.objects for select to authenticated
    using (bucket_id = 'study-resources' and (select public.is_library_owner()));
create policy "Owner can clean up unlinked PDFs" on storage.objects for delete to authenticated
    using (
        bucket_id = 'study-resources' and (select public.is_library_owner())
        and not exists (select 1 from public.resources where storage_path = objects.name)
    );

create function public.check_library_pdf()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if tg_op = 'UPDATE' and new.storage_path = old.storage_path then
        return new;
    end if;
    if split_part(new.storage_path, '/', 1) <> new.subject_id or not exists (
        select 1 from storage.objects
        where bucket_id = 'study-resources' and name = new.storage_path
    ) then
        raise exception 'Upload the PDF for this subject before saving the resource.'
            using errcode = '23514';
    end if;
    return new;
end;
$$;

create trigger check_library_pdf before insert or update of storage_path on public.resources
    for each row execute function public.check_library_pdf();

create or replace function public.semester_v_library()
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
    select jsonb_build_object('subjects', coalesce((
        select jsonb_agg(
            jsonb_build_object(
                'id', s.id, 'course_code', s.course_code, 'title', s.title,
                'resources', coalesce((
                    select jsonb_agg(to_jsonb(r) - 'subject_id' - 'archived_at'
                        order by r.updated_at desc, r.id)
                    from public.resources r
                    where r.subject_id = s.id and r.archived_at is null
                ), '[]'::jsonb)
            ) order by s.display_order, s.title, s.id
        )
        from public.subjects s
        where s.semester = 5 and s.archived_at is null
    ), '[]'::jsonb))
    where exists (select 1 from public.student_profiles where user_id = (select auth.uid()));
$$;

commit;
