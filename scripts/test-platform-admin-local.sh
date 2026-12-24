#!/usr/bin/env bash
# Testes SQL da 20261219120000_platform_admin_console SOMENTE em Postgres local
# descartável (127.0.0.1). Nunca usa supabase db push, link nem projeto remoto.
# Não lê .env. Não imprime chaves, segredos nem dados de produção.
set -euo pipefail
cd "$(dirname "$0")/.."

DB_NAME="${DB_NAME:-arkhiveon_sa1_admin}"
if ! pg_isready -h 127.0.0.1 -p 5432 >/dev/null 2>&1; then
	echo "BLOQUEIO: Postgres local não aceita conexão em 127.0.0.1:5432." >&2
	exit 1
fi
if ! sudo -u postgres psql -X -c 'select 1' >/dev/null 2>&1; then
	echo "BLOQUEIO: sem acesso ao Postgres local como postgres." >&2
	exit 1
fi

PSQL=(sudo -u postgres psql -X -v ON_ERROR_STOP=1)

echo "== 1. Recria banco local descartável ${DB_NAME} =="
"${PSQL[@]}" -q -c "DROP DATABASE IF EXISTS ${DB_NAME};" -c "CREATE DATABASE ${DB_NAME};"

echo "== 2. Bootstrap local (réplica mínima de auth, campaigns, memberships, user_plans e pilotos) =="
"${PSQL[@]}" -q -d "$DB_NAME" -f supabase/tests/platform_admin_local_bootstrap.sql

echo "== 3. Aplica migration 20261219120000_platform_admin_console.sql =="
"${PSQL[@]}" -q -d "$DB_NAME" -f supabase/migrations/20261219120000_platform_admin_console.sql

echo "== 4. Roda suíte de testes SQL (1ª execução) =="
"${PSQL[@]}" -d "$DB_NAME" -f supabase/tests/20261219120000_platform_admin_console.sql

echo "== 5. Aplica rollback .down.sql e valida remoção limpa =="
"${PSQL[@]}" -q -d "$DB_NAME" -f supabase/rollbacks/20261219120000_platform_admin_console.down.sql
"${PSQL[@]}" -d "$DB_NAME" -c "
do \$\$
declare
	v_left integer;
begin
	select count(*) into v_left
	from information_schema.tables
	where table_schema = 'public'
		and table_name in ('platform_admins', 'platform_admin_audit_log');
	if v_left <> 0 then
		raise exception 'Rollback incompleto: sobraram % tabelas', v_left;
	end if;

	select count(*) into v_left
	from pg_proc p
	join pg_namespace n on n.oid = p.pronamespace
	where (n.nspname = 'private' and p.proname in ('is_super_admin', 'is_platform_admin', 'mask_email'))
		or (n.nspname = 'public' and p.proname in (
			'get_my_admin_capabilities',
			'admin_list_platform_admins',
			'admin_grant_platform_admin',
			'admin_revoke_platform_admin',
			'admin_list_pilot_campaigns',
			'admin_set_campaign_pilot',
			'admin_lookup_user_plan',
			'admin_set_user_plan',
			'admin_list_audit_log'
		));
	if v_left <> 0 then
		raise exception 'Rollback incompleto: sobraram % funções', v_left;
	end if;

	-- Tabelas pré-existentes intactas
	perform 1 from information_schema.tables
	where table_schema = 'public' and table_name = 'user_plans';
	if not found then raise exception 'Rollback removeu user_plans!'; end if;

	raise notice 'PASS [ROLLBACK]: todas as tabelas e funções da SA-1 removidas; tabelas pré-existentes intactas.';
end \$\$;
"

echo "== 6. Reaplica migration 20261219120000_platform_admin_console.sql =="
"${PSQL[@]}" -q -d "$DB_NAME" -f supabase/migrations/20261219120000_platform_admin_console.sql

echo "== 7. Reexecuta suíte de testes SQL após reaplicação (2ª execução) =="
"${PSQL[@]}" -d "$DB_NAME" -f supabase/tests/20261219120000_platform_admin_console.sql

echo "== 8. Limpa banco descartável =="
"${PSQL[@]}" -q -c "DROP DATABASE IF EXISTS ${DB_NAME};"

echo "20261219120000_platform_admin_console local: tudo passou (100%)"
