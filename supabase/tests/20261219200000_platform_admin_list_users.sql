-- =============================================================================
-- Testes SQL locais: 20261219200000_platform_admin_list_users.sql (CA8-DB)
-- =============================================================================
-- Executa dentro de BEGIN ... ROLLBACK em banco Postgres local descartável.
-- Prova negação 42501 para anon, usuário comum e admin delegado, e o retorno
-- correto para o Super-Admin.
-- =============================================================================

begin;

do $$
declare
	v_super_id uuid := '0f08efef-f3c0-443b-885c-617aa5066022';
	v_admin_id uuid := '11111111-1111-4111-8111-111111111111';
	v_user_id uuid := '22222222-2222-4222-8222-222222222222';
	v_pro_id uuid := '33333333-3333-4333-8333-333333333333';
	v_unconfirmed_id uuid := '44444444-4444-4444-8444-444444444444';
	v_deleted_id uuid := '55555555-5555-4555-8555-555555555555';
	v_pct_id uuid := '66666666-6666-4666-8666-666666666666';
	v_under_id uuid := '77777777-7777-4777-8777-777777777777';
	v_tie_a uuid := '88888888-8888-4888-8888-888888888888';
	v_tie_b uuid := '99999999-9999-4999-8999-999999999999';

	v_cnt integer;
	v_total bigint;
	v_total_all bigint;
	v_ids uuid[];
	v_expected uuid[];
	v_plan text;
	v_flag boolean;
	v_secdef boolean;
	v_config text[];
	v_limit integer;
	i integer;
begin
	-- ── Fixture: 8 contas ativas + 1 deletada ────────────────────────────────
	insert into auth.users (id, email, email_confirmed_at, deleted_at, created_at, last_sign_in_at) values
		(v_super_id, 'garbasneto@gmail.com', now(), null, '2026-01-01 10:00+00', '2026-12-19 10:00+00'),
		(v_admin_id, 'Delegado@exemplo.test', now(), null, '2026-02-01 10:00+00', null),
		(v_user_id, 'jogador@exemplo.test', now(), null, '2026-03-01 10:00+00', '2026-12-01 10:00+00'),
		(v_pro_id, 'pro@exemplo.test', now(), null, '2026-04-01 10:00+00', null),
		(v_unconfirmed_id, 'pendente@exemplo.test', null, null, '2026-05-01 10:00+00', null),
		(v_deleted_id, 'removido@exemplo.test', now(), now(), '2026-06-01 10:00+00', null),
		(v_pct_id, 'pct%user@exemplo.test', now(), null, '2026-07-01 10:00+00', null),
		(v_under_id, 'under_score@exemplo.test', now(), null, '2026-08-01 10:00+00', null),
		(v_tie_a, 'empate-a@exemplo.test', now(), null, '2026-09-01 10:00+00', null),
		(v_tie_b, 'empate-b@exemplo.test', now(), null, '2026-09-01 10:00+00', null);

	insert into public.user_plans (user_id, plan) values (v_pro_id, 'pro');
	insert into public.platform_admins (user_id, granted_by) values (v_admin_id, v_super_id);

	-- ── 0. Metadados da função ──────────────────────────────────────────────
	select p.prosecdef, p.proconfig into v_secdef, v_config
	from pg_proc p join pg_namespace n on n.oid = p.pronamespace
	where n.nspname = 'public' and p.proname = 'admin_list_users';
	if not v_secdef then raise exception 'FAIL [0]: admin_list_users não é SECURITY DEFINER'; end if;
	if v_config is null or not ('search_path=""' = any (v_config)) then
		raise exception 'FAIL [0]: search_path não está vazio: %', v_config;
	end if;
	if has_function_privilege('anon', 'public.admin_list_users(text, integer, integer)', 'execute') then
		raise exception 'FAIL [0]: anon tem EXECUTE em admin_list_users';
	end if;
	if not has_function_privilege('authenticated', 'public.admin_list_users(text, integer, integer)', 'execute') then
		raise exception 'FAIL [0]: authenticated sem EXECUTE em admin_list_users';
	end if;
	raise notice 'PASS [0]: SECURITY DEFINER, search_path vazio, anon sem EXECUTE, authenticated com EXECUTE.';

	-- ── 1. anon: 42501 ──────────────────────────────────────────────────────
	set local role anon;
	perform set_config('request.jwt.claims', '{}', true);
	begin
		perform * from public.admin_list_users();
		raise exception 'FAIL [1]: anon conseguiu listar usuários';
	exception when insufficient_privilege then null;
	end;
	reset role;
	raise notice 'PASS [1]: anon recebe 42501 em admin_list_users.';

	-- ── 2. usuário comum: 42501 ─────────────────────────────────────────────
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_user_id)::text, true);
	begin
		perform * from public.admin_list_users();
		raise exception 'FAIL [2]: usuário comum conseguiu listar usuários';
	exception when insufficient_privilege then null;
	end;
	reset role;
	raise notice 'PASS [2]: usuário comum recebe 42501 em admin_list_users.';

	-- ── 3. admin delegado: 42501 ────────────────────────────────────────────
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);
	select is_platform_admin into v_flag from public.get_my_admin_capabilities();
	if not v_flag then raise exception 'FAIL [3]: fixture do admin delegado não está ativa'; end if;
	begin
		perform * from public.admin_list_users();
		raise exception 'FAIL [3]: admin delegado conseguiu listar usuários';
	exception when insufficient_privilege then null;
	end;
	begin
		perform * from public.admin_list_users('exemplo', 10, 0);
		raise exception 'FAIL [3]: admin delegado conseguiu buscar usuários';
	exception when insufficient_privilege then null;
	end;
	reset role;
	raise notice 'PASS [3]: admin delegado recebe 42501 em admin_list_users (lista e busca).';

	-- Ordem esperada calculada como superusuário (authenticated não lê auth.users).
	select array_agg(u.id order by u.created_at desc, u.id desc) into v_expected
	from auth.users u where u.deleted_at is null;

	-- ── 4. Super-Admin: lista completa, sem deletados, ordenação ─────────────
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_super_id)::text, true);

	select count(*)::integer, max(total_count) into v_cnt, v_total_all from public.admin_list_users();
	if v_cnt <> 9 or v_total_all <> 9 then
		raise exception 'FAIL [4]: esperado 9 usuários ativos e total_count 9, veio % / %', v_cnt, v_total_all;
	end if;
	if exists (select 1 from public.admin_list_users() r where r.user_id = v_deleted_id) then
		raise exception 'FAIL [4]: conta com deleted_at apareceu na lista';
	end if;

	select array_agg(r.user_id order by r.ord) into v_ids
	from (select user_id, row_number() over () as ord from public.admin_list_users()) r;
	if v_ids <> v_expected then
		raise exception 'FAIL [4]: ordenação diferente de created_at DESC, id DESC';
	end if;
	if v_ids[1] <> v_tie_b or v_ids[2] <> v_tie_a then
		raise exception 'FAIL [4]: empate de created_at não desempatou por id DESC';
	end if;
	raise notice 'PASS [4]: Super-Admin lista 9 contas ativas, deletada excluída, ordem created_at DESC, id DESC.';

	-- ── 5. Campos: plano, flags, datas ──────────────────────────────────────
	select r.plan into v_plan from public.admin_list_users() r where r.user_id = v_pro_id;
	if v_plan <> 'pro' then raise exception 'FAIL [5]: plano pro esperado, veio %', v_plan; end if;
	select r.plan into v_plan from public.admin_list_users() r where r.user_id = v_user_id;
	if v_plan <> 'free' then raise exception 'FAIL [5]: plano free padrão esperado, veio %', v_plan; end if;

	select r.is_platform_admin into v_flag from public.admin_list_users() r where r.user_id = v_admin_id;
	if not v_flag then raise exception 'FAIL [5]: admin delegado sem is_platform_admin'; end if;
	select r.is_platform_admin into v_flag from public.admin_list_users() r where r.user_id = v_user_id;
	if v_flag then raise exception 'FAIL [5]: usuário comum marcado como is_platform_admin'; end if;

	select r.is_super_admin into v_flag from public.admin_list_users() r where r.user_id = v_super_id;
	if not v_flag then raise exception 'FAIL [5]: Super-Admin sem is_super_admin'; end if;
	select count(*)::integer into v_cnt from public.admin_list_users() r where r.is_super_admin;
	if v_cnt <> 1 then raise exception 'FAIL [5]: esperado 1 Super-Admin, veio %', v_cnt; end if;

	if (select r.email_confirmed_at from public.admin_list_users() r where r.user_id = v_unconfirmed_id) is not null then
		raise exception 'FAIL [5]: conta pendente deveria ter email_confirmed_at nulo';
	end if;
	if (select r.last_sign_in_at from public.admin_list_users() r where r.user_id = v_user_id) is null then
		raise exception 'FAIL [5]: last_sign_in_at não retornado';
	end if;
	if (select r.email from public.admin_list_users() r where r.user_id = v_admin_id) <> 'Delegado@exemplo.test' then
		raise exception 'FAIL [5]: e-mail não retornado como cadastrado';
	end if;
	raise notice 'PASS [5]: plan free/pro, is_platform_admin, is_super_admin, confirmação e last_sign_in_at corretos.';

	-- ── 6. Busca por trecho, case-insensitive ───────────────────────────────
	select count(*)::integer into v_cnt from public.admin_list_users('JOGADOR');
	if v_cnt <> 1 then raise exception 'FAIL [6]: busca JOGADOR esperava 1, veio %', v_cnt; end if;
	select count(*)::integer, max(total_count) into v_cnt, v_total from public.admin_list_users('  exemplo.test ');
	if v_cnt <> 8 or v_total <> 8 then
		raise exception 'FAIL [6]: busca exemplo.test esperava 8, veio % / %', v_cnt, v_total;
	end if;
	select count(*)::integer into v_cnt from public.admin_list_users('delegado@');
	if v_cnt <> 1 then raise exception 'FAIL [6]: busca case-insensitive no e-mail com maiúscula falhou'; end if;
	select count(*)::integer into v_cnt from public.admin_list_users('removido');
	if v_cnt <> 0 then raise exception 'FAIL [6]: conta deletada apareceu na busca'; end if;
	select count(*)::integer, max(total_count) into v_cnt, v_total from public.admin_list_users('   ');
	if v_cnt <> 9 then raise exception 'FAIL [6]: busca só com espaços deveria listar tudo, veio %', v_cnt; end if;
	raise notice 'PASS [6]: busca por trecho case-insensitive, com btrim, sem contas deletadas.';

	-- ── 7. %% e _ literais não viram curinga ────────────────────────────────
	select count(*)::integer into v_cnt from public.admin_list_users('%');
	if v_cnt <> 1 or not exists (select 1 from public.admin_list_users('%') r where r.user_id = v_pct_id) then
		raise exception 'FAIL [7]: busca por %% literal esperava só pct%%user, veio %', v_cnt;
	end if;
	select count(*)::integer into v_cnt from public.admin_list_users('_');
	if v_cnt <> 1 or not exists (select 1 from public.admin_list_users('_') r where r.user_id = v_under_id) then
		raise exception 'FAIL [7]: busca por _ literal esperava só under_score, veio %', v_cnt;
	end if;
	select count(*)::integer into v_cnt from public.admin_list_users('pct%user');
	if v_cnt <> 1 then raise exception 'FAIL [7]: busca pct%%user esperava 1, veio %', v_cnt; end if;
	raise notice 'PASS [7]: %% e _ são tratados como texto literal, não como curinga.';

	-- ── 8. Paginação e clamping ─────────────────────────────────────────────
	select count(*)::integer, max(total_count) into v_cnt, v_total from public.admin_list_users(null, 4, 0);
	if v_cnt <> 4 or v_total <> 9 then raise exception 'FAIL [8]: página 1 esperava 4 linhas e total 9, veio % / %', v_cnt, v_total; end if;
	select array_agg(r.user_id order by r.ord) into v_ids
	from (select user_id, row_number() over () as ord from public.admin_list_users(null, 4, 4)) r;
	if v_ids <> v_expected[5:8] then raise exception 'FAIL [8]: offset 4 não devolveu a segunda página'; end if;
	select count(*)::integer, max(total_count) into v_cnt, v_total from public.admin_list_users(null, 4, 8);
	if v_cnt <> 1 or v_total <> 9 then raise exception 'FAIL [8]: última página esperava 1 linha e total 9, veio % / %', v_cnt, v_total; end if;
	select count(*)::integer into v_cnt from public.admin_list_users(null, 4, 50);
	if v_cnt <> 0 then raise exception 'FAIL [8]: offset além do fim deveria devolver 0 linhas, veio %', v_cnt; end if;

	select array_agg(r.user_id order by r.ord) into v_ids
	from (select user_id, row_number() over () as ord from public.admin_list_users(null, 4, -10)) r;
	if v_ids <> v_expected[1:4] then raise exception 'FAIL [8]: offset negativo não foi limitado a 0'; end if;

	select count(*)::integer into v_cnt from public.admin_list_users(null, 0, 0);
	if v_cnt <> 1 then raise exception 'FAIL [8]: limit 0 deveria virar 1, veio %', v_cnt; end if;
	select count(*)::integer into v_cnt from public.admin_list_users(null, -5, 0);
	if v_cnt <> 1 then raise exception 'FAIL [8]: limit negativo deveria virar 1, veio %', v_cnt; end if;
	select count(*)::integer into v_cnt from public.admin_list_users(null, null, null);
	if v_cnt <> 9 then raise exception 'FAIL [8]: limit/offset nulos deveriam usar padrão, veio %', v_cnt; end if;
	reset role;

	-- limit acima de 100: cria 105 contas extras como superusuário
	for i in 1..105 loop
		insert into auth.users (id, email, email_confirmed_at, created_at)
		values (gen_random_uuid(), 'lote' || i || '@exemplo.test', now(), '2025-01-01 00:00+00');
	end loop;
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_super_id)::text, true);
	select count(*)::integer, max(total_count) into v_cnt, v_total from public.admin_list_users(null, 1000, 0);
	if v_cnt <> 100 or v_total <> 114 then
		raise exception 'FAIL [8]: limit 1000 deveria ser limitado a 100 (total 114), veio % / %', v_cnt, v_total;
	end if;
	select count(*)::integer into v_cnt from public.admin_list_users();
	if v_cnt <> 50 then raise exception 'FAIL [8]: padrão deveria ser 50 linhas, veio %', v_cnt; end if;
	reset role;
	raise notice 'PASS [8]: paginação com total_count estável; limit entre 1 e 100 (padrão 50), offset mínimo 0.';

end $$;

rollback;
