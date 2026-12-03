-- Store per-member password hashes privately (server-only access via service_role),
-- residential city (Karachi / Lahore), and grandfather alive/deceased/replaced status.

alter table public.members
  add column if not exists residence_city text,
  add column if not exists is_grandfather_alive boolean,
  add column if not exists grandfather_membership_replaced boolean not null default false,
  add column if not exists grandfather_replaced_member_number text;

alter table public.registration_requests
  add column if not exists residence_city text,
  add column if not exists is_grandfather_alive boolean,
  add column if not exists grandfather_membership_replaced boolean not null default false;

create table if not exists public.member_credentials (
  member_id uuid primary key references public.members(id) on delete cascade,
  password_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.member_credentials enable row level security;

revoke all on public.member_credentials from anon, authenticated, public;
grant all on public.member_credentials to service_role;
