import type { Layer } from "./scene-preview";
import type { TerrainFinish } from "./studio-finish";
import { paintFloorInlays } from "./studio-floor-art";
import type { FloorInlay } from "./studio-floor-inlays";
import { laidStonePattern, paintRaggedPaving } from "./studio-laid-stone";
import {
	type StudioMap,
	type Surface,
	studioOpeningIsHorizontal,
	studioWallNeighbors,
	type Tiles,
} from "./studio-model";
import { paintRockGround } from "./studio-rock-ground";
import { paintTerrainFinish } from "./terrain-finish-painter";

const tileColors: Record<Surface, [number, number, number]> = {
	floor: [89, 81, 83],
	pavers: [92, 83, 72],
	wood: [98, 62, 38],
	dirt: [96, 72, 45],
	grass: [49, 80, 63],
	water: [26, 76, 90],
	wall: [64, 69, 84],
	door: [114, 72, 47],
	window: [64, 69, 84],
};

const textureCell: Record<Surface, number> = {
	floor: 0,
	pavers: 0,
	grass: 1,
	water: 2,
	wall: 3,
	door: 4,
	window: 3,
	wood: 4,
	dirt: 5,
};

function paintStoneCourses(
	ctx: CanvasRenderingContext2D,
	col: number,
	row: number,
	width: number,
	height: number,
	slate: boolean,
) {
	const courses = slate ? 2 : 3;
	const courseHeight = height / courses;
	const stonesPerCell = slate ? 1 : 2;
	const stoneWidth = width / stonesPerCell;
	const gap = Math.min(width, height) * 0.035;
	ctx.save();
	ctx.translate(col * width, row * height);
	ctx.beginPath();
	ctx.rect(0, 0, width + 0.4, height + 0.4);
	ctx.clip();
	for (let course = 0; course < courses; course++) {
		const courseId = row * courses + course;
		const stagger = courseId % 2 === 0 ? 0 : 0.5;
		for (
			let index = Math.floor(-stagger);
			index + stagger < stonesPerCell;
			index++
		) {
			const stoneId = col * stonesPerCell + index;
			const hash =
				(Math.imul(stoneId + 13, 374761393) ^
					Math.imul(courseId + 7, 668265263)) >>>
				0;
			const x = (index + stagger) * stoneWidth + gap / 2;
			const y = course * courseHeight + gap / 2;
			const w = stoneWidth - gap;
			const h = courseHeight - gap;
			const hue = slate ? 202 + (hash % 28) : 32 + (hash % 15);
			const light = (slate ? 37 : 42) + ((hash >>> 12) % 18);
			ctx.beginPath();
			ctx.roundRect(x, y, w, h, gap * (0.65 + (hash % 5) / 12));
			ctx.fillStyle = `hsla(${hue}, 15%, ${light}%, ${slate ? 0.67 : 0.8})`;
			ctx.fill();
			ctx.strokeStyle = slate
				? "rgba(16, 21, 32, .79)"
				: "rgba(32, 26, 21, .55)";
			ctx.lineWidth = gap * 0.52;
			ctx.stroke();
			ctx.fillStyle = slate
				? "rgba(188, 209, 232, .26)"
				: "rgba(243, 225, 195, .19)";
			ctx.fillRect(x + gap, y + gap * 0.65, w - gap * 2, gap * 0.48);
		}
	}
	ctx.restore();
}

export function drawGround(
	ctx: CanvasRenderingContext2D,
	map: Pick<StudioMap, "width" | "height">,
	tiles: Tiles,
	width: number,
	height: number,
	grid: boolean,
	background?: HTMLImageElement | null,
	textures?: HTMLImageElement | null,
	transparent = false,
	finish?: TerrainFinish,
	inlays?: readonly FloorInlay[],
) {
	if (background) ctx.drawImage(background, 0, 0, width, height);
	else if (!transparent) {
		const base = ctx.createRadialGradient(
			width * 0.42,
			height * 0.4,
			0,
			width * 0.5,
			height * 0.5,
			width * 0.7,
		);
		base.addColorStop(0, "rgb(39, 35, 49)");
		base.addColorStop(1, "rgb(19, 16, 28)");
		ctx.fillStyle = base;
		ctx.fillRect(0, 0, width, height);
	}
	const w = width / map.width;
	const h = height / map.height;
	const naturalRock =
		finish?.style === "cavern" && paintRockGround(ctx, finish, w, h);
	const slabs =
		finish?.style === "stonework" || finish?.style === "harbor"
			? laidStonePattern(ctx, "slabs", w, h)
			: null;
	const setts = finish ? laidStonePattern(ctx, "setts", w, h) : null;
	for (const [key, tile] of Object.entries(tiles)) {
		if (naturalRock && tile === "floor") continue;
		const laid = tile === "floor" ? slabs : tile === "pavers" ? setts : null;
		if (laid) {
			const [col, row] = key.split(",").map(Number);
			ctx.fillStyle = laid;
			ctx.fillRect(col * w, row * h, w + 0.4, h + 0.4);
			continue;
		}
		const [col, row] = key.split(",").map(Number);
		const x = col * w;
		const y = row * h;
		if (textures) {
			const cell = textureCell[tile];
			const texWidth = textures.naturalWidth / 3;
			const texHeight = textures.naturalHeight / 2;
			const patchW = texWidth / 3;
			const patchH = texHeight / 3;
			ctx.drawImage(
				textures,
				(cell % 3) * texWidth + (col % 3) * patchW,
				Math.floor(cell / 3) * texHeight + (row % 3) * patchH,
				patchW,
				patchH,
				x,
				y,
				w + 0.4,
				h + 0.4,
			);
		} else {
			const shade = ((col * 23 + row * 37) % 13) - 6;
			ctx.fillStyle = `rgb(${tileColors[tile].map((v) => v + shade).join(",")})`;
			ctx.fillRect(x, y, w + 0.4, h + 0.4);
		}
		const slate = tile === "floor" && finish?.style === "crypt";
		if (tile === "pavers" || slate) {
			paintStoneCourses(ctx, col, row, w, h, slate);
			continue;
		}
		ctx.lineWidth = Math.max(1, w * 0.045);
		if (tile === "wall" || tile === "door" || tile === "window") {
			ctx.fillStyle = "rgba(0, 0, 0, .36)";
			ctx.fillRect(x, y + h * 0.7, w, h * 0.3);
			ctx.fillStyle = "rgba(238, 227, 252, .17)";
			ctx.fillRect(x, y, w, h * 0.12);
			ctx.strokeStyle = "rgba(13, 11, 20, .55)";
			ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
			if (tile === "door") {
				ctx.fillStyle = "rgb(198, 164, 111)";
				ctx.beginPath();
				ctx.arc(x + w * 0.71, y + h * 0.49, w * 0.055, 0, Math.PI * 2);
				ctx.fill();
			} else if (tile === "window") {
				const horizontal = studioOpeningIsHorizontal(
					studioWallNeighbors(tiles, col, row),
				);
				ctx.save();
				ctx.translate(x + w / 2, y + h / 2);
				if (!horizontal) ctx.rotate(Math.PI / 2);
				const along = horizontal ? w : h;
				const across = horizontal ? h : w;
				ctx.fillStyle = "rgb(173, 155, 123)";
				ctx.fillRect(
					-along * 0.41,
					-across * 0.17,
					along * 0.82,
					across * 0.34,
				);
				ctx.fillStyle = "rgb(41, 81, 97)";
				for (const side of [-1, 1])
					ctx.fillRect(
						side * along * 0.205 - along * 0.17,
						-across * 0.12,
						along * 0.34,
						across * 0.24,
					);
				ctx.restore();
			}
		} else if (!finish && (tile === "floor" || tile === "wood")) {
			ctx.strokeStyle = "rgba(20, 16, 22, .28)";
			ctx.strokeRect(x, y, w, h);
		} else if (!textures) {
			ctx.strokeStyle =
				tile === "water"
					? "rgba(159, 232, 237, .24)"
					: "rgba(176, 201, 148, .2)";
			ctx.beginPath();
			ctx.moveTo(x + w * 0.2, y + h * 0.65);
			ctx.quadraticCurveTo(
				x + w * 0.52,
				y + h * 0.43,
				x + w * 0.75,
				y + h * 0.58,
			);
			ctx.stroke();
		}
	}
	if (finish && setts) paintRaggedPaving(ctx, finish, setts, w, h);
	if (finish) paintTerrainFinish(ctx, finish, w, h);
	if (inlays) paintFloorInlays(ctx, inlays, w, h);
	if (!grid) return;
	ctx.strokeStyle = "rgba(222, 206, 245, .16)";
	ctx.lineWidth = 1;
	ctx.beginPath();
	for (let col = 1; col < map.width; col++) {
		ctx.moveTo(col * w, 0);
		ctx.lineTo(col * w, height);
	}
	for (let row = 1; row < map.height; row++) {
		ctx.moveTo(0, row * h);
		ctx.lineTo(width, row * h);
	}
	ctx.stroke();
}

export function drawProps(
	ctx: CanvasRenderingContext2D,
	map: StudioMap,
	images: ReadonlyMap<string, HTMLImageElement>,
	layer: Layer,
	width: number,
	height: number,
	player: boolean,
	selected: string | null,
) {
	if (!map.layers[layer]) return;
	for (const item of map.props) {
		if (
			item.layer !== layer ||
			!item.visible ||
			(player && item.audience === "gm")
		)
			continue;
		const image = images.get(item.asset);
		if (!image) continue;
		const size = (item.size * width) / map.width;
		const ratio = image.naturalWidth / image.naturalHeight;
		const drawW = size * Math.min(1, ratio);
		const drawH = size * Math.min(1, 1 / ratio);
		ctx.save();
		ctx.translate(item.point.x * width, item.point.y * height);
		ctx.rotate((item.angle * Math.PI) / 180);
		if (map.finish) {
			ctx.shadowColor = "rgba(8, 11, 13, .74)";
			ctx.shadowBlur = Math.min(15, size * 0.15);
			ctx.shadowOffsetY = size * 0.08;
		}
		ctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
		ctx.shadowColor = "transparent";
		if (!player && item.id === selected) {
			ctx.strokeStyle = "rgba(218, 197, 255, .94)";
			ctx.lineWidth = 1.5;
			ctx.setLineDash([4, 3]);
			ctx.strokeRect(-drawW / 2, -drawH / 2, drawW, drawH);
		}
		ctx.restore();
	}
}
