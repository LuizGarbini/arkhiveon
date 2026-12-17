import { type Box3, Vector3 } from "three";

export function studioOverviewHeight(
	bounds: Box3,
	target: Vector3,
	offset: Vector3,
	aspect: number,
	fill = 0.87,
) {
	const right = new Vector3(offset.z, 0, -offset.x).normalize();
	const up = offset.clone().cross(right).normalize();
	const point = new Vector3();
	let horizontal = 0;
	let vertical = 0;
	for (const x of [bounds.min.x, bounds.max.x])
		for (const y of [bounds.min.y, bounds.max.y])
			for (const z of [bounds.min.z, bounds.max.z]) {
				point.set(x, y, z).sub(target);
				horizontal = Math.max(horizontal, Math.abs(point.dot(right)));
				vertical = Math.max(vertical, Math.abs(point.dot(up)));
			}
	return Math.max(2, horizontal / aspect, vertical) / fill;
}

export function studioArrivalTarget(
	center: Vector3,
	arrival: Vector3,
	offset: Vector3,
	aspect: number,
	halfHeight: number,
) {
	const right = new Vector3(offset.z, 0, -offset.x).normalize();
	const up = offset.clone().cross(right).normalize();
	const shift = arrival.clone().sub(center);
	const extent = Math.max(
		Math.abs(shift.dot(right)) / (halfHeight * aspect),
		Math.abs(shift.dot(up)) / halfHeight,
	);
	// A visão geral ocupa até 87% do quadro. Use parte da margem para
	// favorecer a entrada, mantendo o mapa dentro da janela.
	return center.clone().addScaledVector(shift, Math.min(0.55, 0.12 / extent));
}

/** Centraliza `center` no contorno e devolve a meia altura que o contém. */
function fitOutline(
	outline: readonly Vector3[],
	center: Vector3,
	offset: Vector3,
	aspect: number,
) {
	const right = new Vector3(offset.z, 0, -offset.x).normalize();
	const up = offset.clone().cross(right).normalize();
	let left = Infinity;
	let far = -Infinity;
	let low = Infinity;
	let high = -Infinity;
	for (const point of outline) {
		const x = point.dot(right);
		const y = point.dot(up);
		left = Math.min(left, x);
		far = Math.max(far, x);
		low = Math.min(low, y);
		high = Math.max(high, y);
	}
	center.addScaledVector(right, (left + far) / 2 - center.dot(right));
	center.addScaledVector(up, (low + high) / 2 - center.dot(up));
	return Math.max(2, (far - left) / 2 / aspect, (high - low) / 2);
}

/** Espaço ocupado pelos botões da câmera no canto inferior direito. */
export function overviewControls(board: HTMLElement) {
	const box = board.parentElement
		?.querySelector('[data-slot="studio-camera-controls"]')
		?.getBoundingClientRect();
	if (!box?.width) return;
	const rect = board.getBoundingClientRect();
	return {
		width: rect.right - box.left + 8,
		height: rect.bottom - box.top + 8,
	};
}

/**
 * Tira a planta de baixo dos botões. Primeiro usa a folga do quadro, para cima
 * ou para a esquerda, e só afasta a câmera o quanto faltar.
 */
function clearCorner(
	outline: readonly Vector3[],
	center: Vector3,
	halfHeight: number,
	offset: Vector3,
	{ width, height }: { width: number; height: number },
	corner: { width: number; height: number },
) {
	const right = new Vector3(offset.z, 0, -offset.x).normalize();
	const up = offset.clone().cross(right).normalize();
	const points = outline.map((point) => ({
		x: point.dot(right) - center.dot(right),
		y: point.dot(up) - center.dot(up),
	}));
	const reachX = Math.max(...points.map(({ x }) => Math.abs(x)));
	const reachY = Math.max(...points.map(({ y }) => Math.abs(y)));
	const aspect = width / height;
	for (let step = 0; step <= 12; step++) {
		const half = halfHeight * (1 + step * 0.03);
		const slackX = Math.max(0, half * aspect * 0.97 - reachX);
		const slackY = Math.max(0, half * 0.97 - reachY);
		const edgeX = half * aspect - (corner.width * 2 * half) / height;
		const edgeY = -half + (corner.height * 2 * half) / height;
		for (const [moveX, moveY] of [
			[0, 0],
			[0, slackY],
			[slackX, 0],
			[slackX, slackY],
		])
			if (!points.some(({ x, y }) => x - moveX > edgeX && y + moveY < edgeY))
				return {
					target: center
						.clone()
						.addScaledVector(right, moveX)
						.addScaledVector(up, -moveY),
					halfHeight: half,
				};
	}
	return { target: center, halfHeight };
}

// A janela útil fica entre os controles. Na câmera ortográfica, um pixel
// ocupa a mesma distância no mapa em qualquer profundidade.
export function studioOverviewPose(
	bounds: Box3,
	offset: Vector3,
	arrival: Vector3 | undefined,
	screen: { width: number; height: number },
	insets?: { left: number; right: number; top: number; bottom: number },
	outline?: readonly Vector3[],
	corner?: { width: number; height: number },
) {
	const frame = arrival ? bounds.clone().expandByPoint(arrival) : bounds;
	const center = frame.getCenter(new Vector3());
	const width = screen.width - (insets ? insets.left + insets.right : 0);
	const height = screen.height - (insets ? insets.top + insets.bottom : 0);
	const aspect = width / height;
	// Sem entrada para destacar, a folga já está nos recuos dos controles.
	const fill = insets && !arrival ? 0.98 : 0.87;
	// Uma planta em L deixa cantos vazios no retângulo do mapa. O contorno das
	// salas aproxima a câmera até onde há algo para ver.
	const h =
		outline?.length && !arrival
			? fitOutline(outline, center, offset, aspect) / fill
			: studioOverviewHeight(frame, center, offset, aspect, fill);
	const target = arrival
		? studioArrivalTarget(center, arrival, offset, aspect, h)
		: center;
	if (corner && outline?.length && !arrival && !insets) {
		return clearCorner(outline, target, h, offset, screen, corner);
	}
	if (insets) {
		const right = new Vector3(offset.z, 0, -offset.x).normalize();
		const up = offset.clone().cross(right).normalize();
		target.addScaledVector(right, ((insets.right - insets.left) * h) / height);
		target.addScaledVector(up, ((insets.top - insets.bottom) * h) / height);
	}
	return { target, halfHeight: (h * screen.height) / height };
}

/** Pixel bounds with one sample of padding for coverage at the downsampled edges. */
export function studioOpaqueBounds(
	pixels: Uint8ClampedArray,
	width: number,
	height: number,
) {
	let left = width;
	let right = -1;
	let top = height;
	let bottom = -1;
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			if (pixels[(y * width + x) * 4 + 3] < 128) continue;
			left = Math.min(left, x);
			right = Math.max(right, x);
			top = Math.min(top, y);
			bottom = Math.max(bottom, y);
		}
	if (right < left) return;
	return {
		left: Math.max(0, left - 1) / width,
		right: Math.min(width, right + 2) / width,
		top: Math.max(0, top - 1) / height,
		bottom: Math.min(height, bottom + 2) / height,
	};
}

/**
 * Casas com piso desenhado. O fundo das plantas do Studio é transparente, então
 * a própria imagem diz onde há chão. Sem fundo transparente não há o que separar.
 */
export function studioPavedCells(
	image: HTMLImageElement,
	{
		top,
		bottom,
		height,
		width,
		cell,
	}: {
		top: number;
		bottom: number;
		height: number;
		width: number;
		cell: number;
	},
) {
	try {
		const columns = Math.round(width / cell);
		const rows = Math.round((bottom - top) / cell);
		const canvas = document.createElement("canvas");
		canvas.width = columns * 3;
		canvas.height = rows * 3;
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		if (!ctx || !image.naturalWidth || !columns || !rows) return;
		ctx.drawImage(
			image,
			0,
			(top / height) * image.naturalHeight,
			image.naturalWidth,
			((bottom - top) / height) * image.naturalHeight,
			0,
			0,
			canvas.width,
			canvas.height,
		);
		const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
		const cells: { col: number; row: number }[] = [];
		for (let row = 0; row < rows; row++)
			for (let col = 0; col < columns; col++)
				if (data[((row * 3 + 1) * canvas.width + col * 3 + 1) * 4 + 3] >= 128)
					cells.push({ col, row });
		return cells.length && cells.length < columns * rows * 0.97
			? cells
			: undefined;
	} catch {
		// Uma imagem de outra origem não pode ser lida. A cena segue sem recinto.
		return undefined;
	}
}

export function studioFloorBounds(
	image: HTMLImageElement,
	top: number,
	bottom: number,
	height: number,
) {
	try {
		const canvas = document.createElement("canvas");
		canvas.width = canvas.height = 96;
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		if (!ctx || !image.naturalWidth || !image.naturalHeight) return;
		ctx.drawImage(
			image,
			0,
			(top / height) * image.naturalHeight,
			image.naturalWidth,
			((bottom - top) / height) * image.naturalHeight,
			0,
			0,
			canvas.width,
			canvas.height,
		);
		return studioOpaqueBounds(
			ctx.getImageData(0, 0, canvas.width, canvas.height).data,
			canvas.width,
			canvas.height,
		);
	} catch {
		// A restricted image can still render. Use the full map for its overview.
		return undefined;
	}
}
