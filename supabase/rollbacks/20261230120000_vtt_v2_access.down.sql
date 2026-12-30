-- =============================================================================
-- Rollback da migration 20261230120000_vtt_v2_access.sql
-- =============================================================================
-- Remove as tabelas e RPCs da Mesa V2 e devolve admin_list_pilot_campaigns,
-- admin_set_campaign_pilot e admin_list_audit_log à versão da 20261219120000.
-- A allowlist (por mesa e por pessoa) é apagada: depois do rollback ninguém
-- tem a Mesa V2 liberada.
-- A constraint de `action` da auditoria continua aceitando as ações novas, de
-- propósito: assim nenhuma linha de auditoria já gravada precisa ser apagada.
-- =============================================================================

drop function if exists public.can_use_vtt_v2(uuid);
drop function if exists public.admin_revoke_user_feature(uuid, text);
drop function if exists public.admin_grant_user_feature(text, text, text);
drop function if exists public.admin_list_feature_users(text);

-- O tipo de retorno muda, então a função é recriada do zero.
drop function if exists public.admin_list_pilot_campaigns(text, integer);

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

drop table if exists public.platform_feature_users;
drop table if exists public.vtt_v2_pilot_campaigns;
