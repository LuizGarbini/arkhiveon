import { lootLabel, splitEvenly } from "@/lib/party-loot";
import type {
	Character,
	LootDelivery,
	PartyLootItem,
	Quest,
} from "@/lib/store/types";
import type { TableFeedEntry, TableRollResult } from "./roll-store";
import type { VTTToken } from "./types";

/** Intervalo que separa duas noites quando ninguém encerrou a anterior. */
const BREAK_MS = 4 * 60 * 60 * 1000;

/** As mensagens e rolagens desta noite, sem as de dias anteriores. */
export function tonight(entries: readonly TableFeedEntry[]) {
	const ordered = [...entries].sort(
		(a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
	);
	let first = ordered.length;
	while (
		first > 0 &&
		(first === ordered.length ||
			Date.parse(ordered[first].createdAt) -
				Date.parse(ordered[first - 1].createdAt) <
				BREAK_MS)
	)
		first--;
	return ordered.slice(first);
}

export function formatDuration(ms: number) {
	const minutes = Math.round(ms / 60_000);
	if (minutes < 1) return "";
	const hours = Math.floor(minutes / 60);
	const rest = String(minutes % 60).padStart(2, "0");
	return hours ? `${hours}h${rest === "00" ? "" : rest}` : `${minutes} min`;
}

export interface SessionFindings {
	label: string;
	who: string | null;
}

export interface SessionDraft {
	date: string;
	duration: string;
	attendees: string[];
	events: string;
}

/** O que a mesa já sabe sobre a noite. O mestre confere e muda o que quiser. */
export function draftSession({
	entries,
	results,
	characters,
	tokens,
	quests,
	findings,
	staffIds,
	seated = new Set(),
	now,
}: {
	entries: readonly TableFeedEntry[];
	results: Readonly<Record<string, TableRollResult>>;
	characters: readonly Character[];
	tokens: readonly VTTToken[];
	quests: readonly Quest[];
	findings: readonly SessionFindings[];
	staffIds: ReadonlySet<string>;
	/** Fichas de jogador na mesa agora, mesmo de quem não escreveu nem rolou. */
	seated?: ReadonlySet<string>;
	now: Date;
}): SessionDraft {
	const night = tonight(entries);
	const start = night[0] ? Date.parse(night[0].createdAt) : null;
	const names = new Map(
		characters.map(({ id, characterName }) => [id, characterName]),
	);

	const played = new Set(seated);
	const naturals = new Map<string, number>();
	let best: { total: number; who?: string; target?: string } | null = null;
	for (const entry of night) {
		if (entry.characterId && names.has(entry.characterId))
			played.add(entry.characterId);
		else {
			const own = characters.filter(
				({ createdBy }) => createdBy === entry.authorId,
			);
			// Quem só conversou conta como presente se tem uma ficha só.
			if (own.length === 1 && !staffIds.has(entry.authorId))
				played.add(own[0].id);
		}
		// A crônica é de todos: rolagem secreta não entra.
		if (entry.kind !== "roll" || entry.isSecret) continue;
		const result = results[entry.id];
		if (!result) continue;
		const who = entry.characterId ? names.get(entry.characterId) : undefined;
		const { faces, count, rolls } = result.details;
		if (who && faces === 20 && count === 1 && rolls[0] === 20)
			naturals.set(who, (naturals.get(who) ?? 0) + 1);
		const hit = result.attackDamage;
		if (hit?.applied && result.total > (best?.total ?? 0)) {
			const target = tokens.find(({ id }) => id === hit.targetId);
			best = {
				total: result.total,
				who,
				target: target && !target.isHidden ? target.name : undefined,
			};
		}
	}

	const fallen = new Map<string, number>();
	for (const token of tokens) {
		if (
			token.characterId ||
			token.isHidden ||
			token.layer !== "token" ||
			!token.hpMax ||
			(token.hpCurrent ?? 1) > 0
		)
			continue;
		fallen.set(token.name, (fallen.get(token.name) ?? 0) + 1);
	}

	const lines: string[] = [];
	for (const { label, who } of findings)
		lines.push(who ? `${who} descobriu: ${label}` : `Descoberta: ${label}`);
	if (fallen.size)
		lines.push(
			`Caíram em combate: ${[...fallen]
				.map(([name, total]) => (total > 1 ? `${total}x ${name}` : name))
				.join(", ")}`,
		);
	if (best)
		lines.push(
			`Maior golpe: ${best.total} de dano${best.who ? `, por ${best.who}` : ""}${best.target ? ` em ${best.target}` : ""}`,
		);
	if (naturals.size)
		lines.push(
			`Vinte natural: ${[...naturals]
				.map(([name, total]) => (total > 1 ? `${name} (${total}x)` : name))
				.join(", ")}`,
		);
	if (start !== null)
		for (const quest of quests)
			if (
				quest.status !== "active" &&
				quest.visibility !== "master_secret" &&
				(quest.updatedAt ?? 0) >= start
			)
				lines.push(
					`Missão ${quest.status === "completed" ? "concluída" : "fracassada"}: ${quest.title}`,
				);

	return {
		date: now.toLocaleDateString("pt-BR"),
		duration: start === null ? "" : formatDuration(now.getTime() - start),
		attendees: characters
			.filter(
				({ id, createdBy }) =>
					played.has(id) ||
					(!played.size && createdBy && !staffIds.has(createdBy)),
			)
			.map(({ id }) => id),
		events: lines.map((line) => `• ${line}`).join("\n"),
	};
}

/** Fichas de jogador com dono online ou na ordem do combate. */
export function seatedCharacters({
	characters,
	tokens,
	staffIds,
	onlineIds,
	fightingTokenIds,
}: {
	characters: readonly Character[];
	tokens: readonly VTTToken[];
	staffIds: ReadonlySet<string>;
	onlineIds: ReadonlySet<string>;
	fightingTokenIds: ReadonlySet<string>;
}): Set<string> {
	const onBoard = new Set<string>();
	const fighting = new Set<string>();
	for (const { id, characterId, hasIndependentSheet } of tokens) {
		if (!characterId || hasIndependentSheet) continue;
		onBoard.add(characterId);
		if (fightingTokenIds.has(id)) fighting.add(characterId);
	}
	const players = characters.filter(
		({ createdBy }) => createdBy && !staffIds.has(createdBy),
	);
	return new Set(
		players
			.filter(
				({ id, createdBy }) =>
					fighting.has(id) ||
					(createdBy &&
						onlineIds.has(createdBy) &&
						// Com várias fichas, conta a que está em cena.
						(onBoard.has(id) ||
							players.filter((other) => other.createdBy === createdBy)
								.length === 1)),
			)
			.map(({ id }) => id),
	);
}

export const SPLIT = "dividir";

/** Escolhas da tela ("", "dividir" ou uma ficha) viram entregas. */
export function planDeliveries(
	loot: readonly PartyLootItem[],
	choices: Readonly<Record<string, string>>,
	present: readonly string[],
): LootDelivery[] {
	return loot.flatMap((item) => {
		const choice = choices[item.id];
		if (!choice) return [];
		// Quem foi desmarcado depois da escolha não recebe: a revisão não o mostra.
		if (choice !== SPLIT && !present.includes(choice)) return [];
		if (choice !== SPLIT)
			return [
				{ lootId: item.id, characterId: choice, quantity: item.quantity },
			];
		const { each } = splitEvenly(item.quantity, present.length);
		return each > 0
			? present.map((characterId) => ({
					lootId: item.id,
					characterId,
					quantity: each,
				}))
			: [];
	});
}

export interface XpAward {
	characterId: string;
	xp: number;
}

/** Os textos de XP e tesouro que ficam escritos na crônica. */
export function describeRewards(
	awards: readonly XpAward[],
	deliveries: readonly LootDelivery[],
	loot: readonly PartyLootItem[],
	nameOf: (characterId: string) => string,
) {
	const same = new Set(awards.map(({ xp }) => xp)).size === 1;
	const xpAwarded = !awards.length
		? ""
		: same
			? `${awards[0].xp.toLocaleString("pt-BR")} XP para ${awards.map(({ characterId }) => nameOf(characterId)).join(", ")}`
			: awards
					.map(
						({ characterId, xp }) =>
							`${nameOf(characterId)}: ${xp.toLocaleString("pt-BR")} XP`,
					)
					.join("; ");
	const byCharacter = new Map<string, string[]>();
	for (const { lootId, characterId, quantity } of deliveries) {
		const item = loot.find(({ id }) => id === lootId);
		if (!item) continue;
		byCharacter.set(characterId, [
			...(byCharacter.get(characterId) ?? []),
			lootLabel(item, quantity),
		]);
	}
	return {
		xpAwarded,
		byCharacter,
		loot: [...byCharacter]
			.map(([id, items]) => `${nameOf(id)}: ${items.join(", ")}`)
			.join("\n"),
	};
}

/** O que a crônica diz que esta ficha ganhou: o inverso de `describeRewards`. */
export function rewardsInChronicle(
	{ xpAwarded, loot }: { xpAwarded?: string; loot?: string },
	characterName: string,
): string[] {
	const own = `${characterName}: `;
	const shared = /^([\d.]+) XP para (.+)$/.exec(xpAwarded ?? "");
	const xp = shared
		? shared[2].split(", ").includes(characterName) && `${shared[1]} XP`
		: xpAwarded
				?.split("; ")
				.find((part) => part.startsWith(own))
				?.slice(own.length);
	const items = loot
		?.split("\n")
		.find((line) => line.startsWith(own))
		?.slice(own.length);
	return [xp && `+${xp}`, items].filter((line) => typeof line === "string");
}
