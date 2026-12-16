#!/usr/bin/env bash
# Duas conexões reais disputam o último espaço de magia. Só em Postgres local
# descartável com as migrações aplicadas. Deixa o banco como encontrou.
#   PSQL="docker exec -i <contêiner> psql -U postgres" bash supabase/tests/20261216020000_spell_slot_events.concurrency.sh
set -euo pipefail
: "${PSQL:?Informe o comando do psql local}"
run() { $PSQL -X -q -t -A -v ON_ERROR_STOP=1 "$@"; }
campaign=76120000-0000-0000-0000-000000000001
sheet=76140000-0000-0000-0000-000000000001
gm=76100000-0000-0000-0000-000000000001
player=76100000-0000-0000-0000-000000000002
clean() {
	run >/dev/null <<SQL
delete from public.campaigns where id = '$campaign';
delete from public.worlds where owner_user_id = '$gm';
delete from auth.users where id in ('$gm', '$player');
SQL
}
trap clean EXIT
clean
run >/dev/null <<SQL
insert into auth.users (id, email) values ('$gm', 'race-gm@example.invalid'), ('$player', 'race-player@example.invalid');
insert into public.worlds (id, owner_user_id, name) values ('76110000-0000-0000-0000-000000000001', '$gm', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name, member_limit) values ('$campaign', '$gm', '76110000-0000-0000-0000-000000000001', 'Mesa', 10);
insert into public.memberships (campaign_id, user_id, role) values ('$campaign', '$gm', 'owner'), ('$campaign', '$player', 'viewer')
	on conflict (campaign_id, user_id) do update set role = excluded.role;
insert into public.characters (id, campaign_id, name, user_id, created_by, system, data)
	values ('$sheet', '$campaign', 'Maga', '$player', '$player', 'dnd5e', '{"spellSlotsState":{"slots":{"1":{"total":1,"used":0}}}}');
SQL
# $1 quem, $2 id do pedido, $3 quanto segura a transação aberta
cast() {
	run 2>&1 <<SQL || true
begin;
set local role authenticated;
set local request.jwt.claim.sub = '$1';
select 'resultado ' || (public.change_spell_slots('$2', 'cast', '$sheet', p_slot => '1', p_spell_level => 1)->>'replayed');
select pg_sleep($3);
commit;
SQL
}
used() { run -c "select data#>>'{spellSlotsState,slots,1,used}' from public.characters where id = '$sheet'"; }
reset() { run -c "update public.characters set data = '{\"spellSlotsState\":{\"slots\":{\"1\":{\"total\":1,\"used\":0}}}}' where id = '$sheet'"; }
tmp=$(mktemp -d)

cast "$player" 76160000-0000-0000-0000-000000000001 1.5 >"$tmp/a" & sleep 0.5
cast "$gm" 76160000-0000-0000-0000-000000000002 0 >"$tmp/b"; wait
ok=$(cat "$tmp/a" "$tmp/b" | grep -c '^resultado false' || true)
denied=$(cat "$tmp/a" "$tmp/b" | grep -c 'já foi gasto' || true)
[ "$ok/$denied/$(used)" = 1/1/1 ] || { cat "$tmp/a" "$tmp/b"; echo "FALHOU: último espaço"; exit 1; }
echo "ok: dois clientes no último espaço, um gasta e o outro é recusado"

reset
cast "$player" 76160000-0000-0000-0000-000000000003 1.5 >"$tmp/a" & sleep 0.5
cast "$player" 76160000-0000-0000-0000-000000000003 0 >"$tmp/b"; wait
[ "$(grep -h '^resultado' "$tmp/a" "$tmp/b" | sort | xargs) $(used)" = "resultado false resultado true 1" ] ||
	{ cat "$tmp/a" "$tmp/b"; echo "FALHOU: mesmo id"; exit 1; }
echo "ok: o mesmo id em duas conexões gasta uma vez e as duas recebem sucesso"
rm -r "$tmp"
