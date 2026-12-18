-- A ficha do alvo só muda quando o mestre confirma a rolagem. A associação
-- com o token fica no resultado protegido, fora da linha do feed no realtime.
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
	v_user uuid := auth.uid();
	v_attacker public.vtt_tokens;
	v_target public.vtt_tokens;
	v_secret boolean;
	v_roll jsonb;
begin
	if not exists (select 1 from public.vtt_scenes
		where id = p_scene_id and campaign_id = p_campaign_id and (is_active or v_role = 'owner'))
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
	if v_secret and v_role <> 'owner' then
		raise exception 'Alvo indisponível nesta cena.' using errcode = '42501';
	end if;
	v_roll := public.roll_dice(p_campaign_id, p_scene_id, p_formula, v_secret,
		case when not v_secret then p_label end,
		case when not v_secret then p_character_id end);
	update public.vtt_roll_results
	set details = jsonb_set(details, '{attack_damage}', jsonb_build_object('target_id', v_target.id))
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
	v_character public.characters;
	v_role text;
	v_session uuid;
	v_hp numeric;
	v_max numeric;
	v_temp numeric;
	v_hp_after numeric;
	v_temp_after numeric;
begin
	select * into v_roll from public.vtt_rolls where id = p_roll_id and kind = 'roll';
	v_role := public.vtt_require_member(v_roll.campaign_id);
	if v_role not in ('owner', 'editor') or (v_roll.is_secret and v_role <> 'owner') then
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
		and (v_role = 'owner' or (s.is_active and not t.is_hidden and t.layer <> 'gm'))
	for update of t;
	if not found then
		raise exception 'O alvo não está disponível nesta cena.' using errcode = '22023';
	end if;

	if not v_target.has_independent_sheet and v_target.character_id is not null then
		select * into v_character from public.characters where id = v_target.character_id for update;
		if v_character.id is not null and v_character.system <> 'ordem'
			and v_character.campaign_id is distinct from v_roll.campaign_id then
			raise exception 'A ficha do alvo pertence a outra campanha.' using errcode = '42501';
		end if;
	end if;

	v_hp := v_target.hp_current;
	v_max := v_target.hp_max;
	v_temp := coalesce(v_target.temp_hp, 0);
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
	v_hp_after := greatest(0, v_hp - greatest(0, v_result.total - v_temp));
	v_temp_after := greatest(0, v_temp - v_result.total);

	if v_character.id is not null and v_character.system <> 'ordem' then
		update public.characters set data = jsonb_set(
			jsonb_set(data, '{health}', to_jsonb(v_hp_after)),
			'{tempHealth}', to_jsonb(v_temp_after)
		) where id = v_character.id;
		if v_target.temp_hp is distinct from v_temp_after then
			update public.vtt_tokens set temp_hp = least(2147483647, v_temp_after)::integer where id = v_target.id;
		end if;
	else
		update public.vtt_tokens set hp_current = v_hp_after::integer, temp_hp = v_temp_after::integer
		where id = v_target.id;
	end if;
	update public.vtt_roll_results
	set details = jsonb_set(details, '{attack_damage,applied}', 'true')
	where roll_id = p_roll_id;
	-- Só o evento da linha pública faz o feed reler os detalhes pela policy existente.
	update public.vtt_rolls set label = label where id = p_roll_id;
	return jsonb_build_object('applied', true);
end;
$$;

revoke all on function public.roll_vtt_targeted_damage(uuid, uuid, uuid, uuid, text, text, boolean, uuid),
	public.apply_vtt_targeted_damage(uuid) from public, anon;
grant execute on function public.roll_vtt_targeted_damage(uuid, uuid, uuid, uuid, text, text, boolean, uuid),
	public.apply_vtt_targeted_damage(uuid) to authenticated;
