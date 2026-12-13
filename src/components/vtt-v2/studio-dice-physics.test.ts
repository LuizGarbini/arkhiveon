import { describe, expect, it } from "vitest";
import { simulateDiceTray } from "./studio-dice-physics";
import { diceViewportBounds } from "./studio-dice-shape";
import { rollStudioDice, studioDiceForTray } from "./studio-table-model";

describe("bandeja física do Studio", () => {
	it("projeta fórmulas mistas e centenas sem alterar os números sorteados", () => {
		const roll = rollStudioDice("2d6+d20+d100+3", (faces) => faces);
		expect(studioDiceForTray(roll).dice).toEqual([
			{ sides: 6, landed: 6 },
			{ sides: 6, landed: 6 },
			{ sides: 20, landed: 20 },
			{ sides: 10, landed: 0, tens: true },
			{ sides: 10, landed: 0, tens: false },
		]);
		expect(roll.total).toBe(135);
		const large = studioDiceForTray(rollStudioDice("9d6", () => 6));
		expect(large).toMatchObject({ rolledCount: 9, shownCount: 8 });
		expect(large.dice).toHaveLength(8);
	});

	it("mantém dados percentuais inteiros no limite físico da animação", () => {
		const roll = studioDiceForTray(
			rollStudioDice("7d6+d100+d4+d3", (faces) => faces),
		);
		expect(roll).toMatchObject({ rolledCount: 10, shownCount: 8 });
		expect(roll.dice.at(-1)).toEqual({ sides: 4, landed: 4 });
	});

	it("usa contatos físicos com o piso, as bordas e entre dois dados", async () => {
		const trajectory = await simulateDiceTray(
			[
				{ sides: 6, landed: 3 },
				{ sides: 20, landed: 18 },
			],
			91504,
		);
		expect(trajectory).not.toBeNull();
		if (!trajectory) throw new Error("Os dados não assentaram.");
		expect(trajectory.contacts).toEqual(
			expect.objectContaining({ floor: true, rail: true, dice: true }),
		);
		expect(trajectory.frames.length).toBeGreaterThan(30);
		expect(trajectory.frames[0][0].position.x).toBeLessThan(-3);
		expect(trajectory.frames[25][0].position.x).toBeGreaterThan(
			trajectory.frames[0][0].position.x,
		);
		expect(trajectory.faces.map((face) => face.alignment)).toEqual([
			expect.any(Number),
			expect.any(Number),
		]);
		expect(trajectory.faces.every(({ alignment }) => alignment > 0.98)).toBe(
			true,
		);
	});

	it.each([4, 6, 8, 10, 12, 20] as const)(
		"assenta o d%s na orientação física de leitura",
		async (sides) => {
			const trajectory = await simulateDiceTray(
				[{ sides, landed: sides }],
				35437,
			);
			expect(trajectory?.faces[0].label).toBe(String(sides));
			expect(trajectory?.faces[0].alignment).toBeGreaterThan(0.98);
		},
	);

	it("mantém uma fórmula mista de oito peças dentro da bandeja", async () => {
		const { dice } = studioDiceForTray(
			rollStudioDice("d4+d6+d8+d10+d12+d20+d100", (faces) => faces),
		);
		expect(dice).toHaveLength(8);
		const trajectory = await simulateDiceTray(dice, 3523);
		const last = trajectory?.frames.at(-1);
		expect(last).toHaveLength(8);
		expect(
			last?.every(
				({ position }) =>
					Math.abs(position.x) < 5.8 && Math.abs(position.z) < 3.2,
			),
		).toBe(true);
	});

	it("numera a face que a física deixou para cima sem mudar a pose", async () => {
		const first = await simulateDiceTray([{ sides: 12, landed: 1 }], 17);
		const second = await simulateDiceTray([{ sides: 12, landed: 12 }], 17);
		expect(first?.frames).toEqual(second?.frames);
		expect(second?.faces[0].label).toBe("12");
		expect(first?.faces[0].label).toBe("1");
	});

	it.each([
		{ width: 1210, height: 890, portrait: false },
		{ width: 390, height: 844, portrait: true },
	])(
		"usa as bordas da janela de $width × $height",
		async ({ width, height, portrait }) => {
			const bounds = diceViewportBounds(width, height);
			expect(bounds.portrait).toBe(portrait);
			const horizontal = portrait ? bounds.halfWidth : bounds.halfLength;
			const vertical = portrait ? bounds.halfLength : bounds.halfWidth;
			expect(horizontal / vertical).toBeCloseTo(width / height);

			const { dice } = studioDiceForTray(
				rollStudioDice("d4+d6+d8+d10+d12+d20+d100", (faces) => faces),
			);
			const trajectory = await simulateDiceTray(dice, 3523, bounds);
			expect(trajectory?.frames[0][0].position.x).toBeCloseTo(
				-bounds.halfLength + 0.85,
			);
			expect(trajectory?.contacts.rail).toBe(true);
			const last = trajectory?.frames.at(-1);
			expect(last).toHaveLength(8);
			expect(
				last?.every(
					({ position }) =>
						Math.abs(position.x) < bounds.halfLength &&
						Math.abs(position.z) < bounds.halfWidth,
				),
			).toBe(true);
		},
	);
});
