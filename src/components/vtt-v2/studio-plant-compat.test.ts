import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { createCanalDistrict } from "./studio-canal";
import {
	createCryptLevels,
	createDungeonDraft,
	DUNGEON_ROOM_COUNTS,
	DUNGEON_THEMES,
	type DungeonTheme,
} from "./studio-dungeon";
import { studioGeneratedClue } from "./studio-generated-play";
import type { StudioMap } from "./studio-model";

// Um código de planta sem as opções novas recria o mapa de quando foi copiado.
// Estes resumos foram tirados antes da densidade e da arquitetura existirem: se
// um deles mudar, códigos já compartilhados abrem outro mapa.
const digests: Record<DungeonTheme, string> = {
	canal: "2efbd27d5ad98ef3",
	cavern: "c49a421c7e7b1f35",
	crypt: "3371a6adccc91c18",
	fort: "59df27403a3896dd",
	house: "07f157e6962a00de",
	inn: "15379ddeba27f315",
	keep: "33bcf7b82fc41cfd",
	temple: "08ce1efea89a57c6",
	volcano: "ca779b1214b29b8e",
};

const seeds = Array.from({ length: 20 }, (_, index) =>
	Math.imul(index + 1, 0x1f3d5b79),
).map((seed) => seed >>> 0);
const digest = (
	value: unknown,
	replacer?: (key: string, value: unknown) => unknown,
) =>
	createHash("sha256")
		.update(JSON.stringify(value, replacer))
		.digest("hex")
		.slice(0, 16);
// A forja vulcânica desenha o contorno com seno e cosseno, que podem diferir no
// último dígito entre máquinas (Mac e Linux). O resumo dela arredonda os números
// na sexta casa: segue pegando qualquer mudança no mapa e dá o mesmo valor em
// toda máquina. Sem arredondar, no Mac, o resumo era 12233e77b600387a.
const rounded = (_key: string, value: unknown) =>
	typeof value === "number" ? Math.round(value * 1e6) / 1e6 : value;

it.each(Object.keys(DUNGEON_THEMES) as DungeonTheme[])(
	"códigos antigos recriam o mesmo mapa: %s",
	(theme) => {
		expect(
			digest(
				DUNGEON_ROOM_COUNTS.map((count) =>
					seeds.map((seed) => createDungeonDraft(theme, count, seed)),
				),
				theme === "volcano" ? rounded : undefined,
			),
		).toBe(digests[theme]);
	},
);

/** Algumas criptas antigas saíam sem a pia que guarda a pista. Hoje ela entra
 * menor; sem ela, o mapa tem de ser o mesmo de antes. */
function withoutAddedClue(map: StudioMap): StudioMap {
	const added = map.props.find(
		({ id, size }) => id === map.generatedClue?.propId && size === 0.95,
	);
	if (!added) return map;
	const { generatedClue: _, ...rest } = map;
	return { ...rest, props: map.props.filter((prop) => prop !== added) };
}

it("toda cripta com ossuário traz a pista da descida", () => {
	for (const count of DUNGEON_ROOM_COUNTS)
		for (const layout of ["loop", "linear"] as const)
			for (const seed of [...seeds, 1048229618, 1892361588, 2518525221]) {
				const [upper] = createCryptLevels(count, seed, undefined, layout, true);
				expect(
					studioGeneratedClue(upper),
					`${count} ${layout} ${seed}`,
				).toBeTruthy();
			}
});

it("códigos antigos recriam a cripta com ossuário, o posto com encontro e o bairro", () => {
	expect(
		digest(
			seeds.flatMap((seed) => [
				createCryptLevels(6, seed, undefined, "loop", true, [1, 2]).map(
					withoutAddedClue,
				),
				createDungeonDraft("keep", 8, seed, "linear", true, 3),
				createCanalDistrict(8, seed, "bairro", "drizzle", "meander"),
			]),
		),
	).toBe("9f93853981cc00ee");
});
