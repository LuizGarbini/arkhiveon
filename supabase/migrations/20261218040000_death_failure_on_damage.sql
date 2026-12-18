-- Dano em quem já está com 0 PV soma a falha contra a morte (D&D 5e e 2024):
-- uma por dano, duas no crítico, três se o golpe alcança o PV máximo. Quem
-- estava estável volta a testar. Vale para o ajuste de PV, o ataque, a área e a
-- armadilha; o desfazer devolve as marcas junto com o PV.
begin;

alter table public.hp_changes add column if not exists death_saves jsonb;

-- Devolve as mesmas marcas quando a regra não se aplica. p_damage é o que
-- passou da vida temporária: golpe todo absorvido não marca.
create or replace function private.death_saves_after_damage(
	p_system text, p_saves jsonb, p_hp numeric, p_max numeric, p_damage numeric, p_critical boolean
) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare
	v_successes numeric := coalesce(public._json_number(p_saves -> 'successes'), 0);
	v_failures numeric := coalesce(public._json_number(p_saves -> 'failures'), 0);
begin
	if p_system is null or p_system not in ('dnd5e', 'dnd2024')
		or p_hp is null or p_hp > 0 or coalesce(p_max, 0) <= 0
		or p_damage <= 0 or v_failures >= 3 then
		return p_saves;
	end if;
	if v_successes >= 3 then
		v_successes := 0;
		v_failures := 0;
	end if;
	v_failures := case when p_damage >= p_max then 3
		else least(3, v_failures + case when p_critical then 2 else 1 end) end;
	return jsonb_build_object('successes', v_successes, 'failures', v_failures);
end;
$$;
revoke all on function private.death_saves_after_damage(text, jsonb, numeric, numeric, numeric, boolean)
	from public, anon, authenticated;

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
    v_system text;
    v_saves jsonb;
    v_saves_after jsonb;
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
        if not v_allowed and v_character.user_id is distinct from v_uid
            and v_character.created_by is distinct from v_uid then
            raise exception 'Você não pode alterar os PV desta ficha.' using errcode = '42501';
        end if;
        -- A peça só entra na conta se for mesmo desta ficha.
        if v_token.character_id is distinct from p_character_id or v_token.has_independent_sheet then
            v_token := null;
        end if;
        v_current := coalesce(public._json_number(v_character.data -> 'health'), 0);
        v_max := public._json_number(v_character.data -> 'healthMax');
        v_temp := coalesce(public._json_number(v_character.data -> 'tempHealth'), v_token.temp_hp, 0);
        v_system := v_character.system;
        v_saves := v_character.data -> 'deathSaves';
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
        -- Cópia entregue a um jogador também cai; criatura do mestre, não.
        if v_token.has_independent_sheet and v_token.controlled_by <> '[]'::jsonb then
            select s.data ->> 'system', s.data -> 'deathSaves' into v_system, v_saves
            from public.vtt_token_sheets s where s.token_id = p_token_id for update;
        end if;
    end if;
    v_saves_after := v_saves;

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
            v_saves_after := private.death_saves_after_damage(
                v_system, v_saves, v_current, v_max, -p_delta - v_absorbed, false);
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
                || case when v_saves_after is distinct from v_saves
                    then jsonb_build_object('deathSaves', v_saves_after) else '{}'::jsonb end
            where id = p_character_id
            returning data -> 'deathSaves' into v_saves_after;
            if v_absorbed > 0 and v_token.id is not null then
                update public.vtt_tokens set temp_hp = v_temp::integer where id = v_token.id;
            end if;
        else
            update public.vtt_tokens set hp_current = v_current::integer, temp_hp = v_temp::integer
            where id = p_token_id;
            if v_saves_after is distinct from v_saves then
                update public.vtt_token_sheets
                set data = data || jsonb_build_object('deathSaves', v_saves_after), updated_at = now()
                where token_id = p_token_id;
            elsif v_system is not null then
                -- A recuperação zera as marcas no gatilho da peça.
                select s.data -> 'deathSaves' into v_saves_after
                from public.vtt_token_sheets s where s.token_id = p_token_id;
            end if;
        end if;
        if v_saves_after is distinct from v_saves then
            update public.hp_changes set death_saves = jsonb_build_object(
                'before', coalesce(v_saves, '{"successes":0,"failures":0}'::jsonb), 'after', v_saves_after)
            where id = p_event_id;
        end if;
    end if;

    return jsonb_build_object('current', v_current, 'max', v_max, 'temp', v_temp, 'before', v_before)
        || case when jsonb_typeof(v_saves_after) = 'object'
            then jsonb_build_object('deathSaves', v_saves_after) else '{}'::jsonb end;
end;
$$;

create or replace function public.undo_hp_change(p_event_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
    v_event public.hp_changes;
    v_campaign uuid;
    v_token_temp integer;
    v_now jsonb;
    v_saves jsonb;
begin
    select * into v_event from public.hp_changes where id = p_event_id;
    if not found or auth.uid() is null or v_event.actor is distinct from auth.uid() then
        raise exception 'Ajuste não encontrado.' using errcode = 'P0002';
    end if;
    if v_event.token_id is not null then
        select s.campaign_id, t.temp_hp, jsonb_build_object('current', t.hp_current, 'temp', coalesce(t.temp_hp, 0))
        into v_campaign, v_token_temp, v_now
        from public.vtt_tokens t join public.vtt_scenes s on s.id = t.scene_id
        where t.id = v_event.token_id for update of t;
    end if;
    if v_event.character_id is not null then
        select c.campaign_id, jsonb_build_object(
            'current', coalesce(public._json_number(c.data -> 'health'), 0),
            'temp', greatest(0, coalesce(public._json_number(c.data -> 'tempHealth'), v_token_temp, 0))), c.data -> 'deathSaves'
        into v_campaign, v_now, v_saves from public.characters c where c.id = v_event.character_id for update;
    elsif v_event.death_saves is not null then
        select s.data -> 'deathSaves' into v_saves
        from public.vtt_token_sheets s where s.token_id = v_event.token_id for update;
    end if;
    if public.user_campaign_role(v_campaign) is null then
        raise exception 'Você não pode alterar estes PV.' using errcode = '42501';
    end if;

    -- Lido já com a trava: repetir o desfazer não muda mais nada.
    select * into v_event from public.hp_changes where id = p_event_id for update;
    if v_event.undone_at is not null then
        return v_now;
    end if;
    -- Um teste rolado depois do golpe também conta como mudança.
    if v_now <> v_event.after
        or (v_event.death_saves is not null and v_saves is distinct from v_event.death_saves -> 'after') then
        raise exception 'O PV mudou depois; nada foi desfeito.' using errcode = '23514';
    end if;
    if v_event.character_id is not null then
        update public.characters
        set data = data || jsonb_build_object('health', v_event.before -> 'current')
            || case when v_event.before -> 'temp' <> v_event.after -> 'temp'
                then jsonb_build_object('tempHealth', v_event.before -> 'temp') else '{}'::jsonb end
            || case when v_event.death_saves is not null
                then jsonb_build_object('deathSaves', v_event.death_saves -> 'before') else '{}'::jsonb end
        where id = v_event.character_id;
        if v_event.before -> 'temp' <> v_event.after -> 'temp' and v_event.token_id is not null then
            update public.vtt_tokens set temp_hp = (v_event.before ->> 'temp')::integer where id = v_event.token_id;
        end if;
    else
        update public.vtt_tokens
        set hp_current = (v_event.before ->> 'current')::integer, temp_hp = (v_event.before ->> 'temp')::integer
        where id = v_event.token_id;
        if v_event.death_saves is not null then
            update public.vtt_token_sheets
            set data = data || jsonb_build_object('deathSaves', v_event.death_saves -> 'before'), updated_at = now()
            where token_id = v_event.token_id;
        end if;
    end if;
    update public.hp_changes set undone_at = now() where id = p_event_id;
    return v_event.before || case when v_event.death_saves is not null
        then jsonb_build_object('deathSaves', v_event.death_saves -> 'before') else '{}'::jsonb end;
end;
$$;

-- Quem chama sem dizer se foi crítico (área, armadilha) segue como está.
drop function private.apply_vtt_token_damage(public.vtt_tokens, uuid, integer);
create function private.apply_vtt_token_damage(
	p_target public.vtt_tokens, p_campaign_id uuid, p_damage integer,
	p_critical boolean default false
)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
	v_character public.characters;
	v_system text;
	v_dc integer;
	v_hp numeric;
	v_max numeric;
	v_temp numeric;
	v_hp_after numeric;
	v_temp_after numeric;
	v_saves jsonb;
	v_saves_after jsonb;
begin
	if not p_target.has_independent_sheet and p_target.character_id is not null then
		select * into v_character from public.characters where id = p_target.character_id for update;
		if v_character.id is not null and v_character.system <> 'ordem'
			and v_character.campaign_id is distinct from p_campaign_id then
			raise exception 'A ficha do alvo pertence a outra campanha.' using errcode = '42501';
		end if;
	end if;

	v_hp := p_target.hp_current;
	v_max := p_target.hp_max;
	v_temp := coalesce(p_target.temp_hp, 0);
	if v_character.id is not null and v_character.system <> 'ordem' then
		if jsonb_typeof(v_character.data->'health') = 'number' then
			v_hp := (v_character.data->>'health')::numeric;
		end if;
		if jsonb_typeof(v_character.data->'healthMax') = 'number' then
			v_max := (v_character.data->>'healthMax')::numeric;
		end if;
		if jsonb_typeof(v_character.data->'tempHealth') = 'number' then
			v_temp := (v_character.data->>'tempHealth')::numeric;
		end if;
	end if;
	if v_hp is null or coalesce(v_max, v_hp) <= 0 then
		raise exception 'Cadastre os PV do alvo antes de aplicar o dano.' using errcode = '22023';
	end if;
	v_temp := greatest(0, v_temp);
	v_hp_after := greatest(0, v_hp - greatest(0, p_damage - v_temp));
	v_temp_after := greatest(0, v_temp - p_damage);

	v_system := v_character.system;
	if v_character.id is not null then
		v_saves := v_character.data->'deathSaves';
	elsif p_target.has_independent_sheet then
		select data->>'system', data->'deathSaves' into v_system, v_saves
		from public.vtt_token_sheets
		where token_id = p_target.id and scene_id = p_target.scene_id for update;
	end if;
	-- Cópia entregue a um jogador também cai; criatura do mestre, não.
	v_saves_after := case when v_character.id is not null or p_target.controlled_by <> '[]'::jsonb
		then private.death_saves_after_damage(
			v_system, v_saves, v_hp, v_max, greatest(0, p_damage - v_temp), p_critical)
		else v_saves end;

	if v_character.id is not null and v_character.system <> 'ordem' then
		update public.characters set data = jsonb_set(
			jsonb_set(data, '{health}', to_jsonb(v_hp_after)),
			'{tempHealth}', to_jsonb(v_temp_after)
		) || case when v_saves_after is distinct from v_saves
			then jsonb_build_object('deathSaves', v_saves_after) else '{}'::jsonb end
		where id = v_character.id;
		if p_target.temp_hp is distinct from v_temp_after then
			update public.vtt_tokens set temp_hp = least(2147483647, v_temp_after)::integer where id = p_target.id;
		end if;
	else
		update public.vtt_tokens set hp_current = v_hp_after::integer, temp_hp = v_temp_after::integer
		where id = p_target.id;
		if p_target.has_independent_sheet and v_saves_after is distinct from v_saves then
			update public.vtt_token_sheets
			set data = data || jsonb_build_object('deathSaves', v_saves_after), updated_at = now()
			where token_id = p_target.id;
		end if;
	end if;

	if p_damage <= 0 or not (p_target.conditions @> '["concentracao"]'::jsonb) then return; end if;
	if v_system is not null and v_system not in ('dnd5e', 'dnd2024') then return; end if;

	if v_hp_after <= 0 then
		update public.vtt_tokens set conditions = conditions - 'concentracao' where id = p_target.id;
		return;
	end if;

	-- O dano inclui PV temporários absorvidos. Miniaturas sem sistema
	-- usam a regra de 2024. Cada fonte de dano exige um novo teste.
	v_dc := greatest(10, p_damage / 2);
	if v_system is distinct from 'dnd5e' then v_dc := least(30, v_dc); end if;
	insert into public.vtt_save_requests (
		batch_id, scene_id, token_id, requested_by, ability, dc, label, concentration_damage
	) values (
		gen_random_uuid(), p_target.scene_id, p_target.id, auth.uid(),
		'constitution', v_dc, 'Concentração', p_damage
	);
end;
$$;
revoke all on function private.apply_vtt_token_damage(public.vtt_tokens, uuid, integer, boolean)
	from public, anon, authenticated;

-- O crítico fica guardado na rolagem: a secreta não leva rótulo.
create or replace function public.roll_vtt_targeted_damage(
	p_campaign_id uuid,
	p_scene_id uuid,
	p_attacker_id uuid,
	p_target_id uuid,
	p_formula text,
	p_label text,
	p_secret boolean,
	p_character_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_role text := public.vtt_require_member(p_campaign_id);
	v_is_gm boolean := public.is_vtt_gm(p_campaign_id) is true;
	v_user uuid := auth.uid();
	v_attacker public.vtt_tokens;
	v_target public.vtt_tokens;
	v_secret boolean;
	v_roll jsonb;
begin
	if not exists (select 1 from public.vtt_scenes
		where id = p_scene_id and campaign_id = p_campaign_id and (is_active or v_is_gm))
		or p_attacker_id is not distinct from p_target_id then
		raise exception 'Alvo indisponível nesta cena.' using errcode = '42501';
	end if;

	select * into v_attacker from public.vtt_tokens
	where id = p_attacker_id and scene_id = p_scene_id and layer <> 'map';
	select * into v_target from public.vtt_tokens
	where id = p_target_id and scene_id = p_scene_id and layer <> 'map';
	if v_attacker.id is null or v_target.id is null then
		raise exception 'Alvo indisponível nesta cena.' using errcode = '42501';
	end if;
	if v_role = 'viewer' and (
		v_attacker.is_locked or not (
			coalesce(v_attacker.controlled_by ? v_user::text, false) or (not v_attacker.has_independent_sheet and exists (
				select 1 from public.characters c
				where c.id = v_attacker.character_id
				and (c.user_id = v_user or c.created_by = v_user)
			))
		)
	) then
		raise exception 'Você não controla o atacante.' using errcode = '42501';
	end if;
	if p_character_id is not null and
		(v_attacker.has_independent_sheet or v_attacker.character_id is distinct from p_character_id) then
		raise exception 'Ficha indisponível para este atacante.' using errcode = '42501';
	end if;

	v_secret := coalesce(p_secret, false) or v_attacker.is_hidden or v_attacker.layer = 'gm'
		or v_target.is_hidden or v_target.layer = 'gm';
	if v_secret and not v_is_gm then
		raise exception 'Alvo indisponível nesta cena.' using errcode = '42501';
	end if;
	v_roll := public.roll_dice(p_campaign_id, p_scene_id, p_formula, v_secret,
		case when not v_secret then p_label end,
		case when not v_secret then p_character_id end);
	update public.vtt_roll_results
	set details = jsonb_set(details, '{attack_damage}', jsonb_build_object('target_id', v_target.id)
		|| case when p_label like '%(crítico) · Dano' then '{"critical":true}'::jsonb else '{}'::jsonb end)
	where roll_id = (v_roll->>'id')::uuid;
	return v_roll;
end;
$$;

create or replace function public.apply_vtt_targeted_damage(p_roll_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_roll public.vtt_rolls;
	v_result public.vtt_roll_results;
	v_target public.vtt_tokens;
	v_role text;
	v_is_gm boolean;
	v_session uuid;
begin
	select * into v_roll from public.vtt_rolls where id = p_roll_id and kind = 'roll';
	v_role := public.vtt_require_member(v_roll.campaign_id);
	v_is_gm := public.is_vtt_gm(v_roll.campaign_id) is true;
	if v_role not in ('owner', 'editor') or (v_roll.is_secret and not v_is_gm) then
		raise exception 'Só o mestre ou co-mestre pode aplicar este dano.' using errcode = '42501';
	end if;
	select current_feed_session_id into v_session from public.campaigns
	where id = v_roll.campaign_id for share;
	if v_session is distinct from v_roll.session_id then
		raise exception 'Essa rolagem pertence a outra sessão.' using errcode = '22023';
	end if;

	-- Uma segunda confirmação, inclusive após uma resposta perdida, lê a mesma resolução.
	select * into v_result from public.vtt_roll_results where roll_id = p_roll_id for update;
	if (v_result.details #>> '{attack_damage,target_id}') is null
		or v_result.total not between 1 and 9999 then
		raise exception 'Essa rolagem não tem dano para aplicar.' using errcode = '22023';
	end if;
	if v_result.details #>> '{attack_damage,applied}' = 'true' then
		return jsonb_build_object('applied', true);
	end if;

	select t.* into v_target from public.vtt_tokens t
	join public.vtt_scenes s on s.id = t.scene_id
	where t.id = (v_result.details #>> '{attack_damage,target_id}')::uuid
		and t.scene_id = v_roll.scene_id and s.campaign_id = v_roll.campaign_id
		and t.layer <> 'map'
		and (v_is_gm or (s.is_active and not t.is_hidden and t.layer <> 'gm'))
	for update of t;
	if not found then
		raise exception 'O alvo não está disponível nesta cena.' using errcode = '22023';
	end if;

	perform private.apply_vtt_token_damage(v_target, v_roll.campaign_id, v_result.total,
		coalesce(v_result.details #>> '{attack_damage,critical}', '') = 'true');

	update public.vtt_roll_results
	set details = jsonb_set(details, '{attack_damage,applied}', 'true')
	where roll_id = p_roll_id;
	-- Só o evento da linha pública faz o feed reler os detalhes pela policy existente.
	update public.vtt_rolls set label = label where id = p_roll_id;
	return jsonb_build_object('applied', true);
end;
$$;

notify pgrst, 'reload schema';
commit;
