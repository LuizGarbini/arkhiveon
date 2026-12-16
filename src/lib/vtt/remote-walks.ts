import type { DragMove } from "./drag-broadcast";
import type { TokenPoseState } from "./token-write-queue";
import type { VTTToken } from "./types";
import { facingFromMove } from "./vision";
import { isTokenDragged, useVTTStore } from "./vtt-store";

const MAX_WALK_STEPS = 16;
const WALK_TIMEOUT_MS = 6000;

type Walk = {
	author: string;
	path: NonNullable<DragMove["path"]>;
	steps: TokenPoseState[];
	timer: ReturnType<typeof setTimeout>;
};

// A fila de escrita pode fundir ordens. O banco confirma A → B enquanto o
// jogador já anunciou B → C. Só a interpolação aguarda o próximo destino.
// A posição de regras, direção, PV e condições continuam seguindo o banco.
export function createRemoteWalks(sceneId: string) {
	const walks = new Map<string, Walk>();
	// Arrasto livre, sem rota: se quem arrastou sumir ou não gravar, a peça volta.
	const drags = new Map<string, ReturnType<typeof setTimeout>>();
	function settle(id: string) {
		drags.delete(id);
		const current = useVTTStore.getState();
		if (current.activeSceneId !== sceneId || isTokenDragged(current, id))
			return;
		const piece = current.tokens.find((t) => t.id === id);
		if (piece && !piece.travelPath)
			current.setTokenTargetPosition(id, piece.x, piece.y);
	}
	function clear(id: string) {
		const walk = walks.get(id);
		if (!walk) return;
		clearTimeout(walk.timer);
		walks.delete(id);
	}
	return {
		observe(batch: readonly DragMove[], author: string) {
			const board = useVTTStore.getState();
			if (board.activeSceneId !== sceneId) return;
			for (const { tokenId: id, path, x, y } of batch) {
				const previous = walks.get(id);
				clearTimeout(drags.get(id));
				drags.delete(id);
				if (!path) {
					clear(id);
					drags.set(
						id,
						setTimeout(() => settle(id), WALK_TIMEOUT_MS),
					);
					continue;
				}
				clear(id);
				if (!author || path.length < 2) continue;
				const token = board.tokens.find((t) => t.id === id);
				if (
					!token ||
					token.travelPath !== path ||
					(!previous && token.x === x && token.y === y)
				)
					continue;
				const rotation = facingFromMove(path[path.length - 2], { x, y });
				if (rotation === null) continue;
				const last = previous?.steps.at(-1);
				const continuous =
					previous?.author === author &&
					last &&
					last.x === path[0].x &&
					last.y === path[0].y;
				const steps = continuous
					? previous.steps.slice(1 - MAX_WALK_STEPS)
					: [];
				steps.push({ x, y, rotation });
				// Se o autor sair antes da confirmação ou perdermos a resposta,
				// o anúncio nunca pode prender a peça fora da última posição gravada.
				const timer = setTimeout(() => {
					walks.delete(id);
					const current = useVTTStore.getState();
					if (current.activeSceneId !== sceneId || isTokenDragged(current, id))
						return;
					const piece = current.tokens.find((t) => t.id === id);
					if (piece?.travelPath === path)
						current.setTokenTargetPosition(id, piece.x, piece.y);
				}, WALK_TIMEOUT_MS);
				walks.set(id, { author, path, steps, timer });
			}
		},
		reconcile(token: VTTToken, patch: Partial<VTTToken>): Partial<VTTToken> {
			const walk = walks.get(token.id);
			if (!walk) return patch;
			if (
				walk.path !== token.travelPath ||
				isTokenDragged(useVTTStore.getState(), token.id)
			) {
				clear(token.id);
				return patch;
			}
			if (patch.targetX === undefined || patch.targetY === undefined)
				return patch;
			let index = walk.steps.length - 1;
			for (; index >= 0; index--) {
				const step = walk.steps[index];
				if (
					step.x === patch.x &&
					step.y === patch.y &&
					step.rotation === patch.rotation
				)
					break;
			}
			if (index < 0 || index === walk.steps.length - 1) {
				clear(token.id);
				return patch;
			}
			walk.steps.splice(0, index + 1);
			return { ...patch, targetX: token.targetX, targetY: token.targetY };
		},
		clear,
		dispose() {
			for (const id of walks.keys()) clear(id);
			for (const timer of drags.values()) clearTimeout(timer);
			drags.clear();
		},
	};
}
