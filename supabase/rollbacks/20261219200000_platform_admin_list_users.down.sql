-- Rollback da migration 20261219200000_platform_admin_list_users.sql
-- Remove apenas public.admin_list_users. Não toca nas funções da 20261219120000.

drop function if exists public.admin_list_users(text, integer, integer);
