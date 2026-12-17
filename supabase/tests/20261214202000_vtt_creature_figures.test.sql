-- Execute numa base local com as migrações da mesa aplicadas.
begin;

do $$
declare
    owner_id_test uuid := gen_random_uuid();
    viewer_id_test uuid := gen_random_uuid();
    world_id_test uuid := gen_random_uuid();
    campaign_id_test uuid := gen_random_uuid();
    scene_id_test uuid := gen_random_uuid();
    token_id_test uuid := gen_random_uuid();
    copy_id_test uuid := gen_random_uuid();
    style text;
    constraint_name_test text;
    payload jsonb;
begin
    insert into auth.users (id, email) values (owner_id_test, owner_id_test::text || '@example.invalid');
    insert into auth.users (id, email) values (viewer_id_test, viewer_id_test::text || '@example.invalid');
    insert into public.worlds (id, owner_user_id, name) values (world_id_test, owner_id_test, 'Teste local');
    insert into public.campaigns (id, owner_id, world_id, name, member_limit)
    values (campaign_id_test, owner_id_test, world_id_test, 'Criaturas', 10);
    insert into public.memberships (campaign_id, user_id, role) values (campaign_id_test, owner_id_test, 'owner'), (campaign_id_test, viewer_id_test, 'viewer')
    on conflict (campaign_id, user_id) do update set role = excluded.role;
    perform set_config('request.jwt.claim.sub', owner_id_test::text, true);
    set local role authenticated;
    insert into public.vtt_scenes (id, campaign_id, name, is_active, width, height)
    values (scene_id_test, campaign_id_test, 'Salão', true, 1056, 720);
    insert into public.vtt_tokens(id, scene_id, name, layer, hp_current, hp_max, x, y)
    values (token_id_test, scene_id_test, 'Visitante', 'token', 18, 24, 240, 408);
    foreach style in array array['traveler','scout','mystic','guard','wolf','spider',null,'drake'] loop
        update public.vtt_tokens set miniature_style = style where id = token_id_test;
        if not exists (select 1 from public.vtt_tokens
            where id = token_id_test and miniature_style is not distinct from style and hp_current = 18) then
            raise exception 'Estilo % não persistiu ou a ficha foi afetada.', style;
        end if;
    end loop;
    select to_jsonb(t) into payload from public.vtt_tokens t where id = token_id_test;
    perform public.create_vtt_token_clone(payload, '{"health":18}', copy_id_test);
    update public.vtt_tokens set miniature_style = 'wolf' where id = token_id_test;
    if not exists (select 1 from public.vtt_tokens where id = copy_id_test and miniature_style = 'drake') then
        raise exception 'A cópia perdeu a aparência da criatura.';
    end if;
    begin
        update public.vtt_tokens set miniature_style = 'inexistente' where id = token_id_test;
        raise exception 'O banco aceitou uma miniatura desconhecida.';
    exception when check_violation then
        get stacked diagnostics constraint_name_test = constraint_name;
        if constraint_name_test <> 'vtt_tokens_miniature_style_check' then raise; end if;
    end;
    update public.vtt_tokens set controlled_by = jsonb_build_array(viewer_id_test::text) where id = token_id_test;
    perform set_config('request.jwt.claim.sub', viewer_id_test::text, true);
    update public.vtt_tokens set miniature_style = 'spider' where id = token_id_test;
    if not exists (select 1 from public.vtt_tokens where id = token_id_test and miniature_style = 'spider') then
        raise exception 'O jogador não conseguiu trocar a aparência da própria miniatura.';
    end if;
    update public.vtt_tokens set miniature_style = null where id = token_id_test;
    if not found then raise exception 'O jogador não conseguiu restaurar o retrato.'; end if;
    begin
        update public.vtt_tokens set miniature_style = 'wolf', name = 'Troca indevida' where id = token_id_test;
        raise exception 'O jogador alterou o nome junto da aparência.';
    exception when insufficient_privilege then null;
    end;
    update public.vtt_tokens set miniature_style = 'spider' where id = copy_id_test;
    if found then raise exception 'O jogador alterou um token alheio.'; end if;
    perform set_config('request.jwt.claim.sub', owner_id_test::text, true);
    update public.vtt_tokens set is_locked = true where id = token_id_test;
    perform set_config('request.jwt.claim.sub', viewer_id_test::text, true);
    update public.vtt_tokens set miniature_style = 'drake' where id = token_id_test;
    if found then raise exception 'O jogador alterou um token bloqueado.'; end if;
end;
$$;

rollback;
