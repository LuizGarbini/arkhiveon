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
// ficha e a mesa: baixa quando o navegador fica ocioso, ou na primeira
// rolagem se ela vier antes.
const loadRollingDie = () => import("./dice-roll-overlay-3d");
const RollingDie = lazy(() =>
	loadRollingDie().then((m) => ({ default: m.RollingDie })),
);

/** Agenda o download para quando a tela já estiver em uso. */
function preloadWhenIdle(): () => void {
	if (typeof window.requestIdleCallback === "function") {
		const id = window.requestIdleCallback(() => void loadRollingDie(), {
			timeout: 4000,
		});
		return () => window.cancelIdleCallback(id);
	}
	const id = window.setTimeout(() => void loadRollingDie(), 2000);
	return () => window.clearTimeout(id);
}

export function DiceRollOverlay({ open, ...roll }: DiceRollOverlayProps) {
	useEffect(preloadWhenIdle, []);
	// Cada rolagem monta de novo: o número da anterior nunca pisca na nova.
	return open ? (
		<Suspense fallback={null}>
			<RollingDie {...roll} />
		</Suspense>
	) : null;
}
