-- =============================================================================
-- Migration 20261219120000: Painel Super-Admin e papel de Admin da Plataforma
-- =============================================================================
-- NÃO APLICADA em produção. Aplicar no banco real somente após revisão humana
-- (Chefe + Luiz) e autorização explícita do Luiz.
-- Rollback: supabase/rollbacks/20261219120000_platform_admin_console.down.sql
-- Testes:   scripts/test-platform-admin-local.sh
--
-- Objetos criados:
--   1. public.platform_admins (RLS ligada e forçada, sem policies, REVOKE ALL)
--   2. public.platform_admin_audit_log (RLS ligada e forçada, sem policies, REVOKE ALL)
--   3. private.is_super_admin(), private.is_platform_admin(), private.mask_email()
--   4. 9 RPCs públicas SECURITY DEFINER (SET search_path = ''):
--      - public.get_my_admin_capabilities()
--      - public.admin_list_platform_admins()
--      - public.admin_grant_platform_admin(text, text)
--      - public.admin_revoke_platform_admin(uuid)
--      - public.admin_list_pilot_campaigns(text, int)
--      - public.admin_set_campaign_pilot(uuid, text, boolean)
--      - public.admin_lookup_user_plan(text)
--      - public.admin_set_user_plan(text, text, text)
--      - public.admin_list_audit_log(int)
--
-- Não altera policies nem grants existentes de user_plans,
-- ia_mesa_pilot_campaigns ou campaign_library_pilot_campaigns.
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ── 1. Tabelas administrativas ──────────────────────────────────────────────

create table if not exists public.platform_admins (
	user_id uuid primary key references auth.users(id) on delete cascade,
	granted_by uuid not null references auth.users(id),
	granted_at timestamptz not null default now(),
	note text
);

alter table public.platform_admins enable row level security;
alter table public.platform_admins force row level security;
revoke all on table public.platform_admins from public, anon, authenticated;
grant all on table public.platform_admins to service_role;

create table if not exists public.platform_admin_audit_log (
	id uuid primary key default gen_random_uuid(),
	actor_id uuid not null references auth.users(id),
	action text not null check (
		action in (
			'grant_admin',
			'revoke_admin',
			'enable_ia_pilot',
			'disable_ia_pilot',
			'enable_library_pilot',
			'disable_library_pilot',
			'set_user_plan'
		)
	),
	target_user_id uuid references auth.users(id) on delete set null,
	target_campaign_id uuid references public.campaigns(id) on delete set null,
	metadata jsonb not null default '{}'::jsonb,
	created_at timestamptz not null default now()
);

create index if not exists platform_admin_audit_log_created_at_idx
	on public.platform_admin_audit_log (created_at desc);

alter table public.platform_admin_audit_log enable row level security;
alter table public.platform_admin_audit_log force row level security;
revoke all on table public.platform_admin_audit_log from public, anon, authenticated;
grant all on table public.platform_admin_audit_log to service_role;

-- ── 2. Funções internas (schema private) ────────────────────────────────────

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select
		auth.uid() = '0f08efef-f3c0-443b-885c-617aa5066022'::uuid
		and exists (
			select 1
			from auth.users u
			where u.id = auth.uid()
				and u.id = '0f08efef-f3c0-443b-885c-617aa5066022'::uuid
				and lower(u.email) = 'garbasneto@gmail.com'
				and u.email_confirmed_at is not null
				and u.deleted_at is null
		);
$$;

revoke all on function private.is_super_admin() from public, anon, authenticated;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select
		private.is_super_admin()
		or (
			auth.uid() is not null
			and exists (
				select 1
				from public.platform_admins pa
				join auth.users u on u.id = pa.user_id
				where pa.user_id = auth.uid()
					and u.email_confirmed_at is not null
					and u.deleted_at is null
			)
		);
$$;

revoke all on function private.is_platform_admin() from public, anon, authenticated;

create or replace function private.mask_email(
	p_email text,
	p_fallback_id uuid default null
)
returns text
language plpgsql
immutable
security definer
set search_path = ''
as $$
declare
	v_email text;
	v_at integer;
	v_local text;
	v_domain text;
	v_uid text;
begin
	v_email := lower(btrim(coalesce(p_email, '')));
	v_at := position('@' in v_email);

	if v_at > 1 and v_at < length(v_email) then
		v_local := left(v_email, v_at - 1);
		v_domain := substring(v_email from v_at + 1);
		return left(v_local, 1) || '***@' || v_domain;
	end if;

	if p_fallback_id is not null then
		v_uid := p_fallback_id::text;
		return left(v_uid, 6) || '...' || right(v_uid, 4);
	end if;

	return '***';
end;
$$;

revoke all on function private.mask_email(text, uuid) from public, anon, authenticated;

-- ── 3. RPCs públicas ────────────────────────────────────────────────────────

create or replace function public.get_my_admin_capabilities()
returns table (
	is_super_admin boolean,
	is_platform_admin boolean
)
language sql
stable
security definer
set search_path = ''
as $$
	select
		coalesce(private.is_super_admin(), false) as is_super_admin,
		coalesce(private.is_platform_admin(), false) as is_platform_admin;
$$;

revoke all on function public.get_my_admin_capabilities() from public, anon;
grant execute on function public.get_my_admin_capabilities() to authenticated;

-- ── 3a. RPCs exclusivas do Super-Admin ──────────────────────────────────────

create or replace function public.admin_list_platform_admins()
returns table (
	user_id uuid,
	email text,
	granted_by uuid,
	granted_by_email text,
	granted_at timestamptz,
	note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
	if not coalesce(private.is_super_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	return query
	select
		pa.user_id,
		u.email::text as email,
		pa.granted_by,
		gb.email::text as granted_by_email,
		pa.granted_at,
		pa.note
	from public.platform_admins pa
	join auth.users u on u.id = pa.user_id
	left join auth.users gb on gb.id = pa.granted_by
	order by pa.granted_at desc, pa.user_id asc;
end;
$$;

revoke all on function public.admin_list_platform_admins() from public, anon;
grant execute on function public.admin_list_platform_admins() to authenticated;

create or replace function public.admin_grant_platform_admin(
	p_email text,
	p_note text default null
)
returns table (
	user_id uuid,
	email text,
	already_admin boolean,
	granted_at timestamptz,
	note text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
	v_email text;
	v_note text;
	v_target_id uuid;
	v_target_email text;
	v_granted_at timestamptz;
	v_saved_note text;
begin
	if not coalesce(private.is_super_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_email := lower(btrim(coalesce(p_email, '')));
	v_note := nullif(btrim(coalesce(p_note, '')), '');

	if v_email = '' or position('@' in v_email) <= 1 then
		raise exception 'Informe um e-mail válido.' using errcode = '22023';
	end if;

	select u.id, u.email::text
	into v_target_id, v_target_email
	from auth.users u
	where lower(u.email) = v_email
		and u.deleted_at is null
		and u.email_confirmed_at is not null
	limit 1;

	if v_target_id is null then
		raise exception 'Conta não encontrada ou com e-mail ainda não confirmado.'
			using errcode = 'P0002';
	end if;

	if v_target_id = '0f08efef-f3c0-443b-885c-617aa5066022'::uuid then
		return query
		select v_target_id, v_target_email, true, null::timestamptz, null::text;
		return;
	end if;

	insert into public.platform_admins (user_id, granted_by, note)
	values (v_target_id, auth.uid(), v_note)
	on conflict on constraint platform_admins_pkey do nothing
	returning public.platform_admins.granted_at, public.platform_admins.note
	into v_granted_at, v_saved_note;

	if found then
		insert into public.platform_admin_audit_log (
			actor_id,
			action,
			target_user_id,
			metadata
		)
		values (
			auth.uid(),
			'grant_admin',
			v_target_id,
			jsonb_strip_nulls(jsonb_build_object('note', v_saved_note))
		);

		return query
		select v_target_id, v_target_email, false, v_granted_at, v_saved_note;
	else
		select pa.granted_at, pa.note
		into v_granted_at, v_saved_note
		from public.platform_admins pa
		where pa.user_id = v_target_id;

		return query
		select v_target_id, v_target_email, true, v_granted_at, v_saved_note;
	end if;
end;
$$;

revoke all on function public.admin_grant_platform_admin(text, text) from public, anon;
grant execute on function public.admin_grant_platform_admin(text, text) to authenticated;

create or replace function public.admin_revoke_platform_admin(
	p_user_id uuid
)
returns table (
	user_id uuid,
	revoked boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
	if not coalesce(private.is_super_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	if p_user_id is null then
		raise exception 'Usuário inválido.' using errcode = '22023';
	end if;

	if p_user_id = auth.uid()
		or p_user_id = '0f08efef-f3c0-443b-885c-617aa5066022'::uuid
	then
		raise exception 'O Super-Admin não pode revogar o próprio acesso.'
			using errcode = '42501';
	end if;

	delete from public.platform_admins pa
	where pa.user_id = p_user_id;

	if found then
		insert into public.platform_admin_audit_log (
			actor_id,
			action,
			target_user_id,
			metadata
		)
		values (
			auth.uid(),
			'revoke_admin',
			p_user_id,
			'{}'::jsonb
		);

		return query select p_user_id, true;
	else
		return query select p_user_id, false;
	end if;
end;
$$;

revoke all on function public.admin_revoke_platform_admin(uuid) from public, anon;
grant execute on function public.admin_revoke_platform_admin(uuid) to authenticated;

-- ── 3b. RPCs de Admin da Plataforma + Super-Admin ───────────────────────────

create or replace function public.admin_list_pilot_campaigns(
	p_search text default null,
	p_limit integer default 50
)
returns table (
	campaign_id uuid,
	campaign_name text,
	owner_id uuid,
	owner_masked text,
	ia_mesa_enabled boolean,
	library_enabled boolean,
	updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	v_search text;
	v_limit integer;
begin
	if not coalesce(private.is_platform_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_search := nullif(btrim(coalesce(p_search, '')), '');
	v_limit := greatest(1, least(coalesce(p_limit, 50), 100));

	return query
	select
		c.id as campaign_id,
		c.name as campaign_name,
		c.owner_id,
		private.mask_email(u.email::text, c.owner_id) as owner_masked,
		(ia.campaign_id is not null) as ia_mesa_enabled,
		(lib.campaign_id is not null) as library_enabled,
		c.updated_at
	from public.campaigns c
	left join auth.users u on u.id = c.owner_id
	left join public.ia_mesa_pilot_campaigns ia on ia.campaign_id = c.id
	left join public.campaign_library_pilot_campaigns lib on lib.campaign_id = c.id
	where (
		v_search is null
		or c.id::text ilike '%' || v_search || '%'
		or c.name ilike '%' || v_search || '%'
		or c.owner_id::text = lower(v_search)
		or lower(u.email) = lower(v_search)
	)
	order by
		(ia.campaign_id is not null or lib.campaign_id is not null) desc,
		c.updated_at desc,
		c.id asc
	limit v_limit;
end;
$$;

revoke all on function public.admin_list_pilot_campaigns(text, integer) from public, anon;
grant execute on function public.admin_list_pilot_campaigns(text, integer) to authenticated;

create or replace function public.admin_set_campaign_pilot(
	p_campaign_id uuid,
	p_pilot text,
	p_enabled boolean
)
returns table (
	campaign_id uuid,
	pilot text,
	enabled boolean,
	changed boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
	v_pilot text;
	v_changed boolean := false;
	v_action text;
begin
	if not coalesce(private.is_platform_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_pilot := lower(btrim(coalesce(p_pilot, '')));

	if p_campaign_id is null then
		raise exception 'Campanha inválida.' using errcode = '22023';
	end if;

	if v_pilot not in ('ia_mesa', 'library') then
		raise exception 'Piloto inválido. Use ia_mesa ou library.'
			using errcode = '22023';
	end if;

	if p_enabled is null then
		raise exception 'Estado inválido.' using errcode = '22023';
	end if;

	if not exists (
		select 1 from public.campaigns c where c.id = p_campaign_id
	) then
		raise exception 'Campanha não encontrada.' using errcode = 'P0002';
	end if;

	if v_pilot = 'ia_mesa' then
		if p_enabled then
			insert into public.ia_mesa_pilot_campaigns (campaign_id)
			values (p_campaign_id)
			on conflict on constraint ia_mesa_pilot_campaigns_pkey do nothing;
			v_changed := found;
			v_action := 'enable_ia_pilot';
		else
			delete from public.ia_mesa_pilot_campaigns ia
			where ia.campaign_id = p_campaign_id;
			v_changed := found;
			v_action := 'disable_ia_pilot';
		end if;
	else
		if p_enabled then
			insert into public.campaign_library_pilot_campaigns (campaign_id)
			values (p_campaign_id)
			on conflict on constraint campaign_library_pilot_campaigns_pkey do nothing;
			v_changed := found;
			v_action := 'enable_library_pilot';
		else
			delete from public.campaign_library_pilot_campaigns lib
			where lib.campaign_id = p_campaign_id;
			v_changed := found;
			v_action := 'disable_library_pilot';
		end if;
	end if;

	if v_changed then
		insert into public.platform_admin_audit_log (
			actor_id,
			action,
			target_campaign_id,
			metadata
		)
		values (
			auth.uid(),
			v_action,
			p_campaign_id,
			jsonb_build_object('pilot', v_pilot, 'enabled', p_enabled)
		);
	end if;

	return query select p_campaign_id, v_pilot, p_enabled, v_changed;
end;
$$;

revoke all on function public.admin_set_campaign_pilot(uuid, text, boolean) from public, anon;
grant execute on function public.admin_set_campaign_pilot(uuid, text, boolean) to authenticated;

create or replace function public.admin_lookup_user_plan(
	p_email text
)
returns table (
	user_id uuid,
	email text,
	plan text,
	storage_used_bytes bigint,
	stripe_subscription_id text,
	subscription_status text,
	current_period_end timestamptz,
	over_limit_since timestamptz,
	has_active_stripe boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	v_email text;
begin
	if not coalesce(private.is_platform_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_email := lower(btrim(coalesce(p_email, '')));
	if v_email = '' or position('@' in v_email) <= 1 then
		return;
	end if;

	return query
	select
		u.id as user_id,
		u.email::text as email,
		coalesce(up.plan, 'free') as plan,
		coalesce(up.storage_used_bytes, 0::bigint) as storage_used_bytes,
		up.stripe_subscription_id,
		up.subscription_status,
		up.current_period_end,
		up.over_limit_since,
		(
			up.stripe_subscription_id is not null
			and up.subscription_status in ('active', 'trialing', 'past_due')
		) as has_active_stripe
	from auth.users u
	left join public.user_plans up on up.user_id = u.id
	where lower(u.email) = v_email
		and u.deleted_at is null
		and u.email_confirmed_at is not null
	limit 1;
end;
$$;

revoke all on function public.admin_lookup_user_plan(text) from public, anon;
grant execute on function public.admin_lookup_user_plan(text) to authenticated;

create or replace function public.admin_set_user_plan(
	p_email text,
	p_plan text,
	p_reason text default null
)
returns table (
	user_id uuid,
	email text,
	plan text,
	storage_used_bytes bigint,
	stripe_subscription_id text,
	subscription_status text,
	current_period_end timestamptz,
	over_limit_since timestamptz,
	has_active_stripe boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
	v_email text;
	v_plan text;
	v_reason text;
	v_target_id uuid;
	v_prev_plan text;
begin
	if not coalesce(private.is_platform_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_email := lower(btrim(coalesce(p_email, '')));
	v_plan := lower(btrim(coalesce(p_plan, '')));
	v_reason := nullif(btrim(coalesce(p_reason, '')), '');

	if v_plan not in ('free', 'pro') then
		raise exception 'Plano inválido. Use free ou pro.' using errcode = '22023';
	end if;

	if v_email = '' or position('@' in v_email) <= 1 then
		raise exception 'Informe um e-mail válido.' using errcode = '22023';
	end if;

	select u.id
	into v_target_id
	from auth.users u
	where lower(u.email) = v_email
		and u.deleted_at is null
		and u.email_confirmed_at is not null
	limit 1;

	if v_target_id is null then
		raise exception 'Conta não encontrada ou com e-mail ainda não confirmado.'
			using errcode = 'P0002';
	end if;

	select coalesce(
		(select up.plan from public.user_plans up where up.user_id = v_target_id),
		'free'
	)
	into v_prev_plan;

	insert into public.user_plans (user_id, plan, updated_at)
	values (v_target_id, v_plan, now())
	on conflict on constraint user_plans_pkey do update
	set plan = excluded.plan,
		updated_at = now();

	perform private.storage_sync_user_plan(v_target_id);

	insert into public.platform_admin_audit_log (
		actor_id,
		action,
		target_user_id,
		metadata
	)
	values (
		auth.uid(),
		'set_user_plan',
		v_target_id,
		jsonb_strip_nulls(jsonb_build_object(
			'previous_plan', v_prev_plan,
			'new_plan', v_plan,
			'reason', v_reason
		))
	);

	return query
	select
		u.id as user_id,
		u.email::text as email,
		coalesce(up.plan, 'free') as plan,
		coalesce(up.storage_used_bytes, 0::bigint) as storage_used_bytes,
		up.stripe_subscription_id,
		up.subscription_status,
		up.current_period_end,
		up.over_limit_since,
		(
			up.stripe_subscription_id is not null
			and up.subscription_status in ('active', 'trialing', 'past_due')
		) as has_active_stripe
	from auth.users u
	left join public.user_plans up on up.user_id = u.id
	where u.id = v_target_id;
end;
$$;

revoke all on function public.admin_set_user_plan(text, text, text) from public, anon;
grant execute on function public.admin_set_user_plan(text, text, text) to authenticated;

create or replace function public.admin_list_audit_log(
	p_limit integer default 30
)
returns table (
	id uuid,
	actor_id uuid,
	actor_masked text,
	action text,
	target_user_id uuid,
	target_user_masked text,
	target_campaign_id uuid,
	target_campaign_name text,
	metadata jsonb,
	created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	v_is_super boolean;
	v_limit integer;
begin
	if not coalesce(private.is_platform_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_is_super := coalesce(private.is_super_admin(), false);
	v_limit := greatest(1, least(coalesce(p_limit, 30), 100));

	return query
	select
		l.id,
		l.actor_id,
		private.mask_email(actor_u.email::text, l.actor_id) as actor_masked,
		l.action,
		l.target_user_id,
		case
			when l.target_user_id is null then null
			else private.mask_email(target_u.email::text, l.target_user_id)
		end as target_user_masked,
		l.target_campaign_id,
		c.name as target_campaign_name,
		l.metadata,
		l.created_at
	from public.platform_admin_audit_log l
	left join auth.users actor_u on actor_u.id = l.actor_id
	left join auth.users target_u on target_u.id = l.target_user_id
	left join public.campaigns c on c.id = l.target_campaign_id
	where (
		v_is_super
		or l.action in (
			'enable_ia_pilot',
			'disable_ia_pilot',
			'enable_library_pilot',
			'disable_library_pilot',
			'set_user_plan'
		)
	)
	order by l.created_at desc, l.id desc
	limit v_limit;
end;
$$;

revoke all on function public.admin_list_audit_log(integer) from public, anon;
grant execute on function public.admin_list_audit_log(integer) to authenticated;
