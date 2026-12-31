import { lazy, Suspense, useEffect } from "react";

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
// ficha e a mesa: baixa alguns segundos depois, com o navegador ocioso, ou na
// primeira rolagem se ela vier antes.
const loadRollingDie = () => import("./dice-roll-overlay-3d");
const RollingDie = lazy(() =>
	loadRollingDie().then((m) => ({ default: m.RollingDie })),
);

/** Tempo para a tela carregar os próprios dados antes de disputar a rede. */
const PRELOAD_DELAY_MS = 3000;

function preloadLater(): () => void {
	let idleId: number | undefined;
	const timer = window.setTimeout(() => {
		if (typeof window.requestIdleCallback === "function") {
			idleId = window.requestIdleCallback(() => void loadRollingDie());
		} else {
			void loadRollingDie();
		}
	}, PRELOAD_DELAY_MS);
	return () => {
		window.clearTimeout(timer);
		if (idleId !== undefined) window.cancelIdleCallback(idleId);
	};
}

export function DiceRollOverlay({ open, ...roll }: DiceRollOverlayProps) {
	useEffect(preloadLater, []);
	// Cada rolagem monta de novo: o número da anterior nunca pisca na nova.
	return open ? (
		<Suspense fallback={null}>
			<RollingDie {...roll} />
		</Suspense>
	) : null;
}
