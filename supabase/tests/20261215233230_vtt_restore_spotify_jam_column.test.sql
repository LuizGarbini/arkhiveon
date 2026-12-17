-- Executar em Postgres local. Nenhum convite é enviado ao Spotify.
begin;
do $$
declare
    gm uuid := gen_random_uuid();
    player uuid := gen_random_uuid();
    world uuid := gen_random_uuid();
    campaign uuid := gen_random_uuid();
    link text := 'https://spotify.link/jam/mesa-teste';
begin
    insert into auth.users(id,email)
        select u, u::text || '@example.invalid' from unnest(array[gm,player]) u;
    insert into public.worlds(id,owner_user_id,name) values(world,gm,'Mundo');
    insert into public.campaigns(id,owner_id,world_id,name,member_limit)
        values(campaign,gm,world,'Ensaio',10);
    insert into public.memberships(campaign_id,user_id,role)
        values(campaign,gm,'owner'),(campaign,player,'viewer')
        on conflict(campaign_id,user_id) do nothing;

    perform set_config('request.jwt.claim.sub',gm::text,true);
    set local role authenticated;
    if has_column_privilege(current_user,'public.campaigns','owner_id','update') then
        raise exception 'O convite não deve conceder edição do titular';
    end if;
    update public.campaigns set spotify_jam_link=link where id=campaign;
    if not found then raise exception 'O titular não conseguiu salvar o convite'; end if;

    perform set_config('request.jwt.claim.sub',player::text,true);
    if (select spotify_jam_link from public.campaigns where id=campaign) is distinct from link then
        raise exception 'O jogador não recebeu o convite';
    end if;
    update public.campaigns set spotify_jam_link=null where id=campaign;
    if found then raise exception 'O jogador alterou o convite da campanha'; end if;

    perform set_config('request.jwt.claim.sub',gm::text,true);
    update public.campaigns set spotify_jam_link=null where id=campaign and spotify_jam_link=link;
    if not found then raise exception 'O titular não conseguiu remover o convite'; end if;
end $$;
rollback;
