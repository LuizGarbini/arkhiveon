import { describe, expect, it } from "vitest";
import { feedLineView, rollHighlight } from "./feed-line";
import {
	keepLabel,
	keptIndex,
	ordemCheckPool,
	parseKeepLabel,
} from "./keep-roll";

const entry = {
	kind: "roll" as const,
	isSecret: false,
	formula: "3d20+5",
	message: null,
};
const result = (rolls: number[]) => ({
	rollId: "r",
	total: rolls.reduce((a, b) => a + b, 5),
	details: { formula: "3d20+5", count: 3, faces: 20, modifier: 5, rolls },
});

describe("rolagem de Ordem (vale um d20)", () => {
	it("atributo N rola N d20 e vale o maior; 0 rola 2 e vale o menor", () => {
		expect(ordemCheckPool(3)).toEqual({ count: 3, keep: "highest" });
		expect(ordemCheckPool(0)).toEqual({ count: 2, keep: "lowest" });
		expect(keptIndex([4, 17, 9], ordemCheckPool(3))).toBe(1);
		expect(keptIndex([4, 17], ordemCheckPool(0))).toBe(0);
	});

	it("o rótulo vai e volta, e cabe nos 80 caracteres do servidor", () => {
		const pool = ordemCheckPool(3);
		expect(keepLabel("Agilidade", pool)).toBe("Agilidade · maior de 3d20");
		const long = keepLabel("x".repeat(120), pool);
		expect(long.length).toBeLessThanOrEqual(80);
		expect(parseKeepLabel(long)).toEqual(pool);
		expect(keepLabel("Agilidade", ordemCheckPool(1))).toBe("Agilidade");
	});

	it("o chat mostra o dado que vale, não a soma", () => {
		const label = "Agilidade · maior de 3d20";
		expect(
			feedLineView({ ...entry, label }, result([4, 17, 9]), false),
		).toMatchObject({ total: 22 });
		expect(
			feedLineView({ ...entry, label: "Dano" }, result([4, 17, 9]), false),
		).toMatchObject({ total: 35 });
	});

	it("sem os dados ainda, não mostra a soma errada", () => {
		const label = "Agilidade · maior de 3d20";
		expect(feedLineView({ ...entry, label }, result([]), false)).toMatchObject({
			total: null,
		});
	});

	it("crítico considera só o dado que vale", () => {
		const high = "A · maior de 3d20";
		expect(rollHighlight(result([1, 20, 3]).details, high)).toBe("critical");
		expect(rollHighlight(result([1, 12, 3]).details, high)).toBeNull();
		expect(rollHighlight(result([1, 20, 3]).details)).toBeNull();
	});
});
