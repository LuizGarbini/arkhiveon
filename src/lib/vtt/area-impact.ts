export const AREA_IMPACT_COLOR = "hsl(267, 92%, 74%)";
export const AREA_IMPACT_MS = 420;

// A aparência é independente das regras de dano. Os valores enviados pela sala
// são identificadores, nunca uma cor, código de shader ou nome de magia.
export const AREA_EFFECTS = {
	arcane: {
		label: "Arcano",
		color: AREA_IMPACT_COLOR,
		duration: AREA_IMPACT_MS,
		speed: 1.22,
		shader: 0,
	},
	fire: {
		label: "Fogo",
		color: "hsl(24, 100%, 57%)",
		duration: 670,
		speed: 1.4,
		shader: 1,
	},
	frost: {
		label: "Gelo",
		color: "hsl(191, 99%, 71%)",
		duration: 760,
		speed: 1.32,
		shader: 2,
	},
	lightning: {
		label: "Raio",
		color: "hsl(228, 100%, 78%)",
		duration: 475,
		speed: 2.4,
		shader: 3,
	},
} as const;
export type AreaEffect = keyof typeof AREA_EFFECTS;
export type ImpactHandler = (
	sceneId: string,
	batchId: string,
	effect: AreaEffect,
) => void;

export function suggestAreaEffect(spell: string): AreaEffect {
	const name = spell
		.trim()
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase();
	if (
		/^(bola de fogo|maos flamejantes|muralha de fogo|esfera flamejante|fireball|burning hands|wall of fire|flaming sphere)$/.test(
			name,
		)
	)
		return "fire";
	if (
		/^(cone de frio|cone de gelo|tempestade de gelo|muralha de gelo|ice storm|cone of cold|wall of ice)$/.test(
			name,
		)
	)
		return "frost";
	if (
		/^(relampago|relampago em cadeia|convocar relampagos|raio eletrico|lightning bolt|chain lightning|call lightning)$/.test(
			name,
		)
	)
		return "lightning";
	return "arcane";
}

// Mesmo tempo de chegada usado na malha, nos fragmentos e nos aros 2D/3D.
// Os alvos podem se mover entre o pedido de resistência e a resolução.
export function areaWave(
	footprint?: AreaFootprint,
	effect: AreaEffect = "arcane",
) {
	const { duration, color, speed } = AREA_EFFECTS[effect];
	const origin = footprint?.origin;
	let radius = 0;
	if (origin && footprint)
		for (const point of footprint.points)
			radius = Math.max(
				radius,
				Math.hypot(point.x - origin.x, point.y - origin.y),
			);
	const delayAt = (point: AreaPoint) => {
		if (!origin || !radius) return 0;
		return (
			(Math.min(
				1,
				Math.hypot(point.x - origin.x, point.y - origin.y) / radius,
			) *
				duration) /
			speed
		);
	};
	return { duration, color, delayAt };
}

type AreaPoint = { x: number; y: number };
export type AreaFootprint = { origin: AreaPoint; points: AreaPoint[] };

export type AreaImpact = {
	effect?: AreaEffect;
	id: string;
	sceneId: string;
	tokenIds: string[];
	footprint?: AreaFootprint;
};

function readPoint(value: unknown): AreaPoint | null {
	if (!value || typeof value !== "object") return null;
	const { x, y } = value as Partial<AreaPoint>;
	return typeof x === "number" &&
		typeof y === "number" &&
		Math.abs(x) <= 1_000_000 &&
		Math.abs(y) <= 1_000_000
		? { x, y }
		: null;
}

export function readAreaFootprint(value: unknown): AreaFootprint | null {
	if (!value || typeof value !== "object") return null;
	const { origin, points } = value as Partial<AreaFootprint>;
	const center = readPoint(origin);
	if (
		!center ||
		!Array.isArray(points) ||
		points.length < 3 ||
		points.length > 64
	)
		return null;
	const polygon: AreaPoint[] = [];
	for (const item of points) {
		const point = readPoint(item);
		if (!point) return null;
		polygon.push(point);
	}
	return { origin: center, points: polygon };
}

export function readAreaImpact(value: unknown): AreaImpact | null {
	if (!value || typeof value !== "object") return null;
	const { id, sceneId, tokenIds, footprint, effect } =
		value as Partial<AreaImpact>;
	const validId = (key: unknown): key is string =>
		typeof key === "string" && key.length > 0 && key.length <= 80;
	if (
		!validId(id) ||
		!validId(sceneId) ||
		!Array.isArray(tokenIds) ||
		tokenIds.length === 0 ||
		tokenIds.length > 50 ||
		!tokenIds.every(validId)
	)
		return null;
	const area = readAreaFootprint(footprint);
	return {
		id,
		sceneId,
		tokenIds: [...new Set(tokenIds)],
		...(typeof effect === "string" &&
			Object.hasOwn(AREA_EFFECTS, effect) && { effect }),
		...(area && { footprint: area }),
	};
}
