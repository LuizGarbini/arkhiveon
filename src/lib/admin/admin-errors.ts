/**
 * Erros das RPCs do Console Admin, traduzidos para mensagens simples.
 * Nunca expõe stack, detalhes técnicos crus nem dados de outros usuários.
 */

export type AdminErrorKind =
	| "permission"
	| "not_found"
	| "invalid"
	| "network"
	| "unavailable";

export class AdminApiError extends Error {
	readonly kind: AdminErrorKind;
	readonly code: string | null;

	constructor(kind: AdminErrorKind, message: string, code: string | null) {
		super(message);
		this.name = "AdminApiError";
		this.kind = kind;
		this.code = code;
	}
}

export const ADMIN_ERROR_MESSAGES: Record<AdminErrorKind, string> = {
	permission: "Sua sessão não tem permissão para esta ação.",
	not_found: "Conta não encontrada ou com e-mail ainda não confirmado.",
	invalid: "Confira os dados informados e tente de novo.",
	network: "Não foi possível falar com o servidor. Tente de novo.",
	unavailable: "O Console Admin não está disponível agora.",
};

interface RpcErrorLike {
	code?: string | null;
	message?: string | null;
}

function readRpcError(error: unknown): RpcErrorLike {
	if (typeof error !== "object" || error === null) return {};
	const record = error as Record<string, unknown>;
	return {
		code: typeof record.code === "string" ? record.code : null,
		message: typeof record.message === "string" ? record.message : null,
	};
}

/** Converte um erro do Supabase/PostgREST em erro de UI previsível. */
export function toAdminApiError(error: unknown): AdminApiError {
	const { code, message } = readRpcError(error);
	const lower = (message ?? "").toLowerCase();

	if (code === "42501" || lower.includes("permission denied")) {
		return new AdminApiError(
			"permission",
			ADMIN_ERROR_MESSAGES.permission,
			code ?? "42501",
		);
	}
	if (code === "P0002") {
		return new AdminApiError("not_found", ADMIN_ERROR_MESSAGES.not_found, code);
	}
	if (code === "22023") {
		return new AdminApiError("invalid", ADMIN_ERROR_MESSAGES.invalid, code);
	}
	if (
		lower.includes("failed to fetch") ||
		lower.includes("network") ||
		lower.includes("load failed")
	) {
		return new AdminApiError(
			"network",
			ADMIN_ERROR_MESSAGES.network,
			code ?? null,
		);
	}
	return new AdminApiError(
		"unavailable",
		ADMIN_ERROR_MESSAGES.unavailable,
		code ?? null,
	);
}

export function isAdminPermissionError(error: unknown): boolean {
	return error instanceof AdminApiError && error.kind === "permission";
}

export function adminErrorMessage(error: unknown): string {
	if (error instanceof AdminApiError) return error.message;
	return ADMIN_ERROR_MESSAGES.unavailable;
}
