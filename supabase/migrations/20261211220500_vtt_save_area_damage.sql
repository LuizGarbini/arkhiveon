-- Area damage uses the same HP calculation as a single attack.
alter table public.vtt_save_requests
	add column damage_applied integer check (damage_applied between 0 and 9999);

create function private.apply_vtt_token_damage(
	p_target public.vtt_tokens, p_campaign_id uuid, p_damage integer
)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
	v_character public.characters;
	v_hp numeric;
	v_max numeric;
	v_temp numeric;
	v_hp_after numeric;
	v_temp_after numeric;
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

	if v_character.id is not null and v_character.system <> 'ordem' then
		update public.characters set data = jsonb_set(
			jsonb_set(data, '{health}', to_jsonb(v_hp_after)),
			'{tempHealth}', to_jsonb(v_temp_after)
		) where id = v_character.id;
		if p_target.temp_hp is distinct from v_temp_after then
			update public.vtt_tokens set temp_hp = least(2147483647, v_temp_after)::integer where id = p_target.id;
		end if;
	else
		update public.vtt_tokens set hp_current = v_hp_after::integer, temp_hp = v_temp_after::integer
		where id = p_target.id;
	end if;
end;
$$;
revoke all on function private.apply_vtt_token_damage(public.vtt_tokens, uuid, integer)
	from public, anon, authenticated;

create or replace function public.apply_vtt_targeted_damage(p_roll_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_roll public.vtt_rolls;
	v_result public.vtt_roll_results;
	v_target public.vtt_tokens;
	v_role text;
	v_session uuid;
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

	perform private.apply_vtt_token_damage(v_target, v_roll.campaign_id, v_result.total);

	update public.vtt_roll_results
	set details = jsonb_set(details, '{attack_damage,applied}', 'true')
	where roll_id = p_roll_id;
	-- Só o evento da linha pública faz o feed reler os detalhes pela policy existente.
	update public.vtt_rolls set label = label where id = p_roll_id;
	return jsonb_build_object('applied', true);
end;
$$;

create function public.apply_vtt_save_area_damage(
	p_scene_id uuid,
	p_batch_id uuid,
	p_damage integer,
	p_on_success text
)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
	v_campaign uuid;
	v_count integer;
	v_pending boolean;
	v_applied boolean;
	v_target public.vtt_tokens;
	v_entry record;
begin
	select campaign_id into v_campaign from public.vtt_scenes where id = p_scene_id and is_active;
	if public.user_campaign_role(v_campaign) is distinct from 'owner' then
		raise exception 'Só o mestre pode aplicar dano na cena publicada.' using errcode = '42501';
	end if;

	-- Serializes review, retry and cancellation of the same batch.
	perform 1 from public.vtt_save_requests
	where scene_id = p_scene_id and batch_id = p_batch_id
	order by id for update;
	select count(*), bool_or(total is null), bool_or(damage_applied is not null)
	into v_count, v_pending, v_applied
	from public.vtt_save_requests
	where scene_id = p_scene_id and batch_id = p_batch_id and not cancelled;
	if v_applied then return v_count; end if;
	if v_count = 0 or v_pending then
		raise exception 'Resolva ou cancele as salvaguardas pendentes primeiro.' using errcode = '22023';
	end if;
	if p_damage is null or p_damage not between 1 and 9999
		or p_on_success is null or p_on_success not in ('half', 'none')
	then
		raise exception 'Informe o dano e escolha o efeito de uma salvaguarda bem-sucedida.' using errcode = '22023';
	end if;

	perform 1 from public.vtt_tokens token
	join public.vtt_save_requests request on request.token_id = token.id
	where request.scene_id = p_scene_id and request.batch_id = p_batch_id
		and not request.cancelled and token.scene_id = p_scene_id and token.layer <> 'map'
	order by token.id for update of token;
	if (select count(*) from public.vtt_save_requests request
		join public.vtt_tokens token on token.id = request.token_id
		where request.scene_id = p_scene_id and request.batch_id = p_batch_id and not request.cancelled
			and token.scene_id = p_scene_id and token.layer <> 'map') <> v_count
	then
		raise exception 'Uma das miniaturas saiu da cena. Revise o lote.' using errcode = '22023';
	end if;

	update public.vtt_save_requests
	set damage_applied = case
		when total < dc then p_damage
		when p_on_success = 'half' then p_damage / 2
		else 0 end
	where scene_id = p_scene_id and batch_id = p_batch_id and not cancelled;

	-- Mirrored tokens that share an official HP pool take the largest applicable
	-- amount once. An independent clone still has a separate pool.
	for v_entry in
		select distinct on (pool) token.id as token_id, request.damage_applied,
			case when not token.has_independent_sheet and sheet.system <> 'ordem'
				then 'character:' || sheet.id::text else 'token:' || token.id::text end as pool
		from public.vtt_save_requests request
		join public.vtt_tokens token on token.id = request.token_id
		left join public.characters sheet on sheet.id = token.character_id
		where request.scene_id = p_scene_id and request.batch_id = p_batch_id
			and not request.cancelled and request.damage_applied > 0
		order by pool, request.damage_applied desc, token.id
	loop
		select * into strict v_target from public.vtt_tokens where id = v_entry.token_id;
		begin
			perform private.apply_vtt_token_damage(v_target, v_campaign, v_entry.damage_applied);
		exception when invalid_parameter_value then
			raise exception '%: %', v_target.name, sqlerrm using errcode = '22023';
		end;
	end loop;

	return v_count;
end;
$$;
revoke all on function public.apply_vtt_save_area_damage(uuid, uuid, integer, text) from public, anon;
grant execute on function public.apply_vtt_save_area_damage(uuid, uuid, integer, text) to authenticated;
