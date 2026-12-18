import { expect, it } from "vitest";
import { historyDamageIsCurrent, recentHistoryDamage } from "./history-damage";
import type { FeedSnapshot, TableFeedEntry } from "./roll-store";

const scope = { campaignId: "campaign", sceneId: "map" };
const entry: TableFeedEntry = {
	...scope,
	id: "damage",
	sessionId: "session",
	authorId: "gm",
	characterId: null,
	kind: "roll",
	formula: "1d8",
	label: "Espada · Dano",
	message: null,
	isSecret: false,
	createdAt: "2026-12-11T10:00:00Z",
};

it("restringe os resultados ao dano público confirmado na cena e sessão atuais", () => {
	const entries = [
		entry,
		{
			...entry,
			id: "latest",
			label: "Raio · Dano",
			createdAt: "2026-12-11T10:02:00Z",
		},
		{ ...entry, id: "hidden", isSecret: true },
		{ ...entry, id: "previous", sessionId: "old" },
		{ ...entry, id: "other-map", sceneId: "another" },
		{ ...entry, id: "other-campaign", campaignId: "another" },
		{ ...entry, id: "hit", label: "Espada · Ataque" },
		{ ...entry, id: "waiting" },
		{ ...entry, id: "targeted" },
		{ ...entry, id: "no-damage" },
	];
	const results: FeedSnapshot["results"] = {};
	for (const { id } of entries) {
		if (id === "waiting") continue;
		results[id] = {
			rollId: id,
			total: id === "no-damage" ? 0 : 5,
			details: { formula: "1d8", count: 1, faces: 8, modifier: 0, rolls: [5] },
		};
	}
	results.targeted.attackDamage = { targetId: "guard", applied: false };
	const feed = {
		entries,
		results,
		sessionId: entry.sessionId,
		status: "ready" as const,
	};

	expect(recentHistoryDamage(feed, scope)).toEqual([
		{ id: "latest", amount: 5, label: "Raio · Dano" },
		{ id: "damage", amount: 5, label: "Espada · Dano" },
	]);
	const selected = { id: "damage", amount: 5, label: "Espada · Dano" };
	expect(historyDamageIsCurrent(feed, scope, selected)).toBe(true);
	expect(
		historyDamageIsCurrent({ ...feed, sessionId: "next" }, scope, selected),
	).toBe(false);
	expect(historyDamageIsCurrent(feed, scope, { ...selected, amount: 8 })).toBe(
		false,
	);
});
