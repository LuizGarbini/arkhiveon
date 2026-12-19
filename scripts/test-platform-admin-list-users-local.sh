#!/usr/bin/env bash
# Testes SQL da 20261219200000_platform_admin_list_users (CA8-DB) SOMENTE em
# Postgres local descartável (127.0.0.1). Nunca usa supabase db push, link nem
# projeto remoto. Não lê .env. Não imprime chaves, segredos nem dados de produção.
set -euo pipefail
cd "$(dirname "$0")/.."

DB_NAME="${DB_NAME:-arkhiveon_ca8_list_users}"
if ! pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
	echo "BLOQUEIO: Postgres local não aceita conexão em 127.0.0.1:5432." >&2
	exit 1
fi
if ! sudo -u postgres psql -X -c 'select 1' >/dev/null 2>&1; then
	echo "BLOQUEIO: sem acesso ao Postgres local como postgres." >&2
	exit 1
fi

PSQL=(sudo -u postgres psql -X -v ON_ERROR_STOP=1)
MIG=supabase/migrations/20261219200000_platform_admin_list_users.sql
DOWN=supabase/rollbacks/20261219200000_platform_admin_list_users.down.sql
TEST=supabase/tests/20261219200000_platform_admin_list_users.sql

echo "== 1. Recria banco local descartável ${DB_NAME} =="
"${PSQL[@]}" -q -c "DROP DATABASE IF EXISTS ${DB_NAME};" -c "CREATE DATABASE ${DB_NAME};"

echo "== 2. Bootstrap local + migration 20261219120000 (base do painel) =="
"${PSQL[@]}" -q -d "$DB_NAME" -f supabase/tests/platform_admin_local_bootstrap.sql
"${PSQL[@]}" -q -d "$DB_NAME" -f supabase/migrations/20261219120000_platform_admin_console.sql

echo "== 3. Aplica migration 20261219200000_platform_admin_list_users.sql =="
"${PSQL[@]}" -q -d "$DB_NAME" -f "$MIG"

echo "== 4. Roda suíte de testes SQL (1ª execução) =="
"${PSQL[@]}" -d "$DB_NAME" -f "$TEST"

echo "== 5. Aplica rollback .down.sql e valida remoção limpa =="
"${PSQL[@]}" -q -d "$DB_NAME" -f "$DOWN"
"${PSQL[@]}" -d "$DB_NAME" -c "
do \$\$
begin
	if to_regprocedure('public.admin_list_users(text, integer, integer)') is not null then
		raise exception 'Rollback incompleto: admin_list_users ainda existe';
	end if;
	if to_regprocedure('public.admin_list_platform_admins()') is null
		or to_regprocedure('private.is_super_admin()') is null then
		raise exception 'Rollback removeu funções da 20261219120000!';
	end if;
	raise notice 'PASS [ROLLBACK]: admin_list_users removida; funções da 20261219120000 intactas.';
end \$\$;
"

echo "== 6. Reaplica migration 20261219200000 =="
"${PSQL[@]}" -q -d "$DB_NAME" -f "$MIG"

echo "== 7. Reexecuta suíte de testes SQL após reaplicação (2ª execução) =="
"${PSQL[@]}" -d "$DB_NAME" -f "$TEST"

echo "== 8. Suíte SA-1 continua passando depois da CA8 =="
"${PSQL[@]}" -d "$DB_NAME" -f supabase/tests/20261219120000_platform_admin_console.sql

echo "== 9. Limpa banco descartável =="
"${PSQL[@]}" -q -c "DROP DATABASE IF EXISTS ${DB_NAME};"

echo "20261219200000_platform_admin_list_users local: tudo passou (100%)"
