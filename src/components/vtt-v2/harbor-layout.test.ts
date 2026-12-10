import { describe, expect, it } from "vitest";
import { buildHarbor, CHANNEL_WIDTHS, HARBOR_WIDTH } from "./harbor-layout";

describe("rascunho do Cais na Neblina", () => {
	it.each(CHANNEL_WIDTHS)(
		"liga as duas margens com um canal de %s unidades",
		(width) => {
			const { bridge, banks } = buildHarbor({
				width,
				crossing: "center",
				variant: 0,
			});
			expect(bridge.left).toBeLessThan(banks[0].right);
			expect(bridge.right).toBeGreaterThan(banks[1].left);
			expect(banks[0].left).toBe(-HARBOR_WIDTH / 2);
			expect(banks[1].right).toBe(HARBOR_WIDTH / 2);
			expect(banks[1].left - banks[0].right).toBe(width);
		},
	);

	it("muda a posição da travessia sem ocupar o caminho com casas ou barcos", () => {
		const layout = buildHarbor({ width: 10, crossing: "north", variant: 0 });
		expect(layout.bridge.z).toBeLessThan(0);
		for (const house of layout.houses) {
			expect(Math.abs(house.z - layout.bridge.z)).toBeGreaterThan(
				layout.bridge.depth / 2 + house.depth / 2,
			);
		}
		for (const boat of layout.boats) {
			expect(Math.abs(boat.z - layout.bridge.z)).toBeGreaterThan(3);
		}
	});

	it("gera variações reproduzíveis sem mudar o rascunho", () => {
		const sketch = { width: 10, crossing: "center", variant: 0 } as const;
		const first = buildHarbor(sketch);
		const next = buildHarbor({ ...sketch, variant: 1 });
		expect(buildHarbor(sketch)).toEqual(first);
		expect(next.bridge).toEqual(first.bridge);
		expect(next.houses).not.toEqual(first.houses);
	});
});
