-- Banco local, com ambas as migrações do piloto. Não usa dados da campanha real.
begin;
do $$
declare
    titular uuid := gen_random_uuid();
    co uuid := gen_random_uuid();
    outro uuid := gen_random_uuid();
    jogador uuid := gen_random_uuid();
    mundo uuid := gen_random_uuid();
    piloto uuid := gen_random_uuid();
    fora uuid := gen_random_uuid();
    cena uuid := gen_random_uuid();
    reserva uuid := gen_random_uuid();
    visivel uuid := gen_random_uuid();
    segredo uuid := gen_random_uuid();
begin
    insert into auth.users(id,email) select u,u::text||'@example.invalid' from unnest(array[titular,co,outro,jogador]) u;
    insert into public.worlds(id,owner_user_id,name) values(mundo,titular,'Teste de delegação');
    insert into public.campaigns(id,owner_id,world_id,name,member_limit) values
        (piloto,titular,mundo,'Com piloto',10),(fora,titular,mundo,'Sem piloto',10);
    insert into public.memberships(campaign_id,user_id,role) values
        (piloto,titular,'owner'),(piloto,co,'editor'),(piloto,outro,'editor'),(piloto,jogador,'viewer'),
        (fora,titular,'owner'),(fora,co,'editor') on conflict(campaign_id,user_id) do nothing;
    insert into public.vtt_second_gms(campaign_id) values(piloto);
    insert into public.vtt_scenes(id,campaign_id,name,is_active,width,height) values
        (cena,piloto,'Salão',true,720,720),(reserva,piloto,'Sala fechada',false,720,720);
    insert into public.vtt_tokens(id,scene_id,name,layer,is_hidden,x,y) values
        (visivel,cena,'Visível','token',false,72,72),(segredo,cena,'Segredo','gm',true,144,144);

    perform set_config('request.jwt.claim.sub',co::text,true);
    set local role authenticated;
    if public.is_vtt_gm(piloto) or exists(select 1 from public.vtt_tokens where id=segredo)
        or exists(select 1 from public.vtt_scenes where id=reserva) then raise exception 'Delegação implícita'; end if;
    update public.vtt_tokens set x=74 where id=visivel;
    if not found then raise exception 'Editor perdeu controle dos tokens visíveis'; end if;
    begin
        update public.vtt_second_gms set user_id=co where campaign_id=piloto;
        raise exception 'Escrita direta permitida';
    exception when insufficient_privilege then null;
    end;
    begin
        perform public.set_vtt_second_gm(piloto,co);
        raise exception 'Co-mestre concedeu acesso a si próprio';
    exception when insufficient_privilege then null;
    end;
    perform set_config('request.jwt.claim.sub',titular::text,true);
    begin
        perform public.set_vtt_second_gm(fora,co);
        raise exception 'Mesa fora do piloto';
    exception when insufficient_privilege then null;
    end;
    begin
        perform public.set_vtt_second_gm(piloto,jogador);
        raise exception 'Jogador ganhou acesso';
    exception when invalid_parameter_value then null;
    end;
    perform public.set_vtt_second_gm(piloto,co);
    if not public.is_vtt_gm(piloto) then raise exception 'Titular perdeu o acesso'; end if;
    perform set_config('request.jwt.claim.sub',co::text,true);
    if not public.is_vtt_gm(piloto) or public.is_vtt_gm(fora)
        or public.user_campaign_role(piloto) <> 'editor'
        or not exists(select 1 from public.vtt_tokens where id=segredo)
        or not exists(select 1 from public.vtt_scenes where id=reserva) then raise exception 'Delegação indevida'; end if;
    update public.vtt_scenes set name='Preparando' where id=reserva;
    if not found then raise exception 'Segundo mestre não pôde conduzir cena'; end if;
    begin
        perform public.set_vtt_second_gm(piloto,outro);
        raise exception 'Delegação em cadeia';
    exception when insufficient_privilege then null;
    end;
    perform set_config('request.jwt.claim.sub',titular::text,true);
    perform public.set_vtt_second_gm(piloto,outro);
    perform set_config('request.jwt.claim.sub',co::text,true);
    if public.is_vtt_gm(piloto) or exists(select 1 from public.vtt_tokens where id=segredo)
        then raise exception 'Dois delegados simultâneos'; end if;
    perform set_config('request.jwt.claim.sub',titular::text,true);
    perform public.set_vtt_second_gm(piloto,null);
    perform set_config('request.jwt.claim.sub',outro::text,true);
    if public.is_vtt_gm(piloto) then raise exception 'Revogação ineficaz'; end if;
    perform set_config('request.jwt.claim.sub',titular::text,true);
    perform public.set_vtt_second_gm(piloto,co);
    update public.memberships set role='viewer' where campaign_id=piloto and user_id=co;
    update public.memberships set role='editor' where campaign_id=piloto and user_id=co;
    if exists(select 1 from public.vtt_second_gms where campaign_id=piloto and user_id is not null)
        then raise exception 'Rebaixamento manteve a delegação'; end if;
    perform public.set_vtt_second_gm(piloto,co);
    delete from public.memberships where campaign_id=piloto and user_id=co;
    if exists(select 1 from public.vtt_second_gms where campaign_id=piloto and user_id is not null)
        then raise exception 'Remoção manteve a delegação'; end if;
    insert into public.memberships(campaign_id,user_id,role) values (piloto,co,'editor');
    perform public.set_vtt_second_gm(piloto,co);
    perform public.transfer_campaign_ownership(piloto,outro);
    reset role;
    if exists(select 1 from public.vtt_second_gms where campaign_id=piloto and user_id is not null)
        then raise exception 'Transferência manteve a delegação'; end if;
end;
$$;
rollback;
