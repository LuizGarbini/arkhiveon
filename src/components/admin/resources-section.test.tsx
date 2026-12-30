// @vitest-environment jsdom
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import type {
	AuditLogRow,
	FeatureUserRow,
	PilotCampaignRow,
} from "@/lib/admin/admin-api";
import { AdminApiError } from "@/lib/admin/admin-errors";

const api = vi.hoisted(() => ({
	campaigns: vi.fn(),
	set: vi.fn(),
	people: vi.fn(),
	revoke: vi.fn(),
	grant: vi.fn(),
	audit: vi.fn(),
}));

vi.mock("@/lib/admin/admin-api", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/lib/admin/admin-api")>()),
	adminListPilotCampaigns: api.campaigns,
	adminSetCampaignPilot: api.set,
	adminListFeatureUsers: api.people,
	adminRevokeUserFeature: api.revoke,
	adminGrantUserFeature: api.grant,
	adminListAuditLog: api.audit,
}));

import {
	filterFeatureUsers,
	ResourcesSection,
	recentResourceChanges,
} from "./resources-section";

const campaigns: PilotCampaignRow[] = [
	{
		campaignId: "a1b2c3d4-0000-4000-8000-000000000001",
		campaignName: "A Forja dos Deuses",
		ownerId: "o1",
		ownerMasked: "m***@exemplo.com",
		iaMesaEnabled: true,
		libraryEnabled: false,
		vttV2Enabled: false,
		updatedAt: "2026-12-18T22:40:00Z",
	},
	{
		campaignId: "e5f6a7b8-0000-4000-8000-000000000002",
		campaignName: "Sombras de Vael",
		ownerId: "o2",
		ownerMasked: "c***@exemplo.com",
		iaMesaEnabled: false,
		libraryEnabled: true,
		vttV2Enabled: true,
		updatedAt: "2026-12-17T17:05:00Z",
	},
];

const people: FeatureUserRow[] = [
	{
		userId: "u1",
		email: "beta@exemplo.com",
		feature: "vtt_v2",
		grantedByMasked: "g***@exemplo.com",
		grantedAt: "2026-12-30T12:00:00Z",
		note: null,
	},
	{
		userId: "u2",
		email: "outra@exemplo.com",
		feature: "vtt_v2",
		grantedByMasked: null,
		grantedAt: "2026-12-29T12:00:00Z",
		note: null,
	},
];

function auditRow(id: string, action: string): AuditLogRow {
	return {
		id,
		actorId: "a",
		actorMasked: "s***@exemplo.com",
		action,
		targetUserId: null,
		targetUserMasked: null,
		targetCampaignId: "c",
		targetCampaignName: "Sombras de Vael",
		metadata: {},
		createdAt: "2026-12-30T15:00:00Z",
	};
}

const onOpenAudit = vi.fn();

function renderSection() {
	return render(
		<ToastProvider>
			<ResourcesSection onOpenAudit={onOpenAudit} />
		</ToastProvider>,
	);
}

async function ready() {
	await waitFor(() => {
		expect(document.querySelector("[data-pilot-row]")).not.toBeNull();
		expect(document.querySelector("[data-person-row]")).not.toBeNull();
	});
}

const count = (selector: string) => document.querySelectorAll(selector).length;

function tab(id: string) {
	return document.querySelector(`[data-resource-tab="${id}"]`) as HTMLElement;
}

function searchFor(value: string) {
	const input = screen.getByLabelText("Buscar por e-mail ou nome da mesa");
	fireEvent.change(input, { target: { value } });
	fireEvent.submit(input.closest("form") as HTMLFormElement);
}

describe("ResourcesSection", () => {
	beforeEach(() => {
		for (const mock of Object.values(api)) mock.mockReset();
		onOpenAudit.mockReset();
		api.campaigns.mockResolvedValue(campaigns);
		api.people.mockResolvedValue(people);
		api.audit.mockResolvedValue([
			auditRow("1", "enable_vtt_v2_pilot"),
			auditRow("2", "set_user_plan"),
			auditRow("3", "grant_user_feature"),
		]);
	});
	afterEach(cleanup);

	it("mostra cabeçalho, os três recursos e skeleton na carga inicial", () => {
		api.campaigns.mockReturnValue(new Promise(() => {}));
		renderSection();
		expect(screen.getByRole("heading", { name: "Recursos" })).toBeTruthy();
		expect(
			screen.getByText(/Quem não está liberado não vê nenhuma entrada/),
		).toBeTruthy();
		expect(count("[data-resource-card]")).toBe(3);
		expect(
			document.querySelector('[data-resource-card="vtt_v2"]')?.textContent,
		).toContain("Beta fechado");
		expect(document.querySelector("[data-pilot-list-loading]")).not.toBeNull();
	});

	it("lista mesas e pessoas na mesma tabela, com dono mascarado e ID curto", async () => {
		renderSection();
		await ready();
		expect(count("[data-pilot-row]")).toBe(2);
		expect(count("[data-person-row]")).toBe(2);
		expect(document.querySelector("[data-pilot-id]")?.textContent).toBe(
			"ID a1b2c3d4",
		);
		expect(document.querySelector("[data-pilot-owner]")?.textContent).toBe(
			"Dono m***@exemplo.com",
		);
		expect(screen.getByText("Liberado por g***@exemplo.com")).toBeTruthy();
		expect(api.people).toHaveBeenCalledWith("vtt_v2");
		expect(
			document.querySelector("[data-resource-scroll]")?.className,
		).toContain("overflow-x-auto");
	});

	it("abas filtram por pessoas e por mesas", async () => {
		renderSection();
		await ready();
		expect(tab("all").getAttribute("aria-pressed")).toBe("true");
		expect(tab("people").className).toContain("min-h-[44px]");

		fireEvent.click(tab("people"));
		expect(count("[data-pilot-row]")).toBe(0);
		expect(count("[data-person-row]")).toBe(2);
		expect(tab("people").getAttribute("aria-pressed")).toBe("true");

		fireEvent.click(tab("campaigns"));
		expect(count("[data-pilot-row]")).toBe(2);
		expect(count("[data-person-row]")).toBe(0);
	});

	it("busca manda o termo para as mesas e filtra pessoas por e-mail; limpar volta tudo", async () => {
		renderSection();
		await ready();
		api.campaigns.mockResolvedValue([campaigns[1]]);
		searchFor("  beta ");
		await waitFor(() => expect(count("[data-pilot-row]")).toBe(1));
		expect(api.campaigns).toHaveBeenLastCalledWith("beta");
		expect(count("[data-person-row]")).toBe(1);
		expect(screen.getByText("beta@exemplo.com")).toBeTruthy();

		api.campaigns.mockResolvedValue(campaigns);
		fireEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
		await waitFor(() => expect(count("[data-pilot-row]")).toBe(2));
		expect(api.campaigns).toHaveBeenLastCalledWith(null);
		expect(count("[data-person-row]")).toBe(2);
	});

	it("busca sem resultado mostra o estado vazio", async () => {
		renderSection();
		await ready();
		api.campaigns.mockResolvedValue([]);
		searchFor("ninguem");
		expect(
			await screen.findByText("Nada encontrado para esta busca"),
		).toBeTruthy();
	});

	it("liga a Mesa V2 de uma mesa e recarrega lista e alterações", async () => {
		api.set.mockResolvedValue(null);
		renderSection();
		await ready();
		fireEvent.click(
			screen.getByRole("switch", { name: "Mesa V2 de A Forja dos Deuses" }),
		);
		expect(await screen.findByText("Mesa V2 ativada")).toBeTruthy();
		expect(api.set).toHaveBeenCalledWith(
			campaigns[0].campaignId,
			"vtt_v2",
			true,
		);
		await waitFor(() => expect(api.campaigns).toHaveBeenCalledTimes(2));
		expect(api.audit).toHaveBeenCalledTimes(2);
	});

	it("desliga a IA da Mesa de uma mesa chamando a RPC com false", async () => {
		api.set.mockResolvedValue(null);
		renderSection();
		await ready();
		fireEvent.click(
			screen.getByRole("switch", { name: "IA da Mesa de A Forja dos Deuses" }),
		);
		await waitFor(() =>
			expect(api.set).toHaveBeenCalledWith(
				campaigns[0].campaignId,
				"ia_mesa",
				false,
			),
		);
	});

	it("desabilita todos os switches enquanto um salva", async () => {
		api.set.mockReturnValue(new Promise(() => {}));
		renderSection();
		await ready();
		fireEvent.click(
			screen.getByRole("switch", { name: "Mesa V2 de A Forja dos Deuses" }),
		);
		await waitFor(() => {
			const switches = screen.getAllByRole("switch") as HTMLButtonElement[];
			expect(switches.length).toBe(8);
			expect(switches.every((item) => item.disabled)).toBe(true);
		});
	});

	it("erro ao alterar mostra aviso inline", async () => {
		api.set.mockRejectedValue(
			new AdminApiError("unavailable", "falhou", "XX000"),
		);
		renderSection();
		await ready();
		fireEvent.click(
			screen.getByRole("switch", { name: "Mesa V2 de A Forja dos Deuses" }),
		);
		await waitFor(() =>
			expect(
				document.querySelector("[data-pilot-mutation-error]"),
			).not.toBeNull(),
		);
	});

	it("pessoa tem switch só da Mesa V2; IA e Biblioteca aparecem como só por mesa", async () => {
		renderSection();
		await ready();
		const row = document.querySelector("[data-person-row]") as HTMLElement;
		expect(row.querySelectorAll('[role="switch"]').length).toBe(1);
		expect(
			row.querySelector('[data-person-unavailable="ia_mesa"]')?.textContent,
		).toBe("Só por mesa");
		expect(
			row.querySelector('[data-person-unavailable="library"]')?.textContent,
		).toBe("Só por mesa");
	});

	it("desligar o switch da pessoa tira a Mesa V2 e recarrega", async () => {
		api.revoke.mockResolvedValue({ userId: "u1", revoked: true });
		renderSection();
		await ready();
		const toggle = screen.getByRole("switch", {
			name: "Mesa V2 de beta@exemplo.com",
		});
		expect(toggle.getAttribute("aria-checked")).toBe("true");
		expect(toggle.className).toContain("min-h-[44px]");
		fireEvent.click(toggle);
		expect(await screen.findByText("Mesa V2 retirada")).toBeTruthy();
		expect(api.revoke).toHaveBeenCalledWith("u1", "vtt_v2");
		await waitFor(() => expect(api.people).toHaveBeenCalledTimes(2));
	});

	it("Liberar acesso abre o formulário, libera por e-mail e recarrega pessoas", async () => {
		api.grant.mockResolvedValue({
			userId: "u3",
			email: "nova@exemplo.com",
			alreadyGranted: false,
			grantedAt: "2026-12-30T12:00:00Z",
			note: null,
		});
		renderSection();
		await ready();
		expect(document.querySelector("[data-resource-grant-panel]")).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Liberar acesso" }));
		const input = screen.getByLabelText("E-mail da pessoa");
		fireEvent.change(input, { target: { value: "nova@exemplo.com" } });
		fireEvent.submit(input.closest("form") as HTMLFormElement);
		await waitFor(() => expect(api.people).toHaveBeenCalledTimes(2));
		expect(api.grant).toHaveBeenCalledWith("nova@exemplo.com", "vtt_v2");
		fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
		expect(document.querySelector("[data-resource-grant-panel]")).toBeNull();
	});

	it("Últimas alterações mostra só ações de recurso e leva à auditoria", async () => {
		renderSection();
		await ready();
		await waitFor(() => expect(count("[data-resource-change]")).toBe(2));
		expect(screen.getByText(/Ativou Mesa V2 na mesa/)).toBeTruthy();
		expect(screen.queryByText(/Alterou plano/)).toBeNull();
		fireEvent.click(
			screen.getByRole("button", { name: "Ver auditoria completa" }),
		);
		expect(onOpenAudit).toHaveBeenCalledTimes(1);
	});

	it("sessão sem permissão mostra o aviso e Tentar novamente recarrega", async () => {
		api.campaigns.mockRejectedValueOnce(
			new AdminApiError("permission", "sem permissão", "42501"),
		);
		renderSection();
		expect(
			await screen.findByText(
				"Sua sessão não tem mais permissão para gerenciar recursos.",
			),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
		await waitFor(() => expect(count("[data-pilot-row]")).toBe(2));
	});
});

describe("helpers de Recursos", () => {
	it("filterFeatureUsers ignora maiúsculas e termo vazio", () => {
		expect(filterFeatureUsers(people, "")).toHaveLength(2);
		expect(filterFeatureUsers(people, "BETA")).toEqual([people[0]]);
	});

	it("recentResourceChanges limita a cinco e descarta outras ações", () => {
		const rows = [
			auditRow("0", "grant_admin"),
			...Array.from({ length: 7 }, (_, i) =>
				auditRow(String(i + 1), "enable_ia_pilot"),
			),
		];
		const recent = recentResourceChanges(rows);
		expect(recent).toHaveLength(5);
		expect(recent[0].id).toBe("1");
	});
});
