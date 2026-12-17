import { Container, Graphics } from "pixi.js";
import type { FallenKind } from "@/lib/vtt/fallen";
import { traceFallen } from "@/lib/vtt/fallen-shape";
import { cssVarColor } from "@/lib/vtt/status-icon-texture";

/**
 * Peça com 0 PV: o retrato escurece e ganha um símbolo no centro. Caído leva o
 * coração partido em traço; derrotado, um X. A forma diz sozinha, sem depender
 * da cor.
 */
export function fallenMark(radius: number, kind: FallenKind): Container {
	const mark = new Container();
	mark.label = `fallen-${kind}`;
	mark.eventMode = "none";
	const veil = new Graphics();
	veil.circle(0, 0, Math.max(1, radius - 1));
	veil.fill({
		color: cssVarColor("--background", 0x18181b),
		alpha: kind === "defeated" ? 0.72 : 0.58,
	});
	mark.addChild(veil);

	const color = cssVarColor("--destructive", 0xf87171);
	const halo = cssVarColor("--background", 0x18181b);
	const symbol = new Graphics();
	const size = radius * 0.46;
	const draw = (width: number, ink: number) => {
		traceFallen(symbol, size, kind);
		symbol.stroke({ width, color: ink, cap: "round", join: "round" });
	};
	draw(radius * 0.26, halo);
	draw(radius * 0.13, color);
	mark.addChild(symbol);
	return mark;
}
