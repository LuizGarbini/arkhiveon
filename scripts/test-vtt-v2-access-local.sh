#!/usr/bin/env bash
# Testes SQL da 20261230120000_vtt_v2_access SOMENTE em Postgres local
# descartável (127.0.0.1). Nunca usa supabase db push, link nem projeto remoto.
# Não lê .env. Não imprime chaves, segredos nem dados de produção.
set -euo pipefail
cd "$(dirname "$0")/.."

DB_NAME="${DB_NAME:-arkhiveon_vtt_v2_access}"
if ! pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
	echo "BLOQUEIO: Postgres local não aceita conexão em 127.0.0.1:5432." >&2
	exit 1
fi
if ! sudo -u postgres psql -X -c 'select 1' >/dev/null 2>&1; then
	echo "BLOQUEIO: sem acesso ao Postgres local como postgres." >&2
	exit 1
fi

PSQL=(sudo -u postgres psql -X -v ON_ERROR_STOP=1)
BASE=supabase/migrations/20261219120000_platform_admin_console.sql
MIG=supabase/migrations/20261230120000_vtt_v2_access.sql
DOWN=supabase/rollbacks/20261230120000_vtt_v2_access.down.sql
TEST=supabase/tests/20261230120000_vtt_v2_access.sql

echo "== 1. Recria banco local descartável ${DB_NAME} =="
"${PSQL[@]}" -q -c "DROP DATABASE IF EXISTS ${DB_NAME};" -c "CREATE DATABASE ${DB_NAME};"

echo "== 2. Bootstrap local + migration 20261219120000 (base do painel) =="
"${PSQL[@]}" -q -d "$DB_NAME" -f supabase/tests/platform_admin_local_bootstrap.sql
"${PSQL[@]}" -q -d "$DB_NAME" -f "$BASE"

echo "== 3. Aplica migration 20261230120000_vtt_v2_access.sql =="
"${PSQL[@]}" -q -d "$DB_NAME" -f "$MIG"

echo "== 4. Roda suíte de testes SQL (1ª execução) =="
"${PSQL[@]}" -d "$DB_NAME" -f "$TEST"

echo "== 5. Suíte SA-1 continua passando com a migration aplicada =="
"${PSQL[@]}" -d "$DB_NAME" -f supabase/tests/20261219120000_platform_admin_console.sql

echo "== 6. Aplica rollback .down.sql e valida remoção limpa =="
"${PSQL[@]}" -q -d "$DB_NAME" -f "$DOWN"
"${PSQL[@]}" -d "$DB_NAME" -c "
do \$\$
begin
	if to_regclass('public.vtt_v2_pilot_campaigns') is not null
		or to_regclass('public.platform_feature_users') is not null then
		raise exception 'Rollback incompleto: sobraram tabelas da Mesa V2';
	end if;
	if to_regprocedure('public.can_use_vtt_v2(uuid)') is not null
		or to_regprocedure('public.admin_list_feature_users(text)') is not null
		or to_regprocedure('public.admin_grant_user_feature(text, text, text)') is not null
		or to_regprocedure('public.admin_revoke_user_feature(uuid, text)') is not null then
		raise exception 'Rollback incompleto: sobraram funções da Mesa V2';
	end if;
	if to_regprocedure('public.admin_list_pilot_campaigns(text, integer)') is null
		or to_regprocedure('public.admin_set_campaign_pilot(uuid, text, boolean)') is null
		or to_regprocedure('public.admin_list_audit_log(integer)') is null then
		raise exception 'Rollback removeu funções da 20261219120000!';
	end if;
	raise notice 'PASS [ROLLBACK]: Mesa V2 removida; funções da 20261219120000 restauradas.';
end \$\$;
"

echo "== 7. Suíte SA-1 passa depois do rollback (funções na versão antiga) =="
"${PSQL[@]}" -d "$DB_NAME" -f supabase/tests/20261219120000_platform_admin_console.sql

echo "== 8. Reaplica a migration e reexecuta a suíte (2ª execução) =="
"${PSQL[@]}" -q -d "$DB_NAME" -f "$MIG"
"${PSQL[@]}" -d "$DB_NAME" -f "$TEST"

echo "== 9. Limpa banco descartável =="
"${PSQL[@]}" -q -c "DROP DATABASE IF EXISTS ${DB_NAME};"

echo "20261230120000_vtt_v2_access local: tudo passou (100%)"
