import { Rectangle, Texture } from "pixi.js";

const FRAME_WIDTH = 80;
const FRAME_HEIGHT = 112;
const FRAME_COLUMNS = 8;
const FRAME_COUNT = 64;
const FLAME_BASE_Y = 91;
const CYCLE = Math.PI * 2;
const EMBER_COUNT = 4;

type Palette = readonly [string, string, string];

function torchPose(frame: number) {
	const t = (frame / FRAME_COUNT) * CYCLE;
	const heat =
		Math.sin(t * 3 + 0.55) * 0.48 +
		Math.sin(t * 7) * 0.31 +
		Math.sin(t * 11 + 0.9) * 0.21;
	return {
		drift: Math.sin(t * 5 + 0.8) * 2.3 + Math.sin(t * 9) * 1.2,
		stretch: heat * 17,
		heat,
	};
}

function fireTongue(
	ctx: CanvasRenderingContext2D,
	baseX: number,
	tipX: number,
	baseY: number,
	height: number,
	width: number,
	colors: Palette,
) {
	const gradient = ctx.createLinearGradient(0, baseY, 0, baseY - height);
	gradient.addColorStop(0, colors[0]);
	gradient.addColorStop(0.46, colors[1]);
	gradient.addColorStop(0.8, colors[2]);
	gradient.addColorStop(1, "rgba(196,31,5,0)");
	ctx.fillStyle = gradient;
	ctx.beginPath();
	ctx.moveTo(baseX - width * 0.6, baseY);
	ctx.bezierCurveTo(
		baseX - width * 1.15,
		baseY - height * 0.19,
		tipX + width * 0.1,
		baseY - height * 0.58,
		tipX,
		baseY - height,
	);
	ctx.bezierCurveTo(
		tipX + width * 0.62,
		baseY - height * 0.65,
		baseX + width * 1.12,
		baseY - height * 0.32,
		baseX + width * 0.58,
		baseY,
	);
	ctx.quadraticCurveTo(baseX, baseY + 6, baseX - width * 0.6, baseY);
	ctx.fill();
}

function paintFrame(
	ctx: CanvasRenderingContext2D,
	frame: number,
	pose: ReturnType<typeof torchPose>,
) {
	const t = (frame / FRAME_COUNT) * CYCLE;
	const x = FRAME_WIDTH / 2;
	const y = FLAME_BASE_Y;
	const { drift, stretch } = pose;
	for (const offset of [0.14, 0.61]) {
		const rise = (frame / FRAME_COUNT + offset) % 1;
		const smokeX = x + Math.sin(rise * 4 + offset * 2) * rise * 6;
		const smokeY = y - 42 - rise * 39;
		const size = 6 + rise * 8;
		const alpha = Math.sin(rise * Math.PI) * (1 - rise) * 0.13;
		const smoke = ctx.createRadialGradient(
			smokeX,
			smokeY,
			0,
			smokeX,
			smokeY,
			size,
		);
		smoke.addColorStop(0, `rgba(157,140,122,${alpha})`);
		smoke.addColorStop(1, "rgba(157,140,122,0)");
		ctx.fillStyle = smoke;
		ctx.fillRect(smokeX - size, smokeY - size, size * 2, size * 2);
	}
	const heat = ctx.createRadialGradient(x, y - 5, 1, x, y - 5, 26);
	heat.addColorStop(0, "rgba(255,175,42,0.57)");
	heat.addColorStop(0.35, "rgba(255,93,19,0.25)");
	heat.addColorStop(1, "rgba(208,42,4,0)");
	ctx.fillStyle = heat;
	ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
	ctx.save();
	ctx.shadowColor = "rgba(255,82,12,0.52)";
	ctx.shadowBlur = 5;
	fireTongue(ctx, x - 1, x + drift, y, 60 + stretch, 15, [
		"#fa691c",
		"#ff8115",
		"#dc3d0b",
	]);
	fireTongue(
		ctx,
		x - 6,
		x - 8 + Math.sin(t * 4 + 0.8) * 4,
		y - 1,
		41 + Math.sin(t * 6) * 11 + stretch * 0.28,
		8,
		["#fb5e19", "#ff9e1c", "#d7500e"],
	);
	fireTongue(
		ctx,
		x + 6,
		x + 8 + Math.sin(t * 5 + 1.7) * 4,
		y - 1,
		38 + Math.sin(t * 8 + 2) * 10 + stretch * 0.23,
		9,
		["#ff7517", "#fda735", "#e34e0e"],
	);
	ctx.restore();
	fireTongue(ctx, x + 1, x + drift * 0.62 + 2, y + 1, 44 + stretch * 0.52, 11, [
		"#ffc24b",
		"#ffeb9e",
		"#ff9b1e",
	]);
	fireTongue(
		ctx,
		x - 2,
		x + Math.sin(t * 4 + 1) * 4,
		y + 1,
		29 + Math.sin(t * 6 + 1) * 3,
		6,
		["#ffe78d", "#fffdeb", "#ffd257"],
	);

	for (let index = 0; index < EMBER_COUNT; index++) {
		const progress = (frame / FRAME_COUNT + index * 0.237) % 1;
		const alpha = Math.sin(progress * Math.PI) * (1 - progress) * 0.9;
		const emberX = x + Math.sin(progress * 4.5 + index * 1.8) * progress * 11;
		const emberY = y - 25 - progress * (45 + index * 3);
		ctx.fillStyle = `rgba(255,173,63,${alpha})`;
		ctx.beginPath();
		ctx.ellipse(emberX, emberY, 1.8 - progress, 2.4 - progress, 0, 0, CYCLE);
		ctx.fill();
	}
}

/** Uma textura compartilhada. O ticker só alterna o quadro, sem redesenhar. */
export function createTorchFlameAtlas() {
	const canvas = document.createElement("canvas");
	canvas.width = FRAME_WIDTH * FRAME_COLUMNS;
	canvas.height = FRAME_HEIGHT * Math.ceil(FRAME_COUNT / FRAME_COLUMNS);
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	const poses = Array.from({ length: FRAME_COUNT }, (_, frame) =>
		torchPose(frame),
	);
	for (let frame = 0; frame < FRAME_COUNT; frame++) {
		const x = (frame % FRAME_COLUMNS) * FRAME_WIDTH;
		const y = Math.floor(frame / FRAME_COLUMNS) * FRAME_HEIGHT;
		ctx.save();
		ctx.beginPath();
		ctx.rect(x, y, FRAME_WIDTH, FRAME_HEIGHT);
		ctx.clip();
		ctx.translate(x, y);
		paintFrame(ctx, frame, poses[frame]);
		ctx.restore();
	}
	const atlas = Texture.from(canvas);
	const frames = Array.from({ length: FRAME_COUNT }, (_, frame) => ({
		...poses[frame],
		texture: new Texture({
			source: atlas.source,
			frame: new Rectangle(
				(frame % FRAME_COLUMNS) * FRAME_WIDTH,
				Math.floor(frame / FRAME_COLUMNS) * FRAME_HEIGHT,
				FRAME_WIDTH,
				FRAME_HEIGHT,
			),
		}),
	}));
	return {
		frames,
		anchorY: FLAME_BASE_Y / FRAME_HEIGHT,
		destroy() {
			for (const frame of frames) frame.texture.destroy();
			atlas.destroy(true);
		},
	};
}
