import { expect, it } from "vitest";
import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
import { planCampaignApproaches } from "./campaign-approach";
import { measureTokenMove } from "./move-history";
import type { VTTScene, VTTToken } from "./types";
import type { VTTWall } from "./walls";

const scene: VTTScene = {
	id: "crypt",
	campaignId: "campaign",
	name: "Cripta",
	mapImageUrl: "/map.webp",
	gridType: "square",
	gridSize: 40,
	gridColor: "hsl(0, 0%, 100%)",
	gridOpacity: 0.2,
	gridScaleDistance: 1.5,
	gridScaleUnit: "m",
	gridOffsetX: 0,
	gridOffsetY: 0,
	mapScale: 1,
	width: 480,
	height: 320,
	fogEnabled: true,
	fogExploration: true,
	isActive: true,
	orderIndex: 0,
};
const token: VTTToken = {
	id: "scout",
	sceneId: scene.id,
	name: "Batedora",
	x: 20,
	y: 100,
	layer: "token",
	sizeCells: 1,
	rotation: 0,
	elevation: 0,
	conditions: [],
	auras: [],
	visionRange: 0,
	isLocked: false,
	isHidden: false,
	controlledBy: ["player"],
};
const target: StudioToken = {
	id: "guard",
	name: "Guardião",
	point: { x: 220, y: 100 },
};
const door: VTTWall = {
	id: "gate",
	sceneId: scene.id,
	kind: "door",
	x1: 200,
	y1: 0,
	x2: 200,
	y2: 320,
};
type Input = Parameters<typeof planCampaignApproaches>[0] & {
	rangeLabel: string;
};
function planCampaignApproach(input: Input) {
	return (
		planCampaignApproaches(input, [
			{ id: "action", range: input.rangeLabel },
		]).get("action") ?? null
	);
}

const input: Input = {
	scene,
	token,
	target,
	visibleTokens: [target],
	rangeLabel: "1,5 m",
	walls: [],
	wallsReady: true,
	isGM: false,
	isCoGM: false,
	userId: "player",
	characterOwners: [],
	remaining: 6,
	rule: "chebyshev",
	canSee: () => true,
	canHighlight: () => true,
};

it("escolhe o menor gasto para voltar ao alcance normal, sem mover a miniatura", () => {
	const context = { ...input, rangeLabel: "3/12 m" };
	const before = JSON.stringify(context);
	expect(planCampaignApproach(context)).toEqual({
		position: { x: 140, y: 100 },
		path: [
			{ x: 20, y: 100 },
			{ x: 140, y: 100 },
		],
		cost: 4.5,
		rotation: 90,
	});
	expect(JSON.stringify(context)).toBe(before);
	expect(planCampaignApproach({ ...context, remaining: 4.4 })).toBeNull();
	expect(
		planCampaignApproach({ ...context, rangeLabel: "5 casas" }),
	).toBeNull();
});

it.each([
	{ rule: "chebyshev", cost: 3 },
	{ rule: "5105", cost: 4.5 },
	{ rule: "euclidean", cost: 5.7 },
] as const)(
	"usa o custo do histórico da mesa com a regra $rule",
	({ rule, cost }) => {
		const enemy = { ...target, point: { x: 140, y: 220 } };
		const context = {
			...input,
			rule,
			target: enemy,
			visibleTokens: [enemy],
			remaining: cost,
		};
		const route = planCampaignApproach(context);
		if (!route) throw Error("Sem rota");
		expect(route.cost).toBe(cost);
		expect(
			measureTokenMove(token, route.position, scene, rule, route.path),
		).toBe(cost);
		expect(
			planCampaignApproach({ ...context, remaining: cost - 0.1 }),
		).toBeNull();
	},
);

it("recalcula o alcance pelo tamanho, pela altura e pela posição atual do alvo", () => {
	const large = { ...target, sizeCells: 3 };
	expect(
		planCampaignApproach({ ...input, visibleTokens: [large] }),
	).toMatchObject({ position: { x: 140, y: 100 }, cost: 4.5 });
	expect(
		planCampaignApproach({
			...input,
			visibleTokens: [{ ...target, elevation: 3 }],
		}),
	).toBeNull();
	const closer = { ...target, point: { x: 100, y: 100 } };
	expect(
		planCampaignApproach({ ...input, visibleTokens: [closer] }),
	).toMatchObject({ position: { x: 60, y: 100 }, cost: 1.5 });
});

it("respeita a pegada das peças visíveis e ignora quem saiu da visão", () => {
	const blocker = {
		id: "ally",
		name: "Aliada",
		point: { x: 160, y: 80 },
		sizeCells: 2,
	};
	const context = { ...input, visibleTokens: [target, blocker] };
	expect(planCampaignApproach(context)?.position).toEqual({ x: 180, y: 140 });
	expect(
		planCampaignApproach({ ...context, canHighlight: ({ y }) => y !== 80 })
			?.position,
	).toEqual({ x: 180, y: 100 });
	expect(
		planCampaignApproach({
			...context,
			visibleTokens: [target, { ...blocker, viewerHidden: true }],
		})?.position,
	).toEqual({ x: 180, y: 100 });
});

it("usa a visão atual em todos os passos, inclusive nos pontos médios da rota", () => {
	for (const x of [20, 40, 100, 180, 220]) {
		expect(
			planCampaignApproach({
				...input,
				canHighlight: (point) => point.x !== x,
			}),
		).toBeNull();
	}
	expect(
		planCampaignApproach({ ...input, canHighlight: undefined }),
	).toBeNull();
	expect(planCampaignApproach({ ...input, visibleTokens: [] })).toBeNull();
	expect(
		planCampaignApproach({
			...input,
			visibleTokens: [{ ...target, viewerHidden: true }],
		}),
	).toBeNull();
});

it("considera a linha de visão da casa de chegada e o bloqueio da passagem", () => {
	expect(planCampaignApproach({ ...input, walls: [door] })).toBeNull();
	expect(
		planCampaignApproach({ ...input, walls: [{ ...door, isOpen: true }] }),
	).toEqual(planCampaignApproach(input));
	expect(
		planCampaignApproach({ ...input, walls: [{ ...door, sceneId: "other" }] }),
	).toEqual(planCampaignApproach(input));
	const wall = { ...door, x1: 100, x2: 100, y1: 60, y2: 140 };
	const result = planCampaignApproach({
		...input,
		rule: "euclidean",
		walls: [wall],
		rangeLabel: "7,5 m",
	});
	expect(result?.cost).toBe(3.6);
	expect(result?.path.length).toBeGreaterThan(2);
});

it("não atravessa móveis na única rota revelada", () => {
	const corridor = {
		...input,
		canHighlight: ({ y }: { y: number }) => y === 100,
	};
	expect(planCampaignApproach(corridor)).not.toBeNull();
	expect(
		planCampaignApproach({
			...corridor,
			scene: {
				...scene,
				studioFurniture: [
					{
						kind: "altar",
						point: { x: 100 / scene.width, y: 100 / scene.height },
						size: 40 / scene.width,
						angle: 45,
					},
				],
			},
		}),
	).toBeNull();
});

it("não sugere movimento sem saldo, controle, alcance válido ou grade pronta", () => {
	const cases: Partial<typeof input>[] = [
		{ remaining: 0 },
		{ remaining: NaN },
		{ rangeLabel: "variável" },
		{ userId: "outro" },
		{ wallsReady: false },
		{ scene: { ...scene, gridType: "hex_flat" } },
		{ scene: { ...scene, isActive: false } },
		{ token: { ...token, layer: "map" } },
		{ token: { ...token, id: target.id } },
		{ token: { ...token, isLocked: true } },
		{ token: { ...token, targetX: 60 } },
	];
	for (const partial of cases)
		expect(planCampaignApproach({ ...input, ...partial })).toBeNull();
});

it("compartilha a busca entre ações de mesmo alcance e mantém o custo de cada uma", () => {
	const plans = planCampaignApproaches(input, [
		{ id: "near", range: "1,5 m" },
		{ id: "distant", range: "4,5 m" },
		{ id: "other", range: "3 casas" },
		{ id: "ready", range: "9 m" },
		{ id: "manual", range: "especial" },
	]);
	expect(plans.size).toBe(3);
	expect(plans.get("near")?.cost).toBe(6);
	expect(plans.get("distant")?.cost).toBe(3);
	expect(plans.get("other")).toBe(plans.get("distant"));
});
