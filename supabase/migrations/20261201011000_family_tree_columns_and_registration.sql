-- Update members and registration_requests tables to support hierarchical family codes,
-- registration/card numbers, father/grandfather lineage, and father alive/replaced status.

alter table public.members
  add column if not exists family_code text,
  add column if not exists reg_no text,
  add column if not exists card_no text,
  add column if not exists father_name text,
  add column if not exists grandfather_name text,
  add column if not exists father_member_number text,
  add column if not exists grandfather_member_number text,
  add column if not exists is_alive boolean not null default true,
  add column if not exists replaced_member_number text;

-- Allow child/uncarded family members to exist in the tree without a membership number yet,
-- and allow inherited/replaced membership numbers without breaking uniqueness on distinct active cards.
alter table public.members
  alter column member_number drop not null;

alter table public.members
  drop constraint if exists members_member_number_check;

alter table public.members
  drop constraint if exists members_member_number_key;

drop index if exists public.members_member_number_case_insensitive_unique;

create index if not exists members_member_number_lookup_idx
  on public.members (lower(member_number))
  where member_number is not null;

create index if not exists members_family_code_idx
  on public.members (family_code)
  where family_code is not null;

create index if not exists members_reg_card_idx
  on public.members (reg_no, card_no)
  where reg_no is not null;

alter table public.registration_requests
  alter column applicant_user_id drop not null,
  alter column applicant_phone_e164 drop not null;

alter table public.registration_requests
  add column if not exists reg_no text,
  add column if not exists card_no text,
  add column if not exists membership_number text,
  add column if not exists is_self_member boolean not null default false,
  add column if not exists is_father_member boolean not null default false,
  add column if not exists father_name text,
  add column if not exists is_father_alive boolean,
  add column if not exists father_membership_replaced boolean not null default false,
  add column if not exists is_grandfather_member boolean not null default false,
  add column if not exists grandfather_name text,
  add column if not exists grandfather_member_number text;

-- Backfill Reg. No. and Card. No. from standard "<reg>-<card>-<native_place>" member numbers
update public.members
set
  reg_no = coalesce(reg_no, split_part(member_number, '-', 1)),
  card_no = coalesce(card_no, split_part(member_number, '-', 2))
where member_number ~ '^[0-9]+-[0-9]+-.+$'
  and (reg_no is null or card_no is null);

-- Backfill family_relationships from father_member_number when both parent and child exist in members
insert into public.family_relationships (parent_member_id, child_member_id, relationship_type)
select parent.id, child.id, 'father'
from public.members child
join public.members parent
  on lower(parent.member_number) = lower(child.father_member_number)
where child.father_member_number is not null
  and parent.id <> child.id
on conflict (parent_member_id, child_member_id) do nothing;

