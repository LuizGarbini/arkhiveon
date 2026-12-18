import { Rectangle, Texture } from "pixi.js";
import { paintTorchFlameSheet, torchFlameSheet } from "./torch-flame-art";

/** Uma textura compartilhada. O ticker só alterna o quadro, sem redesenhar. */
export function createTorchFlameAtlas() {
	const painted = paintTorchFlameSheet();
	if (!painted) return null;
	const { canvas, poses } = painted;
	const { width, height, columns, anchorY } = torchFlameSheet;
	const atlas = Texture.from(canvas);
	const frames = poses.map((pose, frame) => ({
		...pose,
		texture: new Texture({
			source: atlas.source,
			frame: new Rectangle(
				(frame % columns) * width,
				Math.floor(frame / columns) * height,
				width,
				height,
			),
		}),
	}));
	return {
		frames,
		anchorY,
		destroy() {
			for (const frame of frames) frame.texture.destroy();
			atlas.destroy(true);
		},
	};
}
