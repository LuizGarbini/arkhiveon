-- Conversa trivial não pede dado. O jogador recebe só o aviso de que a pista
-- dispensa teste; a dificuldade das outras continua privada. A carta
-- compartilhada passa a dizer qual personagem a mostrou.
-- As assinaturas antigas não mudam: o site anterior segue funcionando.

create or replace function public.vtt_discoveries_for_player(
	p_scene_id uuid,
	p_token_id uuid default null
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select coalesce(jsonb_agg(
		case when clue.shared_letter is not null then
			jsonb_build_object(
				'id', clue.id,
				'title', clue.shared_letter->>'title',
				'body', clue.shared_letter->>'body',
				'entity_links', clue.shared_letter->'entity_links',
				'label', clue.shared_letter->>'title',
				'hint', '',
				'skill', '',
				'nearby', false,
				'found', true,
				'kind', 'letter',
				'share_status', 'shared',
				'shared_by', clue.shared_letter->>'shared_by'
			)
		else
			jsonb_build_object(
				'id', clue.id,
				'label', clue.label,
				'hint', clue.hint,
				'skill', clue.skill,
				'x_ratio', case when access.nearby then clue.x_ratio end,
				'y_ratio', case when access.nearby then clue.y_ratio end,
				'nearby', access.nearby,
				'direct_open', clue.difficulty = 0,
				'no_test', clue.kind = 'letter' and clue.difficulty <= 1,
				'found', coalesce(a.found, false),
				'kind', case when a.triggered_body is not null then 'trap' when a.found then clue.kind end,
				'triggered', a.triggered_body is not null,
				'trap_damage', a.trap_damage,
				'trap_damage_applied', a.trap_damage_applied,
				'title', case when a.triggered_body is not null then 'Armadilha acionada'
					when a.found then clue.title end,
				'body', coalesce(a.triggered_body, case when a.found then clue.body end),
				'entity_links', case when a.found and a.triggered_body is null then clue.entity_links end,
				'total', a.total,
				'reward', public.vtt_discovery_reward(clue, a),
				'share_status', case when a.found and clue.kind = 'letter' then 'available' end
			)
		end order by clue.created_at, clue.id
	), '[]'::jsonb)
	from public.vtt_scene_discoveries clue
	left join public.vtt_discovery_attempts a
		on a.discovery_id = clue.id and a.user_id = auth.uid()
	cross join lateral (
		select clue.shared_letter is null and a.triggered_body is null
			and public.vtt_discovery_within_reach(clue, p_token_id) as nearby
	) access
	where clue.scene_id = p_scene_id
		and public.vtt_player_discovery_scene(p_scene_id)
		and (
			clue.shared_letter is not null or (a.found is distinct from false and access.nearby)
			or a.found or a.triggered_body is not null
		);
$$;

create or replace function public.vtt_talk_discovery(
	p_scene_id uuid,
	p_discovery_id uuid,
	p_token_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
	if not public.vtt_player_discovery_scene(p_scene_id) then
		raise exception 'Conversa indisponível.' using errcode = '42501';
	end if;

	-- O mestre pode voltar a exigir teste enquanto o jogador está com a janela
	-- aberta. Sem esta conferência, a única tentativa dele seria gasta.
	perform 1 from public.vtt_scene_discoveries
	where id = p_discovery_id and scene_id = p_scene_id
		and kind = 'letter' and difficulty <= 1
	for share;
	if not found then
		raise exception 'Conversa indisponível.' using errcode = '42501';
	end if;

	-- A tentativa comum confere alcance, visão e quem controla a peça.
	return public.vtt_attempt_discovery(p_scene_id, p_discovery_id, p_token_id, 1);
end;
$$;

revoke all on function public.vtt_talk_discovery(uuid, uuid, uuid) from public, anon;
grant execute on function public.vtt_talk_discovery(uuid, uuid, uuid) to authenticated;

create or replace function public.vtt_share_discovery_letter(
	p_scene_id uuid,
	p_discovery_id uuid,
	p_title text,
	p_body text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_letter public.vtt_scene_discoveries;
	v_actor text;
begin
	perform 1 from public.vtt_scenes scene
	where scene.id = p_scene_id and scene.is_active
		and public.vtt_player_discovery_scene(scene.id)
	for share;
	if not found then
		raise exception 'A carta só pode ser compartilhada na cena publicada.' using errcode = '42501';
	end if;

	select * into v_letter
	from public.vtt_scene_discoveries clue
	where clue.id = p_discovery_id
		and clue.scene_id = p_scene_id
		and clue.kind = 'letter'
		and exists (
			select 1 from public.vtt_discovery_attempts a
			where a.discovery_id = clue.id and a.user_id = auth.uid() and a.found
		)
	for update;
	if not found then
		raise exception 'Só quem encontrou a carta pode compartilhá-la.' using errcode = '42501';
	end if;

	if v_letter.shared_letter is null then
		if v_letter.title is distinct from p_title or v_letter.body is distinct from p_body then
			raise exception 'A carta foi editada. Feche e reabra a carta antes de compartilhar.' using errcode = '40001';
		end if;
		select nullif(btrim(a.actor_name), '') into v_actor
		from public.vtt_discovery_attempts a
		where a.discovery_id = v_letter.id and a.user_id = auth.uid();
		update public.vtt_scene_discoveries
		set shared_letter = jsonb_strip_nulls(jsonb_build_object(
			'title', v_letter.title, 'body', v_letter.body,
			'entity_links', v_letter.entity_links, 'shared_by', v_actor
		))
		where id = v_letter.id;
	end if;
	return true;
end;
$$;

notify pgrst, 'reload schema';
