-- PostgreSQL local. Todos os dados deste ensaio são temporários.
begin;

insert into auth.users (id, email) values
	('30000000-0000-0000-0000-000000000001', 'gm-loot@example.invalid'),
	('30000000-0000-0000-0000-000000000002', 'player-loot@example.invalid'),
	('30000000-0000-0000-0000-000000000003', 'other-loot@example.invalid'),
	('30000000-0000-0000-0000-000000000004', 'stranger-loot@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
	('30000000-0000-0000-0000-000000000010', '30000000-0000-0000-0000-000000000001', 'Costa');
insert into public.campaigns (id, owner_id, name, world_id, member_limit) values
	('30000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000001', 'Maré', '30000000-0000-0000-0000-000000000010', 20),
	('30000000-0000-0000-0000-000000000012', '30000000-0000-0000-0000-000000000001', 'Outra', '30000000-0000-0000-0000-000000000010', 20);
insert into public.memberships (campaign_id, user_id, role) values
	('30000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000002', 'viewer'),
	('30000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000003', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.characters (id, campaign_id, created_by, user_id, name, data) values
	('30000000-0000-0000-0000-000000000021', '30000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 'Odila',
		'{"characterName":"Odila","level":3,"xp":850,"currency":"1.200 PO, 4 PP","inventoryList":[{"id":"a","name":"Espada"}]}'),
	('30000000-0000-0000-0000-000000000022', '30000000-0000-0000-0000-000000000011', '30000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000003', 'Bento',
		'{"characterName":"Bento","level":3}'),
	('30000000-0000-0000-0000-000000000023', '30000000-0000-0000-0000-000000000012', '30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'De fora', '{"characterName":"De fora"}');

-- Importações: a que termina agora vira registro; a malformada não derruba nada.
insert into public.campaign_imports (id, owner_id, pack_sha256, title, campaign_id, world_id, world_created, extras) values
	('30000000-0000-0000-0000-000000000090', '30000000-0000-0000-0000-000000000001', repeat('a', 64), 'Maré', '30000000-0000-0000-0000-000000000012', '30000000-0000-0000-0000-000000000010', false,
		'{"quests":[{"id":"30000000-0000-0000-0000-000000000091","title":"Importada"},{"id":"torto"},7],"loot":[{"id":"30000000-0000-0000-0000-000000000092","name":"Sino","quantity":1}]}');
update public.campaign_imports set status = 'done' where id = '30000000-0000-0000-0000-000000000090';
do $$
begin
	if (select count(*) from public.campaign_quests where campaign_id = '30000000-0000-0000-0000-000000000012') <> 1
		or (select data ->> 'name' from public.campaign_loot where id = '30000000-0000-0000-0000-000000000092') <> 'Sino' then
		raise exception 'A importação não virou missão e saque.';
	end if;
	if position('public.campaign_loot' in pg_get_functiondef('public.campaign_import_undo(uuid)'::regprocedure)) = 0 then
		raise exception 'O desfazer não procura imagens nos saques.';
	end if;
	if private.add_coins('', 5, 'PO') <> '5 PO'
		or private.add_coins('1.200 PO, 4 PP', 13, 'PO') <> '1213 PO, 4 PP'
		or private.add_coins('1.200 PO, 4 PP', 6, 'PP') <> '1.200 PO, 10 PP'
		or private.add_coins('12,5 po', 5, 'PO') <> '12,5 po, 5 PO'
		or private.add_coins('3 poções', 5, 'PO') <> '3 poções, 5 PO'
		or private.add_coins('bolsa vazia', 5, 'PC') <> 'bolsa vazia, 5 PC' then
		raise exception 'Soma de moedas errada.';
	end if;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '30000000-0000-0000-0000-000000000001';
insert into public.campaign_quests (id, campaign_id, data) values
	('30000000-0000-0000-0000-000000000031', '30000000-0000-0000-0000-000000000011', '{"title":"O farol","visibility":"public"}'),
	('30000000-0000-0000-0000-000000000032', '30000000-0000-0000-0000-000000000011', '{"title":"O traidor","visibility":"master_secret"}');
insert into public.campaign_loot (id, campaign_id, data) values
	('30000000-0000-0000-0000-000000000041', '30000000-0000-0000-0000-000000000011', '{"name":"40 peças de ouro","quantity":40,"coin":"PO"}'),
	('30000000-0000-0000-0000-000000000042', '30000000-0000-0000-0000-000000000011', '{"name":"Lanterna","quantity":1,"properties":"Nunca apaga","description":"Do faroleiro"}'),
	('30000000-0000-0000-0000-000000000043', '30000000-0000-0000-0000-000000000011', '{"name":"Corda","quantity":2}');
insert into public.activity_log (campaign_id, action, entity_kind, entity_id, entity_name) values
	('30000000-0000-0000-0000-000000000011', 'create', 'quest', '30000000-0000-0000-0000-000000000031', 'O farol');

-- Jogadora: lê, não escreve, e só pega para a própria ficha.
set local request.jwt.claim.sub = '30000000-0000-0000-0000-000000000002';
do $$
declare
	v_rows integer;
begin
	if (select array_agg(data ->> 'title') from public.campaign_quests) <> array['O farol']
		or (select count(*) from public.campaign_loot) <> 3 then
		raise exception 'A leitura da jogadora está errada.';
	end if;
	begin
		insert into public.campaign_loot (campaign_id, data) values ('30000000-0000-0000-0000-000000000011', '{"name":"Coroa"}');
		raise exception 'A jogadora criou um saque.' using errcode = 'P0002';
	exception when insufficient_privilege then null; end;
	update public.campaign_loot set data = '{}'; get diagnostics v_rows = row_count;
	if v_rows <> 0 then raise exception 'A jogadora alterou a mochila.'; end if;
	delete from public.campaign_quests; get diagnostics v_rows = row_count;
	if v_rows <> 0 then raise exception 'A jogadora apagou missões.'; end if;
	begin
		perform public.deliver_campaign_loot('30000000-0000-0000-0000-000000000011',
			'[{"lootId":"30000000-0000-0000-0000-000000000043","characterId":"30000000-0000-0000-0000-000000000022","quantity":1}]');
		raise exception 'A jogadora entregou para a ficha de outro.' using errcode = 'P0002';
	exception when insufficient_privilege then null; end;
	begin
		perform public.close_campaign_session(gen_random_uuid(), '30000000-0000-0000-0000-000000000011', '{"title":"x"}', '[]', '[]');
		raise exception 'A jogadora encerrou a sessão.' using errcode = 'P0002';
	exception when insufficient_privilege then null; end;
	perform public.deliver_campaign_loot('30000000-0000-0000-0000-000000000011',
		'[{"lootId":"30000000-0000-0000-0000-000000000043","characterId":"30000000-0000-0000-0000-000000000021","quantity":1}]');
	if (select data ->> 'quantity' from public.campaign_loot where id = '30000000-0000-0000-0000-000000000043') <> '1' then
		raise exception 'A sobra não ficou na mochila.';
	end if;
end $$;

set local request.jwt.claim.sub = '30000000-0000-0000-0000-000000000004';
do $$
begin
	if exists (select 1 from public.campaign_quests) or exists (select 1 from public.campaign_loot)
		or has_table_privilege('anon', 'public.campaign_loot', 'select')
		or has_function_privilege('anon', 'public.close_campaign_session(uuid,uuid,jsonb,jsonb,jsonb)', 'execute')
		or has_function_privilege('anon', 'public.deliver_campaign_loot(uuid,jsonb)', 'execute')
		or has_schema_privilege('authenticated', 'private', 'usage') then
		raise exception 'Missões ou saques expostos a quem é de fora.';
	end if;
	begin
		perform public.deliver_campaign_loot('30000000-0000-0000-0000-000000000011', '[]');
		raise exception 'Alguém de fora entregou saque.' using errcode = 'P0002';
	exception when insufficient_privilege then null; end;
end $$;

-- Mestre: tudo numa transação, repetir não soma de novo, e erro não deixa rastro.
set local request.jwt.claim.sub = '30000000-0000-0000-0000-000000000001';
do $$
declare
	v_campaign constant uuid := '30000000-0000-0000-0000-000000000011';
	v_id constant uuid := '30000000-0000-0000-0000-000000000051';
	v_feed uuid := public.start_feed_session(v_campaign);
	v_result jsonb;
	v_odila jsonb;
	v_xp constant jsonb := '[{"characterId":"30000000-0000-0000-0000-000000000021","xp":300},{"characterId":"30000000-0000-0000-0000-000000000022","xp":300}]';
	v_loot constant jsonb := '[
		{"lootId":"30000000-0000-0000-0000-000000000041","characterId":"30000000-0000-0000-0000-000000000021","quantity":20},
		{"lootId":"30000000-0000-0000-0000-000000000041","characterId":"30000000-0000-0000-0000-000000000022","quantity":20},
		{"lootId":"30000000-0000-0000-0000-000000000042","characterId":"30000000-0000-0000-0000-000000000022","quantity":1}]';
begin
	begin
		perform public.close_campaign_session(v_id, v_campaign, '{"title":"O cais"}',
			'[{"characterId":"30000000-0000-0000-0000-000000000023","xp":300}]', v_loot);
		raise exception 'Uma ficha de outra campanha recebeu XP.' using errcode = 'P0002';
	exception when sqlstate 'PT409' then null; end;
	if exists (select 1 from public.sessions where id = v_id)
		or (select data ->> 'isClaimed' from public.campaign_loot where id = '30000000-0000-0000-0000-000000000042') is not null then
		raise exception 'Um encerramento que falhou deixou rastro.';
	end if;

	v_result := public.close_campaign_session(v_id, v_campaign, '{"title":"O cais","summary":"Chegaram."}', v_xp, v_loot);
	if v_result ->> 'number' <> '1' or (v_result ->> 'repeated')::boolean then
		raise exception 'Número da crônica errado: %', v_result;
	end if;
	v_result := public.close_campaign_session(v_id, v_campaign, '{"title":"O cais"}', v_xp, v_loot);
	if not (v_result ->> 'repeated')::boolean then raise exception 'Repetir gravou de novo.'; end if;

	select data into v_odila from public.characters where id = '30000000-0000-0000-0000-000000000021';
	if v_odila ->> 'xp' <> '1150' or v_odila ->> 'level' <> '3' or v_odila ->> 'currency' <> '1220 PO, 4 PP'
		or jsonb_array_length(v_odila -> 'inventoryList') <> 2 then
		raise exception 'Ficha da Odila errada: %', v_odila;
	end if;
	if (select data #>> '{inventoryList,0,description}' from public.characters where id = '30000000-0000-0000-0000-000000000022')
			<> E'Nunca apaga\nDo faroleiro'
		or (select data ->> 'xp' from public.characters where id = '30000000-0000-0000-0000-000000000022') <> '300'
		or (select data ->> 'claimedByCharacterName' from public.campaign_loot where id = '30000000-0000-0000-0000-000000000041') <> 'Odila, Bento' then
		raise exception 'Entrega ao Bento errada.';
	end if;
	if (select data ->> 'feedSessionId' from public.sessions where id = v_id) <> v_feed::text
		or (select current_feed_session_id from public.campaigns where id = v_campaign) = v_feed then
		raise exception 'O chat não virou ou a crônica perdeu a conversa.';
	end if;
	begin
		perform public.deliver_campaign_loot(v_campaign, v_loot);
		raise exception 'O mesmo tesouro saiu duas vezes.' using errcode = 'P0002';
	exception when sqlstate 'PT409' then null; end;
end $$;

select 'campaign_quests_and_loot: todos os cenários passaram';
rollback;
