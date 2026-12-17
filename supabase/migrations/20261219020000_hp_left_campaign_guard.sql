-- A 20261218040000 (falha contra a morte) recriou change_hp a partir da versão
-- anterior à 20261218030200 e perdeu a trava de quem saiu da campanha. Esta
-- versão junta as duas: a falha contra a morte e a ficha fechada para quem saiu.
-- O teste 20261218030000_campaign_trust cobre a trava.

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
    v_system text;
    v_saves jsonb;
    v_saves_after jsonb;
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
        -- Quem saiu da campanha não mexe mais na ficha que era sua.
        if not v_allowed and (public.user_campaign_role(v_character.campaign_id) is null
            or (v_character.user_id is distinct from v_uid
                and v_character.created_by is distinct from v_uid)) then
            raise exception 'Você não pode alterar os PV desta ficha.' using errcode = '42501';
        end if;
        -- A peça só entra na conta se for mesmo desta ficha.
        if v_token.character_id is distinct from p_character_id or v_token.has_independent_sheet then
            v_token := null;
        end if;
        v_current := coalesce(public._json_number(v_character.data -> 'health'), 0);
        v_max := public._json_number(v_character.data -> 'healthMax');
        v_temp := coalesce(public._json_number(v_character.data -> 'tempHealth'), v_token.temp_hp, 0);
        v_system := v_character.system;
        v_saves := v_character.data -> 'deathSaves';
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
        -- Cópia entregue a um jogador também cai; criatura do mestre, não.
        if v_token.has_independent_sheet and v_token.controlled_by <> '[]'::jsonb then
            select s.data ->> 'system', s.data -> 'deathSaves' into v_system, v_saves
            from public.vtt_token_sheets s where s.token_id = p_token_id for update;
        end if;
    end if;
    v_saves_after := v_saves;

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
            v_saves_after := private.death_saves_after_damage(
                v_system, v_saves, v_current, v_max, -p_delta - v_absorbed, false);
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
                || case when v_saves_after is distinct from v_saves
                    then jsonb_build_object('deathSaves', v_saves_after) else '{}'::jsonb end
            where id = p_character_id
            returning data -> 'deathSaves' into v_saves_after;
            if v_absorbed > 0 and v_token.id is not null then
                update public.vtt_tokens set temp_hp = v_temp::integer where id = v_token.id;
            end if;
        else
            update public.vtt_tokens set hp_current = v_current::integer, temp_hp = v_temp::integer
            where id = p_token_id;
            if v_saves_after is distinct from v_saves then
                update public.vtt_token_sheets
                set data = data || jsonb_build_object('deathSaves', v_saves_after), updated_at = now()
                where token_id = p_token_id;
            elsif v_system is not null then
                -- A recuperação zera as marcas no gatilho da peça.
                select s.data -> 'deathSaves' into v_saves_after
                from public.vtt_token_sheets s where s.token_id = p_token_id;
            end if;
        end if;
        if v_saves_after is distinct from v_saves then
            update public.hp_changes set death_saves = jsonb_build_object(
                'before', coalesce(v_saves, '{"successes":0,"failures":0}'::jsonb), 'after', v_saves_after)
            where id = p_event_id;
        end if;
    end if;

    return jsonb_build_object('current', v_current, 'max', v_max, 'temp', v_temp, 'before', v_before)
        || case when jsonb_typeof(v_saves_after) = 'object'
            then jsonb_build_object('deathSaves', v_saves_after) else '{}'::jsonb end;
end;
$$;


revoke all on function public.change_hp(uuid, integer, uuid, uuid) from public, anon;
grant execute on function public.change_hp(uuid, integer, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
