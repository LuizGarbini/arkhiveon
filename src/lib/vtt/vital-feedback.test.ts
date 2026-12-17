import { describe, expect, it } from "vitest";
import {
	layoutVitalLabels,
	signedVitalAmount,
	vitalChanges,
} from "./vital-feedback";

describe("marcadores de PV em pixels", () => {
	it("reserva as bordas e empilha alvos coincidentes nos dois sentidos", () => {
		const labels = [
			{ x: 0, bottom: -8 },
			{ x: 10, bottom: 3 },
			{ x: 318, bottom: 660 },
			{ x: 318, bottom: 654 },
			{ x: 150, bottom: 300 },
		].map((anchor) => ({ ...anchor, width: 62, height: 36 }));
		const boxes = layoutVitalLabels(labels, 320, 640);
		for (const a of boxes) {
			expect(a.left).toBeGreaterThanOrEqual(5);
			expect(a.left + a.label.width).toBeLessThanOrEqual(315);
			expect(a.top).toBeGreaterThanOrEqual(5);
			expect(a.top + a.label.height).toBeLessThanOrEqual(635);
			for (const b of boxes)
				if (a !== b) {
					expect(
						Math.abs(a.left - b.left) >= 65 || Math.abs(a.top - b.top) >= 39,
					).toBe(true);
				}
		}
		expect(boxes.find((item) => item.label.x === 150)).toMatchObject({
			left: 119,
			top: 264,
		});
	});
	it("separa mudanças de ficha de um evento real e escreve frações em português", () => {
		const hero = {
			current: 14,
			max: 20,
			temporary: 8,
			fromSheet: true as const,
			sheetId: "hero",
		};
		expect(
			vitalChanges(hero, { ...hero, current: 10, sheetId: "shadow" }),
		).toEqual([]);
		expect(signedVitalAmount(-3.5)).toBe("−3,5");
		expect(signedVitalAmount(2)).toBe("+2");
	});
});
