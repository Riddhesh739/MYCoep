begin;

create table public.subjects (
    id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    semester smallint not null check (semester between 1 and 8),
    course_code text,
    title text not null check (length(trim(title)) between 1 and 160),
    display_order integer not null default 0,
    archived_at timestamptz
);

create table public.resources (
    id uuid primary key default gen_random_uuid(),
    subject_id text not null references public.subjects(id),
    kind text not null check (kind in ('note', 'pyq')),
    title text not null check (length(trim(title)) between 1 and 200),
    exam_year smallint check (exam_year between 1900 and 9999),
    exam_type text,
    storage_path text not null unique check (storage_path ~ '^[^/]+/.+\.pdf$'),
    updated_at timestamptz not null default now(),
    archived_at timestamptz,
    check (kind = 'pyq' or (exam_year is null and exam_type is null))
);

create index resources_subject_id_idx on public.resources(subject_id);

alter table public.subjects enable row level security;
alter table public.resources enable row level security;
revoke all on public.subjects, public.resources from public, anon, authenticated;
grant select on public.subjects, public.resources to authenticated;

create policy "Registered students can read active subjects"
    on public.subjects for select to authenticated
    using (archived_at is null and exists (
        select 1 from public.student_profiles where user_id = (select auth.uid())
    ));

create policy "Registered students can read published resources"
    on public.resources for select to authenticated
    using (archived_at is null and exists (
        select 1 from public.subjects where subjects.id = resources.subject_id
    ));

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('study-resources', 'study-resources', false, array['application/pdf']);

create policy "Registered students can read published PDFs"
    on storage.objects for select to authenticated
    using (bucket_id = 'study-resources' and exists (
        select 1 from public.resources where resources.storage_path = objects.name
    ));

insert into public.subjects (id, semester, course_code, title, display_order)
values
    ('software-engineering', 5, 'CT-25001', 'Software Engineering', 1),
    ('database-management-systems', 5, 'CT-25002', 'Database Management Systems', 2),
    ('operating-systems', 5, 'CT-25003', 'Operating Systems', 3);

create function public.semester_v_library()
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
    select jsonb_build_object('subjects', coalesce((
        select jsonb_agg(
            jsonb_build_object(
                'id', subject.id,
                'course_code', subject.course_code,
                'title', subject.title,
                'resources', coalesce((
                    select jsonb_agg(
                        jsonb_build_object(
                            'kind', resource.kind,
                            'title', resource.title,
                            'exam_year', resource.exam_year,
                            'exam_type', resource.exam_type,
                            'storage_path', resource.storage_path,
                            'updated_at', resource.updated_at
                        ) order by resource.updated_at desc, resource.id
                    )
                    from public.resources resource
                    where resource.subject_id = subject.id
                ), '[]'::jsonb)
            ) order by subject.display_order, subject.title, subject.id
        )
        from public.subjects subject
        where subject.semester = 5
    ), '[]'::jsonb))
    where exists (
        select 1 from public.student_profiles where user_id = (select auth.uid())
    );
$$;

revoke all on function public.semester_v_library() from public, anon, authenticated;
grant execute on function public.semester_v_library() to authenticated;

commit;
