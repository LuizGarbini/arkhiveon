import { hasLineOfSight } from "@/lib/vtt/line-of-sight";
import type { StudioAuthoredEnvironment } from "@/lib/vtt/studio-environment";
import {
	movementBlockingWalls,
	type VTTWall,
	type WallPoint,
} from "@/lib/vtt/walls";

export const STUDIO_DISCOVERY_REACH = 1.65;

export const STUDIO_DISCOVERIES = {
	crypt: {
		at: [14.5, 4],
		label: "Sarcófago da vigia",
		hint: "Uma fresta na tampa deixa à mostra um fundo falso.",
		skill: "Investigação",
		difficulty: 12,
		modifier: 3,
		title: "À próxima vigia",
		body: "Quando o sino tocar sob a água, deixe a lanterna apagada e procure a marca de sal no fundo do salão. O guardião só responde ao nome que perdeu. Na borda do bilhete, a vigia deixou um nome: Aurel.",
	},
	tavern: {
		at: [18.3, 5.92],
		label: "Baú da despensa",
		hint: "Sob a borda da tampa há a ponta de um papel dobrado.",
		skill: "Percepção",
		difficulty: 11,
		modifier: 2,
		title: "A última entrega",
		body: "Guarde o caixote junto aos barris da despensa. Quando o sino tocar sob a água, abra o alçapão no canto da sala. A escada leva à cripta, onde a vigia deixou o resto das instruções.",
	},
} as const satisfies Record<StudioAuthoredEnvironment, StudioDiscovery>;

export type StudioDiscovery = {
	at: readonly [number, number];
	label: string;
	hint: string;
	skill: string;
	difficulty: number;
	reach?: number;
	reward?: { name: string; quantity: number };
	trapConsequence?: string;
	trapDamage?: number;
	modifier: number;
	title: string;
	body: string;
	/** Uma conversa já diz o que fazer no próprio nome. */
	spoken?: boolean;
};
export type StudioDiscoveryResult = {
	outcome: "found" | "missed";
	total: number;
	/** O teste falhou, mas o grupo gastou tempo e achou mesmo assim. */
	slow?: boolean;
};
export type StudioDiscoveryMarker = {
	id: string;
	point: WallPoint;
	label: string;
	/** Texto curto no mapa, quando o rótulo completo fica só para leitor de tela. */
	short?: string;
	/** Pista já lida: só o ícone, para a peça ao lado continuar à vista. */
	read?: boolean;
	onInspect: () => void;
};

export function discoveryPoint(
	discovery: Pick<StudioDiscovery, "at">,
	cell: number,
): WallPoint {
	return { x: discovery.at[0] * cell, y: discovery.at[1] * cell };
}

export function canInspectDiscovery(
	from: WallPoint | undefined,
	point: WallPoint,
	cell: number,
	walls: readonly VTTWall[],
	reach = STUDIO_DISCOVERY_REACH,
) {
	return Boolean(
		from &&
			Math.hypot(from.x - point.x, from.y - point.y) <= cell * reach &&
			hasLineOfSight(from, point, movementBlockingWalls(walls)),
	);
}

/** Conversas e baús abertos não pedem dado: o teste não teria como falhar. */
export function opensFreely(
	discovery: Pick<StudioDiscovery, "difficulty" | "trapConsequence">,
) {
	return discovery.difficulty <= 1 && !discovery.trapConsequence;
}

export function readDiscoveryTotal(value: string): number | null {
	if (!/^-?\d{1,2}$/.test(value.trim())) return null;
	return Number(value);
}

export function resolveDiscovery(
	discovery: StudioDiscovery,
	current: StudioDiscoveryResult | null,
	total: number,
): StudioDiscoveryResult | null {
	if (current || !Number.isInteger(total) || Math.abs(total) > 999)
		return current;
	return { outcome: total >= discovery.difficulty ? "found" : "missed", total };
}
