import { harborRandom } from "./harbor-layout";
import {
	type FloorInlay,
	type FloorMotif,
	floorMotifs,
} from "./studio-floor-inlays";

// Uma prancha para o editor, a exportação e as lajes da mesa 3D.
// A margem entre os quatro desenhos evita que as bordas se misturem de longe.
const cell = 512;
let atlas: HTMLCanvasElement | undefined;

const ink = "hsl(219 30% 12%)";
const bronze = "hsl(30 47% 46%)";
const brass = "hsl(39 56% 65%)";
const bone = "hsl(44 37% 80%)";
const peacock = "hsl(184 51% 27%)";
const jade = "hsl(169 33% 46%)";
const lapis = "hsl(220 36% 26%)";
const claret = "hsl(356 45% 30%)";
const arc = Math.PI * 2;
type Context = CanvasRenderingContext2D;
function drawMedallion(ctx: Context, motif: FloorMotif) {
	function repeat(count: number, paint: (index: number) => void, offset = 0) {
		ctx.save();
		ctx.rotate(offset);
		for (let i = 0; i < count; i++) {
			paint(i);
			ctx.rotate(arc / count);
		}
		ctx.restore();
	}
	function finish(fill: string, edge: string, width: number) {
		if (fill) {
			ctx.fillStyle = fill;
			ctx.fill();
		}
		if (width) {
			ctx.strokeStyle = edge;
			ctx.lineWidth = width;
			ctx.stroke();
		}
	}
	function disk(r: number, fill = "", edge = brass, width = 4) {
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, arc);
		finish(fill, edge, width);
	}
	function facets(points: number[], fill: string, edge = ink, width = 2) {
		ctx.beginPath();
		for (let i = 0; i < points.length; i += 2)
			ctx.lineTo(points[i], points[i + 1]);
		ctx.closePath();
		finish(fill, edge, width);
	}
	function diamond(y: number, w: number, h: number, fill: string, edge = ink) {
		facets([0, y - h, w, y, 0, y + h, -w, y], fill, edge);
	}
	function rim(count: number, r: number, half: number, colors: string[]) {
		const x = (r - half) * Math.tan(Math.PI / count);
		const top = (r + half) * Math.tan(Math.PI / count);
		repeat(count, (i) =>
			facets(
				[-x, r - half, x, r - half, top, r + half, -top, r + half],
				colors[i % colors.length],
				ink,
				3,
			),
		);
	}
	function rays(
		count: number,
		y: number,
		end: number,
		half: number,
		a: string,
		b: string,
	) {
		repeat(count, () => {
			facets([-half, y, 0, end, half, y, 0, y - half], a);
			facets([half, y, 0, end, 0, y - half], b);
		});
	}
	function star(points: number, long: number, short: number, fill: string) {
		const outline = [];
		for (let i = 0; i < points * 2; i++) {
			const a = (i * Math.PI) / points,
				r = i % 2 === 0 ? long : short;
			outline.push(Math.cos(a) * r, Math.sin(a) * r);
		}
		facets(outline, fill, brass, 4);
	}

	ctx.lineJoin = "round";
	if (motif === "compass") {
		const octagon = Array.from({ length: 8 }, (_, i) => [
			Math.cos((i * arc) / 8 + arc / 16) * 232,
			Math.sin((i * arc) / 8 + arc / 16) * 232,
		]).flat();
		facets(octagon, ink, bronze, 12);
		facets(octagon, lapis, ink, 4);
		repeat(8, () => {
			facets([-74, 201, 0, 177, 74, 201], peacock, brass, 4);
			diamond(191, 15, 14, bone);
		});
		disk(167, ink, brass, 6);
		rim(48, 151, 9, [jade, peacock, bone, peacock]);
		star(8, 132, 72, peacock);
		ctx.save();
		ctx.rotate(arc / 16);
		rays(8, 65, 121, 13, bronze, brass);
		ctx.restore();
		rays(8, 58, 162, 28, bone, bronze);
		disk(43, peacock);
		star(4, 36, 14, brass);
	} else if (motif === "rose") {
		// Rosácea de seis lóbulos, com arcos entrelaçados e filete de marfim.
		repeat(6, () => {
			ctx.save();
			ctx.translate(0, 134);
			disk(97, ink, bronze, 8);
			disk(83, peacock, bone, 4);
			disk(75, lapis, ink, 6);
			ctx.restore();
		});
		disk(156, ink, brass, 5);
		repeat(6, () => {
			ctx.beginPath();
			ctx.moveTo(0, 25);
			ctx.bezierCurveTo(-26, 62, -127, 136, 0, 213);
			ctx.bezierCurveTo(127, 136, 26, 62, 0, 25);
			finish(peacock, brass, 8);
			diamond(128, 42, 70, jade);
			diamond(128, 30, 53, ink);
			diamond(128, 22, 43, bone);
			diamond(128, 12, 26, claret);
		});
		repeat(6, () => diamond(103, 15, 28, brass), arc / 12);
		disk(74, claret, brass, 6);
		rim(24, 58, 7, [bone, bronze]);
		star(6, 45, 23, brass);
		disk(18, peacock, ink, 3);
	} else if (motif === "vigil") {
		// Duas molduras losangulares e uma ampulheta de pedra.
		diamond(0, 239, 239, bronze);
		diamond(0, 219, 219, ink);
		diamond(0, 196, 196, claret, brass);
		diamond(0, 176, 176, ink);
		repeat(4, () => diamond(165, 18, 37, bone));
		repeat(4, () => diamond(116, 20, 36, brass), arc / 8);
		disk(95, lapis, bronze, 7);
		repeat(2, () => {
			facets([-46, 63, 46, 63, 0, 0], claret, brass, 5);
			facets([-31, 42, 31, 42, 0, 3], bone);
			facets([-56, 66, 56, 66, 55, 77, -55, 77], brass);
			diamond(0, 7, 13, jade);
		});
	} else {
		disk(230, ink, bronze, 9);
		rim(64, 211, 11, [claret, bronze, claret, bone]);
		disk(192, ink, brass, 5);
		repeat(
			12,
			() => {
				facets([-41, 160, 0, 189, 41, 160, 0, 127], claret, bronze, 4);
				diamond(162, 12, 18, bone);
			},
			arc / 24,
		);
		star(12, 184, 112, claret);
		rays(12, 102, 189, 21, brass, bronze);
		disk(110, ink, brass, 7);
		rim(48, 94, 8, [bone, bronze, claret, bronze]);
		rays(12, 47, 81, 12, brass, bronze);
		disk(44, bronze, bone, 5);
		disk(29, claret, ink, 4);
		star(4, 23, 8, bone);
	}
}

function patina(ctx: Context, index: number) {
	const random = harborRandom(372 + index);
	ctx.save();
	ctx.globalCompositeOperation = "source-atop";
	// Tesselas desalinhadas, juntas gastas e falhas na superfície.
	for (let y = -242; y < 242; y += 9) {
		for (let x = -242 + random() * 5; x < 242; x += 9) {
			if (x * x + y * y > 242 * 242) continue;
			ctx.globalAlpha = 0.04 + random() * 0.23;
			ctx.fillStyle = random() < 0.7 ? ink : bone;
			ctx.fillRect(x, y, 8, 8);
			ctx.fillStyle = ink;
			ctx.fillRect(x, y, 1, 9);
			ctx.fillRect(x, y, 9, 1);
		}
	}
	ctx.globalCompositeOperation = "destination-out";
	for (let i = 0; i < 315; i++) {
		const x = random() * 482 - 241,
			y = random() * 482 - 241;
		ctx.globalAlpha = random() * 0.72;
		ctx.fillRect(x, y, 1 + random() * 10, 1 + random() * 8);
	}
	ctx.restore();
}

export function floorAtlas() {
	if (atlas) return atlas;
	if (typeof document === "undefined") return;
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = cell * 2;
	const ctx = canvas.getContext("2d");
	if (!ctx || typeof ctx.bezierCurveTo !== "function") return;
	floorMotifs.forEach((motif, i) => {
		ctx.save();
		ctx.translate(((i % 2) + 0.5) * cell, (Math.floor(i / 2) + 0.5) * cell);
		drawMedallion(ctx, motif);
		patina(ctx, i);
		ctx.restore();
	});
	atlas = canvas;
	return atlas;
}

export function paintFloorInlays(
	ctx: Context,
	inlays: readonly FloorInlay[],
	w: number,
	h: number,
) {
	if (!inlays.length) return;
	const art = floorAtlas();
	if (!art) return;
	ctx.save();
	ctx.globalAlpha = 0.89;
	for (const { col, row, radius, motif } of inlays) {
		const slot = floorMotifs.indexOf(motif);
		ctx.drawImage(
			art,
			(slot % 2) * cell,
			Math.floor(slot / 2) * cell,
			cell,
			cell,
			(col + 0.5 - radius) * w,
			(row + 0.5 - radius) * h,
			2 * radius * w,
			2 * radius * h,
		);
	}
	ctx.restore();
}
