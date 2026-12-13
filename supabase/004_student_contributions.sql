begin;

create table public.contributions (
    id uuid primary key,
    submitted_by uuid not null default auth.uid() references auth.users(id),
    subject_id text not null references public.subjects(id),
    kind text not null check (kind in ('note', 'pyq')),
    title text not null check (length(trim(title)) between 1 and 200),
    exam_year smallint check (exam_year between 1900 and 9999),
    exam_type text check (length(exam_type) <= 80),
    storage_path text generated always as
        ('contributions/' || submitted_by::text || '/' || id::text || '.pdf') stored unique,
    submitted_at timestamptz not null default now(),
    status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
    reviewed_at timestamptz,
    reviewed_by uuid references auth.users(id),
    published_resource_id uuid references public.resources(id),
    check (kind = 'pyq' or (exam_year is null and exam_type is null))
);
create index contributions_submitter_idx on public.contributions(submitted_by);
create index contributions_queue_idx on public.contributions(status, submitted_at);

alter table public.contributions enable row level security;
revoke all on public.contributions from public, anon, authenticated;
grant select on public.contributions to authenticated;
grant insert (id, subject_id, kind, title, exam_year, exam_type) on public.contributions to authenticated;

create policy "Submitters and owners can read contributions"
    on public.contributions for select to authenticated
    using (submitted_by = (select auth.uid()) or (select public.is_library_owner()));

create policy "Students can submit uploaded PDFs for active subjects"
    on public.contributions for insert to authenticated
    with check (
        submitted_by = (select auth.uid())
        and exists (select 1 from public.subjects s where s.id = subject_id and s.archived_at is null)
        and exists (
            select 1 from storage.objects o
            where o.bucket_id = 'study-resources' and o.name = storage_path
        )
    );

create policy "Registered students can upload their contribution PDFs"
    on storage.objects for insert to authenticated
    with check (
        bucket_id = 'study-resources'
        and name ~ ('^contributions/' || (select auth.uid())::text || '/[0-9a-f-]{36}\.pdf$')
        and exists (select 1 from public.student_profiles where user_id = (select auth.uid()))
    );

create policy "Submitters can read their own contribution PDFs"
    on storage.objects for select to authenticated
    using (
        bucket_id = 'study-resources'
        and name ~ ('^contributions/' || (select auth.uid())::text || '/[0-9a-f-]{36}\.pdf$')
    );

create policy "Submitters can clean up PDFs without a submission"
    on storage.objects for delete to authenticated
    using (
        bucket_id = 'study-resources'
        and name ~ ('^contributions/' || (select auth.uid())::text || '/[0-9a-f-]{36}\.pdf$')
        and not exists (select 1 from public.contributions c where c.storage_path = objects.name)
    );

alter policy "Owner can clean up unlinked PDFs" on storage.objects
    using (
        bucket_id = 'study-resources' and (select public.is_library_owner())
        and name not like 'contributions/%'
        and not exists (select 1 from public.resources where storage_path = objects.name)
    );

create or replace function public.check_library_pdf()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if tg_op = 'UPDATE' then
        if new.storage_path = old.storage_path then return new; end if;
    end if;
    if (
        (split_part(new.storage_path, '/', 1) <> new.subject_id
            or new.storage_path like 'contributions/%') and not exists (
            select 1 from public.contributions c
            where c.storage_path = new.storage_path and c.subject_id = new.subject_id
                and c.status = 'approved' and c.published_resource_id is null
        )
    ) or not exists (
        select 1 from storage.objects
        where bucket_id = 'study-resources' and name = new.storage_path
    ) then
        raise exception 'Upload the PDF for this subject or approve its contribution before publishing.'
            using errcode = '23514';
    end if;
    return new;
end;
$$;

create function public.review_contribution(
    submission_id uuid, approve boolean, reviewed_subject text default null,
    reviewed_kind text default null, reviewed_title text default null,
    reviewed_year smallint default null, reviewed_exam_type text default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
    submission public.contributions%rowtype;
    resource_id uuid;
begin
    if not public.is_library_owner() then
        raise exception 'Owner access required.' using errcode = '42501';
    end if;
    select * into submission from public.contributions where id = submission_id for update;
    if not found or submission.status <> 'pending' then
        raise exception 'This submission is no longer pending.' using errcode = '40001';
    end if;
    if approve is null then
        raise exception 'Choose approve or decline.' using errcode = '22023';
    end if;
    if not approve then
        update public.contributions set status = 'declined', reviewed_at = now(), reviewed_by = auth.uid()
        where id = submission_id;
        return;
    end if;
    perform 1 from public.subjects where id = reviewed_subject and archived_at is null for share;
    if not found then
        raise exception 'Choose an active subject before publishing.' using errcode = '23514';
    end if;
    update public.contributions set status = 'approved', reviewed_at = now(), reviewed_by = auth.uid(),
        subject_id = reviewed_subject, kind = reviewed_kind, title = trim(reviewed_title),
        exam_year = reviewed_year, exam_type = reviewed_exam_type
    where id = submission_id;
    insert into public.resources (subject_id, kind, title, exam_year, exam_type, storage_path)
    values (reviewed_subject, reviewed_kind, trim(reviewed_title), reviewed_year, reviewed_exam_type, submission.storage_path)
    returning id into resource_id;
    update public.contributions set published_resource_id = resource_id where id = submission_id;
end;
$$;

revoke all on function public.review_contribution(uuid, boolean, text, text, text, smallint, text)
    from public, anon, authenticated;
grant execute on function public.review_contribution(uuid, boolean, text, text, text, smallint, text)
    to authenticated;

commit;
