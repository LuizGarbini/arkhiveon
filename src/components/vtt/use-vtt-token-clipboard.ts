import { useEffect, useEffectEvent, useRef } from "react";
import { showToast } from "@/components/ui/toast";
import { useRPGStore } from "@/lib/store";
import { characterSheetOwnsHp } from "@/lib/vtt/character-hp";
import { isVttShortcutBlocked } from "@/lib/vtt/shortcut-guard";
import { shouldConfirmTokenDelete } from "@/lib/vtt/token-actions";
import {
	buildTokenClipboard,
	type PastedToken,
	planTokenPaste,
	tokenClipboardAction,
} from "@/lib/vtt/token-clipboard";
import { tokenSheetCharacter } from "@/lib/vtt/token-sheet";
import type { VTTScene } from "@/lib/vtt/types";
import { useVTTStore } from "@/lib/vtt/vtt-store";

export type PasteTokens = (
	spawns: readonly PastedToken[],
) => Promise<boolean | undefined>;
let pasteQueue = Promise.resolve();

export function useVTTTokenClipboard({
	scene,
	userId,
	onPaste,
	onRequestDelete,
	listen = false,
	enabled = true,
}: {
	scene: VTTScene | null;
	userId?: string;
	onPaste?: PasteTokens;
	onRequestDelete?: () => void;
	listen?: boolean;
	enabled?: boolean;
}) {
	const hasClipboard = useVTTStore((state) =>
		Boolean(
			state.tokenClipboard &&
				state.tokenClipboard.campaignId === scene?.campaignId &&
				state.tokenClipboard.userId === userId,
		),
	);
	const canManage = useVTTStore((state) => state.isGM || state.isCoGM);
	const permitted = enabled && canManage && Boolean(userId && scene);

	const mountGeneration = useRef(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: cada troca de mesa ou conta invalida colagens que ainda esperam na fila.
	useEffect(
		() => () => {
			mountGeneration.current++;
		},
		[scene?.id, userId],
	);

	function currentScene() {
		const state = useVTTStore.getState();
		return permitted &&
			state.activeSceneId === scene?.id &&
			(state.isGM || state.isCoGM)
			? state
			: null;
	}

	function copy() {
		const state = currentScene();
		if (!state || !userId || !scene) return false;
		const characters = useRPGStore.getState().characters;
		const copied = buildTokenClipboard(
			state.selectedTokenIds,
			state.tokens,
			(characterId) =>
				characterSheetOwnsHp(
					characters.find((character) => character.id === characterId),
				),
			(token) => {
				const clone = state.tokenSheets[token.id];
				if (clone) return tokenSheetCharacter(clone);
				return characters.find(
					(character) => character.id === token.characterId,
				);
			},
		);
		if (!copied.length) return false;
		state.setTokenClipboard({
			tokens: copied,
			userId,
			campaignId: scene.campaignId,
		});
		showToast("info", {
			title:
				copied.length === 1
					? "Token copiado"
					: `${copied.length} tokens copiados`,
		});
		return true;
	}

	function paste() {
		if (!scene || !hasClipboard || !onPaste || !currentScene()) return false;
		const generation = mountGeneration.current;
		pasteQueue = pasteQueue
			.then(async () => {
				if (mountGeneration.current !== generation) return;
				const state = currentScene();
				const clipboard = state?.tokenClipboard;
				if (
					!state ||
					!clipboard ||
					clipboard.userId !== userId ||
					clipboard.campaignId !== scene.campaignId
				)
					return;
				const { spawns, nextClipboard } = planTokenPaste(
					clipboard.tokens,
					state.tokens,
					{
						gridType: scene.gridType,
						gridSize: scene.gridSize,
						origin: { x: scene.gridOffsetX, y: scene.gridOffsetY },
						bounds: {
							width: scene.width * scene.mapScale,
							height: scene.height * scene.mapScale,
						},
					},
				);
				if (!spawns.length || (await onPaste(spawns)) === false) return;
				const latest = currentScene();
				if (latest?.tokenClipboard === clipboard)
					latest.setTokenClipboard({ ...clipboard, tokens: nextClipboard });
			})
			.catch(() => {
				// A publicação da cópia emite os próprios erros da mesa.
			});
		return true;
	}

	function handleShortcut(event: KeyboardEvent) {
		const state = currentScene();
		if (!state || event.defaultPrevented) return false;
		const action = tokenClipboardAction(event, {
			canManage: true,
			selectedCount: state.selectedTokenIds.length,
			clipboardCount: hasClipboard
				? (state.tokenClipboard?.tokens.length ?? 0)
				: 0,
		});
		if ((action === "copy" && copy()) || (action === "paste" && paste())) {
			event.preventDefault();
			return true;
		}
		if (
			onRequestDelete &&
			shouldConfirmTokenDelete({
				key: event.key,
				tool: state.activeTool,
				blocked: isVttShortcutBlocked(event),
				count: state.selectedTokenIds.length,
			})
		) {
			event.preventDefault();
			if (!event.repeat) onRequestDelete();
			return true;
		}
		return false;
	}

	const handleWindowShortcut = useEffectEvent(handleShortcut);
	// biome-ignore lint/correctness/useExhaustiveDependencies: o Effect Event lê os dados atuais sem recriar o listener.
	useEffect(() => {
		if (!listen || !permitted) return;
		const handleKey = (event: KeyboardEvent) => handleWindowShortcut(event);
		window.addEventListener("keydown", handleKey);
		return () => window.removeEventListener("keydown", handleKey);
	}, [listen, permitted]);

	return {
		copy,
		paste,
		handleShortcut,
		canManage: permitted,
		canPaste: permitted && hasClipboard && Boolean(onPaste),
	};
}
