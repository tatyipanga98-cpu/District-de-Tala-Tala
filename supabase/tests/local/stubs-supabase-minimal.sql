do $$ begin if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if; end $$;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
grant usage on schema auth to authenticated;
create table public.communities (id uuid primary key default gen_random_uuid(), slug text unique, name text not null);
insert into public.communities (slug, name) values
 ('makambo-1','Makambo 1'),('makambo-2','Makambo 2'),('regne','Règne'),('revelation','Révélation'),
 ('source-de-vie','Source de vie'),('tala-tala-1','Tala-Tala 1'),('tala-tala-2','Tala-Tala 2'),('temps','Temps');
grant usage on schema public to anon, authenticated;
alter table public.communities enable row level security; -- aligné sur la production (aucune politique)
grant select on public.communities to anon, authenticated;
insert into auth.users (id,email) values
 ('11111111-1111-1111-1111-111111111111','rc-a@test.invalid'),
 ('22222222-2222-2222-2222-222222222222','rc-b@test.invalid'),
 ('33333333-3333-3333-3333-333333333333','sans-role@test.invalid');
