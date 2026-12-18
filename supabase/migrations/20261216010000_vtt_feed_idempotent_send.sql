-- Feed da mesa: envio idempotente e rótulo secreto fora da linha pública.
--
-- client_key é um uuid sorteado pelo navegador para cada envio. Repetir a mesma
-- chave com a mesma conta devolve a linha que já existe, em vez de criar outra.
-- A chave vai na linha pública de propósito: é assim que o remetente reconhece
-- a própria mensagem quando a resposta se perde e ela chega pelo Realtime.
--
-- O rótulo de uma rolagem secreta passa a morar em vtt_roll_results.details,
-- que só quem pode ver o resultado lê. Os rótulos antigos são movidos para lá.

begin;

alter table public.vtt_rolls add column if not exists client_key uuid;

create unique index if not exists vtt_rolls_author_client_key_idx
	on public.vtt_rolls (author_id, client_key)
	where client_key is not null;

update public.vtt_roll_results o
set details = o.details || jsonb_build_object('label', r.label)
from public.vtt_rolls r
where r.id = o.roll_id and r.is_secret and r.label is not null;

-- A tabela tem identidade FULL: o Realtime mandaria a linha antiga, com o segredo,
-- a quem estiver na mesa. Só durante esta mudança, o evento leva apenas o id.
alter table public.vtt_rolls replica identity default;

update public.vtt_rolls r
set label = null
where r.is_secret and r.label is not null
	and exists (select 1 from public.vtt_roll_results o where o.roll_id = r.id);

alter table public.vtt_rolls replica identity full;

-- Devolve a linha já gravada com esta chave, ou nulo. A trava dura até o fim
-- da transação: dois envios simultâneos da mesma chave não passam juntos.
create function private.vtt_feed_receipt(
	p_author uuid,
	p_client_key uuid,
	p_campaign_id uuid,
	p_kind text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_row public.vtt_rolls;
begin
	perform pg_advisory_xact_lock(
		hashtextextended(p_author::text || ':' || p_client_key::text, 0)
	);
	select * into v_row from public.vtt_rolls
	where author_id = p_author and client_key = p_client_key;
	if v_row.id is null then
		return null;
	end if;
	if v_row.campaign_id is distinct from p_campaign_id or v_row.kind is distinct from p_kind then
		raise exception 'Este envio já foi usado em outra mensagem.' using errcode = '22023';
	end if;
	return v_row.id;
end;
$$;

-- Mesmo corpo de roll_dice (20261211215000), com a chave e o rótulo protegido.
create function private.vtt_roll_dice(
	p_client_key uuid,
	p_campaign_id uuid,
	p_scene_id uuid,
	p_formula text,
	p_secret boolean,
	p_label text,
	p_character_id uuid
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

	if p_client_key is not null then
		v_id := private.vtt_feed_receipt(v_uid, p_client_key, p_campaign_id, 'roll');
		if v_id is not null then
			return (
				select jsonb_build_object(
					'id', r.id,
					'total', o.total,
					'is_secret', r.is_secret,
					'formula', o.details->>'formula'
				)
				from public.vtt_rolls r
				join public.vtt_roll_results o on o.roll_id = r.id
				where r.id = v_id
			);
		end if;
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
	if v_secret and v_label is not null then
		v_details := v_details || jsonb_build_object('label', v_label);
	end if;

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
		is_secret,
		client_key
	) values (
		p_campaign_id,
		p_scene_id,
		v_session,
		v_uid,
		p_character_id,
		'roll',
		case when v_secret then null else v_formula end,
		case when v_secret then null else v_label end,
		null,
		v_secret,
		p_client_key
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

create or replace function public.roll_dice(
	p_campaign_id uuid,
	p_scene_id uuid,
	p_formula text,
	p_secret boolean,
	p_label text,
	p_character_id uuid default null
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
	select private.vtt_roll_dice(
		null, p_campaign_id, p_scene_id, p_formula, p_secret, p_label, p_character_id
	);
$$;

create function public.roll_dice_once(
	p_client_key uuid,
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
set search_path = ''
as $$
begin
	if p_client_key is null then
		raise exception 'Envio sem identificação.' using errcode = '22023';
	end if;
	return private.vtt_roll_dice(
		p_client_key, p_campaign_id, p_scene_id, p_formula, p_secret, p_label, p_character_id
	);
end;
$$;

create function private.vtt_post_message(
	p_client_key uuid,
	p_campaign_id uuid,
	p_scene_id uuid,
	p_message text,
	p_character_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
	v_uid uuid := auth.uid();
	v_role text;
	v_message text := btrim(p_message);
	v_session uuid;
	v_id uuid;
begin
	v_role := public.vtt_require_member(p_campaign_id);
	if v_message is null or char_length(v_message) < 1 or char_length(v_message) > 2000 then
		raise exception 'A mensagem precisa ter de 1 a 2000 caracteres.'
			using errcode = '22023';
	end if;

	if p_client_key is not null then
		v_id := private.vtt_feed_receipt(v_uid, p_client_key, p_campaign_id, 'chat');
		if v_id is not null then
			return v_id;
		end if;
	end if;

	perform public.vtt_assert_scene(p_campaign_id, p_scene_id);
	perform public.vtt_assert_character(p_campaign_id, p_character_id, v_role);

	v_session := public.vtt_open_feed_session(p_campaign_id, v_uid, false);

	insert into public.vtt_rolls (
		campaign_id, scene_id, session_id, author_id, character_id,
		kind, message, is_secret, client_key
	) values (
		p_campaign_id, p_scene_id, v_session, v_uid, p_character_id,
		'chat', v_message, false, p_client_key
	)
	returning id into v_id;

	return v_id;
end;
$$;

create or replace function public.post_table_message(
	p_campaign_id uuid,
	p_scene_id uuid,
	p_message text,
	p_character_id uuid default null
)
returns uuid
language sql
security definer
set search_path = ''
as $$
	select private.vtt_post_message(
		null, p_campaign_id, p_scene_id, p_message, p_character_id
	);
$$;

create function public.post_table_message_once(
	p_client_key uuid,
	p_campaign_id uuid,
	p_scene_id uuid,
	p_message text,
	p_character_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
	if p_client_key is null then
		raise exception 'Envio sem identificação.' using errcode = '22023';
	end if;
	return private.vtt_post_message(
		p_client_key, p_campaign_id, p_scene_id, p_message, p_character_id
	);
end;
$$;

revoke all on function private.vtt_feed_receipt(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function private.vtt_roll_dice(uuid, uuid, uuid, text, boolean, text, uuid) from public, anon, authenticated;
revoke all on function private.vtt_post_message(uuid, uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.roll_dice_once(uuid, uuid, uuid, text, boolean, text, uuid) from public, anon;
revoke all on function public.post_table_message_once(uuid, uuid, uuid, text, uuid) from public, anon;
grant execute on function public.roll_dice_once(uuid, uuid, uuid, text, boolean, text, uuid) to authenticated;
grant execute on function public.post_table_message_once(uuid, uuid, uuid, text, uuid) to authenticated;

commit;
