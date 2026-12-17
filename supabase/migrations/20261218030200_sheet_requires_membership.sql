-- Remover alguém da campanha não troca o dono da ficha, e as funções de PV e de
-- munição aceitavam o dono sem conferir se ele ainda está na mesa. Nada mais
-- muda nelas.
-- Repetível e compatível com o site antigo.

create or replace function public.change_hp(
    p_event_id uuid,
    p_delta integer,
    p_character_id uuid default null,
    p_token_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
    v_uid uuid := auth.uid();
    v_character public.characters;
    v_token public.vtt_tokens;
    v_campaign uuid;
    v_active boolean;
    v_allowed boolean;
    v_event public.hp_changes;
    v_current numeric;
    v_max numeric;
    v_temp numeric;
    v_absorbed numeric := 0;
    v_before jsonb;
    v_after jsonb;
begin
    if v_uid is null then
        raise exception 'Entre na sua conta para alterar os PV.' using errcode = '28000';
    end if;
    if p_event_id is null or p_delta is null or p_delta = 0 or abs(p_delta) > 9999
        or (p_character_id is null and p_token_id is null) then
        raise exception 'Ajuste de PV inválido.' using errcode = '22023';
    end if;

    -- Peça antes da ficha, a mesma ordem do dano revisado.
    if p_token_id is not null then
        select * into v_token from public.vtt_tokens where id = p_token_id for update;
        if found then
            select s.campaign_id, s.is_active into v_campaign, v_active
            from public.vtt_scenes s where s.id = v_token.scene_id;
        end if;
    end if;

    if p_character_id is not null then
        select * into v_character from public.characters where id = p_character_id for update;
        if not found then
            raise exception 'Ficha não encontrada.' using errcode = 'P0002';
        end if;
        v_allowed := coalesce(public.user_campaign_role(v_character.campaign_id) in ('owner', 'editor'), false);
        -- Quem saiu da campanha não mexe mais na ficha que era sua.
        if not v_allowed and (public.user_campaign_role(v_character.campaign_id) is null
            or (v_character.user_id is distinct from v_uid
                and v_character.created_by is distinct from v_uid)) then
            raise exception 'Você não pode alterar os PV desta ficha.' using errcode = '42501';
        end if;
        -- A peça só entra na conta se for mesmo desta ficha.
        if v_token.character_id is distinct from p_character_id or v_token.has_independent_sheet then
            v_token := null;
        end if;
        v_current := coalesce(public._json_number(v_character.data -> 'health'), 0);
        v_max := public._json_number(v_character.data -> 'healthMax');
        v_temp := coalesce(public._json_number(v_character.data -> 'tempHealth'), v_token.temp_hp, 0);
    else
        if v_token.id is null then
            raise exception 'Peça não encontrada.' using errcode = 'P0002';
        end if;
        v_allowed := coalesce(public.user_campaign_role(v_campaign) in ('owner', 'editor'), false);
        if v_allowed then
            v_allowed := not ((v_token.is_hidden or v_token.layer = 'gm') and public.vtt_limited_editor(v_campaign));
        elsif public.user_campaign_role(v_campaign) is null or not v_active
            or v_token.is_locked or v_token.is_hidden or v_token.layer = 'gm' then
            v_allowed := false;
        else
            -- O mesmo alcance da política de UPDATE de vtt_tokens.
            v_allowed := v_token.controlled_by @> jsonb_build_array(v_uid::text) or exists (
                select 1 from public.characters c
                where c.id = v_token.character_id and (c.user_id = v_uid or c.created_by = v_uid)
            );
        end if;
        if not v_allowed then
            raise exception 'Você não pode alterar os PV desta peça.' using errcode = '42501';
        end if;
        v_current := v_token.hp_current;
        v_max := v_token.hp_max;
        if v_current is null and v_token.character_id is not null then
            select coalesce(v_token.hp_current, public._json_number(c.data -> 'health')),
                coalesce(v_token.hp_max, public._json_number(c.data -> 'healthMax'))
            into v_current, v_max from public.characters c where c.id = v_token.character_id;
        end if;
        v_current := coalesce(v_current, 0);
        v_temp := coalesce(v_token.temp_hp, 0);
    end if;

    select * into v_event from public.hp_changes where id = p_event_id;
    if found then
        if v_event.actor is distinct from v_uid or v_event.delta <> p_delta
            or v_event.character_id is distinct from p_character_id
            or (p_character_id is null and v_event.token_id is distinct from p_token_id) then
            raise exception 'Este pedido já foi usado em outro ajuste.' using errcode = '22023';
        end if;
        v_before := v_event.before;
    else
        v_temp := greatest(0, v_temp);
        v_before := jsonb_build_object('current', v_current, 'temp', v_temp);
        if p_delta < 0 then
            v_absorbed := least(v_temp, -p_delta);
            v_temp := v_temp - v_absorbed;
            v_current := greatest(0, v_current + p_delta + v_absorbed);
        else
            v_current := v_current + p_delta;
            if v_max > 0 then v_current := least(v_current, v_max); end if;
        end if;

        v_after := jsonb_build_object('current', v_current, 'temp', v_temp);
        insert into public.hp_changes (id, actor, character_id, token_id, delta, before, after)
        values (p_event_id, v_uid, p_character_id, v_token.id, p_delta, v_before, v_after);
        if p_character_id is not null then
            update public.characters
            set data = data || jsonb_build_object('health', v_current)
                || case when v_absorbed > 0 then jsonb_build_object('tempHealth', v_temp) else '{}'::jsonb end
            where id = p_character_id;
            if v_absorbed > 0 and v_token.id is not null then
                update public.vtt_tokens set temp_hp = v_temp::integer where id = v_token.id;
            end if;
        else
            update public.vtt_tokens set hp_current = v_current::integer, temp_hp = v_temp::integer
            where id = p_token_id;
        end if;
    end if;

    return jsonb_build_object('current', v_current, 'max', v_max, 'temp', v_temp, 'before', v_before);
end;
$$;
revoke all on function public.change_hp(uuid, integer, uuid, uuid) from public, anon;
grant execute on function public.change_hp(uuid, integer, uuid, uuid) to authenticated;

create or replace function public.set_character_hp(
	p_character_id uuid,
	p_current int,
	p_max int default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_uid uuid := auth.uid();
	v_user_id uuid;
	v_created_by uuid;
	v_campaign_id uuid;
	v_data jsonb;
	v_role text;
	v_cap int;
	v_health int;
	v_num numeric;
	v_result jsonb;
begin
	if v_uid is null then
		raise exception 'Entre na sua conta para alterar os PV.'
			using errcode = '28000';
	end if;

	if p_character_id is null then
		raise exception 'Ficha não encontrada.'
			using errcode = 'P0002';
	end if;

	if p_current is null or p_current < 0 then
		raise exception 'O PV atual tem que ser zero ou mais.'
			using errcode = '22023';
	end if;

	if p_max is not null and p_max <= 0 then
		raise exception 'O PV máximo tem que ser maior que zero.'
			using errcode = '22023';
	end if;

	select c.user_id, c.created_by, c.campaign_id, c.data
	into v_user_id, v_created_by, v_campaign_id, v_data
	from public.characters c
	where c.id = p_character_id
	for update;

	if not found then
		raise exception 'Ficha não encontrada.'
			using errcode = 'P0002';
	end if;

	v_role := public.user_campaign_role(v_campaign_id);
	-- null in ('owner','editor') não é verdadeiro: quem não é mestre/editor cai aqui.
	if v_role is distinct from 'owner' and v_role is distinct from 'editor' then
		-- Quem saiu da campanha não mexe mais na ficha que era sua.
		if v_role is null
			or (v_user_id is distinct from v_uid and v_created_by is distinct from v_uid) then
			raise exception 'Você não pode alterar os PV desta ficha.'
				using errcode = '42501';
		end if;
		if p_max is not null then
			raise exception 'Só o mestre pode alterar o PV máximo.'
				using errcode = '42501';
		end if;
	end if;

	v_health := p_current;
	v_cap := p_max;
	if v_cap is null and jsonb_typeof(v_data->'healthMax') = 'number' then
		v_num := (v_data->>'healthMax')::numeric;
		if v_num >= 2147483647 then
			v_cap := 2147483647;
		elsif v_num > 0 then
			v_cap := floor(v_num)::int;
		else
			v_cap := 0;
		end if;
	end if;
	if v_health < 0 then
		v_health := 0;
	end if;
	if v_cap is not null and v_health > v_cap then
		v_health := v_cap;
	end if;

	update public.characters
	set data = case
		when p_max is null then jsonb_set(data, '{health}', to_jsonb(v_health), true)
		else jsonb_set(
			jsonb_set(data, '{healthMax}', to_jsonb(p_max), true),
			'{health}',
			to_jsonb(v_health),
			true
		)
	end
	where id = p_character_id
	returning jsonb_strip_nulls(jsonb_build_object(
		'health', data->'health',
		'healthMax', data->'healthMax'
	))
	into v_result;

	if not found then
		raise exception 'Ficha não encontrada.'
			using errcode = 'P0002';
	end if;

	return v_result;
end;
$$;

revoke all on function public.set_character_hp(uuid, int, int) from public, anon;
grant execute on function public.set_character_hp(uuid, int, int) to authenticated;

create or replace function public._ammo_assert_sheet_access(p_uid uuid, p_user_id uuid, p_created_by uuid, p_campaign_id uuid, p_restock boolean)
returns text
language plpgsql stable security definer set search_path = ''
as $function$
declare
	v_role text;
begin
	if p_uid is null then
		raise exception 'Entre na sua conta para usar munição.'
			using errcode = '42501';
	end if;
	if p_campaign_id is null then
		raise exception 'Você não pode alterar a munição desta ficha.'
			using errcode = '42501';
	end if;
	v_role := public.user_campaign_role(p_campaign_id);
	if v_role in ('owner', 'editor') then
		return v_role;
	end if;
	if coalesce(p_restock, false) then
		raise exception 'Você não pode alterar a munição desta ficha.'
			using errcode = '42501';
	end if;
	-- Quem saiu da campanha não mexe mais na ficha que era sua.
	if v_role is not null
		and (p_user_id is not distinct from p_uid or p_created_by is not distinct from p_uid) then
		return 'sheet_owner';
	end if;
	raise exception 'Você não pode alterar a munição desta ficha.'
		using errcode = '42501';
end;
$function$;
revoke all on function public._ammo_assert_sheet_access(uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;

notify pgrst, 'reload schema';
