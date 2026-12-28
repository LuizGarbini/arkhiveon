import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BUILT_IN_IMAGE, isPackImage } from "@/lib/portable/format";
import {
	clampReadyCopies,
	READY_TOKEN_GROUPS,
	READY_TOKENS,
	readyTokenNames,
	searchReadyTokens,
} from "./ready-tokens";
import { TOKEN_SIZE_KEYS } from "./token-sizes";

const ART = join(process.cwd(), "public", "vtt-tokens");

describe("catálogo de tokens prontos", () => {
	it("tem ids únicos, PV positivo, tamanho e grupo conhecidos", () => {
		const ids = READY_TOKENS.map(({ id }) => id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(new Set(READY_TOKENS.map(({ name }) => name)).size).toBe(ids.length);
		const groups = READY_TOKEN_GROUPS.map(({ id }) => id);
		for (const token of READY_TOKENS) {
			expect(token.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
			expect(token.name.trim()).toBe(token.name);
			expect(token.name.length).toBeGreaterThan(0);
			expect(Number.isInteger(token.hp) && token.hp > 0).toBe(true);
			expect(TOKEN_SIZE_KEYS).toContain(token.size);
			expect(groups).toContain(token.group);
			expect(token.image).toBe(`/vtt-tokens/${token.id}.webp`);
		}
	});

	it("tem os seis grupos, cada um com oito tokens", () => {
		expect(READY_TOKEN_GROUPS.map(({ label }) => label)).toEqual([
			"Heróis",
			"Povo da cidade",
			"Feras",
			"Mortos-vivos",
			"Monstros",
			"Chefes",
		]);
		expect(READY_TOKENS).toHaveLength(48);
		for (const { id } of READY_TOKEN_GROUPS)
			expect(READY_TOKENS.filter(({ group }) => group === id)).toHaveLength(8);
	});

	it("toda arte existe em public/vtt-tokens, é WebP e a pasta fica leve", () => {
		for (const token of READY_TOKENS) {
			const file = join(ART, `${token.id}.webp`);
			expect(existsSync(file), token.image).toBe(true);
			const head = readFileSync(file).subarray(0, 12).toString("latin1");
			expect(head.slice(0, 4) + head.slice(8), token.image).toBe("RIFFWEBP");
		}
		const files = readdirSync(ART).filter((name) => name.endsWith(".webp"));
		expect(files.sort()).toEqual(
			READY_TOKENS.map(({ id }) => `${id}.webp`).sort(),
		);
		const bytes = files.reduce(
			(sum, name) => sum + statSync(join(ART, name)).size,
			0,
		);
		// As ilustrações pintadas pesam mais que os medalhões chapados.
		expect(bytes).toBeLessThan(700 * 1024);
	});

	it("o caminho na raiz é arte embutida: o pacote portátil não descarta", () => {
		for (const { image } of READY_TOKENS) {
			expect(image).toMatch(BUILT_IN_IMAGE);
			expect(isPackImage(image)).toBe(true);
		}
	});
});

describe("busca nos tokens prontos", () => {
	it("termo vazio devolve tudo", () => {
		expect(searchReadyTokens("  ")).toBe(READY_TOKENS);
	});

	it("ignora acento e caixa", () => {
		expect(searchReadyTokens("DRAGAO").map(({ id }) => id)).toEqual(["dragao"]);
		expect(searchReadyTokens("múmia").map(({ id }) => id)).toEqual(["mumia"]);
	});

	it("acha pelo nome do grupo", () => {
		const undead = searchReadyTokens("mortos");
		expect(undead).toHaveLength(8);
		expect(undead.every(({ group }) => group === "undead")).toBe(true);
	});

	it("sem resultado devolve lista vazia", () => {
		expect(searchReadyTokens("zzz")).toEqual([]);
	});
});

describe("nomes das cópias", () => {
	it("uma cópia sem xará fica com o nome puro", () => {
		expect(readyTokenNames("Goblin", 1, ["Lobo", "Goblinoide 2"])).toEqual([
			"Goblin",
		]);
	});

	it("várias cópias são numeradas a partir de 1", () => {
		expect(readyTokenNames("Goblin", 3, [])).toEqual([
			"Goblin 1",
			"Goblin 2",
			"Goblin 3",
		]);
	});

	it("continua a contagem do que já está na cena", () => {
		expect(readyTokenNames("Goblin", 2, ["Goblin 1", "Goblin 4"])).toEqual([
			"Goblin 5",
			"Goblin 6",
		]);
		expect(readyTokenNames("Goblin", 1, ["Goblin"])).toEqual(["Goblin 2"]);
		expect(readyTokenNames("Rato gigante", 1, ["Rato gigante 2"])).toEqual([
			"Rato gigante 3",
		]);
	});

	it("a quantidade fica entre 1 e 8", () => {
		expect(clampReadyCopies(0)).toBe(1);
		expect(clampReadyCopies(99)).toBe(8);
		expect(clampReadyCopies(Number.NaN)).toBe(1);
		expect(readyTokenNames("Orc", 20, [])).toHaveLength(8);
	});
});

describe("retratos do elenco das aventuras prontas", () => {
	it("todo retrato citado existe entre as fichas prontas", async () => {
		const { readyTokenImage } = await import("./ready-tokens");
		const sources = ["farol", "forja"].map((name) =>
			readFileSync(
				join(
					process.cwd(),
					"src/components/vtt-v2",
					`studio-adventure-${name}.ts`,
				),
				"utf8",
			),
		);
		const portraits = sources.flatMap((source) =>
			[...source.matchAll(/portrait: "([^"]+)"/g)].map(([, id]) => id),
		);
		expect(portraits.length).toBe(12);
		for (const id of portraits) expect(readyTokenImage(id)).toBeTruthy();
		expect(readyTokenImage("nao-existe")).toBeUndefined();
	});
});
