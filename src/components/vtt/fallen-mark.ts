import { Container, Graphics } from "pixi.js";
import type { FallenKind } from "@/lib/vtt/fallen";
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
		if (kind === "defeated") {
			symbol.moveTo(-size, -size).lineTo(size, size);
			symbol.moveTo(size, -size).lineTo(-size, size);
		} else {
			symbol.moveTo(0, size);
			symbol.bezierCurveTo(
				-size * 1.6,
				-size * 0.1,
				-size * 0.9,
				-size * 1.25,
				0,
				-size * 0.45,
			);
			symbol.bezierCurveTo(
				size * 0.9,
				-size * 1.25,
				size * 1.6,
				-size * 0.1,
				0,
				size,
			);
			symbol.moveTo(0, -size * 0.45);
			symbol
				.lineTo(-size * 0.28, -size * 0.1)
				.lineTo(size * 0.22, size * 0.2)
				.lineTo(0, size * 0.6);
		}
		symbol.stroke({ width, color: ink, cap: "round", join: "round" });
	};
	draw(radius * 0.26, halo);
	draw(radius * 0.13, color);
	mark.addChild(symbol);
	return mark;
}
