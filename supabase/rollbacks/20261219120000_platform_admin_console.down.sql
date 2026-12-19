-- =============================================================================
-- Rollback da migration 20261219120000_platform_admin_console.sql
-- =============================================================================
-- Remove todas as RPCs, helpers internos e tabelas criados pelo painel
-- Super-Admin. Não toca em user_plans, ia_mesa_pilot_campaigns,
-- campaign_library_pilot_campaigns nem em policies/grants pré-existentes.
-- =============================================================================

drop function if exists public.admin_list_audit_log(integer);
drop function if exists public.admin_set_user_plan(text, text, text);
drop function if exists public.admin_lookup_user_plan(text);
drop function if exists public.admin_set_campaign_pilot(uuid, text, boolean);
drop function if exists public.admin_list_pilot_campaigns(text, integer);
drop function if exists public.admin_revoke_platform_admin(uuid);
drop function if exists public.admin_grant_platform_admin(text, text);
drop function if exists public.admin_list_platform_admins();
drop function if exists public.get_my_admin_capabilities();

drop function if exists private.mask_email(text, uuid);
drop function if exists private.is_platform_admin();
drop function if exists private.is_super_admin();

drop table if exists public.platform_admin_audit_log;
drop table if exists public.platform_admins;
