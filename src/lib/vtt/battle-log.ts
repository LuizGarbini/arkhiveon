import { create } from "zustand";
import type { DeathState } from "./death-save";
import type { FallenKind } from "./fallen";
import type { SaveVerdict } from "./token-outcomes";
import {
	signedVitalAmount,
	type TokenVitals,
	vitalChanges,
} from "./vital-feedback";

/**
 * A luta contada do lugar de quem olha. Cada aparelho anota só o que a própria
 * mesa já mostrou: peça à vista, PV que aparece na barra, magia que tocou. Nada
 * sai daqui para os outros, então o registro não tem como revelar o que esta
 * pessoa não viu. Rolagens e mensagens continuam no histórico do servidor.
 */
export type BattleWatchToken = {
	name: string;
	vitals?: TokenVitals;
	fallen?: FallenKind;
	/** Só de quem está caído e tem a ficha à vista deste aparelho. */
	death?: DeathState;
};
export type BattleTurn = {
	key: string;
	name: string | null;
	/** Personagem de quem está olhando. */
	mine?: boolean;
	/** Derrotado que a mesa vai pular: não é notícia. */
	passing?: boolean;
};
export type BattleSnapshot = {
	sceneId: string;
	staff: boolean;
	/** undefined: o combate ainda não foi lido. null: não há combate. */
	round: number | null | undefined;
	/** Vez atual. Quem joga fora da vista vem com o nome nulo. */
	turn: BattleTurn | null;
	tokens: ReadonlyMap<string, BattleWatchToken>;
};

export type BattleTone = "combat" | "hurt" | "heal" | "fall" | "magic";
export type BattlePart = {
	id: string;
	name: string;
	/** Mudança vista na barra de PV. */
	delta?: number;
	/** Dano confirmado pela mesa quando a peça não mostra PV. */
	damage?: number;
	verdict?: SaveVerdict;
};
export type BattleLine = {
	id: string;
	at: string;
	tone: BattleTone;
	text?: string;
	parts?: BattlePart[];
	touched: number;
};
export type BattleMoment = {
	id: string;
	tone:
		| "start"
		| "round"
		| "end"
		| "fall"
		| "defeat"
		| "back"
		| "stable"
		| "dead";
	title: string;
	detail?: string;
	/** Queda e derrota juntam num aviso só quem caiu no mesmo golpe. */
	names?: readonly string[];
};

export type BattleEvent =
	| { kind: "start"; turn: BattleTurn | null }
	| {
			kind: "turn";
			round: number;
			newRound: boolean;
			turn: BattleTurn | null;
	  }
	| { kind: "end" }
	| { kind: "vitals"; id: string; name: string; delta: number }
	| { kind: "fall"; id: string; name: string; fallen: FallenKind }
	| { kind: "back"; id: string; name: string }
	| { kind: "death"; id: string; name: string; state: "stable" | "dead" };

/** O que mudou entre dois instantes da mesma vista. Estado inicial não é notícia. */
export function battleEvents(
	before: BattleSnapshot | null,
	now: BattleSnapshot,
): BattleEvent[] {
	if (!before || before.sceneId !== now.sceneId || before.staff !== now.staff)
		return [];
	const events: BattleEvent[] = [];
	for (const [id, token] of now.tokens) {
		const last = before.tokens.get(id);
		if (!last?.vitals || !token.vitals) continue;
		const delta = vitalChanges(last.vitals, token.vitals).reduce(
			(sum, change) => sum + (change.kind === "temporary" ? 0 : change.amount),
			0,
		);
		const { name } = token;
		if (delta) events.push({ kind: "vitals", id, name, delta });
		if (last.vitals.max !== token.vitals.max) continue;
		if (token.fallen && !last.fallen)
			events.push({ kind: "fall", id, name, fallen: token.fallen });
		else if (last.fallen && !token.fallen)
			events.push({ kind: "back", id, name });
		else if (
			last.death === "dying" &&
			(token.death === "stable" || token.death === "dead")
		)
			events.push({ kind: "death", id, name, state: token.death });
	}
	if (before.round === undefined || now.round === undefined) return events;
	if (before.round === null) {
		if (now.round !== null) events.push({ kind: "start", turn: now.turn });
	} else if (now.round === null) events.push({ kind: "end" });
	else if (
		before.round !== now.round ||
		// De uma criatura oculta para outra, quem joga só lê "Vez do mestre".
		(before.turn?.key !== now.turn?.key &&
			Boolean(before.turn?.name || now.turn?.name))
	)
		events.push({
			kind: "turn",
			round: now.round,
			newRound: now.round > before.round,
			turn: now.turn,
		});
	return events;
}

export const turnText = (name: string | null) =>
	name ? `Vez de ${name}` : "Vez do mestre";

const ownTurnText = (turn: BattleTurn | null) =>
	turn?.mine ? "Sua vez" : turnText(turn?.name ?? null);

const verdictText: Record<SaveVerdict, string> = {
	passed: "passou",
	failed: "falhou",
	kept: "manteve a concentração",
	lost: "perdeu a concentração",
};

export function battleLineText(line: BattleLine): string {
	if (!line.parts) return line.text ?? "";
	return line.parts
		.map(({ name, delta, damage, verdict }) => {
			const amount = delta ?? (damage === undefined ? undefined : -damage);
			const hurt =
				amount === undefined
					? ""
					: amount === 0
						? " sem dano"
						: ` ${signedVitalAmount(amount)} PV`;
			if (!verdict) return `${name}${hurt}`;
			return hurt
				? `${name}${hurt} (${verdictText[verdict]})`
				: `${name} ${verdictText[verdict]}`;
		})
		.join(", ");
}

/** Alvos da mesma área chegam em sequência e contam como um só acontecimento. */
const GATHER_MS = 2500;
const KEEP = 250;
const MOMENT_MS = 3200;

type BattleLogState = {
	key: string | null;
	lines: readonly BattleLine[];
	moments: readonly BattleMoment[];
};

export const useBattleLog = create<BattleLogState>(() => ({
	key: null,
	lines: [],
	moments: [],
}));

const storageKey = (key: string) => `arkhiveon-battle:${key}`;

/** Recarregar a aba devolve o que ela já tinha visto nesta cena. */
export function openBattleLog(key: string) {
	if (useBattleLog.getState().key === key) return;
	let lines: BattleLine[] = [];
	try {
		const stored: unknown = JSON.parse(
			sessionStorage.getItem(storageKey(key)) ?? "[]",
		);
		if (Array.isArray(stored)) lines = stored;
	} catch {
		// Registro ilegível: começa em branco.
	}
	useBattleLog.setState({ key, lines, moments: [] });
}

function setLines(lines: readonly BattleLine[]) {
	const { key } = useBattleLog.getState();
	const kept = lines.slice(-KEEP);
	useBattleLog.setState({ lines: kept });
	try {
		if (key) sessionStorage.setItem(storageKey(key), JSON.stringify(kept));
	} catch {
		// Sem espaço, o registro vale até recarregar.
	}
}

function addLine(id: string, tone: BattleTone, text: string, now: number) {
	const { lines } = useBattleLog.getState();
	if (lines.some((line) => line.id === id)) return;
	setLines([
		...lines,
		{ id, tone, text, at: new Date(now).toISOString(), touched: now },
	]);
}

const TURN = "turn:";
/** A vez que só passou por um derrotado não vira linha. */
function dropPassingTurn(now: number) {
	const { lines } = useBattleLog.getState();
	const last = lines.at(-1);
	if (last?.id.startsWith(TURN) && now - last.touched < GATHER_MS)
		setLines(lines.slice(0, -1));
}

function addPart(tone: "hurt" | "heal", part: BattlePart, now: number) {
	const { lines } = useBattleLog.getState();
	const line = lines
		.filter(
			(item) =>
				item.parts && item.tone === tone && now - item.touched < GATHER_MS,
		)
		.at(-1);
	if (!line?.parts) {
		setLines([
			...lines,
			{
				id: crypto.randomUUID(),
				tone,
				at: new Date(now).toISOString(),
				touched: now,
				parts: [part],
			},
		]);
		return;
	}
	const known = line.parts.find(({ id }) => id === part.id);
	const parts = known
		? line.parts.map((item) =>
				item === known
					? {
							...item,
							...part,
							...(part.delta !== undefined && {
								delta: (item.delta ?? 0) + part.delta,
							}),
						}
					: item,
			)
		: [...line.parts, part];
	setLines(
		lines.map((item) =>
			item === line ? { ...line, parts, touched: now } : item,
		),
	);
}

/** Quem caiu ou saiu da luta. No mesmo golpe, todos entram no mesmo aviso. */
function showFall(tone: "fall" | "defeat", name: string) {
	const same = useBattleLog
		.getState()
		.moments.find((moment) => moment.tone === tone);
	const names = [...(same?.names ?? []), name];
	const many = names.length > 1;
	const text: Omit<BattleMoment, "id"> =
		tone === "fall"
			? {
					tone,
					names,
					title: many ? "Caíram em combate" : `${name} caiu`,
					detail: many ? names.join(", ") : "0 PV",
				}
			: { tone, names, title: "Fora de combate", detail: names.join(", ") };
	if (!same) return showMoment(text);
	useBattleLog.setState(({ moments }) => ({
		moments: moments.map((item) =>
			item.id === same.id ? { ...text, id: item.id } : item,
		),
	}));
}

function showMoment(moment: Omit<BattleMoment, "id">) {
	const id = crypto.randomUUID();
	useBattleLog.setState(({ moments }) => ({
		moments: [...moments.slice(-1), { ...moment, id }],
	}));
	setTimeout(
		() =>
			useBattleLog.setState(({ moments }) => ({
				moments: moments.filter((item) => item.id !== id),
			})),
		MOMENT_MS,
	);
}

/** A vez andou com o aviso da rodada ainda na tela: ele acompanha. */
function followTurn(detail: string) {
	useBattleLog.setState((state) =>
		state.moments.some(({ tone }) => tone === "round" || tone === "start")
			? {
					moments: state.moments.map((moment) =>
						moment.tone === "round" || moment.tone === "start"
							? { ...moment, detail }
							: moment,
					),
				}
			: state,
	);
}

export function recordBattle(events: readonly BattleEvent[], now = Date.now()) {
	for (const event of events) {
		const id = crypto.randomUUID();
		switch (event.kind) {
			case "start": {
				addLine(
					id,
					"combat",
					`O combate começou. ${turnText(event.turn?.name ?? null)}.`,
					now,
				);
				showMoment({
					tone: "start",
					title: "O combate começou",
					detail: ownTurnText(event.turn),
				});
				break;
			}
			case "turn": {
				const passing = event.turn?.passing;
				const line = turnText(event.turn?.name ?? null);
				const detail = passing ? undefined : ownTurnText(event.turn);
				dropPassingTurn(now);
				if (event.newRound) {
					addLine(
						id,
						"combat",
						passing
							? `Rodada ${event.round}.`
							: `Rodada ${event.round}. ${line}.`,
						now,
					);
					showMoment({ tone: "round", title: `Rodada ${event.round}`, detail });
				} else if (detail) {
					addLine(`${TURN}${id}`, "combat", `${line}.`, now);
					followTurn(detail);
				}
				break;
			}
			case "end":
				addLine(id, "combat", "O combate terminou.", now);
				showMoment({ tone: "end", title: "O combate terminou" });
				break;
			case "vitals":
				addPart(
					event.delta < 0 ? "hurt" : "heal",
					{ id: event.id, name: event.name, delta: event.delta },
					now,
				);
				break;
			case "fall": {
				const down = event.fallen === "down";
				addLine(
					id,
					"fall",
					down ? `${event.name} caiu com 0 PV.` : `Derrota: ${event.name}.`,
					now,
				);
				showFall(down ? "fall" : "defeat", event.name);
				break;
			}
			case "back":
				addLine(id, "heal", `${event.name} voltou à luta.`, now);
				showMoment({ tone: "back", title: `${event.name} voltou à luta` });
				break;
			case "death": {
				const stable = event.state === "stable";
				addLine(
					id,
					stable ? "heal" : "fall",
					stable
						? `${event.name} está estável, com 0 PV.`
						: `${event.name} falhou três vezes contra a morte.`,
					now,
				);
				showMoment({
					tone: event.state,
					title: stable
						? `${event.name} está estável`
						: `${event.name}: três falhas`,
					detail: stable
						? "Três sucessos contra a morte"
						: "O mestre decide o que acontece",
				});
			}
		}
	}
}

/** Salvaguarda ou dano já mostrado sobre uma peça à vista. */
export function recordOutcome(
	part: BattlePart & { damage?: number },
	now = Date.now(),
) {
	addPart("hurt", part, now);
}

export function recordCast(
	id: string,
	caster: string,
	spell: string | null,
	targets: readonly string[],
	now = Date.now(),
) {
	const aimed = targets.length ? ` em ${targets.join(", ")}` : "";
	addLine(
		`cast:${id}`,
		"magic",
		`${caster} lançou ${spell ?? "uma magia"}${aimed}.`,
		now,
	);
}
