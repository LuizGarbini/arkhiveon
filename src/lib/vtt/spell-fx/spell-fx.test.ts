// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build, OUTPUTS } from "../../../../scripts/spell-fx-catalog";
import { budgetScene, FX_LIMITS, fxCost, fxPeak, MAX_CASTS } from "./budget";
import { SPELL_DIRECTION_IDS, SPELL_DIRECTIONS } from "./directions";
import { FAMILY_FX, GENERIC_FX } from "./families";
import { OWN_FX } from "./own";
import {
	drawSpellFx,
	loadSpellCatalog,
	projectilesFor,
	resolveSpellFx,
	spellKeyOf,
} from "./registry";
import type { FxPen, FxScene, SpellFx } from "./types";

const scene: FxScene = {
	origin: [0, 0.8, 0],
	targets: [
		[5, 0.6, 0],
		[6, 0.6, 2],
		[5, 0.6, -2],
	],
	seed: 42,
	projectiles: 3,
	destination: [4, 0.8, 1],
};
function record(
	fx: SpellFx,
	time: number,
	{ place = scene, reduced = false } = {},
) {
	const calls: { kind: string; args: unknown[] }[] = [];
	const log =
		(kind: string) =>
		(...args: unknown[]) =>
			void calls.push({ kind, args: structuredClone(args) });
	const pen: FxPen = {
		blob: log("blob"),
		stroke: log("stroke"),
		ground: log("ground"),
		face: log("face"),
	};
	drawSpellFx(pen, fx, place, time, reduced);
	return calls;
}
const all = [...Object.values(OWN_FX), ...Object.values(FAMILY_FX), GENERIC_FX];
/** O que foi desenhado, sem nenhuma cor: formas e quantidade ao longo do tempo. */
const silhouette = (fx: SpellFx) =>
	[0.12, 0.3, 0.5, 0.7]
		.map((part) => {
			const count = { blob: 0, stroke: 0, ground: 0, face: 0 };
			for (const { kind } of record(fx, fx.duration(scene) * part))
				count[kind as keyof typeof count]++;
			return Object.values(count).join(",");
		})
		.join("|");

describe("catálogo de efeitos", () => {
	it("está em dia com os seeds", () => {
		const built = build() as unknown as Record<string, string>;
		// O Biome quebra linhas do JSON do jeito dele: lá vale o conteúdo.
		for (const [name, path] of Object.entries(OUTPUTS))
			expect(
				path.endsWith(".json")
					? JSON.stringify(JSON.parse(readFileSync(path, "utf8"))) ===
							JSON.stringify(JSON.parse(built[name]))
					: readFileSync(path, "utf8") === built[name],
				path,
			).toBe(true);
	});

	it("acha a magia pela chave mesmo depois de uma retradução", async () => {
		const catalog = await loadSpellCatalog();
		const renamed = {
			system: "dnd5e" as const,
			level: 3,
			name: "Esfera Flamejante Nova",
			is_homebrew: false,
			catalog_key: "dnd5e.0013-119",
		};
		const key = spellKeyOf(catalog, renamed);
		expect(resolveSpellFx(catalog, key).direction).toBe("fireball");
		// Ficha antiga, sem chave: vale sistema, nível e nome.
		expect(
			spellKeyOf(catalog, {
				...renamed,
				name: "Bola de Fogo",
				catalog_key: undefined,
			}),
		).toBe("dnd5e.0013-119");
		// O mesmo nome em outro sistema é outra magia.
		expect(
			spellKeyOf(catalog, {
				...renamed,
				system: "tormenta20",
				level: 2,
				name: "Bola de Fogo",
				catalog_key: undefined,
			}),
		).toBe("tormenta20.0014-025");
	});

	it("não empresta efeito a magia personalizada nem inventa para desconhecida", async () => {
		const catalog = await loadSpellCatalog();
		const key = spellKeyOf(catalog, {
			system: "dnd5e",
			level: 3,
			name: "Bola de Fogo",
			is_homebrew: true,
			catalog_key: null,
		});
		expect(key).toBeNull();
		expect(resolveSpellFx(catalog, key).coverage).toBe("generic");
		expect(resolveSpellFx(catalog, "dnd5e.9999-001").coverage).toBe("generic");
	});

	it("aponta toda direção própria para uma magia que existe", async () => {
		const { rows } = await loadSpellCatalog();
		for (const key of Object.keys(SPELL_DIRECTIONS))
			expect(rows.has(key), key).toBe(true);
		expect(new Set(Object.values(SPELL_DIRECTIONS)).size).toBe(
			SPELL_DIRECTION_IDS.length,
		);
	});

	it("conta dardos só onde a magia diz quantos são", () => {
		expect(projectilesFor("dnd5e.0013-190", 1)).toBe(3);
		expect(projectilesFor("dnd5e.0013-190", 4)).toBe(6);
		expect(projectilesFor("pathfinder.0015-251", 4)).toBeUndefined();
		// Raio Ardente: três no 2º círculo, mais um por círculo acima.
		expect(projectilesFor("dnd5e.0013-252", 2)).toBe(3);
		expect(projectilesFor("dnd5e.0013-252", 5)).toBe(6);
	});

	it.each([
		["dnd5e.0013-308", "wall"],
		["dnd5e.0013-053", "summon"],
		["dnd5e.0013-147", "bolt"],
		["dnd5e.0013-079", "sense"],
		["dnd5e.0013-022", "hex"],
		["tormenta20.0014-189", "boon"],
		["pathfinder.0015-434", "shift"],
		["dnd5e.0013-246", "heal"],
		["tormenta20.0014-181", "field"],
	])("põe %s na família %s", async (key, family) => {
		const found = resolveSpellFx(await loadSpellCatalog(), key);
		expect(found.coverage).toBe("family");
		expect(found.fx.family).toBe(family);
	});

	it.each([
		"dnd5e.0013-205",
		"dnd5e.0013-202",
		"dnd5e.0013-068",
		"pathfinder.0015-271",
		"tormenta20.0014-056",
	])("%s é ilusão ou utilidade e continua pendente", async (key) => {
		expect(resolveSpellFx(await loadSpellCatalog(), key).coverage).toBe(
			"generic",
		);
	});
});

describe("efeitos", () => {
	it("têm formas distintas, não só outra cor", () => {
		const shapes = all.map(silhouette);
		expect(new Set(shapes).size).toBe(all.length);
	});

	it.each(all.map((fx) => [fx.label, fx] as const))(
		"%s é determinístico, finito e acaba",
		(_, fx) => {
			const duration = fx.duration(scene);
			for (let time = 0; time < duration; time += 60)
				for (const { args } of record(fx, time))
					for (const value of (args.flat(3) as unknown[]).filter(
						(item) => typeof item === "number",
					))
						expect(Number.isFinite(value)).toBe(true);
			expect(record(fx, duration * 0.4)).toEqual(record(fx, duration * 0.4));
			expect(record(fx, duration * 0.4).length).toBeGreaterThan(0);
			expect(record(fx, duration)).toEqual([]);
			expect(duration).toBeLessThanOrEqual(4500);
		},
	);

	it.each(all.map((fx) => [fx.label, fx] as const))(
		"%s fica parado com movimento reduzido",
		(_, fx) => {
			const still = (time: number) =>
				record(fx, time, { reduced: true }).map(({ kind, args }) => [
					kind,
					args[0],
				]);
			expect(still(600)).toEqual(still(800));
			expect(still(600).length).toBeGreaterThan(0);
		},
	);

	it.each(all.map((fx) => [fx.label, fx] as const))(
		"%s funciona sem alvo e sem destino",
		(_, fx) => {
			const alone = { origin: scene.origin, targets: [], seed: 7 };
			expect(() =>
				record(fx, fx.duration(alone) * 0.5, { place: alone }),
			).not.toThrow();
		},
	);

	it.each(all.map((fx) => [fx.label, fx] as const))(
		"%s cabe no orçamento com a mesa cheia",
		(_, fx) => {
			const few = fxPeak(fx, budgetScene(3));
			const many = fxPeak(fx, budgetScene(40));
			for (const id of Object.keys(FX_LIMITS) as (keyof typeof FX_LIMITS)[]) {
				expect(many[id], id).toBeLessThanOrEqual(FX_LIMITS[id]);
				expect(few[id], id).toBeLessThanOrEqual(FX_LIMITS[id] / 2);
			}
		},
	);

	it("quatro magias diferentes ao mesmo tempo cabem no orçamento", () => {
		const peaks = Object.values(OWN_FX).map((fx) => fxPeak(fx, budgetScene(3)));
		for (const id of Object.keys(FX_LIMITS) as (keyof typeof FX_LIMITS)[]) {
			const worst = peaks
				.map((peak) => peak[id])
				.sort((a, b) => b - a)
				.slice(0, MAX_CASTS)
				.reduce((sum, value) => sum + value, 0);
			expect(worst, id).toBeLessThanOrEqual(FX_LIMITS[id]);
		}
	});

	it("nenhum efeito em grupo desenha longe de quem foi informado", () => {
		// Quem chama já tirou os alvos ocultos: o desenho não pode inventar outro.
		for (const id of [
			"hold",
			"invisibility",
			"healing-word",
			"bless",
		] as const) {
			const fx = OWN_FX[id];
			for (let time = 0; time < fx.duration(scene); time += 120)
				for (const { kind, args } of record(fx, time)) {
					const points = (
						kind === "stroke" || kind === "face" ? args[0] : [args[0]]
					) as number[][];
					for (const [x, , z] of points) {
						expect(x, id).toBeGreaterThan(-2);
						expect(x, id).toBeLessThan(8);
						expect(Math.abs(z), id).toBeLessThan(4);
					}
				}
		}
	});

	it("conta o custo na medida dos buffers", () => {
		expect(
			fxCost((pen) => {
				pen.blob([0, 0, 0], 1, [1, 1, 1], 1);
				pen.stroke(
					[
						[0, 0, 0],
						[1, 0, 0],
						[2, 0, 0],
					],
					1,
					1,
					[1, 1, 1],
					1,
				);
				pen.face(
					[
						[0, 0, 0],
						[1, 0, 0],
						[1, 1, 0],
					],
					[1, 1, 1],
					1,
				);
			}),
		).toEqual({ blobs: 1, grounds: 0, strokeVertices: 6, faceVertices: 9 });
	});

	it("o passo nebuloso não desenha um destino desconhecido", () => {
		const place = { ...scene, destination: undefined };
		const far = record(OWN_FX["misty-step"], 800, { place }).filter(
			({ kind, args }) => kind !== "stroke" && (args[0] as number[])[0] > 2,
		);
		expect(far).toEqual([]);
	});
});
