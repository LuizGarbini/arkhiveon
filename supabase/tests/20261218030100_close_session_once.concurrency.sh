#!/usr/bin/env bash
# Duas conexões reais encerram a mesma sessão ao mesmo tempo. Só em Postgres
# local descartável com as migrações aplicadas. Deixa o banco como encontrou.
#   PSQL="docker exec -i <contêiner> psql -U postgres" bash supabase/tests/20261218030100_close_session_once.concurrency.sh
set -euo pipefail
: "${PSQL:?Informe o comando do psql local}"
run() { $PSQL -X -q -t -A -v ON_ERROR_STOP=1 "$@"; }
campaign=79920000-0000-0000-0000-000000000001
sheet=79940000-0000-0000-0000-000000000001
gm=79900000-0000-0000-0000-000000000001
clean() {
	run >/dev/null <<SQL
delete from public.campaigns where id = '$campaign';
delete from public.worlds where owner_user_id = '$gm';
delete from auth.users where id = '$gm';
SQL
}
trap clean EXIT
clean
run >/dev/null <<SQL
insert into auth.users (id, email) values ('$gm', 'close-gm@example.invalid');
insert into public.worlds (id, owner_user_id, name) values ('79910000-0000-0000-0000-000000000001', '$gm', 'Mundo');
insert into public.campaigns (id, owner_id, world_id, name) values ('$campaign', '$gm', '79910000-0000-0000-0000-000000000001', 'Mesa');
insert into public.memberships (campaign_id, user_id, role) values ('$campaign', '$gm', 'owner')
	on conflict (campaign_id, user_id) do nothing;
insert into public.characters (id, campaign_id, name, user_id, created_by, system, data)
	values ('$sheet', '$campaign', 'Odila', '$gm', '$gm', 'dnd5e', '{"xp":200}');
begin;
set local request.jwt.claim.sub = '$gm';
select public.start_feed_session('$campaign');
commit;
SQL
feed=$(run -c "select current_feed_session_id from public.campaigns where id = '$campaign'")
# $1 quanto segura a transação aberta
fecha() {
	run 2>&1 <<SQL || true
begin;
set local role authenticated;
set local request.jwt.claim.sub = '$gm';
select 'resultado ' || (public.close_campaign_session(gen_random_uuid(), '$campaign',
	'{"title":"O farol","feedSessionId":"$feed"}', '[{"characterId":"$sheet","xp":50}]', '[]') ->> 'number');
select pg_sleep($1);
commit;
SQL
}
tmp=$(mktemp -d)
fecha 1.5 >"$tmp/a" & sleep 0.5
fecha 0 >"$tmp/b"; wait
got="$(cat "$tmp/a" "$tmp/b" | grep -c '^resultado' || true)/$(cat "$tmp/a" "$tmp/b" | grep -c 'já foi encerrada' || true)"
got="$got/$(run -c "select data->>'xp' from public.characters where id = '$sheet'")/$(run -c "select count(*) from public.sessions where campaign_id = '$campaign'")"
[ "$got" = 1/1/250/1 ] || { cat "$tmp/a" "$tmp/b"; echo "FALHOU: $got"; exit 1; }
echo "ok: duas abas juntas, uma grava, a outra é recusada, XP uma vez e uma crônica"
rm -r "$tmp"
