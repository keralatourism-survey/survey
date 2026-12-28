-- Survey portal storage. Only the "portal" Edge Function reads or writes these tables.
create schema if not exists portal;
revoke all on schema portal from public;

create table portal.surveys (id text primary key, doc text not null);
create table portal.responses (
  id text primary key,
  sid text not null references portal.surveys(id) on delete cascade,
  doc text not null
);
create index responses_sid on portal.responses(sid);
-- Staff who may open the admin portal. Signing up is not enough: a row must be added here.
create table portal.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create table portal.hits (key text primary key, n int not null, until timestamptz not null);

-- No policies on purpose: the public API roles can never see visitor data.
alter table portal.surveys enable row level security;
alter table portal.responses enable row level security;
alter table portal.admins enable row level security;
alter table portal.hits enable row level security;
