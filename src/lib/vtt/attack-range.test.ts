import { expect, it } from "vitest";
import { measureAttackDistance, weaponRangeStatus } from "./attack-range";

it("mede a partir das casas mais próximas e inclui a diferença de altura", () => {
	const scout = { point: { x: 50, y: 50 }, sizeCells: 1, elevation: 2 };
	const giant = { point: { x: 350, y: 50 }, sizeCells: 3, elevation: 6 };
	const scene = {
		gridSize: 100,
		gridType: "square",
		gridScaleDistance: 1.5,
		gridScaleUnit: "m",
	} as const;
	expect(measureAttackDistance(scout, giant, scene, "5105")).toEqual({
		distance: 5,
		unit: "m",
		elevated: true,
	});
	expect(
		measureAttackDistance({ ...scout, elevation: 6 }, giant, scene, "5105"),
	).toEqual({
		distance: 3,
		unit: "m",
		elevated: false,
	});
	expect(
		measureAttackDistance(
			scout,
			giant,
			{ ...scene, gridScaleUnit: "ft", gridScaleDistance: 5 },
			"5105",
		),
	).toEqual({
		distance: 16.7,
		unit: "ft",
		elevated: true,
	});
});

it("interpreta alcance normal e máximo em metros, pés ou casas sem presumir valores de texto livre", () => {
	const at = { distance: 4, unit: "sq", elevated: false } as const;
	expect(weaponRangeStatus("6/24 m", at)).toBe("normal");
	expect(weaponRangeStatus("10 ft./20 ft.", at)).toBe("long");
	expect(weaponRangeStatus("3/4 casas", at)).toBe("long");
	expect(weaponRangeStatus("1,5 m", at)).toBe("outside");
	expect(weaponRangeStatus("30 pés", at)).toBe("normal");
	expect(weaponRangeStatus("à escolha do mestre", at)).toBeNull();
	expect(weaponRangeStatus("20 / 10 ft", at)).toBeNull();
});
