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
import type { PilotCampaignRow } from "@/lib/admin/admin-api";
import { AdminApiError } from "@/lib/admin/admin-errors";

const api = vi.hoisted(() => ({
	list: vi.fn(),
	set: vi.fn(),
	featureUsers: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/admin/admin-api", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("@/lib/admin/admin-api")>();
	return {
		...original,
		adminListPilotCampaigns: api.list,
		adminSetCampaignPilot: api.set,
		adminListFeatureUsers: api.featureUsers,
	};
});

import { PilotsSection, shortCampaignId } from "./pilots-section";

const rows: PilotCampaignRow[] = [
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

function renderSection() {
	return render(
		<ToastProvider>
			<PilotsSection />
		</ToastProvider>,
	);
}

async function ready() {
	await waitFor(() =>
		expect(document.querySelector("[data-pilot-row]")).not.toBeNull(),
	);
}

function searchInput() {
	return screen.getByLabelText("Buscar campanha") as HTMLInputElement;
}

describe("PilotsSection", () => {
	beforeEach(() => {
		cleanup();
		api.list.mockReset();
		api.set.mockReset();
		api.list.mockResolvedValue(rows);
	});
	afterEach(() => cleanup());

	it("mostra skeleton sólido na carga inicial", () => {
		api.list.mockReturnValue(new Promise(() => {}));
		renderSection();
		expect(api.list).toHaveBeenCalledWith(null);
		const loading = document.querySelector("[data-pilot-list-loading]");
		expect(loading).not.toBeNull();
		expect(loading?.className).not.toContain("blur");
	});

	it("encurta o ID da campanha", () => {
		expect(shortCampaignId(rows[0].campaignId)).toBe("a1b2c3d4");
	});

	it("mostra dono mascarado, ID curto e contadores com tabular-nums", async () => {
		renderSection();
		await ready();
		const owners = [...document.querySelectorAll("[data-pilot-owner]")].map(
			(el) => el.textContent ?? "",
		);
		expect(owners.some((text) => text.includes("m***@exemplo.com"))).toBe(true);
		expect(
			owners.every((text) => !/[^*]@/.test(text.replace("Dono ", ""))),
		).toBe(true);
		expect(screen.getAllByText("ID a1b2c3d4").length).toBe(2);
		for (const id of document.querySelectorAll("[data-pilot-id]")) {
			expect(id.className).toContain("tabular-nums");
		}
		const counters = [...document.querySelectorAll("[data-pilot-counter]")];
		expect(counters.map((el) => el.textContent)).toEqual(["2", "1", "1", "1"]);
		for (const counter of counters) {
			expect(counter.className).toContain("tabular-nums");
		}
		expect(document.querySelector("[data-pilot-table]")?.className).toContain(
			"md:table",
		);
		expect(document.querySelector("[data-pilot-cards]")?.className).toContain(
			"md:hidden",
		);
	});

	it("busca por termo chama a RPC com o termo e limpar busca recarrega sem filtro", async () => {
		renderSection();
		await ready();
		expect(screen.queryByRole("button", { name: /Limpar busca/ })).toBeNull();
		fireEvent.change(searchInput(), { target: { value: "  Sombras " } });
		fireEvent.submit(
			screen
				.getByRole("button", { name: /Buscar/ })
				.closest("form") as HTMLFormElement,
		);
		await waitFor(() => expect(api.list).toHaveBeenLastCalledWith("Sombras"));
		const clear = await screen.findByRole("button", { name: /Limpar busca/ });
		expect(clear.className).toContain("min-h-[44px]");
		fireEvent.click(clear);
		await waitFor(() => expect(api.list).toHaveBeenLastCalledWith(""));
		expect(searchInput().value).toBe("");
	});

	it("estado vazio mostra a mensagem do filtro", async () => {
		api.list.mockResolvedValue([]);
		renderSection();
		await screen.findByText("Nenhuma campanha encontrada para este filtro");
	});

	it("erro de carregamento mostra Tentar novamente e recarrega", async () => {
		api.list.mockRejectedValueOnce(new Error("boom"));
		renderSection();
		const retry = await screen.findByRole("button", {
			name: "Tentar novamente",
		});
		expect(retry.className).toContain("min-h-[44px]");
		fireEvent.click(retry);
		await ready();
		expect(api.list).toHaveBeenCalledTimes(2);
	});

	it("sessão revogada (42501) mostra aviso de permissão", async () => {
		api.list.mockRejectedValueOnce(
			new AdminApiError(
				"permission",
				"Sua sessão não tem permissão para esta ação.",
				"42501",
			),
		);
		renderSection();
		await screen.findByText(
			"Sua sessão não tem mais permissão para gerenciar pilotos.",
		);
	});

	it("liga Biblioteca PDF, recarrega a lista e mostra toast info sem blur", async () => {
		api.set.mockResolvedValue({
			campaignId: rows[0].campaignId,
			pilot: "library",
			enabled: true,
			changed: true,
		});
		renderSection();
		await ready();
		const toggle = screen.getAllByRole("switch", {
			name: "Biblioteca PDF de A Forja dos Deuses",
		})[0];
		expect(toggle.getAttribute("aria-checked")).toBe("false");
		expect(toggle.className).toContain("min-h-[44px]");
		fireEvent.click(toggle);
		const title = await screen.findByText("Biblioteca PDF ativada");
		expect(api.set).toHaveBeenCalledWith(rows[0].campaignId, "library", true);
		await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
		expect(api.list).toHaveBeenLastCalledWith("");
		expect(title.closest("[class*='backdrop-blur']")?.className).toContain(
			"backdrop-blur-none",
		);
	});

	it("liga a Mesa V2 de uma campanha pela mesma RPC de pilotos", async () => {
		api.set.mockResolvedValue({
			campaignId: rows[0].campaignId,
			pilot: "vtt_v2",
			enabled: true,
			changed: true,
		});
		renderSection();
		await ready();
		const toggle = screen.getAllByRole("switch", {
			name: "Mesa V2 de A Forja dos Deuses",
		})[0];
		expect(toggle.getAttribute("aria-checked")).toBe("false");
		expect(toggle.className).toContain("min-h-[44px]");
		fireEvent.click(toggle);
		expect(await screen.findByText("Mesa V2 ativada")).toBeTruthy();
		expect(api.set).toHaveBeenCalledWith(rows[0].campaignId, "vtt_v2", true);
		await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
	});

	it("desliga a Mesa V2 de uma campanha já liberada", async () => {
		api.set.mockResolvedValue({
			campaignId: rows[1].campaignId,
			pilot: "vtt_v2",
			enabled: false,
			changed: true,
		});
		renderSection();
		await ready();
		const toggle = screen.getAllByRole("switch", {
			name: "Mesa V2 de Sombras de Vael",
		})[0];
		expect(toggle.getAttribute("aria-checked")).toBe("true");
		fireEvent.click(toggle);
		await waitFor(() =>
			expect(api.set).toHaveBeenCalledWith(rows[1].campaignId, "vtt_v2", false),
		);
	});

	it("desliga IA da Mesa chamando a RPC com false", async () => {
		api.set.mockResolvedValue({
			campaignId: rows[0].campaignId,
			pilot: "ia_mesa",
			enabled: false,
			changed: true,
		});
		renderSection();
		await ready();
		fireEvent.click(
			screen.getAllByRole("switch", {
				name: "IA da Mesa de A Forja dos Deuses",
			})[0],
		);
		await screen.findByText("IA da Mesa desativada");
		expect(api.set).toHaveBeenCalledWith(rows[0].campaignId, "ia_mesa", false);
	});

	it("erro ao alterar piloto mostra aviso inline e toast", async () => {
		api.set.mockRejectedValue(
			new AdminApiError(
				"permission",
				"Sua sessão não tem permissão para esta ação.",
				"42501",
			),
		);
		renderSection();
		await ready();
		fireEvent.click(
			screen.getAllByRole("switch", {
				name: "IA da Mesa de A Forja dos Deuses",
			})[0],
		);
		await screen.findByText("Não foi possível alterar o piloto");
		expect(
			document.querySelector("[data-pilot-mutation-error]")?.textContent,
		).toBe("Sua sessão não tem permissão para esta ação.");
		expect(api.list).toHaveBeenCalledTimes(1);
	});

	it("input de busca usa placeholder legível e sem borda destructive", () => {
		api.list.mockReturnValue(new Promise(() => {}));
		renderSection();
		const input = searchInput();
		expect(input.className).toContain("placeholder:text-muted-foreground!");
		const search = screen.getByRole("button", { name: /Buscar/ });
		expect(search.className).toContain("bg-primary");
		expect(search.className).toContain("bg-none");
	});
});

describe("Polimentos da SA-5", () => {
	beforeEach(() => cleanup());
	afterEach(() => cleanup());

	it("placeholder curto da busca em Pilotos", async () => {
		api.list.mockResolvedValue(rows);
		renderSection();
		await ready();
		expect(searchInput().placeholder).toBe("ID, nome ou e-mail do dono");
	});

	it("Buscar de Pilotos é roxo chapado, igual ao Conceder admin", async () => {
		api.list.mockResolvedValue(rows);
		renderSection();
		await ready();
		const buscar = screen.getByRole("button", { name: /^Buscar$/ });
		expect(buscar.className).toContain("bg-primary");
		expect(buscar.className).toContain("bg-none");
		expect(buscar.className).not.toContain("linear-gradient");
	});

	it("desabilita todos os toggles de Pilotos enquanto um salva", async () => {
		api.list.mockResolvedValue(rows);
		let release: () => void = () => {};
		api.set.mockReturnValue(
			new Promise<void>((resolve) => {
				release = resolve;
			}),
		);
		renderSection();
		await ready();
		const switches = Array.from(
			document.querySelectorAll<HTMLButtonElement>("[data-pilot-switch]"),
		);
		expect(switches.length).toBeGreaterThan(2);
		fireEvent.click(switches[0]);
		await waitFor(() => {
			for (const sw of document.querySelectorAll<HTMLButtonElement>(
				"[data-pilot-switch]",
			)) {
				expect(sw.disabled).toBe(true);
			}
		});
		release();
		await waitFor(() => {
			for (const sw of document.querySelectorAll<HTMLButtonElement>(
				"[data-pilot-switch]",
			)) {
				expect(sw.disabled).toBe(false);
			}
		});
	});
});
