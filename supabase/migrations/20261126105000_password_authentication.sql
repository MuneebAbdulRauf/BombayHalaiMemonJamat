create table public.password_change_requirements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  must_change_password boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.password_change_requirements enable row level security;

create policy "Users can view their own password change requirement"
  on public.password_change_requirements for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_jamat_admin()));

create policy "Admins can manage password change requirements"
  on public.password_change_requirements for all to authenticated
  using ((select public.is_jamat_admin()))
  with check ((select public.is_jamat_admin()));

grant select, insert, update, delete on public.password_change_requirements to authenticated;

create or replace function public.must_change_password()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select requirement.must_change_password
      from public.password_change_requirements requirement
      where requirement.user_id = (select auth.uid())
    ),
    true
  );
$$;

revoke all on function public.must_change_password() from public;
grant execute on function public.must_change_password() to authenticated;
grant all on public.password_change_requirements to service_role;

drop policy if exists "Applicants can create registration requests"
  on public.registration_requests;
revoke insert on public.registration_requests from authenticated;
