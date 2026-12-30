-- =============================================================================
-- Testes SQL locais: 20261230120000_vtt_v2_access.sql
-- =============================================================================
-- Executa dentro de BEGIN ... ROLLBACK em banco Postgres local descartável.
-- Prova: anon, usuário comum, membro, dono, pessoa de fora, admin delegado e
-- Super-Admin. Qualquer falha aborta imediatamente com RAISE EXCEPTION.
-- =============================================================================

begin;

do $$
declare
	v_super_id uuid := '0f08efef-f3c0-443b-885c-617aa5066022';
	v_admin_id uuid := '11111111-1111-4111-8111-111111111111';
	v_owner_id uuid := '22222222-2222-4222-8222-222222222222';
	v_member_id uuid := '33333333-3333-4333-8333-333333333333';
	v_unconfirmed_id uuid := '44444444-4444-4444-8444-444444444444';
	v_outsider_id uuid := '55555555-5555-4555-8555-555555555555';
	v_beta_id uuid := '66666666-6666-4666-8666-666666666666';
	v_camp_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
	v_other_camp_id uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

	v_role text;
	v_changed boolean;
	v_already boolean;
	v_revoked boolean;
	v_flag boolean;
	v_cnt integer;
	v_email text;
	v_actions text[];
begin
	insert into auth.users (id, email, email_confirmed_at, deleted_at) values
		(v_super_id, 'garbasneto@gmail.com', now(), null),
		(v_admin_id, 'delegado@exemplo.test', now(), null),
		(v_owner_id, 'mestre@exemplo.test', now(), null),
		(v_member_id, 'membro@exemplo.test', now(), null),
		(v_unconfirmed_id, 'pendente@exemplo.test', null, null),
		(v_outsider_id, 'fora@exemplo.test', now(), null),
		(v_beta_id, 'beta@exemplo.test', now(), null);

	insert into public.campaigns (id, owner_id, name) values
		(v_camp_id, v_owner_id, 'Mesa Beta'),
		(v_other_camp_id, v_outsider_id, 'Mesa Sem Piloto');

	insert into public.memberships (campaign_id, user_id, role) values
		(v_camp_id, v_owner_id, 'owner'),
		(v_camp_id, v_member_id, 'viewer'),
		(v_other_camp_id, v_outsider_id, 'owner');

	insert into public.platform_admins (user_id, granted_by) values
		(v_admin_id, v_super_id);

	-- ── 1. Tabelas fechadas para todos os papéis ────────────────────────────
	foreach v_role in array array['anon', 'user', 'admin', 'super'] loop
		if v_role = 'anon' then
			set local role anon;
			perform set_config('request.jwt.claims', '{}', true);
		elsif v_role = 'user' then
			set local role authenticated;
			perform set_config('request.jwt.claims', json_build_object('sub', v_member_id)::text, true);
		elsif v_role = 'admin' then
			set local role authenticated;
			perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);
		else
			set local role authenticated;
			perform set_config('request.jwt.claims', json_build_object('sub', v_super_id)::text, true);
		end if;

		begin
			perform 1 from public.vtt_v2_pilot_campaigns;
			raise exception 'FAIL [1]: SELECT em vtt_v2_pilot_campaigns deveria falhar para %', v_role;
		exception when insufficient_privilege then null;
		end;
		begin
			insert into public.vtt_v2_pilot_campaigns (campaign_id) values (v_camp_id);
			raise exception 'FAIL [1]: INSERT em vtt_v2_pilot_campaigns deveria falhar para %', v_role;
		exception when insufficient_privilege then null;
		end;
		begin
			perform 1 from public.platform_feature_users;
			raise exception 'FAIL [1]: SELECT em platform_feature_users deveria falhar para %', v_role;
		exception when insufficient_privilege then null;
		end;
		begin
			insert into public.platform_feature_users (user_id, feature) values (v_member_id, 'vtt_v2');
			raise exception 'FAIL [1]: INSERT em platform_feature_users deveria falhar para %', v_role;
		exception when insufficient_privilege then null;
		end;
		begin
			delete from public.platform_feature_users;
			raise exception 'FAIL [1]: DELETE em platform_feature_users deveria falhar para %', v_role;
		exception when insufficient_privilege then null;
		end;

		reset role;
	end loop;
	raise notice 'PASS [1]: tabelas da Mesa V2 fechadas (42501) para anon, comum, admin e super-admin.';

	-- ── 2. Anon não executa nada ────────────────────────────────────────────
	set local role anon;
	perform set_config('request.jwt.claims', '{}', true);
	begin
		perform public.can_use_vtt_v2(v_camp_id);
		raise exception 'FAIL [2]: anon não deveria executar can_use_vtt_v2';
	exception when insufficient_privilege then null;
	end;
	begin
		perform * from public.admin_list_feature_users('vtt_v2');
		raise exception 'FAIL [2]: anon não deveria executar admin_list_feature_users';
	exception when insufficient_privilege then null;
	end;
	begin
		perform * from public.admin_grant_user_feature('beta@exemplo.test', 'vtt_v2', null);
		raise exception 'FAIL [2]: anon não deveria executar admin_grant_user_feature';
	exception when insufficient_privilege then null;
	end;
	begin
		perform * from public.admin_revoke_user_feature(v_beta_id, 'vtt_v2');
		raise exception 'FAIL [2]: anon não deveria executar admin_revoke_user_feature';
	exception when insufficient_privilege then null;
	end;
	reset role;
	raise notice 'PASS [2]: anon recebe 42501 em can_use_vtt_v2 e nas RPCs admin novas.';

	-- ── 3. Usuário comum: sem flag, sem poder de admin ──────────────────────
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_member_id)::text, true);

	if public.can_use_vtt_v2(v_camp_id) then
		raise exception 'FAIL [3]: membro sem flag não deveria ver a Mesa V2';
	end if;
	if public.can_use_vtt_v2(null) then
		raise exception 'FAIL [3]: sem campanha e sem flag deveria ser false';
	end if;

	begin
		perform * from public.admin_set_campaign_pilot(v_camp_id, 'vtt_v2', true);
		raise exception 'FAIL [3]: comum não deveria ligar piloto';
	exception when insufficient_privilege then null;
	end;
	begin
		perform * from public.admin_grant_user_feature('membro@exemplo.test', 'vtt_v2', null);
		raise exception 'FAIL [3]: comum não deveria se liberar';
	exception when insufficient_privilege then null;
	end;
	begin
		perform * from public.admin_revoke_user_feature(v_beta_id, 'vtt_v2');
		raise exception 'FAIL [3]: comum não deveria revogar';
	exception when insufficient_privilege then null;
	end;
	begin
		perform * from public.admin_list_feature_users('vtt_v2');
		raise exception 'FAIL [3]: comum não deveria listar liberados';
	exception when insufficient_privilege then null;
	end;
	raise notice 'PASS [3]: usuário comum vê false e recebe 42501 nas RPCs admin.';

	-- ── 4. Liberação por mesa ───────────────────────────────────────────────
	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);

	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'vtt_v2', true);
	if not v_changed then raise exception 'FAIL [4]: ligar vtt_v2 deveria retornar changed=true'; end if;
	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'vtt_v2', true);
	if v_changed then raise exception 'FAIL [4]: religar vtt_v2 deveria retornar changed=false'; end if;

	select vtt_v2_enabled into v_flag from public.admin_list_pilot_campaigns(v_camp_id::text, 10);
	if not coalesce(v_flag, false) then raise exception 'FAIL [4]: lista deveria mostrar vtt_v2_enabled=true'; end if;
	select vtt_v2_enabled into v_flag from public.admin_list_pilot_campaigns(v_other_camp_id::text, 10);
	if coalesce(v_flag, true) then raise exception 'FAIL [4]: outra mesa deveria seguir desligada'; end if;

	-- Os pilotos antigos continuam funcionando depois da troca da função
	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'ia_mesa', true);
	if not v_changed then raise exception 'FAIL [4]: ia_mesa deveria seguir funcionando'; end if;
	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'library', true);
	if not v_changed then raise exception 'FAIL [4]: library deveria seguir funcionando'; end if;
	begin
		perform * from public.admin_set_campaign_pilot(v_camp_id, 'outro', true);
		raise exception 'FAIL [4]: piloto inválido deveria falhar';
	exception when invalid_parameter_value then null;
	end;

	perform set_config('request.jwt.claims', json_build_object('sub', v_owner_id)::text, true);
	if not public.can_use_vtt_v2(v_camp_id) then raise exception 'FAIL [4]: dono da mesa liberada deveria ver'; end if;
	if public.can_use_vtt_v2(v_other_camp_id) then raise exception 'FAIL [4]: dono não deveria ver em outra mesa'; end if;
	if public.can_use_vtt_v2(null) then raise exception 'FAIL [4]: flag de mesa não vale sem campanha'; end if;

	perform set_config('request.jwt.claims', json_build_object('sub', v_member_id)::text, true);
	if not public.can_use_vtt_v2(v_camp_id) then raise exception 'FAIL [4]: membro da mesa liberada deveria ver'; end if;

	-- Quem não participa não descobre que a mesa está liberada
	perform set_config('request.jwt.claims', json_build_object('sub', v_outsider_id)::text, true);
	if public.can_use_vtt_v2(v_camp_id) then raise exception 'FAIL [4]: pessoa de fora não deveria ver'; end if;

	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);
	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'vtt_v2', false);
	if not v_changed then raise exception 'FAIL [4]: desligar vtt_v2 deveria retornar changed=true'; end if;

	perform set_config('request.jwt.claims', json_build_object('sub', v_member_id)::text, true);
	if public.can_use_vtt_v2(v_camp_id) then raise exception 'FAIL [4]: membro ainda vê depois de desligar'; end if;
	raise notice 'PASS [4]: mesa liberada vale para dono e membros, some ao desligar e não vaza para quem é de fora.';

	-- ── 5. Liberação por pessoa ─────────────────────────────────────────────
	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);

	select already_granted into v_already
	from public.admin_grant_user_feature('  BETA@exemplo.test ', 'vtt_v2', 'beta tester');
	if v_already then raise exception 'FAIL [5]: primeira liberação deveria retornar already_granted=false'; end if;
	select already_granted into v_already
	from public.admin_grant_user_feature('beta@exemplo.test', 'vtt_v2', null);
	if not v_already then raise exception 'FAIL [5]: segunda liberação deveria retornar already_granted=true'; end if;

	begin
		perform * from public.admin_grant_user_feature('pendente@exemplo.test', 'vtt_v2', null);
		raise exception 'FAIL [5]: e-mail não confirmado deveria falhar';
	exception when no_data_found then null;
	end;
	begin
		perform * from public.admin_grant_user_feature('ninguem@exemplo.test', 'vtt_v2', null);
		raise exception 'FAIL [5]: conta inexistente deveria falhar';
	exception when no_data_found then null;
	end;
	begin
		perform * from public.admin_grant_user_feature('beta@exemplo.test', 'ia_mesa', null);
		raise exception 'FAIL [5]: recurso inválido deveria falhar';
	exception when invalid_parameter_value then null;
	end;
	begin
		perform * from public.admin_grant_user_feature('sem-arroba', 'vtt_v2', null);
		raise exception 'FAIL [5]: e-mail inválido deveria falhar';
	exception when invalid_parameter_value then null;
	end;

	-- Admin delegado vê o e-mail mascarado
	select count(*), max(email) into v_cnt, v_email from public.admin_list_feature_users('vtt_v2');
	if v_cnt <> 1 then raise exception 'FAIL [5]: lista deveria ter 1 liberado, veio %', v_cnt; end if;
	if v_email <> 'b***@exemplo.test' then raise exception 'FAIL [5]: delegado deveria ver e-mail mascarado, veio %', v_email; end if;

	-- Super-Admin vê o e-mail completo
	perform set_config('request.jwt.claims', json_build_object('sub', v_super_id)::text, true);
	select max(email) into v_email from public.admin_list_feature_users('vtt_v2');
	if v_email <> 'beta@exemplo.test' then raise exception 'FAIL [5]: super deveria ver e-mail completo, veio %', v_email; end if;

	-- A pessoa liberada vê em qualquer contexto, mesmo sem participar da mesa
	perform set_config('request.jwt.claims', json_build_object('sub', v_beta_id)::text, true);
	if not public.can_use_vtt_v2(null) then raise exception 'FAIL [5]: liberado deveria ver sem campanha'; end if;
	if not public.can_use_vtt_v2(v_camp_id) then raise exception 'FAIL [5]: liberado deveria ver em qualquer mesa'; end if;

	-- Outra pessoa segue sem ver
	perform set_config('request.jwt.claims', json_build_object('sub', v_member_id)::text, true);
	if public.can_use_vtt_v2(v_camp_id) then raise exception 'FAIL [5]: liberação de um não vale para outro'; end if;

	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);
	select revoked into v_revoked from public.admin_revoke_user_feature(v_beta_id, 'vtt_v2');
	if not v_revoked then raise exception 'FAIL [5]: revogar deveria retornar revoked=true'; end if;
	select revoked into v_revoked from public.admin_revoke_user_feature(v_beta_id, 'vtt_v2');
	if v_revoked then raise exception 'FAIL [5]: revogar de novo deveria retornar revoked=false'; end if;

	perform set_config('request.jwt.claims', json_build_object('sub', v_beta_id)::text, true);
	if public.can_use_vtt_v2(null) then raise exception 'FAIL [5]: revogado ainda vê'; end if;
	raise notice 'PASS [5]: liberação por pessoa idempotente, sem enumeração, mascarada para o delegado e revogável na hora.';

	-- ── 6. Auditoria ────────────────────────────────────────────────────────
	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);
	select array_agg(a.action order by a.action) into v_actions
	from (select distinct action from public.admin_list_audit_log(100)) a;
	if not v_actions @> array[
		'enable_vtt_v2_pilot',
		'disable_vtt_v2_pilot',
		'grant_user_feature',
		'revoke_user_feature'
	] then
		raise exception 'FAIL [6]: admin delegado deveria ver as ações novas, veio %', v_actions;
	end if;

	reset role;
	select count(*) into v_cnt from public.platform_admin_audit_log
	where action in ('enable_vtt_v2_pilot', 'disable_vtt_v2_pilot', 'grant_user_feature', 'revoke_user_feature');
	if v_cnt <> 4 then
		raise exception 'FAIL [6]: esperava 4 eventos (sem duplicar os idempotentes), veio %', v_cnt;
	end if;
	raise notice 'PASS [6]: cada mudança real gera um evento de auditoria, visível ao admin delegado.';
end $$;

rollback;
