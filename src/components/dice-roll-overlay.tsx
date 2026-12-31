import { lazy, Suspense } from "react";

export type AnimatedDie = "d4" | "d6" | "d8" | "d10" | "d12" | "d20" | "d100";

export interface DiceRollOverlayProps {
	open: boolean;
	attributeLabel: string;
	diceType: AnimatedDie;
	modifier?: number;
	onComplete: (value: number) => void;
	onClose: () => void;
}

// O dado 3D traz o three.js inteiro. Ele fica fora do caminho de abrir a
// ficha e a mesa: baixa alguns segundos depois de uma tela com rolagem
// carregar, ou na primeira rolagem se ela vier antes.
const loadRollingDie = () => import("./dice-roll-overlay-3d");
const RollingDie = lazy(() =>
	loadRollingDie().then((m) => ({ default: m.RollingDie })),
);

/** Tempo para a tela carregar os próprios dados antes de disputar a rede. */
export const DICE_PRELOAD_DELAY_MS = 3000;

/** Agenda o download do dado 3D; devolve como cancelar. */
export function scheduleDicePreload(): () => void {
	let idleId: number | undefined;
	const timer = window.setTimeout(() => {
		if (typeof window.requestIdleCallback === "function") {
			idleId = window.requestIdleCallback(() => void loadRollingDie());
		} else {
			void loadRollingDie();
		}
	}, DICE_PRELOAD_DELAY_MS);
	return () => {
		window.clearTimeout(timer);
		if (idleId !== undefined) window.cancelIdleCallback(idleId);
	};
}

// Este módulo só é importado por telas que rolam dados (ficha e mesa): ele
// chegar ao navegador já é o sinal de que o dado vai ser usado.
if (typeof window !== "undefined" && import.meta.env.MODE !== "test") {
	scheduleDicePreload();
}

export function DiceRollOverlay({ open, ...roll }: DiceRollOverlayProps) {
	// Cada rolagem monta de novo: o número da anterior nunca pisca na nova.
	return open ? (
		<Suspense fallback={null}>
			<RollingDie {...roll} />
		</Suspense>
	) : null;
}
