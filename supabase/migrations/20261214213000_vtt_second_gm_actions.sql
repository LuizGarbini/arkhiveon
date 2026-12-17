-- Só os poderes exclusivos do mestre no tabuleiro passam a consultar a
-- delegação. CREATE OR REPLACE mantém as assinaturas, as ACLs e os triggers.
-- A associação da campanha, as fichas e as permissões de editor não mudam.

alter policy "Owners manage passages within one campaign" on public.vtt_scene_passages
	using (exists (
		select 1 from public.vtt_scenes source
		join public.vtt_scenes destination on destination.campaign_id = source.campaign_id
		where source.id = vtt_scene_passages.scene_id
			and destination.id = vtt_scene_passages.destination_scene_id
			and public.is_vtt_gm(source.campaign_id)
	))
	with check (exists (
		select 1 from public.vtt_scenes source
		join public.vtt_scenes destination on destination.campaign_id = source.campaign_id
		where source.id = vtt_scene_passages.scene_id
			and destination.id = vtt_scene_passages.destination_scene_id
			and public.is_vtt_gm(source.campaign_id)
	));

alter policy "Campaign owner reviews passage requests" on public.vtt_passage_requests
	using (exists (
		select 1 from public.vtt_scenes scene
		where scene.id = vtt_passage_requests.scene_id and public.is_vtt_gm(scene.campaign_id)
	));

alter policy "Owner reads the original area" on public.vtt_save_area_footprints
	using (exists (
		select 1 from public.vtt_scenes scene
		where scene.id = vtt_save_area_footprints.scene_id and public.is_vtt_gm(scene.campaign_id)
	));

-- As políticas de cena e de token também se aplicam aos dados relacionados.
-- Fora do piloto, ou para quem não é o editor limitado, valem as regras
-- anteriores. No histórico, um token apagado poderia revelar o nome oculto.
create policy "Pilot filters independent sheets" on public.vtt_token_sheets as restrictive
	for select to authenticated using (exists (
		select 1 from public.vtt_scenes s where s.id = vtt_token_sheets.scene_id
		and (not public.vtt_limited_editor(s.campaign_id) or exists (
			select 1 from public.vtt_tokens t where t.id = vtt_token_sheets.token_id and t.scene_id = s.id
		))
	));
create policy "Pilot filters token paths" on public.vtt_token_moves as restrictive
	for select to authenticated using (exists (
		select 1 from public.vtt_scenes s where s.id = vtt_token_moves.scene_id
		and (not public.vtt_limited_editor(s.campaign_id) or exists (
			select 1 from public.vtt_tokens t where t.id = vtt_token_moves.token_id and t.scene_id = s.id
		))
	));
create policy "Pilot filters initiative" on public.vtt_combatants as restrictive
	for select to authenticated using (exists (
		select 1 from public.vtt_scenes s where s.id = vtt_combatants.scene_id
		and (not public.vtt_limited_editor(s.campaign_id) or exists (
			select 1 from public.vtt_tokens t where t.id = vtt_combatants.token_id and t.scene_id = s.id
		))
	));
create policy "Pilot filters secret results" on public.vtt_roll_results as restrictive
	for select to authenticated using (exists (
		select 1 from public.vtt_rolls r where r.id = vtt_roll_results.roll_id
		and (not r.is_secret or not public.vtt_limited_editor(r.campaign_id))
	));

-- Travessia de grupos e fichas independentes.

create or replace function public.guard_vtt_token_independent_sheet()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if new.has_independent_sheet is distinct from old.has_independent_sheet
		or (
			old.has_independent_sheet and new.scene_id is distinct from old.scene_id
			and not exists (
				select 1 from public.vtt_scenes source
				join public.vtt_scenes destination on destination.campaign_id = source.campaign_id
				where source.id = old.scene_id and destination.id = new.scene_id
					and public.is_vtt_gm(source.campaign_id)
			)
		)
	then
		raise exception 'A ficha independente pertence a este token e à sua campanha.' using errcode = '23514';
	end if;
	return new;
end;
$$;

create or replace function public.vtt_publish_passage_party(
	p_source_id uuid,
	p_scene_id uuid,
	p_arrival_x double precision,
	p_arrival_y double precision,
	p_positions jsonb
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
	v_campaign uuid;
	v_destination public.vtt_scenes;
	v_round integer;
	v_count int;
	v_updated int;
begin
	select source.campaign_id into v_campaign
	from public.vtt_scenes source
	where source.id = p_source_id;

	if auth.uid() is null or v_campaign is null
		or public.is_vtt_gm(v_campaign) is not true
	then
		raise exception 'Só o mestre pode levar tokens pela passagem.' using errcode = '42501';
	end if;

	perform 1 from public.campaigns where id = v_campaign for update;
	if not found then
		raise exception 'A campanha não está disponível.' using errcode = '42501';
	end if;

	-- Serializa a passagem com o início e o encerramento do combate.
	select combat_round into v_round
	from public.vtt_scenes
	where id = p_source_id and campaign_id = v_campaign
	for no key update;
	if not found then
		raise exception 'A cena de origem não está disponível.' using errcode = '42501';
	end if;

	select destination.* into v_destination
	from public.vtt_scenes destination
	join public.vtt_scene_passages passage on passage.destination_scene_id = destination.id
	where destination.id = p_scene_id and destination.campaign_id = v_campaign
		and passage.scene_id = p_source_id
	limit 1
	for update of destination;
	if not found then
		raise exception 'A passagem entre essas cenas não está disponível.' using errcode = '42501';
	end if;

	if jsonb_typeof(p_positions) is distinct from 'array' then
		raise exception 'Posições de chegada inválidas.' using errcode = '22023';
	end if;
	v_count := jsonb_array_length(p_positions);
	if v_count not between 1 and 16 or p_arrival_x is null or p_arrival_y is null
		or exists (
			select 1 from jsonb_to_recordset(p_positions) as position(id uuid, x double precision, y double precision)
			where position.id is null or position.x is null or position.y is null
				or not (
					position.x between 0 and v_destination.width * v_destination.map_scale
					and position.y between 0 and v_destination.height * v_destination.map_scale
				)
		)
		or (select count(distinct position.id) from jsonb_to_recordset(p_positions) as position(id uuid)) <> v_count
	then
		raise exception 'Posições de chegada inválidas.' using errcode = '22023';
	end if;

	-- Edições de iniciativa bloqueiam o combatente antes do token.
	perform 1
	from public.vtt_combatants combatant
	join jsonb_to_recordset(p_positions) as position(id uuid) on position.id = combatant.token_id
	where combatant.scene_id = p_source_id
	order by combatant.id
	for update of combatant;

	perform 1
	from public.vtt_tokens token
	join jsonb_to_recordset(p_positions) as position(id uuid) on position.id = token.id
	where token.scene_id = p_source_id
	order by token.id
	for no key update of token;

	if v_round is not null then
		if exists (
			select 1 from public.vtt_combatants combatant
			join jsonb_to_recordset(p_positions) as position(id uuid) on position.id = combatant.token_id
			where combatant.scene_id = p_source_id
		) then
			raise exception 'Encerre o combate antes de levar pela passagem os tokens que estão na iniciativa.'
				using errcode = '23514';
		end if;
	else
		-- Só saem da fila os tokens que estão mudando de cena.
		delete from public.vtt_combatants combatant
		using jsonb_to_recordset(p_positions) as position(id uuid)
		where combatant.scene_id = p_source_id and combatant.token_id = position.id;
	end if;

	update public.vtt_tokens token
	set scene_id = p_scene_id, x = position.x, y = position.y
	from jsonb_to_recordset(p_positions) as position(id uuid, x double precision, y double precision)
	where token.id = position.id and token.scene_id = p_source_id and token.layer = 'token'
		and not token.is_locked and not token.is_hidden;
	get diagnostics v_updated = row_count;
	if v_updated <> v_count then
		raise exception 'A seleção de tokens mudou. Selecione o grupo novamente.' using errcode = '40001';
	end if;

	return public.publish_scene_at(p_scene_id, p_arrival_x, p_arrival_y);
end;
$$;

-- Salvaguardas. A versão que recebe a geometria da área chama esta mesma RPC.

create or replace function public.vtt_may_see_save_request(p_scene_id uuid, p_token_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
	select exists (
		select 1 from public.vtt_scenes scene
		join public.memberships member on member.campaign_id = scene.campaign_id
		join public.vtt_tokens token on token.scene_id = scene.id
		where scene.id = p_scene_id and token.id = p_token_id
			and member.user_id = auth.uid()
			and (
				public.is_vtt_gm(scene.campaign_id)
				or (member.role = 'editor' and not token.is_hidden and token.layer <> 'gm'
					and (scene.is_active or not public.vtt_limited_editor(scene.campaign_id)))
				or (
					scene.is_active and token.layer = 'token'
					and not token.is_hidden and not token.is_locked
					and (
						token.controlled_by ? auth.uid()::text
						or exists (
							select 1 from public.characters sheet where sheet.id = token.character_id
								and sheet.campaign_id = scene.campaign_id
								and auth.uid() in (sheet.user_id, sheet.created_by)
						)
					)
				)
			)
	)
$$;

create or replace function public.request_vtt_saves(
	p_scene_id uuid, p_batch_id uuid, p_ids uuid[], p_ability text, p_dc integer, p_label text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
	v_campaign uuid;
	v_count integer;
begin
	select campaign_id into v_campaign from public.vtt_scenes where id = p_scene_id and is_active;
	if public.is_vtt_gm(v_campaign) is not true then
		raise exception 'Só o mestre pode solicitar salvaguardas na cena publicada.' using errcode = '42501';
	end if;
	v_count := coalesce(cardinality(p_ids), 0);
	if p_batch_id is null or v_count not between 1 and 50
		or (select count(distinct item) from unnest(p_ids) item) <> v_count
		or p_dc is null or p_dc < 1
		or p_ability is null or p_ability not in ('strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma')
		or p_label is null or length(btrim(p_label)) not between 1 and 80
	then
		raise exception 'Revise os alvos, o atributo e a CD da salvaguarda.' using errcode = '22023';
	end if;
	if (select count(*) from public.vtt_tokens where id = any(p_ids)
		and scene_id = p_scene_id and layer <> 'map') <> v_count
	then
		raise exception 'A seleção mudou. Revise os alvos do molde.' using errcode = '22023';
	end if;

	insert into public.vtt_save_requests (batch_id, scene_id, token_id, requested_by, ability, dc, label)
	select p_batch_id, p_scene_id, token_id, auth.uid(), p_ability, p_dc, btrim(p_label)
	from unnest(p_ids) token_id
	on conflict (batch_id, token_id) do nothing;
end;
$$;

create or replace function public.answer_vtt_save(
	p_request_id uuid, p_modifier integer, p_mode text default 'normal'
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
	v_request public.vtt_save_requests;
	v_scene public.vtt_scenes;
	v_token public.vtt_tokens;
	v_formula text;
	v_roll jsonb;
	v_secret boolean;
begin
	select * into v_request from public.vtt_save_requests where id = p_request_id for update;
	if not found or not public.vtt_may_see_save_request(v_request.scene_id, v_request.token_id) then
		raise exception 'A salvaguarda não está disponível para você.' using errcode = '42501';
	end if;
	if v_request.total is not null then
		return jsonb_build_object('total', v_request.total, 'roll_id', v_request.roll_id);
	end if;
	select * into v_scene from public.vtt_scenes where id = v_request.scene_id and is_active;
	select * into v_token from public.vtt_tokens where id = v_request.token_id
		and scene_id = v_request.scene_id and layer <> 'map' for share;
	if v_scene.id is null or v_token.id is null or v_request.cancelled then
		raise exception 'A salvaguarda foi cancelada ou saiu da cena ativa.' using errcode = '22023';
	end if;
	if p_modifier is null or p_modifier not between -1000000 and 1000000
		or p_mode is null or p_mode not in ('normal', 'kh1', 'kl1')
	then
		raise exception 'Informe um modificador e um modo válidos.' using errcode = '22023';
	end if;
	v_secret := v_token.is_hidden or v_token.layer = 'gm';
	if v_secret and public.is_vtt_gm(v_scene.campaign_id) is not true then
		raise exception 'A salvaguarda não está disponível para você.' using errcode = '42501';
	end if;

	v_formula := case p_mode when 'normal' then '1d20' else '2d20' || p_mode end
		|| case when p_modifier > 0 then '+' || p_modifier::text
			when p_modifier < 0 then p_modifier::text else '' end;
	v_roll := public.roll_dice(
		v_scene.campaign_id,
		v_scene.id,
		v_formula,
		v_secret,
		case when not v_secret then left('Salvaguarda de ' ||
			case v_request.ability
				when 'strength' then 'Força' when 'dexterity' then 'Destreza'
				when 'constitution' then 'Constituição' when 'intelligence' then 'Inteligência'
				when 'wisdom' then 'Sabedoria' when 'charisma' then 'Carisma'
			end || ' · ' || v_token.name, 80) end,
		null
	);
	update public.vtt_save_requests
	set roll_id = (v_roll->>'id')::uuid, total = (v_roll->>'total')::integer
	where id = p_request_id;

	return jsonb_build_object('total', v_roll->'total', 'roll_id', v_roll->'id');
end;
$$;

create or replace function public.cancel_vtt_saves(p_scene_id uuid, p_batch_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
	if not exists (
		select 1 from public.vtt_scenes where id = p_scene_id and public.is_vtt_gm(campaign_id)
	) then
		raise exception 'Só o mestre pode cancelar este pedido.' using errcode = '42501';
	end if;
	update public.vtt_save_requests set cancelled = true
	where scene_id = p_scene_id and batch_id = p_batch_id and total is null;
end;
$$;

create or replace function public.apply_vtt_save_area_damage(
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
	if public.is_vtt_gm(v_campaign) is not true then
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

-- Dano contra alvos ocultos ou em cenas ainda em preparação.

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

	perform private.apply_vtt_token_damage(v_target, v_roll.campaign_id, v_result.total);

	update public.vtt_roll_results
	set details = jsonb_set(details, '{attack_damage,applied}', 'true')
	where roll_id = p_roll_id;
	-- Só o evento da linha pública faz o feed reler os detalhes pela policy existente.
	update public.vtt_rolls set label = label where id = p_roll_id;
	return jsonb_build_object('applied', true);
end;
$$;

-- Estas RPCs SECURITY DEFINER ignoram a RLS das cenas, então conferem a
-- delegação explicitamente. Fora do piloto o editor mantém o acesso anterior.

create or replace function public.publish_scene_at(
	p_scene_id uuid,
	p_arrival_x double precision,
	p_arrival_y double precision
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_campaign_id uuid;
	v_seen uuid;
	v_role text;
	v_updated int;
begin
	if auth.uid() is null then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	select s.campaign_id
	into v_campaign_id
	from public.vtt_scenes s
	where s.id = p_scene_id;

	if v_campaign_id is null then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	-- Trava a campanha: duas publicações não intercalam o par de updates.
	perform 1
	from public.campaigns
	where id = v_campaign_id
	for update;

	if not found then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	-- A cena pode ter sumido, ou mudado de campanha, enquanto esperávamos o lock.
	select s.campaign_id
	into v_seen
	from public.vtt_scenes s
	where s.id = p_scene_id;

	if v_seen is distinct from v_campaign_id then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	v_role := public.user_campaign_role(v_campaign_id);
	-- NULL (não-membro) não cai em NOT IN: em PL/pgSQL isso seria falso.
	if v_role is null or v_role not in ('owner', 'editor')
		or public.vtt_limited_editor(v_campaign_id) then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	if (p_arrival_x is null) <> (p_arrival_y is null)
		or (p_arrival_x is not null and not (
			p_arrival_x between 0 and 1 and p_arrival_y between 0 and 1
		))
	then
		raise exception 'ponto de chegada inválido' using errcode = '22023';
	end if;

	update public.vtt_scenes
	set is_active = false, arrival_x_ratio = null, arrival_y_ratio = null
	where campaign_id = v_campaign_id
		and id <> p_scene_id
		and is_active;

	update public.vtt_scenes
	set is_active = true, arrival_x_ratio = p_arrival_x, arrival_y_ratio = p_arrival_y
	where id = p_scene_id
		and campaign_id = v_campaign_id;

	get diagnostics v_updated = row_count;
	if v_updated <> 1 then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	return p_scene_id;
end;
$$;

create or replace function public.scale_scene_geometry(
	p_scene_id uuid,
	p_factor double precision
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_campaign_id uuid;
	v_role text;
	v_scale double precision;
	v_next double precision;
begin
	if auth.uid() is null then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	select s.campaign_id, s.map_scale
	into v_campaign_id, v_scale
	from public.vtt_scenes s
	where s.id = p_scene_id
	for update;

	if v_campaign_id is null then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	v_role := public.user_campaign_role(v_campaign_id);
	if v_role is null or v_role not in ('owner', 'editor')
		or public.vtt_limited_editor(v_campaign_id) then
		raise exception 'sem permissão' using errcode = '42501';
	end if;

	-- (0, 8] no fator e na escala resultante. Quem não é mestre já saiu acima.
	if p_factor is null
		or p_factor <= 0
		or p_factor > 8
		or p_factor <> p_factor
	then
		raise exception 'fator inválido' using errcode = '22023';
	end if;

	v_next := v_scale * p_factor;
	if v_next is null
		or v_next <= 0
		or v_next > 8
		or v_next <> v_next
	then
		raise exception 'fator inválido' using errcode = '22023';
	end if;

	update public.vtt_tokens
	set x = x * p_factor,
		y = y * p_factor
	where scene_id = p_scene_id;

	update public.vtt_walls
	set x1 = x1 * p_factor,
		y1 = y1 * p_factor,
		x2 = x2 * p_factor,
		y2 = y2 * p_factor
	where scene_id = p_scene_id;

	update public.vtt_scenes
	set map_scale = v_next
	where id = p_scene_id
		and campaign_id = v_campaign_id;
end;
$$;

create or replace function public.vtt_explored_access(p_scene_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	v_role text;
begin
	v_role := public.user_scene_campaign_role(p_scene_id);
	if v_role is null then
		raise exception 'Sem acesso a esta cena.' using errcode = '42501';
	end if;
	if not exists (
		select 1 from public.vtt_scenes s where s.id = p_scene_id
			and (s.is_active or (v_role <> 'viewer' and not public.vtt_limited_editor(s.campaign_id)))
	) then
		raise exception 'Sem acesso a esta cena.' using errcode = '42501';
	end if;
	return v_role;
end;
$$;

create or replace function public.reset_scene_explored(p_scene_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
	if not exists (
		select 1 from public.vtt_scenes s where s.id = p_scene_id
			and public.user_campaign_role(s.campaign_id) in ('owner', 'editor')
			and not public.vtt_limited_editor(s.campaign_id)
	) then
		raise exception 'Só o mestre ou co-mestre pode esquecer o mapa.' using errcode = '42501';
	end if;
	delete from public.vtt_scene_explored where scene_id = p_scene_id;
end;
$$;

create or replace function public.unexplore_scene_cells(
	p_scene_id uuid,
	p_cell_px integer,
	p_cols integer,
	p_rows integer,
	p_cells integer[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_row public.vtt_scene_explored%rowtype;
	v_bits bytea;
	v_total integer;
	v_cell integer;
begin
	if auth.uid() is null then
		raise exception 'Entre na sua conta para escurecer o mapa.'
			using errcode = '28000';
	end if;

	if not exists (
		select 1 from public.vtt_scenes s where s.id = p_scene_id
			and public.user_campaign_role(s.campaign_id) in ('owner', 'editor')
			and not public.vtt_limited_editor(s.campaign_id)
	) then
		raise exception 'Só o mestre ou co-mestre pode escurecer o mapa.'
			using errcode = '42501';
	end if;

	if p_cell_px is null or p_cols is null or p_rows is null
		or p_cell_px not between 4 and 2000
		or p_cols not between 1 and 5000
		or p_rows not between 1 and 5000
		or p_cols * p_rows > 250000 then
		raise exception 'Tamanho de exploração inválido.'
			using errcode = '22023';
	end if;

	if p_cells is null or coalesce(array_length(p_cells, 1), 0) = 0 then
		return;
	end if;
	if array_length(p_cells, 1) > 2000 then
		raise exception 'Células demais de uma vez (máx. 2000).'
			using errcode = '54000';
	end if;

	select * into v_row
	from public.vtt_scene_explored
	where scene_id = p_scene_id
	for update;

	-- Sem memória, ou salva com outro tamanho: não há o que escurecer.
	if not found
		or v_row.cell_px is distinct from p_cell_px
		or v_row.cols is distinct from p_cols
		or v_row.rows is distinct from p_rows then
		return;
	end if;

	v_total := p_cols * p_rows;
	v_bits := v_row.bits;
	foreach v_cell in array p_cells loop
		if v_cell is not null and v_cell >= 0 and v_cell < v_total then
			v_bits := set_bit(v_bits, v_cell, 0);
		end if;
	end loop;

	update public.vtt_scene_explored
	set bits = v_bits, updated_at = now()
	where scene_id = p_scene_id;
end;
$$;

create or replace function public.vtt_roll_initiative(p_scene_id uuid, p_tokens jsonb)
returns setof public.vtt_combatants
language plpgsql security definer set search_path = ''
as $$
declare
	v_campaign uuid;
	v_active boolean;
	v_limited boolean;
	v_request record;
	v_token public.vtt_tokens;
	v_combatant public.vtt_combatants;
	v_sort integer;
	v_total integer;
begin
	select campaign_id into v_campaign from public.vtt_scenes where id = p_scene_id;
	if public.vtt_require_member(v_campaign) not in ('owner', 'editor') then
		raise exception 'Só o mestre ou co-mestre pode rolar para a iniciativa.'
			using errcode = '42501';
	end if;
	if jsonb_typeof(p_tokens) is distinct from 'array'
		or jsonb_array_length(p_tokens) not between 1 and 500 then
		raise exception 'Seleção de iniciativa inválida.' using errcode = '22023';
	end if;

	-- Mesma ordem de locks de publish_scene. A publicação não pode mudar
	-- entre checar a visibilidade e gravar o histórico.
	perform 1 from public.campaigns where id = v_campaign for update;
	v_limited := public.vtt_limited_editor(v_campaign);
	select is_active into v_active from public.vtt_scenes
	where id = p_scene_id and campaign_id = v_campaign for share;
	if not found or (v_limited and not v_active) then
		raise exception 'Cena indisponível.' using errcode = '42501';
	end if;
	select coalesce(max(sort_key), -1) into v_sort from public.vtt_combatants
	where scene_id = p_scene_id;

	for v_request in
		select token_id, modifier, dex
		from rows from (jsonb_to_recordset(p_tokens) as (token_id uuid, modifier integer, dex integer))
			with ordinality as requested(token_id, modifier, dex, ordinal)
		order by ordinal
	loop
		select * into v_token from public.vtt_tokens
		where id = v_request.token_id and scene_id = p_scene_id and layer <> 'map'
			and (not v_limited or (not is_hidden and layer <> 'gm'))
		for share;
		if not found then
			raise exception 'Token indisponível nesta cena.' using errcode = '22023';
		end if;
		if v_request.modifier is null or v_request.modifier not between -51 and 99 then
			raise exception 'Modificador de iniciativa inválido.' using errcode = '22023';
		end if;

		select * into v_combatant from public.vtt_combatants
		where scene_id = p_scene_id and token_id = v_token.id;
		if found then
			return next v_combatant;
			continue;
		end if;

		-- Rolagem privada não publica nem a existência da entrada no feed.
		if v_active and not v_token.is_hidden and v_token.layer <> 'gm' then
			v_total := (public.roll_dice(
				v_campaign, p_scene_id, '1d20' ||
					case when v_request.modifier >= 0 then '+' else '' end ||
					v_request.modifier::text,
				false, 'Iniciativa · ' || left(v_token.name, 67), null
			)->>'total')::integer;
		else
			v_total := floor(random() * 20)::integer + 1 + v_request.modifier;
		end if;

		v_sort := v_sort + 1;
		insert into public.vtt_combatants (scene_id, token_id, initiative, dex, sort_key)
		values (p_scene_id, v_token.id, v_total, v_request.dex, v_sort)
		returning * into v_combatant;
		return next v_combatant;
	end loop;
end;
$$;
