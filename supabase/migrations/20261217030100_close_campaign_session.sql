-- Entregar tesouro e encerrar a sessão numa transação só: ou tudo entra nas
-- fichas e na crônica, ou nada entra. Aditiva e repetível.

/** Soma moedas no texto livre da ficha: "12 PO" + 5 = "17 PO". */
create or replace function private.add_coins(p_currency text, p_quantity integer, p_coin text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
	v_text text := btrim(coalesce(p_currency, ''));
	-- Número inteiro, com ou sem ponto de milhar. "12,5 PO" não é somado.
	v_pattern text := '(^|[^0-9.,])([0-9]{1,3}(?:\.[0-9]{3})+|[0-9]{1,8})(\s*' || p_coin || ')(?![[:alnum:]])';
	v_found text[];
begin
	if v_text = '' then
		return p_quantity || ' ' || p_coin;
	end if;
	v_found := regexp_match(v_text, v_pattern, 'i');
	if v_found is null then
		return v_text || ', ' || p_quantity || ' ' || p_coin;
	end if;
	return regexp_replace(
		v_text, v_pattern,
		'\1' || (replace(v_found[2], '.', '')::bigint + p_quantity) || '\3', 'i'
	);
end;
$$;
revoke all on function private.add_coins(text, integer, text) from public, anon, authenticated;

/**
 * Passa saques da Mochila do Grupo para as fichas. `p_deliveries` é uma lista de
 * {lootId, characterId, quantity}. O que sobrar continua na mochila.
 */
create or replace function public.deliver_campaign_loot(p_campaign_id uuid, p_deliveries jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_role text := public.user_campaign_role(p_campaign_id);
	v_loot public.campaign_loot;
	v_character public.characters;
	v_loot_id uuid;
	v_part record;
	v_left integer;
	v_names text[];
	v_last uuid;
	v_coin text;
	v_data jsonb;
	v_count integer := 0;
begin
	if v_role is null then
		raise exception 'Você não participa desta campanha.' using errcode = '42501';
	end if;
	if jsonb_typeof(p_deliveries) is distinct from 'array'
		or jsonb_array_length(p_deliveries) > 500 then
		raise exception 'Entrega inválida.' using errcode = '22023';
	end if;

	-- A ordem fixa evita que duas entregas ao mesmo tempo se travem.
	perform 1 from public.campaign_loot l
	where l.campaign_id = p_campaign_id
		and l.id in (select (d ->> 'lootId')::uuid from jsonb_array_elements(p_deliveries) d)
	order by l.id for update;
	perform 1 from public.characters c
	where c.campaign_id = p_campaign_id
		and c.id in (select (d ->> 'characterId')::uuid from jsonb_array_elements(p_deliveries) d)
	order by c.id for update;

	for v_loot_id in
		select distinct (d ->> 'lootId')::uuid from jsonb_array_elements(p_deliveries) d order by 1
	loop
		select * into v_loot from public.campaign_loot
		where id = v_loot_id and campaign_id = p_campaign_id;
		if not found then
			raise exception 'Um dos itens saiu da mochila. Confira a lista e tente de novo.'
				using errcode = 'PT409';
		end if;
		if coalesce(v_loot.data ->> 'isClaimed', 'false') = 'true' then
			raise exception '% já foi entregue a %.', v_loot.data ->> 'name',
				coalesce(v_loot.data ->> 'claimedByCharacterName', 'outra pessoa')
				using errcode = 'PT409';
		end if;
		v_left := greatest(1, floor(coalesce((v_loot.data ->> 'quantity')::numeric, 1)))::integer;
		v_coin := substring(v_loot.data ->> 'coin' from '^(PC|PP|PE|PO|PL)$');
		v_names := '{}';

		for v_part in
			select (d ->> 'characterId')::uuid as character_id, (d ->> 'quantity')::integer as quantity
			from jsonb_array_elements(p_deliveries) d where (d ->> 'lootId')::uuid = v_loot_id
		loop
			if v_part.quantity is null or v_part.quantity < 1 or v_part.quantity > v_left then
				raise exception 'A quantidade de % mudou. Confira a divisão e tente de novo.', v_loot.data ->> 'name'
					using errcode = 'PT409';
			end if;
			select * into v_character from public.characters
			where id = v_part.character_id and campaign_id = p_campaign_id
				and (v_role in ('owner', 'editor') or created_by = auth.uid());
			if not found then
				raise exception 'Você só pode entregar para uma ficha sua nesta campanha.' using errcode = '42501';
			end if;

			if v_coin is not null then
				v_data := jsonb_build_object('currency',
					private.add_coins(v_character.data ->> 'currency', v_part.quantity, v_coin));
			else
				v_data := jsonb_build_object('inventoryList',
					case when jsonb_typeof(v_character.data -> 'inventoryList') = 'array'
						then v_character.data -> 'inventoryList' else '[]'::jsonb end
					|| jsonb_build_array(jsonb_build_object(
						'id', gen_random_uuid(), 'name', v_loot.data ->> 'name',
						'quantity', v_part.quantity, 'weightLbs', 0,
						'location', 'backpack', 'category', 'treasure',
						'description', concat_ws(E'\n',
							nullif(btrim(coalesce(v_loot.data ->> 'properties', '')), ''),
							nullif(btrim(coalesce(v_loot.data ->> 'description', '')), ''))
					)));
			end if;
			update public.characters
			set data = data || v_data || jsonb_build_object('updatedAt', floor(extract(epoch from clock_timestamp()) * 1000))
			where id = v_character.id;
			v_left := v_left - v_part.quantity;
			v_names := v_names || coalesce(
				nullif(btrim(v_character.data ->> 'characterName'), ''), nullif(btrim(v_character.name), ''), 'Personagem');
			v_last := v_character.id;
			v_count := v_count + 1;
		end loop;

		update public.campaign_loot
		set data = data || case when v_left = 0
			then jsonb_build_object(
				'isClaimed', true, 'claimedByCharacterId', v_last,
				'claimedByCharacterName', array_to_string(v_names, ', '))
			else jsonb_build_object('quantity', v_left) end
		where id = v_loot_id;
	end loop;
	return v_count;
end;
$$;
revoke all on function public.deliver_campaign_loot(uuid, jsonb) from public, anon;
grant execute on function public.deliver_campaign_loot(uuid, jsonb) to authenticated;

/**
 * Encerra a sessão da mesa: grava a crônica, soma o XP, entrega o tesouro e
 * começa um chat limpo. `p_session_id` vem do cliente: repetir o envio depois
 * de uma queda de rede devolve o que já foi gravado, sem dar XP duas vezes.
 * O nível das fichas não muda aqui.
 */
create or replace function public.close_campaign_session(
	p_session_id uuid,
	p_campaign_id uuid,
	p_session jsonb,
	p_xp jsonb,
	p_deliveries jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_feed uuid;
	v_session public.sessions;
	v_award record;
	v_number integer;
begin
	if coalesce(public.user_campaign_role(p_campaign_id), '') not in ('owner', 'editor') then
		raise exception 'Só o mestre pode encerrar a sessão.' using errcode = '42501';
	end if;
	if p_session_id is null or jsonb_typeof(p_session) is distinct from 'object'
		or btrim(coalesce(p_session ->> 'title', '')) = ''
		or jsonb_typeof(p_xp) is distinct from 'array' or jsonb_array_length(p_xp) > 200
		or octet_length(p_session::text) > 400000 then
		raise exception 'Crônica inválida.' using errcode = '22023';
	end if;

	-- Um encerramento por vez em cada campanha.
	select current_feed_session_id into v_feed
	from public.campaigns where id = p_campaign_id for update;

	select * into v_session from public.sessions where id = p_session_id;
	if found then
		if v_session.campaign_id <> p_campaign_id then
			raise exception 'Crônica inválida.' using errcode = '22023';
		end if;
		return jsonb_build_object('id', v_session.id, 'number', v_session.session_number, 'repeated', true);
	end if;

	v_number := coalesce((p_session ->> 'number')::integer, (
		select coalesce(max(s.session_number), 0) + 1 from public.sessions s where s.campaign_id = p_campaign_id
	));
	insert into public.sessions (id, campaign_id, created_by, title, session_number, session_date, data)
	values (
		p_session_id, p_campaign_id, auth.uid(), btrim(p_session ->> 'title'), v_number,
		coalesce(p_session ->> 'date', ''),
		p_session || jsonb_build_object(
			'id', p_session_id, 'number', v_number, 'feedSessionId', v_feed,
			'createdAt', floor(extract(epoch from clock_timestamp()) * 1000))
	);

	perform public.deliver_campaign_loot(p_campaign_id, coalesce(p_deliveries, '[]'::jsonb));

	for v_award in
		select (a ->> 'characterId')::uuid as character_id, (a ->> 'xp')::integer as xp
		from jsonb_array_elements(p_xp) a order by 1
	loop
		if v_award.xp is null or v_award.xp not between 1 and 1000000 then
			raise exception 'O XP precisa ser um número entre 1 e 1.000.000.' using errcode = '22023';
		end if;
		update public.characters c
		set data = c.data || jsonb_build_object(
			'xp', case when c.data ->> 'xp' ~ '^[0-9]{1,9}(\.[0-9]+)?$'
				then (c.data ->> 'xp')::numeric else 0 end + v_award.xp,
			'updatedAt', floor(extract(epoch from clock_timestamp()) * 1000))
		where c.id = v_award.character_id and c.campaign_id = p_campaign_id;
		if not found then
			raise exception 'Uma das fichas saiu da campanha. Confira a lista e tente de novo.'
				using errcode = 'PT409';
		end if;
	end loop;

	perform public.start_feed_session(p_campaign_id);
	return jsonb_build_object('id', p_session_id, 'number', v_number, 'repeated', false);
end;
$$;
revoke all on function public.close_campaign_session(uuid, uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.close_campaign_session(uuid, uuid, jsonb, jsonb, jsonb) to authenticated;
