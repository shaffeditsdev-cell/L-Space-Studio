-- L-Space Studio: run once in your Supabase project (Dashboard > SQL Editor > New query > Run).
--
-- One table holds the backend's documents (accounts, sessions, studio data, shares, announcements).
-- Row-level security is ON with NO policies, so the publishable/anon key and signed-in Supabase users
-- can read or write nothing. Only the backend, using the secret key, can reach it.
-- Files go in private Storage buckets "shared" and "uploads", which the backend creates on first start.

create table if not exists public.lspace_documents (
  key        text primary key,
  value      jsonb       not null,
  updated_at timestamptz not null default now()
);

alter table public.lspace_documents enable row level security;

-- Make sure the public roles have no direct access, even if defaults change later.
revoke all on table public.lspace_documents from anon, authenticated;

-- The backend's secret key acts as service_role. Newer projects do not grant it new tables automatically.
grant select, insert, update, delete on table public.lspace_documents to service_role;
