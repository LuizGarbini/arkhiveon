-- Select one of two d20 rolls before applying the modifier. Both dice are
-- retained in the existing result payload and the formula identifies the mode.
create or replace function public.roll_dice(
	p_campaign_id uuid,
	p_scene_id uuid,
	p_formula text,
	p_secret boolean,
	p_label text,
	p_character_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
	v_uid uuid := auth.uid();
	v_role text;
	v_secret boolean := coalesce(p_secret, false);
	v_label text := nullif(btrim(p_label), '');
	v_parsed jsonb;
	v_keep_match text[];
	v_count integer;
	v_faces integer;
	v_mod integer;
	v_formula text;
	v_rolls jsonb := '[]'::jsonb;
	v_die integer;
	v_sum integer := 0;
	v_total integer;
	v_session uuid;
	v_id uuid;
	v_details jsonb;
	v_pool jsonb;
	v_n integer;
	v_i integer;
begin
	v_role := public.vtt_require_member(p_campaign_id);
	if v_secret and v_role not in ('owner', 'editor') then
		raise exception 'Só o mestre pode rolar em segredo.'
			using errcode = '42501';
	end if;
	if v_label is not null and char_length(v_label) > 80 then
		raise exception 'O rótulo pode ter no máximo 80 caracteres.'
			using errcode = '22023';
	end if;

	perform public.vtt_assert_scene(p_campaign_id, p_scene_id);
	perform public.vtt_assert_character(p_campaign_id, p_character_id, v_role);

	if char_length(p_formula) <= 200 then
		v_keep_match := regexp_match(
			lower(regexp_replace(p_formula, '\s+', '', 'g')),
			'^2d20(kh1|kl1)([+-][0-9]{1,7})?$'
		);
	end if;
	v_parsed := public.parse_dice_formula(
		case when v_keep_match is null then p_formula else
			'2d20' || coalesce(v_keep_match[2], '') end
	);
	v_mod := (v_parsed->>'modifier')::integer;
	v_formula := v_parsed->>'formula';
	if v_keep_match is not null then
		v_formula := '2d20' || v_keep_match[1] || substring(v_formula from 5);
	end if;

	for v_pool in
		select value from jsonb_array_elements(coalesce(v_parsed->'pools', '[]'::jsonb))
	loop
		v_n := (v_pool->>'count')::integer;
		v_faces := (v_pool->>'faces')::integer;
		for v_i in 1..v_n loop
			v_die := floor(random() * v_faces)::integer + 1;
			if v_die < 1 or v_die > v_faces then
				raise exception 'Falha ao gerar o dado.'
					using errcode = '55000';
			end if;
			v_rolls := v_rolls || jsonb_build_array(v_die);
			v_sum := v_sum + v_die;
		end loop;
	end loop;

	v_count := (v_parsed->>'count')::integer;
	v_faces := (v_parsed->>'faces')::integer;
	if v_keep_match is not null then
		if v_keep_match[1] = 'kh1' then
			v_sum := greatest((v_rolls->>0)::integer, (v_rolls->>1)::integer);
		else
			v_sum := least((v_rolls->>0)::integer, (v_rolls->>1)::integer);
		end if;
	end if;
	v_total := v_sum + v_mod;
	v_session := public.vtt_open_feed_session(p_campaign_id, v_uid, false);

	v_details := jsonb_build_object(
		'formula', v_formula,
		'count', v_count,
		'faces', v_faces,
		'modifier', v_mod,
		'rolls', v_rolls,
		'pools', v_parsed->'pools'
	);

	insert into public.vtt_rolls (
		campaign_id,
		scene_id,
		session_id,
		author_id,
		character_id,
		kind,
		formula,
		label,
		message,
		is_secret
	) values (
		p_campaign_id,
		p_scene_id,
		v_session,
		v_uid,
		p_character_id,
		'roll',
		case when v_secret then null else v_formula end,
		v_label,
		null,
		v_secret
	)
	returning id into v_id;

	insert into public.vtt_roll_results (roll_id, total, details)
	values (v_id, v_total, v_details);

	return jsonb_build_object(
		'id', v_id,
		'total', v_total,
		'is_secret', v_secret,
		'formula', v_formula
	);
end;
$$;
