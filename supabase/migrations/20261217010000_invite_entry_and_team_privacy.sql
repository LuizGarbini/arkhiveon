-- Convite, entrada e equipe.
--
-- 1. Entrar pelo link consome o convite na mesma transação. Antes ele seguia
--    pendente: a pessoa contava duas vezes no limite e voltava depois de expulsa.
--    A regra de acesso não muda: o link continua exigindo convite para o e-mail
--    da conta. O papel passa a ser o do convite, igual ao aceite pelo sino.
-- 2. Cada pessoa ocupa uma vaga, mesmo que exista convite antigo dela.
-- 3. Sair ou ser removido encerra os convites daquele e-mail na campanha.
-- 4. A lista da equipe devolve o nome a todos e o e-mail só ao titular e à
--    própria pessoa. A coluna nova vem no fim: o site antigo segue funcionando.
-- 5. Dados de cobrança de user_plans deixam de ser legíveis pelo cliente. Plano
--    e uso continuam, porque o convidado precisa do plano do mestre.
--
-- 6. Uma campanha aparece uma vez em "minhas campanhas", com o papel da equipe.
--    O convite aceito repetia a linha e podia mostrar um papel antigo.
-- 7. Co-mestres veem convites pendentes, não os já usados: eles guardam e-mails.
--
-- Idempotente. Teste: supabase/tests/20261217010000_invite_entry_and_team_privacy.test.sql

begin;

-- Nome escolhido pela pessoa. Um e-mail usado como nome não conta.
create or replace function private.person_name(p_metadata jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
	select left(btrim(candidate), 80)
	from unnest(array[p_metadata ->> 'full_name', p_metadata ->> 'name'])
		with ordinality as names(candidate, position)
	where btrim(candidate) <> '' and position('@' in candidate) = 0
	order by names.position
	limit 1;
$$;
revoke all on function private.person_name(jsonb) from public, anon, authenticated;

create or replace function private.storage_display_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
	select private.person_name(u.raw_user_meta_data)
	from auth.users u
	where u.id = p_user;
$$;
revoke all on function private.storage_display_name(uuid) from public, anon, authenticated;

-- Vagas ocupadas: jogadores e co-mestres, mais convites de quem ainda não entrou.
-- `p_joining` é quem está entrando agora: o convite dele já guardava esta vaga.
create or replace function private.campaign_occupied_slots(
	p_campaign_id uuid,
	p_joining uuid default null
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
	select (
		(select count(*) from public.memberships m
			where m.campaign_id = p_campaign_id and m.role <> 'owner')
		+ (select count(*) from public.invites i
			where i.campaign_id = p_campaign_id
				and i.status = 'pending'
				and not exists (
					select 1 from auth.users u
					where lower(btrim(u.email)) = lower(btrim(i.email))
						and (u.id = p_joining or exists (
							select 1 from public.memberships m
							where m.campaign_id = p_campaign_id and m.user_id = u.id
						))
				))
	)::integer;
$$;
revoke all on function private.campaign_occupied_slots(uuid, uuid) from public, anon, authenticated;

create or replace function public.enforce_campaign_member_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_member_limit integer;
	v_joining uuid;
begin
	select c.member_limit into v_member_limit
	from public.campaigns c
	where c.id = new.campaign_id
	for update;

	if v_member_limit is null then
		raise exception 'Campanha não encontrada.';
	end if;

	if tg_table_name = 'memberships' then
		if new.role = 'owner' then return new; end if;
		v_joining := new.user_id;
		-- Quem já participa não ocupa outra vaga: o insert vira conflito.
		if exists (
			select 1 from public.memberships m
			where m.campaign_id = new.campaign_id and m.user_id = v_joining
		) then return new; end if;
	end if;

	if private.campaign_occupied_slots(new.campaign_id, v_joining) >= v_member_limit then
		raise exception 'Limite de participantes atingido (% jogadores).', v_member_limit
			using errcode = 'check_violation';
	end if;

	return new;
end;
$$;
revoke all on function public.enforce_campaign_member_limit() from public, anon, authenticated;

create or replace function public.enforce_campaign_member_limit_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_occupied_slots integer := private.campaign_occupied_slots(new.id);
begin
	if new.member_limit < v_occupied_slots then
		raise exception 'O limite não pode ser menor que os % participantes e convites atuais.', v_occupied_slots
			using errcode = 'check_violation';
	end if;
	return new;
end;
$$;
revoke all on function public.enforce_campaign_member_limit_update() from public, anon, authenticated;

create or replace function public.join_campaign_via_link(p_campaign_id uuid)
returns table (role text, campaign_name text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
	v_uid uuid := auth.uid();
	v_email text := lower(btrim(coalesce(auth.jwt() ->> 'email', '')));
	v_name text;
	v_owner uuid;
	v_role text;
begin
	if v_uid is null then
		raise exception 'Entre na sua conta para usar o link.' using errcode = '28000';
	end if;

	-- A trava faz dois toques no mesmo link darem o mesmo resultado.
	select c.name, c.owner_id into v_name, v_owner
	from public.campaigns c
	where c.id = p_campaign_id
	for no key update;

	if not found then
		raise exception 'Campanha não encontrada ou link inválido.' using errcode = 'P0002';
	end if;

	-- O gatilho on_invite_accepted cria o membro com o papel do convite. Para quem
	-- já participa, o papel fica e o convite esquecido apenas se encerra.
	if v_email <> '' then
		update public.invites i
		set status = 'accepted'
		where i.campaign_id = p_campaign_id
			and i.status = 'pending'
			and lower(btrim(i.email)) = v_email;
	end if;

	select m.role into v_role
	from public.memberships m
	where m.campaign_id = p_campaign_id and m.user_id = v_uid;

	if v_role is null and v_owner = v_uid then
		v_role := 'owner';
	end if;
	if v_role is null then
		raise exception 'Campanha não encontrada ou link inválido.' using errcode = 'P0002';
	end if;

	return query select v_role, v_name;
end;
$$;
revoke all on function public.join_campaign_via_link(uuid) from public, anon;
grant execute on function public.join_campaign_via_link(uuid) to authenticated;

-- Convites aceitos também saem: a lista de campanhas ainda os usa como acesso.
-- O aviso vai pelo canal privado que a pessoa já assina (20261203235509).
create or replace function private.close_invites_on_member_exit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	delete from public.invites i
	using auth.users u
	where u.id = old.user_id
		and i.campaign_id = old.campaign_id
		and i.status in ('pending', 'accepted')
		and lower(btrim(i.email)) = lower(btrim(u.email));
	perform realtime.send('{}'::jsonb, 'left', 'invites:user:' || old.user_id::text, true);
	return null;
end;
$$;
revoke all on function private.close_invites_on_member_exit() from public, anon, authenticated;

drop trigger if exists close_invites_on_member_exit on public.memberships;
create trigger close_invites_on_member_exit
	after delete on public.memberships
	for each row execute function private.close_invites_on_member_exit();

-- Quem está com a mesa aberta só escuta as pessoas que conhecia ao abrir.
create or replace function private.announce_team_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	changed public.memberships := case when tg_op = 'DELETE' then old else new end;
begin
	perform realtime.send(
		jsonb_build_object('campaign_id', changed.campaign_id),
		'team', 'invites:user:' || m.user_id::text, true
	)
	from public.memberships m
	where m.campaign_id = changed.campaign_id and m.user_id <> changed.user_id;
	return null;
end;
$$;
revoke all on function private.announce_team_change() from public, anon, authenticated;

drop trigger if exists announce_team_change on public.memberships;
create trigger announce_team_change
	after insert or delete on public.memberships
	for each row execute function private.announce_team_change();

-- Encerra os convites de quem já entrou pelo link antes desta correção.
update public.invites i
set status = 'accepted'
where i.status = 'pending'
	and exists (
		select 1
		from public.memberships m
		join auth.users u on u.id = m.user_id
		where m.campaign_id = i.campaign_id
			and lower(btrim(u.email)) = lower(btrim(i.email))
	);

-- Entrar pelo link agora deixa um convite aceito. Ele só vale como acesso quando a
-- pessoa não está na equipe: o papel da equipe manda, mesmo depois de trocado.
create or replace function public.get_user_accessible_campaigns()
returns table (
	id uuid,
	name text,
	description text,
	owner_id uuid,
	world_id uuid,
	system text,
	member_limit integer,
	my_role text,
	created_at timestamptz,
	updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
	with access as (
		select c.id as campaign_id, 'owner'::text as role, 1 as priority
		from public.campaigns c
		where c.owner_id = (select auth.uid())
		union all
		select m.campaign_id, m.role, 2
		from public.memberships m
		where m.user_id = (select auth.uid())
		union all
		select i.campaign_id, i.role, 3
		from public.invites i
		where i.status = 'accepted'
			and lower(btrim(i.email)) = lower(btrim((select auth.jwt()) ->> 'email'))
	), one as (
		select distinct on (access.campaign_id) access.campaign_id, access.role
		from access
		order by access.campaign_id, access.priority
	)
	select
		c.id, c.name, c.description, c.owner_id, c.world_id, c.system, c.member_limit,
		one.role, c.created_at, c.updated_at
	from one
	join public.campaigns c on c.id = one.campaign_id
	order by c.created_at;
$$;
revoke all on function public.get_user_accessible_campaigns() from public, anon;
grant execute on function public.get_user_accessible_campaigns() to authenticated, service_role;

drop policy if exists "Campaign members or invitee can view invites" on public.invites;
create policy "Campaign members or invitee can view invites"
	on public.invites
	for select
	using (
		public.user_campaign_role(campaign_id) = 'owner'
		or (status = 'pending' and public.user_campaign_role(campaign_id) = 'editor')
		or lower(email) = lower((select auth.jwt()) ->> 'email')
	);

-- Incluir uma coluna no retorno exige recriar a função.
drop function if exists public.get_campaign_members(uuid);
create function public.get_campaign_members(p_campaign_id uuid)
returns table (
	membership_id uuid,
	user_id uuid,
	email text,
	role text,
	created_at timestamptz,
	display_name text
)
language sql
stable
security definer
set search_path = ''
as $$
	select
		m.id,
		m.user_id,
		case when me.role = 'owner' or m.user_id = me.user_id
			then u.email::text end,
		m.role,
		m.created_at,
		private.person_name(u.raw_user_meta_data)
	from public.memberships me
	join public.memberships m on m.campaign_id = me.campaign_id
	join auth.users u on u.id = m.user_id
	where me.campaign_id = p_campaign_id and me.user_id = (select auth.uid());
$$;
revoke all on function public.get_campaign_members(uuid) from public, anon;
grant execute on function public.get_campaign_members(uuid) to authenticated, service_role;

-- Sem stripe_customer_id, stripe_subscription_id, subscription_status,
-- current_period_end e last_upload_time: só o servidor os usa.
revoke select on table public.user_plans from public, anon, authenticated;
grant select (user_id, plan, storage_used_bytes, over_limit_since, created_at, updated_at)
	on table public.user_plans to authenticated;

notify pgrst, 'reload schema';

commit;
