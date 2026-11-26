create extension if not exists pgcrypto;

create sequence if not exists public.member_number_seq start with 1;

create table public.members (
  id uuid primary key default gen_random_uuid(),
  member_number text not null unique,
  given_name text not null,
  family_name text not null,
  gender text check (gender in ('male', 'female', 'other')),
  date_of_birth date,
  date_of_death date,
  city text,
  check (member_number = btrim(member_number) and member_number <> ''),
  created_at timestamptz not null default now()
);

create unique index members_member_number_case_insensitive_unique
  on public.members (lower(member_number));

create table public.member_contacts (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  phone_e164 text not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  unique (member_id, phone_e164)
);

create unique index member_contacts_one_primary_per_member
  on public.member_contacts(member_id)
  where is_primary;

create table public.family_relationships (
  id uuid primary key default gen_random_uuid(),
  parent_member_id uuid not null references public.members(id) on delete cascade,
  child_member_id uuid not null references public.members(id) on delete cascade,
  relationship_type text not null check (relationship_type in ('father', 'mother', 'parent')),
  created_at timestamptz not null default now(),
  check (parent_member_id <> child_member_id),
  unique (parent_member_id, child_member_id)
);

create table public.jamat_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.registration_requests (
  id uuid primary key default gen_random_uuid(),
  applicant_user_id uuid not null references auth.users(id) on delete cascade,
  applicant_phone_e164 text not null,
  given_name text not null,
  family_name text not null,
  father_member_number text,
  mother_member_number text,
  date_of_birth date,
  city text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_member_id uuid references public.members(id),
  created_at timestamptz not null default now()
);

create unique index one_pending_registration_per_user
  on public.registration_requests(applicant_user_id)
  where status = 'pending';

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  category text not null check (category in ('announcement', 'opportunity', 'event')),
  published boolean not null default false,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_jamat_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.jamat_admins
    where user_id = (select auth.uid())
  );
$$;

create or replace function public.my_member_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select mc.member_id
  from public.member_contacts mc
  where mc.phone_e164 = (select auth.jwt() ->> 'phone')
  order by mc.is_primary desc, mc.created_at
  limit 1;
$$;

create or replace function public.is_member_in_my_family(target_member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with recursive family(member_id, visited) as (
    select mc.member_id, array[mc.member_id]
    from public.member_contacts mc
    where mc.phone_e164 = (select auth.jwt() ->> 'phone')

    union all

    select
      case
        when fr.child_member_id = family.member_id then fr.parent_member_id
        else fr.child_member_id
      end,
      family.visited || case
        when fr.child_member_id = family.member_id then fr.parent_member_id
        else fr.child_member_id
      end
    from family
    join public.family_relationships fr
      on fr.child_member_id = family.member_id
      or fr.parent_member_id = family.member_id
    where not (
      case
        when fr.child_member_id = family.member_id then fr.parent_member_id
        else fr.child_member_id
      end
    ) = any(family.visited)
  )
  select exists (
    select 1
    from family
    where family.member_id = target_member_id
  );
$$;

create or replace function public.approve_registration_request(request_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  application public.registration_requests%rowtype;
  new_member_id uuid;
  new_member_number text;
  parent_id uuid;
begin
  if not public.is_jamat_admin() then
    raise exception 'Administrator access required';
  end if;

  select *
    into application
    from public.registration_requests
    where id = request_id
    for update;

  if not found or application.status <> 'pending' then
    raise exception 'Pending registration request not found';
  end if;

  new_member_number := 'BHM-' || lpad(nextval('public.member_number_seq')::text, 6, '0');

  insert into public.members (
    member_number, given_name, family_name, date_of_birth, city
  )
  values (
    new_member_number,
    application.given_name,
    application.family_name,
    application.date_of_birth,
    application.city
  )
  returning id into new_member_id;

  insert into public.member_contacts (member_id, phone_e164, is_primary)
  values (new_member_id, application.applicant_phone_e164, true);

  if application.father_member_number is not null then
    select id into parent_id
    from public.members
    where member_number = application.father_member_number;

    if parent_id is null then
      raise exception 'The selected father member number was not found';
    end if;

    insert into public.family_relationships (
      parent_member_id, child_member_id, relationship_type
    )
    values (parent_id, new_member_id, 'father');
  end if;

  if application.mother_member_number is not null then
    select id into parent_id
    from public.members
    where member_number = application.mother_member_number;

    if parent_id is null then
      raise exception 'The selected mother member number was not found';
    end if;

    insert into public.family_relationships (
      parent_member_id, child_member_id, relationship_type
    )
    values (parent_id, new_member_id, 'mother');
  end if;

  update public.registration_requests
  set status = 'approved', created_member_id = new_member_id
  where id = application.id;

  return new_member_number;
end;
$$;

alter table public.members enable row level security;
alter table public.member_contacts enable row level security;
alter table public.family_relationships enable row level security;
alter table public.jamat_admins enable row level security;
alter table public.registration_requests enable row level security;
alter table public.community_posts enable row level security;

create policy "Members can view their connected family"
  on public.members for select to authenticated
  using (
    (select public.is_member_in_my_family(id))
    or (select public.is_jamat_admin())
  );
create policy "Admins can manage members"
  on public.members for all to authenticated
  using ((select public.is_jamat_admin()))
  with check ((select public.is_jamat_admin()));

create policy "Members can view only their own contact"
  on public.member_contacts for select to authenticated
  using (
    phone_e164 = (select auth.jwt() ->> 'phone')
    or (select public.is_jamat_admin())
  );
create policy "Admins can manage contacts"
  on public.member_contacts for all to authenticated
  using ((select public.is_jamat_admin()))
  with check ((select public.is_jamat_admin()));

create policy "Members can view family relationships"
  on public.family_relationships for select to authenticated
  using (
    (select public.is_member_in_my_family(parent_member_id))
    or (select public.is_member_in_my_family(child_member_id))
    or (select public.is_jamat_admin())
  );
create policy "Admins can manage family relationships"
  on public.family_relationships for all to authenticated
  using ((select public.is_jamat_admin()))
  with check ((select public.is_jamat_admin()));

create policy "Admins can view their own admin record"
  on public.jamat_admins for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Applicants can create registration requests"
  on public.registration_requests for insert to authenticated
  with check (
    applicant_user_id = (select auth.uid())
    and applicant_phone_e164 = (select auth.jwt() ->> 'phone')
    and status = 'pending'
    and created_member_id is null
  );
create policy "Applicants and admins can view registration requests"
  on public.registration_requests for select to authenticated
  using (
    applicant_user_id = (select auth.uid())
    or (select public.is_jamat_admin())
  );
create policy "Admins can update registration requests"
  on public.registration_requests for update to authenticated
  using ((select public.is_jamat_admin()))
  with check ((select public.is_jamat_admin()));

create policy "Verified members can view published posts"
  on public.community_posts for select to authenticated
  using (
    published
    and (
      (select public.my_member_id()) is not null
      or (select public.is_jamat_admin())
    )
  );
create policy "Admins can manage community posts"
  on public.community_posts for all to authenticated
  using ((select public.is_jamat_admin()))
  with check ((select public.is_jamat_admin()));

revoke all on function public.approve_registration_request(uuid) from public;
grant execute on function public.is_jamat_admin() to authenticated;
grant execute on function public.my_member_id() to authenticated;
grant execute on function public.is_member_in_my_family(uuid) to authenticated;
grant execute on function public.approve_registration_request(uuid) to authenticated;

grant usage on schema public to anon, authenticated;
grant usage on schema public to service_role;
grant all on public.members, public.member_contacts, public.family_relationships,
  public.jamat_admins, public.registration_requests, public.community_posts
  to service_role;
grant select, insert, update, delete on public.members to authenticated;
grant select, insert, update, delete on public.member_contacts to authenticated;
grant select, insert, update, delete on public.family_relationships to authenticated;
grant select on public.jamat_admins to authenticated;
grant select, insert, update on public.registration_requests to authenticated;
grant select, insert, update, delete on public.community_posts to authenticated;
