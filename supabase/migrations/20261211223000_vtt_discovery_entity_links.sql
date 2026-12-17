begin;

-- The hidden card and its references share the same access and reveal rules.
alter table public.vtt_scene_discoveries
	add column entity_links jsonb not null default '[]'::jsonb
	constraint vtt_discovery_entity_links_array check (
		case when jsonb_typeof(entity_links) = 'array'
			then jsonb_array_length(entity_links) <= 32
			else false end
	);

create or replace function public.vtt_discoveries_for_player(p_scene_id uuid, p_token_id uuid default null)
returns jsonb
language sql stable security definer set search_path = ''
as $$
	select coalesce(jsonb_agg(
		jsonb_build_object(
			'id', clue.id,
			'label', clue.label,
			'hint', clue.hint,
			'skill', clue.skill,
			'x_ratio', case when access.nearby then clue.x_ratio end,
			'y_ratio', case when access.nearby then clue.y_ratio end,
			'nearby', access.nearby,
			'found', coalesce(a.found, false),
			'kind', case when a.triggered_body is not null then 'trap' when a.found then clue.kind end,
			'triggered', a.triggered_body is not null,
			'title', case when a.triggered_body is not null then 'Armadilha acionada'
				when a.found then clue.title end,
			'body', coalesce(a.triggered_body, case when a.found then clue.body end),
			'entity_links', case when a.found and a.triggered_body is null then clue.entity_links end,
			'total', a.total,
			'reward', public.vtt_discovery_reward(clue, a)
		) order by clue.created_at, clue.id
	), '[]'::jsonb)
	from public.vtt_scene_discoveries clue
	left join public.vtt_discovery_attempts a
		on a.discovery_id = clue.id and a.user_id = auth.uid()
	cross join lateral (
		select a.triggered_body is null and public.vtt_discovery_within_reach(clue, p_token_id) as nearby
	) access
	where clue.scene_id = p_scene_id
		and public.vtt_player_discovery_scene(p_scene_id)
		and ((a.found is distinct from false and access.nearby) or a.found or a.triggered_body is not null);
$$;

create or replace function public.vtt_attempt_discovery(
	p_scene_id uuid,
	p_discovery_id uuid,
	p_token_id uuid,
	p_total integer default null,
	p_modifier integer default 0
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_discovery public.vtt_scene_discoveries;
	v_attempt public.vtt_discovery_attempts;
	v_die integer;
	v_total integer;
begin
	if not public.vtt_player_discovery_scene(p_scene_id) then
		raise exception 'Pista indisponível.' using errcode = '42501';
	end if;

	select * into v_discovery
	from public.vtt_scene_discoveries
	where id = p_discovery_id and scene_id = p_scene_id
	for share;

	if not found or not public.vtt_discovery_within_reach(v_discovery, p_token_id) then
		raise exception 'Pista indisponível.' using errcode = '42501';
	end if;

	if p_total is null then
		if p_modifier is null or p_modifier not between -99 and 99 then
			raise exception 'Modificador inválido.' using errcode = '22023';
		end if;
		v_die := floor(random() * 20)::integer + 1;
		v_total := v_die + p_modifier;
	elsif p_total between -999 and 999 then
		v_total := p_total;
	else
		raise exception 'Total inválido.' using errcode = '22023';
	end if;

	insert into public.vtt_discovery_attempts (discovery_id, user_id, total, die, found, triggered_body)
	values (p_discovery_id, auth.uid(), v_total, v_die, v_total >= v_discovery.difficulty,
		case when v_discovery.kind = 'trap' and v_total < v_discovery.difficulty then v_discovery.trap_consequence end
	)
	on conflict (discovery_id, user_id) do nothing
	returning * into v_attempt;

	if not found then
		select * into strict v_attempt from public.vtt_discovery_attempts
		where discovery_id = p_discovery_id and user_id = auth.uid();
	end if;

	return jsonb_build_object(
		'found', v_attempt.found,
		'total', v_attempt.total,
		'die', v_attempt.die,
		'kind', case when v_attempt.triggered_body is not null then 'trap' when v_attempt.found then v_discovery.kind end,
		'triggered', v_attempt.triggered_body is not null,
		'title', case when v_attempt.triggered_body is not null then 'Armadilha acionada'
			when v_attempt.found then v_discovery.title end,
		'body', coalesce(v_attempt.triggered_body, case when v_attempt.found then v_discovery.body end),
		'entity_links', case when v_attempt.found and v_attempt.triggered_body is null then v_discovery.entity_links end,
		'reward', public.vtt_discovery_reward(v_discovery, v_attempt)
	);
end;
$$;

commit;
