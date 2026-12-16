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

export function activityRoll(
	attempt: DiscoveryActivity[number],
	clue: SceneDiscoveryRow | undefined,
): string {
	return clue?.difficulty === 0 || isFreeTalk(clue)
		? "Sem teste"
		: `Total ${attempt.total}`;
}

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
		) {
			const next = since(
				attempts,
				sceneId,
				rows,
				(row) =>
					`${row.discovery_id}:${row.user_id}:${row.attempted_at}:${row.found}:${row.reward_claimed}`,
			);
			attempts = next.seen;
			for (const row of next.fresh.slice(0, 3).reverse()) {
				const clue = clues.find(({ id }) => id === row.discovery_id);
				showToast("info", {
					title: `${row.actor_name || "Aventureiro"} · ${clue?.label ?? "Descoberta"}`,
					description: `${activityOutcome(row, clue)} · ${activityRoll(row, clue)}`,
					durationMs: 7000,
				});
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
