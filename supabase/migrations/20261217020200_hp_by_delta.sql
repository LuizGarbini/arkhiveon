-- Dano e cura por diferença. Antes a tela mandava o PV final: duas pessoas
-- tirando 5 juntas descontavam 5, e uma tela parada no tempo gravava por cima
-- do valor certo. Aqui a tela manda -5 e a conta é feita com a linha travada.
--
-- Aditiva: set_character_hp continua para "definir PV" e para o site antigo. O
-- site novo usa o caminho antigo enquanto esta função não existir.
begin;

create table if not exists public.hp_changes (
    id uuid primary key,
    actor uuid references auth.users(id) on delete set null,
    character_id uuid references public.characters(id) on delete cascade,
    token_id uuid references public.vtt_tokens(id) on delete cascade,
    delta integer not null,
    -- PV e vida temporária antes e depois: o desfazer só vale sobre o "depois".
    before jsonb not null,
    after jsonb not null,
    created_at timestamptz not null default now(),
    undone_at timestamptz
);
create index if not exists hp_changes_character on public.hp_changes(character_id);
create index if not exists hp_changes_token on public.hp_changes(token_id);
-- Só as funções abaixo leem e escrevem: garante que repetir um pedido não fere duas vezes.
alter table public.hp_changes enable row level security;
revoke all on public.hp_changes from public, anon, authenticated;

create or replace function public._json_number(p_value jsonb)
returns numeric
language sql immutable set search_path = ''
as $$ select case when jsonb_typeof(p_value) = 'number' then (p_value #>> '{}')::numeric end $$;
revoke all on function public._json_number(jsonb) from public, anon, authenticated;

-- p_character_id: o PV é o da ficha; p_token_id, se vier, é a peça dela na mesa.
-- Só p_token_id: o PV mora na própria peça.
create or replace function public.change_hp(
    p_event_id uuid,
    p_delta integer,
    p_character_id uuid default null,
    p_token_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
    v_uid uuid := auth.uid();
    v_character public.characters;
    v_token public.vtt_tokens;
    v_campaign uuid;
    v_active boolean;
    v_allowed boolean;
    v_event public.hp_changes;
    v_current numeric;
    v_max numeric;
    v_temp numeric;
    v_absorbed numeric := 0;
    v_before jsonb;
    v_after jsonb;
begin
    if v_uid is null then
        raise exception 'Entre na sua conta para alterar os PV.' using errcode = '28000';
    end if;
    if p_event_id is null or p_delta is null or p_delta = 0 or abs(p_delta) > 9999
        or (p_character_id is null and p_token_id is null) then
        raise exception 'Ajuste de PV inválido.' using errcode = '22023';
    end if;

    -- Peça antes da ficha, a mesma ordem do dano revisado.
    if p_token_id is not null then
        select * into v_token from public.vtt_tokens where id = p_token_id for update;
        if found then
            select s.campaign_id, s.is_active into v_campaign, v_active
            from public.vtt_scenes s where s.id = v_token.scene_id;
        end if;
    end if;

    if p_character_id is not null then
        select * into v_character from public.characters where id = p_character_id for update;
        if not found then
            raise exception 'Ficha não encontrada.' using errcode = 'P0002';
        end if;
        v_allowed := coalesce(public.user_campaign_role(v_character.campaign_id) in ('owner', 'editor'), false);
        if not v_allowed and v_character.user_id is distinct from v_uid
            and v_character.created_by is distinct from v_uid then
            raise exception 'Você não pode alterar os PV desta ficha.' using errcode = '42501';
        end if;
        -- A peça só entra na conta se for mesmo desta ficha.
        if v_token.character_id is distinct from p_character_id or v_token.has_independent_sheet then
            v_token := null;
        end if;
        v_current := coalesce(public._json_number(v_character.data -> 'health'), 0);
        v_max := public._json_number(v_character.data -> 'healthMax');
        v_temp := coalesce(public._json_number(v_character.data -> 'tempHealth'), v_token.temp_hp, 0);
    else
        if v_token.id is null then
            raise exception 'Peça não encontrada.' using errcode = 'P0002';
        end if;
        v_allowed := coalesce(public.user_campaign_role(v_campaign) in ('owner', 'editor'), false);
        if v_allowed then
            v_allowed := not ((v_token.is_hidden or v_token.layer = 'gm') and public.vtt_limited_editor(v_campaign));
        elsif public.user_campaign_role(v_campaign) is null or not v_active
            or v_token.is_locked or v_token.is_hidden or v_token.layer = 'gm' then
            v_allowed := false;
        else
            -- O mesmo alcance da política de UPDATE de vtt_tokens.
            v_allowed := v_token.controlled_by @> jsonb_build_array(v_uid::text) or exists (
                select 1 from public.characters c
                where c.id = v_token.character_id and (c.user_id = v_uid or c.created_by = v_uid)
            );
        end if;
        if not v_allowed then
            raise exception 'Você não pode alterar os PV desta peça.' using errcode = '42501';
        end if;
        v_current := v_token.hp_current;
        v_max := v_token.hp_max;
        if v_current is null and v_token.character_id is not null then
            select coalesce(v_token.hp_current, public._json_number(c.data -> 'health')),
                coalesce(v_token.hp_max, public._json_number(c.data -> 'healthMax'))
            into v_current, v_max from public.characters c where c.id = v_token.character_id;
        end if;
        v_current := coalesce(v_current, 0);
        v_temp := coalesce(v_token.temp_hp, 0);
    end if;

    select * into v_event from public.hp_changes where id = p_event_id;
    if found then
        if v_event.actor is distinct from v_uid or v_event.delta <> p_delta
            or v_event.character_id is distinct from p_character_id
            or (p_character_id is null and v_event.token_id is distinct from p_token_id) then
            raise exception 'Este pedido já foi usado em outro ajuste.' using errcode = '22023';
        end if;
        v_before := v_event.before;
    else
        v_temp := greatest(0, v_temp);
        v_before := jsonb_build_object('current', v_current, 'temp', v_temp);
        if p_delta < 0 then
            v_absorbed := least(v_temp, -p_delta);
            v_temp := v_temp - v_absorbed;
            v_current := greatest(0, v_current + p_delta + v_absorbed);
        else
            v_current := v_current + p_delta;
            if v_max > 0 then v_current := least(v_current, v_max); end if;
        end if;

        v_after := jsonb_build_object('current', v_current, 'temp', v_temp);
        insert into public.hp_changes (id, actor, character_id, token_id, delta, before, after)
        values (p_event_id, v_uid, p_character_id, v_token.id, p_delta, v_before, v_after);
        if p_character_id is not null then
            update public.characters
            set data = data || jsonb_build_object('health', v_current)
                || case when v_absorbed > 0 then jsonb_build_object('tempHealth', v_temp) else '{}'::jsonb end
            where id = p_character_id;
            if v_absorbed > 0 and v_token.id is not null then
                update public.vtt_tokens set temp_hp = v_temp::integer where id = v_token.id;
            end if;
        else
            update public.vtt_tokens set hp_current = v_current::integer, temp_hp = v_temp::integer
            where id = p_token_id;
        end if;
    end if;

    return jsonb_build_object('current', v_current, 'max', v_max, 'temp', v_temp, 'before', v_before);
end;
$$;
revoke all on function public.change_hp(uuid, integer, uuid, uuid) from public, anon;
grant execute on function public.change_hp(uuid, integer, uuid, uuid) to authenticated;

-- Volta ao valor de antes, com a mesma trava, só se ninguém mexeu depois.
create or replace function public.undo_hp_change(p_event_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
    v_event public.hp_changes;
    v_campaign uuid;
    v_token_temp integer;
    v_now jsonb;
begin
    select * into v_event from public.hp_changes where id = p_event_id;
    if not found or auth.uid() is null or v_event.actor is distinct from auth.uid() then
        raise exception 'Ajuste não encontrado.' using errcode = 'P0002';
    end if;
    if v_event.token_id is not null then
        select s.campaign_id, t.temp_hp, jsonb_build_object('current', t.hp_current, 'temp', coalesce(t.temp_hp, 0))
        into v_campaign, v_token_temp, v_now
        from public.vtt_tokens t join public.vtt_scenes s on s.id = t.scene_id
        where t.id = v_event.token_id for update of t;
    end if;
    if v_event.character_id is not null then
        select c.campaign_id, jsonb_build_object(
            'current', coalesce(public._json_number(c.data -> 'health'), 0),
            'temp', greatest(0, coalesce(public._json_number(c.data -> 'tempHealth'), v_token_temp, 0)))
        into v_campaign, v_now from public.characters c where c.id = v_event.character_id for update;
    end if;
    if public.user_campaign_role(v_campaign) is null then
        raise exception 'Você não pode alterar estes PV.' using errcode = '42501';
    end if;

    -- Lido já com a trava: repetir o desfazer não muda mais nada.
    select * into v_event from public.hp_changes where id = p_event_id for update;
    if v_event.undone_at is not null then
        return v_now;
    end if;
    if v_now <> v_event.after then
        raise exception 'O PV mudou depois; nada foi desfeito.' using errcode = '23514';
    end if;
    if v_event.character_id is not null then
        update public.characters
        set data = data || jsonb_build_object('health', v_event.before -> 'current')
            || case when v_event.before -> 'temp' <> v_event.after -> 'temp'
                then jsonb_build_object('tempHealth', v_event.before -> 'temp') else '{}'::jsonb end
        where id = v_event.character_id;
        if v_event.before -> 'temp' <> v_event.after -> 'temp' and v_event.token_id is not null then
            update public.vtt_tokens set temp_hp = (v_event.before ->> 'temp')::integer where id = v_event.token_id;
        end if;
    else
        update public.vtt_tokens
        set hp_current = (v_event.before ->> 'current')::integer, temp_hp = (v_event.before ->> 'temp')::integer
        where id = v_event.token_id;
    end if;
    update public.hp_changes set undone_at = now() where id = p_event_id;
    return v_event.before;
end;
$$;
revoke all on function public.undo_hp_change(uuid) from public, anon;
grant execute on function public.undo_hp_change(uuid) to authenticated;

-- Recuperar qualquer PV encerra as salvaguardas contra a morte. No gatilho vale
-- para a ficha, o menu da peça, o dano revisado e a edição direta.
create or replace function public.clear_death_saves_on_recovery()
returns trigger
language plpgsql set search_path = ''
as $$
begin
    if jsonb_typeof(new.data -> 'deathSaves') = 'object'
        and public._json_number(old.data -> 'health') <= 0
        and public._json_number(new.data -> 'health') > 0 then
        new.data := jsonb_set(new.data, '{deathSaves}', '{"successes":0,"failures":0}');
    end if;
    return new;
end;
$$;
-- Roda como quem grava a ficha, então precisa alcançar a leitura do número.
grant execute on function public._json_number(jsonb) to authenticated, service_role;
revoke all on function public.clear_death_saves_on_recovery() from public, anon, authenticated;
drop trigger if exists characters_clear_death_saves on public.characters;
create trigger characters_clear_death_saves
    before update of data on public.characters
    for each row execute function public.clear_death_saves_on_recovery();

-- A cópia independente guarda o PV na peça e as salvaguardas na ficha dela.
create or replace function public.clear_clone_death_saves_on_recovery()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    update public.vtt_token_sheets
    set data = jsonb_set(data, '{deathSaves}', '{"successes":0,"failures":0}'), updated_at = now()
    where token_id = new.id and jsonb_typeof(data -> 'deathSaves') = 'object'
        and data -> 'deathSaves' <> '{"successes":0,"failures":0}'::jsonb;
    return null;
end;
$$;
revoke all on function public.clear_clone_death_saves_on_recovery() from public, anon, authenticated;
drop trigger if exists vtt_tokens_clear_death_saves on public.vtt_tokens;
create trigger vtt_tokens_clear_death_saves
    after update of hp_current on public.vtt_tokens
    for each row when (new.has_independent_sheet and old.hp_current <= 0 and new.hp_current > 0)
    execute function public.clear_clone_death_saves_on_recovery();

notify pgrst, 'reload schema';
commit;
