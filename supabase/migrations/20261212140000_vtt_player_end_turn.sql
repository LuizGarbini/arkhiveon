begin;

create function public.vtt_player_end_turn(
	p_scene_id uuid,
	p_combat_id uuid,
	p_round integer,
	p_turn_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_user uuid := auth.uid();
	v_scene public.vtt_scenes;
	v_order uuid[];
	v_index integer;
begin
	select s.* into v_scene
	from public.vtt_scenes s
	join public.memberships m on m.campaign_id = s.campaign_id
	where s.id = p_scene_id and s.is_active
		and m.user_id = v_user and m.role = 'viewer'
	for no key update of s;
	if not found then
		raise exception 'Você não pode encerrar esse turno.' using errcode = '42501';
	end if;

	-- Confere a vez que o jogador viu, inclusive após uma nova rodada ou combate.
	if v_scene.combat_round is null or v_scene.combat_id is null
		or v_scene.combat_round is distinct from p_round
		or v_scene.combat_id is distinct from p_combat_id
		or v_scene.combat_turn_id is distinct from p_turn_id then
		return false;
	end if;

	perform 1
	from public.vtt_combatants c
	join public.vtt_tokens t on t.id = c.token_id and t.scene_id = c.scene_id
	where c.id = p_turn_id and c.scene_id = p_scene_id
		and t.layer = 'token' and not t.is_locked and not t.is_hidden
		and (
			t.controlled_by @> jsonb_build_array(v_user::text)
			or (not t.has_independent_sheet and exists (
				select 1 from public.characters ch
				where ch.id = t.character_id and (ch.user_id = v_user or ch.created_by = v_user)
			))
		)
	for share of t;
	if not found then
		raise exception 'Você não pode encerrar esse turno.' using errcode = '42501';
	end if;

	-- Inclui combatentes ocultos na ordem real e devolve apenas a confirmação.
	select array_agg(c.id order by c.initiative desc nulls last, c.dex desc nulls last, c.sort_key, c.id)
	into v_order
	from public.vtt_combatants c
	where c.scene_id = p_scene_id;
	v_index := array_position(v_order, p_turn_id);
	if v_index is null then return false; end if;

	update public.vtt_scenes
	set combat_round = p_round + case when v_index = cardinality(v_order) then 1 else 0 end,
		combat_turn_id = coalesce(v_order[v_index + 1], v_order[1])
	where id = p_scene_id;
	return true;
end;
$$;

revoke all on function public.vtt_player_end_turn(uuid, uuid, integer, uuid) from public, anon;
grant execute on function public.vtt_player_end_turn(uuid, uuid, integer, uuid) to authenticated;

commit;
