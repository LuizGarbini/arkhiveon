/**
 * Resultado de uma resolução (salvaguarda, concentração ou dano) mostrado sobre
 * a peça. É só aviso: nenhuma regra ou PV muda aqui.
 */
export const TOKEN_OUTCOME_MS = 2400;

export type SaveVerdict = "passed" | "failed" | "kept" | "lost";

export type TokenOutcome = {
	/** Uma resolução tem sempre a mesma chave, venha do banco ou desta tela. */
	id: string;
	tokenId: string;
	verdict?: SaveVerdict;
	/**
	 * Dano confirmado pela mesa. Só vira número na peça quando ela não tem PV à
	 * vista: com a barra visível, quem fala é a mudança real dos PV.
	 */
	damage?: number;
	/** Esta tela já leu o resultado no painel que usou para resolver. */
	quiet?: true;
};

export type ActiveTokenOutcome = TokenOutcome & { started: number };

type SaveRow = {
	id: string;
	sceneId: string;
	tokenId: string;
	dc: number;
	total: number;
	rollId: string | null;
	damageApplied: number | null;
	concentration: boolean;
};

const isNumber = (value: unknown): value is number =>
	typeof value === "number" && Number.isFinite(value);

/** Lê a linha de `vtt_save_requests` que o Realtime entregou a esta conta. */
export function readAnsweredSave(value: unknown): SaveRow | null {
	if (!value || typeof value !== "object") return null;
	const row = value as Record<string, unknown>;
	if (
		typeof row.id !== "string" ||
		typeof row.scene_id !== "string" ||
		typeof row.token_id !== "string" ||
		!isNumber(row.dc) ||
		!isNumber(row.total) ||
		row.cancelled === true
	)
		return null;
	return {
		id: row.id,
		sceneId: row.scene_id,
		tokenId: row.token_id,
		dc: row.dc,
		total: row.total,
		rollId: typeof row.roll_id === "string" ? row.roll_id : null,
		damageApplied: isNumber(row.damage_applied) ? row.damage_applied : null,
		concentration: isNumber(row.concentration_damage),
	};
}

export function saveOutcome(save: SaveRow): TokenOutcome {
	const passed = save.total >= save.dc;
	const resolved = save.damageApplied !== null;
	return {
		id: `save:${save.id}:${resolved ? "damage" : "answer"}`,
		tokenId: save.tokenId,
		verdict: save.concentration
			? passed
				? "kept"
				: "lost"
			: passed
				? "passed"
				: "failed",
		...(save.damageApplied !== null && { damage: save.damageApplied }),
	};
}

type OutcomeState = {
	activeSceneId: string | null;
	tokenOutcomes: readonly ActiveTokenOutcome[];
	seenTokenOutcomes: readonly string[];
};

/**
 * Cada resultado entra uma única vez. Os que chegam com a aba escondida contam
 * como vistos: ao voltar, a pessoa encontra o histórico, não uma fila de avisos.
 */
export function admitTokenOutcomes(
	state: OutcomeState,
	sceneId: string,
	incoming: readonly TokenOutcome[],
	now: number,
	hidden: boolean,
): Partial<OutcomeState> {
	if (state.activeSceneId !== sceneId) return {};
	const seen = new Set(state.seenTokenOutcomes);
	const fresh = incoming.filter(({ id }) => {
		if (seen.has(id)) return false;
		seen.add(id);
		return true;
	});
	if (!fresh.length) return {};
	return {
		seenTokenOutcomes: [...seen].slice(-400),
		...(!hidden && {
			tokenOutcomes: [
				...state.tokenOutcomes.filter(
					({ started }) => now - started < TOKEN_OUTCOME_MS,
				),
				...fresh.map((outcome) => ({ ...outcome, started: now })),
			],
		}),
	};
}
