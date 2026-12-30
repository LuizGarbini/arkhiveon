-- =============================================================================
-- Migration 20261230120000: Mesa V2 (Tabletop V2) liberada por mesa e por pessoa
-- =============================================================================
-- NÃO APLICADA em produção. Aplicar no banco real somente após revisão humana
-- e autorização explícita do Luiz. Depende da 20261219120000 (Console Admin).
-- Rollback: supabase/rollbacks/20261230120000_vtt_v2_access.down.sql
-- Testes:   scripts/test-vtt-v2-access-local.sh
--
-- Regra: a pessoa vê a Mesa V2 se ELA estiver liberada, ou se a MESA estiver
-- liberada e ela for dona ou membro dessa mesa.
--
-- Objetos criados:
--   1. public.vtt_v2_pilot_campaigns (RLS ligada e forçada, sem policies, REVOKE ALL)
--   2. public.platform_feature_users (idem; `feature` deixa caber outros recursos)
--   3. public.can_use_vtt_v2(uuid): única leitura do cliente, devolve só boolean
--   4. public.admin_list_feature_users(text)
--      public.admin_grant_user_feature(text, text, text)
--      public.admin_revoke_user_feature(uuid, text)
--
-- Objetos alterados (o rollback devolve a versão da 20261219120000):
--   - public.admin_list_pilot_campaigns: ganha a coluna vtt_v2_enabled
--   - public.admin_set_campaign_pilot: aceita o piloto 'vtt_v2'
--   - public.admin_list_audit_log: admin delegado também vê as ações novas
--   - platform_admin_audit_log.action: aceita as quatro ações novas
-- =============================================================================

-- ── 1. Tabelas ──────────────────────────────────────────────────────────────

create table if not exists public.vtt_v2_pilot_campaigns (
	campaign_id uuid primary key references public.campaigns(id) on delete cascade,
	created_at timestamptz not null default now()
);

alter table public.vtt_v2_pilot_campaigns enable row level security;
alter table public.vtt_v2_pilot_campaigns force row level security;
revoke all on table public.vtt_v2_pilot_campaigns from public, anon, authenticated;
grant all on table public.vtt_v2_pilot_campaigns to service_role;

create table if not exists public.platform_feature_users (
	user_id uuid not null references auth.users(id) on delete cascade,
	feature text not null check (feature in ('vtt_v2')),
	granted_by uuid references auth.users(id) on delete set null,
	granted_at timestamptz not null default now(),
	note text,
	primary key (user_id, feature)
);

alter table public.platform_feature_users enable row level security;
alter table public.platform_feature_users force row level security;
revoke all on table public.platform_feature_users from public, anon, authenticated;
grant all on table public.platform_feature_users to service_role;

-- ── 2. Auditoria: ações novas ───────────────────────────────────────────────

alter table public.platform_admin_audit_log
	drop constraint if exists platform_admin_audit_log_action_check;

alter table public.platform_admin_audit_log
	add constraint platform_admin_audit_log_action_check check (
		action in (
			'grant_admin',
			'revoke_admin',
			'enable_ia_pilot',
			'disable_ia_pilot',
			'enable_library_pilot',
			'disable_library_pilot',
			'set_user_plan',
			'enable_vtt_v2_pilot',
			'disable_vtt_v2_pilot',
			'grant_user_feature',
			'revoke_user_feature'
		)
	);

-- ── 3. Leitura do cliente ───────────────────────────────────────────────────

create or replace function public.can_use_vtt_v2(
	p_campaign_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select
		auth.uid() is not null
		and (
			exists (
				select 1
				from public.platform_feature_users fu
				where fu.user_id = auth.uid()
					and fu.feature = 'vtt_v2'
			)
			or (
				p_campaign_id is not null
				and exists (
					select 1
					from public.vtt_v2_pilot_campaigns v
					join public.campaigns c on c.id = v.campaign_id
					where v.campaign_id = p_campaign_id
						and (
							c.owner_id = auth.uid()
							or exists (
								select 1
								from public.memberships m
								where m.campaign_id = c.id
									and m.user_id = auth.uid()
							)
						)
				)
			)
		);
$$;

revoke all on function public.can_use_vtt_v2(uuid) from public, anon;
grant execute on function public.can_use_vtt_v2(uuid) to authenticated;

-- ── 4. Pilotos por campanha (substitui as versões da 20261219120000) ────────

drop function if exists public.admin_list_pilot_campaigns(text, integer);

create function public.admin_list_pilot_campaigns(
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
	vtt_v2_enabled boolean,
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
		(v2.campaign_id is not null) as vtt_v2_enabled,
		c.updated_at
	from public.campaigns c
	left join auth.users u on u.id = c.owner_id
	left join public.ia_mesa_pilot_campaigns ia on ia.campaign_id = c.id
	left join public.campaign_library_pilot_campaigns lib on lib.campaign_id = c.id
	left join public.vtt_v2_pilot_campaigns v2 on v2.campaign_id = c.id
	where (
		v_search is null
		or c.id::text ilike '%' || v_search || '%'
		or c.name ilike '%' || v_search || '%'
		or c.owner_id::text = lower(v_search)
		or lower(u.email) = lower(v_search)
	)
	order by
		(
			ia.campaign_id is not null
			or lib.campaign_id is not null
			or v2.campaign_id is not null
		) desc,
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

	if v_pilot not in ('ia_mesa', 'library', 'vtt_v2') then
		raise exception 'Piloto inválido. Use ia_mesa, library ou vtt_v2.'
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
	elsif v_pilot = 'library' then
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
	else
		if p_enabled then
			insert into public.vtt_v2_pilot_campaigns (campaign_id)
			values (p_campaign_id)
			on conflict on constraint vtt_v2_pilot_campaigns_pkey do nothing;
			v_changed := found;
			v_action := 'enable_vtt_v2_pilot';
		else
			delete from public.vtt_v2_pilot_campaigns v2
			where v2.campaign_id = p_campaign_id;
			v_changed := found;
			v_action := 'disable_vtt_v2_pilot';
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

-- ── 5. Liberação por pessoa ─────────────────────────────────────────────────

create or replace function public.admin_list_feature_users(
	p_feature text default 'vtt_v2'
)
returns table (
	user_id uuid,
	email text,
	feature text,
	granted_by_masked text,
	granted_at timestamptz,
	note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	v_feature text;
	v_is_super boolean;
begin
	if not coalesce(private.is_platform_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_feature := lower(btrim(coalesce(p_feature, '')));
	if v_feature not in ('vtt_v2') then
		raise exception 'Recurso inválido. Use vtt_v2.' using errcode = '22023';
	end if;

	-- E-mail completo só para o Super-Admin; admin delegado vê mascarado.
	v_is_super := coalesce(private.is_super_admin(), false);

	return query
	select
		fu.user_id,
		case
			when v_is_super then u.email::text
			else private.mask_email(u.email::text, fu.user_id)
		end as email,
		fu.feature,
		case
			when fu.granted_by is null then null
			else private.mask_email(gb.email::text, fu.granted_by)
		end as granted_by_masked,
		fu.granted_at,
		fu.note
	from public.platform_feature_users fu
	join auth.users u on u.id = fu.user_id
	left join auth.users gb on gb.id = fu.granted_by
	where fu.feature = v_feature
	order by fu.granted_at desc, fu.user_id asc;
end;
$$;

revoke all on function public.admin_list_feature_users(text) from public, anon;
grant execute on function public.admin_list_feature_users(text) to authenticated;

create or replace function public.admin_grant_user_feature(
	p_email text,
	p_feature text default 'vtt_v2',
	p_note text default null
)
returns table (
	user_id uuid,
	email text,
	feature text,
	already_granted boolean,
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
	v_feature text;
	v_note text;
	v_target_id uuid;
	v_target_email text;
	v_granted_at timestamptz;
	v_saved_note text;
begin
	if not coalesce(private.is_platform_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_email := lower(btrim(coalesce(p_email, '')));
	v_feature := lower(btrim(coalesce(p_feature, '')));
	v_note := nullif(btrim(coalesce(p_note, '')), '');

	if v_feature not in ('vtt_v2') then
		raise exception 'Recurso inválido. Use vtt_v2.' using errcode = '22023';
	end if;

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

	insert into public.platform_feature_users (user_id, feature, granted_by, note)
	values (v_target_id, v_feature, auth.uid(), v_note)
	on conflict on constraint platform_feature_users_pkey do nothing
	returning
		public.platform_feature_users.granted_at,
		public.platform_feature_users.note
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
			'grant_user_feature',
			v_target_id,
			jsonb_strip_nulls(
				jsonb_build_object('feature', v_feature, 'note', v_saved_note)
			)
		);

		return query
		select v_target_id, v_target_email, v_feature, false, v_granted_at, v_saved_note;
	else
		select fu.granted_at, fu.note
		into v_granted_at, v_saved_note
		from public.platform_feature_users fu
		where fu.user_id = v_target_id
			and fu.feature = v_feature;

		return query
		select v_target_id, v_target_email, v_feature, true, v_granted_at, v_saved_note;
	end if;
end;
$$;

revoke all on function public.admin_grant_user_feature(text, text, text) from public, anon;
grant execute on function public.admin_grant_user_feature(text, text, text) to authenticated;

create or replace function public.admin_revoke_user_feature(
	p_user_id uuid,
	p_feature text default 'vtt_v2'
)
returns table (
	user_id uuid,
	feature text,
	revoked boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
	v_feature text;
begin
	if not coalesce(private.is_platform_admin(), false) then
		raise exception 'permission denied' using errcode = '42501';
	end if;

	v_feature := lower(btrim(coalesce(p_feature, '')));

	if p_user_id is null then
		raise exception 'Usuário inválido.' using errcode = '22023';
	end if;

	if v_feature not in ('vtt_v2') then
		raise exception 'Recurso inválido. Use vtt_v2.' using errcode = '22023';
	end if;

	delete from public.platform_feature_users fu
	where fu.user_id = p_user_id
		and fu.feature = v_feature;

	if found then
		insert into public.platform_admin_audit_log (
			actor_id,
			action,
			target_user_id,
			metadata
		)
		values (
			auth.uid(),
			'revoke_user_feature',
			p_user_id,
			jsonb_build_object('feature', v_feature)
		);

		return query select p_user_id, v_feature, true;
	else
		return query select p_user_id, v_feature, false;
	end if;
end;
$$;

revoke all on function public.admin_revoke_user_feature(uuid, text) from public, anon;
grant execute on function public.admin_revoke_user_feature(uuid, text) to authenticated;

-- ── 6. Auditoria: admin delegado vê as ações novas ──────────────────────────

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
			'set_user_plan',
			'enable_vtt_v2_pilot',
			'disable_vtt_v2_pilot',
			'grant_user_feature',
			'revoke_user_feature'
		)
	)
	order by l.created_at desc, l.id desc
	limit v_limit;
end;
$$;

revoke all on function public.admin_list_audit_log(integer) from public, anon;
grant execute on function public.admin_list_audit_log(integer) to authenticated;
