// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";
import { longsword } from "@/core/rules/thalia.fixture";
import { characterDefaults, useRPGStore } from "../store";
import type { Campaign, Character, InventoryItem } from "./types";

const remote = vi.hoisted(() => ({ create: vi.fn(), activity: vi.fn() }));
vi.mock("../remote-store", async (original) => ({
	...(await original<typeof import("../remote-store")>()),
	createRemoteEntity: remote.create,
	createRemoteActivity: remote.activity,
}));

const campaign = (
	id: string,
	worldId: string,
	myRole: Campaign["myRole"] = "owner",
): Campaign => ({
	id,
	worldId,
	myRole,
	name: id,
	description: "",
	ownerId: "owner",
	createdAt: 1,
});
const weapon: InventoryItem = {
	id: "inv",
	name: "Espada",
	quantity: 2,
	weightLbs: 3,
	location: "equipped",
	campaignItemId: longsword.id,
	proficient: false,
};
const source: Character = {
	...characterDefaults,
	id: "character",
	createdAt: 1,
	characterName: "Personagem",
	inventoryList: [weapon],
};

beforeEach(() => {
	remote.activity.mockReset().mockResolvedValue(undefined);
	remote.create.mockReset().mockImplementation(async (_kind, copy) => {
		if (copy.inventoryList?.some((item: InventoryItem) => item.campaignItemId))
			throw new Error("Item não pertence ao mundo desta campanha.");
	});
	useRPGStore.setState({
		activeCampaignId: "origem",
		campaigns: [
			campaign("origem", "a"),
			campaign("destino", "b"),
			campaign("visitante", "b", "viewer"),
		],
		characters: [source],
		items: [{ ...longsword, worldId: "a" }],
		globalRecordsCount: 0,
		userPlan: "pro",
	});
});

describe("transferência de ficha", () => {
	it("copia a arma para outro mundo com seus dados e sem vínculo inválido", async () => {
		const copy = await useRPGStore
			.getState()
			.transferCharacterToCampaign(source.id, "destino");
		expect(copy?.inventoryList?.[0]).toMatchObject({
			quantity: 2,
			location: "equipped",
			weapon: { proficient: false, damageDice: "1d8" },
		});
		expect(copy?.inventoryList?.[0].campaignItemId).toBeUndefined();
		expect(source.inventoryList?.[0]).toBe(weapon);
		expect(remote.create).toHaveBeenCalledWith("character", copy, "destino");
	});

	it("mantém um vínculo publicado no mundo do destino", async () => {
		useRPGStore.setState({
			campaigns: [campaign("origem", "a"), campaign("destino", "a", "editor")],
			items: [
				{
					...longsword,
					worldId: "a",
					publicationScope: "global",
					visibility: "public",
				},
			],
		});
		remote.create.mockResolvedValueOnce(undefined);
		const copy = await useRPGStore
			.getState()
			.transferCharacterToCampaign(source.id, "destino");
		expect(copy?.inventoryList?.[0].campaignItemId).toBe(longsword.id);
	});

	it("preserva a ficha de origem e não grava histórico se a cópia falhar", async () => {
		remote.create.mockRejectedValueOnce(new Error("Falha de rede"));
		await expect(
			useRPGStore.getState().transferCharacterToCampaign(source.id, "destino"),
		).rejects.toThrow("Falha de rede");
		expect(useRPGStore.getState().characters).toEqual([source]);
		expect(useRPGStore.getState().globalRecordsCount).toBe(0);
		expect(remote.activity).not.toHaveBeenCalled();
	});

	it("impede envio a uma mesa em que a pessoa só pode jogar", async () => {
		await expect(
			useRPGStore
				.getState()
				.transferCharacterToCampaign(source.id, "visitante"),
		).rejects.toThrow("destino");
		expect(remote.create).not.toHaveBeenCalled();
	});

	it("não marca a cópia como falha se apenas o registro de atividade falhar", async () => {
		remote.create.mockResolvedValueOnce(undefined);
		remote.activity.mockRejectedValueOnce(new Error("Sem registro"));
		await expect(
			useRPGStore.getState().transferCharacterToCampaign(source.id, "destino"),
		).resolves.toMatchObject({ characterName: "Personagem" });
		expect(useRPGStore.getState().globalRecordsCount).toBe(1);
	});
});
