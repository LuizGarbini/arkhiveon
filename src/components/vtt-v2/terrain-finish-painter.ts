import type { TerrainFinish } from "./studio-finish";

const material = {
	harbor: {
		water: "rgb(23, 88, 101)",
		floor: "rgb(108, 108, 94)",
		pavers: "rgb(160, 143, 120)",
		wood: "rgb(113, 72, 42)",
		dirt: "rgb(123, 95, 67)",
		grass: "rgb(58, 77, 47)",
		wall: "rgb(57, 59, 65)",
		door: "rgb(100, 59, 37)",
		shore: "rgba(97, 155, 153, .23)",
		light: "rgba(139, 203, 196, .36)",
	},
	stonework: {
		water: "rgb(36, 88, 96)",
		floor: "rgb(104, 90, 82)",
		pavers: "rgb(151, 132, 106)",
		wood: "rgb(122, 84, 54)",
		dirt: "rgb(108, 81, 57)",
		grass: "rgb(71, 80, 49)",
		wall: "rgb(72, 64, 62)",
		door: "rgb(105, 66, 41)",
		shore: "rgba(111, 146, 142, .24)",
		light: "rgba(157, 193, 185, .29)",
	},
	crypt: {
		water: "rgb(38, 79, 87)",
		floor: "rgb(81, 89, 103)",
		pavers: "rgb(132, 125, 112)",
		wood: "rgb(104, 76, 55)",
		dirt: "rgb(91, 76, 68)",
		grass: "rgb(57, 72, 55)",
		wall: "rgb(45, 48, 59)",
		door: "rgb(94, 65, 46)",
		shore: "rgba(98, 136, 151, .25)",
		light: "rgba(152, 176, 191, .25)",
	},
	cavern: {
		water: "rgb(33, 101, 80)",
		floor: "rgb(58, 67, 64)",
		pavers: "rgb(115, 112, 94)",
		wood: "rgb(88, 77, 52)",
		dirt: "rgb(79, 65, 47)",
		grass: "rgb(56, 83, 47)",
		wall: "rgb(31, 40, 41)",
		door: "rgb(85, 65, 43)",
		shore: "rgba(87, 147, 107, .27)",
		light: "rgba(148, 220, 169, .39)",
	},
};

export function paintTerrainFinish(
	ctx: CanvasRenderingContext2D,
	finish: TerrainFinish,
	w: number,
	h: number,
) {
	const palette = material[finish.style];
	ctx.save();
	ctx.globalCompositeOperation = "multiply";
	for (const { surface, col, row, variant, wetness } of finish.cells) {
		// A rocha natural já traz as próprias variações. Um tom por casa a quadricula.
		if (surface === "pavers" && !wetness) continue;
		if (finish.style !== "crypt" && surface === "floor" && !wetness) continue;
		ctx.globalAlpha =
			(finish.style === "cavern" ? 0.33 : 0.18) + variant * 0.12;
		ctx.fillStyle = palette[surface === "window" ? "wall" : surface];
		ctx.fillRect(col * w, row * h, w, h);
		if (wetness) {
			ctx.globalAlpha = wetness * 0.72;
			ctx.fillStyle =
				surface === "wood" ? "rgb(100, 120, 146)" : "rgb(83, 117, 148)";
			ctx.fillRect(col * w, row * h, w, h);
		}
	}
	ctx.globalCompositeOperation = "source-over";
	ctx.globalAlpha = 1;

	for (const { col, row, side, kind, variant } of finish.edges) {
		ctx.save();
		ctx.translate((col + 0.5) * w, (row + 0.5) * h);
		ctx.scale(w, h);
		ctx.rotate(
			{ north: 0, east: Math.PI / 2, south: Math.PI, west: -Math.PI / 2 }[side],
		);
		if (kind === "cliff") {
			for (let i = 0; i < 4; i++) {
				const n = (variant * 13 + i * 0.37) % 1;
				const x = -0.42 + i * 0.27;
				const face = ctx.createRadialGradient(
					x,
					-0.38,
					0,
					x,
					-0.43,
					0.28 + n * 0.11,
				);
				face.addColorStop(0, "rgba(82, 93, 83, .88)");
				face.addColorStop(0.62, "rgba(31, 39, 38, .88)");
				face.addColorStop(1, "rgba(11, 16, 20, 0)");
				ctx.fillStyle = face;
				ctx.beginPath();
				ctx.ellipse(
					x,
					-0.48 + n * 0.04,
					0.18 + n * 0.05,
					0.27 + n * 0.12,
					n - 0.4,
					0,
					Math.PI * 2,
				);
				ctx.fill();
			}
			ctx.restore();
			continue;
		}
		const depth =
			kind === "bridge"
				? 0.5
				: kind === "shore" && finish.style === "cavern"
					? 0.56
					: 0.35;
		const gradient = ctx.createLinearGradient(0, -0.5, 0, -0.5 + depth);
		gradient.addColorStop(
			0,
			kind === "path" ? "rgba(68, 76, 45, .78)" : "rgba(7, 14, 18, .83)",
		);
		if (kind === "shore")
			gradient.addColorStop(0.44 + variant * 0.19, palette.shore);
		gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
		ctx.fillStyle = gradient;
		ctx.beginPath();
		ctx.moveTo(-0.5, -0.5);
		ctx.lineTo(0.5, -0.5);
		ctx.lineTo(0.5, -0.5 + depth * 0.68);
		ctx.bezierCurveTo(
			0.13,
			-0.5 + depth * (0.8 + variant * 0.2),
			-0.18,
			-0.5 + depth * 1.1,
			-0.5,
			-0.5 + depth * 0.72,
		);
		ctx.closePath();
		ctx.fill();

		if (kind === "shore" || kind === "path") {
			const water = kind === "shore";
			for (let i = 0; i < 5; i++) {
				const noise = (variant * 13 + i * 0.618) % 1;
				const x = -0.43 + i * 0.19 + noise * 0.08;
				const y = -0.48 + noise * depth;
				ctx.fillStyle = water ? palette.shore : "rgba(160, 145, 97, .28)";
				ctx.beginPath();
				ctx.ellipse(
					x,
					y,
					0.022 + noise * 0.034,
					0.009 + noise * 0.012,
					noise - 0.5,
					0,
					Math.PI * 2,
				);
				ctx.fill();
			}
		}
		ctx.restore();
	}

	// The sheen is baked with the ground texture, outside the animation loop.
	for (const { surface, col, row, variant, wetness } of finish.cells) {
		if (!wetness || wetness < 0.55 || variant < 0.63) continue;
		const x = col * w;
		const y = row * h;
		const centerX = x + w * (0.4 + (variant - 0.63) * 0.5);
		const centerY = y + h * (0.32 + (wetness - 0.55) * 0.69);
		const radius = Math.min(w, h) * (0.29 + variant * 0.11);
		const sheen = ctx.createRadialGradient(
			centerX - radius * 0.17,
			centerY - radius * 0.12,
			0,
			centerX,
			centerY,
			radius,
		);
		sheen.addColorStop(0, "rgba(163, 202, 233, .55)");
		sheen.addColorStop(0.4, "rgba(110, 163, 208, .28)");
		sheen.addColorStop(1, "rgba(110, 163, 208, 0)");
		ctx.globalAlpha = wetness * (surface === "wood" ? 0.62 : 0.94);
		ctx.fillStyle = sheen;
		ctx.beginPath();
		ctx.moveTo(centerX - radius, centerY + radius * 0.14);
		ctx.quadraticCurveTo(
			centerX - radius * 0.63,
			centerY - radius * 0.76,
			centerX + radius * 0.05,
			centerY - radius * 0.4,
		);
		ctx.bezierCurveTo(
			centerX + radius * 0.48,
			centerY - radius * 0.51,
			centerX + radius * 0.76,
			centerY - radius * 0.09,
			centerX + radius,
			centerY + radius * 0.19,
		);
		ctx.quadraticCurveTo(
			centerX + radius * 0.19,
			centerY + radius * 0.74,
			centerX - radius,
			centerY + radius * 0.14,
		);
		ctx.fill();
	}
	ctx.globalAlpha = 1;

	// Irregular low-contrast detail gives large uninterrupted surfaces local variation.
	for (const { surface, col, row, variant } of finish.cells) {
		if (surface !== "grass" || variant < 0.61) continue;
		const x = (col + 0.27 + variant * 0.4) * w;
		const y = (row + 0.18 + (1 - variant) * 0.6) * h;
		ctx.fillStyle = "rgba(122, 148, 67, .23)";
		ctx.beginPath();
		ctx.ellipse(
			x,
			y,
			w * variant * 0.19,
			h * variant * 0.06,
			variant - 0.8,
			0,
			Math.PI * 2,
		);
		ctx.fill();
	}
	ctx.restore();
}

export function paintTerrainWater(
	ctx: CanvasRenderingContext2D,
	finish: TerrainFinish,
	cols: number,
	rows: number,
	width: number,
	height: number,
	time: number,
) {
	if (finish.water.length === 0) return;
	const w = width / cols;
	const h = height / rows;
	ctx.save();
	ctx.beginPath();
	for (const { col, row } of finish.water) ctx.rect(col * w, row * h, w, h);
	ctx.clip();
	ctx.strokeStyle = material[finish.style].light;
	ctx.lineWidth = Math.max(0.6, Math.min(w, h) * 0.045);
	for (let row = 0; row <= rows; row += Math.max(2, Math.ceil(rows / 18))) {
		for (let col = 0; col < cols; col += Math.max(3, Math.ceil(cols / 18))) {
			const phase = col * 3.13 + row * 7.17;
			const x = (col + 0.4 + Math.sin(phase) * 0.38) * w;
			const y =
				(((row + (Math.sin(phase) + 1) * 0.9 + time * 0.42) % (rows + 2)) - 1) *
				h;
			const span = w * (1 + Math.cos(phase) * 0.5);
			ctx.globalAlpha = 0.25 + (0.44 * (Math.sin(time * 1.4 + phase) + 1)) / 2;
			ctx.beginPath();
			ctx.moveTo(x, y);
			ctx.bezierCurveTo(
				x + span * 0.3,
				y - h * 0.14,
				x + span * 0.72,
				y + h * 0.18,
				x + span,
				y,
			);
			ctx.stroke();
		}
	}
	ctx.restore();
}
