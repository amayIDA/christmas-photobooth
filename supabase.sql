-- Run once in Supabase: SQL Editor > New query > Run
create table if not exists public.santa_recruits (
  id uuid primary key,
  recruit_id text not null,
  name text not null,
  email text,
  phone text,
  consent boolean not null default false,
  photo_url text,
  created_at timestamptz not null default now()
);
-- No policies on purpose: only the secret key used by the booth server can read or write.
alter table public.santa_recruits enable row level security;

-- Public bucket so a guest's phone can open the photo from the QR code.
insert into storage.buckets (id, name, public)
values ('santa-passes', 'santa-passes', true)
on conflict (id) do nothing;
