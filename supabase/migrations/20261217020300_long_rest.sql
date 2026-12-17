-- Descanso longo completo e com volta.
--
-- change_spell_slots('long_rest') devolve espaços, dados de vida e salvaguardas,
-- mas deixa o PV como estava. Em D&D 5e (2014 e 2024) o descanso longo recupera
-- todo o PV e encerra a vida temporária. Nos outros sistemas a conta é outra, e
-- o PV continua com a mesa. O desfazer só vale se nada mudou depois.
--
-- Aditiva: change_spell_slots não muda, e o site antigo segue como está.
begin;

create table if not exists public.long_rests (
    event_id uuid primary key references public.spell_slot_events(id) on delete cascade,
    before jsonb not null,
    after jsonb not null,
    undone_at timestamptz
);
alter table public.long_rests enable row level security;
revoke all on public.long_rests from public, anon, authenticated;

-- O que um descanso longo alcança na ficha. Campo ausente continua ausente.
create or replace function public._rest_state(p_data jsonb)
returns jsonb
language sql immutable set search_path = ''
as $$
    select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(p_data)
    where key in ('spellSlotsState', 'hitDiceUsed', 'deathSaves', 'health', 'tempHealth');
$$;
revoke all on function public._rest_state(jsonb) from public, anon, authenticated;

create or replace function public.take_long_rest(
    p_event_id uuid,
    p_character_id uuid default null,
    p_token_id uuid default null,
    p_initial_slots jsonb default null,
    p_hit_dice_recovered integer default 0
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
    v_before jsonb;
    v_after jsonb;
    v_system text;
    v_max numeric;
    v_result jsonb;
    v_token public.vtt_tokens;
begin
    if p_token_id is not null then
        select * into v_token from public.vtt_tokens where id = p_token_id for update;
        select data, data ->> 'system' into v_before, v_system
        from public.vtt_token_sheets where token_id = p_token_id for update;
    else
        -- A tela decide pelo sistema gravado na ficha; a coluna é cópia.
        select data, coalesce(data ->> 'system', system) into v_before, v_system
        from public.characters where id = p_character_id for update;
    end if;

    -- Confere login, pedido, ficha e permissão. Nada acima saiu daqui ainda.
    v_result := public.change_spell_slots(
        p_event_id, 'long_rest', p_character_id, p_token_id, null, null,
        p_initial_slots, p_hit_dice_recovered);

    if not (v_result ->> 'replayed')::boolean then
        v_before := public._rest_state(v_before);
        if p_token_id is not null then
            v_before := v_before || jsonb_build_object('hp', v_token.hp_current, 'temp', v_token.temp_hp);
            if v_system in ('dnd5e', 'dnd2024') and v_token.hp_max > 0 then
                update public.vtt_tokens
                set hp_current = greatest(coalesce(hp_current, 0), hp_max), temp_hp = 0
                where id = p_token_id returning * into v_token;
            end if;
            select public._rest_state(data) || jsonb_build_object('hp', v_token.hp_current, 'temp', v_token.temp_hp)
            into v_after from public.vtt_token_sheets where token_id = p_token_id;
        else
            select public._json_number(data -> 'healthMax') into v_max
            from public.characters where id = p_character_id;
            if v_system in ('dnd5e', 'dnd2024') and v_max > 0 then
                update public.characters set data = data || jsonb_build_object(
                    'health', greatest(v_max, coalesce(public._json_number(data -> 'health'), 0)),
                    'tempHealth', 0)
                where id = p_character_id;
            end if;
            select public._rest_state(data) into v_after from public.characters where id = p_character_id;
        end if;
        insert into public.long_rests (event_id, before, after) values (p_event_id, v_before, v_after);
    end if;

    if p_character_id is not null then
        select v_result || public._rest_state(data) into v_result
        from public.characters where id = p_character_id;
    end if;
    return v_result;
end;
$$;
revoke all on function public.take_long_rest(uuid, uuid, uuid, jsonb, integer) from public, anon;
grant execute on function public.take_long_rest(uuid, uuid, uuid, jsonb, integer) to authenticated;

create or replace function public.undo_long_rest(p_event_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
    v_event public.spell_slot_events;
    v_rest public.long_rests;
    v_now jsonb;
    v_keys constant text[] := array['spellSlotsState', 'hitDiceUsed', 'deathSaves', 'health', 'tempHealth'];
begin
    select * into v_event from public.spell_slot_events where id = p_event_id;
    if not found or auth.uid() is null or v_event.actor is distinct from auth.uid() then
        raise exception 'Descanso não encontrado.' using errcode = 'P0002';
    end if;

    if v_event.token_id is not null then
        perform 1 from public.vtt_tokens where id = v_event.token_id for update;
        select public._rest_state(s.data) || jsonb_build_object('hp', t.hp_current, 'temp', t.temp_hp) into v_now
        from public.vtt_token_sheets s join public.vtt_tokens t on t.id = s.token_id
        join public.vtt_scenes sc on sc.id = t.scene_id
        where s.token_id = v_event.token_id
            and public.user_campaign_role(sc.campaign_id) in ('owner', 'editor')
        for update of s;
    else
        select public._rest_state(c.data) into v_now from public.characters c
        where c.id = v_event.character_id
            and (public.user_campaign_role(c.campaign_id) in ('owner', 'editor')
                or (public.user_campaign_role(c.campaign_id) is not null and c.created_by = auth.uid()))
        for update;
    end if;
    if v_now is null then
        raise exception 'Você não pode mudar os recursos desta ficha.' using errcode = '42501';
    end if;

    select * into v_rest from public.long_rests where event_id = p_event_id for update;
    if not found then
        raise exception 'Descanso não encontrado.' using errcode = 'P0002';
    end if;
    -- Repetir o desfazer, depois de uma resposta perdida, não muda mais nada.
    if v_rest.undone_at is null then
        if v_now <> v_rest.after then
            raise exception 'A ficha mudou depois do descanso. Nada foi desfeito.' using errcode = '23514';
        end if;
        if v_event.token_id is not null then
            update public.vtt_tokens set hp_current = (v_rest.before ->> 'hp')::integer,
                temp_hp = (v_rest.before ->> 'temp')::integer
            where id = v_event.token_id;
            update public.vtt_token_sheets
            set data = (data - v_keys) || (v_rest.before - 'hp' - 'temp'), updated_at = now()
            where token_id = v_event.token_id;
        else
            update public.characters set data = (data - v_keys) || v_rest.before
            where id = v_event.character_id;
        end if;
        update public.long_rests set undone_at = now() where event_id = p_event_id;
    end if;

    if v_event.character_id is not null then
        select public._rest_state(data) into v_now from public.characters where id = v_event.character_id;
    end if;
    return v_now;
end;
$$;
revoke all on function public.undo_long_rest(uuid) from public, anon;
grant execute on function public.undo_long_rest(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
