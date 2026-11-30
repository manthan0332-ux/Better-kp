create type public.attendance_status as enum ('unmarked', 'present', 'absent', 'cancelled');

create table public.student_settings (
  student_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  target_pct integer not null default 85 check (target_pct between 1 and 100)
);

create table public.terms (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 100),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  unique (student_id, id)
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  term_id uuid not null,
  code text not null check (length(btrim(code)) between 1 and 32),
  name text not null check (length(btrim(name)) between 1 and 100),
  unique (student_id, id),
  unique (student_id, term_id, code),
  foreign key (student_id, term_id) references public.terms(student_id, id) on delete cascade
);

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject_id uuid not null,
  starts_at timestamptz not null,
  status public.attendance_status not null default 'unmarked',
  foreign key (student_id, subject_id) references public.subjects(student_id, id) on delete cascade,
  unique (student_id, subject_id, starts_at)
);

do $$
declare table_name text;
begin
  foreach table_name in array array['student_settings', 'terms', 'subjects', 'class_sessions'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert on public.%I to authenticated', table_name);
    execute format('create policy student_select on public.%I for select to authenticated using (student_id = (select auth.uid()))', table_name);
    execute format('create policy student_insert on public.%I for insert to authenticated with check (student_id = (select auth.uid()))', table_name);
    execute format('create policy student_update on public.%I for update to authenticated using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()))', table_name);
  end loop;
end $$;

grant update (target_pct) on public.student_settings to authenticated;
grant update (status) on public.class_sessions to authenticated;
