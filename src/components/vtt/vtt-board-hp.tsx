import { useMemo } from "react";
import { useRPGStore } from "@/lib/store";
import {
	resolveTokenHp,
	selectSheetHealth,
	selectSheetHealthMax,
} from "@/lib/vtt/character-hp";
import { marksDeathFailures } from "@/lib/vtt/fallen";
import {
	historyDamageIsCurrent,
	recentHistoryDamage,
} from "@/lib/vtt/history-damage";
import { tokenHpDelta } from "@/lib/vtt/hp-change";
import {
	canControlVTTToken,
	type VTTCharacterOwner,
} from "@/lib/vtt/permissions";
import { useRollStore } from "@/lib/vtt/roll-store";
import { tokenSheetCharacter } from "@/lib/vtt/token-sheet";
import type { VTTToken } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";
import { saveVTTTokenTempHp } from "./save-vtt-token-temp-hp";
import { type HpSaveOptions, SheetHp } from "./sheet/sheet-hp";

export type WriteBoardToken = (
	id: string,
	patch: Partial<VTTToken>,
	options?: HpSaveOptions,
) => Promise<boolean>;

type HealthState = Pick<ReturnType<typeof useRPGStore.getState>, "characters">;

function tokenHealth(state: HealthState, token: VTTToken) {
	const id = token.hasIndependentSheet ? undefined : token.characterId;
	const character = id
		? state.characters?.find(({ id: characterId }) => characterId === id)
		: undefined;
	const sheets = { characters: state.characters ?? [] };
	const hp = resolveTokenHp({
		tokenHpCurrent: token.hpCurrent,
		tokenHpMax: token.hpMax,
		sheetHealth: selectSheetHealth(sheets, id),
		sheetHealthMax: selectSheetHealthMax(sheets, id),
		characterHealth: character?.health,
		characterHealthMax: character?.healthMax,
	});
	const sheet = hp.fromSheet ? character : undefined;
	return {
		...hp,
		temp: sheet?.tempHealth ?? token.tempHp ?? 0,
		characterId: sheet?.id,
	};
}

export function VTTBoardHp({
	token,
	campaignId,
	canManage,
	userId,
	characterOwners,
	onUpdateToken,
}: {
	token: VTTToken;
	campaignId: string;
	canManage: boolean;
	userId?: string;
	characterOwners: readonly VTTCharacterOwner[];
	onUpdateToken: WriteBoardToken;
}) {
	const id = token.hasIndependentSheet ? undefined : token.characterId;
	const character = useRPGStore((state) =>
		id ? state.characters?.find((item) => item.id === id) : undefined,
	);
	const health = tokenHealth(
		{ characters: character ? [character] : [] },
		token,
	);
	const clone = useVTTStore((state) =>
		token.hasIndependentSheet ? state.tokenSheets?.[token.id] : undefined,
	);
	const entries = useRollStore((state) => state.entries);
	const results = useRollStore((state) => state.results);
	const sessionId = useRollStore((state) => state.sessionId);
	const status = useRollStore((state) => state.status);
	const sceneId = token.sceneId;
	const damage = useMemo(
		() =>
			recentHistoryDamage(
				{ entries, results, sessionId, status },
				{ campaignId, sceneId },
			),
		[entries, results, sessionId, status, campaignId, sceneId],
	);
	if (health.max <= 0) return null;

	const currentTarget = () => {
		const board = useVTTStore.getState();
		if (
			board.activeSceneId !== token.sceneId ||
			board.selectedTokenIds[0] !== token.id
		)
			return undefined;
		const live = board.tokens.find(({ id }) => id === token.id);
		return live?.sceneId === token.sceneId &&
			(board.isGM || (!live.isHidden && live.layer !== "gm")) &&
			canControlVTTToken(
				live,
				userId,
				board.isGM || board.isCoGM,
				characterOwners,
			)
			? live
			: undefined;
	};
	const save: WriteBoardToken = (id, patch, options) =>
		currentTarget()
			? onUpdateToken(id, patch, options)
			: Promise.resolve(false);

	return (
		<SheetHp
			compact
			name={token.name}
			current={health.current}
			max={health.max}
			temp={health.temp}
			dying={marksDeathFailures(
				token,
				character ?? (clone && tokenSheetCharacter(clone)),
			)}
			showMax={canManage || !health.fromSheet}
			historyDamage={damage}
			validateHistoryDamage={(draft) =>
				historyDamageIsCurrent(
					useRollStore.getState(),
					{ campaignId, sceneId },
					draft,
				)
			}
			readLive={() => {
				const live = currentTarget();
				return live ? tokenHealth(useRPGStore.getState(), live) : null;
			}}
			delta={tokenHpDelta(token, canManage)}
			onChange={(next, options) => save(token.id, { hpCurrent: next }, options)}
			onChangeTempHp={
				canManage
					? (next, options) => {
							if (!currentTarget()) return false;
							return saveVTTTokenTempHp(
								token.id,
								health.characterId,
								next,
								save,
								options,
							);
						}
					: undefined
			}
			onWriteValues={
				health.fromSheet
					? undefined
					: (patch, options) =>
							save(
								token.id,
								{
									...(patch.current !== undefined
										? { hpCurrent: patch.current }
										: {}),
									...(patch.temp !== undefined ? { tempHp: patch.temp } : {}),
								},
								options,
							)
			}
		/>
	);
}
