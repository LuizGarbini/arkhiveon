-- =============================================================================
-- Testes SQL locais: 20261219120000_platform_admin_console.sql
-- =============================================================================
-- Executa dentro de BEGIN ... ROLLBACK em banco Postgres local descartável.
-- Prova 4 sessões: anon, usuário comum, admin delegado e Super-Admin.
-- Qualquer falha aborta imediatamente com RAISE EXCEPTION.
-- =============================================================================

begin;

do $$
declare
	v_super_id uuid := '0f08efef-f3c0-443b-885c-617aa5066022';
	v_admin_id uuid := '11111111-1111-4111-8111-111111111111';
	v_user_id uuid := '22222222-2222-4222-8222-222222222222';
	v_member_id uuid := '33333333-3333-4333-8333-333333333333';
	v_unconfirmed_id uuid := '44444444-4444-4444-8444-444444444444';
	v_deleted_id uuid := '55555555-5555-4555-8555-555555555555';
	v_stripe_active_id uuid := '66666666-6666-4666-8666-666666666666';
	v_stripe_trial_id uuid := '77777777-7777-4777-8777-777777777777';
	v_stripe_pastdue_id uuid := '88888888-8888-4888-8888-888888888888';
	v_stripe_canceled_id uuid := '99999999-9999-4999-8999-999999999999';
	v_camp_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

	v_sqlstate text;
	v_msg text;
	v_msg_unconfirmed text;
	v_is_super boolean;
	v_is_admin boolean;
	v_already boolean;
	v_revoked boolean;
	v_changed boolean;
	v_cnt integer;
	v_owner_masked text;
	v_plan text;
	v_over_limit timestamptz;
	v_has_active boolean;
	v_storage_used bigint;
	v_actions text[];
begin
	-- ── Fixture de usuários, campanha, membro e storage ─────────────────────
	insert into auth.users (id, email, email_confirmed_at, deleted_at) values
		(v_super_id, 'garbasneto@gmail.com', now(), null),
		(v_admin_id, 'delegado@exemplo.test', now(), null),
		(v_user_id, 'jogador@exemplo.test', now(), null),
		(v_member_id, 'membro@exemplo.test', now(), null),
		(v_unconfirmed_id, 'pendente@exemplo.test', null, null),
		(v_deleted_id, 'removido@exemplo.test', now(), now()),
		(v_stripe_active_id, 'stripe-active@exemplo.test', now(), null),
		(v_stripe_trial_id, 'stripe-trial@exemplo.test', now(), null),
		(v_stripe_pastdue_id, 'stripe-pastdue@exemplo.test', now(), null),
		(v_stripe_canceled_id, 'stripe-canceled@exemplo.test', now(), null);

	insert into public.campaigns (id, owner_id, name) values
		(v_camp_id, v_user_id, 'Mesa de Teste Piloto');

	insert into public.memberships (campaign_id, user_id, role) values
		(v_camp_id, v_user_id, 'owner'),
		(v_camp_id, v_member_id, 'viewer');

	-- Storage de 250 MB para v_user_id (> 100 MB do free, < 10 GB do pro)
	insert into public.storage_objects (owner_id, size_bytes) values
		(v_user_id, 250000000);

	insert into public.user_plans (user_id, plan, stripe_subscription_id, subscription_status, current_period_end) values
		(v_stripe_active_id, 'pro', 'sub_active_1', 'active', now() + interval '30 days'),
		(v_stripe_trial_id, 'pro', 'sub_trial_1', 'trialing', now() + interval '14 days'),
		(v_stripe_pastdue_id, 'pro', 'sub_pastdue_1', 'past_due', now() + interval '5 days'),
		(v_stripe_canceled_id, 'free', 'sub_canceled_1', 'canceled', now() - interval '1 day');

	-- ── 1. Acesso direto às tabelas negado (42501) para anon, comum, admin e super-admin ──
	foreach v_msg in array array['anon', 'user', 'admin', 'super'] loop
		if v_msg = 'anon' then
			set local role anon;
			perform set_config('request.jwt.claims', '{}', true);
		elsif v_msg = 'user' then
			set local role authenticated;
			perform set_config('request.jwt.claims', json_build_object('sub', v_user_id)::text, true);
		elsif v_msg = 'admin' then
			set local role authenticated;
			perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);
		else
			set local role authenticated;
			perform set_config('request.jwt.claims', json_build_object('sub', v_super_id)::text, true);
		end if;

		begin
			perform 1 from public.platform_admins;
			raise exception 'FAIL [1]: SELECT direto em platform_admins deveria falhar para %', v_msg;
		exception when insufficient_privilege then null;
		end;

		begin
			insert into public.platform_admins (user_id, granted_by) values (v_user_id, v_user_id);
			raise exception 'FAIL [1]: INSERT direto em platform_admins deveria falhar para %', v_msg;
		exception when insufficient_privilege then null;
		end;

		begin
			update public.platform_admins set note = 'hack';
			raise exception 'FAIL [1]: UPDATE direto em platform_admins deveria falhar para %', v_msg;
		exception when insufficient_privilege then null;
		end;

		begin
			delete from public.platform_admins;
			raise exception 'FAIL [1]: DELETE direto em platform_admins deveria falhar para %', v_msg;
		exception when insufficient_privilege then null;
		end;

		begin
			perform 1 from public.platform_admin_audit_log;
			raise exception 'FAIL [1]: SELECT direto em platform_admin_audit_log deveria falhar para %', v_msg;
		exception when insufficient_privilege then null;
		end;

		begin
			insert into public.platform_admin_audit_log (actor_id, action) values (v_user_id, 'grant_admin');
			raise exception 'FAIL [1]: INSERT direto em platform_admin_audit_log deveria falhar para %', v_msg;
		exception when insufficient_privilege then null;
		end;

		begin
			update public.platform_admin_audit_log set metadata = '{}'::jsonb;
			raise exception 'FAIL [1]: UPDATE direto em platform_admin_audit_log deveria falhar para %', v_msg;
		exception when insufficient_privilege then null;
		end;

		begin
			delete from public.platform_admin_audit_log;
			raise exception 'FAIL [1]: DELETE direto em platform_admin_audit_log deveria falhar para %', v_msg;
		exception when insufficient_privilege then null;
		end;

		reset role;
	end loop;
	raise notice 'PASS [1]: SELECT/INSERT/UPDATE/DELETE direto em platform_admins e platform_admin_audit_log negado (42501) para anon, comum, admin e super-admin.';

	-- ── 2. Sessão anon: 42501 em todas as 9 RPCs ───────────────────────────
	set local role anon;
	perform set_config('request.jwt.claims', '{}', true);

	begin perform * from public.get_my_admin_capabilities(); raise exception 'FAIL [2]: anon get_my_admin_capabilities'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_list_platform_admins(); raise exception 'FAIL [2]: anon admin_list_platform_admins'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_grant_platform_admin('delegado@exemplo.test'); raise exception 'FAIL [2]: anon admin_grant_platform_admin'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_revoke_platform_admin(v_admin_id); raise exception 'FAIL [2]: anon admin_revoke_platform_admin'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_list_pilot_campaigns(); raise exception 'FAIL [2]: anon admin_list_pilot_campaigns'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_set_campaign_pilot(v_camp_id, 'ia_mesa', true); raise exception 'FAIL [2]: anon admin_set_campaign_pilot'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_lookup_user_plan('jogador@exemplo.test'); raise exception 'FAIL [2]: anon admin_lookup_user_plan'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_set_user_plan('jogador@exemplo.test', 'pro'); raise exception 'FAIL [2]: anon admin_set_user_plan'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_list_audit_log(); raise exception 'FAIL [2]: anon admin_list_audit_log'; exception when insufficient_privilege then null; end;

	reset role;
	raise notice 'PASS [2]: Sessão anon recebe 42501 em todas as 9 RPCs.';

	-- ── 3. Sessão usuário comum: capabilities = (false,false) e 42501 em todas admin_* ──
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_user_id)::text, true);

	select is_super_admin, is_platform_admin into v_is_super, v_is_admin
	from public.get_my_admin_capabilities();
	if v_is_super or v_is_admin then
		raise exception 'FAIL [3]: usuário comum deveria ter (false, false), veio (%, %)', v_is_super, v_is_admin;
	end if;

	begin perform * from public.admin_list_platform_admins(); raise exception 'FAIL [3]: user admin_list_platform_admins'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_grant_platform_admin('delegado@exemplo.test'); raise exception 'FAIL [3]: user admin_grant_platform_admin'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_revoke_platform_admin(v_admin_id); raise exception 'FAIL [3]: user admin_revoke_platform_admin'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_list_pilot_campaigns(); raise exception 'FAIL [3]: user admin_list_pilot_campaigns'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_set_campaign_pilot(v_camp_id, 'ia_mesa', true); raise exception 'FAIL [3]: user admin_set_campaign_pilot'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_lookup_user_plan('jogador@exemplo.test'); raise exception 'FAIL [3]: user admin_lookup_user_plan'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_set_user_plan('jogador@exemplo.test', 'pro'); raise exception 'FAIL [3]: user admin_set_user_plan'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_list_audit_log(); raise exception 'FAIL [3]: user admin_list_audit_log'; exception when insufficient_privilege then null; end;

	reset role;
	raise notice 'PASS [3]: Usuário comum recebe (false, false) em capabilities e 42501 em todas as 8 RPCs admin_*.';

	-- ── 4. Trava dupla de Super-Admin (mesmo UUID sem confirmação ou com outro e-mail → negado) ──
	update auth.users set email_confirmed_at = null where id = v_super_id;
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_super_id)::text, true);
	select is_super_admin, is_platform_admin into v_is_super, v_is_admin
	from public.get_my_admin_capabilities();
	if v_is_super or v_is_admin then
		raise exception 'FAIL [4]: Super-Admin sem email_confirmed_at não pode passar';
	end if;
	begin perform * from public.admin_list_platform_admins(); raise exception 'FAIL [4]: Super-Admin sem confirmação deveria falhar'; exception when insufficient_privilege then null; end;
	reset role;

	update auth.users set email_confirmed_at = now(), email = 'outro@exemplo.test' where id = v_super_id;
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_super_id)::text, true);
	select is_super_admin, is_platform_admin into v_is_super, v_is_admin
	from public.get_my_admin_capabilities();
	if v_is_super or v_is_admin then
		raise exception 'FAIL [4]: Super-Admin com e-mail divergente não pode passar';
	end if;
	reset role;

	-- Restaura Super-Admin válido
	update auth.users set email = 'garbasneto@gmail.com', email_confirmed_at = now(), deleted_at = null where id = v_super_id;
	raise notice 'PASS [4]: Trava dupla do Super-Admin (UUID + e-mail confirmado + não deletado) validada.';

	-- ── 5. CA1/CA2: Super-Admin capabilities, grant normalizado, erros sem enumeração, idempotência ──
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_super_id)::text, true);

	select is_super_admin, is_platform_admin into v_is_super, v_is_admin
	from public.get_my_admin_capabilities();
	if not v_is_super or not v_is_admin then
		raise exception 'FAIL [5]: Super-Admin deveria ter (true, true)';
	end if;

	-- Inexistente vs não confirmado vs deletado: mesma mensagem (sem enumeração)
	begin
		perform * from public.admin_grant_platform_admin('naoexiste@exemplo.test');
		raise exception 'FAIL [5]: e-mail inexistente deveria falhar';
	exception when no_data_found then
		get stacked diagnostics v_msg = message_text;
	end;

	begin
		perform * from public.admin_grant_platform_admin('pendente@exemplo.test');
		raise exception 'FAIL [5]: e-mail não confirmado deveria falhar';
	exception when no_data_found then
		get stacked diagnostics v_msg_unconfirmed = message_text;
	end;

	if v_msg <> v_msg_unconfirmed then
		raise exception 'FAIL [5]: mensagem diferente entre inexistente (%) e não confirmado (%) — risco de enumeração', v_msg, v_msg_unconfirmed;
	end if;

	begin
		perform * from public.admin_grant_platform_admin('removido@exemplo.test');
		raise exception 'FAIL [5]: e-mail deletado deveria falhar';
	exception when no_data_found then null;
	end;

	-- Concessão com maiúsculas e espaços
	select already_admin into v_already
	from public.admin_grant_platform_admin('  DELEGADO@Exemplo.Test  ', 'Operações iniciais');
	if v_already then
		raise exception 'FAIL [5]: primeira concessão deveria retornar already_admin = false';
	end if;

	-- Idempotência ao conceder novamente
	select already_admin into v_already
	from public.admin_grant_platform_admin('delegado@exemplo.test', 'Duplicado');
	if not v_already then
		raise exception 'FAIL [5]: concessão duplicada deveria retornar already_admin = true';
	end if;

	-- Listagem retorna 1 admin
	select count(*) into v_cnt from public.admin_list_platform_admins();
	if v_cnt <> 1 then
		raise exception 'FAIL [5]: admin_list_platform_admins deveria retornar 1 linha, retornou %', v_cnt;
	end if;

	-- Bloqueio de auto-revogação do Super-Admin
	begin
		perform * from public.admin_revoke_platform_admin(v_super_id);
		raise exception 'FAIL [5]: auto-revogação do Super-Admin deveria falhar com 42501';
	exception when insufficient_privilege then null;
	end;

	reset role;
	raise notice 'PASS [5]: CA1/CA2 — Super-Admin concede por e-mail normalizado, sem enumeração, idempotente, lista e bloqueia auto-revogação.';

	-- ── 6. Admin delegado: capabilities (false,true), 42501 em RPCs Super-Admin ──
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);

	select is_super_admin, is_platform_admin into v_is_super, v_is_admin
	from public.get_my_admin_capabilities();
	if v_is_super or not v_is_admin then
		raise exception 'FAIL [6]: admin delegado deveria ter (false, true), veio (%, %)', v_is_super, v_is_admin;
	end if;

	begin perform * from public.admin_list_platform_admins(); raise exception 'FAIL [6]: admin delegado list_admins'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_grant_platform_admin('jogador@exemplo.test'); raise exception 'FAIL [6]: admin delegado grant_admin'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_revoke_platform_admin(v_admin_id); raise exception 'FAIL [6]: admin delegado revoke_admin'; exception when insufficient_privilege then null; end;

	-- ── 7. CA4: busca de campanhas com dono mascarado + pilotos ia_mesa e library ──
	select owner_masked into v_owner_masked
	from public.admin_list_pilot_campaigns('Mesa de Teste', 10)
	where campaign_id = v_camp_id;

	if v_owner_masked is null or position('jogador@exemplo.test' in v_owner_masked) > 0 then
		raise exception 'FAIL [7]: owner_masked vazou e-mail completo ou veio nulo: %', v_owner_masked;
	end if;
	if v_owner_masked <> 'j***@exemplo.test' then
		raise exception 'FAIL [7]: máscara esperada j***@exemplo.test, veio %', v_owner_masked;
	end if;

	-- Liga ambos os pilotos
	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'ia_mesa', true);
	if not v_changed then raise exception 'FAIL [7]: ligar ia_mesa deveria retornar changed=true'; end if;

	-- Idempotência
	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'ia_mesa', true);
	if v_changed then raise exception 'FAIL [7]: religar ia_mesa deveria retornar changed=false'; end if;

	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'library', true);
	if not v_changed then raise exception 'FAIL [7]: ligar library deveria retornar changed=true'; end if;

	-- Piloto inválido recusado
	begin
		perform * from public.admin_set_campaign_pilot(v_camp_id, 'outro', true);
		raise exception 'FAIL [7]: piloto inválido deveria falhar';
	exception when invalid_parameter_value then null;
	end;

	-- Membro da campanha vê ambos os pilotos imediatamente (RLS existente)
	perform set_config('request.jwt.claims', json_build_object('sub', v_member_id)::text, true);
	select count(*) into v_cnt from public.ia_mesa_pilot_campaigns where campaign_id = v_camp_id;
	if v_cnt <> 1 then raise exception 'FAIL [7]: membro não viu ia_mesa ativado'; end if;
	select count(*) into v_cnt from public.campaign_library_pilot_campaigns where campaign_id = v_camp_id;
	if v_cnt <> 1 then raise exception 'FAIL [7]: membro não viu library ativado'; end if;

	-- Volta para admin delegado e desliga ambos
	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);
	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'ia_mesa', false);
	if not v_changed then raise exception 'FAIL [7]: desligar ia_mesa deveria retornar changed=true'; end if;
	select changed into v_changed from public.admin_set_campaign_pilot(v_camp_id, 'library', false);
	if not v_changed then raise exception 'FAIL [7]: desligar library deveria retornar changed=true'; end if;

	-- Membro deixa de ver
	perform set_config('request.jwt.claims', json_build_object('sub', v_member_id)::text, true);
	select count(*) into v_cnt from public.ia_mesa_pilot_campaigns where campaign_id = v_camp_id;
	if v_cnt <> 0 then raise exception 'FAIL [7]: membro ainda viu ia_mesa após desligar'; end if;
	select count(*) into v_cnt from public.campaign_library_pilot_campaigns where campaign_id = v_camp_id;
	if v_cnt <> 0 then raise exception 'FAIL [7]: membro ainda viu library após desligar'; end if;

	reset role;
	raise notice 'PASS [6-7]: Admin delegado bloqueado em RPCs Super-Admin (42501); CA4 dono mascarado (%) + pilotos ia_mesa/library com reflexo imediato p/ membro.', v_owner_masked;

	-- ── 8. CA5: admin_lookup_user_plan (Stripe flags) + admin_set_user_plan + storage_sync_user_plan ──
	set local role authenticated;
	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);

	-- Verifica has_active_stripe nos 4 estados Stripe
	select has_active_stripe into v_has_active from public.admin_lookup_user_plan('stripe-active@exemplo.test');
	if not v_has_active then raise exception 'FAIL [8]: active deveria ter has_active_stripe=true'; end if;

	select has_active_stripe into v_has_active from public.admin_lookup_user_plan('stripe-trial@exemplo.test');
	if not v_has_active then raise exception 'FAIL [8]: trialing deveria ter has_active_stripe=true'; end if;

	select has_active_stripe into v_has_active from public.admin_lookup_user_plan('stripe-pastdue@exemplo.test');
	if not v_has_active then raise exception 'FAIL [8]: past_due deveria ter has_active_stripe=true'; end if;

	select has_active_stripe into v_has_active from public.admin_lookup_user_plan('stripe-canceled@exemplo.test');
	if v_has_active then raise exception 'FAIL [8]: canceled deveria ter has_active_stripe=false'; end if;

	select has_active_stripe into v_has_active from public.admin_lookup_user_plan('jogador@exemplo.test');
	if v_has_active then raise exception 'FAIL [8]: sem Stripe deveria ter has_active_stripe=false'; end if;

	-- Plano inválido recusado
	begin
		perform * from public.admin_set_user_plan('jogador@exemplo.test', 'enterprise', 'teste');
		raise exception 'FAIL [8]: plano inválido deveria falhar';
	exception when invalid_parameter_value then null;
	end;

	-- free -> pro (250MB cabe no limite pro de 10GB => over_limit_since deve ser NULL)
	select plan, storage_used_bytes, over_limit_since
	into v_plan, v_storage_used, v_over_limit
	from public.admin_set_user_plan('  JOGADOR@exemplo.test ', 'pro', 'Cortesia teste');

	if v_plan <> 'pro' or v_storage_used <> 250000000 or v_over_limit is not null then
		raise exception 'FAIL [8]: free->pro falhou (plan=%, used=%, over_limit=%)', v_plan, v_storage_used, v_over_limit;
	end if;

	-- pro -> free (250MB > 100MB do free => storage_sync_user_plan deve setar over_limit_since NOT NULL)
	select plan, storage_used_bytes, over_limit_since
	into v_plan, v_storage_used, v_over_limit
	from public.admin_set_user_plan('jogador@exemplo.test', 'free', 'Fim da cortesia');

	if v_plan <> 'free' or v_storage_used <> 250000000 or v_over_limit is null then
		raise exception 'FAIL [8]: pro->free deveria recalcular over_limit_since NOT NULL (plan=%, used=%, over_limit=%)', v_plan, v_storage_used, v_over_limit;
	end if;

	-- Volta para pro e confirma limpeza de over_limit_since
	select over_limit_since into v_over_limit
	from public.admin_set_user_plan('jogador@exemplo.test', 'pro', 'Reativação');
	if v_over_limit is not null then
		raise exception 'FAIL [8]: voltar para pro deveria limpar over_limit_since';
	end if;

	-- ── 9. Auditoria filtrada por papel ─────────────────────────────────────
	select array_agg(distinct action) into v_actions from public.admin_list_audit_log(50);
	if 'grant_admin' = any(v_actions) or 'revoke_admin' = any(v_actions) then
		raise exception 'FAIL [9]: admin delegado não pode ver grant_admin/revoke_admin na auditoria: %', v_actions;
	end if;
	if not ('enable_ia_pilot' = any(v_actions) and 'set_user_plan' = any(v_actions)) then
		raise exception 'FAIL [9]: admin delegado deveria ver eventos de pilotos e planos: %', v_actions;
	end if;

	-- Super-Admin vê todos os eventos (incluindo grant_admin)
	perform set_config('request.jwt.claims', json_build_object('sub', v_super_id)::text, true);
	select array_agg(distinct action) into v_actions from public.admin_list_audit_log(50);
	if not ('grant_admin' = any(v_actions) and 'enable_ia_pilot' = any(v_actions) and 'set_user_plan' = any(v_actions)) then
		raise exception 'FAIL [9]: Super-Admin deveria ver todos os eventos na auditoria: %', v_actions;
	end if;

	raise notice 'PASS [8-9]: CA5 planos + has_active_stripe + storage_sync_user_plan (over_limit_since) + auditoria filtrada por papel.';

	-- ── 10. CA3: Revogação imediata na mesma sessão ─────────────────────────
	select revoked into v_revoked from public.admin_revoke_platform_admin(v_admin_id);
	if not v_revoked then
		raise exception 'FAIL [10]: admin_revoke_platform_admin deveria retornar revoked=true';
	end if;

	-- Confirma evento revoke_admin na auditoria
	select count(*) into v_cnt from public.admin_list_audit_log(50) where action = 'revoke_admin' and target_user_id = v_admin_id;
	if v_cnt <> 1 then
		raise exception 'FAIL [10]: revoke_admin não gravado na auditoria';
	end if;

	-- Ex-admin imediatamente perde acesso na mesma sessão (sem refresh de JWT)
	perform set_config('request.jwt.claims', json_build_object('sub', v_admin_id)::text, true);

	select is_super_admin, is_platform_admin into v_is_super, v_is_admin
	from public.get_my_admin_capabilities();
	if v_is_super or v_is_admin then
		raise exception 'FAIL [10]: ex-admin ainda recebeu capabilities (%, %)', v_is_super, v_is_admin;
	end if;

	begin perform * from public.admin_list_pilot_campaigns(); raise exception 'FAIL [10]: ex-admin ainda acessa pilotos'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_set_campaign_pilot(v_camp_id, 'ia_mesa', true); raise exception 'FAIL [10]: ex-admin ainda altera pilotos'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_lookup_user_plan('jogador@exemplo.test'); raise exception 'FAIL [10]: ex-admin ainda consulta planos'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_set_user_plan('jogador@exemplo.test', 'free'); raise exception 'FAIL [10]: ex-admin ainda altera planos'; exception when insufficient_privilege then null; end;
	begin perform * from public.admin_list_audit_log(); raise exception 'FAIL [10]: ex-admin ainda lê auditoria'; exception when insufficient_privilege then null; end;

	reset role;
	raise notice 'PASS [10]: CA3 revogação imediata — ex-admin recebe 42501 imediatamente na mesma sessão + evento revoke_admin auditado.';
end $$;

rollback;
