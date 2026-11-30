export type EffectBounds = {
	left: number;
	top: number;
	width: number;
	height: number;
};

function seed(value: number) {
	const result = Math.sin(value * 127.1 + 78.233) * 43758.5453;
	return result - Math.floor(result);
}

const wrap = (value: number) => value - Math.floor(value);

export function paintLava(
	ctx: CanvasRenderingContext2D,
	box: EffectBounds,
	strength: number,
	time: number,
) {
	const { left, top, width, height } = box;
	const heat = ctx.createLinearGradient(left, top, left + width, top + height);
	heat.addColorStop(0, "rgba(123, 16, 4, .33)");
	heat.addColorStop(0.45, "rgba(247, 63, 7, .16)");
	heat.addColorStop(1, "rgba(91, 10, 4, .38)");
	ctx.globalAlpha = strength;
	ctx.fillStyle = heat;
	ctx.fillRect(left, top, width, height);

	ctx.globalCompositeOperation = "screen";
	ctx.lineCap = "round";
	for (let i = 0; i < 25; i++) {
		const initial = seed(i + 7);
		const flow = wrap(seed(i + 55) + time * (0.12 + initial * 0.07));
		const x = left + width * (initial * 1.24 - 0.12);
		const y = top + height * (flow * 1.25 - 0.15);
		const drift = Math.sin(time * 1.5 + i * 2.7) * width * 0.15;
		const length = height * (0.1 + seed(i + 26) * 0.23);
		const vein = ctx.createLinearGradient(x, y, x, y + length);
		vein.addColorStop(0, "rgba(255, 74, 7, 0)");
		vein.addColorStop(0.45, "rgba(255, 112, 12, .72)");
		vein.addColorStop(0.7, "rgba(255, 200, 70, .87)");
		vein.addColorStop(1, "rgba(255, 64, 6, 0)");
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.bezierCurveTo(
			x + drift,
			y + length * 0.32,
			x - drift * 1.3,
			y + length * 0.67,
			x + drift * 0.58,
			y + length,
		);
		ctx.strokeStyle = vein;
		ctx.lineWidth = Math.max(1.5, width * (0.008 + initial * 0.014));
		ctx.globalAlpha = strength * (0.18 + initial * 0.48);
		ctx.stroke();
	}
	for (let i = 0; i < 10; i++) {
		const phase = wrap(seed(i + 90) + time * (0.31 + seed(i) * 0.14));
		const x = left + width * seed(i + 16);
		const y = top + height * seed(i + 48);
		const radius = Math.max(0.6, Math.min(width, height) * phase * 0.07);
		ctx.beginPath();
		ctx.ellipse(x, y, radius * 1.6, radius, 0, 0, Math.PI * 2);
		ctx.strokeStyle = "rgb(255, 165, 50)";
		ctx.lineWidth = Math.max(0.65, radius * 0.13);
		ctx.globalAlpha = strength * (1 - phase) * 0.65;
		ctx.stroke();
	}
}

export function paintParticles(
	ctx: CanvasRenderingContext2D,
	kind: "rain" | "snow" | "embers",
	box: EffectBounds,
	strength: number,
	time: number,
) {
	const { left, top, width, height } = box;
	const count = kind === "rain" ? 105 : kind === "snow" ? 72 : 47;
	const size = Math.min(width, height);
	ctx.lineCap = "round";
	for (let i = 0; i < count; i++) {
		const variance = seed(i + 42);
		const initialX = seed(i + 1);
		const initialY = seed(i + 128);
		const fall =
			kind === "rain"
				? 1.15 + variance * 0.9
				: kind === "snow"
					? 0.065 + variance * 0.13
					: -0.12 - variance * 0.21;
		const drift =
			kind === "rain"
				? time * (0.24 + variance * 0.18)
				: Math.sin(time * (0.7 + variance) + initialY * 12) *
					(0.025 + variance * 0.035);
		const phase = wrap(initialY + time * fall);
		const x = left + wrap(initialX + drift) * width;
		const y = top + phase * height;

		ctx.globalAlpha = strength * (0.26 + variance * 0.58);
		ctx.beginPath();
		if (kind === "rain") {
			const streak = size * (0.018 + variance * 0.025);
			ctx.moveTo(x, y);
			ctx.lineTo(x - streak * 0.32, y - streak);
			ctx.lineWidth = Math.max(0.65, size * (0.001 + variance * 0.0014));
			ctx.strokeStyle = "rgb(176, 214, 246)";
			ctx.stroke();
		} else {
			const radius = Math.max(0.65, size * (0.0018 + variance * 0.0045));
			if (kind === "embers") {
				ctx.globalAlpha *= Math.sin(phase * Math.PI) * (0.55 + 0.45 * variance);
				ctx.fillStyle =
					variance > 0.65 ? "rgb(255, 214, 108)" : "rgb(255, 106, 42)";
			} else {
				ctx.fillStyle = "rgb(230, 244, 255)";
			}
			ctx.arc(x, y, radius, 0, Math.PI * 2);
			ctx.fill();
		}
	}
}
