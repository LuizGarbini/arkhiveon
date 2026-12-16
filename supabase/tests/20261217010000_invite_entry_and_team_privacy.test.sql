begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(35);

insert into auth.users (id, email, raw_user_meta_data) values
	('75000000-0000-0000-0000-000000000001', 'mestra@exemplo.test', '{"name":"Mestra Ana"}'),
	('75000000-0000-0000-0000-000000000002', 'lia@exemplo.test', '{"name":"Lia Prado"}'),
	('75000000-0000-0000-0000-000000000003', 'Bento@exemplo.test', '{"full_name":" Bento Reis ","name":"outro"}'),
	('75000000-0000-0000-0000-000000000004', 'carla@exemplo.test', '{"name":"carla@exemplo.test"}'),
	('75000000-0000-0000-0000-000000000005', 'estranho@exemplo.test', '{}');
insert into public.worlds (id, owner_user_id, name) values
	('75100000-0000-0000-0000-000000000001', '75000000-0000-0000-0000-000000000001', 'Costa');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values
	('75200000-0000-0000-0000-000000000001', '75000000-0000-0000-0000-000000000001',
	 '75100000-0000-0000-0000-000000000001', 'A Costa Afogada', 3);
insert into public.memberships (campaign_id, user_id, role) values
	('75200000-0000-0000-0000-000000000001', '75000000-0000-0000-0000-000000000001', 'owner')
on conflict do nothing;
insert into public.user_plans (user_id, plan, stripe_customer_id) values
	('75000000-0000-0000-0000-000000000001', 'pro', 'cus_segredo')
on conflict (user_id) do update set plan = 'pro', stripe_customer_id = 'cus_segredo';
insert into public.invites (campaign_id, email, role, invited_by) values
	('75200000-0000-0000-0000-000000000001', 'lia@exemplo.test', 'viewer', '75000000-0000-0000-0000-000000000001'),
	('75200000-0000-0000-0000-000000000001', 'bento@exemplo.test', 'editor', '75000000-0000-0000-0000-000000000001'),
	('75200000-0000-0000-0000-000000000001', 'carla@exemplo.test', 'viewer', '75000000-0000-0000-0000-000000000001');

create function pg_temp.entrar_como(p_n integer, p_email text) returns void language sql as $$
	select set_config('request.jwt.claims', json_build_object(
		'sub', '75000000-0000-0000-0000-00000000000' || p_n, 'email', p_email, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.entrar_como(integer, text) to authenticated;

-- Entrada ------------------------------------------------------------------
set local role authenticated;
select pg_temp.entrar_como(5, 'estranho@exemplo.test');
select throws_ok(
	$$ select * from public.join_campaign_via_link('75200000-0000-0000-0000-000000000001') $$,
	'P0002', 'Campanha não encontrada ou link inválido.', 'sem convite, o link não abre'
);
select throws_ok(
	$$ select * from public.join_campaign_via_link('75200000-0000-0000-0000-0000000000ff') $$,
	'P0002', 'Campanha não encontrada ou link inválido.', 'e a recusa é igual à de uma campanha que não existe'
);
select is_empty($$ select name from public.campaigns $$, 'nem mostra o nome da campanha');

select pg_temp.entrar_como(2, 'lia@exemplo.test');
select results_eq(
	$$ select role, campaign_name from public.join_campaign_via_link('75200000-0000-0000-0000-000000000001') $$,
	$$ values ('viewer', 'A Costa Afogada') $$, 'a convidada entra'
);
select results_eq(
	$$ select role from public.join_campaign_via_link('75200000-0000-0000-0000-000000000001') $$,
	$$ values ('viewer') $$, 'abrir o link de novo não muda nada'
);
select pg_temp.entrar_como(3, 'Bento@exemplo.test');
select results_eq(
	$$ select role from public.join_campaign_via_link('75200000-0000-0000-0000-000000000001') $$,
	$$ values ('editor') $$, 'o papel é o do convite, sem diferenciar maiúsculas'
);
select pg_temp.entrar_como(4, 'carla@exemplo.test');
select lives_ok(
	$$ select * from public.join_campaign_via_link('75200000-0000-0000-0000-000000000001') $$,
	'a última vaga, já guardada pelo convite, é da convidada'
);
reset role;
select is(
	(select count(*)::int from public.invites where campaign_id = '75200000-0000-0000-0000-000000000001' and status = 'pending'),
	0, 'nenhum convite usado segue pendente'
);
select is(private.campaign_occupied_slots('75200000-0000-0000-0000-000000000001'), 3, 'três pessoas, três vagas');

-- Vagas com convite antigo -------------------------------------------------
set local role authenticated;
select pg_temp.entrar_como(1, 'mestra@exemplo.test');
select throws_ok(
	$$ insert into public.invites (campaign_id, email, role, invited_by) values
		('75200000-0000-0000-0000-000000000001', 'novo@exemplo.test', 'viewer', '75000000-0000-0000-0000-000000000001') $$,
	'23514', null, 'a mesa cheia recusa o quarto convite'
);
select lives_ok(
	$$ update public.campaigns set member_limit = 4 where id = '75200000-0000-0000-0000-000000000001' $$,
	'a mestra abre mais uma vaga'
);
select lives_ok(
	$$ insert into public.invites (campaign_id, email, role, invited_by) values
		('75200000-0000-0000-0000-000000000001', 'lia@exemplo.test', 'viewer', '75000000-0000-0000-0000-000000000001') $$,
	'convite repetido de quem já entrou'
);
reset role;
select is(private.campaign_occupied_slots('75200000-0000-0000-0000-000000000001'), 3, 'não ocupa a segunda vaga');
set local role authenticated;
select lives_ok(
	$$ update public.campaigns set member_limit = 3 where id = '75200000-0000-0000-0000-000000000001' $$,
	'e não impede a mestra de voltar o limite'
);

-- Nomes e e-mails ----------------------------------------------------------
select is(
	(select count(email)::int from public.get_campaign_members('75200000-0000-0000-0000-000000000001')),
	4, 'a titular vê os e-mails'
);
select results_eq(
	$$ select display_name from public.get_campaign_members('75200000-0000-0000-0000-000000000001') order by user_id $$,
	$$ values ('Mestra Ana'), ('Lia Prado'), ('Bento Reis'), (null::text) $$,
	'o nome vem do cadastro, e e-mail não serve de nome'
);
select pg_temp.entrar_como(2, 'lia@exemplo.test');
select results_eq(
	$$ select email from public.get_campaign_members('75200000-0000-0000-0000-000000000001') where email is not null $$,
	$$ values ('lia@exemplo.test') $$, 'a jogadora só vê o próprio e-mail'
);
select pg_temp.entrar_como(3, 'Bento@exemplo.test');
select is(
	(select count(email)::int from public.get_campaign_members('75200000-0000-0000-0000-000000000001')),
	1, 'o co-mestre também'
);
select pg_temp.entrar_como(5, 'estranho@exemplo.test');
select is_empty(
	$$ select * from public.get_campaign_members('75200000-0000-0000-0000-000000000001') $$,
	'quem está fora não vê ninguém'
);

-- Papel e convites usados --------------------------------------------------
select pg_temp.entrar_como(3, 'Bento@exemplo.test');
select is(
	(select count(*)::int from public.invites where status = 'accepted'
		and lower(email) <> 'bento@exemplo.test'),
	0, 'o co-mestre não lê o e-mail de quem já usou o convite'
);
select is(
	(select count(*)::int from public.invites where status = 'pending'),
	1, 'mas vê quem ainda não entrou'
);
select pg_temp.entrar_como(1, 'mestra@exemplo.test');
select lives_ok(
	$$ update public.memberships set role = 'viewer' where campaign_id = '75200000-0000-0000-0000-000000000001'
		and user_id = '75000000-0000-0000-0000-000000000003' $$,
	'a mestra tira o papel de co-mestre'
);
select pg_temp.entrar_como(3, 'Bento@exemplo.test');
select results_eq(
	$$ select my_role from public.get_user_accessible_campaigns() $$, $$ values ('viewer') $$,
	'a campanha aparece uma vez, com o papel atual e não o do convite'
);

-- Assinatura ---------------------------------------------------------------
select pg_temp.entrar_como(2, 'lia@exemplo.test');
select results_eq(
	$$ select plan from public.user_plans where user_id = '75000000-0000-0000-0000-000000000001' $$,
	$$ values ('pro') $$, 'a jogadora ainda lê o plano do mestre'
);
select throws_ok(
	$$ select stripe_customer_id from public.user_plans $$, '42501', null, 'mas não o cliente da cobrança'
);
select throws_ok(
	$$ select subscription_status, current_period_end from public.user_plans $$, '42501', null, 'nem a situação da assinatura'
);

-- Saída --------------------------------------------------------------------
select pg_temp.entrar_como(1, 'mestra@exemplo.test');
select lives_ok(
	$$ delete from public.memberships where campaign_id = '75200000-0000-0000-0000-000000000001'
		and user_id = '75000000-0000-0000-0000-000000000002' $$, 'a mestra remove a jogadora'
);
reset role;
select is(
	(select count(*)::int from realtime.messages
		where event = 'left' and topic = 'invites:user:75000000-0000-0000-0000-000000000002'),
	1, 'a tela dela recebe o aviso da saída'
);
select ok(
	exists (select 1 from realtime.messages
		where event = 'team' and topic = 'invites:user:75000000-0000-0000-0000-000000000001'
			and payload ->> 'campaign_id' = '75200000-0000-0000-0000-000000000001'),
	'e a mesa aberta da mestra sabe que a equipe mudou'
);
select is_empty(
	$$ select 1 from public.invites where campaign_id = '75200000-0000-0000-0000-000000000001' and email = 'lia@exemplo.test' $$,
	'os convites dela se encerram'
);
select is(
	(select count(*)::int from public.invites where campaign_id = '75200000-0000-0000-0000-000000000001'),
	2, 'os dos outros ficam'
);
set local role authenticated;
select pg_temp.entrar_como(2, 'lia@exemplo.test');
select throws_ok(
	$$ select * from public.join_campaign_via_link('75200000-0000-0000-0000-000000000001') $$,
	'P0002', null, 'o mesmo link não a traz de volta'
);
select is_empty($$ select * from public.get_user_accessible_campaigns() $$, 'e a campanha sai da lista dela');
reset role;
insert into public.invites (campaign_id, email, role, invited_by) values
	('75200000-0000-0000-0000-000000000001', 'lia@exemplo.test', 'viewer', '75000000-0000-0000-0000-000000000001');
set local role authenticated;
select results_eq(
	$$ select role from public.join_campaign_via_link('75200000-0000-0000-0000-000000000001') $$,
	$$ values ('viewer') $$, 'com um convite novo, ela volta'
);
select pg_temp.entrar_como(1, 'mestra@exemplo.test');
select lives_ok(
	$$ delete from public.campaigns where id = '75200000-0000-0000-0000-000000000001' $$,
	'excluir a campanha continua funcionando'
);
select * from finish();
rollback;
