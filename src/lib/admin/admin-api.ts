/**
 * Camada de dados do Console Admin (SA-3).
 * Chama as RPCs da migração 20261219120000 (SA-1) via supabase.rpc, sem React Query.
 * A autorização real fica no banco: toda RPC admin_* devolve 42501 para quem não pode.
 */
import { supabase } from "@/lib/supabase";
import { AdminApiError, toAdminApiError } from "./admin-errors";

export interface AdminCapabilities {
	isSuperAdmin: boolean;
	isPlatformAdmin: boolean;
}

export interface PlatformAdminRow {
	userId: string;
	email: string;
	grantedBy: string;
	grantedByEmail: string | null;
	grantedAt: string;
	note: string | null;
}

export interface GrantPlatformAdminResult {
	userId: string;
	email: string;
	alreadyAdmin: boolean;
	grantedAt: string | null;
	note: string | null;
}

export interface RevokePlatformAdminResult {
	userId: string;
	revoked: boolean;
}

export interface PilotCampaignRow {
	campaignId: string;
	campaignName: string;
	ownerId: string;
	ownerMasked: string;
	iaMesaEnabled: boolean;
	libraryEnabled: boolean;
	vttV2Enabled: boolean;
	updatedAt: string;
}

export type PilotKind = "ia_mesa" | "library" | "vtt_v2";

/** Recursos liberáveis por pessoa. Hoje só a Mesa V2. */
export type UserFeature = "vtt_v2";

export interface FeatureUserRow {
	userId: string;
	/** Completo para o Super-Admin; mascarado para o admin delegado. */
	email: string;
	feature: UserFeature;
	grantedByMasked: string | null;
	grantedAt: string;
	note: string | null;
}

export interface GrantUserFeatureResult {
	userId: string;
	email: string;
	alreadyGranted: boolean;
	grantedAt: string | null;
	note: string | null;
}

export interface RevokeUserFeatureResult {
	userId: string;
	revoked: boolean;
}

export interface SetCampaignPilotResult {
	campaignId: string;
	pilot: PilotKind;
	enabled: boolean;
	changed: boolean;
}

export type UserPlanName = "free" | "pro";

export interface UserPlanRow {
	userId: string;
	email: string;
	plan: UserPlanName;
	storageUsedBytes: number;
	stripeSubscriptionId: string | null;
	subscriptionStatus: string | null;
	currentPeriodEnd: string | null;
	overLimitSince: string | null;
	hasActiveStripe: boolean;
}

export interface AuditLogRow {
	id: string;
	actorId: string;
	actorMasked: string;
	action: string;
	targetUserId: string | null;
	targetUserMasked: string | null;
	targetCampaignId: string | null;
	targetCampaignName: string | null;
	metadata: Record<string, unknown>;
	createdAt: string;
}

type RpcArgs = Record<string, string | number | boolean | null>;

interface RpcResponse {
	data: unknown;
	error: unknown;
}

interface RpcCaller {
	rpc(fn: string, args?: RpcArgs): PromiseLike<RpcResponse>;
}

/** Normaliza e-mail como as RPCs fazem: lower(btrim(...)). */
export function normalizeAdminEmail(email: string): string {
	return email.trim().toLowerCase();
}

async function callRpc(fn: string, args?: RpcArgs): Promise<unknown> {
	if (!supabase) {
		throw new AdminApiError(
			"unavailable",
			"O Console Admin não está disponível agora.",
			null,
		);
	}
	// As RPCs do painel ainda não estão em database.types.ts; a tipagem das
	// respostas é feita pelos mapeadores abaixo, sem any.
	const client = supabase as unknown as RpcCaller;
	let response: RpcResponse;
	try {
		response = await client.rpc(fn, args);
	} catch (cause) {
		throw toAdminApiError(cause);
	}
	if (response.error) throw toAdminApiError(response.error);
	return response.data;
}

type Row = Record<string, unknown>;

function asRows(data: unknown): Row[] {
	if (Array.isArray(data)) {
		return data.filter(
			(item): item is Row => typeof item === "object" && item !== null,
		);
	}
	if (typeof data === "object" && data !== null) return [data as Row];
	return [];
}

function str(row: Row, key: string): string {
	const value = row[key];
	return typeof value === "string" ? value : "";
}

function strOrNull(row: Row, key: string): string | null {
	const value = row[key];
	return typeof value === "string" ? value : null;
}

function bool(row: Row, key: string): boolean {
	return row[key] === true;
}

function num(row: Row, key: string): number {
	const value = row[key];
	if (typeof value === "number") return value;
	if (typeof value === "string" && value.trim() !== "") {
		const parsed = Number(value);
		return Number.isFinite(parsed) ? parsed : 0;
	}
	return 0;
}

function record(row: Row, key: string): Record<string, unknown> {
	const value = row[key];
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}

export function parseAdminCapabilities(data: unknown): AdminCapabilities {
	const row = asRows(data)[0];
	if (!row) return { isSuperAdmin: false, isPlatformAdmin: false };
	const isSuperAdmin = bool(row, "is_super_admin");
	return {
		isSuperAdmin,
		isPlatformAdmin: isSuperAdmin || bool(row, "is_platform_admin"),
	};
}

export async function getMyAdminCapabilities(): Promise<AdminCapabilities> {
	return parseAdminCapabilities(await callRpc("get_my_admin_capabilities"));
}

export async function adminListPlatformAdmins(): Promise<PlatformAdminRow[]> {
	return asRows(await callRpc("admin_list_platform_admins")).map((row) => ({
		userId: str(row, "user_id"),
		email: str(row, "email"),
		grantedBy: str(row, "granted_by"),
		grantedByEmail: strOrNull(row, "granted_by_email"),
		grantedAt: str(row, "granted_at"),
		note: strOrNull(row, "note"),
	}));
}

export async function adminGrantPlatformAdmin(
	email: string,
	note?: string | null,
): Promise<GrantPlatformAdminResult | null> {
	const trimmedNote = note?.trim() ? note.trim() : null;
	const row = asRows(
		await callRpc("admin_grant_platform_admin", {
			p_email: normalizeAdminEmail(email),
			p_note: trimmedNote,
		}),
	)[0];
	if (!row) return null;
	return {
		userId: str(row, "user_id"),
		email: str(row, "email"),
		alreadyAdmin: bool(row, "already_admin"),
		grantedAt: strOrNull(row, "granted_at"),
		note: strOrNull(row, "note"),
	};
}

export async function adminRevokePlatformAdmin(
	userId: string,
): Promise<RevokePlatformAdminResult | null> {
	const row = asRows(
		await callRpc("admin_revoke_platform_admin", { p_user_id: userId }),
	)[0];
	if (!row) return null;
	return { userId: str(row, "user_id"), revoked: bool(row, "revoked") };
}

export async function adminListPilotCampaigns(
	search?: string | null,
	limit = 50,
): Promise<PilotCampaignRow[]> {
	const trimmed = search?.trim() ? search.trim() : null;
	return asRows(
		await callRpc("admin_list_pilot_campaigns", {
			p_search: trimmed,
			p_limit: limit,
		}),
	).map((row) => ({
		campaignId: str(row, "campaign_id"),
		campaignName: str(row, "campaign_name"),
		ownerId: str(row, "owner_id"),
		ownerMasked: str(row, "owner_masked"),
		iaMesaEnabled: bool(row, "ia_mesa_enabled"),
		libraryEnabled: bool(row, "library_enabled"),
		vttV2Enabled: bool(row, "vtt_v2_enabled"),
		updatedAt: str(row, "updated_at"),
	}));
}

export async function adminSetCampaignPilot(
	campaignId: string,
	pilot: PilotKind,
	enabled: boolean,
): Promise<SetCampaignPilotResult | null> {
	const row = asRows(
		await callRpc("admin_set_campaign_pilot", {
			p_campaign_id: campaignId,
			p_pilot: pilot,
			p_enabled: enabled,
		}),
	)[0];
	if (!row) return null;
	return {
		campaignId: str(row, "campaign_id"),
		pilot: toPilotKind(str(row, "pilot")),
		enabled: bool(row, "enabled"),
		changed: bool(row, "changed"),
	};
}

function toPilotKind(value: string): PilotKind {
	return value === "library" || value === "vtt_v2" ? value : "ia_mesa";
}

/** Pessoas com um recurso liberado individualmente (hoje, a Mesa V2). */
export async function adminListFeatureUsers(
	feature: UserFeature = "vtt_v2",
): Promise<FeatureUserRow[]> {
	return asRows(
		await callRpc("admin_list_feature_users", { p_feature: feature }),
	).map((row) => ({
		userId: str(row, "user_id"),
		email: str(row, "email"),
		feature,
		grantedByMasked: strOrNull(row, "granted_by_masked"),
		grantedAt: str(row, "granted_at"),
		note: strOrNull(row, "note"),
	}));
}

export async function adminGrantUserFeature(
	email: string,
	feature: UserFeature = "vtt_v2",
	note?: string | null,
): Promise<GrantUserFeatureResult | null> {
	const trimmedNote = note?.trim() ? note.trim() : null;
	const row = asRows(
		await callRpc("admin_grant_user_feature", {
			p_email: normalizeAdminEmail(email),
			p_feature: feature,
			p_note: trimmedNote,
		}),
	)[0];
	if (!row) return null;
	return {
		userId: str(row, "user_id"),
		email: str(row, "email"),
		alreadyGranted: bool(row, "already_granted"),
		grantedAt: strOrNull(row, "granted_at"),
		note: strOrNull(row, "note"),
	};
}

export async function adminRevokeUserFeature(
	userId: string,
	feature: UserFeature = "vtt_v2",
): Promise<RevokeUserFeatureResult | null> {
	const row = asRows(
		await callRpc("admin_revoke_user_feature", {
			p_user_id: userId,
			p_feature: feature,
		}),
	)[0];
	if (!row) return null;
	return { userId: str(row, "user_id"), revoked: bool(row, "revoked") };
}

export interface AdminUserRow {
	userId: string;
	email: string;
	createdAt: string;
	emailConfirmedAt: string | null;
	lastSignInAt: string | null;
	plan: UserPlanName;
	isPlatformAdmin: boolean;
	isSuperAdmin: boolean;
	totalCount: number;
}

export interface AdminListUsersParams {
	search?: string | null;
	limit?: number;
	offset?: number;
}

/**
 * Lista pesquisável e paginada de usuários (CA8). Exclusiva do Super-Admin:
 * o banco devolve 42501 para anon, usuário comum e admin delegado.
 */
export async function adminListUsers(
	params: AdminListUsersParams = {},
): Promise<AdminUserRow[]> {
	const search = params.search?.trim() ? params.search.trim() : null;
	return asRows(
		await callRpc("admin_list_users", {
			p_search: search,
			p_limit: params.limit ?? 20,
			p_offset: params.offset ?? 0,
		}),
	).map((row) => ({
		userId: str(row, "user_id"),
		email: str(row, "email"),
		createdAt: str(row, "created_at"),
		emailConfirmedAt: strOrNull(row, "email_confirmed_at"),
		lastSignInAt: strOrNull(row, "last_sign_in_at"),
		plan: str(row, "plan") === "pro" ? "pro" : "free",
		isPlatformAdmin: bool(row, "is_platform_admin"),
		isSuperAdmin: bool(row, "is_super_admin"),
		totalCount: num(row, "total_count"),
	}));
}

function toUserPlanRow(row: Row): UserPlanRow {
	return {
		userId: str(row, "user_id"),
		email: str(row, "email"),
		plan: str(row, "plan") === "pro" ? "pro" : "free",
		storageUsedBytes: num(row, "storage_used_bytes"),
		stripeSubscriptionId: strOrNull(row, "stripe_subscription_id"),
		subscriptionStatus: strOrNull(row, "subscription_status"),
		currentPeriodEnd: strOrNull(row, "current_period_end"),
		overLimitSince: strOrNull(row, "over_limit_since"),
		hasActiveStripe: bool(row, "has_active_stripe"),
	};
}

export async function adminLookupUserPlan(
	email: string,
): Promise<UserPlanRow | null> {
	const row = asRows(
		await callRpc("admin_lookup_user_plan", {
			p_email: normalizeAdminEmail(email),
		}),
	)[0];
	return row ? toUserPlanRow(row) : null;
}

export async function adminSetUserPlan(
	email: string,
	plan: UserPlanName,
	reason?: string | null,
): Promise<UserPlanRow | null> {
	const trimmedReason = reason?.trim() ? reason.trim() : null;
	const row = asRows(
		await callRpc("admin_set_user_plan", {
			p_email: normalizeAdminEmail(email),
			p_plan: plan,
			p_reason: trimmedReason,
		}),
	)[0];
	return row ? toUserPlanRow(row) : null;
}

export async function adminListAuditLog(limit = 30): Promise<AuditLogRow[]> {
	return asRows(await callRpc("admin_list_audit_log", { p_limit: limit })).map(
		(row) => ({
			id: str(row, "id"),
			actorId: str(row, "actor_id"),
			actorMasked: str(row, "actor_masked"),
			action: str(row, "action"),
			targetUserId: strOrNull(row, "target_user_id"),
			targetUserMasked: strOrNull(row, "target_user_masked"),
			targetCampaignId: strOrNull(row, "target_campaign_id"),
			targetCampaignName: strOrNull(row, "target_campaign_name"),
			metadata: record(row, "metadata"),
			createdAt: str(row, "created_at"),
		}),
	);
}

/** Caminho da casca própria do Console Admin. */
export function isAdminConsolePath(pathname: string): boolean {
	return pathname === "/admin" || pathname.startsWith("/admin/");
}
