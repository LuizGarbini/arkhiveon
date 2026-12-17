import { describe, expect, it } from "vitest";
import {
	campaign3DBoard,
	campaign3DLights,
	campaign3DTokens,
	campaign3DWalkRange,
	canViewCampaign3D,
	planCampaign3DGroupMove,
	planCampaign3DMove,
	planCampaign3DRulerMove,
	planCampaign3DWalk,
} from "./campaign-3d";
import { measureTokenMove } from "./move-history";
import type { VTTScene, VTTToken } from "./types";
import { visionSources } from "./vision";
import type { VTTWall } from "./walls";

const scene: VTTScene = {
	id: "crypt",
	campaignId: "campaign",
	name: "Cripta",
	mapImageUrl: "https://example.com/map.webp",
	studioEnvironment: "crypt",
	gridType: "square",
	gridSize: 80,
	gridColor: "#ffffff",
	gridOpacity: 0.2,
	gridScaleDistance: 1.5,
	gridScaleUnit: "m",
	gridOffsetX: 0,
	gridOffsetY: 0,
	mapScale: 1,
	width: 1920,
	height: 1280,
	fogEnabled: false,
	fogExploration: true,
	isActive: true,
	orderIndex: 0,
};

const token: VTTToken = {
	id: "hero",
	sceneId: "crypt",
	name: "Batedora",
	x: 40,
	y: 40,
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
const door: VTTWall = {
	id: "door",
	sceneId: "crypt",
	kind: "door",
	x1: 80,
	x2: 80,
	y1: 0,
	y2: 160,
};
const input = {
	scene,
	token,
	point: { x: 130, y: 40 },
	walls: [door],
	wallsReady: true,
	userId: "player",
	isGM: false,
	isCoGM: false,
	characterOwners: [],
};

describe("vista 3D da campanha", () => {
	it("leva à miniatura a queda que a planta mostra", () => {
		const fallen = (entry: Partial<VTTToken>) =>
			campaign3DTokens(
				scene,
				[{ ...token, hpMax: 10, hpCurrent: 0, ...entry }],
				true,
				new Map(),
			)[0].fallen;
		expect(fallen({})).toBe("down");
		expect(fallen({ controlledBy: [] })).toBe("defeated");
		expect(fallen({ hpCurrent: 3 })).toBeUndefined();
	});

	it("gira para o destino anunciado sem antecipar a visão nem sobrescrever a direção confirmada", () => {
		const from = { x: 40, y: 40 },
			turn = { x: 120, y: 120 },
			to = { x: 200, y: 120 };
		const remote = {
			...token,
			...from,
			rotation: 110,
			targetX: to.x,
			targetY: to.y,
			travelPath: [from, turn, to],
		};
		const show = (entry: VTTToken) =>
			campaign3DTokens(scene, [entry], true, new Map())[0].facing;
		expect(show(remote)).toBe(90);
		expect(remote.rotation).toBe(110);
		expect(show({ ...remote, ...to, rotation: 210 })).toBe(210);
		expect(show({ ...remote, travelPath: undefined })).toBe(110);
	});
	it("mantém coordenadas e escala quando a cena é ampliada", () => {
		const scaled = { ...scene, mapScale: 2 };
		const board = campaign3DBoard(
			scaled,
			[door, { ...door, id: "other", sceneId: "other" }],
			false,
		);
		expect(board).toMatchObject({
			width: 3840,
			bottom: 2560,
			cell: 160,
			theme: "crypt",
			walls: [door],
		});
	});

	it("encaixa o interior da estalagem ao tamanho publicado sem usar a grade ajustada pelo mestre", () => {
		const tavern: VTTScene = {
			...scene,
			studioEnvironment: "tavern",
			width: 1892,
			height: 1290,
			mapScale: 2,
			gridSize: 105,
		};
		const room = campaign3DBoard(tavern, [door], false);
		expect(room).toMatchObject({
			theme: "tavern",
			width: 3784,
			height: 2580,
			cell: 172,
			walls: [door],
		});
		expect(
			campaign3DBoard({ ...tavern, width: 2000 }, [door], false),
		).toMatchObject({ theme: undefined, cell: 105 });
	});

	it("mostra a cena 3D ativa ao jogador mesmo com névoa", () => {
		expect(canViewCampaign3D({ ...scene, fogEnabled: true }, false)).toBe(true);
		expect(canViewCampaign3D({ ...scene, isActive: false }, false)).toBe(false);
	});

	it("esconde inimigos fora da visão e permite abrir a visão pela porta", () => {
		const mist = { ...scene, fogEnabled: true };
		const enemy = { ...token, id: "enemy", x: 120, controlledBy: [] };
		const vision = visionSources([token], scene.gridSize);
		const table = [token, enemy];
		const ids = (walls: VTTWall[]) =>
			campaign3DTokens(mist, table, false, new Map(), "", {
				sources: vision,
				walls,
			}).map((item) => item.id);
		expect(ids([door])).toEqual(["hero"]);
		expect(ids([])).toEqual(["hero", "enemy"]);
		expect(
			campaign3DTokens(mist, table, false, new Map(), "", { sources: [] }).map(
				(item) => item.id,
			),
		).toEqual(["hero"]);
	});

	it("mantém o token do jogador selecionável sob a cobertura manual", () => {
		const mist = { ...scene, fogEnabled: true, fogExploration: false };
		const enemy = { ...token, id: "enemy", x: 120, controlledBy: [] };
		const ids = campaign3DTokens(
			mist,
			[token, enemy],
			false,
			new Map(),
			"",
			undefined,
			() => true,
		).map((item) => item.id);
		expect(ids).toEqual(["hero"]);
	});

	it("respeita tokens secretos e a resolução de fotos da mesa", () => {
		const linked = {
			...token,
			characterId: "character",
			avatarUrl: "https://example.com/private.png",
		};
		const visible = campaign3DTokens(
			scene,
			[
				linked,
				{ ...token, id: "gm", layer: "gm" },
				{ ...token, id: "hidden", isHidden: true },
				{ ...token, id: "other", sceneId: "other" },
			],
			false,
			new Map([["hero", null]]),
		);
		expect(visible).toHaveLength(1);
		expect(visible[0]).toMatchObject({
			id: "hero",
			point: { x: 40, y: 40 },
			portrait: undefined,
		});
	});

	it("prioriza a miniatura escolhida na vista 3D e volta ao retrato no automático", () => {
		const avatarUrl = "https://example.com/hero.png";
		const [projected] = campaign3DTokens(
			scene,
			[{ ...token, avatarUrl, figure: "guard" }],
			true,
			new Map(),
		);
		expect(projected).toMatchObject({
			figure: "guard",
			portrait: undefined,
			identityPortrait: avatarUrl,
		});
		const [portrait] = campaign3DTokens(
			scene,
			[{ ...token, avatarUrl, figure: null }],
			true,
			new Map(),
		);
		expect(portrait).toMatchObject({ figure: undefined, portrait: avatarUrl });
		expect(portrait.identityPortrait).toBeUndefined();
	});

	it("usa a foto atual da ficha na interface e preserva a foto da cópia independente", () => {
		const original: VTTToken = {
			...token,
			characterId: "character",
			avatarUrl: "stored.png",
			figure: "guard",
		};
		const copy = {
			...original,
			id: "copy",
			hasIndependentSheet: true,
			characterId: null,
			avatarUrl: "copy.png",
		};
		const [linked, independent] = campaign3DTokens(
			scene,
			[original, copy],
			false,
			new Map([["hero", "current.png"]]),
		);
		expect(linked).toMatchObject({
			figure: "guard",
			portrait: undefined,
			identityPortrait: "current.png",
		});
		expect(independent.identityPortrait).toBe("copy.png");
	});

	it("respeita foto negada e só usa a foto salva quando a ficha não foi resolvida", () => {
		const linked: VTTToken = {
			...token,
			characterId: "character",
			avatarUrl: "stored.png",
			figure: "guard",
		};
		const [denied, missing, empty] = campaign3DTokens(
			scene,
			[
				linked,
				{ ...linked, id: "missing" },
				{ ...linked, id: "empty", avatarUrl: null },
			],
			false,
			new Map([["hero", null]]),
		);
		expect(denied.identityPortrait).toBeUndefined();
		expect(denied.portrait).toBeUndefined();
		expect(missing.identityPortrait).toBe("stored.png");
		expect(empty.identityPortrait).toBeUndefined();
	});

	it("só mostra ao mestre os retratos de miniaturas ocultas ou da camada secreta", () => {
		const secret: VTTToken = {
			...token,
			figure: "guard",
			avatarUrl: "secret.png",
		};
		const tokens: VTTToken[] = [
			{ ...secret, isHidden: true },
			{ ...secret, id: "gm", layer: "gm" },
			{ ...secret, id: "other", sceneId: "other" },
		];
		expect(campaign3DTokens(scene, tokens, false, new Map())).toEqual([]);
		expect(campaign3DTokens(scene, tokens, true, new Map())).toMatchObject([
			{ id: "hero", viewerHidden: true, identityPortrait: "secret.png" },
			{ id: "gm", viewerHidden: true, identityPortrait: "secret.png" },
		]);
	});

	it("leva as tochas, arandelas e luzes fixas da cena ativa, mantendo também os suportes apagados", () => {
		const light = {
			id: "torch",
			sceneId: scene.id,
			shape: "circle" as const,
			source: "torch" as const,
			x: 80,
			y: 80,
			radius: 160,
			level: "bright" as const,
		};
		const off = {
			...light,
			id: "sconce",
			source: "sconce" as const,
			mountAngle: 0.2,
			level: "dark" as const,
		};
		const out = campaign3DLights(scene, [
			light,
			off,
			{ ...light, id: "elsewhere", sceneId: "elsewhere" },
			{
				id: "ambient",
				sceneId: scene.id,
				shape: "rect",
				x: 0,
				y: 0,
				width: 100,
				height: 100,
				level: "dim",
			},
		]);
		expect(out).toEqual([light, off]);
	});

	it("envia status e elevação apenas dos tokens visíveis e respeita pés na grade", () => {
		const flight = { ...token, conditions: ["atordoado"], elevation: 3 };
		const secret = {
			...flight,
			id: "secret",
			isHidden: true,
			conditions: ["invisivel"],
		};
		const projected = campaign3DTokens(
			scene,
			[flight, secret],
			false,
			new Map(),
		);
		expect(projected).toHaveLength(1);
		expect(projected[0]).toMatchObject({
			conditions: ["atordoado"],
			elevation: 3,
		});
		expect(
			campaign3DBoard(
				{ ...scene, gridSize: 90, gridScaleDistance: 10, gridScaleUnit: "ft" },
				[],
				false,
			),
		).toMatchObject({ elevationPxPerMeter: 30 });
	});

	it("mostra os PV da ficha vinculada, os PV do clone e mantém a camada do mestre discreta", () => {
		const linked = {
			...token,
			characterId: "sheet",
			hpCurrent: 1,
			hpMax: 2,
			tempHp: 4,
		};
		const clone = { ...token, id: "clone", hpCurrent: 0, hpMax: 12 };
		const reserved = {
			...token,
			id: "private",
			layer: "gm" as const,
			hpCurrent: 1,
			hpMax: 4,
		};
		const result = campaign3DTokens(
			scene,
			[linked, clone, reserved],
			true,
			new Map(),
			"sheet:11:20;",
		);
		expect(result.map(({ vitals }) => vitals)).toEqual([
			{ current: 11, max: 20, temporary: 4, fromSheet: true, sheetId: "sheet" },
			{ current: 0, max: 12, temporary: 0 },
			undefined,
		]);
	});

	it("encaixa na grade, respeita a porta e impede movimento sem controle", () => {
		expect(planCampaign3DMove(input)).toContain("porta");
		expect(
			planCampaign3DMove({ ...input, walls: [{ ...door, isOpen: true }] }),
		).toEqual({
			position: { x: 120, y: 40 },
			rotation: 90,
		});
		expect(planCampaign3DMove({ ...input, userId: "another" })).toContain(
			"não controla",
		);
		expect(planCampaign3DMove({ ...input, wallsReady: false })).toContain(
			"carregamento",
		);
		expect(
			planCampaign3DMove({ ...input, point: { x: 2200, y: 40 } }),
		).toContain("dentro do mapa");
	});
});

it("contorna uma porta fechada e rejeita um trecho que atravesse essa porta", () => {
	const path = [
		{ x: 40, y: 40 },
		{ x: 40, y: 200 },
		{ x: 120, y: 200 },
		{ x: 120, y: 40 },
	];
	const measure = {
		startX: 40,
		startY: 40,
		currentX: 120,
		currentY: 40,
		distance: 7.5,
		unit: "m",
		pinned: true,
	};
	expect(planCampaign3DMove(input)).toContain("porta");
	expect(
		planCampaign3DRulerMove({
			...input,
			ruler: { ...measure, waypoints: path },
		}),
	).toMatchObject({
		path,
		position: { x: 120, y: 40 },
	});
	expect(
		planCampaign3DRulerMove({
			...input,
			ruler: { ...measure, waypoints: [path[0], path[3]] },
		}),
	).toContain("trecho 1");
	expect(
		planCampaign3DRulerMove({
			...input,
			token: { ...token, x: 120 },
			ruler: measure,
		}),
	).toContain("origem");
});

it("em cena sem grade, aceita uma origem próxima sem deslocar os pontos marcados", () => {
	const from = { x: 42, y: 38 };
	const bend = { x: 55, y: 205 };
	const end = { x: 130, y: 210 };
	const plan = planCampaign3DRulerMove({
		...input,
		scene: { ...scene, gridType: "none" },
		ruler: {
			startX: from.x,
			startY: from.y,
			currentX: end.x,
			currentY: end.y,
			waypoints: [from, bend, end],
			pinned: true,
			distance: 4.5,
			unit: "m",
		},
	});
	expect(plan).toMatchObject({
		path: [{ x: token.x, y: token.y }, bend, end],
		position: end,
	});
});

it("reconstrói a posição e a escala do mobiliário na vista 3D compartilhada", () => {
	const board = campaign3DBoard(
		{
			...scene,
			studioEnvironment: null,
			width: 1000,
			height: 600,
			mapScale: 1.5,
			isActive: true,
			studioFurniture: [
				{ kind: "pillar", point: { x: 0.25, y: 0.7 }, size: 0.1, angle: 90 },
			],
		},
		[],
		false,
	);
	expect(board?.furniture).toEqual([
		{ kind: "pillar", point: { x: 375, y: 630 }, size: 150, angle: 90 },
	]);
});

describe("formação no tabuleiro 3D", () => {
	const second = { ...token, id: "guard", name: "Guarda", x: 200, y: 120 };

	it("usa a miniatura líder como âncora e mantém as distâncias da formação", () => {
		expect(
			planCampaign3DGroupMove({ ...input, walls: [], tokens: [token, second] }),
		).toMatchObject([
			{ token: { id: "hero" }, position: { x: 120, y: 40 } },
			{ token: { id: "guard" }, position: { x: 280, y: 120 } },
		]);
	});

	it("bloqueia a formação inteira se um membro esbarrar numa porta", () => {
		const blockingDoor = { ...door, x1: 240, x2: 240 };
		expect(
			planCampaign3DGroupMove({
				...input,
				walls: [blockingDoor],
				tokens: [token, second],
			}),
		).toBe("Guarda · Parede ou porta fechada bloqueia o movimento.");
	});

	it("bloqueia quando o jogador não controla um membro da seleção", () => {
		expect(
			planCampaign3DGroupMove({
				...input,
				walls: [],
				tokens: [token, { ...second, controlledBy: [] }],
			}),
		).toBe("Guarda · Você não controla este token.");
	});

	it("bloqueia quando o deslocamento deixaria um membro fora do mapa", () => {
		expect(
			planCampaign3DGroupMove({
				...input,
				walls: [],
				tokens: [token, { ...second, x: 1880 }],
			}),
		).toBe("Guarda · Escolha um ponto dentro do mapa.");
	});
});

describe("rota assistida no tabuleiro 3D", () => {
	const barrier = { ...door, kind: "wall" as const };
	it("desvia em um mapa com grade deslocada sem usar casas ainda encobertas", () => {
		const visible = {
			...input,
			scene: { ...scene, gridOffsetX: 10, gridOffsetY: 20 },
			token: { ...token, x: 50, y: 60 },
			walls: [barrier],
			point: { x: 130, y: 60 },
			canSee: () => true,
		};
		expect(planCampaign3DWalk(visible)).toMatchObject({
			path: [
				{ x: 50, y: 60 },
				{ x: 50, y: 220 },
				{ x: 130, y: 220 },
				{ x: 130, y: 60 },
			],
		});
		expect(
			planCampaign3DWalk({ ...visible, canSee: ({ y }) => y < 200 }),
		).toMatch(/Sem rota livre/);
		expect(
			planCampaign3DWalk({ ...visible, canSee: ({ x }) => x < 80 }),
		).toMatch(/área revelada/);
	});

	it("contorna o altar publicado e mantém a rota direta acima dele ou quando escolhida pelo usuário", () => {
		const furnished: VTTScene = {
			...scene,
			width: 480,
			height: 400,
			mapScale: 2,
			studioFurniture: [
				{
					kind: "altar",
					point: { x: 200 / 960, y: 120 / 800 },
					size: 128 / 960,
					angle: 0,
				},
			],
		};
		const walk = {
			...input,
			scene: furnished,
			walls: [],
			token: { ...token, x: 40, y: 120 },
			point: { x: 360, y: 120 },
			canSee: () => true,
		};
		const route = planCampaign3DWalk(walk);
		if (typeof route === "string" || !route.path)
			throw Error("Rota em volta do altar ausente");
		expect(route.path[0]).toEqual({ x: 40, y: 120 });
		expect(route.path.at(-1)).toEqual(walk.point);
		expect(route.path.some(({ y }) => y !== 120)).toBe(true);
		expect(planCampaign3DWalk({ ...walk, point: { x: 200, y: 120 } })).toMatch(
			/Sem rota livre/,
		);
		const airborne = planCampaign3DWalk({
			...walk,
			token: { ...walk.token, elevation: 2 },
		});
		expect(airborne).toMatchObject({ position: walk.point, path: undefined });
		expect(planCampaign3DMove(walk)).toMatchObject({ position: walk.point });
		expect(
			planCampaign3DWalk({
				...walk,
				token: { ...walk.token, x: 200 },
			}),
		).toMatchObject({ position: walk.point });
	});

	it("passa por uma porta aberta da largura de uma casa, mas bloqueia o token grande", () => {
		const walls: VTTWall[] = [
			{ ...barrier, id: "top", x1: 160, x2: 160, y1: 0, y2: 80 },
			{ ...door, x1: 160, x2: 160, y1: 80, y2: 160, isOpen: true },
			{ ...barrier, id: "bottom", x1: 160, x2: 160, y1: 160, y2: scene.height },
		];
		const walk = {
			...input,
			walls,
			canSee: () => true,
			point: { x: 200, y: 120 },
		};
		expect(
			planCampaign3DWalk({ ...walk, token: { ...token, x: 120, y: 120 } }),
		).toMatchObject({
			position: { x: 200, y: 120 },
		});
		expect(
			planCampaign3DWalk({
				...walk,
				token: { ...token, x: 80, y: 80, sizeCells: 2 },
				point: { x: 240, y: 80 },
			}),
		).toMatch(/Sem rota livre/);
	});
});

describe("alcance por turno em 3D", () => {
	const visible = {
		...input,
		canSee: () => true,
		remaining: 3,
		rule: "5105" as const,
	};

	it("recalcula a passagem entre a escolha e a confirmação, sem retomar uma rota escondida", () => {
		const open = { ...visible, walls: [{ ...door, isOpen: true }] };
		const range = campaign3DWalkRange(open);
		expect(range?.centers).toContainEqual({ x: 120, y: 40 });
		expect(campaign3DWalkRange(visible)?.centers).not.toContainEqual({
			x: 120,
			y: 40,
		});
		expect(planCampaign3DWalk({ ...visible, range })).toMatchObject({
			path: [
				{ x: 40, y: 40 },
				{ x: 40, y: 200 },
				{ x: 120, y: 200 },
				{ x: 120, y: 40 },
			],
		});
		const memory = { ...open, canHighlight: ({ x }: { x: number }) => x < 80 };
		const currentVision = campaign3DWalkRange(memory);
		expect(currentVision?.centers).not.toContainEqual({ x: 120, y: 40 });
		expect(
			planCampaign3DWalk({ ...memory, range: currentVision }),
		).toMatchObject({ position: { x: 120, y: 40 } });
		const dark = { ...open, canSee: ({ x }: { x: number }) => x !== 80 };
		expect(campaign3DWalkRange(dark)?.centers.every(({ x }) => x < 80)).toBe(
			true,
		);
		expect(planCampaign3DWalk({ ...dark, range })).toMatch(/Sem rota/);
		expect(campaign3DWalkRange({ ...visible, wallsReady: false })).toBeNull();
		expect(
			campaign3DWalkRange({ ...visible, userId: "sem controle" }),
		).toBeNull();
		expect(campaign3DWalkRange({ ...visible, remaining: 0 })).toBeNull();
		expect(
			campaign3DWalkRange({
				...visible,
				scene: { ...scene, gridType: "none" },
			}),
		).toBeNull();
	});
	it.each(["5105", "chebyshev", "euclidean"] as const)(
		"confere cada casa com o movimento registrado em %s inclusive ao desviar de um móvel girado",
		(rule) => {
			const context = {
				...visible,
				rule,
				walls: [],
				remaining: 9,
				scene: {
					...scene,
					gridOffsetX: 7,
					gridOffsetY: 3,
					studioFurniture: [
						{
							kind: "altar" as const,
							point: { x: 207 / scene.width, y: 123 / scene.height },
							size: 95 / scene.width,
							angle: 45,
						},
					],
				},
				token: { ...token, x: 47, y: 123 },
			};
			const range = campaign3DWalkRange(context);
			if (!range) throw Error("Sem área");
			expect(range.centers).not.toContainEqual({ x: 207, y: 123 });
			expect(range.centers).toContainEqual({ x: 47, y: 203 });
			for (const point of range.centers) {
				const plan = planCampaign3DWalk({ ...context, point, range });
				if (typeof plan === "string") throw Error(plan);
				expect(plan.position).toEqual(point);
				expect(
					measureTokenMove(
						context.token,
						point,
						context.scene,
						rule,
						plan.path,
					),
				).toBeLessThanOrEqual(context.remaining);
			}
		},
	);
	it("cobra a segunda diagonal após uma curva e considera o tamanho da peça", () => {
		const base = { ...visible, walls: [] };
		const far = { x: 200, y: 200 };
		expect(campaign3DWalkRange(base)?.centers).not.toContainEqual(far);
		expect(
			campaign3DWalkRange({ ...base, remaining: 4.5 })?.centers,
		).toContainEqual(far);
		expect(
			campaign3DWalkRange({ ...base, rule: "chebyshev" })?.centers,
		).toContainEqual(far);
		// Só há duas diagonais em direções diferentes e uma casa reta.
		const corridor = {
			...base,
			canSee: ({ x, y }: { x: number; y: number }) => {
				const offset = Math.min(x - 40, 280 - x, 80);
				return x <= 280 && y === 40 + offset;
			},
		};
		const end = { x: 280, y: 40 };
		expect(
			campaign3DWalkRange({ ...corridor, remaining: 4.5 })?.centers,
		).not.toContainEqual(end);
		const bent = campaign3DWalkRange({ ...corridor, remaining: 6 });
		expect(bent?.route(corridor, end)).toEqual([
			{ x: 40, y: 40 },
			{ x: 120, y: 120 },
			{ x: 200, y: 120 },
			end,
		]);
		const big = campaign3DWalkRange({
			...base,
			token: { ...token, sizeCells: 2, x: 80, y: 80 },
		});
		expect(big?.centers).toContainEqual({ x: 160, y: 160 });
		expect(big?.centers.every(({ x, y }) => x >= 80 && y >= 80)).toBe(true);
	});
});

it("mantém a prévia individual em deslocamentos extremos sem desenhar um alcance incompleto", () => {
	const context = {
		...input,
		scene: { ...scene, width: 4000, height: 4000 },
		walls: [],
		canSee: () => true,
		remaining: 3000,
		rule: "chebyshev" as const,
	};
	expect(campaign3DWalkRange(context)).toBeNull();
	expect(planCampaign3DWalk(context)).toMatchObject({
		position: { x: 120, y: 40 },
	});
});
