-- Bootstrap LOCAL descartável para testes da migration 20261219120000.
-- Não é migration de produção. Host: 127.0.0.1.

create extension if not exists pgcrypto;

do $$
begin
	if not exists (select 1 from pg_roles where rolname = 'anon') then
		create role anon nologin;
	end if;
	if not exists (select 1 from pg_roles where rolname = 'authenticated') then
		create role authenticated nologin;
	end if;
	if not exists (select 1 from pg_roles where rolname = 'service_role') then
		create role service_role nologin bypassrls;
	end if;
end $$;

grant usage on schema public to anon, authenticated, service_role;

create schema if not exists auth;
create table if not exists auth.users (
	id uuid primary key,
	email text,
	email_confirmed_at timestamptz,
	deleted_at timestamptz,
	created_at timestamptz default now(),
	last_sign_in_at timestamptz,
	raw_user_meta_data jsonb not null default '{}'::jsonb
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
	select nullif(
		coalesce(
			nullif(current_setting('request.jwt.claim.sub', true), ''),
			nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
		),
		''
	)::uuid;
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Réplica mínima de campaigns e memberships com RLS de leitura de membro
create table public.campaigns (
	id uuid primary key default gen_random_uuid(),
	owner_id uuid not null references auth.users(id) on delete cascade,
	name text not null default '',
	updated_at timestamptz not null default now()
);
alter table public.campaigns enable row level security;
revoke all on table public.campaigns from anon, authenticated;
grant select on table public.campaigns to authenticated;
grant all on table public.campaigns to service_role;

create table public.memberships (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns(id) on delete cascade,
	user_id uuid not null references auth.users(id) on delete cascade,
	role text not null default 'viewer' check (role in ('owner', 'editor', 'viewer')),
	unique (campaign_id, user_id)
);
alter table public.memberships enable row level security;
revoke all on table public.memberships from anon, authenticated;
grant select on table public.memberships to authenticated;
grant all on table public.memberships to service_role;

create policy "Campaign members read campaigns"
	on public.campaigns for select
	to authenticated
	using (
		owner_id = (select auth.uid())
		or exists (
			select 1 from public.memberships m
			where m.campaign_id = campaigns.id
				and m.user_id = (select auth.uid())
		)
	);

create policy "Members read own memberships"
	on public.memberships for select
	to authenticated
	using (user_id = (select auth.uid()));

-- Réplica exata das tabelas de piloto (0037 e 0040)
create table public.ia_mesa_pilot_campaigns (
	campaign_id uuid primary key references public.campaigns(id) on delete cascade,
	created_at timestamptz not null default now()
);
alter table public.ia_mesa_pilot_campaigns enable row level security;
revoke all on table public.ia_mesa_pilot_campaigns from anon, authenticated;
grant select on table public.ia_mesa_pilot_campaigns to authenticated;
grant all on table public.ia_mesa_pilot_campaigns to service_role;

create policy "Campaign members can view ia mesa pilot"
	on public.ia_mesa_pilot_campaigns for select
	to authenticated
	using (
		exists (
			select 1 from public.campaigns c
			where c.id = ia_mesa_pilot_campaigns.campaign_id
		)
	);

create table public.campaign_library_pilot_campaigns (
	campaign_id uuid primary key references public.campaigns(id) on delete cascade,
	created_at timestamptz not null default now()
);
alter table public.campaign_library_pilot_campaigns enable row level security;
revoke all on table public.campaign_library_pilot_campaigns from anon, authenticated;
grant select on table public.campaign_library_pilot_campaigns to authenticated;
grant all on table public.campaign_library_pilot_campaigns to service_role;

create policy "Campaign members can view library pilot"
	on public.campaign_library_pilot_campaigns for select
	to authenticated
	using (
		exists (
			select 1 from public.campaigns c
			where c.id = campaign_library_pilot_campaigns.campaign_id
		)
	);

-- Réplica exata de user_plans (0002 + 0084) e storage_objects + storage_sync_user_plan (0083 + 0084)
create table public.user_plans (
	user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
	plan text not null default 'free' check (plan in ('free', 'pro')),
	storage_used_bytes bigint not null default 0,
	stripe_customer_id text,
	stripe_subscription_id text,
	subscription_status text,
	current_period_end timestamptz,
	over_limit_since timestamptz,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);
alter table public.user_plans enable row level security;
revoke all on table public.user_plans from anon, authenticated;
grant select on table public.user_plans to authenticated;
grant all on table public.user_plans to service_role;

create policy "Users read own plan"
	on public.user_plans for select
	to authenticated
	using (user_id = (select auth.uid()));

create table public.storage_objects (
	id uuid primary key default gen_random_uuid(),
	owner_id uuid not null references auth.users(id) on delete cascade,
	size_bytes bigint not null default 0
);

create or replace function public.storage_limit(p_plan text)
returns bigint
language sql
immutable
security definer
set search_path = public
as $$
	select case when p_plan = 'pro' then 10000000000::bigint else 100000000::bigint end;
$$;
revoke all on function public.storage_limit(text) from public, anon;
grant execute on function public.storage_limit(text) to authenticated, service_role;

create or replace function private.storage_used(p_owner uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
	select coalesce(sum(o.size_bytes), 0)::bigint
	from public.storage_objects o
	where o.owner_id = p_owner;
$$;
revoke all on function private.storage_used(uuid) from public, anon, authenticated;

create or replace function private.storage_plan(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
	select coalesce((select up.plan from public.user_plans up where up.user_id = p_user), 'free');
$$;
revoke all on function private.storage_plan(uuid) from public, anon, authenticated;

create or replace function private.storage_sync_user_plan(p_owner uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
	v_used bigint;
	v_limit bigint;
begin
	if p_owner is null then
		return;
	end if;
	v_used := private.storage_used(p_owner);
	v_limit := public.storage_limit(private.storage_plan(p_owner));

	insert into public.user_plans (user_id, storage_used_bytes, over_limit_since)
	values (p_owner, v_used, case when v_used > v_limit then now() end)
	on conflict (user_id) do update
	set storage_used_bytes = excluded.storage_used_bytes,
		over_limit_since = case
			when excluded.storage_used_bytes > v_limit
				then coalesce(public.user_plans.over_limit_since, now())
			else null
		end;
end;
$$;
revoke all on function private.storage_sync_user_plan(uuid) from public, anon, authenticated;
