-- Phase 1 member intake & directory update fields:
-- Education, Profession, Marital Status, # of Dependents, Home Address, Location (Karachi Area),
-- and Jamat membership flag on both public.members and public.registration_requests.

alter table public.members
  add column if not exists education text,
  add column if not exists profession text,
  add column if not exists marital_status text,
  add column if not exists dependents_count integer,
  add column if not exists home_address text,
  add column if not exists location text,
  add column if not exists is_jamat_member boolean not null default false;

alter table public.registration_requests
  add column if not exists education text,
  add column if not exists profession text,
  add column if not exists marital_status text,
  add column if not exists dependents_count integer,
  add column if not exists home_address text,
  add column if not exists location text;

create index if not exists members_location_idx
  on public.members (location)
  where location is not null;
