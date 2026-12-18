import { expect, it } from "vitest";
import type { InventoryItem } from "@/lib/store/types";
import { formatSpaces, ordemItemSpaces, ordemLoad } from "./carry";

const item = (spaces: number, location = "backpack") =>
	({ spaces, location, quantity: 1 }) as InventoryItem;

it("limite de 5 por ponto de Força, ou 2 com Força 0; o dobro é o máximo", () => {
	expect(ordemLoad([item(10)], 2)).toMatchObject({
		used: 10,
		limit: 10,
		max: 20,
		status: "normal",
	});
	expect(ordemLoad([item(10.5)], 2).status).toBe("overloaded");
	expect(ordemLoad([item(21)], 2).status).toBe("exceeded");
	expect(ordemLoad([], 0)).toMatchObject({ limit: 2, max: 4 });
	expect(ordemLoad([item(30, "mount_stash")], 1)).toMatchObject({
		used: 0,
		stash: 30,
		status: "normal",
	});
});

it("lê o campo, depois o texto das importações antigas, senão 1", () => {
	expect(ordemItemSpaces({ spaces: 0 })).toBe(0);
	expect(ordemItemSpaces({ description: "Espaços: 0.5" })).toBe(0.5);
	expect(ordemItemSpaces({})).toBe(1);
	expect(formatSpaces(1)).toBe("1 espaço");
	expect(formatSpaces(2.5)).toBe("2,5 espaços");
});
