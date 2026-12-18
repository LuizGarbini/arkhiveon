import type { FallenKind } from "./fallen";

type Pen = {
	moveTo: (x: number, y: number) => unknown;
	lineTo: (x: number, y: number) => unknown;
	bezierCurveTo: (
		ax: number,
		ay: number,
		bx: number,
		by: number,
		x: number,
		y: number,
	) => unknown;
};

/**
 * O traço de quem está com 0 PV, igual na planta e na vista 3D. Caído é um
 * coração partido; derrotado, um X. A forma diz sozinha, sem depender da cor.
 */
export function traceFallen(pen: Pen, size: number, kind: FallenKind) {
	if (kind === "defeated") {
		pen.moveTo(-size, -size);
		pen.lineTo(size, size);
		pen.moveTo(size, -size);
		pen.lineTo(-size, size);
		return;
	}
	pen.moveTo(0, size);
	pen.bezierCurveTo(
		-size * 1.6,
		-size * 0.1,
		-size * 0.9,
		-size * 1.25,
		0,
		-size * 0.45,
	);
	pen.bezierCurveTo(size * 0.9, -size * 1.25, size * 1.6, -size * 0.1, 0, size);
	pen.moveTo(0, -size * 0.45);
	pen.lineTo(-size * 0.28, -size * 0.1);
	pen.lineTo(size * 0.22, size * 0.2);
	pen.lineTo(0, size * 0.6);
}
