import { expect, it } from "vitest";
import { lootLabel, readCoins, splitEvenly } from "./party-loot";

it("reconhece moedas escritas do jeito da mesa e deixa o resto como item", () => {
	expect(readCoins("40 PO")).toEqual({
		name: "Peças de ouro",
		quantity: 40,
		coin: "PO",
	});
	expect(readCoins("1.200 peças de prata")?.quantity).toBe(1200);
	expect(readCoins("15pc")?.coin).toBe("PC");
	for (const text of ["40 poções", "Espada de ouro", "0 PO", "PO", "12,5 PO"])
		expect(readCoins(text)).toBeNull();
});

it("escreve e divide o saque", () => {
	expect(lootLabel({ name: "x", coin: "PO" }, 1200)).toBe("1.200 PO");
	expect(lootLabel({ name: "Poção" }, 2)).toBe("2x Poção");
	expect(lootLabel({ name: "Manopla" }, 1)).toBe("Manopla");
	expect(splitEvenly(40, 3)).toEqual({ each: 13, left: 1 });
	expect(splitEvenly(40, 0)).toEqual({ each: 0, left: 40 });
});
