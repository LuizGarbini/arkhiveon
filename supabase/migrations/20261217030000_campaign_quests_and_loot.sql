-- Missões e Mochila do Grupo passam a ficar no servidor.
--
-- Aditiva e repetível. O site anterior não lê estas tabelas e segue igual.
-- `data` guarda o registro inteiro, como em `sessions`.

create table if not exists public.campaign_quests (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns(id) on delete cascade,
	data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
	created_by uuid default auth.uid() references auth.users(id) on delete set null,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create table if not exists public.campaign_loot (
	id uuid primary key default gen_random_uuid(),
	campaign_id uuid not null references public.campaigns(id) on delete cascade,
	data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
	created_by uuid default auth.uid() references auth.users(id) on delete set null,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create index if not exists campaign_quests_campaign_idx on public.campaign_quests (campaign_id);
create index if not exists campaign_loot_campaign_idx on public.campaign_loot (campaign_id);

drop trigger if exists campaign_quests_set_updated_at on public.campaign_quests;
create trigger campaign_quests_set_updated_at
	before update on public.campaign_quests
	for each row execute function public.set_updated_at();
drop trigger if exists campaign_loot_set_updated_at on public.campaign_loot;
create trigger campaign_loot_set_updated_at
	before update on public.campaign_loot
	for each row execute function public.set_updated_at();

alter table public.campaign_quests enable row level security;
alter table public.campaign_loot enable row level security;
revoke all on public.campaign_quests, public.campaign_loot from public, anon, authenticated;
grant select, insert, update, delete on public.campaign_quests, public.campaign_loot to authenticated;

-- Missão marcada como segredo do mestre não chega ao jogador.
drop policy if exists "Members read campaign quests" on public.campaign_quests;
create policy "Members read campaign quests" on public.campaign_quests
	for select to authenticated using (
		public.user_campaign_role(campaign_id) in ('owner', 'editor')
		or (
			public.user_campaign_role(campaign_id) = 'viewer'
			and data ->> 'visibility' is distinct from 'master_secret'
		)
	);
drop policy if exists "Staff create campaign quests" on public.campaign_quests;
create policy "Staff create campaign quests" on public.campaign_quests
	for insert to authenticated with check (
		public.user_campaign_role(campaign_id) in ('owner', 'editor')
		and created_by = (select auth.uid())
	);
drop policy if exists "Staff update campaign quests" on public.campaign_quests;
create policy "Staff update campaign quests" on public.campaign_quests
	for update to authenticated
	using (public.user_campaign_role(campaign_id) in ('owner', 'editor'))
	with check (public.user_campaign_role(campaign_id) in ('owner', 'editor'));
drop policy if exists "Staff delete campaign quests" on public.campaign_quests;
create policy "Staff delete campaign quests" on public.campaign_quests
	for delete to authenticated
	using (public.user_campaign_role(campaign_id) in ('owner', 'editor'));

drop policy if exists "Members read campaign loot" on public.campaign_loot;
create policy "Members read campaign loot" on public.campaign_loot
	for select to authenticated
	using (public.user_campaign_role(campaign_id) in ('owner', 'editor', 'viewer'));
drop policy if exists "Staff create campaign loot" on public.campaign_loot;
create policy "Staff create campaign loot" on public.campaign_loot
	for insert to authenticated with check (
		public.user_campaign_role(campaign_id) in ('owner', 'editor')
		and created_by = (select auth.uid())
	);
drop policy if exists "Staff update campaign loot" on public.campaign_loot;
create policy "Staff update campaign loot" on public.campaign_loot
	for update to authenticated
	using (public.user_campaign_role(campaign_id) in ('owner', 'editor'))
	with check (public.user_campaign_role(campaign_id) in ('owner', 'editor'));
drop policy if exists "Staff delete campaign loot" on public.campaign_loot;
create policy "Staff delete campaign loot" on public.campaign_loot
	for delete to authenticated
	using (public.user_campaign_role(campaign_id) in ('owner', 'editor'));

do $$
declare
	v_table text;
begin
	foreach v_table in array array['campaign_quests', 'campaign_loot'] loop
		if not exists (
			select 1 from pg_catalog.pg_publication_tables
			where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
		) then
			execute format('alter publication supabase_realtime add table public.%I', v_table);
		end if;
	end loop;
end $$;

-- As campanhas importadas guardavam as duas coisas em `extras`, que só o dono
-- lia. Elas viram registros de verdade: agora as que existem, e daqui em diante
-- as novas, no mesmo passo em que a importação termina.
create schema if not exists private;

create or replace function private.adopt_import_extras(
	p_campaign_id uuid, p_owner_id uuid, p_extras jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_kind text;
begin
	if not exists (select 1 from public.campaigns where id = p_campaign_id) then
		return;
	end if;
	foreach v_kind in array array['quests', 'loot'] loop
		execute format(
			'insert into public.%I (id, campaign_id, data, created_by)
			select (r ->> ''id'')::uuid, $1, r, $2
			from jsonb_array_elements($3) r
			where jsonb_typeof(r) = ''object''
				and r ->> ''id'' ~* ''^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$''
			on conflict (id) do nothing',
			'campaign_' || v_kind
		) using p_campaign_id, p_owner_id,
			case when jsonb_typeof(p_extras -> v_kind) = 'array'
				then p_extras -> v_kind else '[]'::jsonb end;
	end loop;
end;
$$;
revoke all on function private.adopt_import_extras(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function private.adopt_finished_import()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	perform private.adopt_import_extras(new.campaign_id, new.owner_id, new.extras);
	return new;
end;
$$;
revoke all on function private.adopt_finished_import() from public, anon, authenticated;

-- Só na primeira vez: repetir a migração não pode ressuscitar o que já foi apagado.
do $$
begin
	if not exists (
		select 1 from pg_catalog.pg_trigger
		where tgname = 'campaign_imports_adopt_extras'
			and tgrelid = 'public.campaign_imports'::regclass
	) then
		perform private.adopt_import_extras(i.campaign_id, i.owner_id, i.extras)
		from public.campaign_imports i where i.status = 'done';
	end if;
end $$;

drop trigger if exists campaign_imports_adopt_extras on public.campaign_imports;
create trigger campaign_imports_adopt_extras
	after update of status on public.campaign_imports
	for each row when (new.status = 'done' and old.status = 'running')
	execute function private.adopt_finished_import();

-- Desfazer uma importação só apaga imagens que nenhum texto cita. Missões e
-- saques entram nessa busca. O resto da função continua como está no banco.
do $$
declare
	v_source text := pg_catalog.pg_get_functiondef('public.campaign_import_undo(uuid)'::regprocedure);
	v_anchor constant text := 'union all select t::text from public.campaigns t';
begin
	if position('public.campaign_quests' in v_source) > 0 then
		return;
	end if;
	if position(v_anchor in v_source) = 0 then
		raise exception 'campaign_import_undo mudou: inclua campaign_quests e campaign_loot na busca de imagens.';
	end if;
	execute replace(v_source, v_anchor, v_anchor
		|| ' union all select t::text from public.campaign_quests t'
		|| ' union all select t::text from public.campaign_loot t');
end $$;

-- O histórico da campanha já sabe mostrar missões e saques; faltava aceitá-los.
alter table public.activity_log drop constraint if exists activity_log_entity_kind_check;
alter table public.activity_log add constraint activity_log_entity_kind_check
	check (entity_kind in ('character', 'npc', 'session', 'item', 'location', 'lore', 'quest', 'partyLoot'));
