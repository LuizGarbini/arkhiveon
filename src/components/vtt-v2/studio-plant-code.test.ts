import { expect, it } from "vitest";
import { DUNGEON_THEMES, type DungeonTheme } from "./studio-dungeon";
import {
	decodeStudioPlant,
	encodeStudioPlant,
	type StudioPlant,
} from "./studio-plant-code";

const plant: StudioPlant = {
	theme: "temple",
	size: 6,
	layout: "exploration",
	weather: "clear",
	seed: 731,
	includeInteriors: false,
	twoLevels: false,
	withEncounter: false,
	groundDecor: 0,
	lowerDecor: 0,
	sceneLights: {},
	sceneAmbiences: {},
};
const write = (version: number, fields: object) =>
	`Arkhiveon${version}.${btoa(JSON.stringify({ ...plant, ...fields }))}`;

it("um código antigo volta sem densidade nem arquitetura", () => {
	for (const theme of Object.keys(DUNGEON_THEMES) as DungeonTheme[]) {
		const read = decodeStudioPlant(write(1, { theme }));
		expect(read).toMatchObject({ theme, seed: 731 });
		expect(read).not.toHaveProperty("density");
		expect(read).not.toHaveProperty("architecture");
	}
});

it("leva densidade e arquitetura, também com rascunho e decoração", () => {
	const elaborate = {
		...plant,
		density: "rich",
		architecture: "elaborate",
	} as const;
	const code = encodeStudioPlant(elaborate);
	expect(code).toMatch(/^Arkhiveon8\./);
	expect(decodeStudioPlant(code)).toMatchObject(elaborate);

	const drawn = {
		...plant,
		theme: "crypt",
		density: "sparse",
		sketch: [0, 1, 2, 5],
		closedPassages: [],
		destinationCell: 5,
		roomDecorations: { 1: "library" },
	} as const;
	expect(decodeStudioPlant(encodeStudioPlant(drawn))).toMatchObject(drawn);

	const curved = { ...plant, theme: "canal", canalCourse: "bend" } as const;
	expect(
		decodeStudioPlant(encodeStudioPlant({ ...curved, density: "normal" })),
	).toMatchObject({ ...curved, density: "normal" });
});

it("só pede a versão nova quando a opção muda o mapa", () => {
	for (const theme of ["crypt", "keep", "fort", "inn", "house"] as const)
		expect(encodeStudioPlant({ ...plant, theme, density: "normal" })).toMatch(
			/^Arkhiveon1\./,
		);
	for (const theme of ["temple", "cavern", "volcano", "canal"] as const)
		expect(encodeStudioPlant({ ...plant, theme, density: "normal" })).toMatch(
			/^Arkhiveon8\./,
		);
	expect(
		encodeStudioPlant({ ...plant, theme: "inn", architecture: "elaborate" }),
	).toMatch(/^Arkhiveon1\./);
});

it("recusa opções desconhecidas ou na versão errada", () => {
	expect(decodeStudioPlant(write(8, {}))).toBeUndefined();
	expect(decodeStudioPlant(write(8, { density: "cheia" }))).toBeUndefined();
	expect(
		decodeStudioPlant(write(8, { architecture: "toString" })),
	).toBeUndefined();
	expect(decodeStudioPlant(write(1, { density: "rich" }))).toBeUndefined();
	expect(
		decodeStudioPlant(write(8, { density: "rich", sketch: [0, 1] })),
	).toBeUndefined();
});
