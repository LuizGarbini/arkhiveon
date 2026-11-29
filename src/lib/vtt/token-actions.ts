import { selectSheetHealth, selectSheetHealthMax } from "./character-hp";
import type { PastedToken } from "./token-clipboard";

export type TokenPasteMode = "independent" | "linked";

export function prepareTokenPaste(
	spawns: readonly PastedToken[],
	mode: TokenPasteMode,
): PastedToken[] {
	return spawns.map((spawn) => {
		if (mode === "linked" && spawn.characterId)
			return { ...spawn, sheet: undefined };
		if (!spawn.sheet) {
			if (spawn.characterId || spawn.requiresSheet)
				throw new Error(
					`A ficha de ${spawn.name} ainda não está disponível para copiar.`,
				);
			return spawn;
		}
		const sheet = structuredClone(spawn.sheet);
		const source = { characters: [sheet] };
		return {
			...spawn,
			characterId: null,
			npcId: null,
			controlledBy: [],
			hpCurrent:
				spawn.hpCurrent ?? selectSheetHealth(source, sheet.id) ?? sheet.health,
			hpMax:
				spawn.hpMax ??
				selectSheetHealthMax(source, sheet.id) ??
				sheet.healthMax,
			tempHp: spawn.tempHp ?? sheet.tempHealth,
			sheet: {
				...sheet,
				characterName: spawn.name,
				createdBy: undefined,
				sharedWith: undefined,
				entityLinks: [],
			},
		};
	});
}

export function shouldConfirmTokenDelete(input: {
	key: string;
	tool: string;
	blocked: boolean;
	count: number;
}): boolean {
	return (
		input.key === "Delete" &&
		input.tool === "select" &&
		!input.blocked &&
		input.count > 0
	);
}
