-- PostgreSQL local. Todos os dados deste ensaio são temporários.
begin;

insert into auth.users (id, email) values
    ('10000000-0000-0000-0000-000000000201', 'gm-journal@example.invalid'),
    ('10000000-0000-0000-0000-000000000202', 'reader-journal@example.invalid'),
    ('10000000-0000-0000-0000-000000000203', 'friend-journal@example.invalid'),
    ('10000000-0000-0000-0000-000000000204', 'other-journal@example.invalid');
insert into public.worlds (id, owner_user_id, name) values
    ('10000000-0000-0000-0000-000000000210', '10000000-0000-0000-0000-000000000201', 'Arquipélago');
insert into public.campaigns (id, owner_id, name, world_id, member_limit) values
    ('10000000-0000-0000-0000-000000000211', '10000000-0000-0000-0000-000000000201', 'Maré', '10000000-0000-0000-0000-000000000210', 20);
insert into public.memberships (campaign_id, user_id, role) values
    ('10000000-0000-0000-0000-000000000211', '10000000-0000-0000-0000-000000000201', 'owner'),
    ('10000000-0000-0000-0000-000000000211', '10000000-0000-0000-0000-000000000202', 'viewer'),
    ('10000000-0000-0000-0000-000000000211', '10000000-0000-0000-0000-000000000203', 'viewer')
on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.vtt_scenes (id, campaign_id, name, width, height, grid_size, is_active) values
    ('10000000-0000-0000-0000-000000000212', '10000000-0000-0000-0000-000000000211', 'Sala secreta', 1000, 1000, 70, true);
insert into public.vtt_tokens (id, scene_id, x, y, controlled_by) values
    ('10000000-0000-0000-0000-000000000221', '10000000-0000-0000-0000-000000000212', 210, 200, '["10000000-0000-0000-0000-000000000202"]');
insert into public.vtt_scene_discoveries (id, scene_id, x_ratio, y_ratio, label, skill, difficulty, title, body, entity_links) values
    ('10000000-0000-0000-0000-000000000230', '10000000-0000-0000-0000-000000000212', .2, .2, 'Cofre', 'Investigação', 13, 'Bilhete', 'Volte sem a chave.',
        '[{"id":"a","entityKind":"location","entityId":"cais","note":"segredo"}]'),
    ('10000000-0000-0000-0000-000000000231', '10000000-0000-0000-0000-000000000212', .2, .2, 'Gaveta', 'Investigação', 12, 'Outra', 'Segredo', '[]');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000202';
do $$
declare
    campaign uuid := '10000000-0000-0000-0000-000000000211';
    scene uuid := '10000000-0000-0000-0000-000000000212';
    token uuid := '10000000-0000-0000-0000-000000000221';
    letter uuid := '10000000-0000-0000-0000-000000000230';
begin
    perform public.vtt_attempt_discovery(scene, letter, token, 18);
    perform public.vtt_attempt_discovery(scene, '10000000-0000-0000-0000-000000000231', token, 16);
    if exists (select 1 from public.vtt_campaign_letters(campaign))
        or exists (select 1 from public.vtt_campaign_letter_revisions where campaign_id = campaign) then
        raise exception 'Uma descoberta privada foi anunciada.';
    end if;
    perform public.vtt_share_discovery_letter(scene, letter, 'Bilhete', 'Volte sem a chave.');
    perform public.vtt_share_discovery_letter(scene, letter, 'Bilhete', 'Volte sem a chave.');
end $$;

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000201';
update public.vtt_scene_discoveries set title = 'Rascunho', body = 'Não divulgar', entity_links = '[]'
    where id = '10000000-0000-0000-0000-000000000230';
update public.vtt_scenes set is_active = false where id = '10000000-0000-0000-0000-000000000212';

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000203';
do $$
declare
    campaign uuid := '10000000-0000-0000-0000-000000000211';
    letter record;
begin
    select * into strict letter from public.vtt_campaign_letters(campaign);
    if letter.title <> 'Bilhete' or letter.body <> 'Volte sem a chave.' or letter.shared_at is null
        or letter.entity_links <> '[{"id":"a","entityKind":"location","entityId":"cais"}]'::jsonb
        or to_jsonb(letter) - array['id','title','body','entity_links','shared_at'] <> '{}'::jsonb
        or (select revision from public.vtt_campaign_letter_revisions where campaign_id = campaign) is distinct from 1::bigint
        or exists (select 1 from public.vtt_scene_discoveries where id = letter.id) then
        raise exception 'O Diário deve preservar somente a carta publicada, uma única vez.';
    end if;
end $$;

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000204';
do $$
begin
    if exists (select 1 from public.vtt_campaign_letters('10000000-0000-0000-0000-000000000211'))
        or exists (select 1 from public.vtt_campaign_letter_revisions where campaign_id = '10000000-0000-0000-0000-000000000211')
        or has_function_privilege('anon', 'public.vtt_campaign_letters(uuid)', 'execute') then
        raise exception 'O Diário foi exposto a quem não participa da mesa.';
    end if;
end $$;

set local request.jwt.claim.sub = '10000000-0000-0000-0000-000000000201';
do $$
declare
    campaign uuid := '10000000-0000-0000-0000-000000000211';
begin
    if (select count(*) from public.vtt_campaign_letters(campaign)) <> 1 then
        raise exception 'O mestre não viu o exemplar compartilhado.';
    end if;
    delete from public.vtt_scene_discoveries where id = '10000000-0000-0000-0000-000000000230';
    if exists (select 1 from public.vtt_campaign_letters(campaign))
        or (select revision from public.vtt_campaign_letter_revisions where campaign_id = campaign) is distinct from 2::bigint then
        raise exception 'A remoção da pista não retirou a carta.';
    end if;
    update public.vtt_scene_discoveries set shared_letter = '{"title":"Outra","body":"Carta aberta"}'
        where id = '10000000-0000-0000-0000-000000000231';
    delete from public.vtt_scenes where id = '10000000-0000-0000-0000-000000000212';
    if exists (select 1 from public.vtt_campaign_letters(campaign))
        or (select revision from public.vtt_campaign_letter_revisions where campaign_id = campaign) is distinct from 4::bigint then
        raise exception 'A remoção da cena não retirou a carta.';
    end if;
end $$;

rollback;
