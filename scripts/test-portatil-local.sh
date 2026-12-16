#!/usr/bin/env bash
# Campanha portátil contra PostgreSQL e PostgREST de verdade, em contêineres
# novos e só deste teste. Nunca usa o Supabase local do projeto nem o remoto.
#   bash scripts/test-portatil-local.sh          roda e remove tudo
#   KEEP=1 bash scripts/test-portatil-local.sh   deixa o banco no ar
set -euo pipefail
cd "$(dirname "$0")/.."

PG=arkhiveon-portatil-pg
REST=arkhiveon-portatil-rest
NET=arkhiveon-portatil-net
PG_IMAGE=${PG_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.106}
REST_IMAGE=${REST_IMAGE:-public.ecr.aws/supabase/postgrest:v14.10}
export PORTATIL_PG_URL="postgresql://supabase_admin:postgres@127.0.0.1:55461/postgres"
export PORTATIL_REST_URL="http://127.0.0.1:55462"
# Segredo de teste, válido só para estes contêineres.
export PORTATIL_JWT_SECRET="segredo-local-descartavel-do-teste-portatil"

clean() {
	docker rm -fv "$REST" "$PG" >/dev/null 2>&1 || true
	docker network rm "$NET" >/dev/null 2>&1 || true
}
clean
[ "${KEEP:-}" = 1 ] || trap clean EXIT

sql() { docker exec -i -e PGPASSWORD=postgres "$PG" psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -d postgres "$@"; }

docker network create "$NET" >/dev/null
docker run -d --name "$PG" --network "$NET" -e POSTGRES_PASSWORD=postgres \
	-p 127.0.0.1:55461:5432 "$PG_IMAGE" >/dev/null
# A imagem reinicia uma vez depois do initdb: só serve quando o TCP responde.
until sql -U supabase_admin -c 'select 1' >/dev/null 2>&1; do sleep 1; done

sql -U supabase_admin < supabase/tests/20261216030000_local_bootstrap.sql
# O PostgREST entra pela rede do Docker, onde a imagem exige senha.
sql -U supabase_admin -c "alter role authenticator password 'postgres'"
for file in supabase/migrations/*.sql; do
	sql -U postgres < "$file" >/dev/null 2>"${TMPDIR:-/tmp}/portatil-migration.log" || {
		echo "Falhou: $file"
		cat "${TMPDIR:-/tmp}/portatil-migration.log"
		exit 1
	}
done
echo "== pgTAP"
sql -U supabase_admin -At < supabase/tests/20261216030000_campaign_portability.test.sql | tee "${TMPDIR:-/tmp}/portatil-pgtap.log" | grep -v '^ok' || true
! grep -q '^not ok' "${TMPDIR:-/tmp}/portatil-pgtap.log"
echo "$(grep -c '^ok' "${TMPDIR:-/tmp}/portatil-pgtap.log") asserts passaram"

docker run -d --name "$REST" --network "$NET" -p 127.0.0.1:55462:3000 \
	-e PGRST_DB_URI="postgresql://authenticator:postgres@$PG:5432/postgres" \
	-e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_DB_MAX_ROWS=1000 \
	-e PGRST_JWT_SECRET="$PORTATIL_JWT_SECRET" "$REST_IMAGE" >/dev/null
for _ in $(seq 60); do
	curl -sf "$PORTATIL_REST_URL/" >/dev/null 2>&1 && break
	sleep 1
done
curl -sf "$PORTATIL_REST_URL/" >/dev/null

echo "== Ida e volta pelo PostgREST"
pnpm vitest run --configLoader runner src/lib/portable/portable.e2e.test.ts --testTimeout=120000
