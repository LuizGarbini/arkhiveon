-- Importação de campanha inteira: controle, gravação em blocos e desfazer.
--
-- Aditiva. Nenhuma policy existente muda. As funções rodam como quem chama
-- (SECURITY INVOKER): tudo que elas gravam ou apagam passa pelas mesmas
-- policies de uma escrita comum. O cliente gera os ids a partir do id da
-- importação, então repetir um bloco nunca cria um segundo registro.

create table public.campaign_imports (
	id uuid primary key,
	owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
	pack_sha256 text not null check (pack_sha256 ~ '^[0-9a-f]{64}$'),
	title text not null check (char_length(btrim(title)) between 1 and 120),
	-- Sem FK: a linha precisa sobreviver à campanha para o desfazer terminar.
	campaign_id uuid not null unique,
	world_id uuid not null,
	world_created boolean not null,
	status text not null default 'running' check (status in ('running', 'done', 'undone')),
	world_rows uuid[] not null default '{}',
	expected jsonb not null default '{}'::jsonb check (jsonb_typeof(expected) = 'object'),
	assets jsonb not null default '{}'::jsonb check (jsonb_typeof(assets) = 'object'),
	-- Missões e espólios, que ainda não têm tabela. Só o dono lê.
	extras jsonb not null default '{}'::jsonb
		check (jsonb_typeof(extras) = 'object' and octet_length(extras::text) <= 4000000),
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	finished_at timestamptz
);

create index campaign_imports_owner_idx on public.campaign_imports (owner_id, created_at desc);

create trigger campaign_imports_set_updated_at
	before update on public.campaign_imports
	for each row execute function public.set_updated_at();

alter table public.campaign_imports enable row level security;
revoke all on public.campaign_imports from public, anon, authenticated;
grant select, insert, update, delete on public.campaign_imports to authenticated;

create policy "Owner reads own imports" on public.campaign_imports
	for select to authenticated using (owner_id = (select auth.uid()));
create policy "Owner starts own imports" on public.campaign_imports
	for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Owner updates own imports" on public.campaign_imports
	for update to authenticated
	using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
-- Enquanto a importação vale, apagar o controle tiraria o desfazer.
create policy "Owner clears undone imports" on public.campaign_imports
	for delete to authenticated
	using (owner_id = (select auth.uid()) and status = 'undone');

/** Cria o mundo (se pedido), a campanha e o controle numa transação só. */
-- PTxyz: o PostgREST responde com esse status e mantém a mensagem. Com 55000 ou
-- P0002 ele devolve 500 e a mensagem se perde.
create function public.campaign_import_start(
	p_id uuid,
	p_pack_sha256 text,
	p_title text,
	p_description text,
	p_system text,
	p_campaign_id uuid,
	p_world_id uuid,
	p_new_world_name text,
	p_world_rows uuid[],
	p_expected jsonb,
	p_extras jsonb
) returns public.campaign_imports
language plpgsql
security invoker
set search_path = ''
as $$
declare
	v_import public.campaign_imports;
begin
	if auth.uid() is null then
		raise exception 'Entre na sua conta para importar.' using errcode = '28000';
	end if;

	insert into public.campaign_imports (
		id, pack_sha256, title, campaign_id, world_id, world_created, world_rows, expected, extras
	) values (
		p_id, p_pack_sha256, btrim(p_title), p_campaign_id, p_world_id,
		p_new_world_name is not null, coalesce(p_world_rows, '{}'), p_expected, p_extras
	)
	on conflict (id) do nothing
	returning * into v_import;

	if not found then
		select * into v_import from public.campaign_imports where id = p_id;
		if not found then
			raise exception 'Importação não encontrada.' using errcode = 'PT404';
		end if;
		return v_import;
	end if;

	if p_new_world_name is not null then
		insert into public.worlds (id, owner_user_id, name, is_default)
		values (p_world_id, auth.uid(), left(btrim(p_new_world_name), 120), false);
	elsif not exists (
		select 1 from public.worlds w where w.id = p_world_id and w.owner_user_id = auth.uid()
	) then
		raise exception 'Escolha um mundo seu.' using errcode = '42501';
	end if;

	-- O nome avisa em qualquer tela que a cópia ainda não terminou.
	insert into public.campaigns (id, owner_id, name, description, system, world_id)
	values (
		p_campaign_id, auth.uid(), btrim(p_title) || ' (importando)',
		coalesce(p_description, ''), p_system, p_world_id
	);
	return v_import;
end;
$$;

/** Grava um bloco de uma tabela. Devolve quantas linhas entraram agora. */
create function public.campaign_import_write(p_id uuid, p_table text, p_rows jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
	v_import public.campaign_imports;
	v_scope text;
	v_outside boolean;
	v_columns text;
	v_count integer;
begin
	-- O desfazer pede FOR UPDATE: espera este bloco e barra os próximos.
	select * into v_import from public.campaign_imports where id = p_id for share;
	if not found then
		raise exception 'Importação não encontrada.' using errcode = 'PT404';
	end if;
	-- Outra aba concluiu a mesma importação: não há mais o que gravar.
	if v_import.status = 'done' then
		return 0;
	elsif v_import.status = 'undone' then
		raise exception 'Esta importação foi desfeita.' using errcode = 'PT409';
	end if;

	v_scope := case
		when p_table in ('npcs', 'items', 'locations', 'lores') then 'both'
		when p_table in ('factions', 'world_news') then 'world'
		when p_table in (
			'characters', 'sessions', 'custom_templates', 'image_assets', 'faction_reputations',
			'vtt_scene_folders', 'vtt_scenes', 'vtt_token_size_presets', 'vtt_notes'
		) then 'campaign'
		when p_table in (
			'vtt_tokens', 'vtt_token_sheets', 'vtt_walls', 'vtt_light_zones', 'vtt_fog_states',
			'vtt_scene_discoveries', 'vtt_scene_passages'
		) then 'scene'
	end;
	if v_scope is null then
		raise exception 'Tabela fora da importação: %.', p_table using errcode = '22023';
	end if;
	if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 1000 then
		raise exception 'Cada bloco leva de 1 a 1000 registros.' using errcode = '22023';
	end if;

	select bool_or(case v_scope
		when 'scene' then not exists (
			select 1 from public.vtt_scenes s
			where s.id = (r ->> 'scene_id')::uuid and s.campaign_id = v_import.campaign_id
		)
		when 'campaign' then (r ->> 'campaign_id')::uuid is distinct from v_import.campaign_id
		else (r ->> 'world_id')::uuid is distinct from v_import.world_id
			or not (r ->> 'id')::uuid = any (v_import.world_rows)
			or (v_scope = 'both' and (r ->> 'campaign_id')::uuid is distinct from v_import.campaign_id)
	end) into v_outside
	from jsonb_array_elements(p_rows) r;
	if v_outside then
		raise exception 'Há registros de outra campanha neste bloco.' using errcode = '42501';
	end if;

	select string_agg(quote_ident(a.attname), ', ' order by a.attnum) into v_columns
	from pg_catalog.pg_attribute a
	where a.attrelid = ('public.' || quote_ident(p_table))::regclass
		and a.attnum > 0 and not a.attisdropped
		and (p_rows -> 0) ? a.attname::text;

	execute format(
		'insert into public.%1$I (%2$s) select %2$s from jsonb_populate_recordset(null::public.%1$I, $1) %3$s',
		p_table,
		v_columns,
		-- A criação da facção já semeia a reputação neutra.
		case when p_table = 'faction_reputations'
			then 'on conflict (faction_id, campaign_id) do update set status = excluded.status'
			else 'on conflict do nothing' end
	) using p_rows;
	get diagnostics v_count = row_count;
	return v_count;
end;
$$;

/** Registra uma imagem enviada. Se duas abas enviarem a mesma, vale a primeira. */
create function public.campaign_import_asset(p_id uuid, p_sha256 text, p_url text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
	v_url text;
begin
	if p_sha256 !~ '^[0-9a-f]{64}$' or char_length(p_url) not between 1 and 2000 then
		raise exception 'Imagem inválida.' using errcode = '22023';
	end if;
	update public.campaign_imports
	set assets = jsonb_build_object(p_sha256, p_url) || assets
	where id = p_id and status = 'running'
	returning assets ->> p_sha256 into v_url;
	if not found then
		select assets ->> p_sha256 into v_url
		from public.campaign_imports where id = p_id and status = 'done';
	end if;
	if v_url is null then
		raise exception 'Esta importação já terminou ou foi desfeita.' using errcode = 'PT409';
	end if;
	return v_url;
end;
$$;

/** Confere as contagens no banco antes de dar a campanha como pronta. */
create function public.campaign_import_finish(p_id uuid)
returns public.campaign_imports
language plpgsql
security invoker
set search_path = ''
as $$
declare
	v_import public.campaign_imports;
	v_table text;
	v_expected bigint;
	v_found bigint;
begin
	select * into v_import from public.campaign_imports where id = p_id for update;
	if not found then
		raise exception 'Importação não encontrada.' using errcode = 'PT404';
	end if;
	if v_import.status = 'done' then
		return v_import;
	elsif v_import.status <> 'running' then
		raise exception 'Esta importação foi desfeita.' using errcode = 'PT409';
	end if;

	for v_table, v_expected in
		select key, value::bigint from jsonb_each_text(v_import.expected)
	loop
		execute format(
			'select count(*) from public.%I t where %s',
			v_table,
			case
				when v_table in ('npcs', 'items', 'locations', 'lores', 'factions', 'world_news')
					then 't.world_id = $2 and t.id = any ($3)'
				when v_table in (
					'vtt_tokens', 'vtt_token_sheets', 'vtt_walls', 'vtt_light_zones', 'vtt_fog_states',
					'vtt_scene_discoveries', 'vtt_scene_passages'
				) then 't.scene_id in (select s.id from public.vtt_scenes s where s.campaign_id = $1)'
				else 't.campaign_id = $1'
			end
		) into v_found using v_import.campaign_id, v_import.world_id, v_import.world_rows;
		if v_found < v_expected then
			raise exception 'A conferência encontrou % de % registros em %.', v_found, v_expected, v_table
				using errcode = 'P0001';
		end if;
	end loop;

	update public.campaigns set name = v_import.title where id = v_import.campaign_id;
	update public.campaign_imports
	set status = 'done', finished_at = now()
	where id = p_id
	returning * into v_import;
	return v_import;
end;
$$;

/**
 * Apaga só o que esta importação criou. `assets` volta com as imagens que
 * nada mais usa, para o cliente liberar o espaço.
 */
create function public.campaign_import_undo(p_id uuid)
returns public.campaign_imports
language plpgsql
security invoker
set search_path = ''
as $$
declare
	v_import public.campaign_imports;
	v_table text;
	v_assets jsonb;
begin
	select * into v_import from public.campaign_imports where id = p_id for update;
	if not found then
		raise exception 'Importação não encontrada.' using errcode = 'PT404';
	end if;
	if v_import.status = 'undone' then
		return v_import;
	end if;
	if exists (
		select 1 from public.memberships m
		where m.campaign_id = v_import.campaign_id and m.user_id <> auth.uid()
	) then
		raise exception 'Outras pessoas já entraram nesta campanha. Exclua pela lista de campanhas.'
			using errcode = 'PT409';
	end if;

	-- As cenas saem antes: apagar a ficha de um token ainda de pé o atualiza, e a
	-- guarda de tokens recusa quando a campanha já se foi.
	delete from public.vtt_scenes where campaign_id = v_import.campaign_id;
	foreach v_table in array array['npcs', 'items', 'locations', 'lores', 'factions', 'world_news'] loop
		execute format('delete from public.%I where world_id = $1 and id = any ($2)', v_table)
			using v_import.world_id, v_import.world_rows;
	end loop;
	delete from public.campaigns where id = v_import.campaign_id;
	if exists (select 1 from public.campaigns where id = v_import.campaign_id) then
		raise exception 'Só o mestre da campanha pode desfazer a importação.' using errcode = '42501';
	end if;

	-- O mundo criado aqui só sai se ninguém guardou mais nada nele.
	if v_import.world_created then
		delete from public.worlds w
		where w.id = v_import.world_id
			and not w.is_default
			and not exists (select 1 from public.campaigns t where t.world_id = w.id)
			and not exists (select 1 from public.npcs t where t.world_id = w.id)
			and not exists (select 1 from public.items t where t.world_id = w.id)
			and not exists (select 1 from public.locations t where t.world_id = w.id)
			and not exists (select 1 from public.lores t where t.world_id = w.id)
			and not exists (select 1 from public.factions t where t.world_id = w.id)
			and not exists (select 1 from public.world_news t where t.world_id = w.id);
	end if;

	-- Uma imagem copiada para outro lugar continua no ar. Vale a linha inteira:
	-- além dos campos de imagem, um endereço pode estar colado em qualquer texto.
	with used as materialized (
		select distinct m[1] as file
		from (
			select t::text as content from public.image_assets t
			union all select t::text from public.characters t
			union all select t::text from public.npcs t
			union all select t::text from public.items t
			union all select t::text from public.locations t
			union all select t::text from public.lores t
			union all select t::text from public.sessions t
			union all select t::text from public.factions t
			union all select t::text from public.world_news t
			union all select t::text from public.news_comments t
			union all select t::text from public.custom_templates t
			union all select t::text from public.vtt_notes t
			union all select t::text from public.vtt_scenes t
			union all select t::text from public.vtt_scene_discoveries t
			union all select t::text from public.vtt_tokens t
			union all select t::text from public.vtt_token_sheets t
			union all select t::text from public.campaign_library_form_values t
			union all select t::text from public.campaigns t
			union all select t.message from public.vtt_rolls t where t.message like '%http%'
			union all select t.extras::text from public.campaign_imports t where t.id <> p_id
		) kept,
		regexp_matches(kept.content, '([0-9]{10,16}-[0-9a-f-]{36}\.[a-z]{3,4})', 'g') m
	)
	select coalesce(jsonb_object_agg(a.key, a.value), '{}'::jsonb) into v_assets
	from jsonb_each_text(v_import.assets) a
	where not exists (
		select 1 from used where used.file = substring(a.value from '[^/]+$')
	);

	update public.campaign_imports
	set status = 'undone', finished_at = now(), assets = v_assets, extras = '{}'::jsonb
	where id = p_id
	returning * into v_import;
	return v_import;
end;
$$;

revoke all on function public.campaign_import_start(uuid, text, text, text, text, uuid, uuid, text, uuid[], jsonb, jsonb) from public, anon;
revoke all on function public.campaign_import_write(uuid, text, jsonb) from public, anon;
revoke all on function public.campaign_import_asset(uuid, text, text) from public, anon;
revoke all on function public.campaign_import_finish(uuid) from public, anon;
revoke all on function public.campaign_import_undo(uuid) from public, anon;
grant execute on function public.campaign_import_start(uuid, text, text, text, text, uuid, uuid, text, uuid[], jsonb, jsonb) to authenticated;
grant execute on function public.campaign_import_write(uuid, text, jsonb) to authenticated;
grant execute on function public.campaign_import_asset(uuid, text, text) to authenticated;
grant execute on function public.campaign_import_finish(uuid) to authenticated;
grant execute on function public.campaign_import_undo(uuid) to authenticated;
