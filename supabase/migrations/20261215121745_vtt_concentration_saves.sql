-- Cada dano confirmado gera um pedido separado, sob as mesmas regras de
-- visibilidade das demais salvaguardas. Não inferir concentração pelo nome.
alter table public.vtt_save_requests
	add column concentration_damage integer check (concentration_damage > 0),
	add column physical boolean not null default false,
	add constraint vtt_physical_save_has_total check (not physical or (total is not null and roll_id is null)),
	add constraint vtt_concentration_uses_constitution check (concentration_damage is null or ability = 'constitution');

create index vtt_pending_concentration_by_token on public.vtt_save_requests (token_id)
	where concentration_damage is not null and total is null and not cancelled;

-- Retirar a condição, inclusive manualmente, invalida os testes da magia
-- anterior. O jogador pode editar condições mas não as linhas de pedidos.
create function private.dismiss_vtt_concentration() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
	update public.vtt_save_requests set cancelled = true
	where token_id = old.id and scene_id = old.scene_id
		and concentration_damage is not null and total is null and not cancelled;
	return null;
end;
$$;
revoke all on function private.dismiss_vtt_concentration() from public, anon, authenticated;

create trigger vtt_end_concentration after update of conditions, scene_id, character_id, layer on public.vtt_tokens
	for each row when (
		old.scene_id is distinct from new.scene_id or old.character_id is distinct from new.character_id
		or (new.layer = 'map' and old.layer <> 'map')
		or (old.conditions ? 'concentracao' and not (new.conditions ? 'concentracao'))
	) execute function private.dismiss_vtt_concentration();

-- A origem do teste já foi aplicada aos PV. Impede que clientes antigos
-- usem a resolução de dano em área sobre a resposta da concentração.
create function private.reject_vtt_concentration_damage() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
	raise exception 'O dano que gerou este teste já foi aplicado.' using errcode = '22023';
end;
$$;
revoke all on function private.reject_vtt_concentration_damage() from public, anon, authenticated;
create trigger vtt_no_damage_from_concentration before update of damage_applied on public.vtt_save_requests
	for each row when (new.concentration_damage is not null and new.damage_applied is not null)
	execute function private.reject_vtt_concentration_damage();

create or replace function private.apply_vtt_token_damage(
	p_target public.vtt_tokens, p_campaign_id uuid, p_damage integer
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

	if p_damage <= 0 or not (p_target.conditions @> '["concentracao"]'::jsonb) then return; end if;
	v_system := v_character.system;
	if p_target.has_independent_sheet then
		select data->>'system' into v_system from public.vtt_token_sheets
		where token_id = p_target.id and scene_id = p_target.scene_id;
	end if;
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

-- Primeiro trave o token, depois o pedido. Assim duas respostas diferentes
-- da mesma magia e a remoção manual da condição obedecem à mesma ordem.
create function private.resolve_vtt_save(
	p_request_id uuid, p_modifier integer, p_mode text, p_physical boolean, p_total integer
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
	v_total integer;
begin
	select * into v_request from public.vtt_save_requests where id = p_request_id;
	if auth.uid() is null or not found or not public.vtt_may_see_save_request(v_request.scene_id, v_request.token_id) then
		raise exception 'A salvaguarda não está disponível para você.' using errcode = '42501';
	end if;

	select * into v_token from public.vtt_tokens where id = v_request.token_id for update;
	-- O dano de área trava primeiro o lote já respondido e depois os tokens.
	-- Uma confirmação repetida só lê o resultado e nunca disputa esse lote.
	select * into v_request from public.vtt_save_requests
	where id = p_request_id and total is null for update;
	if not found then
		select * into v_request from public.vtt_save_requests where id = p_request_id;
	end if;
	if v_request.id is null or not public.vtt_may_see_save_request(v_request.scene_id, v_request.token_id) then
		raise exception 'A salvaguarda não está disponível para você.' using errcode = '42501';
	end if;
	if v_request.total is not null then
		return jsonb_build_object('total', v_request.total, 'roll_id', v_request.roll_id, 'physical', v_request.physical);
	end if;
	select * into v_scene from public.vtt_scenes where id = v_request.scene_id and is_active;
	if v_scene.id is null or v_token.id is null or v_token.layer = 'map' or v_request.cancelled
		or (v_request.concentration_damage is not null and not (v_token.conditions ? 'concentracao')) then
		raise exception 'A salvaguarda foi cancelada ou saiu da cena ativa.' using errcode = '22023';
	end if;
	v_secret := v_token.is_hidden or v_token.layer = 'gm';
	if v_secret and public.is_vtt_gm(v_scene.campaign_id) is not true then
		raise exception 'A salvaguarda não está disponível para você.' using errcode = '42501';
	end if;

	if p_physical then
		if p_total is null or p_total not between -1000000 and 1000000 then
			raise exception 'Informe o total do dado físico com o bônus.' using errcode = '22023';
		end if;
		v_total := p_total;
	else
		if p_modifier is null or p_modifier not between -1000000 and 1000000
			or p_mode is null or p_mode not in ('normal', 'kh1', 'kl1') then
			raise exception 'Informe um modificador e um modo válidos.' using errcode = '22023';
		end if;
		v_formula := case p_mode when 'normal' then '1d20' else '2d20' || p_mode end
			|| case when p_modifier > 0 then '+' || p_modifier::text
				when p_modifier < 0 then p_modifier::text else '' end;
		v_roll := public.roll_dice(
			v_scene.campaign_id, v_scene.id, v_formula, v_secret,
			case when not v_secret then left(
				case when v_request.concentration_damage is not null then 'Concentração'
				else 'Salvaguarda de ' || case v_request.ability
					when 'strength' then 'Força' when 'dexterity' then 'Destreza'
					when 'constitution' then 'Constituição' when 'intelligence' then 'Inteligência'
					when 'wisdom' then 'Sabedoria' when 'charisma' then 'Carisma'
				end end || ' · ' || v_token.name, 80) end, null
		);
		v_total := (v_roll->>'total')::integer;
	end if;

	update public.vtt_save_requests
	set roll_id = (v_roll->>'id')::uuid, total = v_total, physical = p_physical
	where id = p_request_id;
	if v_request.concentration_damage is not null and v_total < v_request.dc then
		update public.vtt_tokens set conditions = conditions - 'concentracao' where id = v_token.id;
	end if;
	return jsonb_build_object('total', v_total, 'roll_id', v_roll->'id', 'physical', p_physical);
end;
$$;

revoke all on function private.resolve_vtt_save(uuid, integer, text, boolean, integer) from public, anon;
grant execute on function private.resolve_vtt_save(uuid, integer, text, boolean, integer) to authenticated;

create or replace function public.answer_vtt_save(
	p_request_id uuid, p_modifier integer, p_mode text default 'normal'
) returns jsonb
language sql security invoker set search_path = ''
return private.resolve_vtt_save(p_request_id, p_modifier, p_mode, false, null);

create function public.answer_vtt_physical_save(p_request_id uuid, p_total integer)
returns jsonb
language sql security invoker set search_path = ''
return private.resolve_vtt_save(p_request_id, null, null, true, p_total);

revoke all on function public.answer_vtt_physical_save(uuid, integer) from public, anon;
grant execute on function public.answer_vtt_physical_save(uuid, integer) to authenticated;
notify pgrst, 'reload schema';
