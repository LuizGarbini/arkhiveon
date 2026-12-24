import { expect, it } from "vitest";
import type { InventoryItem } from "@/lib/store/types";
import { calculateDTRitual } from "./calculations";
import { parseCrisCharacterJson } from "./cris-importer";
import {
	ordemCategoryUsage,
	ordemItemCategory,
	ordemPatenteInfo,
	ordemRitualStats,
	parseOrdemCategory,
	patenteForPrestige,
} from "./patente";

const item = (ordemCategory: number, quantity = 1) =>
	({ ordemCategory, quantity }) as InventoryItem;

it("lê a patente pela chave ou pelo nome, e pelos PP", () => {
	expect(ordemPatenteInfo("Agente Especial").value).toBe("agente_especial");
	expect(ordemPatenteInfo("oficial_operacoes").limits).toEqual([3, 3, 2, 1]);
	expect(ordemPatenteInfo(undefined).value).toBe("recruta");
	expect(patenteForPrestige(49).value).toBe("operador");
	expect(patenteForPrestige(200).value).toBe("agente_elite");
});

it("conta itens por categoria contra o limite da patente", () => {
	const usage = ordemCategoryUsage(
		[item(1, 2), item(2), item(2), item(0, 9)],
		ordemPatenteInfo("operador"),
	);
	expect(usage.map((c) => [c.label, c.used, c.limit])).toEqual([
		["I", 2, 3],
		["II", 2, 1],
		["III", 0, 0],
		["IV", 0, 0],
	]);
});

it("categoria vem do campo, do texto antigo ou vale 0", () => {
	expect(["III", "2", "Categoria IV", "x"].map(parseOrdemCategory)).toEqual([
		3, 2, 4, 0,
	]);
	expect(ordemItemCategory({ description: "Categoria II\nEspaços: 1" })).toBe(
		2,
	);
	expect(ordemItemCategory({})).toBe(0);
});

it("DT dos rituais = 10 + limite de PE + Presença", () => {
	expect(calculateDTRitual(40, 3)).toBe(21);
	expect(
		ordemRitualStats({
			level: 8,
			systemFields: { nex: "40" },
			systemAttributes: { presence: 3 },
		}),
	).toMatchObject({ dt: 21, peTurn: 8, maxCircle: 2 });
});

it("o C.R.I.S. traz patente e categoria", () => {
	const sheet = parseCrisCharacterJson({
		patente: "Operador",
		inventario: [{ nome: "Fuzil", categoria: "II", espacos: 2 }],
	});
	expect(sheet.systemFields?.patente).toBe("operador");
	expect(sheet.inventoryList?.[0]).toMatchObject({
		ordemCategory: 2,
		spaces: 2,
	});
});
