import { showToast } from "@/components/ui/toast";
import { discoveryKind } from "./discovery-kind";
import type {
	DiscoveryActivity,
	PlayerDiscovery,
	SceneDiscoveryRow,
} from "./discovery-sync";

/** Conversa que ninguém precisa testar: abre na hora para quem se aproxima. */
export function isFreeTalk(
	clue: Pick<SceneDiscoveryRow, "kind" | "difficulty"> | undefined,
): boolean {
	return Boolean(
		clue && discoveryKind(clue.kind) === "letter" && clue.difficulty <= 1,
	);
}

export function activityOutcome(
	attempt: DiscoveryActivity[number],
	clue: SceneDiscoveryRow | undefined,
): string {
	if (attempt.triggered_body) return "Armadilha acionada";
	if (!attempt.found) return "Busca sem resultado";
	if (attempt.reward_claimed) return "Tesouro recolhido";
	switch (discoveryKind(clue?.kind)) {
		case "treasure":
			return "Tesouro encontrado";
		case "trap":
			return "Armadilha identificada";
		default:
			return isFreeTalk(clue) ? "Conversa aberta" : "Carta encontrada";
	}
}

const hasNoTest = (clue: SceneDiscoveryRow | undefined) =>
	clue?.difficulty === 0 || isFreeTalk(clue);

export function activityRoll(
	attempt: DiscoveryActivity[number],
	clue: SceneDiscoveryRow | undefined,
): string {
	if (hasNoTest(clue)) return "Sem teste";
	// Sem o dado da mesa, quem informou o total foi a própria pessoa.
	return attempt.die === null
		? `Total ${attempt.total} · dado físico, informado`
		: `Total ${attempt.total}`;
}

/** Busca comum sem resultado: o mestre pode liberar outra. */
export const canRetry = (attempt: DiscoveryActivity[number]) =>
	!attempt.found && !attempt.triggered_body && attempt.trap_damage === null;

export const attemptKey = (row: DiscoveryActivity[number]) =>
	`${row.discovery_id}:${row.user_id}:${row.attempted_at}`;

/** O dado gira só na tela de quem examina; este é o tempo dele até parar. */
export const DISCOVERY_ROLL_MS = 4000;

type Seen = { sceneId: string; keys: ReadonlySet<string> };

/** Devolve o que é novo desde a última leitura. A primeira é só o ponto de partida. */
function since<T>(
	seen: Seen | null,
	sceneId: string,
	rows: readonly T[],
	keyOf: (row: T) => string,
): { seen: Seen; fresh: T[] } {
	const known = seen?.sceneId === sceneId ? seen.keys : null;
	return {
		seen: { sceneId, keys: new Set(rows.map(keyOf)) },
		fresh: known ? rows.filter((row) => !known.has(keyOf(row))) : [],
	};
}

/** Avisos de pista de uma tela: o que os jogadores fizeram e o que foi mostrado. */
export function createDiscoveryNotices() {
	let attempts: Seen | null = null;
	let shares: Seen | null = null;
	return {
		attempts(
			sceneId: string,
			rows: DiscoveryActivity,
			clues: readonly SceneDiscoveryRow[],
			/** Testes com o dado ainda girando: o resultado espera por ele. */
			onRolling?: (key: string, rolling: boolean) => void,
		) {
			const next = since(
				attempts,
				sceneId,
				rows,
				(row) => `${attemptKey(row)}:${row.found}:${row.reward_claimed}`,
			);
			attempts = next.seen;
			for (const row of next.fresh.slice(0, 3).reverse()) {
				const clue = clues.find(({ id }) => id === row.discovery_id);
				const title = `${row.actor_name || "Aventureiro"} · ${clue?.label ?? "Descoberta"}`;
				const tell = () =>
					showToast("info", {
						title,
						description: `${activityOutcome(row, clue)} · ${activityRoll(row, clue)}`,
						durationMs: 7000,
					});
				// Recolher o tesouro depois não é um teste novo.
				if (row.die === null || row.reward_claimed || hasNoTest(clue)) {
					tell();
					continue;
				}
				const key = attemptKey(row);
				onRolling?.(key, true);
				showToast("info", {
					title,
					description: "Está examinando. O dado está rolando.",
					durationMs: DISCOVERY_ROLL_MS,
				});
				setTimeout(() => {
					onRolling?.(key, false);
					tell();
				}, DISCOVERY_ROLL_MS);
			}
		},
		staffShares(sceneId: string, rows: readonly SceneDiscoveryRow[]) {
			const next = since(
				shares,
				sceneId,
				rows.filter((row) => row.shared_letter),
				({ id }) => id,
			);
			shares = next.seen;
			for (const row of next.fresh)
				showToast("info", {
					title: `${sharedBy(row.shared_letter) ?? "Um jogador"} mostrou uma carta à mesa`,
					description: row.title,
					durationMs: 7000,
				});
		},
		playerShares(
			sceneId: string,
			rows: readonly PlayerDiscovery[],
			/** A carta aberta nesta tela: quem compartilhou não precisa do aviso. */
			openId: string | null,
			read: (entry: PlayerDiscovery) => void,
		) {
			const next = since(
				shares,
				sceneId,
				rows.filter(({ shareStatus }) => shareStatus === "shared"),
				({ id }) => id,
			);
			shares = next.seen;
			for (const entry of next.fresh) {
				if (entry.id === openId) continue;
				showToast("info", {
					title: `${entry.sharedBy ?? "Alguém do grupo"} mostrou uma carta`,
					description: entry.card?.title,
					action: { label: "Ler", onClick: () => read(entry) },
					durationMs: 12_000,
					closeTouch: true,
				});
			}
		},
	};
}

function sharedBy(letter: SceneDiscoveryRow["shared_letter"]): string | null {
	const name =
		letter && typeof letter === "object" && !Array.isArray(letter)
			? letter.shared_by
			: null;
	return typeof name === "string" && name ? name : null;
}
