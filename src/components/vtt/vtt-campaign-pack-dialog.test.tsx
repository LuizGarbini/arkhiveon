// @vitest-environment jsdom

import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	type CampaignPack,
	campaignPackCast,
} from "@/lib/vtt/campaign-pack-create";
import { readyTokenImage } from "@/lib/vtt/ready-tokens";
import { VTTCampaignPackDialog } from "./vtt-campaign-pack-dialog";
import { CAMPAIGN_PACKS } from "./vtt-campaign-packs";

afterEach(cleanup);

const pack: CampaignPack = {
	id: "teste",
	name: "Costa de teste",
	description: "Duas cenas.",
	credit: "Mapas de Fulana (CC BY 4.0).",
	scenes: ["a", "b"].map((id) => ({
		id,
		name: `Cena ${id}`,
		beat: `O que acontece em ${id}.`,
		cover: `/${id}.webp`,
		image: `/${id}.webp`,
		width: 2100,
		height: 1400,
		columns: 30,
		rows: 20,
	})),
};

function open(overrides: Partial<Parameters<typeof VTTCampaignPackDialog>[0]>) {
	const props = {
		open: true,
		campaignId: "camp",
		isFirstScene: true,
		packs: [pack],
		uploadMap: vi.fn(async () => "https://guardado/mapa.webp"),
		onClose: vi.fn(),
		onCreateFolder: vi.fn(async () => {}),
		onCreateScene: vi.fn(async () => {}),
		onCreated: vi.fn(),
		...overrides,
	};
	render(<VTTCampaignPackDialog {...props} />);
	return props;
}

describe("Campanha pronta", () => {
	it("mostra as cenas, o que acontece em cada uma e o crédito", () => {
		open({});
		expect(screen.getByText("Costa de teste")).toBeTruthy();
		expect(screen.getByText("O que acontece em b.")).toBeTruthy();
		expect(screen.getByText("Mapas de Fulana (CC BY 4.0).")).toBeTruthy();
	});

	it("cria a pasta e todas as cenas e abre a primeira", async () => {
		const props = open({});
		fireEvent.click(screen.getByRole("button", { name: "Criar as 2 cenas" }));
		await waitFor(() => expect(props.onClose).toHaveBeenCalled());
		expect(props.onCreateFolder).toHaveBeenCalledTimes(1);
		expect(props.onCreateScene).toHaveBeenCalledTimes(2);
		const [first] = vi.mocked(props.onCreateScene).mock.calls[0];
		expect(props.onCreated).toHaveBeenCalledWith(first.id);
	});

	it("se uma cena falha, diz quantas ficaram prontas e deixa tentar de novo", async () => {
		const uploadMap = vi
			.fn()
			.mockResolvedValueOnce("https://guardado/a.webp")
			.mockRejectedValueOnce(new Error("Sem espaço para o mapa."))
			.mockResolvedValue("https://guardado/b.webp");
		const props = open({ uploadMap });
		fireEvent.click(screen.getByRole("button", { name: "Criar as 2 cenas" }));
		expect((await screen.findByRole("alert")).textContent).toContain(
			"1 de 2 cenas criadas. Sem espaço para o mapa.",
		);
		fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
		await waitFor(() => expect(props.onClose).toHaveBeenCalled());
		expect(props.onCreateFolder).toHaveBeenCalledTimes(1);
		expect(props.onCreateScene).toHaveBeenCalledTimes(2);
	});
});

describe("campanhas que vêm com a mesa", () => {
	it("toda cena tem nome, mapa e grade válidos", () => {
		for (const item of CAMPAIGN_PACKS) {
			expect(item.scenes.length).toBeGreaterThan(1);
			expect(new Set(item.scenes.map(({ id }) => id)).size).toBe(
				item.scenes.length,
			);
			for (const scene of item.scenes) {
				expect(scene.name.trim()).not.toBe("");
				expect(scene.image).toBeTruthy();
				expect(scene.columns).toBeGreaterThan(0);
				expect(scene.width / scene.columns).toBeGreaterThan(10);
				for (const member of campaignPackCast(item, scene)) {
					expect(readyTokenImage(member.token), member.token).toBeTruthy();
					expect(member.at[0]).toBeGreaterThanOrEqual(0);
					expect(member.at[0]).toBeLessThan(scene.columns);
					expect(member.at[1]).toBeGreaterThanOrEqual(0);
					expect(member.at[1]).toBeLessThan(scene.rows);
				}
			}
		}
	});
});
