# Aplicar as migrações da PR #267 em produção

Roteiro de 17/12/2026. Ensaio feito num Supabase local descartável
(`arkhiveon-ensaio-prod`), sem tocar no projeto remoto. **A decisão e a
aplicação em produção são do Luiz.**

## Ordem geral

1. Backup do banco de produção.
2. Conferências antes (abaixo).
3. Aplicar as 71 migrações, na ordem, **antes** de publicar o site.
4. Conferências depois.
5. Só então marcar a #267 como pronta e fazer o merge na `main` (a Vercel publica).
6. Uma mesa rápida em produção: mestre e jogador, rolagem, dano, convite.

## Conferências antes

```sql
-- 1. Já aplicadas? As três da #272/#273 entraram em 16/12. Nenhuma das 71 deveria aparecer.
select version, name from supabase_migrations.schema_migrations
where version >= '20261211000000' order by version;

-- 2. Janela sem combate. Precisa dar 0 (a 20261212130000 regrava a rodada).
select count(*) from public.vtt_scenes where combat_round is not null;

-- 3. Pendência antiga, separada destas 71: a função de aviso de convite não existe no remoto.
select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'private' and p.proname = 'notify_invite_recipient';
```

Se a consulta 1 mostrar alguma das 71, pare e compare nomes e objetos: os
identificadores de algumas migrações históricas diferem dos arquivos.

## Como aplicar

- Um arquivo por vez, na ordem da lista. No ensaio cada um foi enviado ao
  `psql` com `-1 -v ON_ERROR_STOP=1`.
- 30 arquivos já abrem e fecham a própria transação. Com `-1` o Postgres só
  avisa (`there is already a transaction in progress`) e segue. Para esses,
  enviar o arquivo como está, sem `-1`, é mais limpo.
- Se um arquivo falhar, pare. Nada da lista depende de dados reais além das
  duas regravações descritas no `HANDOFF.md`.

## Lista (71)

 1. `20261211003000_vtt_studio_environment.sql`
 2. `20261211010024_vtt_tavern_studio_environment.sql`
 3. `20261211042000_vtt_scene_discoveries.sql` (tem `begin`/`commit` próprios)
 4. `20261211154401_vtt_studio_furniture.sql`
 5. `20261211155236_vtt_discoveries_respect_fog.sql` (tem `begin`/`commit` próprios)
 6. `20261211155732_vtt_discovery_token_vision.sql` (tem `begin`/`commit` próprios)
 7. `20261211160231_vtt_discovery_rewards_and_traps.sql` (tem `begin`/`commit` próprios)
 8. `20261211160901_vtt_shared_open_chests.sql` (tem `begin`/`commit` próprios)
 9. `20261211163000_vtt_targeted_damage.sql`
10. `20261211170000_vtt_scene_passages.sql`
11. `20261211205451_vtt_edit_scene_passages.sql`
12. `20261211211801_vtt_studio_water.sql`
13. `20261211212147_vtt_cavern_environment.sql`
14. `20261211213000_vtt_studio_surface_effects.sql`
15. `20261211213900_vtt_published_arrival.sql`
16. `20261211214500_vtt_passage_party.sql`
17. `20261211215000_vtt_d20_keep.sql`
18. `20261211220000_vtt_save_requests.sql`
19. `20261211220500_vtt_save_area_damage.sql`
20. `20261211221000_vtt_scene_ambience.sql`
21. `20261211221500_vtt_token_figures.sql`
22. `20261211223000_vtt_discovery_entity_links.sql` (tem `begin`/`commit` próprios)
23. `20261211224500_vtt_prepared_enemy_sheets.sql` (tem `begin`/`commit` próprios)
24. `20261212120000_vtt_roll_initiative.sql`
25. `20261212124000_vtt_passage_after_combat.sql`
26. `20261212130000_vtt_combat_movement.sql` (tem `begin`/`commit` próprios)
27. `20261212140000_vtt_player_end_turn.sql` (tem `begin`/`commit` próprios)
28. `20261212161729_vtt_arrival_token_reservation.sql`
29. `20261212162735_vtt_share_attack_checks.sql`
30. `20261212164335_vtt_studio_entry_point.sql`
31. `20261212173000_vtt_share_attack_projectiles.sql`
32. `20261212175000_vtt_share_discovery_letters.sql` (tem `begin`/`commit` próprios)
33. `20261212180000_vtt_crypt_bell_ambience.sql`
34. `20261212190000_vtt_studio_crypt_floor.sql`
35. `20261212195500_vtt_player_passages.sql` (tem `begin`/`commit` próprios)
36. `20261212200000_vtt_direct_chest_opening.sql` (tem `begin`/`commit` próprios)
37. `20261212203000_vtt_chest_catalog_items.sql` (tem `begin`/`commit` próprios)
38. `20261212210000_vtt_trap_damage.sql` (tem `begin`/`commit` próprios)
39. `20261212212000_vtt_discovery_activity.sql` (tem `begin`/`commit` próprios)
40. `20261212215000_vtt_combat_ambience.sql` (tem `begin`/`commit` próprios)
41. `20261212221500_vtt_player_light_switch.sql` (tem `begin`/`commit` próprios)
42. `20261213011000_vtt_share_spell_projectiles.sql`
43. `20261213012000_vtt_area_footprints.sql`
44. `20261213163000_vtt_passage_requests.sql` (tem `begin`/`commit` próprios)
45. `20261214160000_vtt_campaign_letters.sql` (tem `begin`/`commit` próprios)
46. `20261214202000_vtt_creature_figures.sql`
47. `20261214210000_vtt_second_gm.sql` (tem `begin`/`commit` próprios)
48. `20261214213000_vtt_second_gm_actions.sql`
49. `20261215121745_vtt_concentration_saves.sql`
50. `20261215233230_vtt_restore_spotify_jam_column.sql`
51. `20261216010000_vtt_feed_idempotent_send.sql` (tem `begin`/`commit` próprios)
52. `20261216010500_vtt_whispers.sql` (tem `begin`/`commit` próprios)
53. `20261216011000_vtt_secret_roll_character.sql` (tem `begin`/`commit` próprios)
54. `20261216020000_spell_slot_events.sql` (tem `begin`/`commit` próprios)
55. `20261216020500_vtt_spell_events.sql` (tem `begin`/`commit` próprios)
56. `20261216021000_spells_catalog_key.sql` (tem `begin`/`commit` próprios)
57. `20261216030000_campaign_portability.sql`
58. `20261216040000_campaign_delete_with_linked_tokens.sql`
59. `20261217020200_hp_by_delta.sql` (tem `begin`/`commit` próprios)
60. `20261217020300_long_rest.sql` (tem `begin`/`commit` próprios)
61. `20261217030000_campaign_quests_and_loot.sql`
62. `20261217030100_close_campaign_session.sql`
63. `20261217060000_vtt_scene_arrival_text.sql`
64. `20261217060100_vtt_discovery_free_talk.sql`
65. `20261218020000_vtt_discovery_retry.sql` (tem `begin`/`commit` próprios)
66. `20261218030000_assign_character_player.sql`
67. `20261218030100_close_session_once.sql`
68. `20261218030200_sheet_requires_membership.sql`
69. `20261218040000_death_failure_on_damage.sql` (tem `begin`/`commit` próprios)
70. `20261219010000_claim_open_seat.sql`
71. `20261219020000_hp_left_campaign_guard.sql`

## Conferências depois

```sql
-- As cenas que estavam em combate ganharam combat_id (no ensaio, a rodada 3 ficou igual).
select name, combat_round, combat_id is not null from public.vtt_scenes where combat_round is not null;
-- Funções novas que o site chama.
select proname from pg_proc where proname in
  ('claim_open_seat','assign_character_player','change_hp','take_long_rest','close_campaign_session','campaign_import_start');
-- Devem vir 6 linhas.
-- A coluna do Spotify continua.
select count(*) from information_schema.columns where table_name = 'campaigns' and column_name = 'spotify_jam_link';
```

## O que o ensaio mostrou

- **Base igual à produção:** as 97 migrações da `main`, mais a coluna
  `spotify_jam_link` e sem `private.notify_invite_recipient()`, como no
  remoto.
- **Dados fictícios:** duas campanhas, mestre, co-mestre, dois jogadores, um
  convite pendente, duas fichas, mesa em combate na rodada 3 com três na
  iniciativa, peça oculta do mestre, paredes e porta, histórico de movimento,
  crônica com nota do mestre e nota privada.
- **As 70 da cadeia entraram sem erro.** Impressões digitais de peças,
  fichas, cenas, iniciativa, paredes, membros, convites, notas do mestre,
  movimentos e Spotify ficaram idênticas antes e depois. A cena em combate
  ganhou o `combat_id`.
- **Achado:** a `20261218040000` (falha contra a morte) recriou `change_hp`
  sem a trava da `20261218030200`. Quem saísse da campanha voltaria a ferir a
  própria ficha. A `20261219020000_hp_left_campaign_guard.sql` junta as duas
  regras. Com ela, `campaign_trust` passa 39 de 39.
- **Testes de banco** num banco vazio com as 168 migrações: 57 arquivos
  passam, com 484 verificações.
  - 14 antigos falham porque o banco evoluiu depois deles. Exemplos: o dono
    entra sozinho como membro (gatilho da 0059), `world_id` virou
    obrigatório, ou o teste exige um banco com outro nome.
  - 13 desses 14 falham igual com só a `main`.
  - O `0063_consume_ammo` passou numa volta e falhou nas seguintes pelo mesmo
    gatilho da 0059. A causa da diferença não foi achada, e ele não toca nas
    migrações novas.
- **O ensaio não cobre:** volume real de dados (tempo de cada migração),
  Realtime e Storage remotos, e o histórico real de `schema_migrations`.
