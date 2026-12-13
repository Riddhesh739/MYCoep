create table public.student_profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    mis_id text not null unique check (mis_id ~ '^[A-Z0-9-]{3,32}$'),
    registered_at timestamptz not null default now()
);

alter table public.student_profiles enable row level security;
revoke all on public.student_profiles from public, anon, authenticated;
grant select on public.student_profiles to authenticated;
grant insert (user_id, mis_id) on public.student_profiles to authenticated;

create policy "Students can read their own profile"
    on public.student_profiles for select to authenticated
    using ((select auth.uid()) = user_id);

create policy "Students can register their own profile"
    on public.student_profiles for insert to authenticated
    with check (
        (select auth.uid()) = user_id
        and (select auth.jwt() -> 'app_metadata' ->> 'provider') = 'google'
    );
