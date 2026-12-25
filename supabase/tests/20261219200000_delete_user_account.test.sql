-- Exclusão da conta. Rodar em Postgres local descartável com as migrations
-- aplicadas. Tudo é desfeito no fim.
-- Ana exclui a conta; Bia e Caio continuam com as mesas deles intactas.
begin;

do $$
declare
	ana uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
	bia uuid := 'bbbbbbbb-0000-4000-8000-000000000002';
	caio uuid := 'cccccccc-0000-4000-8000-000000000003';
	w_ana uuid := gen_random_uuid();
	w_bia uuid := gen_random_uuid();
	w_shared uuid := gen_random_uuid();
	c_ana uuid := gen_random_uuid();
	c_bia uuid := gen_random_uuid();
	c_passed uuid := gen_random_uuid();
	c_shared uuid := gen_random_uuid();
	f_ana uuid := gen_random_uuid();
	k_used text := 'aaaaaaaa-0000-4000-8000-000000000001/portraits/1700000000000-11111111-1111-4111-8111-111111111111.webp';
	k_asset text := 'aaaaaaaa-0000-4000-8000-000000000001/1700000000001-22222222-2222-4222-8222-222222222222.png';
	k_gone text := 'aaaaaaaa-0000-4000-8000-000000000001/1700000000002-33333333-3333-4333-8333-333333333333.png';
	r jsonb;
	n int;
begin
	insert into auth.users (id, email) values (ana, 'ana@x.test'), (bia, 'bia@x.test'), (caio, 'caio@x.test');
	insert into public.worlds (id, owner_user_id, name, is_default) values
		(w_ana, ana, 'Mundo da Ana', true), (w_bia, bia, 'Mundo da Bia', true), (w_shared, ana, 'Mundo dividido', false);
	insert into public.campaigns (id, owner_id, name, world_id) values
		(c_ana, ana, 'Mesa da Ana', w_ana), (c_bia, bia, 'Mesa da Bia', w_bia),
		(c_passed, bia, 'Mesa que Ana passou', w_shared), (c_shared, ana, 'Outra da Ana', w_shared);
	insert into public.memberships (campaign_id, user_id, role) values
		(c_ana, caio, 'viewer'), (c_bia, ana, 'editor'), (c_bia, caio, 'viewer') on conflict do nothing;

	-- Na mesa da Ana
	insert into public.characters (user_id, created_by, campaign_id, name, data) values
		(ana, caio, c_ana, 'Ficha do Caio na Ana', jsonb_build_object('image', 'https://img.test/' || k_gone));
	insert into public.npcs (user_id, created_by, campaign_id, world_id, name) values (ana, ana, c_ana, w_ana, 'NPC da Ana');
	insert into public.campaign_library_files (id, campaign_id, r2_key, title, size_bytes, uploaded_by)
		values (f_ana, c_ana, 'library/' || c_ana || '/' || f_ana || '.pdf', 'Livro', 10, ana);
	insert into public.image_assets (campaign_id, created_by, name, url) values (c_ana, ana, 'mapa', 'https://img.test/' || k_gone);
	-- Na mesa da Bia
	insert into public.characters (user_id, created_by, campaign_id, name) values
		(bia, ana, c_bia, 'Ficha da Ana'), (ana, ana, c_bia, 'Ficha antiga da Ana'), (bia, caio, c_bia, 'Ficha do Caio');
	insert into public.npcs (user_id, created_by, campaign_id, world_id, name) values (ana, ana, c_bia, w_bia, 'NPC que a Ana fez para a Bia');
	insert into public.sessions (user_id, created_by, campaign_id, title) values (bia, ana, c_bia, 'Resumo da Ana');
	insert into public.activity_log (user_id, created_by, campaign_id, action, entity_kind, entity_id) values
		(bia, ana, c_bia, 'create', 'npc', ana), (bia, caio, c_bia, 'create', 'npc', caio);
	-- Na mesa que a Ana passou para a Bia, com imagens na pasta da Ana
	insert into public.characters (user_id, created_by, campaign_id, name, data) values
		(bia, bia, c_passed, 'Heroína', jsonb_build_object('image', 'https://img.test/' || k_used));
	insert into public.image_assets (campaign_id, created_by, name, url, storage_key) values
		(c_passed, ana, 'mapa', 'https://img.test/x', k_asset);
	insert into public.lores (user_id, created_by, campaign_id, world_id, title, category) values
		(ana, ana, c_shared, w_shared, 'Lenda do mundo dividido', 'Mito');
	insert into public.user_plans (user_id, plan) values (ana, 'pro') on conflict (user_id) do update set plan = 'pro';
	insert into public.invites (campaign_id, email, role, invited_by) values
		(c_bia, 'ANA@x.test', 'viewer', bia), (c_bia, 'ana2@x.test', 'viewer', bia);

	-- Controle: sem a função, excluir o usuário direto falha.
	begin
		delete from auth.users where id = ana;
		raise exception 'FAIL: excluir direto deveria falhar';
	exception when not_null_violation or restrict_violation or foreign_key_violation then null;
	end;

	if has_function_privilege('authenticated', 'public.delete_user_account(uuid)', 'execute')
		or has_function_privilege('anon', 'public.delete_user_account(uuid)', 'execute')
		or not has_function_privilege('service_role', 'public.delete_user_account(uuid)', 'execute') then
		raise exception 'FAIL: só o servidor pode executar';
	end if;

	r := public.delete_user_account(ana);

	if not (r ->> 'deleted')::boolean then raise exception 'FAIL: não excluiu'; end if;
	if exists (select 1 from auth.users where id = ana) or exists (select 1 from public.user_plans where user_id = ana)
		then raise exception 'FAIL: login ou plano ficou'; end if;
	if exists (select 1 from public.campaigns where id in (c_ana, c_shared)) or exists (select 1 from public.worlds where id = w_ana)
		then raise exception 'FAIL: mesa ou mundo da Ana ficou'; end if;
	if exists (select 1 from public.characters where name = 'Ficha do Caio na Ana') or exists (select 1 from public.npcs where name = 'NPC da Ana')
		then raise exception 'FAIL: conteúdo da mesa da Ana ficou'; end if;
	if not exists (select 1 from auth.users where id = caio) then raise exception 'FAIL: apagou outra conta'; end if;

	select count(*) into n from public.characters where campaign_id = c_bia;
	if n <> 3 then raise exception 'FAIL: a mesa da Bia perdeu ficha (%)', n; end if;
	if not exists (select 1 from public.characters where name = 'Ficha do Caio' and created_by = caio)
		then raise exception 'FAIL: mexeu na ficha do Caio'; end if;
	if not exists (select 1 from public.characters where name = 'Ficha da Ana' and created_by = bia and user_id = bia)
		or not exists (select 1 from public.npcs where name = 'NPC que a Ana fez para a Bia' and created_by = bia and user_id = bia)
		or not exists (select 1 from public.sessions where title = 'Resumo da Ana' and created_by = bia)
		then raise exception 'FAIL: conteúdo não passou para a Bia'; end if;
	select count(*) into n from public.activity_log where campaign_id = c_bia and entity_id::text in (ana::text, caio::text);
	if n <> 1 then raise exception 'FAIL: histórico (%)', n; end if;

	if not exists (select 1 from public.campaigns where id = c_passed) or not exists (select 1 from public.worlds where id = w_shared and owner_user_id = bia)
		or not exists (select 1 from public.lores where world_id = w_shared and campaign_id = c_passed and user_id = bia)
		then raise exception 'FAIL: mesa passada adiante ou mundo dividido'; end if;

	select count(*) into n from public.invites where campaign_id = c_bia;
	if n <> 1 then raise exception 'FAIL: convites (%)', n; end if;

	if not (r -> 'keep_keys' ? k_used) or not (r -> 'keep_keys' ? k_asset) or r -> 'keep_keys' ? k_gone
		then raise exception 'FAIL: imagens a preservar %', r -> 'keep_keys'; end if;
	if not (r -> 'campaign_ids' ? c_ana::text) or not (r -> 'campaign_ids' ? c_shared::text) or jsonb_array_length(r -> 'campaign_ids') <> 2
		then raise exception 'FAIL: campanhas devolvidas %', r; end if;

	-- Repetir é seguro.
	if (public.delete_user_account(ana) ->> 'deleted')::boolean then raise exception 'FAIL: repetiu'; end if;

	raise notice 'PASS exclusão da conta';
end $$;

rollback;
