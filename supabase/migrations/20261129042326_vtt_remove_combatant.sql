create function public.vtt_remove_combatant(p_scene_id uuid, p_combatant_id uuid)
returns table (round integer, turn_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
	v_round integer;
	v_turn_id uuid;
	v_order uuid[];
	v_index integer;
begin
	select s.combat_round, s.combat_turn_id into v_round, v_turn_id
	from public.vtt_scenes as s
	where s.id = p_scene_id
		and public.user_campaign_role(s.campaign_id) in ('owner', 'editor')
	for update;

	if not found then
		raise exception 'Sem permissão para alterar o combate.' using errcode = '42501';
	end if;

	-- Capture a ordem antes de remover a linha para preservar a próxima vez.
	select array_agg(c.id order by c.initiative desc nulls last, c.dex desc nulls last, c.sort_key, c.id)
	into v_order
	from public.vtt_combatants as c
	where c.scene_id = p_scene_id;

	delete from public.vtt_combatants as c
	where c.scene_id = p_scene_id and c.id = p_combatant_id;
	if not found then
		if p_combatant_id = any(v_order) then
			raise exception 'Sem permissão para remover o combatente.' using errcode = '42501';
		end if;
		return query select v_round, v_turn_id;
		return;
	end if;

	if cardinality(v_order) = 1 then
		v_round := null;
		v_turn_id := null;
	elsif p_combatant_id = v_turn_id then
		v_index := array_position(v_order, p_combatant_id);
		if v_index = cardinality(v_order) then
			v_round := v_round + 1;
			v_turn_id := v_order[1];
		else
			v_turn_id := v_order[v_index + 1];
		end if;
	end if;

	update public.vtt_scenes as s
	set combat_round = v_round, combat_turn_id = v_turn_id
	where s.id = p_scene_id
		and (s.combat_round, s.combat_turn_id) is distinct from (v_round, v_turn_id);

	return query select v_round, v_turn_id;
end;
$$;

revoke all on function public.vtt_remove_combatant(uuid, uuid) from public, anon;
grant execute on function public.vtt_remove_combatant(uuid, uuid) to authenticated;
