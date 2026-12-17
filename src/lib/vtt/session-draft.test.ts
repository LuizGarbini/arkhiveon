import { expect, it } from "vitest";
import type { Character, PartyLootItem, Quest } from "@/lib/store/types";
import type { TableFeedEntry, TableRollResult } from "./roll-store";
import {
	describeRewards,
	draftSession,
	formatDuration,
	planDeliveries,
	rewardsInChronicle,
	seatedCharacters,
	tonight,
} from "./session-draft";
import type { VTTToken } from "./types";

const entry = (
	id: string,
	createdAt: string,
	more: Partial<TableFeedEntry> = {},
): TableFeedEntry => ({
	id,
	campaignId: "c",
	sceneId: null,
	sessionId: "s",
	authorId: "mestre",
	characterId: null,
	kind: "chat",
	formula: null,
	label: null,
	message: "oi",
	isSecret: false,
	createdAt,
	...more,
});
const natural = (rollId: string): TableRollResult => ({
	rollId,
	total: 25,
	details: { formula: "1d20+5", count: 1, faces: 20, modifier: 5, rolls: [20] },
});
const people = [
	{ id: "lia", characterName: "Lia", createdBy: "u1" },
	{ id: "bento", characterName: "Bento", createdBy: "u2" },
	{ id: "vigia", characterName: "Vigia", createdBy: "mestre" },
] as Character[];
const token = (more: Partial<VTTToken>) =>
	({
		layer: "token",
		isHidden: false,
		hpMax: 7,
		hpCurrent: 0,
		...more,
	}) as VTTToken;

it("separa a noite de hoje da anterior que ninguém encerrou", () => {
	const night = tonight([
		entry("hoje2", "2026-12-10T22:00:00Z"),
		entry("ontem", "2026-12-03T22:00:00Z"),
		entry("hoje1", "2026-12-10T19:00:00Z"),
	]);
	expect(night.map(({ id }) => id)).toEqual(["hoje1", "hoje2"]);
	expect(tonight([])).toEqual([]);
	expect(formatDuration(3.5 * 3600_000)).toBe("3h30");
	expect(formatDuration(2 * 3600_000)).toBe("2h");
	expect(formatDuration(40 * 60_000)).toBe("40 min");
});

it("monta o rascunho sem contar segredos do mestre", () => {
	const draft = draftSession({
		entries: [
			entry("a", "2026-12-10T19:00:00Z", { kind: "roll", characterId: "lia" }),
			entry("b", "2026-12-10T19:10:00Z", {
				kind: "roll",
				characterId: "vigia",
				isSecret: true,
			}),
			entry("c", "2026-12-10T19:20:00Z", { authorId: "u2" }),
		],
		results: { a: natural("a"), b: natural("b") },
		characters: people,
		tokens: [
			token({ name: "Goblin" }),
			token({ name: "Goblin" }),
			token({ name: "Emboscada", isHidden: true }),
			token({ name: "Lia", characterId: "lia" }),
			token({ name: "Orc", hpCurrent: 3 }),
		],
		quests: [
			{
				title: "Farol",
				status: "completed",
				updatedAt: Date.parse("2026-12-10T21:00:00Z"),
			},
			{
				title: "Traição",
				status: "completed",
				visibility: "master_secret",
				updatedAt: Date.parse("2026-12-10T21:00:00Z"),
			},
			{ title: "Antiga", status: "completed", updatedAt: 1 },
		] as Quest[],
		findings: [{ label: "Alçapão", who: "Bento" }],
		staffIds: new Set(["mestre"]),
		now: new Date("2026-12-10T22:00:00Z"),
	});
	expect(draft.duration).toBe("3h");
	expect(draft.events.split("\n")).toEqual([
		"• Bento descobriu: Alçapão",
		"• Caíram em combate: 2x Goblin",
		"• Vinte natural: Lia",
		"• Missão concluída: Farol",
	]);
	expect(draft.attendees).toContain("lia");
	expect(draft.attendees).toContain("bento");
});

it("divide o saque entre os presentes e descreve a entrega", () => {
	const loot = [
		{ id: "po", name: "Peças de ouro", quantity: 41, coin: "PO" },
		{ id: "manopla", name: "Manopla", quantity: 1 },
		{ id: "fica", name: "Mapa", quantity: 1 },
	] as PartyLootItem[];
	const deliveries = planDeliveries(
		loot,
		{ po: "dividir", manopla: "lia", fica: "" },
		["lia", "bento"],
	);
	expect(deliveries).toEqual([
		{ lootId: "po", characterId: "lia", quantity: 20 },
		{ lootId: "po", characterId: "bento", quantity: 20 },
		{ lootId: "manopla", characterId: "lia", quantity: 1 },
	]);
	// Lia foi desmarcada depois de receber a manopla: a revisão não a mostra.
	expect(planDeliveries(loot, { manopla: "lia" }, ["bento"])).toEqual([]);
	const nameOf = (id: string) => (id === "lia" ? "Lia" : "Bento");
	const same = describeRewards(
		[
			{ characterId: "lia", xp: 1200 },
			{ characterId: "bento", xp: 1200 },
		],
		deliveries,
		loot,
		nameOf,
	);
	expect(same.xpAwarded).toBe("1.200 XP para Lia, Bento");
	expect(same.loot).toBe("Lia: 20 PO, Manopla\nBento: 20 PO");
});

it("conta como presente quem está na mesa, mesmo sem falar nem rolar", () => {
	const seated = (more: Partial<Parameters<typeof seatedCharacters>[0]>) => [
		...seatedCharacters({
			characters: [
				...people,
				{ id: "lia2", characterName: "Outra", createdBy: "u1" } as Character,
			],
			tokens: [
				token({ id: "t1", characterId: "lia" }),
				token({ id: "t2", characterId: "bento" }),
				token({ id: "t3", characterId: "vigia" }),
			],
			staffIds: new Set(["mestre"]),
			onlineIds: new Set<string>(),
			fightingTokenIds: new Set<string>(),
			...more,
		}),
	];
	expect(seated({})).toEqual([]);
	// Com duas fichas, conta a que está em cena. O mestre nunca entra.
	expect(seated({ onlineIds: new Set(["u1", "mestre"]) })).toEqual(["lia"]);
	expect(seated({ fightingTokenIds: new Set(["t2", "t3"]) })).toEqual([
		"bento",
	]);
});

it("cada jogador lê na crônica só o que a própria ficha ganhou", () => {
	const loot = [
		{ id: "po", name: "Peças de ouro", quantity: 41, coin: "PO" },
	] as PartyLootItem[];
	const deliveries = planDeliveries(loot, { po: "dividir" }, ["lia", "bento"]);
	for (const awards of [
		[
			{ characterId: "lia", xp: 100 },
			{ characterId: "bento", xp: 100 },
		],
		[
			{ characterId: "lia", xp: 100 },
			{ characterId: "bento", xp: 1250 },
		],
	]) {
		const told = describeRewards(
			awards,
			deliveries,
			loot,
			(id) => people.find((sheet) => sheet.id === id)?.characterName ?? "",
		);
		expect(rewardsInChronicle(told, "Lia")).toEqual(["+100 XP", "20 PO"]);
		expect(rewardsInChronicle(told, "Bento")[0]).toMatch(
			awards[1].xp === 100 ? /^\+100 XP$/ : /^\+1\.?250 XP$/,
		);
		expect(rewardsInChronicle(told, "Vigia")).toEqual([]);
	}
	expect(rewardsInChronicle({}, "Lia")).toEqual([]);
});
