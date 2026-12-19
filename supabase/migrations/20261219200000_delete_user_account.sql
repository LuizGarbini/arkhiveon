-- Exclusão da conta pelo próprio usuário (Edge Function `delete-account`).
--
-- Apaga: campanhas e mundos do usuário, tudo o que há neles, e o login.
-- Fica na mesa dos outros: o que ele criou em campanha alheia passa para o
-- mestre dela, sem o nome dele (a mesma regra de quem sai da campanha).
--
-- Só apagar `auth.users` não serve: `created_by` é NOT NULL com ON DELETE SET
-- NULL (a exclusão falha), `user_id` em cascata levaria conteúdo de campanha
-- alheia, e `campaigns.world_id` é RESTRICT.
--
-- Tudo numa transação: ou a conta inteira sai, ou nada muda. Os arquivos ficam
-- no R2, então a função devolve o que apagar lá e o que preservar.
--
-- Rollback: supabase/rollbacks/20261219200000_delete_user_account.down.sql

create or replace function public.delete_user_account(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_email text;
	v_campaigns uuid[];
	v_keep text[] := '{}';
	v_found text[];
	v_table text;
	v_key_pattern text;
begin
	select u.email into v_email from auth.users u where u.id = p_user_id for update;
	if not found then
		return jsonb_build_object('deleted', false, 'campaign_ids', '[]'::jsonb,
			'keep_keys', '[]'::jsonb);
	end if;

	select coalesce(array_agg(c.id), '{}') into v_campaigns
	from public.campaigns c where c.owner_id = p_user_id;

	-- Mundo que também é de campanha alheia passa para o mestre dela.
	update public.worlds w
	set owner_user_id = heir.owner_id, is_default = false
	from (
		select distinct on (c.world_id) c.world_id, c.owner_id
		from public.campaigns c
		where c.owner_id <> p_user_id
		order by c.world_id, c.created_at, c.id
	) heir
	where w.id = heir.world_id and w.owner_user_id = p_user_id;

	-- Registros do mundo: os que sobrevivem com ele mudam de campanha de origem;
	-- o resto sai aqui, porque campaign_id é NOT NULL com ON DELETE SET NULL.
	foreach v_table in array array['npcs', 'items', 'locations', 'lores'] loop
		execute format($q$
			update public.%1$I r
			set campaign_id = heir.id
			from (
				select distinct on (c.world_id) c.world_id, c.id
				from public.campaigns c
				where c.owner_id <> $1
				order by c.world_id, c.created_at, c.id
			) heir
			where r.campaign_id = any($2) and r.world_id = heir.world_id
		$q$, v_table) using p_user_id, v_campaigns;
		execute format('delete from public.%1$I where campaign_id = any($1)', v_table)
			using v_campaigns;
	end loop;

	delete from public.campaigns where id = any(v_campaigns);
	delete from public.worlds where owner_user_id = p_user_id;

	-- O histórico guarda o que a pessoa fez: sai junto com ela.
	delete from public.activity_log where created_by = p_user_id;

	-- O que resta com o id dele está em campanha alheia: passa para o mestre.
	foreach v_table in array array['characters', 'npcs', 'sessions', 'items', 'locations', 'lores', 'activity_log'] loop
		execute format($q$
			update public.%1$I r
			set user_id = case when r.user_id = $1 then c.owner_id else r.user_id end,
				created_by = case when r.created_by = $1 then c.owner_id else r.created_by end
			from public.campaigns c
			where c.id = r.campaign_id and (r.user_id = $1 or r.created_by = $1)
		$q$, v_table) using p_user_id;
	end loop;

	update public.image_assets a
	set created_by = c.owner_id
	from public.campaigns c
	where c.id = a.campaign_id and a.created_by = p_user_id;

	if v_email is not null then
		delete from public.invites where lower(email) = lower(v_email);
	end if;

	delete from auth.users where id = p_user_id;

	-- Imagem da pasta dele que alguém ainda usa (campanha cuja mestria ele
	-- passou adiante) não pode ser apagada. Varre o que sobrou no banco.
	v_key_pattern := p_user_id::text || '/[A-Za-z0-9_/-]+\.[A-Za-z0-9]+';
	for v_table in
		select c.relname from pg_catalog.pg_class c
		join pg_catalog.pg_namespace n on n.oid = c.relnamespace
		where n.nspname = 'public' and c.relkind = 'r'
	loop
		execute format($q$
			select coalesce(array_agg(distinct m[1]), '{}')
			from public.%1$I r,
				lateral regexp_matches(to_jsonb(r)::text, $1, 'gi') m
			where strpos(to_jsonb(r)::text, $2) > 0
		$q$, v_table) into v_found using '(' || v_key_pattern || ')', p_user_id::text;
		v_keep := v_keep || v_found;
	end loop;

	return jsonb_build_object(
		'deleted', true,
		'campaign_ids', to_jsonb(v_campaigns),
		'keep_keys', to_jsonb(v_keep)
	);
end;
$$;

-- Quem chama escolhe o usuário: só o servidor pode.
revoke all on function public.delete_user_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_account(uuid) to service_role;
