import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
	supabase: { rpc },
}));

import {
	adminGrantPlatformAdmin,
	adminListPilotCampaigns,
	adminLookupUserPlan,
	getMyAdminCapabilities,
	isAdminConsolePath,
	normalizeAdminEmail,
} from "./admin-api";
import { AdminApiError, toAdminApiError } from "./admin-errors";

describe("admin-api", () => {
	beforeEach(() => {
		rpc.mockReset();
	});

	it("normaliza e-mail com lower(btrim())", () => {
		expect(normalizeAdminEmail("  Admin@Exemplo.TEST ")).toBe(
			"admin@exemplo.test",
		);
	});

	it("lê capabilities e trata Super-Admin como admin da plataforma", async () => {
		rpc.mockResolvedValueOnce({
			data: [{ is_super_admin: true, is_platform_admin: true }],
			error: null,
		});
		await expect(getMyAdminCapabilities()).resolves.toEqual({
			isSuperAdmin: true,
			isPlatformAdmin: true,
		});
		expect(rpc).toHaveBeenCalledWith("get_my_admin_capabilities", undefined);

		rpc.mockResolvedValueOnce({ data: [], error: null });
		await expect(getMyAdminCapabilities()).resolves.toEqual({
			isSuperAdmin: false,
			isPlatformAdmin: false,
		});
	});

	it("envia e-mail normalizado ao conceder admin", async () => {
		rpc.mockResolvedValueOnce({
			data: [
				{
					user_id: "u1",
					email: "a@b.test",
					already_admin: false,
					granted_at: "2026-12-19T12:00:00Z",
					note: null,
				},
			],
			error: null,
		});
		const result = await adminGrantPlatformAdmin("  A@B.Test ", "  ");
		expect(rpc).toHaveBeenCalledWith("admin_grant_platform_admin", {
			p_email: "a@b.test",
			p_note: null,
		});
		expect(result?.alreadyAdmin).toBe(false);
	});

	it("mapeia busca vazia de pilotos para null e lê dono mascarado", async () => {
		rpc.mockResolvedValueOnce({
			data: [
				{
					campaign_id: "c1",
					campaign_name: "Mesa",
					owner_id: "o1",
					owner_masked: "j***@exemplo.test",
					ia_mesa_enabled: true,
					library_enabled: false,
					updated_at: "2026-12-19T12:00:00Z",
				},
			],
			error: null,
		});
		const rows = await adminListPilotCampaigns("   ");
		expect(rpc).toHaveBeenCalledWith("admin_list_pilot_campaigns", {
			p_search: null,
			p_limit: 50,
		});
		expect(rows[0]?.ownerMasked).toBe("j***@exemplo.test");
	});

	it("lookup de plano sem resultado devolve null", async () => {
		rpc.mockResolvedValueOnce({ data: [], error: null });
		await expect(adminLookupUserPlan("x@y.test")).resolves.toBeNull();
	});

	it("traduz 42501 em erro de permissão sem detalhe técnico", async () => {
		rpc.mockResolvedValueOnce({
			data: null,
			error: { code: "42501", message: "permission denied" },
		});
		const error = await getMyAdminCapabilities().catch((e: unknown) => e);
		expect(error).toBeInstanceOf(AdminApiError);
		expect((error as AdminApiError).kind).toBe("permission");
		expect((error as AdminApiError).message).toBe(
			"Sua sessão não tem permissão para esta ação.",
		);
	});

	it("traduz P0002, 22023 e falha de rede", () => {
		expect(toAdminApiError({ code: "P0002", message: "x" }).kind).toBe(
			"not_found",
		);
		expect(toAdminApiError({ code: "22023", message: "x" }).kind).toBe(
			"invalid",
		);
		expect(toAdminApiError(new TypeError("Failed to fetch")).kind).toBe(
			"network",
		);
		expect(toAdminApiError({ code: "XX000", message: "boom" }).message).toBe(
			"O Console Admin não está disponível agora.",
		);
	});

	it("reconhece o caminho do console", () => {
		expect(isAdminConsolePath("/admin")).toBe(true);
		expect(isAdminConsolePath("/admin/planos")).toBe(true);
		expect(isAdminConsolePath("/administracao")).toBe(false);
		expect(isAdminConsolePath("/dashboard")).toBe(false);
	});
});
